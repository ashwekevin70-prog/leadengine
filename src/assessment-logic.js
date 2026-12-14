// The Church Structure Assessment: one form in short sections, then a profile with scores and warning signs.
// Pure logic (no database), so it is easy to test. Pages are in site.js, the admin screens in assessments.js.
//
// Each choice can carry points for one area: 2 = healthy, 1 = partly there, 0 = a weak spot, null = not scored.
// An area's score is the points it got out of the points it could get, as a percentage.

export const AREAS = [
  ['prayer', 'Prayer and spiritual life'],
  ['leadership', 'Leadership and decisions'],
  ['unity', 'Unity and conflict'],
  ['structure', 'Structure and departments'],
  ['workforce', 'Workers and leaders'],
  ['systems', 'Systems and administration'],
  ['growth', 'Growth and retention'],
  ['load', "The pastor's load"],
];

const o = (v, label, pts = null) => ({ v, label, pts });
const scale = (low, high, flip = false) => [1, 2, 3, 4, 5].map(n => o(String(n), n === 1 ? `1, ${low}` : n === 5 ? `5, ${high}` : String(n), flip ? [2, 2, 1, 0, 0][n - 1] : [0, 0, 1, 2, 2][n - 1]));

export const SECTIONS = [
  { id: 'you', title: 'You and your Church', intro: 'So we know who we are speaking with.', qs: [
    { k: 'name', t: 'text', l: 'Your name', req: true, ac: 'name' },
    { k: 'role', t: 'radio', l: 'Your role in the Church', req: true, o: [o('lead', 'Senior or lead pastor'), o('assistant', 'Assistant or associate pastor'), o('admin', 'Church administrator'), o('other', 'Other leader')] },
    { k: 'email', t: 'email', l: 'Email', req: true, ac: 'email' },
    { k: 'phone', t: 'tel', l: 'Phone or WhatsApp', req: true, ac: 'tel' },
    { k: 'church', t: 'text', l: 'Name of your Church', req: true },
    { k: 'place', t: 'text', l: 'City and country', req: true, ac: 'address-level2' },
    { k: 'founded', t: 'number', l: 'Year the Church started', hint: 'For example 2012' },
    { k: 'branches', t: 'radio', l: 'How many branches or locations?', req: true, o: [o('1', 'Just one'), o('2-5', '2 to 5'), o('6+', '6 or more')] },
    { k: 'affiliation', t: 'radio', l: 'Is the Church independent?', req: true, o: [o('independent', 'Independent'), o('network', 'Part of a denomination or network')] },
    { k: 'attendance', t: 'radio', l: 'Average Sunday attendance', req: true, o: [o('<50', 'Under 50'), o('50-100', '50 to 100'), o('100-300', '100 to 300'), o('300-500', '300 to 500'), o('500-1000', '500 to 1,000'), o('1000+', 'Over 1,000')] },
    { k: 'trend', t: 'radio', l: 'Over the last two years, attendance has been', req: true, o: [o('growing', 'Growing', 2), o('steady', 'Steady', 1), o('falling', 'Falling', 0), o('unsure', 'Not sure', 0)], area: 'growth' },
  ] },
  { id: 'prayer', title: 'Prayer and spiritual life', intro: 'A Church that does not pray is open to attack. Tell us how your Church prays.', qs: [
    { k: 'prayer_meet', t: 'radio', l: 'Apart from Sunday service, how often does the Church gather to pray?', req: true, area: 'prayer', o: [o('daily', 'Every day', 2), o('weekly', 'Every week', 2), o('monthly', 'Once a month', 1), o('rarely', 'Rarely', 0)] },
    { k: 'prayer_attend', t: 'radio', l: 'How many members come to the prayer meetings?', req: true, area: 'prayer', o: [o('many', 'Many of them', 2), o('some', 'Some of them', 1), o('few', 'Only a few', 0)] },
    { k: 'intercessors', t: 'radio', l: 'Is there a prayer team or intercessors group?', req: true, area: 'prayer', o: [o('active', 'Yes, active and organized', 2), o('weak', 'Yes, but not very active', 1), o('none', 'No', 0)] },
    { k: 'leaders_pray', t: 'radio', l: 'Do the pastors and leaders meet to pray together, apart from services?', req: true, area: 'prayer', o: [o('weekly', 'Every week', 2), o('monthly', 'Every month', 1), o('rarely', 'Rarely', 0)] },
    { k: 'workers_pray', t: 'radio', l: 'Do workers pray together before services and programmes?', req: true, area: 'prayer', o: [o('always', 'Always', 2), o('sometimes', 'Sometimes', 1), o('rarely', 'Rarely', 0)] },
    { k: 'prayer_drives', t: 'scale', l: 'Prayer shapes the life and decisions of the Church', req: true, area: 'prayer', o: scale('not true', 'very true') },
    { k: 'attacks', t: 'textarea', l: 'Are there spiritual battles or attacks the Church keeps facing?', hint: 'Optional' },
  ] },
  { id: 'leadership', title: 'Leadership and decisions', qs: [
    { k: 'pastors', t: 'number', l: 'How many pastors serve in the Church, including you?' },
    { k: 'board', t: 'radio', l: 'Is there a board, council or elders?', req: true, area: 'leadership', o: [o('regular', 'Yes, and it meets regularly', 2), o('rare', 'Yes, but it rarely meets', 1), o('none', 'No', 0)] },
    { k: 'decisions', t: 'radio', l: 'How are decisions made?', req: true, area: 'leadership', o: [o('pastor', 'The pastor decides almost everything', 0), o('few', 'The pastor with a few trusted leaders', 1), o('clear', 'A council or board, with clear roles for each level', 2)] },
    { k: 'constitution', t: 'radio', l: 'Is there a written constitution or governing policy?', req: true, area: 'leadership', o: [o('followed', 'Yes, and we follow it', 2), o('unused', 'Yes, but it is not really followed', 1), o('none', 'No', 0)] },
    { k: 'authority', t: 'scale', l: 'Leaders know what they can decide without asking the pastor', req: true, area: 'leadership', o: scale('not at all', 'very clearly') },
  ] },
  { id: 'unity', title: 'Unity and conflict', intro: 'Every Church faces conflict. Knowing what has happened helps us help you well.', qs: [
    { k: 'split', t: 'radio', l: 'Has the Church gone through a split in the last three years?', req: true, area: 'unity', o: [o('no', 'No', 2), o('small', 'Yes, a small group left', 1), o('large', 'Yes, a large group left', 0)] },
    { k: 'conflict', t: 'radio', l: 'Has there been serious conflict among leaders or members in the last three years?', req: true, area: 'unity', o: [o('no', 'No', 2), o('resolved', 'Yes, and it was resolved', 1), o('ongoing', 'Yes, and it is still going on', 0)] },
    { k: 'left_badly', t: 'radio', l: 'Have leaders or workers left badly, in anger or taking members with them?', req: true, area: 'unity', o: [o('no', 'No', 2), o('few', 'One or two', 1), o('several', 'Several', 0)] },
    { k: 'conflict_way', t: 'radio', l: 'Is there a set way to handle disagreements and conflict?', req: true, area: 'unity', o: [o('written', 'Yes, written down and followed', 2), o('informal', 'Only informally', 1), o('none', 'No', 0)] },
    { k: 'conflict_story', t: 'textarea', l: 'If there has been a split or serious conflict, what happened?', hint: 'Optional' },
  ] },
  { id: 'structure', title: 'Structure and departments', qs: [
    { k: 'departments', t: 'check', l: 'Which departments or units do you have?', hint: 'Tick all that apply', o: ['Ushering', 'Choir or music', 'Children', 'Youth', 'Follow-up', 'Evangelism', 'Prayer', 'Media', 'Protocol', 'Welfare', 'Finance', 'Sanitation', 'Counselling', 'Other'].map(x => o(x, x)) },
    { k: 'dept_leaders', t: 'radio', l: 'Does each department have a named leader?', req: true, area: 'structure', o: [o('all', 'Yes, all of them', 2), o('most', 'Most of them', 1), o('few', 'Only a few', 0)] },
    { k: 'job_desc', t: 'radio', l: 'Do leaders and workers have written job descriptions?', req: true, area: 'structure', o: [o('all', 'Yes, for all roles', 2), o('some', 'For some roles', 1), o('none', 'No', 0)] },
    { k: 'dept_meet', t: 'radio', l: 'Do departments hold regular planning meetings?', req: true, area: 'structure', o: [o('yes', 'Yes, all of them', 2), o('some', 'Some do', 1), o('no', 'No', 0)] },
    { k: 'reports', t: 'radio', l: 'Do department leaders give written reports?', req: true, area: 'structure', o: [o('regular', 'Yes, regularly', 2), o('sometimes', 'Sometimes', 1), o('never', 'No', 0)] },
  ] },
  { id: 'workforce', title: 'Workers and leaders', intro: 'How your Church raises, trains and keeps its workers and leaders.', qs: [
    { k: 'workers', t: 'number', l: 'About how many active workers do you have?' },
    { k: 'few_people', t: 'scale', l: 'The same few people do most of the work', req: true, area: 'workforce', o: scale('not true', 'very true', true) },
    { k: 'train_freq', t: 'radio', l: 'How often do you train your workers?', req: true, area: 'workforce', o: [o('never', 'We do not train them', 0), o('yearly', 'About once a year', 1), o('quarterly', 'Every few months', 2), o('monthly', 'Every month or more', 2)] },
    { k: 'worker_curr', t: 'radio', l: 'Do you use a curriculum to train workers?', req: true, area: 'workforce', o: [o('own', 'Yes, our own written curriculum', 2), o('adopted', 'Yes, one we bought or adopted', 2), o('none', 'No curriculum', 0)] },
    { k: 'leader_select', t: 'radio', l: 'How are leaders chosen?', req: true, area: 'workforce', o: [o('appoint', 'The pastor appoints them', 0), o('recommend', 'On recommendation from other leaders', 1), o('process', 'A set process with clear criteria', 2), o('elect', 'By election', 1), o('other', 'Another way', null)] },
    { k: 'leader_train', t: 'radio', l: 'How are leaders trained?', req: true, area: 'workforce', o: [o('none', 'They learn on the job', 0), o('mentor', 'Informal mentoring', 1), o('course', 'A set course before they are appointed', 2), o('ongoing', 'A set course, then ongoing training', 2)] },
    { k: 'leader_curr', t: 'radio', l: 'Do you have a leadership training curriculum?', req: true, area: 'workforce', o: [o('yes', 'Yes', 2), o('progress', 'We are working on one', 1), o('no', 'No', 0)] },
    { k: 'pipeline', t: 'radio', l: 'Do you have a leadership pipeline, a clear path from member to worker to leader?', req: true, area: 'workforce', o: [o('written', 'Yes, clear and written down', 2), o('informal', 'Somewhat, but not written down', 1), o('none', 'No', 0)] },
    { k: 'new_leaders', t: 'radio', l: 'New leaders raised in the last 12 months', req: true, area: 'workforce', o: [o('0', 'None', 0), o('1-2', '1 or 2', 1), o('3-5', '3 to 5', 2), o('6+', '6 or more', 2)] },
    { k: 'successor', t: 'radio', l: 'When a leader leaves, is someone ready to take over?', req: true, area: 'workforce', o: [o('most', 'Yes, for most roles', 2), o('some', 'For some roles', 1), o('rarely', 'Rarely', 0)] },
  ] },
  { id: 'systems', title: 'Systems and administration', qs: [
    { k: 'records', t: 'radio', l: 'How do you keep membership records?', req: true, area: 'systems', o: [o('digital', 'A digital database, kept up to date', 2), o('paper', 'A paper register', 1), o('stale', 'We have records, but they are not up to date', 0), o('none', 'We do not keep records', 0)] },
    { k: 'followup', t: 'radio', l: 'How are first-timers followed up?', req: true, area: 'systems', o: [o('set', 'Within 48 hours, with a set process', 2), o('sometimes', 'Sometimes, it depends on who is available', 1), o('rarely', 'Rarely', 0)] },
    { k: 'spending', t: 'radio', l: 'How is spending approved?', req: true, area: 'systems', o: [o('pastor', 'The pastor approves everything alone', 0), o('two', 'The pastor and one other person', 1), o('process', 'A written approval process with more than one signature', 2)] },
    { k: 'fin_reports', t: 'radio', l: 'How often are financial reports prepared?', req: true, area: 'systems', o: [o('monthly', 'Every month', 2), o('yearly', 'Once a year', 1), o('rarely', 'Rarely or never', 0)] },
    { k: 'budget', t: 'radio', l: 'Does the Church work with a yearly budget?', req: true, area: 'systems', o: [o('yes', 'Yes', 2), o('no', 'No', 0)] },
    { k: 'sops', t: 'radio', l: 'Are there written procedures (SOPs) for how work is done?', req: true, area: 'systems', o: [o('most', 'Yes, for most areas', 2), o('some', 'For some areas', 1), o('none', 'No', 0)] },
    { k: 'calendar', t: 'radio', l: 'How far ahead is the Church calendar planned?', req: true, area: 'systems', o: [o('year', 'The whole year', 2), o('month', 'Month by month', 1), o('week', 'Week by week', 0)] },
  ] },
  { id: 'growth', title: 'Growth and retention', qs: [
    { k: 'first_timers', t: 'radio', l: 'First-timers in an average month', req: true, o: [o('0-5', '0 to 5'), o('6-20', '6 to 20'), o('21-50', '21 to 50'), o('50+', 'More than 50')] },
    { k: 'retention', t: 'radio', l: 'Of those first-timers, how many are still attending three months later?', req: true, area: 'growth', o: [o('most', 'Most of them', 2), o('half', 'About half', 1), o('few', 'Only a few', 0), o('unknown', 'We do not know', 0)] },
    { k: 'converts', t: 'radio', l: 'Do new members go through a foundation or discipleship class?', req: true, area: 'growth', o: [o('yes', 'Yes, every new member', 2), o('some', 'Some do', 1), o('no', 'No', 0)] },
    { k: 'serving', t: 'radio', l: 'What share of members serve in a department?', req: true, area: 'growth', o: [o('<10', 'Under 1 in 10', 0), o('10-25', '1 to 2 in 10', 1), o('25-50', '3 to 5 in 10', 2), o('50+', 'More than half', 2)] },
  ] },
  { id: 'load', title: "The pastor's load", qs: [
    { k: 'two_weeks', t: 'radio', l: 'If the pastor were away for two weeks, the Church would', req: true, area: 'load', o: [o('well', 'Run well', 2), o('slows', 'Keep going, but slow down', 1), o('stops', 'Stop in many areas', 0)] },
    { k: 'hours', t: 'radio', l: "The pastor's working hours in a week", req: true, area: 'load', o: [o('<40', 'Under 40', 2), o('40-60', '40 to 60', 1), o('60+', 'Over 60', 0)] },
    { k: 'delegate', t: 'scale', l: 'The pastor hands work to others and lets them finish it', req: true, area: 'load', o: scale('rarely', 'almost always') },
    { k: 'only_pastor', t: 'textarea', l: 'What does only the pastor do today that you would like others to handle?', hint: 'Optional' },
  ] },
  { id: 'challenges', title: 'Your challenges', intro: 'In your own words. This is the part we read most closely.', qs: [
    { k: 'challenge1', t: 'text', l: 'Your biggest challenge right now', req: true },
    { k: 'challenge2', t: 'text', l: 'Second challenge', hint: 'Optional' },
    { k: 'challenge3', t: 'text', l: 'Third challenge', hint: 'Optional' },
    { k: 'tried', t: 'textarea', l: 'What have you already tried?', hint: 'Optional' },
    { k: 'success', t: 'textarea', l: 'What would success look like in 12 months?', req: true },
  ] },
  { id: 'readiness', title: 'Next steps', qs: [
    { k: 'decider', t: 'radio', l: 'Who decides on bringing in outside help?', req: true, o: [o('me', 'I decide'), o('board', 'I decide with our board or leaders'), o('network', 'Our denomination or network must approve')] },
    { k: 'start', t: 'radio', l: 'When would you like to start?', req: true, o: [o('now', 'As soon as possible'), o('1-3', 'In 1 to 3 months'), o('later', 'Later this year'), o('exploring', 'We are still exploring')] },
    { k: 'budget_set', t: 'radio', l: 'Have you set aside a budget for this work?', req: true, o: [o('yes', 'Yes'), o('notyet', 'Not yet'), o('discuss', 'I would like to discuss it on the call')] },
    { k: 'heard', t: 'text', l: 'How did you hear about us?', hint: 'Optional' },
    { k: 'extra', t: 'textarea', l: "Is there anything else you would like us to know about your Church's situation?", hint: 'Optional. Write as much as you need.', max: 10000 },
  ] },
];

