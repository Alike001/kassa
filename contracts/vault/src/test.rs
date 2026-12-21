extern crate std;
use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    IntoVal,
};

const CAP: i128 = 1_000;

struct Setup {
    env: Env,
    vault: VaultClient<'static>,
    token: TokenClient<'static>,
    customer: Address,
}

fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000 * HOUR);
    let issuer = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let (admin, operator) = (Address::generate(&env), Address::generate(&env));
    let vault = env.register(Vault, (&admin, &operator, issuer.address(), CAP));
    StellarAssetClient::new(&env, &issuer.address()).mint(&vault, &1_000_000);
    Setup {
        vault: VaultClient::new(&env, &vault),
        token: TokenClient::new(&env, &issuer.address()),
        customer: Address::generate(&env),
        env,
    }
}

fn id(env: &Env, n: u32) -> BytesN<16> {
    let mut raw = [0u8; 16];
    raw[..4].copy_from_slice(&n.to_be_bytes());
    BytesN::from_array(env, &raw)
}

fn advance(env: &Env, seconds: u64) {
    env.ledger().with_mut(|l| l.timestamp += seconds);
}

#[test]
fn pays_and_records() {
    let s = setup();
    s.vault.pay(&id(&s.env, 1), &s.customer, &400);
    assert_eq!(s.token.balance(&s.customer), 400);
    assert_eq!(s.vault.paid(&id(&s.env, 1)), Some(400));
    assert_eq!(s.vault.available(), 600);
}

#[test]
fn same_id_never_pays_twice() {
    let s = setup();
    s.vault.pay(&id(&s.env, 1), &s.customer, &10);
    advance(&s.env, 400 * 24 * HOUR);
    let again = s.vault.try_pay(&id(&s.env, 1), &s.customer, &10);
    assert_eq!(again, Err(Ok(Error::AlreadyPaid)));
    assert_eq!(s.token.balance(&s.customer), 10);
}

#[test]
fn cap_is_exact_and_refusals_cost_nothing() {
    let s = setup();
    s.vault.pay(&id(&s.env, 1), &s.customer, &CAP);
    assert_eq!(
        s.vault.try_pay(&id(&s.env, 2), &s.customer, &1),
        Err(Ok(Error::OverCap))
    );
    assert_eq!(
        s.vault.try_pay(&id(&s.env, 3), &s.customer, &i128::MAX),
        Err(Ok(Error::OverCap))
    );
    assert_eq!(s.vault.paid(&id(&s.env, 2)), None);
    advance(&s.env, 25 * HOUR);
    s.vault.pay(&id(&s.env, 2), &s.customer, &1);
}

/// A thief with the server key pays out as much as possible every 10 minutes
/// for ten days. No 24 hour stretch may ever exceed the cap.
#[test]
fn no_24_hours_ever_exceeds_the_cap() {
    let s = setup();
    let mut paid: std::vec::Vec<(u64, i128)> = std::vec::Vec::new();
    for n in 0..(10 * 24 * 6u32) {
        let amount = s.vault.available().min(1 + i128::from(n * 37 % 211));
        if amount > 0 {
            s.vault.pay(&id(&s.env, n), &s.customer, &amount);
            paid.push((s.env.ledger().timestamp(), amount));
        }
        advance(&s.env, 601);
    }
    assert!(paid.len() > 20);
    for (start, _) in &paid {
        let total: i128 = paid
            .iter()
            .filter(|(t, _)| t >= start && *t <= start + 24 * HOUR)
            .map(|(_, a)| a)
            .sum();
        assert!(total <= CAP, "{total} left within 24 hours");
    }
}

#[test]
fn lowering_the_cap_below_what_was_spent_is_safe() {
    let s = setup();
    s.vault.pay(&id(&s.env, 1), &s.customer, &900);
    s.vault.set_cap(&100);
    assert_eq!(s.vault.available(), 0);
    assert_eq!(
        s.vault.try_pay(&id(&s.env, 2), &s.customer, &1),
        Err(Ok(Error::OverCap))
    );
}

