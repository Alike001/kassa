#![no_std]
//! Kassa vault: holds an anchor's customer money behind two keys.
//!
//! * The **operator** key lives on the server. It can only call `pay` and
//!   `freeze`. Each payout id settles at most once, and payouts in any 24 hours
//!   never exceed the cap.
//! * The **admin** key stays offline. It changes the cap, replaces the
//!   operator, pauses payouts and moves money out to cold storage.
//!
//! Customers fund the vault in one of two ways:
//!
//! * A token transfer to a muxed address of this contract (`W...`, CAP-84,
//!   Protocol 30), which carries the withdrawal number, so no memo is needed.
//! * A classic payment to the **till**, a normal `G...` account, because most
//!   wallets cannot pay a contract. The till has approved this contract to
//!   spend its tokens and its own key is disabled, so anyone may call
//!   `collect` but the money can only move here.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token::TokenClient,
    Address, BytesN, Env, Map, MuxedAddress,
};

const HOUR: u64 = 3_600;
/// Hours counted towards the cap besides the current one. Counting 24 full
/// hours plus the current one over-counts slightly, so the real 24 hour total
/// can never go above the cap.
const WINDOW_HOURS: u64 = 24;
const LEDGERS_PER_DAY: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * LEDGERS_PER_DAY;
const TTL_EXTEND: u32 = 90 * LEDGERS_PER_DAY;

#[contracterror]
// Numbered from 101 because token contract errors use the low numbers, and both
// can surface from the same call.
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// This payout id has already been paid.
    AlreadyPaid = 101,
    /// The payout would take the last 24 hours above the cap.
    OverCap = 102,
    /// Payouts are paused by the admin.
    Paused = 103,
    /// Amounts and caps must be positive.
    BadAmount = 104,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub admin: Address,
    pub operator: Address,
    pub token: Address,
    pub daily_cap: i128,
    pub paused: bool,
}

#[contracttype]
enum Key {
    Config,
    /// Hour number -> amount paid out in that hour.
    Spent,
    /// Payout id -> amount. Persistent, so an id can never be reused.
    Paid(BytesN<16>),
}

#[contractevent]
pub struct Payout {
    #[topic]
    pub id: BytesN<16>,
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contractevent]
pub struct ConfigChanged {
    pub operator: Address,
    pub daily_cap: i128,
    pub paused: bool,
}

#[contractevent]
pub struct Swept {
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contract]
pub struct Vault;

#[contractimpl]
impl Vault {
    pub fn __constructor(
        env: Env,
        admin: Address,
        operator: Address,
        token: Address,
        daily_cap: i128,
    ) -> Result<(), Error> {
        positive(daily_cap)?;
        let config = Config {
            admin,
            operator,
            token,
            daily_cap,
            paused: false,
        };
        env.storage().instance().set(&Key::Config, &config);
        Ok(())
    }

    /// Pay a customer. Operator only, once per `id`, within the daily cap.
    pub fn pay(env: Env, id: BytesN<16>, to: MuxedAddress, amount: i128) -> Result<(), Error> {
        let config = load(&env);
        config.operator.require_auth();
        positive(amount)?;
        if config.paused {
            return Err(Error::Paused);
        }
        let paid_key = Key::Paid(id.clone());
        if env.storage().persistent().has(&paid_key) {
            return Err(Error::AlreadyPaid);
        }

        let (mut spent, total) = spent_window(&env);
        // Compare by subtraction so a huge amount cannot overflow.
        if amount > config.daily_cap - total {
            return Err(Error::OverCap);
        }
        let hour = env.ledger().timestamp() / HOUR;
        spent.set(hour, spent.get(hour).unwrap_or(0) + amount);

        // State first, then the external call.
        env.storage().instance().set(&Key::Spent, &spent);
        env.storage().persistent().set(&paid_key, &amount);
        env.storage()
            .persistent()
            .extend_ttl(&paid_key, TTL_THRESHOLD, TTL_EXTEND);
        TokenClient::new(&env, &config.token).transfer(
            &env.current_contract_address(),
            &to,
            &amount,
        );
        Payout {
            id,
            to: to.address(),
            amount,
        }
        .publish(&env);
        Ok(())
    }

