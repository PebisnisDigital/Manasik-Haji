-- Depends on free affiliate registration constraints and gateway access migration.
-- No new paid status, QRIS invoice, coupon attribution, or transaction is created.
BEGIN;
CREATE TABLE IF NOT EXISTS hajji_ticket_private.affiliate_challenges (
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 email text NOT NULL, phone text NOT NULL, name text NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), expires timestamptz NOT NULL DEFAULT now()+interval '20 minutes'
);
CREATE INDEX IF NOT EXISTS affiliate_challenges_email_idx ON hajji_ticket_private.affiliate_challenges(email,expires);
ALTER TABLE hajji_ticket_private.affiliate_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.affiliate_challenges FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS hajji_ticket_private.affiliate_challenge_rate (
 bucket text PRIMARY KEY, started timestamptz NOT NULL DEFAULT now(), hits integer NOT NULL DEFAULT 1
);
ALTER TABLE hajji_ticket_private.affiliate_challenge_rate ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.affiliate_challenge_rate FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_rate(bucket_key text, max_hits int, window_length interval)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n int;
BEGIN
 INSERT INTO hajji_ticket_private.affiliate_challenge_rate(bucket) VALUES(bucket_key)
 ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN hajji_ticket_private.affiliate_challenge_rate.started<now()-window_length THEN 1 ELSE hajji_ticket_private.affiliate_challenge_rate.hits+1 END, started=CASE WHEN hajji_ticket_private.affiliate_challenge_rate.started<now()-window_length THEN now() ELSE hajji_ticket_private.affiliate_challenge_rate.started END RETURNING hits INTO n;
 RETURN n<=max_hits;
END $$;
REVOKE ALL ON FUNCTION hajji_ticket_private.affiliate_rate(text,int,interval) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_challenge(k text,ip text,token_hash text,data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg hajji_ticket_private.settings; mail text; pn text; nm text;
BEGIN
 SELECT * INTO cfg FROM hajji_ticket_private.settings WHERE id;
 IF cfg.gateway_hash IS NULL OR cfg.gateway_hash='' OR k IS NULL OR length(k)<>64 OR hajji_ticket_private.hash(k)<>cfg.gateway_hash THEN RAISE EXCEPTION 'Layanan tidak tersedia.' USING ERRCODE='42501'; END IF;
 mail=lower(trim(coalesce(data->>'email',''))); pn=hajji_ticket_private.normalize_phone(data->>'phone'); nm=trim(coalesce(data->>'name',''));
 IF token_hash !~ '^[a-f0-9]{64}$' OR token_hash IS NULL OR length(mail)>150 OR mail !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR pn !~ '^628[0-9]{7,12}$' OR length(nm) NOT BETWEEN 2 AND 60 THEN RAISE EXCEPTION 'Data tidak valid.'; END IF;
 IF NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('request-ip:'||coalesce(ip,'unknown')),10,interval '30 minutes') THEN RETURN jsonb_build_object('status','throttled'); END IF;
 IF NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('request-email:'||mail),3,interval '1 hour') THEN RETURN jsonb_build_object('status','throttled'); END IF;
 DELETE FROM hajji_ticket_private.affiliate_challenges WHERE expires<now();
 DELETE FROM hajji_ticket_private.affiliate_challenge_rate WHERE started<now()-interval '2 days';
 INSERT INTO hajji_ticket_private.affiliate_challenges(token_hash,email,phone,name) VALUES(token_hash,mail,pn,nm);
 RETURN jsonb_build_object('status','send');
