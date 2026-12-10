# Lead Engine (join.kevinashwe.com)
Landing page, double opt-in, lead magnet, drip sequence, broadcasts, Amazon SES, bounce/complaint handling.

## 1. AWS SES (do this first, approval takes about 1 day)
1. SES > Verified identities > Create identity > Domain: kevinashwe.com, enable Easy DKIM. Add the 3 CNAME records it shows to your DNS.
2. In the same identity set a custom MAIL FROM domain: bounce.kevinashwe.com (add the MX and TXT records it shows).
3. Add DNS TXT: name _dmarc, value: v=DMARC1; p=none; rua=mailto:localchurchschool@gmail.com
4. SES > Configuration sets > create "leads-events". Add event destination: Bounce, Complaint, to a new SNS topic.
5. SNS > topic > Create subscription: protocol HTTPS, endpoint https://join.kevinashwe.com/sns (start the app first; it auto-confirms).
6. SES > Account dashboard > Request production access. Describe: opt-in with double confirmation, one-click unsubscribe, automatic bounce and complaint suppression.
7. SES > Suppression list: enable account-level suppression for bounces and complaints.
8. IAM: create user with the ses:SendEmail permission only, put its keys in .env.
9. Put the ARN of the SNS topic from step 4 in SNS_TOPIC_ARN. Bounce messages from any other Amazon topic are refused (otherwise anyone with an AWS account could suppress your list).

## 2. Server (Ubuntu VPS)
Install Node 22 or newer (Node 20 is no longer supported), PostgreSQL, Caddy. Point DNS A record for join.kevinashwe.com to the server. Caddy config:
Easier: use Docker instead, see section 13.
join.kevinashwe.com { reverse_proxy localhost:3000 }
Then: cp .env.example .env (fill in), npm install, npm run migrate, then run `npm run web` and `npm run worker` under pm2.

## 3. Before sending to your list
Warm up: 200 a day, then double every 2 to 3 days. Edit the follow-up emails in the sequence_steps table. Replace the privacy text. Create a Cloudflare Turnstile key and fill the two TURNSTILE values.

## 4. Presigned downloads (new)
Upload your file to a private S3 bucket (or Cloudflare R2). Fill the S3_* values in .env. Emails contain a permanent link
(/download/TOKEN). Each click checks the person is a real subscriber, then redirects to a file link that expires in 10 minutes.
S3: give the IAM user s3:GetObject on that bucket. R2: set S3_REGION=auto, S3_ENDPOINT and R2 keys.
Existing databases: run `npm run migrate` again to add the step_id column.

## 5. Drip editor (new)
Open /admin/sequence. Edit, add, delete or test any follow-up email. Changes also update emails already waiting in the queue.

## 6. Country auto-detect (new)
The country box is pre-filled from the visitor's location and stays editable (VPNs and mobile networks can be wrong).
Easiest: put the site behind Cloudflare (free, orange cloud on) and make sure Network > IP Geolocation is on. The app reads the CF-IPCountry header.
Without Cloudflare it falls back to the offline geoip-lite package (installed by npm install, no account needed). Run `npm run migrate` again after updating.

## 7. Your existing 10,000+ leads (new)
Admin > Import leads. Upload an Excel (.xlsx) or CSV file, straight from Meta Leads Center is fine. Columns are found by name (full_name or first and last name, email, phone_number, country, tags). Only email is required. With no country column, the country comes from international phone numbers (+234 is Nigeria), then from the optional box on the page, then "Unknown". Tag the file (for example facebook-leads) so you can segment later. Uploaded the wrong file? Admin > Import leads > Delete imported leads removes imported leads by day (people who unsubscribed, bounced or bought are kept). GMass reports (EmailAddress column) work as they are. Tick "list of people to BLOCK" to upload unsubscribes or bounces so they are never emailed.
Broadcasts default to everyone. Filters (country, tag, source) are optional. A review screen shows exactly how many will be sent.
Staged sending: send to the first 500, check bounces on the dashboard, then send again with the same subject and a bigger number. Nobody gets it twice.
IAM: add the ses:GetAccount permission so the app reads your real SES limits and never exceeds them.

