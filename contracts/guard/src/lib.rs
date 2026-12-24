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

const LEDGERS_PER_DAY: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * LEDGERS_PER_DAY;
const TTL_EXTEND: u32 = 90 * LEDGERS_PER_DAY;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    /// The guard has no key yet.
    NoKey = 201,
}

#[contracttype]
enum Key {
    PublicKey,
}

#[contractevent]
pub struct KeyRotated {
    pub public_key: BytesN<1952>,
}

#[contract]
pub struct Guard;

#[contractimpl]
impl Guard {
    pub fn __constructor(env: Env, public_key: BytesN<1952>) {
        env.storage().instance().set(&Key::PublicKey, &public_key);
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
    type Signature = BytesN<3309>;
    type Error = Error;

    /// Approve only with a valid ML-DSA-65 signature over the payload, with
    /// an empty context string. A bad signature traps the host call.
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signature: BytesN<3309>,
        _auth_contexts: Vec<Context>,
    ) -> Result<(), Error> {
        let storage = env.storage().instance();
        let public_key: BytesN<1952> = storage.get(&Key::PublicKey).ok_or(Error::NoKey)?;
        storage.extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        let message: Bytes = signature_payload.to_bytes().into();
        env.crypto()
            .ml_dsa_65_verify(&public_key, &message, &signature, &Bytes::new(&env));
        Ok(())
    }
}

#[cfg(test)]
mod test;