END $$;
REVOKE ALL ON FUNCTION hajji_ticket_private.affiliate_challenge(text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_confirm(k text,ip text,token_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg hajji_ticket_private.settings; c hajji_ticket_private.affiliate_challenges; r hajji_ticket_private.registrations; newsecret text; rid text;
BEGIN
 SELECT * INTO cfg FROM hajji_ticket_private.settings WHERE id;
 IF cfg.gateway_hash IS NULL OR cfg.gateway_hash='' OR k IS NULL OR length(k)<>64 OR hajji_ticket_private.hash(k)<>cfg.gateway_hash THEN RAISE EXCEPTION 'Layanan tidak tersedia.' USING ERRCODE='42501'; END IF;
 IF token_hash IS NULL OR token_hash !~ '^[a-f0-9]{64}$' OR NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('verify-ip:'||coalesce(ip,'unknown')),30,interval '30 minutes') THEN RETURN jsonb_build_object('status','denied'); END IF;
 -- Share existing registration creation transaction lock before touching challenge/identity rows.
 PERFORM pg_catalog.pg_advisory_xact_lock(940621);
 DELETE FROM hajji_ticket_private.affiliate_challenges a WHERE a.token_hash=affiliate_confirm.token_hash AND a.expires>now() RETURNING * INTO c;
 IF c.token_hash IS NULL THEN RETURN jsonb_build_object('status','denied'); END IF;
 -- Exact registered email + WA only; never rebind identity or change paid row.
 SELECT * INTO r FROM hajji_ticket_private.registrations x WHERE lower(trim(x.email))=c.email AND hajji_ticket_private.normalize_phone(x.phone)=c.phone ORDER BY x.created LIMIT 1 FOR UPDATE;
 IF r.id IS NOT NULL THEN
   IF r.program<>'affiliate_only' OR r.status<>'affiliate_only' OR r.amount<>0 OR r.access_suspended IS DISTINCT FROM false THEN RETURN jsonb_build_object('status','denied'); END IF;
   IF EXISTS(SELECT 1 FROM hajji_ticket_private.registrations x WHERE x.id<>r.id AND (lower(trim(x.email))=c.email OR hajji_ticket_private.normalize_phone(x.phone)=c.phone)) THEN RETURN jsonb_build_object('status','denied'); END IF;
   newsecret=hajji_ticket_private.random_token();
   UPDATE hajji_ticket_private.registrations SET secret_hash=hajji_ticket_private.hash(newsecret) WHERE id=r.id;
 ELSE
   IF hajji_ticket_private.possible_member(c.name,c.email,c.phone) THEN RETURN jsonb_build_object('status','denied'); END IF;
   rid='HJ-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)); newsecret=hajji_ticket_private.random_token();
   INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,phone,email,program,avatar,status,amount,discount,referral_commission,affiliate_email_verified_at)
   VALUES(rid,hajji_ticket_private.hash(newsecret),c.name,c.phone,c.email,'affiliate_only','female','affiliate_only',0,0,0,now());
 END IF;
 DELETE FROM hajji_ticket_private.affiliate_challenges a WHERE a.email=c.email;
 RETURN jsonb_build_object('status','verified','secret',newsecret);
END $$;
REVOKE ALL ON FUNCTION hajji_ticket_private.affiliate_confirm(text,text,text) FROM PUBLIC,anon,authenticated;
-- Matching existing gateway pattern: private definer with server-only capability,
-- public invoker as PostgREST endpoint; callers cannot use the private schema directly.
CREATE OR REPLACE FUNCTION public.autojualan_affiliate_challenge(k text,ip text,token_hash text,data jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT hajji_ticket_private.affiliate_challenge(k,ip,token_hash,data) $$;
CREATE OR REPLACE FUNCTION public.autojualan_affiliate_confirm(k text,ip text,token_hash text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT hajji_ticket_private.affiliate_confirm(k,ip,token_hash) $$;
REVOKE ALL ON FUNCTION public.autojualan_affiliate_challenge(text,text,text,jsonb),public.autojualan_affiliate_confirm(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.autojualan_affiliate_challenge(text,text,text,jsonb),public.autojualan_affiliate_confirm(text,text,text),hajji_ticket_private.affiliate_challenge(text,text,text,jsonb),hajji_ticket_private.affiliate_confirm(text,text,text) TO anon;
NOTIFY pgrst,'reload schema';
COMMIT;