## 8. Hardening pass (new)
Run `npm run migrate` again. Then `psql $DATABASE_URL -f sequence-starter.sql` to load five drafted follow-up emails (review them first).
- Crash safety: errors in any page are caught and logged. CSRF: admin posts from other sites are blocked. Put /admin behind Cloudflare Access (free, two-factor) for stronger protection.
- Emails now include a plain-text version. Links are click-tracked (clicks count as engagement and reactivate inactive people). Note: some security scanners click links, which can inflate clicks.
- Alerts: you get an email if the circuit breaker pauses sending or many sends fail. Point an uptime monitor (UptimeRobot, free) at https://join.kevinashwe.com/health.
- Test before launch: `npm test` (unit tests), then `npm run simulate` with the worker running. It uses Amazon's simulator addresses to prove bounces and complaints are suppressed.
- Backups: add the cron line from scripts/backup.sh and copy backups offsite.
- Newsletters (Admin > Newsletters): write tips and articles, or let the writing helper draft one in your voice from a topic (needs ANTHROPIC_API_KEY, otherwise it gives an outline). Send a test to yourself, then send to everyone or a group (country, tag, source), now, later or in stages. Nobody gets the same newsletter twice. Each newsletter shows how many got it, who clicked which link, and who unsubscribed within 7 days. Sent newsletters are locked; copy one into a new draft to reuse it.
- Writing style (Admin > Newsletters > Writing style): the helper already knows Kevin's voice, niche and resources from the 23 Signs manual. Paste more of his own writing there to make it even closer. "Rewrite my text in my style" polishes a draft you wrote yourself. Every email greets people with "Beloved {{FirstName}}," using the first word of their name, titles kept ("Beloved Pst,"). People with no name get "Dearly Beloved,".
- The manual is kept on this server (files/23-signs.pdf) and given only through each subscriber's own download link. No Amazon S3 needed. To replace it, swap that file and redeploy.
- Buyers keep getting newsletters (there are always more books and trainings). Only a follow-up that sells a product skips people who already bought THAT product: in Admin > Drip sequence, put the product's tag in "skip people who already bought it". The two bundle emails use bought-church-structure-bundle.
- Selar sales: Selar has no direct webhook, so use Zapier. Trigger: Selar "New Sale". Action: Webhooks by Zapier, POST to https://join.kevinashwe.com/webhook/purchase, JSON with email, product, amount, currency and reference (use Selar's order or sale id), and a header x-webhook-secret with WEBHOOK_SECRET from .env. Send product as church-structure-bundle for the bundle, so buyers get the tag bought-church-structure-bundle.
- Purchases: Paystack dashboard > Settings > API > Webhook URL = https://join.kevinashwe.com/webhook/purchase and set PAYSTACK_SECRET. Put product=<name> in the payment metadata. Buyers get tags customer and bought-<name>. Other tools: POST JSON {email, product} with header x-webhook-secret.
- Broadcasts: exclude tags (for example customer), schedule a send time, tags page for bulk tagging. Sunset page retires people who stopped clicking.
- Data rights: /data lets people download or delete their data. Deleted people are blocked from re-import.
- Not code, still on you: Google Postmaster Tools for your domain, move DMARC from p=none to p=quarantine after a few clean weeks, and run the imported list through an email verification service before the first big send.

## 9. The ads agent (new): Facebook, Instagram, Google, YouTube
Admin > Ads agent. It is the "brain" on top of the platforms: Facebook and Google still do the delivery and bidding, the agent decides what to run, what to stop and where the money goes, using what really happened in your funnel (people who CONFIRMED their email, clicked, bought), not just clicks.

**What it does**
- Plans campaigns (countries, budgets, audiences) and writes ad copy and picture briefs with Claude. Every ad is checked against Meta's personal-attribute and claims rules ("Are you a pastor?", "guaranteed", "overnight" are blocked).
- Launches on Facebook and Instagram. Google and YouTube get a ready-to-paste launch pack (the agent then watches and manages them).
- Syncs results every hour, makes decisions once a day, emails you a plain-English report (Admin > Ads agent > Reports keeps copies).
- Tells Meta and Google about each confirmed subscriber (Conversions API and offline conversions), so their own systems optimise for real subscribers.
- Builds hashed customer audiences and lookalikes from your best people.
- Keeps ad sets few and well fed. Meta needs about 50 results a week per ad set to learn, so a small budget gets one ad set covering all your countries. More ad sets are added only when the budget can feed them (about 7 results a day each, at your target cost).
- Uses Meta's Advantage+ audience by default (Settings > advantage_audience). Countries stay fixed. Ages (28 to 65) and interests become hints, and Meta finds the people most likely to sign up.
- Knowledge page (Admin > Ads agent > Knowledge): write your audience, tone, doctrine, words to avoid and what has worked. The agent reads it before every plan, ad and Google pack.

