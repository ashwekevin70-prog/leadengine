// Sales come in whatever currency the buyer paid in (usually NGN through Paystack).
// Ad spend is shown in the report currency (the ad account currency unless ADS_FX_ is set).
// Every sum of sales goes through saleValueSQL, so profit = sales - spend compares like with like.
// A sale in a currency with no rate counts as 0 and the Overview shows a warning, so profit is never inflated.
const CODE = /^[A-Z]{3}$/;
export function salesSetup(m = {}) {
  let acct = '';
  try { acct = JSON.parse(m.account_info || '{}')?.meta?.currency || ''; } catch {}
  const cur = String(process.env.ADS_REPORT_CURRENCY || acct || 'USD').toUpperCase().slice(0, 3);
  let raw = {}; try { raw = JSON.parse(m.sales_rates || '{}') || {}; } catch {}
  const rates = {};
  for (const [k, v] of Object.entries(raw)) { const c = String(k).toUpperCase(); if (CODE.test(c) && c !== cur && Number.isFinite(+v) && +v > 0) rates[c] = +v; }
  return { cur: CODE.test(cur) ? cur : 'USD', rates };
}
// SQL for one purchase's value in the report currency. Codes and numbers are checked above, so nothing from outside reaches the SQL text.
export function saleValueSQL(sales = salesSetup(), a = 'p') {
  const { cur, rates } = sales;
  const whens = Object.entries(rates).map(([c, n]) => ` WHEN '${c}' THEN ${a}.amount / ${n}`).join('');
  return `(CASE upper(coalesce(${a}.currency, '${cur}')) WHEN '${cur}' THEN ${a}.amount${whens} ELSE 0 END)`;
}
// Currencies of recent sales that have no rate yet.
export const missingRatesSQL = sales => `SELECT DISTINCT upper(currency) c FROM purchases WHERE at >= current_date - 90 AND currency IS NOT NULL AND upper(currency) NOT IN (${[sales.cur, ...Object.keys(sales.rates)].map(c => `'${c}'`).join(',')})`;
export const ratesWarning = (codes, sales) => codes.length ? `Sales in ${codes.join(', ')} are left out of Sales and Profit because they have no exchange rate. Add it in Settings under "Exchange rates for sales", for example {"${codes[0]}":1550} means 1,550 ${codes[0]} make 1 ${sales.cur}.` : '';
