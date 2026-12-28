// Kevin, Dec 28, 2026: start the comeback emails to the uploaded list, 300 new people a day, from 8am Lagos time on Dec 29.
// Once ever. Also sends Kevin a preview of the three emails from the comeback address, which proves that address can send.
import { q } from './db.js';
import { LETTERS, letterHtml, comebackFrom } from './comeback.js';
import { send, merge } from './mail.js';
export async function startComeback() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('comeback-start-2026-12') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  for (const [k, v] of [['comeback_on', '1'], ['comeback_daily', '300'], ['comeback_start', '2026-12-29T07:00:00Z']])
    await q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, v]);
  const to = process.env.REPLY_TO, out = [];
  if (to) for (const L of LETTERS) {
    const s = { name: 'Pastor Kevin', token: 'preview' };
    try { await send(to, `[Preview ${LETTERS.indexOf(L) + 1} of 3] ${merge(L.subject, s, true)}`, merge(letterHtml(L, 'preview'), s), 'preview', { pre: L.preheader, from: comebackFrom() }); out.push('sent'); }
    catch (e) { out.push('failed: ' + String(e.message).slice(0, 100)); }
  }
  const result = `Comeback emails on: 300 a day from Dec 29, 8am Lagos, from ${comebackFrom().replace(/^.*<|>.*$/g, '')}. Previews: ${out.join(', ') || 'no REPLY_TO'}`;
  await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at,executed_at,result)
    VALUES('local','comeback','list','-','Uploaded list','{}','Kevin on Dec 28','executed',false,now(),now(),$1)`, [result]);
  return result;
}
