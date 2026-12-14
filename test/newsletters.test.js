import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SITE_URL = 'https://join.example.com'; process.env.CLICK_SECRET = 'x'.repeat(64);
const { cleanLetter, letterTemplate, writeNewsletter } = await import('../src/ads/brain.js');
const { readFilters, describe } = await import('../src/newsletters.js');
const { track } = await import('../src/mail.js');

test('AI text is cleaned: no em dashes, no markdown, no HTML', () => {
  const t = cleanLetter('Hi {{FirstName}},\n\n**Leaders** — not helpers – grow.\n## Step\n<script>x</script>Done');
  assert.ok(!/[—–*#<>]/.test(t), t); assert.match(t, /Leaders, not helpers, grow\./);
});
test('without an API key the helper gives an outline to fill in', async () => {
  delete process.env.ANTHROPIC_API_KEY;
  const d = await writeNewsletter({ topic: 'Training ushers', link: 'https://kevinashwe.com/ushers' });
  assert.equal(d.ai, false); assert.equal(d.subject, 'Training ushers'); assert.match(d.body, /^Beloved \{\{FirstName\}\},/); assert.match(d.body, /kevinashwe\.com\/ushers/); assert.match(d.body, /Kevin Ashwe$/);
});
test('with a key it asks Claude in Kevin\'s style and cleans the reply', async () => {
  process.env.ANTHROPIC_API_KEY = 'k'; let sent;
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, o) => { sent = sent || JSON.parse(o.body); return { ok: true, json: async () => ({ content: [{ type: 'text', text: '{"subject":"Ushers — the first welcome","body":"Hi {{FirstName}},\\n\\nYour ushers — are the first sermon.\\n\\nBlessings,\\nKevin Ashwe"}' }] }) }; };
  try {
    const d = await writeNewsletter({ topic: 'Ushers', notes: 'Story about a visitor' });
    assert.equal(d.ai, true); assert.equal(d.subject, 'Ushers, the first welcome'); assert.ok(!/—/.test(d.body));
    assert.match(sent.system, /NEVER use em dashes/); assert.match(sent.system, /Start with "Beloved \{\{FirstName\}\}," exactly/);
    assert.match(sent.system, /That is not a system\.\nThat is chance\./); assert.match(sent.system, /Efficient Church Structure and System Bundle/); assert.match(sent.system, /tissue paper/); assert.match(sent.messages[0].content, /Story about a visitor/);
  } finally { globalThis.fetch = orig; delete process.env.ANTHROPIC_API_KEY; }
});
test('filters are tidied and described in plain words', () => {
  assert.deepEqual(readFilters({ country: ' Ghana ', tag: 'Customer', source: 'evil' }), { country: 'Ghana', tag: 'customer', xtag: '', source: '', who: 'pastor' });
  assert.equal(describe(readFilters({})), 'Pastors');
  assert.equal(describe({}), 'everyone subscribed');
  assert.equal(describe(readFilters({ who: 'worker' })), 'workers');
  assert.equal(describe(readFilters({ country: 'Kenya', xtag: 'customer', source: 'import' })), 'Pastors, country Kenya, not tagged customer, Imported leads');
});
test('links in a newsletter carry its number; our own links are left alone', () => {
  const h = track('<a href="https://kevinashwe.com/a?x=1&amp;y=2">a</a> <a href="https://join.example.com/u/t">u</a>', 'tok', 7);
  assert.match(h, /\/c\/tok\?s=[0-9a-f]{24}&amp;n=7&amp;u=https%3A%2F%2Fkevinashwe\.com%2Fa%3Fx%3D1%26y%3D2/);
  assert.match(h, /href="https:\/\/join\.example\.com\/u\/t"/);
  assert.ok(!/n=/.test(track('<a href="https://kevinashwe.com/">a</a>', 'tok')));
});

test('rewrite mode keeps the points and asks for Kevin\'s voice', async () => {
  process.env.ANTHROPIC_API_KEY = 'k'; let sent; const orig = globalThis.fetch;
  globalThis.fetch = async (url, o) => { sent = sent || JSON.parse(o.body); return { ok: true, json: async () => ({ content: [{ type: 'text', text: '{"subject":"S","body":"Beloved {{FirstName}},\\n\\nText.\\n\\nBlessings,\\nKevin Ashwe"}' }] }) }; };
  try {
    await writeNewsletter({ topic: 'Ushers', draft: 'My own rough text about ushers and the 48 hour call.' });
    assert.match(sent.messages[0].content, /Rewrite this draft in Kevin's voice/); assert.match(sent.messages[0].content, /48 hour call/); assert.match(sent.messages[0].content, /do not add new claims/);
  } finally { globalThis.fetch = orig; delete process.env.ANTHROPIC_API_KEY; }
});
test('every built-in email greets with Beloved', async () => {
  const fs = await import('node:fs');
  for (const f of ['sequence-starter.sql', 'schema.sql', 'src/reminder.js', 'src/app.js']) assert.ok(!/Hi \{\{FirstName|<p>Hi \$\{/.test(fs.readFileSync(f, 'utf8')), f);
  assert.equal((fs.readFileSync('sequence-starter.sql', 'utf8').match(/\$\$Beloved \{\{FirstName\}\},/g) || []).length, 15);
});
test('follow-up emails v2: signed, no dashes, bundle emails skip buyers, upgrade only replaces unedited originals', async () => {
  const { STEPS_V2, ORIGINAL_FINGERPRINTS } = await import('../src/sequence-v2.js'), { isOriginal } = await import('../src/sequence-upgrade.js');
  assert.equal(STEPS_V2.length, 15);
  for (const s of STEPS_V2) { assert.match(s.body, /^Beloved \{\{FirstName\}\},/); assert.match(s.body, /Blessings,\nKevin Ashwe\nThe School of the Local Church$/); assert.doesNotMatch(s.body + s.subject, /[–—]/); }
  assert.deepEqual(STEPS_V2.filter(s => /selar\.com/.test(s.body)).map(s => s.day), STEPS_V2.filter(s => s.skip_tag === 'bought-church-structure-bundle').map(s => s.day));
  assert.ok(ORIGINAL_FINGERPRINTS.length >= 5);
  assert.equal(isOriginal([{ body: 'my own edited email' }, { body: 'x' }, { body: 'y' }]), false);
  assert.equal(isOriginal(STEPS_V2.map(s => ({ body: s.body }))), false); // version 2 itself is never replaced again
});
