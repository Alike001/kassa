// The price guard's rules, on real readings taken on 25 Dec 2026, then bent.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judge, type Readings } from '../src/prices.ts';
import { format } from '../src/money.ts';

const NOW = 1798184116;
const real = (): Readings => ({
  ngn: [
    { price: 71674142657n, timestamp: 1798183800 },
    { price: 71674141222n, timestamp: 1798183500 },
    { price: 71674139791n, timestamp: 1798183200 },
    { price: 71657326842n, timestamp: 1798182600 },
  ],
  publicNgn: { rate: 1395.704649, timestamp: 1798156951 },
  usdcReflector: { price: 99968512985019n, timestamp: 1798183800 },
  usdcRedstone: { price: 99968973n * 1_000_000n, timestamp: 1798184004 },
});

test('real, agreeing prices give a rate: about 1395 naira per USDC', () => {
  const v = judge(real(), NOW);
  assert.deepEqual(v.problems, []);
  assert.ok(v.rate! > 1394n * 10_000_000n && v.rate! < 1396n * 10_000_000n, format(v.rate!));
});

test('a stale naira price is refused', () => {
  const v = judge(real(), NOW + 20 * 60);
  assert.equal(v.rate, undefined);
  assert.match(v.problems.join(), /naira price is stale/);
});

test('sources that disagree are refused', () => {
  const r = real();
  r.publicNgn.rate = 1500; // a 7% gap: the parallel market, or a broken feed
  assert.match(judge(r, NOW).problems.join(), /naira sources disagree by 7\.\d+%/);
});

test('a Kenya desk names the shilling when it refuses', () => {
  const r = real();
  r.publicNgn.rate = 1500;
  const v = judge(r, NOW, 'KES');
  assert.match(v.problems.join(), /shilling sources disagree/);
  assert.ok('kes_per_dollar' in v.evidence);
});

test('a sudden naira jump is refused, even if the sources then agree', () => {
  const r = real();
  r.ngn[0]!.price = (r.ngn[0]!.price * 95n) / 100n;
  r.publicNgn.rate = 1395.70 / 0.95;
  const v = judge(r, NOW);
  assert.equal(v.rate, undefined);
  assert.match(v.problems.join(), /naira moved 5\.\d+% in 5 minutes/);
});

test('USDC off its peg is refused', () => {
  const r = real();
  r.usdcReflector.price = 96n * 10n ** 12n;
  r.usdcRedstone.price = 96n * 10n ** 12n;
  assert.match(judge(r, NOW).problems.join(), /USDC is 4\.\d+% off its dollar peg/);
});

test('USDC oracles that disagree are refused', () => {
  const r = real();
  r.usdcRedstone.price = 101n * 10n ** 12n;
  assert.match(judge(r, NOW).problems.join(), /USDC oracles disagree by 1\.\d+%/);
});

test('no naira price at all is refused', () => {
  assert.deepEqual(judge({ ...real(), ngn: [] }, NOW).problems, ['the naira oracle has no price']);
});

test('a desk whose guard says no refuses the cash-out, and quotes the guard\'s rate when it says yes', async () => {
  const { desk } = await import('./helpers.ts');
  const { Refused } = await import('../src/engine.ts');
  const d = desk();
  d.engine.guard = { rate: () => { throw new Refused('Kassa is not quoting right now: the naira price is stale.'); } };
  assert.throws(() => d.cashOut('5'), /naira price is stale/);
  d.engine.guard = { rate: () => 1395n * 10_000_000n };
  const t = d.cashOut('5');
  assert.equal(t.amount_out, String(6905_2500000n)); // 5 USDC less 1% at 1395
});
