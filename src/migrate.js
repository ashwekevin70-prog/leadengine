import fs from 'node:fs';
import { q, pool } from './db.js';
for (const f of ['../schema.sql', '../ads-schema.sql']) await q(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
console.log('Database ready'); await pool.end();
