import fs from 'node:fs';
import { q, pool } from './db.js';
import { upgradeSequence, refreshLibrary, applyReviewFixes, addBundleWeek, addBuyerVersions, refreshBuyerVersions, addSixRoots, addMonthTwo, fixMonthTwoPs, addShareBox, upgradeLetters, fixLetterLines } from './sequence-upgrade.js';
for (const f of ['../schema.sql', '../ads-schema.sql']) await q(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const n = await upgradeSequence(pool); if (n) console.log(`Follow-up emails updated to version 2 (${n} emails).`);
const rl = await refreshLibrary(pool); if (rl) console.log(`Refreshed the wording of ${rl} ready-made follow-up email(s) you had not edited.`);
const rf = await applyReviewFixes(pool); if (rf) console.log(`Applied the review fixes to ${rf} follow-up email(s).`);
const bw = await addBundleWeek(pool); if (bw) console.log(`Added ${bw} bundle week follow-up email(s) (days 13 to 17).`);
const bv = await addBuyerVersions(pool); if (bv) console.log(`Added a buyer version to ${bv} bundle email(s).`);
const rb = await refreshBuyerVersions(pool); if (rb) console.log(`Updated the wording of ${rb} buyer version(s) you had not edited.`);
const sr = await addSixRoots(pool); if (sr) console.log(`Six Roots series: ${sr.added} added, ${sr.moved.length} moved, ${sr.retired.length} retired, ${sr.kept.length} left as you edited them.`);
const m2 = await addMonthTwo(pool); if (m2) console.log(`Two-month follow-ups: ${m2.added} added, ${m2.moved.length} moved, ${m2.retired.length} made way.`);
const ps = await fixMonthTwoPs(pool); if (ps) console.log(`Two-month P.S. lines: ${ps.steps} letters, ${ps.queued} waiting emails updated.`);
const sb = await addShareBox(pool); if (sb) console.log(`Pass it on box: added to ${sb.letters} follow-ups (${sb.queued} waiting emails); ${sb.linked} earlier signups linked to who shared.`);
const lv = await upgradeLetters(pool); if (lv) console.log(`Stronger letters: ${lv.upgraded} rewritten, ${lv.kept.length} left as edited.`);
const ll = await fixLetterLines(pool); if (ll) console.log(`Letter wording: ${ll.steps} letters, ${ll.queued} waiting emails updated.`);
{ const { capitaliseEmails } = await import('./pastor-capitals.js'); const pc = await capitaliseEmails(pool); if (pc) console.log(pc.report + ` Blog post updated: ${pc.posts}.`); }
// The sharers' thank-you gift: "Crushing Lateness to Church Meetings" (files/gift.pdf) after 5 confirmed friends. Only set if you have not set it yourself.
{ const r = await pool.query(`INSERT INTO ad_settings(key,value) VALUES ('referral_on','1'),('referral_goal','5'),('referral_gift','Crushing Lateness to Church Meetings') ON CONFLICT DO NOTHING`); if (r.rowCount) console.log('Sharers gift switched on: Crushing Lateness to Church Meetings after 5 confirmed friends.'); }
// Kevin's choice (Dec 12, 2026): the gift is on, after 5 confirmed friends. Once; later changes in Admin > Sharers stay.
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('sharers-gift-5') ON CONFLICT DO NOTHING`);
  if (f.rowCount) { for (const [k, v] of [['referral_on', '1'], ['referral_goal', '5']]) await pool.query(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, v]); console.log('Sharers gift: on, after 5 confirmed friends.'); } }
// Kevin's headline test (Dec 12, 2026): the original page against two new headlines. Once; later changes in Admin > Ads agent > Landing page stay.
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('headline-test-2026-12') ON CONFLICT DO NOTHING`);
  if (f.rowCount) {
    await pool.query(`UPDATE lp_variants SET active = false WHERE active`);
    for (const [name, h] of [['Depends on you', 'Why does everything in your Church still depend on you?'], ['One evening', 'Find what is quietly holding your Church back, in one evening']])
      await pool.query(`INSERT INTO lp_variants(name, headline, active) VALUES($1, $2, true)`, [name, h]);
    for (const [k, v] of [['lp_control', '1'], ['lp_test_started', new Date().toISOString().slice(0, 10)]]) await pool.query(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [k, v]);
    console.log('Headline test started: the original page and 2 new headlines.'); } }
{ const { switchToNaira } = await import('./ads/naira-switch.js'); const ns = await switchToNaira(pool); if (ns) console.log(`Ads now in naira at ₦1,340 to $1: settings, ${ns.metrics} result rows, ${ns.entities} budgets, ${ns.campaigns} campaigns and ${ns.proposals} waiting suggestions converted.`); }
const { seedStore } = await import('./store.js'); const ss = await seedStore(pool); if (ss) console.log(`Added ${ss} store products as drafts (add prices in Admin > Store).`);
// Workers' own follow-ups (src/roles.js), added once. Kevin can change them in Admin > Sequence > Follow-ups for workers.
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('worker-series-2026-12') ON CONFLICT DO NOTHING`);
  if (f.rowCount) { const { WORKER_STEPS } = await import('./roles.js');
    for (const w of WORKER_STEPS) await pool.query(`INSERT INTO sequence_steps(day_offset,subject,body,preheader,audience) VALUES($1,$2,$3,$4,'worker')`, [w.day, w.subject, w.body, w.preheader]);
    console.log(`Workers' follow-ups: ${WORKER_STEPS.length} emails added.`); } }