#[test]
fn pause_stops_payouts_but_not_sweep() {
    let s = setup();
    s.vault.set_paused(&true);
    assert_eq!(
        s.vault.try_pay(&id(&s.env, 1), &s.customer, &1),
        Err(Ok(Error::Paused))
    );
    let cold = Address::generate(&s.env);
    s.vault.sweep(&cold, &1_000_000);
    assert_eq!(s.token.balance(&cold), 1_000_000);
}

#[test]
fn rejects_zero_and_negative_amounts() {
    let s = setup();
    for amount in [0, -1, i128::MIN] {
        assert_eq!(
            s.vault.try_pay(&id(&s.env, 1), &s.customer, &amount),
            Err(Ok(Error::BadAmount))
        );
        assert_eq!(s.vault.try_set_cap(&amount), Err(Ok(Error::BadAmount)));
    }
}

/// The operator signs every admin call; each must still be refused.
#[test]
fn operator_key_cannot_act_as_admin() {
    let s = setup();
    let operator = s.vault.config().operator;
    let thief = Address::generate(&s.env);
    let calls: [(&str, soroban_sdk::Vec<soroban_sdk::Val>); 4] = [
        ("set_cap", (i128::MAX,).into_val(&s.env)),
        ("set_operator", (thief.clone(),).into_val(&s.env)),
        ("set_paused", (true,).into_val(&s.env)),
        ("sweep", (thief.clone(), 1i128).into_val(&s.env)),
    ];
    for (name, args) in calls {
        s.env.mock_auths(&[MockAuth {
            address: &operator,
            invoke: &MockAuthInvoke {
                contract: &s.vault.address,
                fn_name: name,
                args: args.clone(),
                sub_invokes: &[],
            },
        }]);
        let result = s.env.try_invoke_contract::<(), soroban_sdk::Error>(
            &s.vault.address,
            &soroban_sdk::Symbol::new(&s.env, name),
            args,
        );
        assert!(result.is_err(), "{name} accepted the operator key");
    }
    assert_eq!(s.token.balance(&thief), 0);
    assert_eq!(s.vault.config().daily_cap, CAP);
}

#[test]
fn replaced_operator_key_stops_working() {
    let s = setup();
    let old = s.vault.config().operator;
    s.vault.set_operator(&Address::generate(&s.env));
    let args = (id(&s.env, 1), s.customer.clone(), 1i128);
    s.env.mock_auths(&[MockAuth {
        address: &old,
        invoke: &MockAuthInvoke {
            contract: &s.vault.address,
            fn_name: "pay",
            args: args.clone().into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
    assert!(s.vault.try_pay(&args.0, &args.1, &args.2).is_err());
}

#[test]
fn collect_moves_the_whole_till_into_the_vault() {
    let s = setup();
    let till = Address::generate(&s.env);
    s.vault.sweep(&till, &300);
    s.token.approve(&till, &s.vault.address, &i128::MAX, &1_000);
    let before = s.token.balance(&s.vault.address);

    s.env.set_auths(&[]);
    assert_eq!(s.vault.collect(&till), 300);
    assert_eq!(s.vault.collect(&till), 0);
    assert_eq!(s.token.balance(&s.vault.address), before + 300);
}

#[test]
fn collect_needs_the_till_to_have_approved() {
    let s = setup();
    let stranger = Address::generate(&s.env);
    s.vault.sweep(&stranger, &300);
    assert!(s.vault.try_collect(&stranger).is_err());
    assert_eq!(s.token.balance(&stranger), 300);
}

#[test]
fn operator_can_freeze_but_not_resume() {
    let s = setup();
    let operator = s.vault.config().operator;
    let auth = |method: &'static str, args| MockAuthInvoke {
        contract: &s.vault.address,
        fn_name: method,
        args,
        sub_invokes: &[],
    };
    let freeze = auth("freeze", ().into_val(&s.env));
    s.vault
        .mock_auths(&[MockAuth {
            address: &operator,
            invoke: &freeze,
        }])
        .freeze();
    assert!(s.vault.config().paused);

    let resume = auth("set_paused", (false,).into_val(&s.env));
    assert!(s
        .vault
        .mock_auths(&[MockAuth {
            address: &operator,
            invoke: &resume,
        }])
        .try_set_paused(&false)
        .is_err());
    assert!(s.vault.config().paused);
}
