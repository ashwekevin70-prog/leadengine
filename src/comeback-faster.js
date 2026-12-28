// Kevin, Dec 28: reminders the next day and two days after (was day 3 and day 7), so everything is done within January.
// Moves the reminders already planned, and updates their wording ("Yesterday I sent you").
import { q } from './db.js';
export async function fasterReminders() {
  const f = await q(`INSERT INTO app_flags(name) VALUES('comeback-faster-reminders') ON CONFLICT DO NOTHING`); if (!f.rowCount) return null;
  const a = (await q(`UPDATE email_queue SET scheduled_at=scheduled_at - interval '2 days', html=replace(html, 'A few days ago I sent you', 'Yesterday I sent you')
    WHERE kind='comeback' AND status='queued' AND subject='Did you get your 2027 Training Calendar?'`)).rowCount;
  const b = (await q(`UPDATE email_queue SET scheduled_at=scheduled_at - interval '4 days' WHERE kind='comeback' AND status='queued' AND subject='My last note about the 2027 calendar'`)).rowCount;
  const r = `Reminders moved: ${a} second emails to the next day, ${b} last emails to two days after`;
  await q(`INSERT INTO ad_actions(platform,kind,target_kind,target_ext,target_name,params,reason,status,needs_approval,decided_at,executed_at,result) VALUES('local','comeback','list','-','Uploaded list','{}','Kevin on Dec 28','executed',false,now(),now(),$1)`, [r]);
  return r;
}
