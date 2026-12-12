// Word of mouth. Each confirmed reader has a personal link to pass the free book to a fellow pastor.
// Signups through it are tagged utm_source=referral (never counted as ad results); utm_content holds a short
// code for the person who shared, and the new person's referred_by is set to that sharer (Admin > Sharers).
import crypto from 'node:crypto';
const E = process.env;
export const refCode = id => crypto.createHash('sha256').update(String(E.CLICK_SECRET || '') + '|ref|' + id).digest('hex').slice(0, 10);
// No id (a test email): a plain link to the book, so nobody is wrongly credited.
export const shareLink = s => s.id ? `${E.SITE_URL}/?utm_source=referral&utm_medium=share&utm_content=${refCode(s.id)}` : `${E.SITE_URL}/`;
const shareText = s => `I found this free book helpful: "${E.LEAD_MAGNET_NAME || '23 Signs'}". It shows where a Church structure is quietly breaking and how to fix it. Get your free copy here: ${shareLink(s)}`;
export const shareBox = s => `<div style="margin-top:28px;padding:18px;border:1px solid #d9e2ec;border-radius:10px;background:#fff"><p style="font-size:17px;margin:0 0 6px"><b>Know a pastor who needs this?</b></p>
<p style="margin:0 0 14px">Pass it on. It is free for them too.</p><p style="margin:0"><a href="https://wa.me/?text=${encodeURIComponent(shareText(s))}" style="background:#1f8f4e;color:#fff;padding:11px 18px;border-radius:6px;text-decoration:none;display:inline-block;margin:0 8px 8px 0">Share on WhatsApp</a><a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareLink(s))}" style="background:#1a3a5c;color:#fff;padding:11px 18px;border-radius:6px;text-decoration:none;display:inline-block;margin:0 8px 8px 0">Share on Facebook</a></p></div>`;
// The SQL twin of refCode, so a code can be turned back into the person who shared it.
export const REF_SQL = `left(encode(sha256(convert_to($SECRET || '|ref|' || r.id, 'UTF8')), 'hex'), 10)`;
// Who owns this share code? null when the code is unknown.
export async function findSharer(q, code) {
  if (!/^[0-9a-f]{10}$/.test(String(code || ''))) return null;
  const { rows: [r] } = await q(`SELECT r.id FROM subscribers r WHERE ${REF_SQL.replace('$SECRET', '$2')} = $1 LIMIT 1`, [code, String(E.CLICK_SECRET || '')]);
  return r ? r.id : null;
}
