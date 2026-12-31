'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { decodeQuantumJobId, isUuid } = require('./src/decoder');
const { resolveEvent } = require('./src/events');

test('canonical UUID passes through', () => {
  const id = '12345678-1234-4abc-8def-1234567890ab';
  assert.equal(decodeQuantumJobId(id), id);
  assert.equal(isUuid(id), true);
});

test('malformed encoded values are rejected safely', () => {
  assert.equal(decodeQuantumJobId(''), null);
  assert.equal(decodeQuantumJobId('not-a-valid-token'), null);
  assert.equal(decodeQuantumJobId(null), null);
});

test('event aliases resolve to QuantumOnyx routes', () => {
  assert.deepEqual(resolveEvent('Near Full Moon'), { key: 'nearfullmoon', route: 'nearfullmoon' });
  assert.deepEqual(resolveEvent('4hours'), { key: '4hours', route: 'fourhours' });
  assert.equal(resolveEvent('unknown-event'), null);
});
