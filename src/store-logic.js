// Pure helpers for the store (no database), so they are easy to test: prices, discounts, coupons, currency, emails.

// "3:10,5:20" means: 3 or more items, 10% off; 5 or more, 20% off.
export const DEFAULT_TIERS = '3:10,5:20,10:30';
export function parseTiers(s = DEFAULT_TIERS) {
  return String(s || '').split(',').map(x => x.trim().split(':').map(Number))
    .filter(([m, p]) => Number.isInteger(m) && m >= 2 && m <= 100 && p > 0 && p <= 90)
    .map(([min, pct]) => ({ min, pct })).sort((a, b) => a.min - b.min);
}
export const tierLine = tiers => tiers.map(t => `Buy ${t.min} or more, save ${t.pct}%`).join('. ');

// Which currency a visitor pays in: naira in Nigeria; dollars elsewhere when dollar prices are switched on.
export const currencyFor = (countryCode, usdOn) => usdOn && countryCode && countryCode !== 'NG' ? 'USD' : 'NGN';
export const priceIn = (p, cur) => { const v = cur === 'USD' ? p.price_usd : p.price_ngn; return v === null || v === undefined || v === '' ? null : +v; };
export const compareIn = (p, cur) => { const v = cur === 'USD' ? p.compare_usd : p.compare_ngn, now = priceIn(p, cur); return v && +v > (now || 0) ? +v : null; };
const round = (n, cur) => cur === 'USD' ? Math.round(n * 100) / 100 : Math.round(n);
export const money = (n, cur) => n === null || n === undefined ? '' : cur === 'USD'
  ? '$' + (+n).toFixed(2).replace(/\.00$/, '')
  : '₦' + Math.round(+n).toLocaleString('en-US');
export const subunits = n => Math.round(+n * 100); // Paystack counts kobo and cents

// The whole order, worked out on the server from the database prices (never from what the browser sends).
// coupon: { code, percent, min_items } or null. The bigger of the volume discount and the coupon applies (they do not add up).
export function priceCart(products, { currency = 'NGN', tiers = parseTiers(), coupon = null } = {}) {
  const seen = new Set(), list = products.filter(p => p && !seen.has(p.id) && seen.add(p.id));
  if (currency === 'USD' && list.some(p => priceIn(p, 'USD') === null)) currency = 'NGN'; // a dollar order only when every item has a dollar price
  const lines = list.map(p => ({ id: p.id, title: p.title, slug: p.slug, tag: p.tag || p.slug, price: priceIn(p, currency) })).filter(l => l.price !== null);
  const n = lines.length, subtotal = round(lines.reduce((a, l) => a + l.price, 0), currency);
  const tier = [...tiers].reverse().find(t => n >= t.min), next = tiers.find(t => n < t.min);
  const cpct = coupon && n >= (coupon.min_items || 1) ? coupon.percent : 0, tpct = tier ? tier.pct : 0;
  const pct = Math.max(tpct, cpct), source = !pct ? null : cpct > tpct ? 'coupon' : 'tier';
  const discount = round(subtotal * pct / 100, currency), total = round(subtotal - discount, currency);
  return { currency, lines, count: n, subtotal, pct, source, coupon: source === 'coupon' ? coupon.code : null, discount, total,
    next: next ? { need: next.min - n, pct: next.pct } : null };
}

export const normCode = c => String(c || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30);
export const couponProblem = (c, now = Date.now()) => !c ? 'That code was not found.' : !c.active ? 'That code is no longer active.'
  : c.expires_at && new Date(c.expires_at).getTime() < now ? 'That code has expired.' : '';

// Did Paystack take the right amount in the right currency? (Small tolerance for rounding.)
export const paidEnough = (order, paid) => !!paid && String(paid.currency || '').toUpperCase() === order.currency && +paid.amount + 0.01 >= +order.total;

