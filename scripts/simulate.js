// Tests bounce and complaint handling with Amazon's official simulator addresses (safe, no reputation damage)
import 'dotenv/config';
import { q, pool } from '../src/db.js';
for (const e of ['success@simulator.amazonses.com', 'bounce@simulator.amazonses.com', 'complaint@simulator.amazonses.com']) {
  await q(`INSERT INTO subscribers(email,name,country,status,source,tags) VALUES($1,'SES Test','Nigeria','subscribed','simulator','{simulator}') ON CONFLICT(email) DO UPDATE SET status='subscribed'`, [e]);
  const { rows: [s] } = await q('SELECT id FROM subscribers WHERE email=$1', [e]);
  await q(`INSERT INTO email_queue(subscriber_id,kind,subject,html) VALUES($1,'broadcast','SES simulator test','<p>Hello {{FirstName}}</p>')`, [s.id]);
}
console.log("Queued. With the worker running, wait 2 minutes, then run:\nSELECT email,status,suppressed_reason FROM subscribers WHERE source='simulator';\nbounce and complaint must show status suppressed.");
await pool.end();
