// Keeps follow-up emails at least GAP_H hours apart for each person.
// Without this, a follow-up could land on the same day as the welcome email or a newsletter, and after
// any pause in sending (email not connected yet, circuit breaker) every overdue follow-up would go out
// at once. A follow-up that is too close is not dropped: it and the rest of that person's follow-ups
// slide later together, so the order and the days between them stay the same.
export const GAP_H = 20;
const H = 3600e3;

// jobs: the emails about to be sent in this tick, each { id, kind, subscriber_id, scheduled_at, last_sent }
// (last_sent: when this person last got a welcome, follow-up or newsletter, or null).
// Returns the follow-ups to hold back, one entry per person: { subscriber_id, ids, from, to }.
// Shift that person's queued follow-ups scheduled at or after `from` by (to - from).
export function planSpacing(jobs, now = Date.now()) {
  const by = new Map();
  for (const j of jobs) { if (!by.has(j.subscriber_id)) by.set(j.subscriber_id, []); by.get(j.subscriber_id).push(j); }
  const out = [];
  for (const [sid, list] of by) {
    const t = x => new Date(x).getTime();
    const drips = list.filter(j => j.kind === 'drip').sort((a, b) => t(a.scheduled_at) - t(b.scheduled_at) || a.id - b.id);
    if (!drips.length) continue;
    const last = list[0].last_sent ? t(list[0].last_sent) : 0;
    const otherNow = list.some(j => j.kind !== 'drip'); // a welcome or newsletter is going out to them right now
    let held;
    if (last && now - last < GAP_H * H) held = { list: drips, to: last + GAP_H * H };
    else if (otherNow) held = { list: drips, to: now + GAP_H * H };
    else if (drips.length > 1) held = { list: drips.slice(1), to: now + GAP_H * H };
    if (held) out.push({ subscriber_id: sid, ids: held.list.map(j => j.id), from: new Date(t(held.list[0].scheduled_at)), to: new Date(held.to) });
  }
  return out;
}