// Emails (plain text in Kevin's voice; {{FirstName}} is filled in when sent)
const SIG = 'Blessings,\nKevin Ashwe\nThe School of the Local Church';
const BUNDLE_START = 'Start with "The Efficient Church Structure and System Implementation Guide" (the PDF at the bottom of the main bundle folder). It shows you how to find your way around the bundle and put the materials to use.';
export function receiptEmail(order, link, { bundleTag = 'church-structure-bundle' } = {}) {
  const items = order.items.map(i => `- ${i.title}`).join('\n'), hasBundle = order.items.some(i => i.tag === bundleTag);
  return {
    subject: `Your download is ready (order ${order.ref.replace(/^ord_/, '').slice(0, 8).toUpperCase()})`,
    body: `Beloved {{FirstName}},\n\nThank you for your order. Your payment was received.\n\nWhat you bought:\n${items}\n\nTotal paid: ${money(order.total, order.currency)}\n\nDownload your ${order.items.length > 1 ? 'resources' : 'resource'} here. The link is yours, so please keep this email:\n${link}\n\n${hasBundle ? BUNDLE_START + '\n\n' : ''}Take one resource at a time, and put one thing into practice in your Church this week.\n\nIf you have any trouble downloading, simply reply to this email.\n\n${SIG}`,
  };
}
export function cartReminderEmail(order, link) {
  const one = order.items.length === 1;
  return {
    subject: one ? `You left "${order.items[0].title}" in your cart` : `You left ${order.items.length} resources in your cart`,
    body: `Beloved {{FirstName}},\n\nI noticed you started an order but did not finish paying. It happens, especially when the network is slow.\n\nIn your cart:\n${order.items.map(i => `- ${i.title}`).join('\n')}\n\nYour cart is saved. You can finish here in one minute:\n${link}\n\nYou can pay by card, bank transfer or USSD. If something went wrong with the payment, reply to this email and I will help you.\n\n${SIG}`,
  };
}

// The titles Kevin sells (docs/bundle-contents.md). Added to the store as drafts: he adds the price, cover and file, then switches each on.
export const BUNDLE_TAG_SLUG = 'church-structure-bundle';
export const CATALOG = [
  ['The Efficient Church Structure and System Bundle', 'Done-for-you systems', { tag: BUNDLE_TAG_SLUG, featured: true, bestseller: true, sort: 1,
    subtitle: 'Everything you need to set up structure and systems in your Church, done for you',
    includes: 'Done-for-you Church structure and system, from the organogram to department functions\nStandard Operating Procedures (SOPs) for every department\nCode of Conduct for Departmental Heads and Church Leaders\nFollow-up and discipleship system for new converts\nChecklists for every department\nOver 30 templates and forms\nThe Local Church Finance Manual\nChurch Worker Job Description Manual\nHow to prepare a yearly calendar for your Church\nThe Marriage and Family System Manual\nThe Church Board: Governance, Accountability and Pastoral Freedom\nHow structure and system protects your Church during crisis\nHandling Church conflicts with clarity and courage\nThe Implementation Guide that shows you where to start' }],
  ['The Faithful Church Worker', 'Church workers'], ['Basic Church Workers Bible Course', 'Church workers'], ['How to Serve in the Local Church', 'Church workers'],
  ['The Ministry of Helps', 'Church workers'], ['The Kind of Workforce that Guarantees Church Growth', 'Church workers'], ['Commitment and Dedication to God\'s Work', 'Church workers'],
  ['Managing Problematic Church Workers and Leaders', 'Church workers'],
  ['Music Team Training Manual', 'Department manuals'], ['Greeters Team Training Manual', 'Department manuals'], ['Soul Winning Training Manual', 'Department manuals'],
  ['Pastor and Leaders Training Manual', 'Leadership'], ['Leadership Training Course Curriculum', 'Leadership'], ['How to Select Leaders in the Local Church', 'Leadership'],
  ['Delegation in the Local Church', 'Leadership'], ['How to Detect and Deal with Disloyalty', 'Leadership'],
  ['Orderliness in the Local Church', 'Church order and health'], ['Attitudes that Destroy a Local Church', 'Church order and health'], ['People Who Trouble the Church', 'Church order and health'],
  ['You and Your Pastor', 'Members and giving'], ['You and Your Local Church', 'Members and giving'], ['Is Church Attendance Compulsory?', 'Members and giving'],
  ['55 Shocking Reasons Every Christian Should be Consistent and Punctual with Church Attendance', 'Members and giving'], ['Church Membership Training Manual', 'Members and giving'],
  ['New Testament Tithing', 'Members and giving'], ['Church Treasurer\'s Handbook', 'Members and giving'],
  ['Targeted Church Invitation', 'Evangelism and growth'], ['Welcoming and Retaining New Timers in the Local Church', 'Evangelism and growth'], ['Soul Winning Curriculum', 'Evangelism and growth'],
  ['How to Raise a Soul Winning Church', 'Evangelism and growth'],
  ['New Believers/Foundation Class Training Manuals', 'Discipleship and teaching'], ['Adult Sunday School: Building Stronger Lives and Churches', 'Discipleship and teaching'],
  ['Marriage Counseling Bundle', 'Marriage and family'],
];
