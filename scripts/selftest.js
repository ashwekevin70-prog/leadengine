// npm run selftest  (on the server: docker compose exec ads npm run selftest)
import { selfTest, selfTestText } from '../src/ads/selftest.js';
import { pool } from '../src/db.js';
const r = await selfTest({ unit: !process.argv.includes('--quick') });
console.log(selfTestText(r)); await pool.end(); process.exit(r.problems ? 1 : 0);
