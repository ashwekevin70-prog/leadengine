// Runs the ads agent: checks every minute whether the daily run (sync, decide, act, report) or hourly safety run is due.
import { tickSchedule } from './ads/engine.js';
import { tick as whatsappTick } from './whatsapp-report.js';
process.on('unhandledRejection', e => console.error('Unhandled', e));
let busy = false;
const go = async () => { if (busy) return; busy = true; try { await whatsappTick(); } catch (e) { console.error('WhatsApp report failed', e.message); }
  try { await tickSchedule(); } catch (e) { console.error('Ads run failed', e); } finally { busy = false; } };
setInterval(go, 60000); go();
console.log('Ads agent worker running');
