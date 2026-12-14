import test from 'node:test';
import assert from 'node:assert/strict';
import { countryOfZone, zonesOf } from '../src/zone-countries.js';

test('time zones map to the right country, old names included', () => {
  assert.equal(countryOfZone('Africa/Lagos'), 'NG');
  assert.equal(countryOfZone('Africa/Accra'), 'GH');
  assert.equal(countryOfZone('Africa/Douala'), 'CM');
  assert.equal(countryOfZone('Europe/London'), 'GB');
  assert.equal(countryOfZone('Asia/Calcutta'), 'IN');
  assert.equal(countryOfZone('UTC'), '');
  assert.equal(countryOfZone(undefined), '');
  assert.deepEqual(zonesOf('NG'), ['Africa/Lagos']);
  assert.ok(zonesOf('US').includes('America/New_York'));
  assert.deepEqual(zonesOf(''), []);
});
