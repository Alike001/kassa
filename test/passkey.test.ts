// The pieces that turn a browser passkey's output into what the wallet contract checks.
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import { test } from 'node:test';
import { derToRaw, lowS, rawPublicKey } from '../src/passkey.ts';
import { decodeEntries, encodeEntries } from '../src/sep45.ts';
import * as S from '@stellar/stellar-sdk';

const ORDER = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const sOf = (rs: Buffer) => BigInt(`0x${rs.subarray(32).toString('hex')}`);

test('a DER signature from a browser becomes the same r || s', () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  for (let i = 0; i < 20; i++) {
    const message = Buffer.from(`message ${i}`);
    const der = sign('sha256', message, privateKey);
    const raw = derToRaw(der);
    assert.equal(raw.length, 64);
    assert.ok(verify('sha256', message, { key: privateKey, dsaEncoding: 'ieee-p1363' }, raw));
  }
});

test('a high s is flipped to the low one, and still verifies', () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const message = Buffer.from('payload');
  const raw = sign('sha256', message, { key: privateKey, dsaEncoding: 'ieee-p1363' });
  const high = Buffer.concat([raw.subarray(0, 32), Buffer.from((ORDER - sOf(lowS(raw))).toString(16).padStart(64, '0'), 'hex')]);
  assert.ok(sOf(high) > ORDER / 2n);
  const fixed = lowS(high);
  assert.ok(sOf(fixed) <= ORDER / 2n);
  assert.ok(verify('sha256', message, { key: privateKey, dsaEncoding: 'ieee-p1363' }, fixed));
});

test('the raw key is read from the SPKI key a browser returns', () => {
  const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  const raw = rawPublicKey(publicKey.export({ format: 'der', type: 'spki' }));
  assert.deepEqual(raw, Buffer.concat([Buffer.from([4]), Buffer.from(x!, 'base64url'), Buffer.from(y!, 'base64url')]));
});

test('a list of authorization entries survives the trip through base64', () => {
  const C = S.StrKey.encodeContract(Buffer.alloc(32, 3));
  const entry = new S.xdr.SorobanAuthorizationEntry({
    credentials: S.xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
    rootInvocation: new S.xdr.SorobanAuthorizedInvocation({
      function: S.xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(new S.xdr.InvokeContractArgs({
        contractAddress: new S.Address(C).toScAddress(), functionName: 'web_auth_verify', args: [],
      })),
      subInvocations: [],
    }),
  });
  const encoded = encodeEntries([entry, entry]);
  assert.equal(Buffer.from(encoded, 'base64').readUInt32BE(0), 2, 'starts with the count, like Anchor Platform');
  const back = decodeEntries(encoded);
  assert.equal(back.length, 2);
  assert.deepEqual(Buffer.from(back[1]!.toXDR()), Buffer.from(entry.toXDR()));
});
