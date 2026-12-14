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

import { pickCountry } from '../src/zone-countries.js';
test('the country is picked from the address, the time zone and the language', () => {
  assert.equal(pickCountry({ ip: 'GB', tz: 'Africa/Lagos' }), 'NG'); // address abroad, phone on Lagos time
  assert.equal(pickCountry({ ip: 'GB', tz: 'Africa/Lagos', langs: 'en-GB' }), 'NG'); // UK clock differs in winter
  assert.equal(pickCountry({ ip: 'GH', tz: 'Atlantic/Reykjavik' }), 'GH'); // Windows laptop in Ghana stays Ghana
  assert.equal(pickCountry({ ip: 'CM', tz: 'Africa/Lagos' }), 'CM'); // Windows laptop in Cameroon stays Cameroon
  assert.equal(pickCountry({ ip: 'CM', tz: 'Africa/Lagos', langs: 'en-NG,en' }), 'NG'); // the language says Nigeria
  assert.equal(pickCountry({ ip: 'NG', tz: 'Africa/Lagos', langs: 'fr-CM' }), 'CM');
  assert.equal(pickCountry({ ip: 'NG', tz: 'Africa/Douala' }), 'CM'); // a Cameroon phone with a Nigerian address
  assert.equal(pickCountry({ ip: 'NG', tz: 'Africa/Porto-Novo' }), 'BJ');
  assert.equal(pickCountry({ ip: '', tz: 'Africa/Lagos' }), 'NG');
  assert.equal(pickCountry({ ip: 'NG', tz: 'UTC' }), 'NG');
  assert.equal(pickCountry({ ip: 'US', tz: 'America/Chicago' }), 'US');
});
