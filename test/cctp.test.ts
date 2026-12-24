// The CCTP pieces that must match Circle's format byte for byte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as S from '@stellar/stellar-sdk';
import { FORWARDER, contractBytes32, hookData, hookRecipient, toStroops } from '../src/cctp.ts';

const muxed = S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(S.Keypair.random().publicKey(), '42'));

test('forwarder hook data follows Circle\'s layout', () => {
  const data = hookData(muxed);
  assert.equal(data.length, 32 + muxed.length);
  assert.deepEqual(data.subarray(0, 24), Buffer.alloc(24), 'magic is 24 zero bytes');
  assert.equal(data.readUInt32BE(24), 0, 'version 0');
  assert.equal(data.readUInt32BE(28), muxed.length, 'recipient length');
  assert.equal(data.subarray(32).toString('utf8'), muxed, 'recipient strkey');
});

test('the recipient reads back, and anything else does not', () => {
  assert.equal(hookRecipient(hookData(muxed)), muxed);
  const other = hookData(muxed);
  other[3] = 1;
  assert.equal(hookRecipient(other), undefined, 'non-zero magic');
  assert.equal(hookRecipient(hookData(muxed).subarray(0, 40)), undefined, 'cut short');
  assert.equal(hookRecipient(Buffer.from('cctp-forward')), undefined, 'too short');
});

test('the forwarder is a contract, as 32 bytes', () => {
  const b32 = contractBytes32(FORWARDER);
  assert.match(b32, /^0x[0-9a-f]{64}$/);
  assert.equal(S.StrKey.encodeContract(Buffer.from(b32.slice(2), 'hex')), FORWARDER);
});

test('6-decimal USDC becomes 7-decimal Stellar USDC exactly', () => {
  assert.equal(toStroops(1_000_000n), 10_000_000n);
  assert.equal(toStroops(1n), 10n);
});
