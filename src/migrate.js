import fs from 'node:fs';
import { q, pool } from './db.js';
import { upgradeSequence } from './sequence-upgrade.js';
for (const f of ['../schema.sql', '../ads-schema.sql']) await q(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const n = await upgradeSequence(pool); if (n) console.log(`Follow-up emails updated to version 2 (${n} emails).`);
console.log('Database ready'); await pool.end();
