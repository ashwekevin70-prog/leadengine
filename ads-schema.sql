-- Ads agent tables. Safe to run many times (npm run migrate runs this after schema.sql).

-- 1. Where every lead came from (first touch is kept)
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS utm_source TEXT;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS utm_medium TEXT;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS utm_campaign TEXT;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS utm_content TEXT;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS utm_term TEXT;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS fbclid TEXT;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS gclid TEXT;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS fbp TEXT;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS fbc TEXT;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS landing_url TEXT;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS user_agent TEXT;
-- timestamps for conversions sent back to Meta / Google (1970-01-01 means skipped on purpose)
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS capi_sent_at TIMESTAMPTZ;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS gads_sent_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS subs_utm ON subscribers(utm_campaign, utm_content) WHERE utm_campaign IS NOT NULL;

CREATE TABLE IF NOT EXISTS purchases(
 id SERIAL PRIMARY KEY, subscriber_id INT REFERENCES subscribers(id) ON DELETE CASCADE,
 product TEXT, amount NUMERIC, currency TEXT, at TIMESTAMPTZ DEFAULT now());

-- 2. Agent settings and guardrails (editable in Admin > Ads agent > Settings)
CREATE TABLE IF NOT EXISTS ad_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ DEFAULT now());

-- 3. Campaign plans the agent drafts and you approve
CREATE TABLE IF NOT EXISTS ad_campaigns(
 id SERIAL PRIMARY KEY, platform TEXT NOT NULL DEFAULT 'meta', name TEXT NOT NULL, goal TEXT DEFAULT 'leads',
 countries TEXT[] DEFAULT '{}', daily_budget NUMERIC DEFAULT 0, status TEXT DEFAULT 'draft',
 ext_id TEXT, plan JSONB DEFAULT '{}', notes TEXT, created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS ad_creatives(
 id SERIAL PRIMARY KEY, campaign_id INT REFERENCES ad_campaigns(id) ON DELETE CASCADE, angle TEXT,
 headline TEXT, primary_text TEXT, description TEXT, cta TEXT DEFAULT 'DOWNLOAD', image_url TEXT, image_brief TEXT,
 status TEXT DEFAULT 'draft', ext_id TEXT, policy_flags JSONB DEFAULT '[]', created_at TIMESTAMPTZ DEFAULT now());

-- 4. What is running on the platforms (copied from Meta and Google on every sync)
CREATE TABLE IF NOT EXISTS ad_entities(
 platform TEXT NOT NULL, kind TEXT NOT NULL, ext_id TEXT NOT NULL, name TEXT, status TEXT,
 campaign_ext TEXT, holder_ext TEXT, daily_budget NUMERIC, countries TEXT[] DEFAULT '{}', extra JSONB DEFAULT '{}',
 updated_at TIMESTAMPTZ DEFAULT now(), PRIMARY KEY(platform, kind, ext_id));
-- dim = 'ad' (one row per ad per day) or 'placement' (same numbers split by Facebook, Instagram, YouTube...)
CREATE TABLE IF NOT EXISTS ad_metrics(
 day DATE NOT NULL, platform TEXT NOT NULL, dim TEXT NOT NULL, campaign_ext TEXT NOT NULL, ad_ext TEXT NOT NULL DEFAULT '',
 key TEXT NOT NULL DEFAULT '', spend NUMERIC DEFAULT 0, impressions BIGINT DEFAULT 0, clicks BIGINT DEFAULT 0,
 platform_leads NUMERIC DEFAULT 0, reach BIGINT DEFAULT 0, frequency NUMERIC DEFAULT 0,
 PRIMARY KEY(day, platform, dim, campaign_ext, ad_ext, key));

-- 5. Every decision the agent makes, and what happened to it
CREATE TABLE IF NOT EXISTS ad_actions(
 id BIGSERIAL PRIMARY KEY, created_at TIMESTAMPTZ DEFAULT now(), platform TEXT, kind TEXT NOT NULL,
 target_kind TEXT, target_ext TEXT, target_name TEXT, params JSONB DEFAULT '{}', reason TEXT,
 status TEXT DEFAULT 'proposed', needs_approval BOOLEAN DEFAULT true, decided_at TIMESTAMPTZ, executed_at TIMESTAMPTZ, result TEXT);
CREATE INDEX IF NOT EXISTS ad_actions_status ON ad_actions(status, created_at);
CREATE TABLE IF NOT EXISTS ad_reports(id SERIAL PRIMARY KEY, at TIMESTAMPTZ DEFAULT now(), subject TEXT, html TEXT, text TEXT);

-- 6. Added later: sales results, landing-page A/B tests
ALTER TABLE ad_metrics ADD COLUMN IF NOT EXISTS platform_sales NUMERIC DEFAULT 0;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS lp_variant INT; -- 0 = original page, NULL = no test running when they signed up
CREATE TABLE IF NOT EXISTS lp_variants(
 id SERIAL PRIMARY KEY, name TEXT NOT NULL, headline TEXT, subhead TEXT, button TEXT, active BOOLEAN DEFAULT false, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS lp_views(variant_id INT NOT NULL, day DATE NOT NULL DEFAULT current_date, views INT DEFAULT 0, PRIMARY KEY(variant_id, day));
ALTER TABLE ad_creatives ADD COLUMN IF NOT EXISTS style_n INT DEFAULT 0;

-- 7. Added later: no double-counted sales, buyers not on the list, ads that reach people already on the list
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS ref TEXT;      -- payment reference (Paystack resends webhooks; this stops duplicates)
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS email TEXT;    -- kept even when the buyer is not a subscriber
CREATE UNIQUE INDEX IF NOT EXISTS purchases_ref ON purchases(ref);
UPDATE purchases p SET email = s.email FROM subscribers s WHERE p.email IS NULL AND s.id = p.subscriber_id;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS attributed_at TIMESTAMPTZ; -- when an ad first brought this person (new signup, or someone already on the list)
UPDATE subscribers SET attributed_at = created_at WHERE attributed_at IS NULL AND (utm_campaign IS NOT NULL OR fbclid IS NOT NULL OR gclid IS NOT NULL);
CREATE INDEX IF NOT EXISTS subs_attr ON subscribers(attributed_at) WHERE attributed_at IS NOT NULL;

-- One-time changes, each runs once and is remembered here.
-- 1. Every email greets people with "Beloved {{FirstName}}," instead of "Hi {{FirstName}},".
-- 2. Sales follow-ups skip only people who bought THAT product (tag), not every customer.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM ad_settings WHERE key='done_beloved_greeting') THEN
    UPDATE sequence_steps SET body=regexp_replace(body, '^(<p>)?Hi \{\{FirstName\}\},', '\1Beloved {{FirstName}},') WHERE body ~ '^(<p>)?Hi \{\{FirstName\}\},';
    UPDATE email_queue SET html=regexp_replace(html, '^(<p>)?Hi \{\{FirstName\}\},', '\1Beloved {{FirstName}},') WHERE status='queued' AND html ~ '^(<p>)?Hi \{\{FirstName\}\},';
    UPDATE ad_settings SET value=regexp_replace(value, '^Hi \{\{FirstName\}\},', 'Beloved {{FirstName}},') WHERE key='reminder_body';
    UPDATE newsletters SET body=regexp_replace(body, '^Hi \{\{FirstName\}\},', 'Beloved {{FirstName}},') WHERE status='draft';
    INSERT INTO ad_settings(key,value) VALUES('done_beloved_greeting','1');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM ad_settings WHERE key='done_skip_tag') THEN
    UPDATE sequence_steps SET skip_tag='bought-church-structure-bundle' WHERE skip_buyers AND body ILIKE '%selar.com/016120o510%';
    UPDATE sequence_steps SET skip_tag='customer' WHERE skip_buyers AND skip_tag IS NULL;
    INSERT INTO ad_settings(key,value) VALUES('done_skip_tag','1');
  END IF;