export const QUESTIONS = SECTIONS.flatMap(s => s.qs.map(q => ({ ...q, section: s.id })));
const BY_KEY = Object.fromEntries(QUESTIONS.map(q => [q.k, q]));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LIMIT = { text: 200, email: 200, tel: 40, number: 6, textarea: 3000 };

// Cleans what was posted: only known questions, only allowed choices, trimmed and capped. Returns the first problem, by section.
export function checkAnswers(body = {}) {
  const a = {};
  for (const q of QUESTIONS) {
    const raw = body[q.k];
    if (q.t === 'check') { const allowed = new Set(q.o.map(x => x.v)); a[q.k] = [].concat(raw ?? []).map(String).filter(v => allowed.has(v)); continue; }
    const v = String(Array.isArray(raw) ? raw[0] ?? '' : raw ?? '').trim();
    if (q.o) a[q.k] = q.o.some(x => x.v === v) ? v : '';
    else if (q.t === 'number') a[q.k] = /^\d{1,6}$/.test(v) ? v : '';
    else a[q.k] = v.slice(0, q.max || LIMIT[q.t] || 200);
  }
  a.email = (a.email || '').toLowerCase();
  if (String(body.website || '').trim()) return { answers: a, spam: true };
  for (const q of QUESTIONS) {
    if (!q.req) continue;
    const v = a[q.k], missing = Array.isArray(v) ? !v.length : !v;
    if (missing) return { answers: a, error: `Please answer: ${q.l}.`, section: q.section, field: q.k };
  }
  if (!EMAIL_RE.test(a.email)) return { answers: a, error: 'Please check your email address. We need it to reply to you.', section: 'you', field: 'email' };
  if (a.phone.replace(/\D/g, '').length < 7) return { answers: a, error: 'Please add a phone or WhatsApp number we can call.', section: 'you', field: 'phone' };
  return { answers: a };
}