**Safety (you are in control)**
- Starts in DRY RUN: it proposes and simulates, changes nothing. Switch to Live in Settings.
- Daily cap across all platforms, maximum increase per change, cooldown between changes, emergency stop if spend runs away, and a KILL SWITCH button.
- It pauses and cuts budgets by itself (that only saves money). Raising budgets, starting new campaigns and adding ads wait for your approval, unless you turn on auto-scale (still capped).
- Decisions ignore today (confirmations arrive late) and never judge an ad before it has spent about 2x your target cost.
- It pauses an ad only when it is very sure (98% by default) that the real cost is above 1.2x your target. It looks at the last 30 days, not one bad week, so good ads are rarely cut by bad luck.
- The same ad running in several ad sets is judged once, on all its numbers together. If it is bad, it is paused everywhere.
- It raises a budget only when it is fairly sure (80% by default) the cost is below target.
- It tells you if fewer than 30% of confirmed people download the manual (the email or the download link may have a problem).
- If ads get clicks but no signups match, it assumes the UTM tags are broken, pauses nothing, and tells you.

**Setup**
1. `npm install` then `npm run migrate` (adds the new tables). Fill the ads section of `.env` (see `.env.example`). Everything is optional; the agent uses what you provide.
2. Run the worker beside the others: `npm run ads` (add it to pm2 or systemd like the email worker).
3. Meta: Business Manager > a System User with ads_management and ads_read, generate a token. Fill META_ACCESS_TOKEN, META_AD_ACCOUNT_ID, META_PAGE_ID, META_PIXEL_ID. Create the pixel in Events Manager. Use META_TEST_EVENT_CODE once to see confirmed-subscriber events arrive, then remove it.
4. Google: a Google Ads developer token (apply in a manager account), OAuth client and refresh token, customer ID. Create a conversion action "Import: Website", put its resource name in GOOGLE_ADS_CONVERSION_ACTION, turn on auto-tagging. Set GOOGLE_TAG_ID if you want the Google tag on the landing page.
5. ANTHROPIC_API_KEY gives tailored plans, copy and report summaries. Without it the agent uses safe built-in copy.
6. Admin > Ads agent > Settings: set your daily cap and target cost per confirmed subscriber first.

**How signups are matched to ads.** Ads carry UTM tags (Meta adds them automatically for agent-made ads). For Google, set the campaign Final URL suffix shown on the launch pack. Existing campaigns you made by hand need the same tags or the agent cannot judge them.

**Goals.** Each campaign has a goal. *Leads* (the free kit) is judged on confirmed subscribers. *Sales* (the paid bundle) is judged on sales Meta reports, uses `SALES_URL`, needs the pixel on the sales page, and every Paystack purchase is sent to Meta so it can credit the right ad. *Awareness* has no result rules, only the safety limits.

**Google Search campaigns.** After you make a launch pack, the agent can create the Search campaign for you in Google Ads (paused; countries, English, keywords, negatives, one responsive ad, a low click-price cap). Starting it needs a second approval. YouTube video ads still need the video uploaded in Google Ads; the pack gives the script and a shot list. Campaigns with no ads of their own (for example Performance Max) are now tracked and paused or started as a whole.

**Landing page tests.** Admin > Ads agent > Landing page. Each new visitor gets one version. At first the split is even. As results come in, versions that bring more confirmed subscribers get more visitors, and every version keeps at least a fair share. The agent proposes a winner when it is 99% sure that version is the best, and every version has 300+ visitors. (Tested by simulation: two equal pages are wrongly called a winner about 8% of the time, against 25% with the old method.) Start with "Ask the agent for 3 new ideas".

