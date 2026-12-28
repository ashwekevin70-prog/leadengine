import test from 'node:test';
import assert from 'node:assert/strict';
const { classify, ownWords, calendarMime, inboundSecret } = await import('../src/inbound.js');
test('reads only the reply, not the quoted email', () => {
  const quoted = 'Thanks\n\nOn Mon, Dec 29, 2026 Kevin Ashwe <kevin@news.kevinashwe.com> wrote:\n> reply with the word CALENDAR';
  assert.equal(ownWords({ RawTextBody: quoted }), 'Thanks');
  assert.equal(classify({ RawTextBody: quoted }), 'other');
  assert.equal(classify({ RawTextBody: '> CALENDAR\n> quoted' }), 'other');
});
test('CALENDAR, stop and other replies', () => {
  assert.equal(classify({ ExtractedMarkdownMessage: 'Calendar please' }), 'calendar');
  assert.equal(classify({ RawTextBody: 'CALENDAR\n\nSent from my iPhone' }), 'calendar');
  assert.equal(classify({ RawTextBody: 'Please stop sending me emails' }), 'stop');
  assert.equal(classify({ RawTextBody: 'Unsubscribe' }), 'stop');
  assert.equal(classify({ RawTextBody: 'God bless you sir. We will not stop praying for this ministry, it has blessed our Church greatly over the years and we thank God for your life and your work in the Kingdom.' }), 'other');
  assert.equal(classify({ RawTextBody: 'Thank you sir' }), 'other');
});
test('the attachment email is well formed', () => {
  const m = calendarMime({ from: '"Kevin Ashwe" <kevin@news.example.com>', to: 'p@x.org', name: 'Pastor John', pdf: Buffer.from('%PDF-1.4 test'), unsubscribe: 'https://x/u/t' });
  assert.match(m, /Content-Type: multipart\/mixed; boundary="(b[0-9a-f]+)"/);
  assert.match(m, /filename="How-to-Build-Your-Church-2027-Training-Calendar.pdf"/);
  assert.match(Buffer.from(m.split('\r\n\r\n')[2].split('\r\n--')[0].replace(/\r\n/g, ''), 'base64').toString(), /Beloved Pastor John,/);
  assert.ok(m.includes(Buffer.from('%PDF-1.4 test').toString('base64')));
});
test('webhook secret is long and stable', () => { assert.equal(inboundSecret({ CLICK_SECRET: 'a' }).length, 32); assert.equal(inboundSecret({ CLICK_SECRET: 'a' }), inboundSecret({ CLICK_SECRET: 'a' })); });
