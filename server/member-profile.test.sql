-- Isolated synthetic database only. The real gateway remains unchanged.
BEGIN;
DO $tests$
DECLARE
  rid text := 'HJ-123ABC456DEF';
  auth_data jsonb := '{"registration":{"id":"HJ-123ABC456DEF","name":"Test Member","status":"approved","program":"hajj","access_suspended":false},"memberAreaAccess":"paid"}';
  free jsonb := '{"registration":{"id":"HJ-123ABC456DEF","name":"Test Member","status":"affiliate_only","program":"affiliate_only","access_suspended":false},"memberAreaAccess":"affiliate_only"}';
  pending jsonb := '{"registration":{"id":"HJ-123ABC456DEF","name":"Test Member","status":"pending","program":"umrah","access_suspended":false},"memberAreaAccess":"affiliate_only","contestRegistration":{"product":"contest_50juta","status":"registered"}}';
  draft jsonb := '{"display_name":"Rina","city":"Solo","contact_phone":"081234567890","contact_email":"rina@example.test"}';
  p jsonb; q jsonb; other jsonb;
BEGIN
  IF has_table_privilege('anon','hajji_ticket_private.member_profiles','SELECT') OR
     has_table_privilege('authenticated','hajji_ticket_private.member_profiles','UPDATE') OR
     has_function_privilege('anon','hajji_ticket_private.profile_for_session(jsonb,jsonb)','EXECUTE')
     THEN RAISE EXCEPTION 'excess privilege'; END IF;
  INSERT INTO hajji_ticket_private.registrations(id,secret_hash,name,phone,program,avatar,status,amount)
    VALUES(rid,md5(rid),'Test Member','628000000000001','hajj','male','approved',100000);
  FOREACH other IN ARRAY ARRAY['{}'::jsonb,pending-'contestRegistration',jsonb_set(auth_data,'{registration,access_suspended}','true'),auth_data-'memberAreaAccess'] LOOP
    IF hajji_ticket_private.profile_for_session(other,'{}')->>'status' IS DISTINCT FROM 'denied' THEN RAISE EXCEPTION 'unauthorized'; END IF;
  END LOOP;
  p:=hajji_ticket_private.profile_for_session(free,'{}')->'profile';
  IF p->>'display_name' IS DISTINCT FROM 'Test Member' OR EXISTS(SELECT FROM hajji_ticket_private.member_profiles WHERE registration_id=rid) THEN RAISE EXCEPTION 'unexpected initial state'; END IF;
  draft:=draft||jsonb_build_object('version',p->>'version');
  FOREACH other IN ARRAY ARRAY['{"id":"HJ-012345678900"}'::jsonb,'{"contact_email":"a@b"}','{"city":null}','{"contact_phone":"123"}','{"display_name":"<bad>"}'] LOOP
    IF hajji_ticket_private.profile_for_session(free,draft||other)->>'status' IS DISTINCT FROM 'invalid' THEN RAISE EXCEPTION 'input accepted'; END IF;
  END LOOP;
  q:=hajji_ticket_private.profile_for_session(free,draft)->'profile';
  IF q->>'city' IS DISTINCT FROM 'Solo' OR q->>'version'=p->>'version' THEN RAISE EXCEPTION 'save failed'; END IF;
  IF hajji_ticket_private.profile_for_session(pending,'{}')->'profile' IS DISTINCT FROM q THEN RAISE EXCEPTION 'upgrade lost profile'; END IF;
  IF hajji_ticket_private.profile_for_session(auth_data,draft)->>'status' IS DISTINCT FROM 'conflict' THEN RAISE EXCEPTION 'stale version'; END IF;
  draft:=(q-'id')||'{"city":"Jakarta"}';
  other:=jsonb_set(auth_data,'{registration,id}','"HJ-012345678900"');
  IF hajji_ticket_private.profile_for_session(other,draft)->>'status' IS DISTINCT FROM 'conflict' THEN RAISE EXCEPTION 'cross account'; END IF;
  IF hajji_ticket_private.profile_for_session(auth_data,draft)->'profile'->>'city' IS DISTINCT FROM 'Jakarta' OR
     (SELECT name FROM hajji_ticket_private.registrations WHERE id=rid) IS DISTINCT FROM 'Test Member' THEN RAISE EXCEPTION 'edit failed'; END IF;
END $tests$;
ROLLBACK;
