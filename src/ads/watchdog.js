// Emails you if the ads worker has gone quiet (crashed, stopped, server rebooted without it).
import { q } from '../db.js';
import { alertAdmin } from '../mail.js';
import * as meta from './meta.js';
import * as google from './google.js';
export function startWatchdog() {
  if (!meta.configured() && !google.configured()) return; // nothing to watch until an ad platform is connected
  setInterval(async () => {
    try {
      const get = async k => (await q('SELECT value FROM ad_settings WHERE key=$1', [k])).rows[0]?.value;
      const beat = await get('heartbeat'), last = await get('watchdog_alerted');
      const stale = !beat || Date.now() - new Date(beat).getTime() > 3 * 3600e3, recent = last && Date.now() - new Date(last).getTime() < 24 * 3600e3;
      if (stale && !recent) {
        await alertAdmin('Ads agent worker has stopped', `The ads agent has not checked in since ${beat || 'ever'}. No results are being synced and the daily report will not arrive. On the server run: pm2 restart ads (or start it with: npm run ads).`);
        await q(`INSERT INTO ad_settings(key,value) VALUES('watchdog_alerted',$1) ON CONFLICT(key) DO UPDATE SET value=$1`, [new Date().toISOString()]);
      }
    } catch (e) { console.error('Watchdog failed', e.message); }
  }, 30 * 60 * 1000);
}
