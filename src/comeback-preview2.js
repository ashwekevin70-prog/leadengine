// Dec 28: Kevin asked for changes to the first email; send him the new version as a preview.
import { q } from './db.js';
import { LETTERS, letterHtml, comebackFrom } from './comeback.js';
import { send, merge } from './mail.js';
export async function previewAgain() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('comeback-preview-2') ON CONFLICT DO NOTHING`); if (!f.rowCount || !process.env.REPLY_TO) return null;
  const s = { name: 'Pastor Kevin', token: 'preview' }, L = LETTERS[0]; let r;
  try { await send(process.env.REPLY_TO, `[Preview, updated] ${merge(L.subject, s, true)}`, merge(letterHtml(L, 'preview'), s), 'preview', { pre: L.preheader, from: comebackFrom() }); r = 'Updated first email: preview sent'; }
  catch (e) { r = 'Updated first email: preview failed ' + String(e.message).slice(0, 100); }
  await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at,executed_at,result)
    VALUES('local','comeback','list','-','Uploaded list','{}','Kevin on Dec 28','executed',false,now(),now(),$1)`, [r]);
  return r;
}