// The form choices were renamed (Dec 14, 2026): "Assistant Pastor" is now "Assistant Pastor/Leader", "Church worker or leader" is now "Church Worker".
{ const r = await pool.query(`UPDATE subscribers SET role = CASE role WHEN 'Assistant Pastor' THEN 'Assistant Pastor/Leader' ELSE 'Church Worker' END WHERE role IN ('Assistant Pastor','Church worker or leader')`);
  if (r.rowCount) console.log(`Renamed the form answer for ${r.rowCount} people.`); }
// The Church Worker letters (src/worker-letters.js), added once after the first three. Workers already on the list get the ones still ahead of them.
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('worker-letters-2026-12') ON CONFLICT DO NOTHING`);
  if (f.rowCount) { const { WORKER_LETTERS } = await import('./worker-letters.js'); let added = 0, queued = 0;
    for (const w of WORKER_LETTERS) {
      const { rows: [st] } = await pool.query(`INSERT INTO sequence_steps(day_offset,subject,body,preheader,audience) SELECT $1,$2,$3,$4,'worker'
        WHERE NOT EXISTS (SELECT 1 FROM sequence_steps WHERE audience='worker' AND lower(trim(subject))=lower(trim($2))) RETURNING id`, [w.day, w.subject, w.body, w.preheader]);
      if (!st) continue; added++;
      queued += (await pool.query(`INSERT INTO email_queue(subscriber_id,kind,subject,html,scheduled_at,step_id,preheader) SELECT id,'drip',$2,$3,confirmed_at+make_interval(days=>$4),$1,$5
        FROM subscribers WHERE status='subscribed' AND audience='worker' AND confirmed_at IS NOT NULL AND confirmed_at+make_interval(days=>$4) > now()`, [st.id, w.subject, w.body, w.day, w.preheader])).rowCount;
    }
    console.log(`Church Worker letters: ${added} added, ${queued} waiting emails for workers already on the list.`); } }
// Church Worker letters point to the Academy page (Dec 14, 2026), in the letters and in emails waiting to go out.
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('worker-academy-link') ON CONFLICT DO NOTHING`);
  if (f.rowCount) { const [a, b] = ['https://kevinashwe.com/training', 'https://kevinashwe.com/academy'];
    const ids = (await pool.query(`UPDATE sequence_steps SET body=replace(body,$1,$2) WHERE audience='worker' AND strpos(body,$1)>0 RETURNING id`, [a, b])).rows.map(r => r.id);
    const w = (await pool.query(`UPDATE email_queue SET html=replace(html,$1,$2) WHERE step_id=ANY($3) AND status IN ('queued','held') AND strpos(html,$1)>0`, [a, b, ids])).rowCount;
    if (ids.length) console.log(`Church Worker letters now point to the Academy page: ${ids.length} letters, ${w} waiting emails.`); } }
