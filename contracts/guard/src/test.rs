extern crate std;

use super::*;
use ml_dsa::{ExpandedSigningKey, MlDsa65};
use soroban_sdk::{testutils::BytesN as _, xdr::ToXdr, Address};

fn key(seed: u8) -> ExpandedSigningKey<MlDsa65> {
    ExpandedSigningKey::<MlDsa65>::from_seed(&[seed; 32].into())
}

fn public(env: &Env, sk: &ExpandedSigningKey<MlDsa65>) -> BytesN<1952> {
    let encoded = sk.verifying_key().encode();
    BytesN::from_array(env, &encoded.as_slice().try_into().unwrap())
}

fn sign(env: &Env, sk: &ExpandedSigningKey<MlDsa65>, payload: &BytesN<32>) -> BytesN<3309> {
    let sig = sk.sign_deterministic(&payload.to_array(), &[]).unwrap();
    BytesN::from_array(env, &sig.encode().as_slice().try_into().unwrap())
}

fn setup() -> (Env, Address, ExpandedSigningKey<MlDsa65>) {
    let env = Env::default();
    let sk = key(7);
    let pk = public(&env, &sk);
    let guard = env.register(Guard, (pk,));
    (env, guard, sk)
}

#[test]
fn accepts_its_own_key() {
    let (env, guard, sk) = setup();
    let payload = BytesN::<32>::random(&env);
    let signature = sign(&env, &sk, &payload);
    env.try_invoke_contract_check_auth::<Error>(&guard, &payload, signature.into_val(&env), &Vec::new(&env))
        .unwrap();
}

#[test]
fn refuses_another_key() {
    let (env, guard, _) = setup();
    let payload = BytesN::<32>::random(&env);
    let signature = sign(&env, &key(8), &payload);
    let result = env.try_invoke_contract_check_auth::<Error>(&guard, &payload, signature.into_val(&env), &Vec::new(&env));
    assert!(result.is_err());
}

#[test]
fn refuses_a_signature_for_another_payload() {
    let (env, guard, sk) = setup();
    let signed = BytesN::<32>::random(&env);
    let other = BytesN::<32>::random(&env);
    let signature = sign(&env, &sk, &signed);
    let result = env.try_invoke_contract_check_auth::<Error>(&guard, &other, signature.into_val(&env), &Vec::new(&env));
    assert!(result.is_err());
}

#[test]
fn public_key_is_stored() {
    let (env, guard, sk) = setup();
    let client = GuardClient::new(&env, &guard);
    assert_eq!(client.public_key(), Some(public(&env, &sk)));
    let _ = guard.to_xdr(&env);
}

use soroban_sdk::IntoVal;
