// Dec 28: the lookalike of confirmed Pastors again, in Meta's new format (no country in the lookalike itself).
// Also records, in short form, which reminder-ad audiences now exist.
import { q } from '../db.js';
import * as meta from './meta.js';
export async function dec28dLookalike() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('ads-dec28d-lookalike') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const { rows: [st] } = await q(`SELECT value FROM ad_settings WHERE key='audiences'`), made = JSON.parse(st?.value || '[]');
  const p = made.find(x => /^Confirmed Pastors/.test(x.name)); let res;
  if (!p) res = 'Lookalike: no Confirmed Pastors audience found';
  else try { made.unshift({ id: await meta.createLookalike(p.id, 'Nigeria', 0.01), name: 'Lookalike 1% of confirmed Pastors (shown in Nigeria by the ad set)', at: new Date().toISOString() }); res = 'Lookalike: made'; }
  catch (e) { res = `Lookalike: failed (${String(e.message).slice(0, 120)})`; }
  await q(`UPDATE ad_settings SET value=$1, updated_at=now() WHERE key='audiences'`, [JSON.stringify(made.slice(0, 30))]);
  const today = made.filter(x => x.at > new Date(Date.now() - 864e5).toISOString()).map(x => x.name.split(' (')[0].slice(0, 30)).join('; ');
  const result = `${res}. Audiences now: ${today}`;
  await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at,executed_at,result)
    VALUES('meta','audiences','account','-','Reminder ad audiences','{}','Lookalike in Meta''s new format','executed',false,now(),now(),$1)`, [result]);
  return result;
}