// Kevin's choice (Dec 14, 2026): the day 122 Church Worker letter "Thank you for serving" is removed, and its waiting emails cancelled.
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('worker-122-removed') ON CONFLICT DO NOTHING`);
  if (f.rowCount) { const ids = (await pool.query(`SELECT id FROM sequence_steps WHERE audience='worker' AND subject='Thank you for serving'`)).rows.map(r => r.id);
    if (ids.length) { const c = await pool.query(`UPDATE email_queue SET status='skipped', error='letter removed' WHERE step_id=ANY($1) AND status IN ('queued','held')`, [ids]);
      await pool.query(`DELETE FROM sequence_steps WHERE id=ANY($1)`, [ids]); console.log(`Removed the day 122 Church Worker letter (${c.rowCount} waiting emails cancelled).`); } } }
{ const { seedNigeria } = await import('./ads/seed-ng.js'); const id = await seedNigeria(pool); if (id) console.log(`Nigeria campaign drafted (Ads agent > Campaigns, number ${id}): 4 ready ads waiting for your approval.`); }
{ const { swapToChecklist } = await import('./ads/seed-ng.js'); const n = await swapToChecklist(pool); if (n) console.log('Nigeria campaign: the Prayer ad with the yellow picture now uses the checklist picture.'); }
{ const { budget7000 } = await import('./ads/seed-ng.js'); if (await budget7000(pool)) console.log('Nigeria campaign: ₦7,000 a day.'); }
{ const { fixSettingsAndDrafts } = await import('./ads/settings-fix.js'); const d = await fixSettingsAndDrafts(pool); if (d) console.log('Ads settings fixed: ' + d.join('; ') + '.'); }
{ const { fixSettingsAgain } = await import('./ads/settings-fix.js'); const d = await fixSettingsAgain(pool); if (d?.length) console.log('Ads settings fixed again: ' + d.join('; ') + '.'); }
{ const { advantagePlus } = await import('./ads/seed-ng.js'); if (await advantagePlus(pool)) console.log('Nigeria campaign: Advantage+ audience and placements on.'); }
// Kevin's request (Dec 15, 2026): remove one subscriber completely. Not added to the erased list, so the address can sign up again.
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('remove-sub-pastorkevinashwe') ON CONFLICT DO NOTHING`);
  if (f.rowCount) { const em = 'pastorkevinashwe@gmail.com', ids = (await pool.query(`SELECT id FROM subscribers WHERE lower(trim(email))=$1`, [em])).rows.map(r => r.id);
    if (ids.length) { await pool.query(`DELETE FROM email_queue WHERE subscriber_id=ANY($1)`, [ids]);
      await pool.query(`DELETE FROM event_registrations WHERE lower(email)=$1`, [em]).catch(() => {});
      await pool.query(`DELETE FROM subscribers WHERE id=ANY($1)`, [ids]); }
    console.log(`Removed subscriber ${em}: ${ids.length} record(s).`); } }
// Kevin's request (Dec 15, 2026): remove two more subscribers completely, not blocked, so they can sign up again.
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('remove-subs-2') ON CONFLICT DO NOTHING`);
  if (f.rowCount) for (const em of ['localchurchschool@gmail.com', 'ashwekevin70@gmail.com']) {
    const ids = (await pool.query(`SELECT id FROM subscribers WHERE lower(trim(email))=$1`, [em])).rows.map(r => r.id);
    if (ids.length) { await pool.query(`DELETE FROM email_queue WHERE subscriber_id=ANY($1)`, [ids]);
      await pool.query(`DELETE FROM event_registrations WHERE lower(email)=$1`, [em]).catch(() => {});
      await pool.query(`DELETE FROM subscribers WHERE id=ANY($1)`, [ids]); }
    console.log(`Removed subscriber ${em}: ${ids.length} record(s).`); } }
// Kevin's request (Dec 15, 2026): remove pastorkevinashwe@gmail.com again, to test the signup once more.
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('remove-sub-pastorkevinashwe-2') ON CONFLICT DO NOTHING`);
  if (f.rowCount) { const em = 'pastorkevinashwe@gmail.com', ids = (await pool.query(`SELECT id FROM subscribers WHERE lower(trim(email))=$1`, [em])).rows.map(r => r.id);
    if (ids.length) { await pool.query(`DELETE FROM email_queue WHERE subscriber_id=ANY($1)`, [ids]); await pool.query(`DELETE FROM event_registrations WHERE lower(email)=$1`, [em]).catch(() => {}); await pool.query(`DELETE FROM subscribers WHERE id=ANY($1)`, [ids]); }
    console.log(`Removed subscriber ${em} again: ${ids.length} record(s).`); } }
