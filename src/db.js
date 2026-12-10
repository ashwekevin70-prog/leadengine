import 'dotenv/config';
import pg from 'pg';
// Every connection uses your TIMEZONE, so "today" and dates in SQL match the ads agent and your reports.
const TZ = /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(process.env.TIMEZONE || '') ? process.env.TIMEZONE : 'Africa/Lagos';
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: +process.env.DB_POOL || 20, options: `-c timezone=${TZ}` });
export const q = (t, p) => pool.query(t, p);
