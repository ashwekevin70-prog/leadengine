// Money in the ads system. Everything is shown and stored in one home currency (naira by default).
// Rates say how many naira make 1 unit of each other currency, e.g. {"USD":1340,"GBP":1700}.
// Ad spend arrives in the ad account currency (dollars) and is changed into naira on every sync;
// budgets are changed back into the account currency only when they are sent to Meta or Google.
// Sales are changed into naira when they are added up, so profit = sales - spend compares like with like.
// A sale in a currency with no rate counts as 0 and the Overview says so, so profit is never inflated.
const CODE = /^[A-Z]{3}$/;
export const SYMBOLS = { NGN: '₦', USD: '$', GBP: '£', EUR: '€', GHS: 'GH₵', KES: 'KSh ', ZAR: 'R ', CAD: 'CA$', AUD: 'A$' };
export const DEFAULT_RATES = '{"USD":1340}';
let STATE = { cur: 'NGN', rates: { NGN: 1, USD: 1340 }, accounts: {} };

export function parseRates(text) {
  let raw = {}; try { raw = JSON.parse(text || DEFAULT_RATES) || {}; } catch { raw = JSON.parse(DEFAULT_RATES); }
  const out = { NGN: 1 };
  for (const [k, v] of Object.entries(raw)) { const c = String(k).toUpperCase(); if (CODE.test(c) && c !== 'NGN' && Number.isFinite(+v) && +v > 0) out[c] = +v; }
  return out;
}
// Called with the raw settings every time they are read, so every part of the app uses the same rates.
export function salesSetup(m = {}) {
  let accounts = {}; try { accounts = JSON.parse(m.account_info || '{}') || {}; } catch {}
  const cur = String(process.env.ADS_REPORT_CURRENCY || 'NGN').toUpperCase();
  STATE = { cur: CODE.test(cur) ? cur : 'NGN', rates: parseRates(m.fx_rates), accounts };
  return { cur: STATE.cur, rates: STATE.rates };
}
export const homeCurrency = () => STATE.cur;
export const symbol = () => SYMBOLS[STATE.cur] ?? STATE.cur + ' ';
// Home-currency value of 1 unit of `code`, or NaN when there is no rate.
export const rateOf = (code, s = STATE) => { const c = String(code || '').toUpperCase(), a = s.rates[c], h = s.rates[s.cur]; return a > 0 && h > 0 ? a / h : NaN; };
export const accountCurrency = platform => String(STATE.accounts?.[platform]?.currency || process.env['ADS_ACCOUNT_CURRENCY_' + String(platform).toUpperCase()] || 'USD').toUpperCase();
// Home currency per 1 unit of the platform's account currency. ADS_FX_META / ADS_FX_GOOGLE still win when set.
export function platformRate(platform) {
  const env = +process.env['ADS_FX_' + String(platform).toUpperCase()]; if (env > 0) return env;
  const r = rateOf(accountCurrency(platform)); return Number.isFinite(r) ? r : 1;
}
// SQL for one purchase's value in the home currency. Codes and numbers are checked above, so nothing from outside reaches the SQL text.
export function saleValueSQL(sales = STATE, a = 'p') {
  const whens = Object.keys(sales.rates).map(c => { const r = rateOf(c, sales); return Number.isFinite(r) ? ` WHEN '${c}' THEN ${a}.amount * ${r}` : ''; }).join('');
  return `(CASE upper(coalesce(${a}.currency, 'NGN'))${whens} ELSE 0 END)`;
}
export const missingRatesSQL = (sales = STATE) => `SELECT DISTINCT upper(currency) c FROM purchases WHERE at >= current_date - 90 AND currency IS NOT NULL AND upper(currency) NOT IN (${Object.keys(sales.rates).map(c => `'${c}'`).join(',')})`;
export const ratesWarning = (codes, sales = STATE) => codes.length ? `Sales in ${codes.join(', ')} are left out of Sales and Profit because there is no exchange rate for ${codes.length > 1 ? 'them' : 'it'}. Add it in Settings under "Exchange rates", for example "${codes[0]}":100 means 100 naira make 1 ${codes[0]}.` : '';

// Daily rate update from open.er-api.com (free, no key). A new rate more than 25% away from the old one is not trusted:
// the old rate stays and the Overview says so.
export const RATE_URL = 'https://open.er-api.com/v6/latest/USD';
export function freshRates(old, data, maxJump = 0.25) {
  const r = data?.rates, ngn = +r?.NGN, out = { ...old }, skipped = [];
  if (data?.result !== 'success' || !(ngn > 0)) return { rates: old, changed: false, skipped: ['all'] };
  for (const c of Object.keys(old)) {
    if (c === 'NGN') continue;
    const per = +r[c]; if (!(per > 0)) { skipped.push(c); continue; }
    const v = Math.round((ngn / per) * 100) / 100; // naira for 1 unit of c
    if (old[c] > 0 && Math.abs(v / old[c] - 1) > maxJump) { skipped.push(c); continue; }
    out[c] = v;
  }
  return { rates: out, changed: Object.keys(old).some(c => out[c] !== old[c]), skipped };
}
