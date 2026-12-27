// The practice bank's name enquiry: a customer sees who will be paid before any money moves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { practiceHolder } from '../src/fake-bank.ts';

test('a valid account always gets the same holder, in its country', () => {
  const ng = practiceHolder('0123456789', 'NGN');
  assert.ok(ng && ng.bank === 'Practice Bank');
  assert.deepEqual(practiceHolder('0123456789', 'NGN'), ng);
  const ke = practiceHolder('0712 345 678', 'KES');
  assert.ok(ke && ke.bank === 'M-Pesa (practice)');
  assert.deepEqual(practiceHolder('254712345678', 'KES'), ke);
});

test('a wrong number gets no name', () => {
  assert.equal(practiceHolder('12345', 'NGN'), undefined);
  assert.equal(practiceHolder('0512345678', 'KES'), undefined);
});
