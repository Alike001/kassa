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

// A real burn: 1 USDC from Arc testnet for cash-out 1, attested by Circle on 25 Dec 2026.
const ARC_BURN = '0x000000010000001a0000001b88f2890c0cd3545aa9588046ed3bc4de1abbab041b5f33192bc4d8338d01566b0000000000000000000000008fe6b999dc680ccfdd5bf7eb0974218be2542daada6f9ee0786c812344d82817ef19b648b4af120f8bd10bf658e6b99eacff24b83de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e000003e8000007d00000000100000000000000000000000036000000000000000000000000000000000000003de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e00000000000000000000000000000000000000000000000000000000000f4240000000000000000000000000c6d80b57a2e757d4735bf3a0828b1b03b13ebe3600000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000454d434b4f4e534e49454c474f355937555156374c56534e554f4b535a4553435a4a535a4f49514d3456444e595236334b4c5759464b4141414141414141414141414654584b';

test('a real attested burn decodes, and pays only its own cash-out', async () => {
  const { burnProblem, decodeMessage } = await import('../src/cctp.ts');
  const burn = decodeMessage(Buffer.from(ARC_BURN.slice(2), 'hex'));
  assert.equal(burn.sourceDomain, 26);
  assert.equal(burn.destinationDomain, 27);
  assert.equal(burn.amount, 1_000_000n);
  const address = hookRecipient(burn.hookData)!;
  assert.match(address, /^M/);
  assert.equal(burnProblem(burn, address, 10_000_000n), null);
  assert.match(burnProblem(burn, address, 20_000_000n)!, /expects 2/);
  assert.match(burnProblem(burn, muxed, 10_000_000n)!, /different Stellar address/);
  assert.match(burnProblem({ ...burn, destinationCaller: '0x' + '00'.repeat(32) }, address, 10_000_000n)!, /someone other than the forwarder/);
  assert.match(burnProblem({ ...burn, mintRecipient: burn.recipient }, address, 10_000_000n)!, /forwarder/);
});
