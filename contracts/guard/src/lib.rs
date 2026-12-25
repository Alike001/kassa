#![no_std]
//! Kassa guard: a Stellar account that only a post-quantum key can sign for.
//!
//! The guard is a custom account contract (`__check_auth`). It holds one
//! ML-DSA-65 public key (FIPS 204, NIST category 3) and approves an action
//! only when it carries a valid ML-DSA signature over the action's signature
//! payload. Protocol 30 added ML-DSA verification to Soroban, so the check
//! runs on chain.
//!
//! Kassa makes a guard the vault's admin. The admin can change the cap,
//! replace the server key and sweep money to cold storage, so it is the key
//! worth stealing. With a guard, a future quantum computer that breaks
//! Ed25519 keys still cannot act as the admin.
//!
//! Hybrid mode: a guard can also hold an Ed25519 key, and then it needs both
//! signatures on every action, so a break in either scheme alone is not
//! enough. SDF plans this "hybrid signing" for classic accounts in 2027
//! (Quantum Preparedness Update, 4 Dec 2026); a contract account can do it
//! now. The signature is the ML-DSA signature (3309 bytes), followed in
//! hybrid mode by the Ed25519 signature (64 bytes).

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractevent, contractimpl, contracttype,
    crypto::Hash,
    Bytes, BytesN, Env, Vec,
};

/// ML-DSA-65 public key length in bytes.
pub const PUBLIC_KEY_LEN: u32 = 1952;
/// ML-DSA-65 signature length in bytes.
pub const SIGNATURE_LEN: u32 = 3309;
/// Ed25519 signature length in bytes.
pub const CLASSIC_LEN: u32 = 64;

const LEDGERS_PER_DAY: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * LEDGERS_PER_DAY;
const TTL_EXTEND: u32 = 90 * LEDGERS_PER_DAY;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// The guard has no key yet.
    NoKey = 201,
    /// The signature is not one ML-DSA signature, or, in hybrid mode, not
    /// an ML-DSA signature followed by an Ed25519 one.
    BadSignature = 202,
}

#[contracttype]
enum Key {
    PublicKey,
    Classic,
}

#[contractevent]
pub struct KeyRotated {
    pub public_key: BytesN<1952>,
}

#[contractevent]
pub struct ClassicKeySet {
    pub classic: Option<BytesN<32>>,
}

#[contract]
pub struct Guard;

#[contractimpl]
impl Guard {
    /// `classic`, when given, turns on hybrid mode: every action then needs
    /// an Ed25519 signature from this key as well as the ML-DSA one.
    pub fn __constructor(env: Env, public_key: BytesN<1952>, classic: Option<BytesN<32>>) {
        let storage = env.storage().instance();
        storage.set(&Key::PublicKey, &public_key);
        if let Some(classic) = classic {
            storage.set(&Key::Classic, &classic);
        }
    }

    /// Turn hybrid mode on (with a new Ed25519 key) or off. Signed like any
    /// other action, so in hybrid mode it needs both current keys.
    pub fn set_classic(env: Env, classic: Option<BytesN<32>>) {
        env.current_contract_address().require_auth();
        let storage = env.storage().instance();
        match &classic {
            Some(key) => storage.set(&Key::Classic, key),
            None => storage.remove(&Key::Classic),
        }
        ClassicKeySet { classic }.publish(&env);
    }

    pub fn classic_key(env: Env) -> Option<BytesN<32>> {
        env.storage().instance().get(&Key::Classic)
    }

    /// Replace the key. The guard must approve this itself, so only the
    /// current key can sign it.
    pub fn rotate(env: Env, public_key: BytesN<1952>) {
        env.current_contract_address().require_auth();
        env.storage().instance().set(&Key::PublicKey, &public_key);
        KeyRotated { public_key }.publish(&env);
    }

    pub fn public_key(env: Env) -> Option<BytesN<1952>> {
        env.storage().instance().get(&Key::PublicKey)
    }
}

#[contractimpl]
impl CustomAccountInterface for Guard {
    type Signature = Bytes;
    type Error = Error;

    /// Approve only with a valid ML-DSA-65 signature over the payload (empty
    /// context string), and in hybrid mode a valid Ed25519 signature over the
    /// same payload after it. A bad signature traps the host call.
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signature: Bytes,
        _auth_contexts: Vec<Context>,
    ) -> Result<(), Error> {
        let storage = env.storage().instance();
        let public_key: BytesN<1952> = storage.get(&Key::PublicKey).ok_or(Error::NoKey)?;
        let classic: Option<BytesN<32>> = storage.get(&Key::Classic);
        storage.extend_ttl(TTL_THRESHOLD, TTL_EXTEND);

        let expected = SIGNATURE_LEN + if classic.is_some() { CLASSIC_LEN } else { 0 };
        if signature.len() != expected {
            return Err(Error::BadSignature);
        }
        let post_quantum: BytesN<3309> = signature.slice(0..SIGNATURE_LEN).try_into().map_err(|_| Error::BadSignature)?;
        let message: Bytes = signature_payload.to_bytes().into();
        env.crypto()
            .ml_dsa_65_verify(&public_key, &message, &post_quantum, &Bytes::new(&env));
        if let Some(classic) = classic {
            let ed25519: BytesN<64> = signature.slice(SIGNATURE_LEN..expected).try_into().map_err(|_| Error::BadSignature)?;
            env.crypto().ed25519_verify(&classic, &message, &ed25519);
        }
        Ok(())
    }
}

#[cfg(test)]
mod test;
