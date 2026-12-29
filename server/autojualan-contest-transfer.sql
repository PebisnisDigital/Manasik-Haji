-- Transfer access from a signed-in contest browser. A single outstanding
-- disposable credential per anchor, invalidated along with the source.
BEGIN;
CREATE TABLE hajji_ticket_private.contest_browser_transfers (
 link_hash text PRIMARY KEY REFERENCES hajji_ticket_private.contest_admin_magic_links(token_hash) ON DELETE CASCADE,
 token_hash text NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL
);
ALTER TABLE hajji_ticket_private.contest_browser_transfers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.contest_browser_transfers FROM PUBLIC,anon,authenticated;

CREATE FUNCTION hajji_ticket_private.contest_browser_transfer(k text,ip text,secret text,token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE anchor text; raw_key text; rid text; until_at timestamptz; current_info jsonb;
BEGIN
 IF k IS NULL OR length(k)<>64 OR NOT EXISTS (
  SELECT FROM hajji_ticket_private.settings WHERE id AND gateway_hash=hajji_ticket_private.hash(k)
 ) THEN RAISE EXCEPTION 'Layanan tidak tersedia.' USING ERRCODE='42501'; END IF;
 IF NOT hajji_ticket_private.affiliate_rate(hajji_ticket_private.hash('transfer:'||left(coalesce(ip,'unknown'),128)),20,interval '15 minutes')
 THEN RETURN jsonb_build_object('status','limited'); END IF;
 IF token IS NULL THEN
  IF coalesce(secret,'') !~ '^[a-f0-9]{64}$' THEN RETURN '{"status":"denied"}'; END IF;
  SELECT s.link_hash,s.expires_at INTO anchor,until_at FROM hajji_ticket_private.contest_admin_magic_sessions s
   WHERE s.secret_hash=hajji_ticket_private.hash(secret) AND s.expires_at>now();
 ELSE
  IF token !~ '^[a-f0-9]{64}$' THEN RETURN '{"status":"denied"}'; END IF;
  IF coalesce(secret,'')<>'' THEN
   current_info:=hajji_ticket_private.gateway(k,'get',secret,ip,'{}'::jsonb);
   IF current_info->'registration' IS DISTINCT FROM 'null'::jsonb OR current_info->>'memberAreaAccess' IS NOT NULL
    THEN RETURN '{"status":"signed_in"}'; END IF;
  END IF;
  SELECT t.link_hash INTO anchor FROM hajji_ticket_private.contest_browser_transfers t
   WHERE t.token_hash=hajji_ticket_private.hash(token) AND t.expires_at>now();
 END IF;
 IF anchor IS NULL THEN RETURN '{"status":"denied"}'; END IF;

 SELECT registration_id INTO rid FROM hajji_ticket_private.contest_admin_magic_links WHERE token_hash=anchor;
 PERFORM 1 FROM hajji_ticket_private.registrations r
  JOIN hajji_ticket_private.affiliate_members m ON m.registration_id=r.id
  WHERE r.id=rid AND r.status='affiliate_only' AND r.program='affiliate_only' AND r.amount=0
   AND NOT r.access_suspended AND m.active AND m.approved_at IS NOT NULL
   AND EXISTS (SELECT FROM hajji_ticket_private.contest_enrollments e WHERE e.registration_id=r.id)
  FOR UPDATE OF r,m;
 IF NOT FOUND THEN RETURN '{"status":"denied"}'; END IF;
 PERFORM 1 FROM hajji_ticket_private.contest_admin_magic_links
  WHERE token_hash=anchor AND registration_id=rid AND NOT revoked FOR UPDATE;
 IF NOT FOUND THEN RETURN '{"status":"denied"}'; END IF;

 raw_key:=hajji_ticket_private.random_token();
 IF token IS NULL THEN
  INSERT INTO hajji_ticket_private.contest_browser_transfers(link_hash,token_hash,expires_at)
   VALUES(anchor,hajji_ticket_private.hash(raw_key),least(until_at,now()+interval '15 minutes'))
   ON CONFLICT(link_hash) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at;
  RETURN jsonb_build_object('status','issued','token',raw_key);
 END IF;
 DELETE FROM hajji_ticket_private.contest_browser_transfers t WHERE t.link_hash=anchor
  AND t.token_hash=hajji_ticket_private.hash(token) AND t.expires_at>clock_timestamp();
 IF NOT FOUND THEN RETURN '{"status":"denied"}'; END IF;
 INSERT INTO hajji_ticket_private.contest_admin_magic_sessions(secret_hash,link_hash)
  VALUES(hajji_ticket_private.hash(raw_key),anchor);
 RETURN jsonb_build_object('status','accepted','secret',raw_key);
END $fn$;
CREATE FUNCTION public.autojualan_contest_browser_transfer(k text,ip text,secret text,token text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$
 SELECT hajji_ticket_private.contest_browser_transfer(k,ip,secret,token)
$fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.contest_browser_transfer(text,text,text,text),
 public.autojualan_contest_browser_transfer(text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION hajji_ticket_private.contest_browser_transfer(text,text,text,text),
 public.autojualan_contest_browser_transfer(text,text,text,text) TO anon;
NOTIFY pgrst,'reload schema';
COMMIT;
