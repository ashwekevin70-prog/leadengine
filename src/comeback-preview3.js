// Dec 28: Kevin found the test email's download did not work (it used a dummy link) and did not notice the reply line.
// Send him all three emails again with the working test link and the reply line in a shaded box, and report how the
// real sends are going, so he can see that real people are downloading.
import { q } from './db.js';
import { LETTERS, letterHtml, comebackFrom } from './comeback.js';
import { send, merge } from './mail.js';
export async function previewThree() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('comeback-preview-3') ON CONFLICT DO NOTHING`); if (!f.rowCount || !process.env.REPLY_TO) return null;
  const s = { name: 'Pastor Kevin', token: 'preview' }, out = [];
  for (const [i, L] of LETTERS.entries()) {
    try { await send(process.env.REPLY_TO, `[Test ${i + 1} of 3] ${merge(L.subject, s, true)}`, merge(letterHtml(L, 'preview'), s), 'preview', { pre: L.preheader, from: comebackFrom() }); out.push(`test ${i + 1} sent`); }
    catch (e) { out.push(`test ${i + 1} failed ${String(e.message).slice(0, 80)}`); }
  }
  let stats = '';
  try {
    const { rows: [r] } = await q(`SELECT count(*)::int people, count(downloaded_at)::int downloaded, max(downloaded_at) last_download,
      (SELECT count(*)::int FROM email_queue WHERE kind='comeback' AND status='sent') emails_sent,
      (SELECT count(*)::int FROM email_queue WHERE kind='comeback' AND status='failed') emails_failed FROM comeback`);
    stats = JSON.stringify(r);
  } catch (e) { stats = 'stats failed ' + String(e.message).slice(0, 80); }
  const result = out.join(', ') + ' | ' + stats;
  await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at,executed_at,result)
    VALUES('local','comeback','list','-','Uploaded list','{}','Kevin on Dec 28: test emails again','executed',false,now(),now(),$1)`, [result]);
  return result;
}
