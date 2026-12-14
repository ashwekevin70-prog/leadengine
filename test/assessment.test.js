import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, QUESTIONS, AREAS, checkAnswers, scoreAnswers, flagsFor, profileText, pastorSummary } from '../src/assessment-logic.js';

// A complete, healthy set of answers: the first choice that scores 2 (or the first choice) for every question.
const full = () => {
  const b = { name: 'Ade Bello', email: 'Ade@Grace.org', phone: '+234 803 000 0000', church: 'Grace Chapel', place: 'Jos, Nigeria', challenge1: 'Leaders do not last', success: 'Every department runs without me' };
  for (const q of QUESTIONS) if (q.o && !(q.k in b)) b[q.k] = q.t === 'check' ? [q.o[0].v] : (q.o.find(x => x.pts === 2) || q.o[0]).v;
  return b;
};

test('9 sections; every question has a unique key; words follow the house style', () => {
  assert.equal(SECTIONS.length, 11);
  assert.equal(new Set(QUESTIONS.map(q => q.k)).size, QUESTIONS.length);
  const words = JSON.stringify(SECTIONS);
  assert.ok(!/[–—→·]/.test(words), 'no dashes, arrows or middle dots');
  assert.ok(!/ church\b/.test(words), 'Church has a capital C');
  for (const k of ['train_freq', 'worker_curr', 'leader_select', 'leader_train', 'leader_curr', 'pipeline']) assert.ok(QUESTIONS.some(q => q.k === k && q.section === 'workforce'), k);
});
test('check: required answers, email, phone, only allowed choices, bot field', () => {
  const ok = checkAnswers(full());
  assert.equal(ok.error, undefined); assert.equal(ok.answers.email, 'ade@grace.org');
  const miss = checkAnswers({ ...full(), pipeline: '' });
  assert.equal(miss.section, 'workforce'); assert.equal(miss.field, 'pipeline'); assert.match(miss.error, /leadership pipeline/);
  assert.equal(checkAnswers({ ...full(), pipeline: 'hacked' }).field, 'pipeline');
  assert.equal(checkAnswers({ ...full(), email: 'nope' }).field, 'email');
  assert.equal(checkAnswers({ ...full(), phone: '12' }).field, 'phone');
  assert.deepEqual(checkAnswers({ ...full(), departments: ['Youth', 'Bad', 'Choir or music'] }).answers.departments, ['Youth', 'Choir or music']);
  assert.equal(checkAnswers({ ...full(), founded: '20x2' }).answers.founded, '');
  assert.equal(checkAnswers({ ...full(), website: 'spam' }).spam, true);
  assert.equal(checkAnswers({ ...full(), tried: 'x'.repeat(9000) }).answers.tried.length, 3000);
});
test('scores: healthy answers score 100 everywhere and show no warning signs', () => {
  const a = checkAnswers(full()).answers, s = scoreAnswers(a);
  for (const [k] of AREAS) assert.equal(s.areas[k], 100, k);
  assert.equal(s.overall, 100); assert.deepEqual(flagsFor(a), []);
});
test('scores and warning signs for a pastor-dependent Church', () => {
  const a = checkAnswers({ ...full(), decisions: 'pastor', spending: 'pastor', two_weeks: 'stops', pipeline: 'none', train_freq: 'never', worker_curr: 'none', leader_curr: 'no', few_people: '5', hours: '60+' }).answers;
  const s = scoreAnswers(a), f = flagsFor(a);
  assert.ok(s.areas.workforce < 50 && s.areas.load < 50 && s.areas.structure === 100);
  assert.equal(f[0], 'The Church stops in many areas when the Pastor is away.');
  assert.ok(f.includes('No leadership pipeline from member to worker to leader.') && f.includes('Workers are not trained.') && f.includes('The same few people do most of the work.'));
  const text = profileText(a, s, f);
  assert.match(text, /Grace Chapel, Jos, Nigeria/); assert.match(text, /Workers and leaders: 44 \(needs work\)/); assert.match(text, /The Pastor's load: 33 \(weak\)/); assert.match(text, /1\. Leaders do not last/);
  assert.match(text, /How often do you train your workers\?: We do not train them/);
});
test('"another way" of choosing leaders is not scored, so it does not count against the Church', () => {
  const a = checkAnswers({ ...full(), leader_select: 'other' }).answers;
  assert.equal(scoreAnswers(a).areas.workforce, 100);
});
test('prayer: scored, warned and in the profile', () => {
  const a = checkAnswers({ ...full(), prayer_meet: 'rarely', intercessors: 'none', leaders_pray: 'rarely', attacks: 'Sickness among workers' }).answers;
  assert.equal(scoreAnswers(a).areas.prayer, 50);
  const f = flagsFor(a); assert.ok(f.includes('The Church rarely gathers to pray.') && f.includes('No prayer team or intercessors.'));
  assert.match(profileText(a), /Spiritual battles they face: Sickness among workers/);
  assert.equal(checkAnswers({ ...full(), prayer_meet: '' }).section, 'prayer');
});
test('pastor summary: greeting, scores, first steps, signs, next step and the usual sign-off', () => {
  const a = checkAnswers({ ...full(), name: 'Ade Bello', pipeline: 'none', train_freq: 'never', worker_curr: 'none', leader_curr: 'no', leader_train: 'none', new_leaders: '0', successor: 'rarely', church: 'Grace <Chapel>' }).answers;
  const m = pastorSummary(a);
  assert.match(m.text, /^Beloved Ade,\n/); assert.match(m.text, /Overall: \d+ out of 100/);
  assert.match(m.text, /Where to look first: Workers and leaders/); assert.match(m.text, /- No leadership pipeline/);
  assert.match(m.text, /within two working days/); assert.match(m.text, /Blessings,\nKevin Ashwe\nThe School of the Local Church$/);
  assert.ok(m.html.includes('Grace &lt;Chapel&gt;') && !m.html.includes('<Chapel>'));
  assert.ok(!/[–—]/.test(m.text + m.html));
  assert.equal((m.text.match(/^- /gm) || []).length, 3, 'at most three signs');
});
test('anything else: optional, kept, and shown first in the profile', () => {
  assert.equal(checkAnswers(full()).error, undefined);
  const a = checkAnswers({ ...full(), extra: 'Our founding pastor passed on last year.' }).answers;
  assert.match(profileText(a), /Anything else they want us to know: Our founding pastor passed on last year\./);
  assert.equal(QUESTIONS.at(-1).k, 'extra'); assert.equal(checkAnswers({ ...full(), extra: 'x'.repeat(12000) }).answers.extra.length, 10000);
});
test('unity and conflict: scored, warned and described', () => {
  const a = checkAnswers({ ...full(), split: 'large', conflict: 'ongoing', left_badly: 'several', conflict_way: 'none', conflict_story: 'Two elders left with forty members.' }).answers;
  assert.equal(scoreAnswers(a).areas.unity, 0);
  const f = flagsFor(a); assert.equal(f[0], 'Serious conflict is still going on.'); assert.ok(f.includes('A large group left in a split in the last three years.'));
  assert.match(profileText(a), /What happened in the conflict or split: Two elders left with forty members\./);
  assert.equal(checkAnswers({ ...full(), split: '' }).section, 'unity');
});
