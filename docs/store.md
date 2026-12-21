# The store

Your books and training resources at `/store` on the main site: https://kevinashwe.com/store (set by STORE_URL; admin and the webhook stay on join.kevinashwe.com).
Visitors add as many items as they like to a cart, pay on Paystack (card, bank transfer or USSD)
and download at once. The same download link is emailed to them.

## What buyers get
- A catalog with a featured bundle, categories, search and real testimonials.
- A product page for each title.
- Volume savings that grow with the cart (default: 3 items 10% off, 5 items 20%, 10 items 30%).
  The cart shows "Add 2 more and save 20%" to encourage bigger orders.
- Discount codes you create.
- One reminder email for a cart they started paying for but did not finish (1 hour later).
  Buyers in the EU, UK or Switzerland only get it if they ticked the box.
- Their download page, which always works from the receipt email.

Buyers are tagged `customer` and `bought-<product>`, so sales emails stop for what they already own.
Each sale is also sent to Meta as a purchase.

## Set up (once)
1. Open a Paystack account at paystack.com and finish the business checks.
2. In Paystack go to Settings, API Keys and Webhooks.
   - Copy your **Live Secret Key** (starts with `sk_live_`).
   - Leave **Live Webhook URL** as it is: it belongs to Church Workers Academy (one Paystack account, one webhook).
     The store asks Paystack about open orders every 5 minutes instead, so no webhook is needed.
   - Leave **Live Callback URL** empty: the store sends its own return address with each payment.
3. Put the secret key on the server (it is never typed into chat). In the VPS terminal:
   ```
   cd /opt/leadengine && read -rsp "Paste the Paystack secret key, then press Enter: " K && echo && sed -i '/^PAYSTACK_SECRET=/d' .env && echo "PAYSTACK_SECRET=$K" >> .env && unset K && echo Done
   ```
   Then push any commit (an empty one works): the next update picks the key up without downtime.
4. In Admin > Store, open each title, add the price, the cover image and the file buyers download,
   tick "On sale" and save. All 33 titles are already there as drafts.

## Notes
- Paid files are kept in `/var/lib/leadengine/products` and are only given out through a paid order's link.
  Covers are in `/var/lib/leadengine/media/covers`.
- Dollar prices: tick it in Admin > Store > Settings, and add a dollar price to each product. Your Paystack
  account must be allowed to accept dollars.
- Thank-you page: https://kevinashwe.com/thank-you (add `?p=bundle` for the bundle). Put it as the
  "redirect after purchase" link on each Selar product. Change the message in Admin > Store > Settings.
- Paid by bank transfer outside Paystack? Open the order in Admin > Store > Orders and press "Mark as paid".
- An order paid with the wrong amount waits as "review" in Orders instead of giving the files.
- kevinashwe.com shows "Coming soon" except /store and /thank-you, which deploy/caddy/home-placeholder.caddy sends to
  Lead Engine. When the main website goes live there, keep that `@leadengine` block in its Caddy settings.