// Score per area (0 to 100, or null when nothing in that area was scored) and the overall average.
export function scoreAnswers(a = {}) {
  const tot = Object.fromEntries(AREAS.map(([k]) => [k, { got: 0, max: 0 }]));
  for (const q of QUESTIONS) {
    if (!q.area || !q.o) continue;
    const pick = q.o.find(x => x.v === a[q.k]);
    if (!pick || pick.pts == null) continue;
    tot[q.area].got += pick.pts; tot[q.area].max += 2;
  }
  const areas = Object.fromEntries(AREAS.map(([k]) => [k, tot[k].max ? Math.round((100 * tot[k].got) / tot[k].max) : null]));
  const vals = Object.values(areas).filter(v => v != null);
  return { areas, overall: vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length) : null };
}

// Plain warning signs, most serious first.
const FLAGS = [
  [a => a.two_weeks === 'stops', 'The Church stops in many areas when the pastor is away.'],
  [a => a.prayer_meet === 'rarely', 'The Church rarely gathers to pray.'],
  [a => a.conflict === 'ongoing', 'Serious conflict is still going on.'],
  [a => a.split === 'large', 'A large group left in a split in the last three years.'],
  [a => a.decisions === 'pastor', 'The pastor makes almost every decision.'],
  [a => a.spending === 'pastor', 'The pastor approves all spending alone.'],
  [a => a.pipeline === 'none', 'No leadership pipeline from member to worker to leader.'],
  [a => a.train_freq === 'never', 'Workers are not trained.'],
  [a => a.worker_curr === 'none', 'No curriculum for training workers.'],
  [a => a.leader_curr === 'no', 'No leadership training curriculum.'],
  [a => a.leader_train === 'none', 'Leaders learn on the job, with no training.'],
  [a => a.successor === 'rarely', 'Rarely anyone ready when a leader leaves.'],
  [a => a.new_leaders === '0', 'No new leaders raised in the last 12 months.'],
  [a => +a.few_people >= 4, 'The same few people do most of the work.'],
  [a => a.intercessors === 'none', 'No prayer team or intercessors.'],
  [a => a.leaders_pray === 'rarely', 'Pastors and leaders rarely pray together.'],
  [a => a.workers_pray === 'rarely', 'Workers rarely pray together before services.'],
  [a => a.left_badly === 'several', 'Several leaders or workers have left badly.'],
  [a => a.split === 'small', 'A small group left in a split in the last three years.'],
  [a => a.conflict_way === 'none', 'No set way to handle disagreements and conflict.'],
  [a => a.job_desc === 'none', 'No written job descriptions.'],
  [a => a.followup === 'rarely', 'First-timers are rarely followed up.'],
  [a => ['few', 'unknown'].includes(a.retention), 'Few first-timers stay, or nobody knows how many stay.'],
  [a => a.records === 'none' || a.records === 'stale', 'Membership records are missing or out of date.'],
  [a => a.fin_reports === 'rarely', 'Financial reports are rarely prepared.'],
  [a => a.budget === 'no', 'No yearly budget.'],
  [a => a.sops === 'none', 'No written procedures (SOPs).'],
  [a => a.constitution === 'none', 'No written constitution or governing policy.'],
  [a => a.board === 'none', 'No board, council or elders.'],
  [a => a.hours === '60+', 'The pastor works more than 60 hours a week.'],
  [a => a.trend === 'falling', 'Attendance has been falling.'],
];
export const flagsFor = a => FLAGS.filter(([test]) => test(a)).map(([, text]) => text);

