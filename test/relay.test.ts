// Network errors never reach a customer raw.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plain } from '../src/relay.ts';

test('network errors are said in plain words', () => {
  assert.equal(plain('HostError: Error(Auth, InvalidAction)\n\nEvent log...'), 'the signature does not match this transfer or account');
  assert.equal(plain('HostError: Error(Contract, #10)'), 'there are not enough tokens in the account');
  assert.equal(plain('HostError: Error(Storage, MissingValue)\nmore'), 'Error(Storage, MissingValue)');
});
