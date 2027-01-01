-- Contact details for follow-up are limited to the authenticated direct affiliate's unpaid prospects.
-- Existing gateway obtains p_owner from the member session, never from request data.
CREATE OR REPLACE FUNCTION hajji_ticket_private.direct_referrals(p_owner text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $fn$
 WITH can_contact AS (
   SELECT hajji_ticket_private.affiliate_referral_eligible(p_owner)
      AND EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_members m
       WHERE m.registration_id=p_owner AND m.active AND m.approved_at IS NOT NULL)
      AND EXISTS(SELECT 1 FROM hajji_ticket_private.referral_settings s WHERE s.id AND s.enabled) AS allowed
 ), owned AS (
   SELECT r.id, left(r.name,60) AS name,
          CASE WHEN i.registration_id IS NOT NULL THEN coalesce(e.registered_at,i.created_at) END AS contest_at,
          CASE WHEN r.referrer_id=p_owner AND r.program IN ('hajj','umrah') THEN r.created END AS sale_at,
          r.status,r.access_suspended,r.amount,r.referral_commission,r.checkout_expires_at,
          CASE WHEN c.allowed AND NOT coalesce(r.access_suspended,false) AND (
            (r.referrer_id=p_owner AND r.program IN ('hajj','umrah') AND r.status='pending')
            OR (i.registration_id IS NOT NULL AND r.program='affiliate_only' AND r.status='affiliate_only' AND r.amount=0)
          ) THEN jsonb_build_object(
            'email',CASE WHEN length(trim(r.email)) BETWEEN 3 AND 150
                 AND trim(r.email)~'^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN trim(r.email) END,
            'phone',CASE WHEN normalized.phone~'^628[0-9]{7,12}$' THEN normalized.phone END
          ) END AS contact
   FROM hajji_ticket_private.registrations r
   CROSS JOIN can_contact c
   CROSS JOIN LATERAL (SELECT regexp_replace(regexp_replace(r.phone,'[^0-9]','','g'),'^0','62') AS phone) normalized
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
     'checkout_expired',coalesce(status='pending' AND NOT coalesce(access_suspended,false) AND checkout_expires_at <= now(),false),
     'amount',amount,'commission',CASE WHEN status='approved' THEN referral_commission ELSE 0 END
   ) END,
   'contact',contact
 ) ORDER BY greatest(contest_at,sale_at) DESC,id DESC),'[]'::jsonb) FROM owned;
$fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.direct_referrals(text) FROM PUBLIC,anon,authenticated;