// The label a person saw for an answer, for the profile and the email.
export function answerText(q, v) {
  if (Array.isArray(v)) return v.join(', ');
  if (q.o) return q.o.find(x => x.v === v)?.label ?? '';
  return v ?? '';
}
export const question = k => BY_KEY[k];
export const level = n => n == null ? '' : n >= 70 ? 'healthy' : n >= 40 ? 'needs work' : 'weak';
export const STATUSES = [['new', 'New'], ['called', 'Called'], ['proposal', 'Proposal sent'], ['engaged', 'Engaged'], ['closed', 'Not going ahead']];

// Plain-text profile, used for the email to Kevin and the admin page.
export function profileText(a, s = scoreAnswers(a), flags = flagsFor(a)) {
  const L = [];
  L.push(`${a.church}, ${a.place}`, `${a.name} (${answerText(BY_KEY.role, a.role)}), ${a.email}, ${a.phone}`, '');
  L.push(`Overall: ${s.overall ?? '-'} out of 100`);
  for (const [k, t] of AREAS) L.push(`  ${t}: ${s.areas[k] ?? '-'} (${level(s.areas[k]) || 'not scored'})`);
  L.push('', flags.length ? 'Warning signs:' : 'No warning signs.', ...flags.map(f => `  - ${f}`));
  if (a.attacks) L.push('', `Spiritual battles they face: ${a.attacks}`);
  if (a.conflict_story) L.push('', `What happened in the conflict or split: ${a.conflict_story}`);
  if (a.extra) L.push('', `Anything else they want us to know: ${a.extra}`);
  L.push('', 'Their challenges:', ...['challenge1', 'challenge2', 'challenge3'].filter(k => a[k]).map((k, i) => `  ${i + 1}. ${a[k]}`));
  if (a.success) L.push('', `Success in 12 months: ${a.success}`);
  if (a.tried) L.push('', `Already tried: ${a.tried}`);
  for (const sec of SECTIONS) {
    L.push('', sec.title);
    for (const q of sec.qs) { const t = answerText(q, a[q.k]); if (t && !['name', 'email', 'phone', 'church', 'place', 'challenge1', 'challenge2', 'challenge3', 'success', 'tried', 'attacks', 'conflict_story', 'extra'].includes(q.k)) L.push(`  ${q.l}: ${t}`); }
  }
  return L.join('\n');
}