// Reminders already waiting to go out get the plain confirm link too (Dec 15, 2026).
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('reminder-plain-link') ON CONFLICT DO NOTHING`);
  if (f.rowCount) { const r = await pool.query(`UPDATE email_queue SET html = replace(replace(regexp_replace(html, '<a href="([^"]+)" style="background:#1a3a5c[^"]*">Confirm and get my free copy</a>', '<a href="\\1">Tap here to confirm and get the book</a>'), 'the button below', 'the link below'), 'The button below', 'The link below') WHERE kind='reminder' AND status IN ('queued','held')`);
    if (r.rowCount) console.log(`Waiting reminders now use a plain link: ${r.rowCount}.`); } }
// Kevin's choice (Dec 15, 2026): the confirm reminder goes 3 hours after signup.
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('reminder-3-hours') ON CONFLICT DO NOTHING`);
  if (f.rowCount) { await pool.query(`INSERT INTO ad_settings(key,value) VALUES('reminder_hours','3') ON CONFLICT(key) DO UPDATE SET value='3', updated_at=now()`); console.log('Confirm reminder: 3 hours after signup.'); } }
if ((await pool.query(`INSERT INTO app_flags(name) VALUES('reminder-20-hours') ON CONFLICT DO NOTHING`)).rowCount) {
  await pool.query(`INSERT INTO ad_settings(key,value) VALUES('reminder_hours2','20') ON CONFLICT(key) DO UPDATE SET value='20', updated_at=now()`);
  console.log('Second confirm reminder set to 20 hours');
}
// Uploaded leads who asked for the book through the ads before this existed: make them new leads and send the book now.
if ((await pool.query(`INSERT INTO app_flags(name) VALUES('adopt-uploaded-askers') ON CONFLICT DO NOTHING`)).rowCount) {
  const { adoptImport } = await import('./welcome.js');
  const { rows } = await pool.query(`SELECT DISTINCT s.id, s.meta_lead_id FROM subscribers s JOIN email_queue e ON e.subscriber_id=s.id
    WHERE s.source='import' AND e.kind='already' AND e.scheduled_at > now() - interval '30 days'`);
  for (const r of rows) await adoptImport(r.id, { source: r.meta_lead_id ? 'leadform' : 'landing', report: false });
  console.log(`Uploaded leads who asked for the book: ${rows.length} made new leads.`);
}
// Kevin's request (Dec 16, 2026): target per confirmed subscriber from ₦4,000 to ₦300.
if ((await pool.query(`INSERT INTO app_flags(name) VALUES('target-cpl-300') ON CONFLICT DO NOTHING`)).rowCount) {
  await pool.query(`INSERT INTO ad_settings(key,value) VALUES('target_cpl','300') ON CONFLICT(key) DO UPDATE SET value='300', updated_at=now()`);
  console.log('Target per confirmed subscriber set to 300.');
}
// Kevin asked for advice before the change, so the target goes back to ₦4,000 until he decides.
if ((await pool.query(`INSERT INTO app_flags(name) VALUES('target-cpl-back-4000') ON CONFLICT DO NOTHING`)).rowCount) {
  await pool.query(`INSERT INTO ad_settings(key,value) VALUES('target_cpl','4000') ON CONFLICT(key) DO UPDATE SET value='4000', updated_at=now()`);
  console.log('Target per confirmed subscriber back to 4000.');
}
// Kevin's decision (Dec 16, 2026): target per confirmed subscriber ₦400.
if ((await pool.query(`INSERT INTO app_flags(name) VALUES('target-cpl-400') ON CONFLICT DO NOTHING`)).rowCount) {
  await pool.query(`INSERT INTO ad_settings(key,value) VALUES('target_cpl','400') ON CONFLICT(key) DO UPDATE SET value='400', updated_at=now()`);
  console.log('Target per confirmed subscriber set to 400.');
}
// Follow-ups held up by the missing Amazon configuration set (Dec 17): send them now.
if ((await pool.query(`INSERT INTO app_flags(name) VALUES('ses-config-set-retry') ON CONFLICT DO NOTHING`)).rowCount)
  await pool.query(`UPDATE email_queue SET status='queued', scheduled_at=now(), attempts=0, error=NULL WHERE status IN ('queued','failed') AND error ILIKE '%Configuration set%does not exist%'`);
