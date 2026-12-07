// Imports a lead file (Excel or CSV). Used by Admin > Import leads, and by files the server imports by itself (imports/).
import fs from 'node:fs';
import dns from 'node:dns/promises';
import crypto from 'node:crypto';
import { q } from './db.js';
import { readSheet, findColumns, countryFromPhone } from './sheet.js';
import { tidyName, TYPOS, DISPOSABLE } from './util.js';
const hash = e => crypto.createHash('sha256').update(String(e).toLowerCase()).digest('hex');

// Returns a plain-text report.
export async function importLeads(buf, opts = {}) {
  let rows; try { rows = readSheet(buf); }
  catch { return ('This file could not be read. Save it as .xlsx or .csv and try again.'); }
  if (!rows.length) return ('The file is empty.');
  const c = findColumns(rows[0]), hasH = c.header;
  if (c.email < 0) return ('No email column was found. Make sure one column is called "email".');
  const cell = (r, i) => i >= 0 ? String(r[i] ?? '').trim() : '', defCountry = String(opts.country || '').trim().slice(0, 60);
  let fromPhone = 0, fromBox = 0, unknown = 0;
  const erased = new Set((await q('SELECT hash FROM erased')).rows.map(x => x.hash));
  const fileTag = String(opts.tag || '').trim().toLowerCase(), seen = new Set(), good = []; let invalid = 0, dup = 0, fixed = 0, junk = 0;
  for (const r of rows.slice(hasH ? 1 : 0)) {
    let email = cell(r, c.email).toLowerCase(); { const [lp, dm] = email.split('@'); if (TYPOS[dm]) { email = lp + '@' + TYPOS[dm]; fixed++; } }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { invalid++; continue; }
    if (DISPOSABLE.has(email.split('@')[1]) || erased.has(hash(email))) { junk++; continue; }
    if (seen.has(email)) { dup++; continue; } seen.add(email);
    const tags = [...new Set([fileTag, ...(c.tags >= 0 ? r[c.tags] || '' : '').split(';')].map(x => x.trim().toLowerCase()).filter(Boolean))];
    const name = cell(r, c.name) || [cell(r, c.first), cell(r, c.last)].filter(Boolean).join(' ');
    let country = cell(r, c.country).slice(0, 60);
    if (!country) { country = countryFromPhone(cell(r, c.phone)); if (country) fromPhone++; else if (defCountry) { country = defCountry; fromBox++; } else { country = 'Unknown'; unknown++; } }
    good.push({ email, name: tidyName(name).slice(0, 80), country, tags });
  }
  if (opts.block) { // a block list: these people are never emailed, even if they are uploaded again later
    let blocked = 0;
    for (const g of good) {
      const r = await q(`INSERT INTO subscribers(email,name,country,status,consent_text,source,tags,suppressed_reason,suppressed_at) VALUES($1,$2,$3,'suppressed','Imported block list','import-block',$4,$5,now())
       ON CONFLICT(email) DO UPDATE SET status='suppressed', suppressed_reason=coalesce(subscribers.suppressed_reason,$5), suppressed_at=coalesce(subscribers.suppressed_at,now()) RETURNING id`, [g.email, g.name, g.country, g.tags, String(opts.reason || 'imported block list').slice(0, 60)]);
      await q(`DELETE FROM email_queue WHERE subscriber_id=$1 AND status='queued'`, [r.rows[0].id]); blocked++;
    }
    return (`Done.\nBlocked: ${blocked}\nInvalid emails: ${invalid}\nDuplicates inside the file: ${dup}\n\nThese people will never be emailed, even if they appear in a lead file you upload later.`);
  }
  const mx = new Map(), doms = [...new Set(good.map(g => g.email.split('@')[1]))];
  for (let i = 0; i < doms.length; i += 50) await Promise.all(doms.slice(i, i + 50).map(async d => { try { mx.set(d, (await dns.resolveMx(d)).length > 0); } catch { mx.set(d, false); } }));
  let added = 0, existing = 0, noMx = 0;
  for (const g of good) {
    if (!mx.get(g.email.split('@')[1])) { noMx++; continue; }
    const r = await q(`INSERT INTO subscribers(email,name,country,status,consent_text,source,tags,confirmed_at) VALUES($1,$2,$3,'subscribed','Imported existing lead','import',$4,now())
     ON CONFLICT(email) DO UPDATE SET tags=(SELECT ARRAY(SELECT DISTINCT unnest(subscribers.tags||EXCLUDED.tags)))${opts.replaceNames ? ', name=EXCLUDED.name' : ''} RETURNING (xmax=0) AS inserted`, [g.email, g.name, g.country, g.tags]);
    r.rows[0].inserted ? added++ : existing++;
  }
  return (`Done.\nAdded: ${added}\nAlready in the system (tags merged): ${existing}\nDuplicates inside the file: ${dup}\nInvalid emails: ${invalid}\nDomains that cannot receive mail: ${noMx}\nTypos fixed (for example gmial.com): ${fixed}\nSkipped (disposable addresses or people who asked for deletion): ${junk}\n\nCountry taken from the phone number: ${fromPhone}\nCountry taken from the box: ${fromBox}\nCountry unknown: ${unknown}\n\nImported leads do not get the welcome sequence. They are ready for broadcasts.`);
}

// Files listed in imports/manifest.json are imported once each, in order, when the web server starts.
// The result is saved under "auto_import_<id>" and shown on the Import page. Safe to run twice: imports only merge.
export async function runPendingImports(dir = new URL('../imports/', import.meta.url).pathname) {
  let list; try { list = JSON.parse(fs.readFileSync(dir + 'manifest.json', 'utf8')); } catch { return; }
  for (const job of list) {
    const key = 'auto_import_' + String(job.id).replace(/[^\w-]/g, '');
    if ((await q('SELECT 1 FROM ad_settings WHERE key=$1', [key])).rowCount) continue;
    let report; try { report = await importLeads(fs.readFileSync(dir + job.file), job); }
    catch (e) { console.error('auto import', job.file, e); report = 'Could not import: ' + e.message; }
    report = `${job.label || job.file} (imported ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC)\n${report}`;
    await q(`INSERT INTO ad_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [key, report]);
    console.log('Auto import done:', report.split('\n').slice(0, 4).join(' | '));
  }
}
export async function autoImportReports() {
  return (await q(`SELECT value FROM ad_settings WHERE key LIKE 'auto_import_%' ORDER BY updated_at DESC LIMIT 10`)).rows.map(r => r.value);
}
