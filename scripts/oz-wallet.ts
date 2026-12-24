// An OpenZeppelin smart account (stellar-accounts v0.8.0) made with Stellar's
// Smart Account Kit, for tests. Its signer is an Ed25519 key checked by the
// kit's verifier contract; a spending-limit policy caps what any app can move
// out of it.
import { randomBytes } from 'node:crypto';
import * as S from '@stellar/stellar-sdk';
import { Ed25519Signer, KNOWN_AUTH_DIGEST_SCHEMES, computeEntryAuthDigest, createCallContractContext, signAuthEntryWithSigners, signerToScVal } from 'smart-account-kit';
import { Client as SmartAccount } from 'smart-account-kit-bindings';
import { PASSPHRASE, authAddress, rpc } from '../src/chain.ts';

/** stellar-accounts v0.8.0, the build Smart Account Kit deploys by default. */
export const OZ_ACCOUNT_WASM = 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1';
/** Testnet contracts the kit's demo uses. */
export const ED25519_VERIFIER = 'CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4';
export const SPENDING_LIMIT_POLICY = 'CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5';
const RPC = 'https://soroban-testnet.stellar.org';

export class OzWallet {
  readonly signer = new Ed25519Signer(S.Keypair.random(), ED25519_VERIFIER);
  address = '';
  readonly code = OZ_ACCOUNT_WASM;

  /** The token whose transfers are capped, once `limit` has run. */
  limitedToken = '';

  async deploy(payer: S.Keypair) {
    const deploy = await SmartAccount.deploy({ signers: [this.signer.signer], policies: new Map() }, {
      ...this.#options(payer),
      wasmHash: OZ_ACCOUNT_WASM,
      salt: randomBytes(32),
    });
    const { result } = await deploy.signAndSend();
    this.address = (result as unknown as { options: { contractId: string } }).options.contractId;
    return this.address;
  }

  /**
   * Adds context rule 1: transfers of `token` need this signer and pass the
   * official spending-limit policy, at most `perDay` (in stroops) a day.
   */
  async limit(payer: S.Keypair, token: string, perDay: bigint) {
    const account = new SmartAccount({ ...this.#options(payer), contractId: this.address });
    const policies = new Map([[SPENDING_LIMIT_POLICY, S.xdr.ScVal.scvMap([
      new S.xdr.ScMapEntry({ key: S.xdr.ScVal.scvSymbol('period_ledgers'), val: S.nativeToScVal(17_280, { type: 'u32' }) }),
      new S.xdr.ScMapEntry({ key: S.xdr.ScVal.scvSymbol('spending_limit'), val: S.nativeToScVal(perDay, { type: 'i128' }) }),
    ])]]);
    const tx = await account.add_context_rule({
      context_type: createCallContractContext(token),
      name: 'Kassa cash-outs',
      valid_until: undefined,
      signers: [this.signer.signer],
      policies,
    } as never);
    const latest = (await rpc.getLatestLedger()).sequence;
    await tx.signAuthEntries({ address: this.address, authorizeEntry: (entry) => this.#signAdmin(entry, latest + 60) });
    // The signature adds reads (the verifier, the policy), so simulate again before sending.
    await tx.simulate();
    const sent = await tx.signAndSend();
    const status = sent.getTransactionResponse?.status;
    if (status !== 'SUCCESS') throw new Error(`adding the spending-limit rule failed: ${status}`);
    const rule = sent.result as unknown as { id: number };
    if (rule.id !== 1) throw new Error(`expected the new rule to be 1, got ${rule.id}`);
    this.limitedToken = token;
  }

  #options(payer: S.Keypair) {
    return {
      rpcUrl: RPC,
      networkPassphrase: PASSPHRASE,
      publicKey: payer.publicKey(),
      signTransaction: S.contract.basicNodeSigner(payer, PASSPHRASE).signTransaction,
    };
  }

  #sign(entry: S.xdr.SorobanAuthorizationEntry, validUntil: number, rule: number) {
    return signAuthEntryWithSigners(entry.toXDR('base64'), [this.signer], {
      networkPassphrase: PASSPHRASE,
      authDigestScheme: KNOWN_AUTH_DIGEST_SCHEMES[OZ_ACCOUNT_WASM]!,
      contextRuleIds: [rule],
      expiration: validUntil,
    }).then((signed) => S.xdr.SorobanAuthorizationEntry.fromXDR(signed, 'base64'));
  }

  /**
   * A change to the wallet itself, signed under the default rule. The kit's
   * generic helper refuses these on purpose (its admin path expects a
   * passkey session), so this builds the same auth payload directly from the
   * kit's digest.
   */
  async #signAdmin(entry: S.xdr.SorobanAuthorizationEntry, validUntil: number) {
    const { authDigest } = computeEntryAuthDigest(PASSPHRASE, entry, validUntil, [0], KNOWN_AUTH_DIGEST_SCHEMES[OZ_ACCOUNT_WASM]!);
    const signature = this.signer.signAuthDigest(Buffer.from(authDigest));
    const payload = S.xdr.ScVal.scvMap([
      new S.xdr.ScMapEntry({ key: S.xdr.ScVal.scvSymbol('context_rule_ids'), val: S.xdr.ScVal.scvVec([S.xdr.ScVal.scvU32(0)]) }),
      new S.xdr.ScMapEntry({ key: S.xdr.ScVal.scvSymbol('signers'), val: S.xdr.ScVal.scvMap([
        new S.xdr.ScMapEntry({ key: S.xdr.ScVal.fromXDR(signerToScVal(this.signer.signer).toXDR()), val: S.xdr.ScVal.scvBytes(signature) }),
      ]) }),
    ]);
    return S.authorizeEntry(entry, async () => ({ signatureScVal: payload }), validUntil, PASSPHRASE);
  }

  /** Signs with rule 1 for a transfer of the limited token, else the default rule 0. */
  signEntry(entry: S.xdr.SorobanAuthorizationEntry, validUntil: number) {
    const fn = entry.rootInvocation.function as unknown as { contractFn?: S.xdr.InvokeContractArgs };
    const target = fn.contractFn && S.Address.fromScAddress(fn.contractFn.contractAddress).toString();
    return this.#sign(entry, validUntil, this.limitedToken && target === this.limitedToken ? 1 : 0);
  }

  signAll(entries: S.xdr.SorobanAuthorizationEntry[], validUntil: number) {
    return Promise.all(entries.map((entry) => authAddress(entry) === this.address ? this.signEntry(entry, validUntil) : entry));
  }
}
