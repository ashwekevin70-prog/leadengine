import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readSheet, findColumns, countryFromPhone } from '../src/sheet.js';
const fx = f => fs.readFileSync(new URL('./fixtures/' + f, import.meta.url));

test('reads a Meta-style Excel file and finds the columns by name', () => {
  const rows = readSheet(fx('meta-leads.xlsx'));
  assert.equal(rows.length, 6); // the empty row is dropped
  assert.deepEqual(rows[2].slice(3), ['Grace & Mercy <Owusu>', 'grace@example.org', '+233 24 123 4567']);
  assert.equal(rows[5][3], 'Émile Ñoño');
  const c = findColumns(rows[0]);
  assert.deepEqual([c.header, c.name, c.email, c.phone, c.country], [true, 3, 4, 5, -1]);
});
test('first and last name columns, and "Email Address"', () => {
  const c = findColumns(readSheet(fx('split-name.xlsx'))[0]);
  assert.deepEqual([c.first, c.last, c.email, c.country, c.name], [0, 1, 2, 3, -1]);
});
test('reads UTF-16 tab-separated files (a Meta export format)', () => {
  assert.deepEqual(readSheet(fx('meta-utf16.csv')), [['full_name', 'email', 'phone_number'], ['Kwame', 'kwame@example.com', 'p:+254712345678']]);
});
test('plain CSV with and without a header still works', () => {
  assert.deepEqual(readSheet(Buffer.from('Name,Email\nAda,ada@x.com\n')), [['Name', 'Email'], ['Ada', 'ada@x.com']]);
  const c = findColumns(['Ada', 'ada@x.com', 'Ghana']);
  assert.deepEqual([c.header, c.name, c.email, c.country], [false, 0, 1, 2]);
});
test('country from phone numbers, never from local numbers', () => {
  assert.equal(countryFromPhone('p:+2348062226124'), 'Nigeria');
  assert.equal(countryFromPhone('2348062226124'), 'Nigeria'); // Excel dropped the +
  assert.equal(countryFromPhone('+233 24 123 4567'), 'Ghana');
  assert.equal(countryFromPhone('+1 876 555 1234'), 'Jamaica');
  assert.equal(countryFromPhone('08062226124'), '');
  assert.equal(countryFromPhone(''), '');
});
test('broken files are refused, not crashed on', () => {
  assert.throws(() => readSheet(Buffer.from('PK\x03\x04 not really a zip')));
});
test('GMass reports: "EmailAddress" with no name column', () => {
  const c = findColumns(['EmailAddress', 'Date', 'Sender', 'GmailResponse']);
  assert.deepEqual([c.header, c.email, c.name, c.first], [true, 0, -1, -1]);
});