**Pictures.** Five text-card looks, a square and a tall Story size (download PNG). Real photos: paste an image link on the ad.

**Safety nets added.** A watchdog emails you if the ads worker stops for 3 hours. The report warns if an ad account's time zone differs from `TIMEZONE`, and if your accounts use different currencies (set `ADS_FX_META` and `ADS_FX_GOOGLE`). Meta budgets respect the account's currency decimals (for example none for JPY).

**Things to know**
- Not tested against live accounts. The code follows the Meta Marketing API and Google Ads API documentation and is covered by unit tests with simulated responses (`npm test`), but the first connection will need a careful dry run. API versions retire: Google Ads versions last about one year (v22 was switched off in October 2026; v23 is due to go in February 2027). Check META_API_VERSION and GOOGLE_ADS_API_VERSION against the current release notes. Amounts are assumed to be in a 2-decimal currency, and all platforms in one currency.
- Google: the agent reads results, pauses, starts and changes budgets for Search, YouTube, Demand Gen and Performance Max, and creates Search campaigns. It cannot create video or Performance Max campaigns.
- Not built: email open tracking (unreliable since Apple Mail Privacy Protection), comment or message replies (they bypass your confirmation step), real photo or video generation. Meta lead forms are built (see "Meta lead forms" below) and still use your confirmation step.
- Meta may still reject ads under its religion and personal-attribute policies. Rejected ads show up under "Needs attention" in the report.
- Privacy: ad pixels and conversions are off for visitors from the EU, EEA, UK and Switzerland by default (ADS_TRACKING_BLOCK_COUNTRIES). Update your privacy page to say emails and click IDs are shared with Meta and Google to measure ads, and only upload audiences if it also says emails may be used to show ads.
- Text-card pictures need the optional `@resvg/resvg-js` package. For real photos paste an image link on the ad.

## 10. Hardening pass 2 (new)
Run `npm run migrate` again (adds indexes and a few columns; safe to run on a live database). Then check `.env`:
- **Required now.** `CLICK_SECRET` (at least 16 random characters: `openssl rand -hex 24`) and `ADMIN_PASS` (at least 12 characters). The app and worker refuse to start with missing or example values.
- **SNS_TOPIC_ARN.** See SES step 9. The dashboard warns until it is set.
- **Google Ads.** `GOOGLE_ADS_API_VERSION=v23` (v22 no longer works). Press Sync once and check the Overview for errors.
- **Behind Cloudflare** the real visitor IP is read from the CF-Connecting-IP header (signup limits, consent records and Meta matching all use it). If you are NOT behind Cloudflare, set `TRUST_CF_HEADER=0`. Best: let Caddy accept connections only from Cloudflare's IP ranges.

What changed:
- **Circuit breaker.** Restarting the worker does not resume sending. When the cause is fixed, press "Resume sending" on the dashboard. It counts again from that moment.
- **Purchases.** Each payment is recorded once, even when Paystack resends the webhook (the payment reference is kept). Buyers who are not subscribers are still recorded. Other tools can send a `reference` field for the same protection.
- **Ads reaching people already on your list.** When someone already on the list signs up again from an ad, that ad is recorded (if they had none). They count as a signup for the ad but not as a new confirmed subscriber, so you can see spend going to people you already have. Their name is only changed while they are still pending.
- **Emergency stop.** Default is now 1.8x the cap and the lowest allowed is 1.75x, because Meta may spend up to 75% over a daily budget on a normal day.
- **Set a spending limit on the platforms too.** The agent checks spend hourly. As a backstop the platforms enforce themselves, set an account spending limit in Meta (Billing > Payment settings > Account spending limit) and keep Google daily budgets within your cap.
- **The agent** runs one job at a time (the Run button says so if the worker is already running). If a platform cannot be read, no decisions are made about it that day and the report says why. If Claude is unreachable, the built-in plan and ads are used instead of an error page.
- **Faster** lookups for confirm, download, click and unsubscribe links, broadcasts and the circuit breaker. The database uses your TIMEZONE so "today" matches your reports.