    /// Move everything the till holds into the vault. Anyone may call this: the
    /// destination is fixed, and it only works for accounts that approved it.
    pub fn collect(env: Env, till: Address) -> i128 {
        let token = TokenClient::new(&env, &load(&env).token);
        let vault = env.current_contract_address();
        let amount = token.balance(&till);
        if amount > 0 {
            token.transfer_from(&vault, &till, &vault, &amount);
        }
        amount
    }

    /// Stop payouts from the server side, for example when it sees a payout it
    /// did not make. Operator only. Only the admin can resume.
    pub fn freeze(env: Env) {
        let mut config = load(&env);
        config.operator.require_auth();
        config.paused = true;
        save(&env, config);
    }

    /// Change the daily cap. Admin only.
    pub fn set_cap(env: Env, daily_cap: i128) -> Result<(), Error> {
        positive(daily_cap)?;
        update(&env, |c| c.daily_cap = daily_cap);
        Ok(())
    }

    /// Replace the server key, for example after a leak. Admin only.
    pub fn set_operator(env: Env, operator: Address) {
        update(&env, |c| c.operator = operator.clone());
    }

    /// Stop or resume payouts. Admin only.
    pub fn set_paused(env: Env, paused: bool) {
        update(&env, |c| c.paused = paused);
    }

    /// Move money out, for example to cold storage. Admin only, not capped.
    pub fn sweep(env: Env, to: Address, amount: i128) -> Result<(), Error> {
        let config = load(&env);
        config.admin.require_auth();
        positive(amount)?;
        TokenClient::new(&env, &config.token).transfer(
            &env.current_contract_address(),
            &to,
            &amount,
        );
        Swept { to, amount }.publish(&env);
        Ok(())
    }

    pub fn config(env: Env) -> Config {
        load(&env)
    }

    /// How much the operator can still pay out right now.
    pub fn available(env: Env) -> i128 {
        let config = load(&env);
        if config.paused {
            return 0;
        }
        (config.daily_cap - spent_window(&env).1).max(0)
    }

    /// The amount settled for a payout id, if it was paid.
    pub fn paid(env: Env, id: BytesN<16>) -> Option<i128> {
        env.storage().persistent().get(&Key::Paid(id))
    }
}

fn positive(amount: i128) -> Result<(), Error> {
    if amount > 0 {
        Ok(())
    } else {
        Err(Error::BadAmount)
    }
}

fn load(env: &Env) -> Config {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
    env.storage().instance().get(&Key::Config).unwrap()
}

fn update(env: &Env, change: impl FnOnce(&mut Config)) {
    let mut config = load(env);
    config.admin.require_auth();
    change(&mut config);
    save(env, config);
}

fn save(env: &Env, config: Config) {
    env.storage().instance().set(&Key::Config, &config);
    ConfigChanged {
        operator: config.operator,
        daily_cap: config.daily_cap,
        paused: config.paused,
    }
    .publish(env);
}

/// Hours still inside the window, and their total. Older hours are dropped, so
/// the map never holds more than 25 entries.
fn spent_window(env: &Env) -> (Map<u64, i128>, i128) {
    let stored: Map<u64, i128> = env
        .storage()
        .instance()
        .get(&Key::Spent)
        .unwrap_or(Map::new(env));
    let oldest = (env.ledger().timestamp() / HOUR).saturating_sub(WINDOW_HOURS);
    let mut kept = Map::new(env);
    let mut total = 0i128;
    for (hour, amount) in stored.iter() {
        if hour >= oldest {
            kept.set(hour, amount);
            total += amount;
        }
    }
    (kept, total)
}

#[cfg(test)]
mod test;
