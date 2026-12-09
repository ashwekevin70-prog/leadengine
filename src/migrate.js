import fs from 'node:fs';
import { q, pool } from './db.js';
import { upgradeSequence, refreshLibrary, applyReviewFixes } from './sequence-upgrade.js';
for (const f of ['../schema.sql', '../ads-schema.sql']) await q(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const n = await upgradeSequence(pool); if (n) console.log(`Follow-up emails updated to version 2 (${n} emails).`);
const rl = await refreshLibrary(pool); if (rl) console.log(`Refreshed the wording of ${rl} ready-made follow-up email(s) you had not edited.`);
const rf = await applyReviewFixes(pool); if (rf) console.log(`Applied the review fixes to ${rf} follow-up email(s).`);
console.log('Database ready'); await pool.end();