## 11. Confirmation reminder (new)
Run `npm run migrate` again (adds one column). Then restart the worker.
Many people never click the confirmation link: the email lands in spam or promotions, or they get busy. Each of them now gets ONE reminder with the confirm button, about 20 hours after signing up.
- Nobody gets it twice. Anyone who confirms in the meantime is skipped, and so is anyone who unsubscribed.
- Only people who signed up in the last few days are reminded, so switching it on does not email old signups.
- It goes through the normal email queue, so it respects your SES limits and the circuit breaker.
- Edit it at Admin > Drip sequence (top box): on or off, how many hours to wait (6 to 72), subject and text, and send yourself a test. The confirm button is always added, so it cannot be removed by mistake.
- The dashboard and the Drip sequence page show how many reminders were sent and how many people confirmed after receiving one.

## 12. New landing page (new)
Run `npm run migrate` again (adds two columns). Set `LEAD_MAGNET_NAME=23 Signs Your Church Structure or System Is Broken` in `.env`. Then restart.
- **What it shows:** the manual cover, three points about what is inside, the form, the "Downloaded by over 10,000" line, four quotes from pastors, a short section about Kevin with his photo, and a second button at the bottom.
- **Change the words** in `src/landing-content.js`. The images are in `public/`.
- **Short form:** first name and email. The country is filled in from the visitor's location, with a "change" link. If the location is unknown, a country box is shown.
- **Tick box only where the law needs it.** Visitors in the EU, EEA, UK and Switzerland (or anyone who types one of those countries) must tick the box. Everyone else sees a short note under the button instead. The wording each person saw is saved with their signup.
- **Mistakes are fixed on the same page.** The name and email stay filled in. Common typos like gmial.com are corrected, and the visitor is asked to press the button again.
- **The proof number** is 10,000 plus everyone who confirmed through this page, rounded down to the hundred. It updates every 10 minutes.
- **Check your email page:** a button that opens Gmail, Yahoo, Outlook or iCloud, tips for finding the email, a "send it again" button (up to 4 sends, 2 minutes apart) and a link to fix a wrong address.
- **Match a page to an ad.** Each landing page version has its own link (Admin > Ads agent > Landing page), for example `/?v=3`. Use it as the ad's website link so the page repeats the ad's promise. Visits from these links are not counted in the A/B test, so the test stays fair.

## 13. Running on a VPS with Docker (new)
The files `Dockerfile` and `docker-compose.yml` run everything: the database, the web page, the email worker and the ads worker. They restart by themselves after a crash or a reboot.
1. On the VPS: `git clone` this repository, then `cd leadengine`.
2. `cp .env.example .env` and fill it in. Set `DB_PASSWORD` to a long random password (`openssl rand -hex 24`). Leave `DATABASE_URL` as it is; Docker sets it.
3. `docker compose up -d --build`. The database tables are created automatically. Or do steps 2 to 4 in one go: `bash scripts/vps-setup.sh`
4. Load the follow-up emails once: `docker compose exec -T db psql -U leads -d leads < sequence-starter.sql`
5. Web address: on the VPS the Church Workers Academy's Caddy is the front door (it owns ports 80 and 443). `scripts/vps-setup.sh` joins its network and copies `deploy/caddy/leadengine.caddy` into `/opt/caddy-sites`, which that Caddy reads. Without the Academy, run your own Caddy with `join.kevinashwe.com { reverse_proxy localhost:3100 }`.
6. Check: `docker compose ps` shows everything Up, and https://join.kevinashwe.com/health says ok.

Updating later: `git pull && docker compose up -d --build`. Logs: `docker compose logs -f web worker ads`.
**Backups (automatic).** The "backup" part saves the whole database every day to `/var/backups/leadengine` on the VPS and keeps 14 days. It starts with everything else. Download a copy about once a week from Admin > Backups and keep it in Google Drive or on a laptop (it holds personal data, keep it private). The dashboard and the self test warn you if backups stop.
To restore a backup (only if the database is lost): `gunzip -c leads-YYYY-MM-DD.sql.gz | docker compose exec -T db psql -U leads -d leads` into an empty database.

**Automatic updates.** Run once on the VPS: `bash /opt/leadengine/scripts/install-auto-update.sh`. After that the server checks GitHub every 5 minutes and installs any new version by itself (your .env and data are kept; if a new version fails to build, the old one keeps running). The dashboard shows the running version. What it did: `tail -n 20 /var/log/leadengine-update.log`.

