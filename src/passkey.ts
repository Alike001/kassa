// A passkey wallet driven from Node, for the tests and the practice desk.
// It is a wallet made with Stellar's passkey-kit (github.com/stellar/passkey-kit):
// the same contract code browsers deploy, already on testnet and mainnet.
// It signs exactly what a browser passkey signs (WebAuthn data over P-256),
// so the contract cannot tell the difference.
import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import * as S from '@stellar/stellar-sdk';
import { authAddress, PASSPHRASE, rpc, send, submit } from './chain.ts';

/** passkey-kit's smart wallet, release 0.17.0 (docs/deployments-2026-09-01.md). */
export const PASSKEY_KIT_WALLET = '97ce047884106b1c6c3bb40b8973cc48db1c4dad95c9e20462bf2c701daa764e';
/**
 * The July 2026 build (docs/deployments-testnet-2026-07-11.md). It signs the
 * same way but keeps less data per wallet, so it is cheaper to create. Used
 * only when testnet refuses the current build on fee: in December 2026 its
 * storage fees rose so far that creating a current wallet costs more than one
 * transaction may pay.
 */
export const PASSKEY_KIT_WALLET_JULY = 'fdefad64b96837147e1c333e51f537b696eab925e9f147e63d597c04e3c903f0';
const ORDER = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest();

/** The 32 bytes a contract account signs to authorize one entry. */

/** The contract's Signature struct: fields in name order, as the network expects. */
export function passkeySignature(authenticatorData: Uint8Array, clientDataJson: Uint8Array, rs: Uint8Array): S.xdr.ScVal {
  return S.xdr.ScVal.scvMap([
    ['authenticator_data', authenticatorData],
    ['client_data_json', clientDataJson],
    ['signature', rs],
  ].map(([key, value]) => new S.xdr.ScMapEntry({ key: S.xdr.ScVal.scvSymbol(key as string), val: S.xdr.ScVal.scvBytes(Buffer.from(value as Uint8Array)) })));
}

/** Browsers may give a "high" s; the network only accepts the low one. */
export function lowS(rs: Uint8Array): Buffer {
  const r = Buffer.from(rs.subarray(0, 32));
  let s = BigInt(`0x${Buffer.from(rs.subarray(32)).toString('hex')}`);
  if (s > ORDER / 2n) s = ORDER - s;
  return Buffer.concat([r, Buffer.from(s.toString(16).padStart(64, '0'), 'hex')]);
}

/** Browsers return ECDSA signatures in DER; the contract wants r || s. */
export function derToRaw(der: Uint8Array): Buffer {
  const d = Buffer.from(der);
  if (d[0] !== 0x30) throw new Error('not a DER signature');
  let at = 2;
  const part = () => {
    if (d[at] !== 0x02) throw new Error('not a DER signature');
    const length = d[at + 1]!;
    const value = d.subarray(at + 2, at + 2 + length);
    at += 2 + length;
    const trimmed = value.subarray(Math.max(0, value.length - 32));
    return Buffer.concat([Buffer.alloc(32 - trimmed.length), trimmed]);
  };
  return Buffer.concat([part(), part()]);
}

/** The uncompressed P-256 key at the end of the SPKI key a browser gives for a new passkey. */
export function rawPublicKey(spki: Uint8Array): Buffer {
  const key = Buffer.from(spki).subarray(-65);
  if (key.length !== 65 || key[0] !== 4) throw new Error('not a P-256 public key');
  return key;
}

// passkey-kit's contract types, written as the network stores them.
const sym = (name: string) => S.xdr.ScVal.scvSymbol(name);
const vec = (...items: S.xdr.ScVal[]) => S.xdr.ScVal.scvVec(items);
const variant = (name: string, ...fields: S.xdr.ScVal[]) => vec(sym(name), ...fields);
const field = (key: string, val: S.xdr.ScVal) => new S.xdr.ScMapEntry({ key: sym(key), val });
const networkId = () => sha256(Buffer.from(PASSPHRASE));

/** Signer::Secp256r1(key_id, public_key, expiration: none, limits: none, Persistent) */
function secp256r1Signer(keyId: Buffer, publicKey: Buffer) {
  return variant('Secp256r1', S.xdr.ScVal.scvBytes(keyId), S.xdr.ScVal.scvBytes(publicKey),
    vec(S.xdr.ScVal.scvVoid()), vec(S.xdr.ScVal.scvVoid()), variant('Persistent'));
}

/** The contract address `deployer` gets for `salt`, known before it exists. */
export function contractAddress(deployer: string, salt: Buffer) {
  const preimage = S.xdr.HashIdPreimage.envelopeTypeContractId(new S.xdr.HashIdPreimageContractId({
    networkId: networkId(),
    contractIdPreimage: S.xdr.ContractIdPreimage.contractIdPreimageFromAddress(new S.xdr.ContractIdPreimageFromAddress({
      address: new S.Address(deployer).toScAddress(), salt,
    })),
  }));
  return S.StrKey.encodeContract(sha256(preimage.toXDR()));
}

export class PasskeyWallet {
  readonly #key: KeyObject;
  readonly publicKey: Buffer;
  /** The passkey's credential id; passkey-kit keys signers by it. */
  readonly keyId = randomBytes(16);
  address = '';

