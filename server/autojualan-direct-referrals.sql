-- One row per registration, with independent ownership for each product.
CREATE OR REPLACE FUNCTION hajji_ticket_private.direct_referrals(p_owner text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $fn$
 WITH owned AS (
   SELECT r.id, left(r.name,60) AS name,
          CASE WHEN i.registration_id IS NOT NULL THEN coalesce(e.registered_at,i.created_at) END AS contest_at,
          CASE WHEN r.referrer_id=p_owner AND r.program IN ('hajj','umrah') THEN r.created END AS sale_at,
          r.status,r.access_suspended,r.amount,r.referral_commission
   FROM hajji_ticket_private.registrations r
   LEFT JOIN hajji_ticket_private.contest_invitation_attributions i
     ON i.registration_id=r.id AND i.inviter_id=p_owner
   LEFT JOIN hajji_ticket_private.contest_enrollments e ON e.registration_id=i.registration_id
   WHERE r.id<>p_owner AND (i.registration_id IS NOT NULL OR
     (r.referrer_id=p_owner AND r.program IN ('hajj','umrah')))
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'name',name,
   'contest',(contest_at AT TIME ZONE 'Asia/Jakarta')::date,
   'sale',CASE WHEN sale_at IS NOT NULL THEN jsonb_build_object(
     'date',(sale_at AT TIME ZONE 'Asia/Jakarta')::date,
     'state',CASE WHEN access_suspended THEN 'suspended' ELSE status END,
     'amount',amount,'commission',CASE WHEN status='approved' THEN referral_commission ELSE 0 END
   ) END
 ) ORDER BY greatest(contest_at,sale_at) DESC,id DESC),'[]'::jsonb) FROM owned;
$fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.direct_referrals(text) FROM PUBLIC,anon,authenticated;

-- Keep the existing session checks, payment operations and paid-only tree intact.
DO $patch$
DECLARE
 body text:=pg_get_functiondef('hajji_ticket_private.gateway(text,text,text,text,jsonb)'::regprocedure);
 marker text:=$m$  if op='affiliate-request' then insert into hajji_ticket_private.affiliate_members(registration_id) values(r.id) on conflict do nothing;end if;$m$;
 guard text:=$m$  if r.id is null or (r.status not in ('approved','affiliate_only') and not free_contest) or r.access_suspended then raise exception 'Tiket aktif diperlukan.' using errcode='42501';end if;$m$;
 addition text:=$a$  if op='affiliate' and data->>'view'='direct-network' then
   if r.status<>'approved' and not exists(select 1 from hajji_ticket_private.affiliate_members m
      where m.registration_id=r.id and m.active and m.approved_at is not null) then
    raise exception 'Akses affiliate tidak aktif.' using errcode='42501';
   end if;
   return jsonb_build_object('network',hajji_ticket_private.direct_referrals(r.id));
  end if;
$a$;
BEGIN
 IF strpos(body,addition)>0 THEN RETURN; END IF;
 IF array_length(string_to_array(body,marker),1) IS DISTINCT FROM 2
   OR strpos(body,guard||chr(10)||marker)=0 THEN RAISE EXCEPTION 'Unexpected affiliate gateway version'; END IF;
 EXECUTE replace(body,marker,addition||marker);
END $patch$;
