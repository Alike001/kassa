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
    let guard = env.register(Guard, (pk, None::<BytesN<32>>));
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

// ---- Hybrid mode: ML-DSA-65 and Ed25519, both required ---------------------

use ed25519_dalek::{Signer, SigningKey};

fn classic(seed: u8) -> SigningKey {
    SigningKey::from_bytes(&[seed; 32])
}

fn hybrid_setup() -> (Env, Address, ExpandedSigningKey<MlDsa65>, SigningKey) {
    let env = Env::default();
    let sk = key(7);
    let ck = classic(9);
    let pk = public(&env, &sk);
    let cpk = BytesN::from_array(&env, &ck.verifying_key().to_bytes());
    let guard = env.register(Guard, (pk, Some(cpk)));
    (env, guard, sk, ck)
}

fn both(env: &Env, sk: &ExpandedSigningKey<MlDsa65>, ck: &SigningKey, payload: &BytesN<32>) -> Bytes {
    let mut sig: Bytes = sign(env, sk, payload).into();
    sig.extend_from_array(&ck.sign(&payload.to_array()).to_bytes());
    sig
}

#[test]
fn hybrid_accepts_both_signatures() {
    let (env, guard, sk, ck) = hybrid_setup();
    let payload = BytesN::<32>::random(&env);
    env.try_invoke_contract_check_auth::<Error>(&guard, &payload, both(&env, &sk, &ck, &payload).into_val(&env), &Vec::new(&env))
        .unwrap();
}

#[test]
fn hybrid_refuses_the_post_quantum_signature_alone() {
    let (env, guard, sk, _) = hybrid_setup();
    let payload = BytesN::<32>::random(&env);
    let only = sign(&env, &sk, &payload);
    let result = env.try_invoke_contract_check_auth::<Error>(&guard, &payload, only.into_val(&env), &Vec::new(&env));
    assert_eq!(result, Err(Ok(Error::BadSignature)));
}

#[test]
fn hybrid_refuses_a_wrong_classic_signature() {
    let (env, guard, sk, _) = hybrid_setup();
    let payload = BytesN::<32>::random(&env);
    let sig = both(&env, &sk, &classic(10), &payload);
    assert!(env.try_invoke_contract_check_auth::<Error>(&guard, &payload, sig.into_val(&env), &Vec::new(&env)).is_err());
}

#[test]
fn hybrid_refuses_a_wrong_post_quantum_signature() {
    let (env, guard, _, ck) = hybrid_setup();
    let payload = BytesN::<32>::random(&env);
    let sig = both(&env, &key(8), &ck, &payload);
    assert!(env.try_invoke_contract_check_auth::<Error>(&guard, &payload, sig.into_val(&env), &Vec::new(&env)).is_err());
}

#[test]
fn hybrid_keys_are_stored() {
    let (env, guard, _, ck) = hybrid_setup();
    let client = GuardClient::new(&env, &guard);
    assert_eq!(client.classic_key(), Some(BytesN::from_array(&env, &ck.verifying_key().to_bytes())));
}
