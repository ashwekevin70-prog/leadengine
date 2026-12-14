import test from 'node:test';
import assert from 'node:assert/strict';
import { reportText } from '../src/whatsapp-report.js';

test('the nightly WhatsApp report reads plainly', () => {
  const t = reportText({ day: '2026-12-14', leads: 47, pastors: 39, workers: 8, confirmed: 31, fromAds: 44, spend: 38.2, currency: 'USD', google: 0 });
  assert.match(t, /Mon, 14 Dec|Mon 14 Dec/);
  assert.match(t, /New leads: \*47\*/);
  assert.match(t, /Pastors 39, Church Workers 8/);
  assert.match(t, /Ad spend: \*\$38\.20\*/);
  assert.match(t, /Cost per lead from ads: \$0\.87 \(44 from ads\)/);
  const n = reportText({ day: '2026-12-14', leads: 3, pastors: 3, workers: 0, confirmed: 1, fromAds: 0, spend: 52000, currency: 'NGN', google: 0 });
  assert.match(n, /NGN\s?52,000\.00|₦52,000\.00/);
  assert.match(n, /no leads from ads yet/);
  assert.match(reportText({ day: '2026-12-14', leads: 0, pastors: 0, workers: 0, confirmed: 0, fromAds: 0, spendError: 'token expired' }), /could not be read from Meta \(token expired\)/);
  assert.doesNotMatch(t, /—/);
});
