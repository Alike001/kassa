import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ONE, dealFromBuy, dealFromSell, format, parse } from '../src/money.ts';

const pricing = { rate: 1_500n * ONE, feeBps: 100n };

test('amounts survive a round trip and bad text is refused', () => {
  for (const text of ['0', '1', '0.0000001', '123456.789']) assert.equal(format(parse(text)), text);
  for (const text of ['', '-1', '1e3', '1.', '.5', '0.00000001', '1,000', 'NaN', '١']) assert.throws(() => parse(text), text);
});

test('selling 100 tokens at 1500 with a 1% fee buys 148500', () => {
  assert.deepEqual(dealFromSell(100n * ONE, 'token', pricing), { sell: 100n * ONE, fee: ONE, buy: 148_500n * ONE });
});

test('rounding never favours the customer, in any direction', () => {
  for (const sold of ['token', 'fiat'] as const) {
    for (let i = 0; i < 2_000; i++) {
      const step = sold === 'fiat' ? 100_000n : 1n;
      const sell = BigInt(Math.floor(Math.random() * 1e12)) * step + step;
      const { fee, buy } = dealFromSell(sell, sold, pricing);
      const net = sell - fee;
      assert.ok(fee * 10_000n >= sell * pricing.feeBps);
      assert.ok(sold === 'token' ? buy * ONE <= net * pricing.rate : buy * pricing.rate <= net * ONE);

      const want = BigInt(Math.floor(Math.random() * 1e12) + 1) * (sold === 'fiat' ? 1n : 100_000n);
      const asked = dealFromBuy(want, sold, pricing);
      assert.ok(dealFromSell(asked.sell, sold, pricing).buy >= want - (sold === 'token' ? 100_000n : 1n));
      assert.ok(sold === 'token' ? want * ONE <= (asked.sell - asked.fee) * pricing.rate : want * pricing.rate <= (asked.sell - asked.fee) * ONE);
    }
  }
});