// Kevin's own addresses, removed so he can test the signup and where the email lands (Dec 17).
{ const f = await pool.query(`INSERT INTO app_flags(name) VALUES('remove-kevin-tests-dec17') ON CONFLICT DO NOTHING`);
  if (f.rowCount) for (const em of ['ashwekevin70@gmail.com', 'finance272@gmail.com', 'pastorkevinashwe@gmail.com']) {
    const ids = (await pool.query(`SELECT id FROM subscribers WHERE lower(trim(email))=$1`, [em])).rows.map(r => r.id);
    if (ids.length) { await pool.query(`DELETE FROM email_queue WHERE subscriber_id=ANY($1)`, [ids]); await pool.query(`DELETE FROM page_taps WHERE subscriber_id=ANY($1)`, [ids]).catch(() => {});
      await pool.query(`DELETE FROM event_registrations WHERE lower(email)=$1`, [em]).catch(() => {}); await pool.query(`DELETE FROM subscribers WHERE id=ANY($1)`, [ids]); }
    console.log(`Removed test address ${em}: ${ids.length} record(s).`); } }
// A limited database user for the website and the workers (docker-compose.yml): it can read and write the data,
// but cannot change tables, read server files or run programs, as the main (setup) user can. Only this setup step uses the main user.
{ const pw = process.env.DB_APP_PASSWORD || process.env.DB_PASSWORD;
  if (pw) {
    const c = await pool.connect();
    try {
      const me = (await c.query('SELECT current_user u, current_database() d')).rows[0];
      await c.query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='leads_app') THEN CREATE ROLE leads_app LOGIN; END IF; END $$`);
      await c.query(`ALTER ROLE leads_app WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 60 PASSWORD ${c.escapeLiteral(pw)}`);
      await c.query(`REVOKE CREATE ON SCHEMA public FROM PUBLIC`);
      await c.query(`GRANT CONNECT ON DATABASE ${c.escapeIdentifier(me.d)} TO leads_app`);
      await c.query(`GRANT USAGE ON SCHEMA public TO leads_app`);
      await c.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO leads_app`);
      await c.query(`GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO leads_app`);
      await c.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${c.escapeIdentifier(me.u)} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO leads_app`);
      await c.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${c.escapeIdentifier(me.u)} IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO leads_app`);
    } catch (e) { console.error('Limited database user not updated:', e.message); } finally { c.release(); }
  }
}
// Once, after marking uploaded contacts' emails: tidy the queue table so the worker's quick lookup is used straight away.
try { if (!(await pool.query(`SELECT 1 FROM app_flags WHERE name='eq-imp-vacuum'`)).rowCount) {
  const c = await pool.connect();
  try { await c.query('SET max_parallel_maintenance_workers = 0'); await c.query('VACUUM ANALYZE email_queue'); } finally { c.release(); }
  await pool.query(`INSERT INTO app_flags(name) VALUES('eq-imp-vacuum') ON CONFLICT DO NOTHING`); } }
catch (e) { console.error('Queue tidy skipped (tries again next update):', e.message); }
console.log('Database ready'); await pool.end();