  constructor() {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    this.#key = privateKey;
    const { x, y } = publicKey.export({ format: 'jwk' });
    this.publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(x!, 'base64url'), Buffer.from(y!, 'base64url')]);
  }

  /** A WebAuthn assertion over `payload`, as a browser would make it. */
  assert(payload: Buffer, origin = 'https://kassa.example') {
    const clientData = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: payload.toString('base64url'), origin }));
    // rpIdHash, flags (user present + verified), sign count
    const authenticatorData = Buffer.concat([sha256(Buffer.from(new URL(origin).hostname)), Buffer.from([5, 0, 0, 0, 1])]);
    const rs = sign('sha256', Buffer.concat([authenticatorData, sha256(clientData)]), { key: this.#key, dsaEncoding: 'ieee-p1363' });
    return passkeySignature(authenticatorData, clientData, lowS(rs));
  }

  /**
   * Deploys a passkey-kit wallet for this passkey; `payer` covers the fees.
   * passkey-kit asks for a "genesis" proof: the passkey signs a commitment to
   * this exact signer, at this exact address, on this network.
   */
  async deploy(payer: S.Keypair) {
    try {
      return await this.#create(payer, PASSKEY_KIT_WALLET);
    } catch (error) {
      if (!String(error).includes('exceeds the maximum uint32')) throw error;
      return this.#create(payer, PASSKEY_KIT_WALLET_JULY);
    }
  }

  /** The wasm hash the wallet runs. */
  code = '';

  async #create(payer: S.Keypair, code: string) {
    const salt = randomBytes(32);
    const address = contractAddress(payer.publicKey(), salt);
    const signer = secp256r1Signer(this.keyId, this.publicKey);
    const constructorArgs: S.xdr.ScVal[] = [signer];
    if (code === PASSKEY_KIT_WALLET) {
      const commitment = S.xdr.ScVal.scvMap([
        field('contract', new S.Address(address).toScVal()),
        field('domain', sym('secp256r1_genesis_v1')),
        field('network_id', S.xdr.ScVal.scvBytes(networkId())),
        field('purpose', variant('Genesis')),
        field('signer', signer),
      ]);
      constructorArgs.push(this.assert(sha256(commitment.toXDR())));
    }
    const created = await send(payer, S.Operation.createCustomContract({
      address: new S.Address(payer.publicKey()), wasmHash: Buffer.from(code, 'hex'), salt, constructorArgs,
    }));
    this.address = S.scValToNative(created.value!) as string;
    if (this.address !== address) throw new Error('the wallet landed at an unexpected address');
    this.code = code;
    return this.address;
  }

  /**
   * Signs one entry: Signatures({ SignerKey::Secp256r1(key_id): Signature::Secp256r1(..) }).
   * The SDK builds the payload, so both the older address credentials and the
   * address-bound V2 ones of protocol 30 (CAP-71) are signed correctly.
   */
  signEntry(entry: S.xdr.SorobanAuthorizationEntry, validUntil: number) {
    return S.authorizeEntry(entry, async (_preimage, payload) => ({
      signatureScVal: vec(S.xdr.ScVal.scvMap([new S.xdr.ScMapEntry({
        key: variant('Secp256r1', S.xdr.ScVal.scvBytes(this.keyId)),
        val: variant('Secp256r1', this.assert(Buffer.from(payload))),
      })])),
    }), validUntil, PASSPHRASE);
  }

  /** Signs every entry that belongs to this wallet. */
  signAll(entries: S.xdr.SorobanAuthorizationEntry[], validUntil: number) {
    return Promise.all(entries.map((entry) => authAddress(entry) === this.address ? this.signEntry(entry, validUntil) : entry));
  }

  /** Sends tokens from the wallet. `payer` submits the transaction and pays its fee. */
  async transfer(payer: S.Keypair, token: string, to: string, units: bigint) {
    const args = [new S.Address(this.address).toScVal(), new S.Address(to).toScVal(), S.nativeToScVal(units, { type: 'i128' })];
    const call = new S.Contract(token).call('transfer', ...args);
    const draft = new S.TransactionBuilder(await rpc.getAccount(payer.publicKey()), { fee: '1000000', networkPassphrase: PASSPHRASE })
      .addOperation(call).setTimeout(60).build();
    const simulated = await rpc.simulateTransaction(draft);
    if (S.rpc.Api.isSimulationError(simulated)) throw new Error(simulated.error);
    const validUntil = (await rpc.getLatestLedger()).sequence + 60;
    const auth = await this.signAll(simulated.result!.auth, validUntil);
    const func = S.xdr.HostFunction.hostFunctionTypeInvokeContract(new S.xdr.InvokeContractArgs({
      contractAddress: new S.Address(token).toScAddress(), functionName: 'transfer', args,
    }));
    // Simulate again with the signatures, so the fee covers checking them.
    const signedDraft = new S.TransactionBuilder(await rpc.getAccount(payer.publicKey()), { fee: '1000000', networkPassphrase: PASSPHRASE })
      .addOperation(S.Operation.invokeHostFunction({ func, auth })).setTimeout(60).build();
    const prepared = await rpc.prepareTransaction(signedDraft);
    prepared.sign(payer);
    return submit(prepared);
  }
}