// The short summary emailed to the pastor straight after they send the assessment.
// A first look only: strengths, where to look first, a few warning signs, and what happens next.
const h = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WORD = { healthy: 'healthy', 'needs work': 'needs work', weak: 'needs attention' };
export function pastorSummary(a, s = scoreAnswers(a), flags = flagsFor(a)) {
  const first = String(a.name || '').trim().split(/\s+/)[0] || '';
  const rows = AREAS.filter(([k]) => s.areas[k] != null).map(([k, t]) => [t, s.areas[k]]);
  const strong = rows.filter(([, v]) => v >= 70).sort((x, y) => y[1] - x[1]).slice(0, 2), low = [...rows].sort((x, y) => x[1] - y[1]).slice(0, 2).filter(([, v]) => v < 70);
  const signs = flags.slice(0, 3), sig = 'Blessings,\nKevin Ashwe\nThe School of the Local Church';
  const T = [`${first ? 'Beloved ' + first : 'Dearly Beloved'},`, '',
    `Thank you for completing the Church Structure Assessment for ${a.church}. Here is a first look at what your answers show.`, '',
    `Overall: ${s.overall} out of 100`, '', ...rows.map(([t, v]) => `${t}: ${v} (${WORD[level(v)]})`), '',
    ...(strong.length ? [`Where your Church is strong: ${strong.map(([t]) => t).join(' and ')}.`] : []),
    ...(low.length ? [`Where to look first: ${low.map(([t]) => t).join(' and ')}.`] : []),
    ...(signs.length ? ['', 'A few things your answers point to:', ...signs.map(f => `- ${f}`)] : []),
    ...(a.challenge1 ? ['', `You told us your biggest challenge is: "${a.challenge1}". We will keep it in front of us as we study your answers.`] : []),
    '', 'What happens next: we will study your answers and contact you within two working days to arrange a call. On that call we go deeper and agree on the next step together.',
    '', 'These scores come only from your answers. They are a starting point for our conversation, not a final verdict on your Church.', '', sig];
  const text = T.join('\n');
  const bar = v => `<span style="display:inline-block;width:120px;height:8px;background:#e6e9ee;border-radius:4px;vertical-align:middle"><span style="display:block;height:8px;border-radius:4px;width:${v}%;background:${v >= 70 ? '#2b7a3d' : v >= 40 ? '#d6a531' : '#b3412e'}"></span></span>`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#222;max-width:600px">
<p>${first ? 'Beloved ' + h(first) : 'Dearly Beloved'},</p>
<p>Thank you for completing the Church Structure Assessment for <b>${h(a.church)}</b>. Here is a first look at what your answers show.</p>
<p style="font-size:22px;margin:18px 0 8px"><b>${s.overall}</b> <span style="font-size:15px;color:#555">out of 100 overall</span></p>
<table style="border-collapse:collapse;font-size:15px">${rows.map(([t, v]) => `<tr><td style="padding:4px 12px 4px 0">${h(t)}</td><td style="padding:4px 10px 4px 0">${bar(v)}</td><td style="padding:4px 0"><b>${v}</b> <span style="color:#666">${WORD[level(v)]}</span></td></tr>`).join('')}</table>
${strong.length ? `<p><b>Where your Church is strong:</b> ${h(strong.map(([t]) => t).join(' and '))}.</p>` : ''}${low.length ? `<p><b>Where to look first:</b> ${h(low.map(([t]) => t).join(' and '))}.</p>` : ''}
${signs.length ? `<p><b>A few things your answers point to:</b></p><ul>${signs.map(f => `<li>${h(f)}</li>`).join('')}</ul>` : ''}
${a.challenge1 ? `<p>You told us your biggest challenge is: <i>"${h(a.challenge1)}"</i>. We will keep it in front of us as we study your answers.</p>` : ''}
<p><b>What happens next:</b> we will study your answers and contact you within two working days to arrange a call. On that call we go deeper and agree on the next step together.</p>
<p style="color:#555;font-size:14px">These scores come only from your answers. They are a starting point for our conversation, not a final verdict on your Church.</p>
<p>Blessings,<br>Kevin Ashwe<br>The School of the Local Church</p></div>`;
  return { subject: `Your Church Structure Assessment: a first look for ${a.church}`, text, html };
}
