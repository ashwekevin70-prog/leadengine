import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLetter, letterScore, abWinner, abSplit, resultsText, PURPOSES, purposeOf, CRAFT } from '../src/letters.js';
import { merge } from '../src/util.js';
import { preheaderHtml } from '../src/mail.js';

const good = { subject: 'The meeting that quietly drains your workers', preheader: 'One small change on Tuesday fixes most of it.', purpose: 'resource',
  body: 'Beloved {{FirstName}},\n\nYour workers meeting runs long.\nNobody leaves with a task.\n\n' + 'Word word word word word word.\n\n'.repeat(25) + '\n\nRead the short article here:\nhttps://join.example.com/blog/meetings\n\nWhat is the longest meeting in your Church?\n\nBlessings,\nKevin Ashwe\nThe School of the Local Church\n\nP.S. The article takes five minutes: https://join.example.com/blog/meetings' };
let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('checklist: a well made email passes, common mistakes are caught', () => {
  const ok = checkLetter(good); assert.deepEqual(ok.filter(x => x.level !== 'ok').map(x => x.text), []); assert.equal(letterScore(ok), 100);
  const bad = checkLetter({ subject: 'URGENT: act now to grow your church!!!', preheader: 'URGENT: act now to grow your church!!!', purpose: 'offer', body: 'Hello friend — read https://a.com/x and https://b.com/y and https://c.com/z and https://d.com/w {{First}} [add story]\nWe guarantee results.' });
  const t = bad.filter(x => x.level === 'bad').map(x => x.text).join(' | ');
  for (const re of [/spam filters/, /dashes/, /4 different links/, /merge tag \{\{First\}\}/, /bracketed/, /Never promise/]) assert.match(t, re);
  assert.match(bad.map(x => x.text).join(' '), /repeats the subject/);
  assert.match(checkLetter({ ...good, body: good.body.replace(/https:\S+/g, '') }).map(x => x.text).join(' '), /meant to get a click, but it has no link/);
  assert.match(checkLetter({ ...good, purpose: 'reply', subject: 'x'.repeat(70) }).map(x => x.text).join(' '), /70 characters/);
});
test('subject test: needs enough people; the clear winner wins; a tie keeps the first subject', () => {
  assert.equal(abSplit(300), null); assert.deepEqual(abSplit(400), { arm: 100, rest: 200 }); assert.deepEqual(abSplit(5000), { arm: 500, rest: 4000 });
  assert.equal(abWinner({ sent: 500, clickers: 10 }, { sent: 500, clickers: 30 }, { rng }).winner, 'b');
  assert.equal(abWinner({ sent: 500, clickers: 30 }, { sent: 500, clickers: 10 }, { rng }).winner, 'a');
  const few = abWinner({ sent: 100, clickers: 1 }, { sent: 100, clickers: 2 }); assert.equal(few.winner, 'a'); assert.match(few.reason, /Too few clicks/);
  assert.match(abWinner({ sent: 500, clickers: 10 }, { sent: 500, clickers: 30 }, { rng }).reason, /Subject B won: 2\.0% clicked A, 6\.0% clicked B \(\d+% sure\)/);
});
test('past results become lessons: best and worst by click rate, with tests', () => {
  assert.equal(resultsText([{ subject: 'a', sent: 100, clickers: 5, unsubs: 0 }]), '');
  const t = resultsText([{ subject: 'Low', purpose: 'offer', sent: 1000, clickers: 5, unsubs: 9 }, { subject: 'High', purpose: 'story', sent: 1000, clickers: 60, unsubs: 1 }, { subject: 'Mid', sent: 1000, clickers: 20, unsubs: 2, ab: { a: 'X', b: 'Y', result: 'Subject B won' } }, { subject: 'Tiny', sent: 10, clickers: 9, unsubs: 0 }]);
  assert.match(t, /Drew the most clicks:\n- "High" \(Tell a story\): 6\.0% clicked/); assert.match(t, /Drew the fewest clicks:\n- "Low" \(Invite readers to a paid resource\): 0\.5% clicked, 0\.9% unsubscribed/);
  assert.match(t, /Tested "X" against "Y": Subject B won/); assert.doesNotMatch(t, /Tiny/);
});
test('purposes, craft and plain-text merging', () => {
  assert.equal(purposeOf('nope'), 'teach'); assert.ok(Object.keys(PURPOSES).length >= 6); assert.match(CRAFT, /preview text/i); assert.doesNotMatch(CRAFT, /[—–]/);
  assert.equal(merge("{{FirstName}}, a note", { name: "O'Neil" }, true), "O'Neil, a note"); assert.equal(merge('{{FirstName}}', { name: "O'Neil" }), 'O&#39;Neil');
  assert.match(preheaderHtml('Hi <b>'), /display:none.*Hi &lt;b&gt;/); assert.equal(preheaderHtml(''), '');
});
test('writing helper: writes with the craft and past results, then an editor pass improves it', async () => {
  process.env.ANTHROPIC_API_KEY = 'k'; const calls = [];
  globalThis.fetch = async (u, o) => { const b = JSON.parse(o.body); calls.push(b);
    const text = calls.length === 1 ? JSON.stringify({ subjects: ['First idea!', 'Second idea', 'Third idea'], preheader: 'p', body: 'Beloved {{FirstName}},\n\nDraft — text.\n\nBlessings,\nKevin Ashwe\nThe School of the Local Church' })
      : JSON.stringify({ subjects: ['Edited subject', 'Edited B', 'Edited C'], preheader: 'A reason to open that is long enough here', body: 'Beloved {{FirstName}},\n\nBetter text.\n\nWhat do you think?\n\nBlessings,\nKevin Ashwe\nThe School of the Local Church', notes: ['Sharpened the opening.'] });
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text }] }) }; };
  const { writeNewsletter } = await import('../src/ads/brain.js');
  const d = await writeNewsletter({ topic: 'meetings', purpose: 'reply', results: 'RESULTS OF KEVIN\'S PAST NEWSLETTERS\n- "High": 6% clicked', link: 'https://x.org/a' });
  assert.equal(calls.length, 2); assert.match(calls[0].system, /seasoned email marketer/); assert.match(calls[0].system, /THE JOB OF THIS EMAIL: Ask for replies/); assert.match(calls[0].system, /"High": 6% clicked/);
  assert.match(calls[1].system, /senior email editor/); assert.match(calls[1].messages[0].content, /automatic checklist found/);
  assert.equal(d.subject, 'Edited subject'); assert.equal(d.subject_b, 'Edited B'); assert.deepEqual(d.notes, ['Sharpened the opening.']); assert.equal(d.ai, true);
  // If the editor fails, the first draft stands (cleaned: no dashes, no "!").
  calls.length = 0; let n = 0; globalThis.fetch = async (u, o) => { calls.push(1); if (++n === 2) throw new Error('down');
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: JSON.stringify({ subjects: ['First idea!'], preheader: 'p', body: 'Beloved {{FirstName}},\n\nDraft — text.' }) }] }) }; };
  const f = await writeNewsletter({ topic: 'x' }); assert.equal(f.subject, 'First idea'); assert.doesNotMatch(f.body, /—/);
  delete process.env.ANTHROPIC_API_KEY;
});
