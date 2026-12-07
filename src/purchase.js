// Reads a purchase webhook (Paystack, or any tool that posts JSON {email, product, amount, currency, reference}).
// Pure function, no database, so it can be tested. Returns { status } to reply with, or { purchase }.
import crypto from 'node:crypto';
import { safeEqual } from './util.js';

const json = raw => { try { return JSON.parse(String(raw)); } catch { return null; } };
export const slugOf = p => String(p || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'purchase';

export function readPurchase(raw, headers, env = process.env) {
  const ps = headers['x-paystack-signature'];
  if (ps && env.PAYSTACK_SECRET) {
    const want = crypto.createHmac('sha512', env.PAYSTACK_SECRET).update(raw).digest('hex');
    if (!safeEqual(want, ps)) return { status: 403 };
    const ev = json(raw); if (!ev) return { status: 400 };
    if (ev.event !== 'charge.success') return { status: 200 }; // other Paystack events are not purchases
    const d = ev.data || {};
    // The reference is unique per payment. Paystack resends webhooks, so it stops the same sale being counted twice.
    return { purchase: { email: d.customer?.email, product: slugOf(d.metadata?.product || d.plan?.name || 'paystack'), amount: (+d.amount || 0) / 100, currency: d.currency || null, ref: d.reference ? 'paystack:' + d.reference : null } };
  }
  if (env.WEBHOOK_SECRET && safeEqual(headers['x-webhook-secret'], env.WEBHOOK_SECRET)) {
    const j = json(raw); if (!j) return { status: 400 };
    const ref = j.reference ?? j.id ?? null;
    return { purchase: { email: j.email, product: slugOf(j.product), amount: +j.amount || null, currency: j.currency || null, ref: ref ? 'hook:' + String(ref).slice(0, 100) : null } };
  }
  return { status: 403 };
}