END $$;

-- 8. Added later: the agent's long-term memory, outcome reviews, anomaly watch and conversations with the owner.
CREATE TABLE IF NOT EXISTS ad_memory(id SERIAL PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'lesson', text TEXT NOT NULL, evidence TEXT DEFAULT '',
  confidence NUMERIC DEFAULT 0.6, source TEXT DEFAULT 'owner', tags TEXT[] DEFAULT '{}', active BOOLEAN DEFAULT true, uses INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS ad_memory_text ON ad_memory((md5(lower(text))));
CREATE INDEX IF NOT EXISTS ad_memory_tags ON ad_memory USING gin(tags);
ALTER TABLE ad_actions ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE ad_actions ADD COLUMN IF NOT EXISTS outcome JSONB;
CREATE TABLE IF NOT EXISTS ad_anomalies(id SERIAL PRIMARY KEY, code TEXT NOT NULL, platform TEXT DEFAULT '', target TEXT DEFAULT '', target_name TEXT, severity TEXT,
  message TEXT, fix TEXT, first_seen TIMESTAMPTZ DEFAULT now(), last_seen TIMESTAMPTZ DEFAULT now(), resolved_at TIMESTAMPTZ, seen INT DEFAULT 1);
CREATE INDEX IF NOT EXISTS ad_anom_open ON ad_anomalies(code, platform, target) WHERE resolved_at IS NULL;
CREATE TABLE IF NOT EXISTS ad_chats(id SERIAL PRIMARY KEY, at TIMESTAMPTZ DEFAULT now(), question TEXT, answer TEXT, actions JSONB DEFAULT '[]', lessons JSONB DEFAULT '[]');
ALTER TABLE ad_creatives ADD COLUMN IF NOT EXISTS offer TEXT;

-- Meta instant forms (lead ads). Each lead Meta tells us about is recorded once, so a resent webhook or the 15-minute sweep never adds anyone twice.
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS meta_lead_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS subs_meta_lead ON subscribers(meta_lead_id) WHERE meta_lead_id IS NOT NULL;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS crm_stages TEXT[] DEFAULT '{}';   -- lead stages already reported to Meta
CREATE TABLE IF NOT EXISTS meta_leads(leadgen_id TEXT PRIMARY KEY, form_id TEXT, ad_id TEXT, created_time TIMESTAMPTZ, received_at TIMESTAMPTZ DEFAULT now(),
  processed_at TIMESTAMPTZ, outcome TEXT, detail TEXT, subscriber_id INT, attempts INT DEFAULT 0, claimed_at TIMESTAMPTZ);
CREATE INDEX IF NOT EXISTS meta_leads_open ON meta_leads(received_at) WHERE processed_at IS NULL;
CREATE TABLE IF NOT EXISTS meta_forms(form_id TEXT PRIMARY KEY, name TEXT, quality BOOLEAN, created_at TIMESTAMPTZ DEFAULT now(), active BOOLEAN DEFAULT true);
ALTER TABLE ad_creatives ADD COLUMN IF NOT EXISTS story_image_url TEXT;   -- tall 9:16 picture for Stories and Reels
