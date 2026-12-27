-- Member > Autojualan excludes unconverted KULWA leads before counts and paging.
-- Only scoped requests opt in. Archive, CRM due lists and older clients are unchanged.
DO $patch$
DECLARE
 target regprocedure;
 definition text;
 leads text:=$m$where not exists(select 1 from hajji_ticket_private.registrations gr where gr.id=l.converted_registration_id)$m$;
 scoped text:=$m$where (data->>'product') is distinct from 'autojualan' and not exists(select 1 from hajji_ticket_private.registrations gr where gr.id=l.converted_registration_id)$m$;
 base_query text:=$m$jsonb_build_object('offset',0,'status','approved','search',query)$m$;
 scoped_base text:=$m$jsonb_build_object('offset',0,'status','approved','search',query,'product',data->>'product')$m$;
BEGIN
 FOREACH target IN ARRAY ARRAY[
  'hajji_ticket_private.admin(text,jsonb)'::regprocedure,
  'hajji_ticket_private.admin_crm(text,jsonb)'::regprocedure
 ] LOOP
  definition:=pg_get_functiondef(target);
  IF strpos(definition,scoped)=0 THEN
   IF array_length(string_to_array(definition,leads),1) IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'Unexpected member list in %',target;
   END IF;
   definition:=replace(definition,leads,scoped);
  END IF;
  IF target='hajji_ticket_private.admin_crm(text,jsonb)'::regprocedure AND strpos(definition,scoped_base)=0 THEN
   IF array_length(string_to_array(definition,base_query),1) IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'Unexpected member summary query';
   END IF;
   definition:=replace(definition,base_query,scoped_base);
  END IF;
  EXECUTE definition;
 END LOOP;
END $patch$;
