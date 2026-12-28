-- A superadmin may enter the city in their own identity. No sale, magic
-- link creation, registration update or client-provided member ID.
CREATE TABLE IF NOT EXISTS hajji_ticket_private.admin_city_passes (
 session_id uuid PRIMARY KEY,
 owner_id uuid NOT NULL,
 secret_hash text NOT NULL UNIQUE,
 linked boolean NOT NULL,
 expires_at timestamptz NOT NULL
);
REVOKE ALL ON hajji_ticket_private.admin_city_passes FROM PUBLIC,anon,authenticated;
ALTER TABLE hajji_ticket_private.admin_city_passes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION hajji_ticket_private.admin_member_entry(k text,action text,current_secret text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 uid uuid:=auth.uid();
 sid uuid:=(auth.jwt()->>'session_id')::uuid;
 verified_email text;
 link text;
 member_count integer;
 blocked boolean;
 raw_secret text;
 previous text;
BEGIN
 IF uid IS NULL OR sid IS NULL OR action IS NULL OR action NOT IN ('open','close')
   OR length(k) IS DISTINCT FROM 64 OR NOT EXISTS(
     SELECT 1 FROM hajji_ticket_private.settings c WHERE c.id AND c.gateway_hash=hajji_ticket_private.hash(k)
   ) THEN RAISE EXCEPTION 'Akses ditolak' USING errcode='42501'; END IF;
 SELECT lower(btrim(u.email)) INTO verified_email
 FROM auth.users u JOIN auth.sessions s ON s.user_id=u.id AND s.id=sid
 WHERE u.id=uid AND u.raw_app_meta_data->'manasik_superadmin'='true'::jsonb
   AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
   AND (u.banned_until IS NULL OR u.banned_until<now())
   AND (s.not_after IS NULL OR s.not_after>now());
 IF coalesce(verified_email,'')='' THEN RAISE EXCEPTION 'Akses ditolak' USING errcode='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(sid::text,0));
 SELECT secret_hash INTO previous FROM hajji_ticket_private.admin_city_passes WHERE session_id=sid AND owner_id=uid;
 WITH expired AS (
  DELETE FROM hajji_ticket_private.admin_city_passes WHERE expires_at<=now() OR (session_id=sid AND owner_id=uid)
  RETURNING secret_hash
 ) DELETE FROM hajji_ticket_private.sessions s USING expired e WHERE e.secret_hash=s.secret_hash;
 IF action='close' THEN
  RETURN jsonb_build_object('closed',true,'clear',coalesce(previous=hajji_ticket_private.hash(current_secret),false));
 END IF;

 SELECT count(*),bool_or(r.access_suspended) INTO member_count,blocked
 FROM hajji_ticket_private.registrations r WHERE lower(btrim(r.email))=verified_email;
 IF blocked THEN RAISE EXCEPTION 'Akses dinonaktifkan' USING errcode='42501'; END IF;
 IF member_count=1 THEN
  SELECT l.token_hash INTO link
  FROM hajji_ticket_private.registrations r JOIN hajji_ticket_private.links l ON l.registration_id=r.id
  WHERE lower(btrim(r.email))=verified_email AND NOT l.revoked AND NOT r.access_suspended
   AND r.program IN ('hajj','umrah') AND r.status='approved'
  ORDER BY l.created DESC LIMIT 1 FOR SHARE OF r,l;
 END IF;
 raw_secret:=encode(extensions.gen_random_bytes(32),'hex');
 INSERT INTO hajji_ticket_private.admin_city_passes(session_id,owner_id,secret_hash,linked,expires_at)
 VALUES(sid,uid,hajji_ticket_private.hash(raw_secret),link IS NOT NULL,now()+interval '8 hours');
 IF link IS NOT NULL THEN
  INSERT INTO hajji_ticket_private.sessions(secret_hash,link_hash) VALUES(hajji_ticket_private.hash(raw_secret),link);
 END IF;
 RETURN jsonb_build_object('secret',raw_secret,'access',CASE WHEN link IS NULL THEN 'admin' ELSE 'paid' END);
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.admin_member_entry(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION hajji_ticket_private.admin_member_entry(text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.hajji_admin_member_entry(k text,action text,current_secret text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$
 SELECT hajji_ticket_private.admin_member_entry(k,action,current_secret)
$fn$;
REVOKE ALL ON FUNCTION public.hajji_admin_member_entry(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.hajji_admin_member_entry(text,text,text) TO authenticated;

-- Non-transactional city access for admins with no unique paid registration.
-- A linked account still passes through all ordinary member checks.
CREATE OR REPLACE FUNCTION hajji_ticket_private.admin_city_scope(secret text)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT CASE WHEN a.expires_at<=now() OR u.id IS NULL OR s.id IS NULL THEN 'denied'
             WHEN a.linked THEN 'member' ELSE 'admin' END
 FROM hajji_ticket_private.admin_city_passes a
 LEFT JOIN auth.users u ON u.id=a.owner_id AND u.raw_app_meta_data->'manasik_superadmin'='true'::jsonb
   AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<now())
 LEFT JOIN auth.sessions s ON s.user_id=u.id AND s.id=a.session_id AND (s.not_after IS NULL OR s.not_after>now())
 WHERE a.secret_hash=hajji_ticket_private.hash(secret);
$fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.admin_city_scope(text) FROM PUBLIC,anon,authenticated;

DO $patch$
DECLARE
 body text:=pg_get_functiondef('hajji_ticket_private.gateway(text,text,text,text,jsonb)'::regprocedure);
 marker text:=$m$ cfg.ticket_price:=(hajji_ticket_private.price_schedule_state(cfg.ticket_price)->>'price')::integer;$m$;
 addition text:=$a$ if length(secret)=64 then
  case coalesce(hajji_ticket_private.admin_city_scope(secret),'ordinary')
   when 'denied' then return jsonb_build_object('registration',null);
   when 'admin' then
    if op='get' then return jsonb_build_object('memberAreaAccess','admin','registration',null); end if;
    raise exception 'Akun member pribadi diperlukan.' using errcode='42501';
   else null;
  end case;
 end if;
$a$;
BEGIN
 IF strpos(body,addition)>0 THEN RETURN; END IF;
 IF strpos(body,'cfg.gateway_hash')=0 OR strpos(body,'cfg.gateway_hash')>strpos(body,marker)
    OR array_length(string_to_array(body,marker),1) IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Unexpected gateway version'; END IF;
 EXECUTE replace(body,marker,addition||marker);
END $patch$;
