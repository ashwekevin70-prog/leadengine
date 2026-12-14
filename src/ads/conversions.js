// Closes the loop: when someone CONFIRMS their email, tell Meta and Google, so they find more people like that, not just more clicks.
import { q } from '../db.js';
import * as meta from './meta.js';
import * as google from './google.js';
import { trackingBlocked } from './util.js';
import { crmStage, retryStages } from './leadforms.js';
const SITE = () => process.env.SITE_URL;
const META_SRC = ['meta', 'facebook', 'fb', 'instagram', 'ig'];
const SKIP = new Date(0); // 1970 in capi_sent_at / gads_sent_at = skipped on purpose

export async function onConfirmed(id) {
  const { rows: [s] } = await q('SELECT * FROM subscribers WHERE id=$1', [id]);
  if (!s || !s.confirmed_at) return;
  // Only Pastors are reported, so Meta and Google learn to find more Pastors. Workers are marked as skipped on purpose.
  if (s.audience === 'worker') { await q('UPDATE subscribers SET capi_sent_at=COALESCE(capi_sent_at,$2), gads_sent_at=COALESCE(gads_sent_at,$2) WHERE id=$1', [id, SKIP]); return; }
  // A Meta form lead never visited the website, so it is reported by its Meta lead ID (Conversions API for CRM), not as a website event.
  if (s.meta_lead_id) { await crmStage(id, 'confirmed', s.confirmed_at).catch(e => console.error('Meta lead stage failed:', e.message));
    await q('UPDATE subscribers SET capi_sent_at=COALESCE(capi_sent_at,$2) WHERE id=$1', [id, SKIP]); if (!s.gclid) return; }
  const fromMeta = !!(s.fbclid || s.fbc || META_SRC.includes(String(s.utm_source || '').toLowerCase())), fromGoogle = !!s.gclid;
  if ((fromMeta || fromGoogle) && trackingBlocked(s.country)) { // privacy default: no ad conversions for EU/UK residents
    await q('UPDATE subscribers SET capi_sent_at=COALESCE(capi_sent_at,$2), gads_sent_at=COALESCE(gads_sent_at,$2) WHERE id=$1', [id, SKIP]); return;
  }
  if (fromMeta && !s.capi_sent_at && meta.capiConfigured()) {
    try { await meta.sendLead(s, SITE()); await q('UPDATE subscribers SET capi_sent_at=now() WHERE id=$1', [id]); } catch (e) { console.error('Meta conversion failed:', e.message); }
  }
  if (fromGoogle && !s.gads_sent_at && google.conversionsConfigured()) {
    try { await google.uploadConversion(s); await q('UPDATE subscribers SET gads_sent_at=now() WHERE id=$1', [id]); } catch (e) { console.error('Google conversion failed:', e.message); }
  }
}
export async function retryConversions() { // run hourly: picks up anything that failed or was confirmed while the connection was down
  if (!meta.capiConfigured() && !google.conversionsConfigured()) return 0;
  const { rows } = await q(`SELECT id FROM subscribers WHERE confirmed_at > now() - interval '6 days' AND ((capi_sent_at IS NULL AND (fbclid IS NOT NULL OR fbc IS NOT NULL OR lower(coalesce(utm_source,'')) = ANY($1))) OR (gads_sent_at IS NULL AND gclid IS NOT NULL)) ORDER BY confirmed_at DESC LIMIT 100`, [META_SRC]);
  for (const r of rows) await onConfirmed(r.id).catch(console.error);
  return rows.length + await retryStages().catch(() => 0);
}

// A purchase (from the Paystack webhook): tell Meta so it can credit the ad that led to the sale.
export async function onPurchase(id, p) {
  if (!meta.capiConfigured()) return;
  const { rows: [s] } = await q('SELECT * FROM subscribers WHERE id=$1', [id]);
  if (!s || trackingBlocked(s.country)) return;
  if (s.meta_lead_id) await crmStage(id, 'bought').catch(() => {});
  try { await meta.sendPurchase(s, p, SITE()); } catch (e) { console.error('Meta purchase event failed:', e.message); }
}

// The manual was downloaded: for form leads this is the strongest sign of a real, interested pastor.
export async function onDownloaded(id) { const { rows: [s] } = await q('SELECT audience FROM subscribers WHERE id=$1', [id]); if (s?.audience === 'worker') return;
  await crmStage(id, 'read').catch(e => console.error('Meta lead stage failed:', e.message)); }
