-- Additive, one private profile per existing registration. Login, checkout and payouts
-- continue to use the original verified identity. Reading does not create any rows.
CREATE TABLE hajji_ticket_private.member_profiles (
  registration_id text PRIMARY KEY REFERENCES hajji_ticket_private.registrations(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 2 AND 60),
  city text NOT NULL CHECK (length(city) <= 60),
  contact_email text NOT NULL CHECK (length(contact_email) <= 150),
  contact_phone text NOT NULL CHECK (length(contact_phone) <= 16),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE hajji_ticket_private.member_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE hajji_ticket_private.member_profiles FROM PUBLIC, anon, authenticated;

-- Only the gateway wrapper below can provide the identity. This helper has no public grant.
CREATE FUNCTION hajji_ticket_private.profile_for_session(auth_data jsonb, data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE
  r jsonb := auth_data->'registration';
  rid text := r->>'id';
  rec hajji_ticket_private.member_profiles;
  name_in text := btrim(data->>'display_name');
  city_in text := btrim(data->>'city');
  email_in text := btrim(data->>'contact_email');
  phone_in text := btrim(data->>'contact_phone');
  initial_version text := hajji_ticket_private.hash('new-profile:'||rid);
BEGIN
  IF coalesce(rid,'') !~ '^HJ-[A-F0-9]{12}$' OR r->'access_suspended' IS DISTINCT FROM 'false'::jsonb
    OR ( (auth_data->>'memberAreaAccess'='paid' AND r->>'status'='approved' AND r->>'program' IN ('hajj','umrah'))
      OR (auth_data->>'memberAreaAccess'='affiliate_only' AND (
        (r->>'program'='affiliate_only' AND r->>'status'='affiliate_only') OR
        (r->>'program' IN ('hajj','umrah') AND r->>'status' IN ('pending','reported')
          AND auth_data->'contestRegistration' @> '{"status":"registered","product":"contest_50juta"}'::jsonb)
      ))) IS NOT TRUE THEN RETURN '{"status":"denied"}'; END IF;
  IF data = '{}'::jsonb THEN
    SELECT * INTO rec FROM hajji_ticket_private.member_profiles WHERE registration_id=rid;
  ELSE
    IF jsonb_typeof(data) IS DISTINCT FROM 'object'
      OR NOT (data ?& ARRAY['display_name','city','contact_email','contact_phone','version'])
      OR (data - ARRAY['display_name','city','contact_email','contact_phone','version']) <> '{}'::jsonb
      OR EXISTS (SELECT FROM jsonb_each(data) WHERE jsonb_typeof(value)<>'string')
      OR length(name_in) NOT BETWEEN 2 AND 60 OR length(city_in)>60
      OR (name_in||city_in) ~ '[[:cntrl:]<>]'
      OR length(email_in)>150 OR (email_in<>'' AND email_in !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+[.][^[:space:]@<>]+$')
      OR (phone_in<>'' AND phone_in !~ '^([+]?62|0)8[0-9]{7,12}$')
    THEN RETURN '{"status":"invalid"}'; END IF;
    -- Recheck ownership and revision in the write itself, even for two simultaneous first saves.
    IF data->>'version'=initial_version THEN
      INSERT INTO hajji_ticket_private.member_profiles(registration_id,display_name,city,contact_email,contact_phone)
      VALUES(rid,name_in,city_in,email_in,phone_in) ON CONFLICT DO NOTHING RETURNING * INTO rec;
    ELSE
      UPDATE hajji_ticket_private.member_profiles SET display_name=name_in, city=city_in,
        contact_email=email_in,contact_phone=phone_in,revision=gen_random_uuid(),updated_at=clock_timestamp()
      WHERE registration_id=rid AND revision::text=data->>'version' RETURNING * INTO rec;
    END IF;
    IF rec.registration_id IS NULL THEN RETURN '{"status":"conflict"}'; END IF;
  END IF;
  RETURN jsonb_build_object('status','ok','profile',jsonb_build_object(
    'id',rid,'display_name',coalesce(rec.display_name,r->>'name',''),
    'city',coalesce(rec.city,''),'contact_email',coalesce(rec.contact_email,''),
    'contact_phone',coalesce(rec.contact_phone,''),'version',coalesce(rec.revision::text,initial_version)));
END $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.profile_for_session(jsonb,jsonb) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION hajji_ticket_private.member_profile(k text, secret text, ip text, data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE session_data jsonb;
BEGIN
  IF coalesce(secret,'') !~ '^[a-f0-9]{64}$' OR data IS NULL OR jsonb_typeof(data)<>'object'
    OR length(data::text)>4096 THEN RETURN '{"status":"denied"}'; END IF;
  session_data := hajji_ticket_private.gateway(k,'get',secret,ip,'{}'::jsonb);
  RETURN hajji_ticket_private.profile_for_session(session_data,data);
END $fn$;
CREATE FUNCTION public.autojualan_member_profile(k text,secret text,ip text,data jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$
  SELECT hajji_ticket_private.member_profile(k,secret,ip,data)
$fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.member_profile(text,text,text,jsonb),
  public.autojualan_member_profile(text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION hajji_ticket_private.member_profile(text,text,text,jsonb),
  public.autojualan_member_profile(text,text,text,jsonb) TO anon;
NOTIFY pgrst,'reload schema';
