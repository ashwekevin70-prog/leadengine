// Checks the Facebook and Instagram (Meta) connection in plain words. Changes nothing, never prints a secret.
// Run on the server: docker compose exec -T web node scripts/meta-check.js
const E = process.env, V = E.META_API_VERSION || 'v23.0';
const NEED = ['ads_management', 'ads_read', 'business_management', 'leads_retrieval', 'pages_show_list', 'pages_read_engagement', 'pages_manage_metadata', 'pages_manage_ads'];
let problems = 0;
const ok = (name, detail) => console.log(`OK       ${name}: ${detail}`);
const bad = (name, detail) => { problems++; console.log(`PROBLEM  ${name}: ${detail}`); };
const note = (name, detail) => console.log(`NOTE     ${name}: ${detail}`);
async function get(path, params = {}, token = E.META_ACCESS_TOKEN) {
  const u = new URL(`https://graph.facebook.com/${V}/${path}`);
  for (const [k, v] of Object.entries({ ...params, access_token: token })) u.searchParams.set(k, v);
  try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); const j = await r.json(); return j.error ? { err: j.error.message } : j; }
  catch (e) { return { err: 'Could not reach Meta (' + e.message + ')' }; }
}
const digits = v => String(v || '').replace(/^act_/, '');
if (process.argv.includes('--currency')) { // prints only the ad account's currency, for scripts/meta-setup.sh
  const a = E.META_AD_ACCOUNT_ID ? await get('act_' + digits(E.META_AD_ACCOUNT_ID), { fields: 'currency' }) : {};
  console.log(a.currency || ''); process.exit(0);
}
if (!E.META_ACCESS_TOKEN) { bad('Token', 'META_ACCESS_TOKEN is empty.'); process.exit(1); }
const me = await get('me', { fields: 'id,name' });
if (me.err) { bad('Token', `Meta refused it: ${me.err}`); process.exit(1); }
ok('Token', `works, it belongs to "${me.name}"`);
if (E.META_APP_ID && E.META_APP_SECRET) {
  const d = await get('debug_token', { input_token: E.META_ACCESS_TOKEN }, `${E.META_APP_ID}|${E.META_APP_SECRET}`);
  if (d.err || !d.data) bad('App', `The app ID or app secret is wrong: ${d.err || 'no answer'}`);
  else {
    const s = d.data.scopes || [], miss = NEED.filter(p => !s.includes(p));
    if (String(d.data.app_id) !== digits(E.META_APP_ID)) bad('App', 'The token was made with a different app than META_APP_ID. Generate the token with this app.');
    else ok('App', 'the app ID and secret match the token');
    miss.length ? bad('Permissions', `missing ${miss.join(', ')}. Generate a new token and tick these.`) : ok('Permissions', 'all needed permissions are there');
    d.data.expires_at && d.data.expires_at > 0 ? note('Expiry', `this token stops working on ${new Date(d.data.expires_at * 1000).toDateString()}. A system user token set to "Never" is better.`) : ok('Expiry', 'the token does not expire');
  }
} else note('App', 'META_APP_ID or META_APP_SECRET is empty, so permissions were not checked and lead forms cannot work yet.');
if (E.META_AD_ACCOUNT_ID) {
  const a = await get('act_' + digits(E.META_AD_ACCOUNT_ID), { fields: 'name,currency,timezone_name,account_status,disable_reason' });
  const st = { 1: 'active', 2: 'disabled', 3: 'unsettled (unpaid balance)', 7: 'pending review', 9: 'in grace period', 101: 'closed' };
  a.err ? bad('Ad account', `cannot open it: ${a.err}. Check the number and that the system user is assigned to it.`)
    : a.account_status === 1 ? ok('Ad account', `"${a.name}", currency ${a.currency}, time zone ${a.timezone_name}`) : bad('Ad account', `"${a.name}" is ${st[a.account_status] || 'not active'}. Fix it in Meta Billing or Account Quality.`);
  if (!a.err && a.timezone_name && E.TIMEZONE && a.timezone_name !== E.TIMEZONE) note('Time zone', `the ad account uses ${a.timezone_name} and this server uses ${E.TIMEZONE}. Reports still work; days are counted in the ad account's time zone.`);
} else bad('Ad account', 'META_AD_ACCOUNT_ID is empty.');
if (E.META_PAGE_ID) {
  const p = await get(E.META_PAGE_ID, { fields: 'name,access_token' });
  p.err ? bad('Facebook Page', `cannot open it: ${p.err}. Assign the Page to the system user with full control.`)
    : p.access_token ? ok('Facebook Page', `"${p.name}", lead forms can be read`) : bad('Facebook Page', `"${p.name}" opens, but Meta gave no Page token. Give the system user full control of the Page.`);
} else bad('Facebook Page', 'META_PAGE_ID is empty.');
if (E.META_PIXEL_ID) {
  const x = await get(E.META_PIXEL_ID, { fields: 'name,last_fired_time' });
  x.err ? bad('Pixel (dataset)', `cannot open it: ${x.err}. Assign the dataset to the system user.`) : ok('Pixel (dataset)', `"${x.name}"${x.last_fired_time ? ', last seen ' + new Date(x.last_fired_time).toDateString() : ', not seen on the site yet (normal at first)'}`);
} else bad('Pixel (dataset)', 'META_PIXEL_ID is empty.');
if (E.META_IG_USER_ID) {
  const i = await get(E.META_IG_USER_ID, { fields: 'username' });
  i.err ? bad('Instagram', `cannot open it: ${i.err}`) : ok('Instagram', `@${i.username}`);
} else note('Instagram', 'not set. Ads still run on Instagram using the Facebook Page.');
console.log(problems ? `\n${problems} problem(s) to fix. Send Claude a screenshot.` : '\nEverything is connected.');
process.exit(problems ? 1 : 0);
