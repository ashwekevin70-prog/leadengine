// Runs the ads agent: checks every minute whether the daily run (sync, decide, act, report) or hourly safety run is due.
import { tickSchedule } from './ads/engine.js';
import { tick as whatsappTick } from './whatsapp-report.js';
process.on('unhandledRejection', e => console.error('Unhandled', e));
let busy = false;
const go = async () => { if (busy) return; busy = true; try { await whatsappTick(); } catch (e) { console.error('WhatsApp report failed', e.message); }
  try { await tickSchedule(); } catch (e) { console.error('Ads run failed', e); } finally { busy = false; } };
// Kevin's approved changes of Dec 20 (once), then the usual schedule.
import('./ads/dec20-changes.js').then(m => m.dec20Changes()).then(r => r && console.log('Dec 20 changes', JSON.stringify(r)), e => console.error('Dec 20 changes failed', e))
import('./ads/dec28-changes.js').then(m => m.dec28Changes()).then(r => r && console.log('Dec 28 changes', JSON.stringify(r)), e => console.error('Dec 28 changes failed', e))
import('./ads/dec28b-changes.js').then(m => new Promise(r => setTimeout(r, 60000)).then(() => m.dec28bChanges())).then(r => r && console.log('Dec 28b changes', JSON.stringify(r)), e => console.error('Dec 28b changes failed', e))
import('./ads/dec28c-audiences.js').then(m => m.dec28cAudiences()).then(r => r && console.log('Dec 28 audiences', r), e => console.error('Dec 28 audiences failed', e))
import('./ads/dec28d-lookalike.js').then(m => new Promise(r => setTimeout(r, 60000)).then(() => m.dec28dLookalike())).then(r => r && console.log('Dec 28 lookalike', r), e => console.error('Dec 28 lookalike failed', e))
import('./ads/dec29-pause-form.js').then(m => m.dec29PauseForm()).then(r => r && console.log('Dec 29 pause form', JSON.stringify(r)), e => console.error('Dec 29 pause form failed', e))
import('./ads/dec29b-favour-yellow.js').then(m => m.dec29bFavourYellow()).then(r => r && console.log('Dec 29 favour yellow', JSON.stringify(r)), e => console.error('Dec 29 favour yellow failed', e))
import('./ads/dec30-acts6-draft.js').then(m => m.dec30Acts6Draft()).then(r => r && console.log('Dec 30 Acts 6 draft', r), e => console.error('Dec 30 Acts 6 draft failed', e))
import('./ads/jan1-2027-words.js').then(m => m.jan1Words(), e => console.error('Jan 1 words failed to load', e))
import('./ads/acts6-autolaunch.js').then(m => m.acts6AutoLaunch(), e => console.error('Acts 6 launch failed to load', e))
  .finally(() => { setInterval(go, 60000); go(); });
console.log('Ads agent worker running');
