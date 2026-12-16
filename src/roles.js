// Who filled the form. Pastors get the Pastor follow-ups and newsletters, and only Pastors are reported to Meta and
// Google as leads, so the ads learn to find more Pastors. Workers get the book, their own follow-ups and newsletters.
// People with no answer (older signups, imports, lead forms without the question) are treated as Pastors.
export const ROLES = ['Senior/Resident Pastor', 'Assistant Pastor/Leader', 'Bishop or Overseer', 'Church Worker', 'Other'];
// Answers given before the choices were renamed (Dec 14, 2026), read as today's choices.
const OLD = { 'assistant pastor': 'Assistant Pastor/Leader', 'church worker or leader': 'Church Worker' };
const PASTOR = new Set(ROLES.slice(0, 3));
export const AUDIENCES = { pastor: 'Pastors', worker: 'Workers' };

// The exact answer from our form, or a close answer from a Meta lead form ("senior_pastor", "Church worker").
export function readRole(v) {
  const s = String(v ?? '').trim(); if (!s) return null;
  const exact = ROLES.find(r => r.toLowerCase() === s.toLowerCase()) || OLD[s.toLowerCase()]; if (exact) return exact;
  const t = s.toLowerCase().replace(/[_-]+/g, ' ');
  if (/worker|member|usher|choir|volunteer/.test(t) && !/overseer|pastor|bishop|leader/.test(t)) return 'Church Worker';
  if (/bishop|overseer|apostle|archbishop/.test(t)) return 'Bishop or Overseer';
  if (/assist|associate|youth pastor|zonal|branch|deputy|leader|minister|deacon|elder/.test(t)) return 'Assistant Pastor/Leader';
  if (/senior|resident|lead pastor|head pastor|pastor/.test(t)) return 'Senior/Resident Pastor';
  if (/other/.test(t)) return 'Other';
  return null;
}
export const audienceOf = role => (!role ? null : PASTOR.has(role) ? 'pastor' : 'worker');
export const isWorker = s => s?.audience === 'worker';

const SIG = 'Blessings,\nKevin Ashwe\nThe School of the Local Church';

// The email with the book link, for workers ({{BOOK_LINK}} becomes the download button).
export const WORKER_WELCOME = {
  subject: 'Your copy of "23 Signs" is here',
  preheader: 'Read it, then think of your Pastor.',
  body: `Beloved {{FirstName}},

Thank you for downloading 23 Signs Your Church Structure or System Is Broken.

{{BOOK_LINK}}

When it opens, please do one small thing for me. Hit reply and type one word: RECEIVED.

It takes two seconds. It tells Gmail you want my emails, so my next lessons land in your main inbox instead of Promotions or Spam.

Read it slowly. Many of the signs will help you see your own department more clearly, and serve better in it.

But let me be honest with you. This book was written for Pastors. The changes it talks about can only start with the person who leads the Church.

So as you read, think of your Pastor. In a few days I will show you a simple way to pass it on.

One small request: please move this email to your Primary inbox and save this address to your contacts, so you do not miss my next letter.

${SIG}`,
};

// The first worker follow-ups. Kevin can change or add to them in Admin > Sequence > Follow-ups for workers.
export const WORKER_STEPS = [
  { day: 2, subject: '{{FirstName}}, a gift for your Pastor', preheader: 'Not as a complaint, but as a gift.', body: `Beloved {{FirstName}},

I hope you have started reading 23 Signs Your Church Structure or System Is Broken. Many of the signs will help you serve better in your own department.

But this book was written for Pastors. The changes it talks about can only start with the person who leads the Church.

So here is one thing you can do this week: pass it on to your Pastor. Not as a complaint, but as a gift.

You could say: "Pastor, I read this and thought of how much you carry. I believe it will bless you."

Here is your own link to send:

{{SHARE_BOX}}

When a Pastor sees what is broken and fixes it, the whole Church breathes easier. Including you.

${SIG}` },
  { day: 5, subject: 'Serving well when nobody is watching', preheader: 'Five habits of a worker every Pastor can rely on.', body: `Beloved {{FirstName}},

Every Pastor prays for workers they can rely on. Not perfect people, but faithful ones.

"Moreover it is required in stewards, that a man be found faithful." (1 Corinthians 4:2)

Here are five habits of a worker every Pastor can rely on:

1. Know your role. If nobody has written down what is expected of you, ask your leader to go through it with you, and write it down together.

2. Be there before you are needed. Arriving early is a quiet way of saying "this work matters to me."

3. Report, do not wait to be asked. A short message after each service, "Done, and here is one thing I noticed", lifts a weight off your leader.

4. Train someone. Bring one person alongside you, so the work does not stop when you travel or fall sick.

5. Raise problems with a solution. Instead of "this is not working", say "this is not working, and here is what I suggest."

Pick one of these and practise it this week.

${SIG}` },
  { day: 9, subject: 'Did your Pastor get it?', preheader: 'One message can start a change in your Church.', body: `Beloved {{FirstName}},

A few days ago I asked you to pass 23 Signs Your Church Structure or System Is Broken on to your Pastor.

Did you get the chance?

If not, it is not too late. One message from you can start a change that blesses the whole Church for years.

Here is your link again:

{{SHARE_BOX}}

And if you already sent it, thank you. Reply and tell me what your Pastor said. I read every reply.

${SIG}` },
];