## Blog
Admin > Blog. Write articles (or let the helper draft one in your voice), add a cover and pictures, then publish or schedule. Articles live at /blog, each with a box to get the free manual. Sign-ups from an article are counted against it in Admin > Blog. The site also serves /sitemap.xml, /robots.txt, /blog/rss.xml and /llms.txt (a summary for AI assistants), and tells Bing and others about new articles straight away (IndexNow). Three starter articles are added as drafts the first time: read them, change anything, then publish. "Make a newsletter from it" turns an article into a newsletter draft.

## The ads brain
- **Long-term memory** (Ads agent > Intelligence). Your rules ("never mention tithes") are always followed. Lessons come from reviewing every change 7 days later, and from what the numbers prove (best message, best and worst countries). Everything is kept in the database for good; you can forget any lesson.
- **Knows the brand.** Every ad, plan and answer is written with Kevin's niche notes, your Knowledge notes, the memory and the latest numbers.
- **Safety and compliance.** Ad copy is checked before launch: no naming the viewer's religion ("Dear Pastor", "pastors like you"), no money or growth claims, no engagement bait, no em dashes. Hard problems block a launch. All money limits in Settings still apply to everything.
- **Watchman** every 30 minutes (Settings: quick checks): site down (ads paused, and offered back when the page works), clicks without signups, fast spending, confirmations dropping, sudden cost jumps, tired ads and rejected ads (fresh versions written for approval), ad sets that spend nothing, platform sync failing. Serious problems are emailed at once.
- **Audiences.** Spend per country, age and gender from Meta, joined with who really confirmed, downloaded and bought. Each country gets advice: spend more, spend less, keep, or still learning.
- **Creative testing.** Results add up per message (angle). New ads build on proven winners and keep testing new ideas.
- **Cost caps** on Meta ad sets, only within limits and always with your approval.
- **Ask the agent.** Ask anything in plain words. Suggested changes wait for your approval. "Remember this" saves a lesson.
- **Judged by real fruit.** Each change is reviewed on cost, and also on how many confirm, read the manual, buy, and the money they bring. A cheaper ad that brings people who never read is marked "mixed", not "better". Lessons join message, country and true result.
- **Meta and Google side by side.** Country, age and gender now come from Google too. The Intelligence page shows both channels with the chance that the next dollar does more good in each.
- **Urgent checks** every 10 minutes (Settings: urgent checks, 5 to 30). If one ad set spends fast with far fewer signups than usual, its budget is cut in half at once and you are told.
- **Forecasts.** Every proposed raise and every new campaign shows the likely cost and number of confirmed subscribers, with a range, before you approve. The forecast learns from past raises.
- **Creative memory.** Picture style, headline length, text length, button and offer are scored by results. New ads lean on what worked and still try one or two fresh ideas.
- **Calendar.** Kept light on purpose. Only the dates that move ad prices: Black Friday and the run-up to Christmas (dearer, judged gently), early January and the days after Christmas (cheaper, a good time to push). Church holidays are left out, because they do not change how this offer sells. You can add your own dates on the Intelligence page.
- **Limited autonomy.** New campaigns, raises and cost caps still wait for you. Pausing weak ads and cutting budgets happen on their own. If you set a daily ceiling (Settings: shift ceiling, 0 means off), money freed from weak ad sets may move to proven winners up to that amount, and you get an email at once.
- **Self test.** Button on the Intelligence page, or on the server: `docker compose exec ads npm run selftest` (add `-- --quick` to skip the built-in tests). It checks the database, the worker, the platform connections, tracking, the page, the limits, the reasoning and the memory, and returns a plain summary. It changes nothing.
- **Lead goal.** Set a weekly goal of confirmed subscribers in Settings. Every day the agent says how far you are, what daily budget the goal needs, and whether your cap allows it. It never raises budgets by itself to reach it.
- **Leads first.** Channels, messages and countries are judged on confirmed leads. Reading the manual and buying add only a small extra, so lead volume decides.
- **Steady supply of fresh ads.** Every campaign that is spending gets fresh ad versions proposed every 14 days, before the old ones tire. They build on what works and test one or two new ideas. Always for your approval.
- **Word of mouth.** After confirming, every reader is invited to share the free manual on WhatsApp or Facebook (thank-you page and a P.S. in the welcome email). These signups are free and are shown on the Intelligence page. They are never counted as ad results.

