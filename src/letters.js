// What a professional email marketer knows, kept apart from Kevin's voice (src/writing-style.js).
// Pure functions only, so every rule here is tested.
import { gamma } from './ads/rules.js';

// Each newsletter has one job. The helper writes differently for each.
export const PURPOSES = {
  teach: { label: 'Teach one idea', play: 'A value email. Name one problem pastors face, show what it reveals and what it costs, then give two to four steps a Church can take this week. No selling. The reader who never clicks should still be better off.' },
  story: { label: 'Tell a story', play: 'Open in the middle of a real scene: a Sunday morning, a workers meeting, a pastor on the phone. Let the story carry the lesson. Draw one lesson out of it in plain words, then give one or two practical steps.' },
  question: { label: 'Answer a reader question', play: 'Start with the question as a pastor might ask it (never with a real name). Answer it plainly and fully. Show the root cause, not just the symptom. End by inviting other questions.' },
  resource: { label: 'Send readers to an article or resource', play: 'The job is the click. Give real value first, then open a question the link answers. Say plainly what they get when they click and how long it takes. Put the link on its own line, and repeat it once in a P.S.' },
  offer: { label: 'Invite readers to a paid resource', play: 'An honest, gentle invitation. The problem, what it costs to leave it, what the resource contains (be specific: chapters, templates, checklists), who it is for and who it is not for. One link, on its own line, repeated in a P.S. No fake urgency. Mention a deadline only if the notes give a real one.' },
  reengage: { label: 'Wake up quiet readers', play: 'Short: 120 to 200 words. Honest and personal. Remind them what they signed up for, give one quick win they can use today, and ask them to reply with one word so Kevin knows they still want the emails.' },
  reply: { label: 'Ask for replies', play: 'Short: 100 to 180 words. One simple question about the biggest struggle in their Church right now, easy to answer in one line. Explain that Kevin reads every reply and writes the next emails from them. Replies also tell email providers these emails are wanted.' },
};
export const purposeOf = p => (Object.hasOwn(PURPOSES, p) ? p : 'teach');

export const CRAFT = `WHAT A PROFESSIONAL EMAIL MARKETER KNOWS (apply all of it, in Kevin's voice)
Subject lines
- Write three subject lines that use different approaches: (1) plain and specific about what the reader gets, (2) a question or a little curiosity rooted in the reader's real problem, (3) a short personal or story line.
- Best under 50 characters, because most readers are on phones. Never over 60.
- Use the reader's own words (workers, ushers, follow up, departments, structure), not marketing words. A number helps when it is true.
- Every subject must be paid off by the email. No clickbait, no ALL CAPS, no exclamation marks, no fake "Re:" or "Fwd:", no spam words (free!!!, guarantee, urgent, act now, 100%, winner, cash, earn).
- Use {{FirstName}} in at most one of the three.
Preview text
- One line of 40 to 90 characters that inboxes show after the subject. It continues the subject and adds a reason to open. It never repeats the subject.
Opening
- The first line must earn the second. Start with the reader's situation, a scene, or a sharp true statement. Never start with "I hope this finds you well" or with news about Kevin.
Body
- One email, one idea, one action. Write to one pastor ("you"), not to "pastors".
- Paragraphs of one to three short lines, so it reads easily on a phone.
- Specific beats general: name the department, the meeting, the day of the week.
Call to action
- One clear action. If there is a link, say plainly what they get when they click, put the link on its own line, and repeat the same link once in a P.S.
- If there is no link, the action is the reply question.
Replies and trust
- End with one easy question that can be answered in one line. Replies teach Kevin what readers need and help the emails reach the inbox, not spam.
P.S.
- Many people read the P.S. first. Use it to repeat the link, or one short line that restates the main point. Keep it to one or two lines.
Deliverability
- Plain text. One link is best, never more than three. No shouting, no money claims, no promises of results.`;

