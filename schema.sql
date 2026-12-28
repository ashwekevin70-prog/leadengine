CREATE TABLE IF NOT EXISTS subscribers(
 id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, country TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending', token UUID NOT NULL DEFAULT gen_random_uuid(),
 consent_text TEXT, consent_ip TEXT, source TEXT, created_at TIMESTAMPTZ DEFAULT now(),
 confirmed_at TIMESTAMPTZ, suppressed_reason TEXT, suppressed_at TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS sequence_steps(id SERIAL PRIMARY KEY, day_offset INT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS email_queue(
 id BIGSERIAL PRIMARY KEY, subscriber_id INT REFERENCES subscribers(id), kind TEXT, subject TEXT, html TEXT,
 scheduled_at TIMESTAMPTZ DEFAULT now(), sent_at TIMESTAMPTZ, status TEXT DEFAULT 'queued', error TEXT);
CREATE INDEX IF NOT EXISTS qdue ON email_queue(status, scheduled_at);
CREATE TABLE IF NOT EXISTS campaigns(id SERIAL PRIMARY KEY, subject TEXT, body TEXT, created_at TIMESTAMPTZ DEFAULT now());
INSERT INTO sequence_steps(day_offset,subject,body)
SELECT * FROM (VALUES (2,'{{FirstName}}, did you open your manual?','Beloved {{FirstName}},<br><br>Edit this follow-up in the sequence_steps table.'),
 (4,'One practical step for this Sunday','Beloved {{FirstName}},<br><br>Edit this follow-up too.'),
 (7,'A quick question for you','Beloved {{FirstName}},<br><br>Reply and tell me your biggest church challenge right now.')) v
WHERE NOT EXISTS (SELECT 1 FROM sequence_steps);
ALTER TABLE email_queue ADD COLUMN IF NOT EXISTS step_id INT;
ALTER TABLE email_queue ADD COLUMN IF NOT EXISTS picked_at TIMESTAMPTZ;
ALTER TABLE email_queue ADD COLUMN IF NOT EXISTS attempts INT DEFAULT 0;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';
CREATE INDEX IF NOT EXISTS subs_tags ON subscribers USING GIN(tags);
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS last_engaged_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS clicks(id BIGSERIAL PRIMARY KEY, subscriber_id INT REFERENCES subscribers(id) ON DELETE CASCADE, url TEXT, at TIMESTAMPTZ DEFAULT now());
CREATE INDEX IF NOT EXISTS clicks_at ON clicks(at);
CREATE TABLE IF NOT EXISTS erased(hash TEXT PRIMARY KEY, at TIMESTAMPTZ DEFAULT now());
-- Speed (added later). Every confirm, download, click and unsubscribe looks people up by token.
CREATE UNIQUE INDEX IF NOT EXISTS subs_token ON subscribers(token);
CREATE INDEX IF NOT EXISTS q_sub ON email_queue(subscriber_id);
CREATE INDEX IF NOT EXISTS q_sent ON email_queue(sent_at) WHERE status='sent';
CREATE INDEX IF NOT EXISTS clicks_sub ON clicks(subscriber_id);
CREATE INDEX IF NOT EXISTS subs_suppressed ON subscribers(suppressed_at) WHERE suppressed_at IS NOT NULL;
-- Confirmation reminder (added later): when the one reminder was queued for someone who had not confirmed.
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS reminded_at TIMESTAMPTZ;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS reminded2_at TIMESTAMPTZ;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS code_tries INT DEFAULT 0; -- wrong book codes typed on the check-your-email page (max 5)
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS confirmed_by TEXT; -- 'link' or 'code': how they confirmed
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS adopted_at TIMESTAMPTZ; -- an uploaded lead who asked for the book themselves and became a new lead (src/welcome.js)
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS rescued_at TIMESTAMPTZ; -- the one "still want your manual?" email (src/rescue.js)
CREATE INDEX IF NOT EXISTS subs_pending ON subscribers(created_at) WHERE status='pending';
-- Confirmation email resends from the check-your-inbox page (added later)
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS confirm_sent_at TIMESTAMPTZ;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS confirm_sends INT DEFAULT 0;
-- Who actually downloads the manual (added later): the best early sign of a real, interested lead.
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS downloaded_at TIMESTAMPTZ;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS downloads INT DEFAULT 0;
-- Follow-up emails that sell something can skip people who already bought (tag "customer"). Added later.
-- The first time this column is added, emails that link to Selar are switched to "skip buyers". After that it is only changed in Admin.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='sequence_steps' AND column_name='skip_buyers') THEN
    ALTER TABLE sequence_steps ADD COLUMN skip_buyers BOOLEAN DEFAULT false;
    UPDATE sequence_steps SET skip_buyers=true WHERE body ILIKE '%selar.com%';
  END IF;
END $$;
-- Newsletters (Admin > Newsletters): drafts, sends and results. Added later.
CREATE TABLE IF NOT EXISTS newsletters(id SERIAL PRIMARY KEY, subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', filters JSONB DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft', created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now(), first_send_at TIMESTAMPTZ);
ALTER TABLE email_queue ADD COLUMN IF NOT EXISTS newsletter_id INT;
CREATE INDEX IF NOT EXISTS eq_newsletter ON email_queue(newsletter_id, subscriber_id) WHERE newsletter_id IS NOT NULL;
ALTER TABLE clicks ADD COLUMN IF NOT EXISTS newsletter_id INT;
CREATE INDEX IF NOT EXISTS clicks_newsletter ON clicks(newsletter_id) WHERE newsletter_id IS NOT NULL;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS unsubscribed_at TIMESTAMPTZ;
-- Sales follow-ups skip people with this tag (for example bought-church-structure-bundle). Replaces the yes/no skip_buyers. Added later.
ALTER TABLE sequence_steps ADD COLUMN IF NOT EXISTS skip_tag TEXT;
-- Blog (Admin > Blog). Pictures are kept in the database so they survive rebuilds of the server. Added later.
CREATE TABLE IF NOT EXISTS blog_authors(slug TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT DEFAULT '', bio TEXT DEFAULT '');
INSERT INTO blog_authors(slug,name,role,bio) VALUES('kevin-ashwe','Kevin Ashwe','Senior Pastor and ministry trainer',
 'Kevin Ashwe is a senior Pastor in Abuja, Nigeria. He helps Pastors build Church structures and systems that work without them. His training materials are used in Bible Colleges, local Churches and Pastors conferences across Europe, Asia and Africa.')
 ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS blog_posts(id SERIAL PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL DEFAULT '', excerpt TEXT DEFAULT '', body TEXT DEFAULT '',
  cover TEXT, author TEXT DEFAULT 'kevin-ashwe', status TEXT NOT NULL DEFAULT 'draft', published_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now());
CREATE INDEX IF NOT EXISTS blog_pub ON blog_posts(published_at DESC) WHERE status='published';
CREATE TABLE IF NOT EXISTS blog_images(name TEXT PRIMARY KEY, mime TEXT NOT NULL, data BYTEA NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS old_slugs TEXT[];

-- Newsletter craft: the job of each email, a second subject to test, preview text, the editor's notes and the subject test result.
ALTER TABLE newsletters ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'teach';
ALTER TABLE newsletters ADD COLUMN IF NOT EXISTS subject_b TEXT NOT NULL DEFAULT '';
ALTER TABLE newsletters ADD COLUMN IF NOT EXISTS preheader TEXT NOT NULL DEFAULT '';
ALTER TABLE newsletters ADD COLUMN IF NOT EXISTS helper_notes JSONB;
ALTER TABLE newsletters ADD COLUMN IF NOT EXISTS ab JSONB;
ALTER TABLE email_queue ADD COLUMN IF NOT EXISTS preheader TEXT;
CREATE INDEX IF NOT EXISTS eq_held ON email_queue(newsletter_id) WHERE status='held';
CREATE TABLE IF NOT EXISTS app_flags(name TEXT PRIMARY KEY, at TIMESTAMPTZ DEFAULT now()); -- one-time changes that already ran
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS tz TEXT; -- time zone from their browser at signup, so follow-ups arrive in daytime
ALTER TABLE sequence_steps ADD COLUMN IF NOT EXISTS buyer_subject TEXT; -- optional version of a sales email for people who already bought
ALTER TABLE sequence_steps ADD COLUMN IF NOT EXISTS buyer_body TEXT;
-- Conferences and seminars (src/events.js)
CREATE TABLE IF NOT EXISTS events(id SERIAL PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, description TEXT DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'broadcast', starts_at TIMESTAMPTZ NOT NULL, duration_min INT NOT NULL DEFAULT 90,
  video_url TEXT, replay_url TEXT, replay_on BOOLEAN DEFAULT true, open BOOLEAN DEFAULT true, capacity INT,
  speakers TEXT DEFAULT '', room TEXT UNIQUE NOT NULL DEFAULT ('ev-' || replace(gen_random_uuid()::text, '-', '')),
  recording_id TEXT, ingress JSONB, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS event_registrations(id SERIAL PRIMARY KEY, event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL, email TEXT NOT NULL, country TEXT DEFAULT '', church TEXT DEFAULT '', tz TEXT,
  token UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(), consent BOOLEAN DEFAULT false, ip TEXT,
  reminded_24h TIMESTAMPTZ, reminded_1h TIMESTAMPTZ, replay_sent TIMESTAMPTZ, emails_off BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(), UNIQUE(event_id, email));
CREATE TABLE IF NOT EXISTS event_attendance(registration_id INT NOT NULL REFERENCES event_registrations(id) ON DELETE CASCADE, mode TEXT NOT NULL,
  first_at TIMESTAMPTZ DEFAULT now(), last_at TIMESTAMPTZ DEFAULT now(), seconds INT DEFAULT 0, PRIMARY KEY(registration_id, mode));
CREATE TABLE IF NOT EXISTS event_chat(id BIGSERIAL PRIMARY KEY, event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  registration_id INT REFERENCES event_registrations(id) ON DELETE CASCADE, name TEXT NOT NULL, country TEXT DEFAULT '',
  body TEXT NOT NULL, question BOOLEAN DEFAULT false, host BOOLEAN DEFAULT false, hidden BOOLEAN DEFAULT false, answered BOOLEAN DEFAULT false, at TIMESTAMPTZ DEFAULT now());
CREATE INDEX IF NOT EXISTS event_chat_ev ON event_chat(event_id, id);
ALTER TABLE email_queue ADD COLUMN IF NOT EXISTS registration_id INT REFERENCES event_registrations(id) ON DELETE CASCADE;
ALTER TABLE events ADD COLUMN IF NOT EXISTS speaker_key UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE events ADD COLUMN IF NOT EXISTS tz TEXT DEFAULT 'Africa/Lagos';
CREATE INDEX IF NOT EXISTS eq_registration ON email_queue(registration_id) WHERE registration_id IS NOT NULL;
-- Store (src/store.js): books and training resources, paid with Paystack, delivered as downloads.
CREATE TABLE IF NOT EXISTS products(id SERIAL PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, subtitle TEXT DEFAULT '', category TEXT DEFAULT '',
  short TEXT DEFAULT '', description TEXT DEFAULT '', includes TEXT DEFAULT '', audience TEXT DEFAULT '', format TEXT DEFAULT '',
  price_ngn NUMERIC(12,2), compare_ngn NUMERIC(12,2), price_usd NUMERIC(12,2), compare_usd NUMERIC(12,2),
  cover TEXT, file TEXT, file_name TEXT, tag TEXT, featured BOOLEAN DEFAULT false, bestseller BOOLEAN DEFAULT false, active BOOLEAN DEFAULT false,
  sort INT DEFAULT 100, created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS orders(id SERIAL PRIMARY KEY, ref TEXT UNIQUE NOT NULL, token UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  email TEXT NOT NULL, name TEXT DEFAULT '', country TEXT DEFAULT '', tz TEXT, currency TEXT NOT NULL, items JSONB NOT NULL,
  subtotal NUMERIC(12,2) NOT NULL, discount NUMERIC(12,2) DEFAULT 0, total NUMERIC(12,2) NOT NULL, coupon TEXT, status TEXT NOT NULL DEFAULT 'pending',
  paid_amount NUMERIC(12,2), paid_at TIMESTAMPTZ, channel TEXT, consent BOOLEAN DEFAULT false, eu BOOLEAN DEFAULT false, reminded_at TIMESTAMPTZ,
  downloads INT DEFAULT 0, ip TEXT, note TEXT, created_at TIMESTAMPTZ DEFAULT now());
CREATE INDEX IF NOT EXISTS orders_email ON orders(lower(email));
CREATE INDEX IF NOT EXISTS orders_pending ON orders(created_at) WHERE status='pending';
CREATE TABLE IF NOT EXISTS coupons(code TEXT PRIMARY KEY, percent INT NOT NULL CHECK (percent BETWEEN 1 AND 90), min_items INT DEFAULT 1,
  active BOOLEAN DEFAULT true, expires_at TIMESTAMPTZ, uses INT DEFAULT 0, note TEXT DEFAULT '', created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS store_settings(k TEXT PRIMARY KEY, v TEXT);
ALTER TABLE email_queue ADD COLUMN IF NOT EXISTS order_id INT REFERENCES orders(id) ON DELETE CASCADE;

ALTER TABLE sequence_steps ADD COLUMN IF NOT EXISTS preheader TEXT;
-- Who passed the free book to this person (their "Pass it on" link). Admin > Sharers.
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS referred_by INT;
CREATE INDEX IF NOT EXISTS subs_referred_by ON subscribers(referred_by) WHERE referred_by IS NOT NULL;
-- Online Church Structure Scorecard (scorecard.js). leader_name NULL = the Pastor himself; answers[1..23] = signs 1 to 23.
CREATE TABLE IF NOT EXISTS scorecards(id SERIAL PRIMARY KEY, owner_id INT, leader_name TEXT, answers SMALLINT[] NOT NULL, total INT, top_root TEXT, created_at TIMESTAMPTZ DEFAULT now());
CREATE INDEX IF NOT EXISTS scorecards_owner ON scorecards(owner_id, id);
ALTER TABLE scorecards ALTER COLUMN owner_id DROP NOT NULL; -- public page results are counted with no owner (no name, no email)
-- Referral reward given (share.js): one gift per sharer.
CREATE TABLE IF NOT EXISTS referral_rewards(sharer_id INT PRIMARY KEY, gift TEXT, given_at TIMESTAMPTZ DEFAULT now());
-- Messages sent through the contact form on kevinashwe.com/contact (src/site.js). Each one is also emailed to you.
CREATE TABLE IF NOT EXISTS site_messages(id SERIAL PRIMARY KEY, name TEXT, email TEXT, phone TEXT, topic TEXT, message TEXT, ip TEXT, created_at TIMESTAMPTZ DEFAULT now());
-- Blog categories (topics). The three first articles get theirs once, if they have none yet.
ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT '';
UPDATE blog_posts SET category='church-structure-and-systems' WHERE category='' AND title ILIKE 'Can Your Church Run for Two Weeks Without You%';
UPDATE blog_posts SET category='pastoral-leadership' WHERE category='' AND title ILIKE 'Stop Approving Tissue Paper%';
UPDATE blog_posts SET category='church-workforce' WHERE category='' AND title ILIKE 'When the Same Few People Do Everything%';

-- Church Structure Assessments from kevinashwe.com/consulting/assessment: the full answers, scores by area and warning signs.
CREATE TABLE IF NOT EXISTS assessments(
 id SERIAL PRIMARY KEY, created_at TIMESTAMPTZ DEFAULT now(), status TEXT NOT NULL DEFAULT 'new',
 name TEXT, email TEXT, phone TEXT, church TEXT, place TEXT,
 answers JSONB NOT NULL DEFAULT '{}', scores JSONB NOT NULL DEFAULT '{}', flags JSONB NOT NULL DEFAULT '[]',
 notes TEXT NOT NULL DEFAULT '', ip TEXT, updated_at TIMESTAMPTZ DEFAULT now());
CREATE INDEX IF NOT EXISTS assessments_created ON assessments(created_at DESC);
-- Who filled the form (src/roles.js): the answer, and pastor or worker. Each follow-up is for Pastors or for workers.
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS role TEXT;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS audience TEXT;
ALTER TABLE sequence_steps ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'pastor';

-- Every signup attempt and what happened (no full email: masked like as***@gmail.com), so a missing email can always be explained.
CREATE TABLE IF NOT EXISTS signup_log(id BIGSERIAL PRIMARY KEY, at TIMESTAMPTZ DEFAULT now(), outcome TEXT, email_mask TEXT, detail TEXT);
CREATE INDEX IF NOT EXISTS signup_log_at ON signup_log(at);
-- Taps on the check-your-email page (src/landing-page.js): where people go after the form, to see where they stop.
CREATE TABLE IF NOT EXISTS page_taps(id BIGSERIAL PRIMARY KEY, at TIMESTAMPTZ DEFAULT now(), subscriber_id INT, what TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS page_taps_at ON page_taps(at);
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS confirm_via TEXT; -- which service sent their confirmation email (fair split test, src/mail.js confirmVia)
-- Uploaded contacts' waiting emails are marked, so the worker can skip them in one cheap step while they are switched off
-- (it checks the queue every second; looking up 175,000 waiting emails each time kept the server's CPU high).
ALTER TABLE email_queue ADD COLUMN IF NOT EXISTS imp BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS q_due_own ON email_queue(scheduled_at) WHERE status='queued' AND NOT imp;
CREATE OR REPLACE FUNCTION eq_mark_imp() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.imp := COALESCE((SELECT source IS NOT DISTINCT FROM 'import' FROM subscribers WHERE id=NEW.subscriber_id), false); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS eq_mark_imp ON email_queue;
CREATE TRIGGER eq_mark_imp BEFORE INSERT OR UPDATE OF subscriber_id ON email_queue FOR EACH ROW EXECUTE FUNCTION eq_mark_imp();
CREATE OR REPLACE FUNCTION sub_source_imp() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN UPDATE email_queue SET imp=(NEW.source IS NOT DISTINCT FROM 'import') WHERE subscriber_id=NEW.id AND imp IS DISTINCT FROM (NEW.source IS NOT DISTINCT FROM 'import'); RETURN NULL; END $$;
DROP TRIGGER IF EXISTS sub_source_imp ON subscribers;
CREATE TRIGGER sub_source_imp AFTER UPDATE OF source ON subscribers FOR EACH ROW WHEN (OLD.source IS DISTINCT FROM NEW.source) EXECUTE FUNCTION sub_source_imp();
UPDATE email_queue e SET imp=(s.source IS NOT DISTINCT FROM 'import') FROM subscribers s WHERE s.id=e.subscriber_id AND e.status IN ('queued','sending') AND e.imp IS DISTINCT FROM (s.source IS NOT DISTINCT FROM 'import');
CREATE STATISTICS IF NOT EXISTS eq_status_imp (mcv) ON status, imp FROM email_queue;

-- Comeback emails to the uploaded list (comeback.js, Dec 2026): who was written to, when, and who downloaded the 2027 Training Calendar.
CREATE TABLE IF NOT EXISTS comeback(subscriber_id INT PRIMARY KEY REFERENCES subscribers(id) ON DELETE CASCADE, started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  downloaded_at TIMESTAMPTZ, downloads INT NOT NULL DEFAULT 0, ended_at TIMESTAMPTZ, ended TEXT);
CREATE INDEX IF NOT EXISTS comeback_started ON comeback(started_at);
CREATE INDEX IF NOT EXISTS q_comeback ON email_queue(scheduled_at) WHERE status='queued' AND kind='comeback';
ALTER TABLE comeback ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ;
-- Replies to the comeback address, received through Brevo inbound parsing (inbound.js). One row per email, so a retry is not handled twice.
CREATE TABLE IF NOT EXISTS inbound(id TEXT PRIMARY KEY, at TIMESTAMPTZ DEFAULT now(), sender TEXT, subject TEXT, outcome TEXT);
