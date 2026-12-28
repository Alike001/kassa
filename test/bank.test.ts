// The practice bank's name enquiry, and the payee number rules a customer meets before any money moves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { practiceHolder } from '../src/fake-bank.ts';
import { fiatOf } from '../src/money-marks.ts';

test('a valid account always gets the same holder, at the bank picked', () => {
  const gt = practiceHolder('0123456789', 'NGN', '058');
  assert.ok(gt && gt.bank === 'GTBank' && gt.practice);
  assert.deepEqual(practiceHolder('0123456789', 'NGN', '058'), gt);
  assert.equal(practiceHolder('0123456789', 'NGN', '999'), undefined, 'not a bank');
  const ke = practiceHolder('0712 345 678', 'KES');
  assert.ok(ke && ke.bank === 'M-Pesa');
  assert.deepEqual(practiceHolder('+254 712 345 678', 'KES'), ke);
});

test('a Nigerian account number is 10 digits; an M-Pesa number is a Safaricom number', () => {
  const ng = fiatOf('NGN');
  assert.equal(ng.account('0123456789'), '0123456789');
  for (const wrong of ['12345', '01234567890', '012345678']) assert.equal(ng.account(wrong), undefined, wrong);
  const ke = fiatOf('KES');
  assert.equal(ke.account('0712 345 678'), '0712345678');
  assert.equal(ke.account('254112345678'), '0112345678');
  assert.equal(ke.account('712345678'), '0712345678');
  for (const wrong of ['0512345678', '07123456', '12345']) assert.equal(ke.account(wrong), undefined, wrong);
});