const SPAM = /\b(free!+|guarantee[ds]?|urgent|act now|100%|winner|cash|earn \$|click here|limited time|risk[- ]free|no cost|double your|buy now)\b/i;
const words = t => (String(t).match(/[A-Za-z0-9'’]+/g) || []).length;
const links = t => [...new Set(String(t).match(/https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/g) || [])];
const capsWords = t => (String(t).match(/\b[A-Z]{4,}\b/g) || []).filter(w => !['PDF', 'USA', 'NIV', 'KJV', 'ESV', 'NKJV', 'SOPS', 'CEO'].includes(w));

// The checklist shown beside every draft. level: 'ok' | 'warn' | 'bad'. Nothing here blocks sending; it guides.
export function checkLetter({ subject = '', preheader = '', body = '', purpose = 'teach' } = {}) {
  const out = [], add = (level, text) => out.push({ level, text });
  const s = String(subject).trim(), p = String(preheader).trim(), b = String(body).replace(/\r/g, '').trim(), n = words(b), L = links(b);
  // Subject
  if (!s) add('bad', 'Add a subject line.');
  else if (s.length > 60) add('warn', `Subject is ${s.length} characters. Phones cut it after about 50. Shorten it.`);
  else if (s.length < 12) add('warn', 'Subject is very short. Say what the reader gets.');
  else add('ok', `Subject length is good (${s.length} characters).`);
  if (s && (SPAM.test(s) || /!/.test(s) || capsWords(s).length || /^(re|fwd?):/i.test(s))) add('bad', 'Subject has words or marks that spam filters and readers distrust (spam words, "!", ALL CAPS or a fake "Re:").');
  // Preview text
  if (!p) add('warn', 'Add preview text: the line inboxes show after the subject. It lifts opens for free.');
  else if (p.toLowerCase() === s.toLowerCase()) add('warn', 'Preview text repeats the subject. Make it add a reason to open.');
  else if (p.length < 30 || p.length > 110) add('warn', `Preview text is ${p.length} characters. 40 to 90 works best.`);
  else add('ok', 'Preview text is set.');
  // Body
  if (!/^Beloved \{\{FirstName\}\},/.test(b)) add('warn', 'Start with "Beloved {{FirstName}}," exactly.');
  const short = purpose === 'reengage' || purpose === 'reply';
  if (n && (n < (short ? 60 : 150) || n > (short ? 260 : 550))) add('warn', `${n} words. ${short ? '100 to 200' : '250 to 450'} words suits this kind of email.`);
  else if (n) add('ok', `${n} words, about ${Math.max(1, Math.round(n / 220))} minute${n > 330 ? 's' : ''} to read.`);
  if (/[—–]/.test(b + s + p)) add('bad', 'Remove em and en dashes. Use commas or full stops.');
  const long = b.split(/\n\s*\n/).filter(x => words(x) > 70).length;
  if (long) add('warn', `${long} paragraph${long > 1 ? 's are' : ' is'} long for a phone screen. Break ${long > 1 ? 'them' : 'it'} up.`);
  if (L.length > 3) add('bad', `${L.length} different links. One clear action works best; never more than 3.`);
  else if (L.length > 1) add('warn', `${L.length} different links. One link, used twice, usually gets more clicks than several.`);
  else if (!L.length && (purpose === 'resource' || purpose === 'offer')) add('bad', 'This email is meant to get a click, but it has no link.');
  else if (!L.length) add('ok', 'No link: the reply question is the action. Clicks cannot be measured for this one.');
  else add('ok', 'One link: one clear action.');
  if (L.length && !/\bP\.?\s?S\.?/.test(b) && (purpose === 'resource' || purpose === 'offer')) add('warn', 'Add a P.S. that repeats the link. Many people read the P.S. first.');
  const beforeSign = b.split(/\n\s*Blessings,/)[0];
  if (!/\?\s*(\n|$)/m.test(beforeSign.split(/\n\s*\n/).slice(-3).join('\n'))) add('warn', 'End with one short question that invites a reply.');
  if (!/Blessings,\s*\n+\s*Kevin Ashwe\s*\n+\s*The School of the Local Church/.test(b)) add('warn', 'Sign off with "Blessings," then "Kevin Ashwe" and "The School of the Local Church" on their own lines.');
  const tags = [...b.matchAll(/\{\{\s*([^}]*)\s*\}\}/g)].map(m => m[1].trim()).filter(t => !['FirstName', 'Name', 'Country'].includes(t));
  if (tags.length) add('bad', `Unknown merge tag ${[...new Set(tags)].map(t => `{{${t}}}`).join(', ')}. Use {{FirstName}}, {{Name}} or {{Country}}.`);
  if (/\[[^\]]{3,}\]/.test(b)) add('bad', 'There is still a [bracketed] part to fill in.');
  if (SPAM.test(b) || capsWords(b).length > 1) add('warn', 'Some words look like spam or shouting. Write them plainly.');
  if (/\b(guarantee|will (double|triple)|grow your church by)\b/i.test(b)) add('bad', 'Never promise results.');
  return out;
}
export const letterScore = list => { const t = list.length || 1; return Math.round(100 * list.filter(x => x.level === 'ok').length / t); };

// Two subject lines, tested on a slice of the list. The winner (more people clicking) goes to everyone else.
// Returns { winner: 'a' | 'b', pB, reason }. With too few clicks to tell, the helper's first choice (A) is kept.
export function abWinner(a, b, { draws = 4000, rng = Math.random, minClicks = 6 } = {}) {
  const ca = +a.clickers || 0, cb = +b.clickers || 0, na = +a.sent || 0, nb = +b.sent || 0;
  if (ca + cb < minClicks || !na || !nb) return { winner: 'a', pB: null, reason: `Too few clicks to tell (${ca} and ${cb}). The first subject goes to everyone else.` };
  let wins = 0;
  for (let i = 0; i < draws; i++) { const x = gamma(1 + ca, rng), y = gamma(1 + na - ca, rng), u = gamma(1 + cb, rng), v = gamma(1 + nb - cb, rng); if (u / (u + v) > x / (x + y)) wins++; }
  const pB = wins / draws, w = pB >= 0.5 ? 'b' : 'a', pc = (c, n) => (100 * c / n).toFixed(1) + '%';
  return { winner: w, pB, reason: `Subject ${w.toUpperCase()} won: ${pc(ca, na)} clicked A, ${pc(cb, nb)} clicked B (${Math.round(100 * Math.max(pB, 1 - pB))}% sure).` };
}
// How big each test slice is. No test when the list is too small to learn anything.
export function abSplit(total, share = 0.1, min = 100) {
  const arm = Math.max(min, Math.round(total * share));
  return total >= 4 * arm ? { arm, rest: total - 2 * arm } : null;
}

// Past newsletters as lessons for the helper: which subjects and kinds of email drew clicks here, and which did not.
export function resultsText(rows) {
  const r = rows.filter(x => +x.sent >= 50).map(x => ({ ...x, rate: +x.clickers / +x.sent, un: +x.unsubs / +x.sent }));
  if (r.length < 3) return '';
  const avg = r.reduce((t, x) => t + x.rate, 0) / r.length, by = [...r].sort((a, b) => b.rate - a.rate), f = x => (100 * x).toFixed(1) + '%';
  const line = x => `- "${x.subject}"${x.purpose ? ` (${PURPOSES[x.purpose]?.label || x.purpose})` : ''}: ${f(x.rate)} clicked, ${f(x.un)} unsubscribed`;
  const tests = rows.filter(x => x.ab?.result).slice(0, 5).map(x => `- Tested "${x.ab.a}" against "${x.ab.b}": ${x.ab.result}`);
  return [`RESULTS OF KEVIN'S PAST NEWSLETTERS (learn from them; average click rate ${f(avg)})`, 'Drew the most clicks:', ...by.slice(0, 5).map(line), 'Drew the fewest clicks:', ...by.slice(-3).reverse().map(line),
    ...(tests.length ? ['Subject line tests:', ...tests] : [])].join('\n');
}