## Newsletter writing helper
- **Each email has one job.** Pick it before drafting: teach one idea, tell a story, answer a reader question, send readers to an article, invite them to a paid resource, wake up quiet readers, or ask for replies. The helper writes differently for each.
- **Written by Kevin and a professional email marketer at once.** It keeps your voice (Writing style page) and applies the craft: three subject lines with different approaches, preview text, an opening that earns the next line, one idea and one action, the link on its own line and again in a P.S., and an easy question that draws replies.
- **Learns from your results.** It reads the click rates of your past newsletters and leans toward what worked on your list.
- **Editor pass.** A second pass checks the draft against the full checklist and improves it, keeping every fact, story and scripture. Its notes appear beside the draft.
- **Checklist.** Every draft shows a score and plain advice: subject length, spam words, preview text, length, long paragraphs, number of links, P.S., reply question, sign-off, unknown merge tags, unfilled [brackets], promises of results.
- **Subject test.** Put a second subject in. When at least 400 people will get it, you can test both: 10% get each (at least 100), and 4 hours later the subject more people clicked goes to everyone else automatically.
- **Preview text** shows in the inbox after the subject. Set it on every newsletter.

## Meta lead forms (instant forms)

People sign up inside Facebook or Instagram without leaving the app. It is usually the cheapest way to get leads. To keep them good and legal:

- The form is "Higher intent": people see their details again before they send.
- Only people your ads target can open it.
- It asks for first name, email and country only. A consent box must be ticked, and it links to your privacy policy.
- Every lead still gets your confirmation email. Nobody gets newsletters until they click it.
- Emails are checked first: typos fixed, throwaway and dead addresses left out, people who marked you as spam never emailed again.
- What happens next (confirmed, read the manual, bought) goes back to Meta, so Meta learns to find people who confirm. Not sent for the EU, UK or Switzerland.

### Setup (once)

Easiest: on the server run `bash scripts/meta-setup.sh`. It replaces all old Facebook settings, asks for the new ones (secrets stay hidden), restarts, checks everything with Meta in plain words (`node scripts/meta-check.js`), and prints the webhook address and verify word for step 3.


1. In your Meta app (developers.facebook.com), make sure your token has these permissions: `leads_retrieval`, `pages_manage_metadata`, `pages_show_list`, `pages_read_engagement`, `ads_management`. Meta may ask for app review for some of them.
2. In `.env` on the server add `META_APP_SECRET` (App settings > Basic) and `META_VERIFY_TOKEN` (any word you choose). Restart.
3. In the Meta app, add the Webhooks product. Choose "Page", paste `https://YOUR_SITE/webhook/meta-leads` and your verify word, and subscribe to the `leadgen` field.
4. Open Ads agent > Lead forms. Press "Connect the Page", then "Create the form".
5. Send a test lead with Meta's Lead Ads Testing Tool. It should appear on the Lead forms page within a minute.
6. In Events Manager, set up the lead stages "Lead", "Confirmed email", "Read manual" and "Bought", and choose "Confirmed email" as the quality stage.
7. When you plan a leads campaign, pick "Instant form" as where people sign up. Start small (about $5 a day) next to a page campaign and compare on the Intelligence page.

If the webhook misses a lead, the ads worker collects any missed leads every 15 minutes. Have your lawyer check the privacy policy at /privacy.

## Conferences and seminars

Admin > Events: global conferences, seminars and meeting rooms on our own video server, with registration (name, email,
country, Church), personal join links, reminders, chat and questions, attendance, recording and replays.
Pre-recorded events work now. Live video is switched on later with `bash scripts/video-setup.sh video.kevinashwe.com`
on a bigger server. Full guide: [docs/video-server.md](docs/video-server.md).

Admin > Store: sell your books and training resources at /store with a cart, volume savings, discount codes,
Paystack checkout, instant downloads, receipts and one reminder for unfinished carts. Guide: [docs/store.md](docs/store.md).
