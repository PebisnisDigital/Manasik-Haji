-- Contest-only access: no contact lookup, no payment or commission mutations.
-- Deploy the new RPC before the application; retire the old public RPC after rollout.
BEGIN;
CREATE TABLE hajji_ticket_private.contest_magic_links (
 registration_id text PRIMARY KEY REFERENCES hajji_ticket_private.registrations(id) ON DELETE CASCADE,
 token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz NOT NULL
);
ALTER TABLE hajji_ticket_private.contest_magic_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE hajji_ticket_private.contest_magic_links FROM PUBLIC,anon,authenticated;

CREATE FUNCTION hajji_ticket_private.contest_access(k text, op text, secret text, ip text, token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE cfg hajji_ticket_private.settings; r hajji_ticket_private.registrations;
 current_id text; target_id text; issued text; group_url text; expiration timestamptz;
BEGIN
 SELECT * INTO cfg FROM hajji_ticket_private.settings WHERE id;
 IF cfg.gateway_hash IS NULL OR cfg.gateway_hash='' OR k IS NULL OR length(k)<>64 OR hajji_ticket_private.hash(k)<>cfg.gateway_hash THEN
  RAISE EXCEPTION 'Layanan tidak tersedia.' USING ERRCODE='42501';
 END IF;
 IF op NOT IN ('group','issue','redeem') OR op IS NULL THEN RETURN jsonb_build_object('status','denied'); END IF;
 IF op<>'group' AND NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('contest-magic-'||op||':'||left(coalesce(ip,'unknown'),128)),30,interval '30 minutes') THEN
  RETURN jsonb_build_object('status','limited');
 END IF;
 IF secret ~ '^[a-f0-9]{64}$' THEN
  SELECT x.id INTO current_id FROM hajji_ticket_private.registrations x WHERE x.secret_hash=hajji_ticket_private.hash(secret);
  IF current_id IS NULL THEN
   SELECT x.id INTO current_id FROM hajji_ticket_private.registrations x
   JOIN hajji_ticket_private.links l ON l.registration_id=x.id
   JOIN hajji_ticket_private.sessions s ON s.link_hash=l.token_hash
   WHERE s.secret_hash=hajji_ticket_private.hash(secret) AND NOT l.revoked AND x.status='approved' AND NOT x.access_suspended;
  END IF;
 END IF;
 IF op='group' THEN
  SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=current_id;
  IF r.id IS NULL OR r.access_suspended IS DISTINCT FROM false OR NOT (
   (r.program='affiliate_only' AND r.status='affiliate_only') OR (r.program IN ('hajj','umrah') AND r.status='approved')
  ) THEN RETURN jsonb_build_object('status','denied'); END IF;
  SELECT contest_group_url INTO group_url FROM hajji_ticket_private.referral_settings WHERE id;
  RETURN jsonb_build_object('status','ok','url',CASE WHEN group_url ~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9]{16,64}$' THEN group_url ELSE NULL END);
 END IF;
 IF op='issue' THEN
  SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=current_id FOR UPDATE;
  IF r.id IS NULL OR r.access_suspended IS DISTINCT FROM false OR r.program<>'affiliate_only' OR r.status<>'affiliate_only' OR r.secret_hash IS DISTINCT FROM hajji_ticket_private.hash(secret) THEN RETURN jsonb_build_object('status','denied'); END IF;
  IF NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('contest-magic-member:'||r.id),5,interval '1 hour') THEN RETURN jsonb_build_object('status','limited'); END IF;
  issued=hajji_ticket_private.random_token(); expiration=now()+interval '30 days';
  INSERT INTO hajji_ticket_private.contest_magic_links(registration_id,token_hash,expires_at)
   VALUES(r.id,hajji_ticket_private.hash(issued),expiration)
   ON CONFLICT(registration_id) DO UPDATE SET token_hash=EXCLUDED.token_hash,expires_at=EXCLUDED.expires_at;
  RETURN jsonb_build_object('status','issued','token',issued,'expires_at',expiration);
 END IF;
 IF token IS NULL OR token !~ '^[a-f0-9]{64}$' THEN RETURN jsonb_build_object('status','denied'); END IF;
 SELECT registration_id INTO target_id FROM hajji_ticket_private.contest_magic_links WHERE token_hash=hajji_ticket_private.hash(token) AND expires_at>now();
 IF target_id IS NULL OR (current_id IS NOT NULL AND current_id<>target_id) THEN RETURN jsonb_build_object('status','denied'); END IF;
 SELECT * INTO r FROM hajji_ticket_private.registrations WHERE id=target_id FOR UPDATE;
 IF r.id IS NULL OR r.access_suspended IS DISTINCT FROM false OR r.program<>'affiliate_only' OR r.status<>'affiliate_only' THEN RETURN jsonb_build_object('status','denied'); END IF;
 -- Recheck and consume atomically under the registration lock. A new issue
 -- invalidates the previous link. A redeemed link can never be replayed.
 DELETE FROM hajji_ticket_private.contest_magic_links WHERE registration_id=target_id AND token_hash=hajji_ticket_private.hash(token) AND expires_at>now();
 IF NOT FOUND THEN RETURN jsonb_build_object('status','denied'); END IF;
 issued=hajji_ticket_private.random_token();
 UPDATE hajji_ticket_private.registrations SET secret_hash=hajji_ticket_private.hash(issued) WHERE id=r.id;
 RETURN jsonb_build_object('status','redeemed','secret',issued);
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_access(text,text,text,text,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.autojualan_contest_access(k text,op text,secret text,ip text,token text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$
 SELECT hajji_ticket_private.contest_access(k,op,secret,ip,token)
$fn$;
REVOKE ALL ON FUNCTION public.autojualan_contest_access(text,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.autojualan_contest_access(text,text,text,text,text),hajji_ticket_private.contest_access(text,text,text,text,text) TO anon;
COMMIT;
