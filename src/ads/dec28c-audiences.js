// Kevin, Dec 28: build the audiences for a reminder ad next week. Nothing is spent: no ad uses them yet.
// Lists go to Meta hashed only (createAudience), and people in countries where tracking is not allowed are left out.
import { q } from '../db.js';
import * as meta from './meta.js';
import { trackingBlocked } from './util.js';

const emailsOf = async where => (await q(`SELECT email, country FROM subscribers WHERE ${where}`)).rows.filter(r => !trackingBlocked(r.country)).map(r => r.email);
export async function dec28cAudiences() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('ads-dec28c-audiences') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const day = new Date().toISOString().slice(0, 10), made = [], out = [];
  const step = async (label, fn) => { try { const r = await fn(); if (r) { made.unshift({ ...r, at: new Date().toISOString() }); out.push(`${r.name}: made`); } }
    catch (e) { out.push(`${label}: failed (${String(e.message).slice(0, 160)})`); } };
  const list = async (label, where) => { const em = await emailsOf(where); if (em.length < 100) { out.push(`${label}: only ${em.length} people, Meta needs 100`); return null; }
    return { id: await meta.createAudience(`${label} ${day}`, em), name: `${label} (${em.length} people)` }; };
  let pastors;
  await step('Signed up, not confirmed', () => list('Signed up, not confirmed', `status='pending' AND created_at < now() - interval '1 day' AND created_at > now() - interval '60 days' AND coalesce(source,'') <> 'import'`));
  await step('Confirmed Pastors', async () => { const r = await list('Confirmed Pastors', `status='subscribed' AND confirmed_at IS NOT NULL AND audience='pastor'`); pastors = r; return r; });
  if (pastors) await step('Lookalike', async () => ({ id: await meta.createLookalike(pastors.id, 'Nigeria', 0.01), name: 'Lookalike 1% of confirmed Pastors in Nigeria' }));
  await step('Everyone on the list', () => list('Everyone on the list (to leave out of the reminder ad)', `status='subscribed'`));
  await step('Page engagers', async () => ({ id: await meta.createPageEngagers(`Engaged with the Facebook Page or ads, 90 days ${day}`), name: 'Engaged with the Facebook Page or its ads in the last 90 days' }));
  const { rows: [st] } = await q(`SELECT value FROM ad_settings WHERE key='audiences'`);
  await q(`INSERT INTO ad_settings(key,value) VALUES('audiences',$1) ON CONFLICT(key) DO UPDATE SET value=$1, updated_at=now()`, [JSON.stringify([...made, ...JSON.parse(st?.value || '[]')].slice(0, 30))]);
  const result = out.join(' | ');
  await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at,executed_at,result)
    VALUES('meta','audiences','account','-','Reminder ad audiences','{}','Kevin on Dec 28: build the audiences now, run the reminder ad next week','executed',false,now(),now(),$1)`, [result]);
  return result;
}
