-- Read-only, superadmin-only affiliate transaction ledger and public promotion URLs.
-- Existing referral settings, wallet, checkout commission snapshot and payout RPCs are unchanged.
CREATE OR REPLACE FUNCTION hajji_ticket_private.affiliate_admin_read(op text,data jsonb)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
 DECLARE
  u uuid:=auth.uid();
  term text;
  status_filter text;
  source_filter text;
  member_filter text;
  page_no integer;
  page_size_value integer;
  result jsonb;
 BEGIN
  IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=u AND raw_app_meta_data->>'manasik_superadmin'='true') THEN
   RAISE EXCEPTION 'Akses superadmin diperlukan.' USING errcode='42501';
  END IF;
  IF op IS NULL OR op NOT IN ('transactions','links') OR jsonb_typeof(data) IS DISTINCT FROM 'object' OR octet_length(data::text)>1500 THEN
   RAISE EXCEPTION 'Permintaan data afiliasi tidak valid.';
  END IF;
  IF op='links' THEN
   IF data<>'{}'::jsonb THEN RAISE EXCEPTION 'Permintaan link afiliasi tidak valid.'; END IF;
   -- Effective codes follow the member dashboard's fallback to registration ID.
   -- Custom codes must actually belong to the member via affiliate_aliases.
   -- Return public promotional URLs only: never private account activation links.
   WITH profiles AS (
    SELECT
     r.id,r.access_suspended,m.active,m.approved_at,
     CASE WHEN r.program IN ('hajj','umrah') AND r.status='approved' THEN 'paid'
      WHEN r.program='affiliate_only' AND r.status='affiliate_only' OR
       r.program IN ('hajj','umrah') AND r.status IN ('pending','reported') AND EXISTS(SELECT 1 FROM hajji_ticket_private.contest_enrollments ce WHERE ce.registration_id=r.id)
      THEN 'contest' ELSE NULL END AS affiliate_type,
     coalesce(nullif(upper(trim(m.code)),''),r.id) AS sales_code,
     coalesce(nullif(upper(trim(m.coupon_code)),''),nullif(upper(trim(m.code)),''),r.id) AS coupon_code,
     m.parent_coupon_code,
     coalesce(cfg.enabled,false) AS program_enabled,
     coalesce(m.active AND m.approved_at IS NOT NULL AND hajji_ticket_private.affiliate_referral_eligible(r.id)
      AND (NOT hajji_ticket_private.contest_free_access(r.id) OR cfg.free_commission_percent IS NOT NULL),false) AS eligible,
     coalesce(parent.enabled,false) AS parent_enabled
    FROM hajji_ticket_private.affiliate_members m
    JOIN hajji_ticket_private.registrations r ON r.id=m.registration_id
    LEFT JOIN hajji_ticket_private.referral_settings cfg ON cfg.id
    LEFT JOIN hajji_ticket_private.promo_coupons parent ON parent.code=m.parent_coupon_code
   ), validated AS (
    SELECT p.*,
     (p.sales_code ~ '^[A-Z0-9][A-Z0-9-]{2,29}$' AND p.sales_code<>'50JUTA' AND
      (p.sales_code=p.id OR EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_aliases a WHERE a.code=p.sales_code AND a.registration_id=p.id))) AS sales_owned,
     CASE WHEN p.sales_code ~ '^[A-Z0-9][A-Z0-9-]{2,29}$' AND p.sales_code<>'50JUTA' AND
      EXISTS(SELECT 1 FROM hajji_ticket_private.affiliate_aliases a WHERE a.code=p.sales_code AND a.registration_id=p.id)
      THEN p.sales_code ELSE p.id END AS contest_code
    FROM profiles p
   )
   SELECT jsonb_build_object('links',coalesce(jsonb_agg(jsonb_build_object(
    'id',v.id,'affiliate_type',v.affiliate_type,'affiliate_code',v.sales_code,'coupon_code',v.coupon_code,'parent_coupon_code',v.parent_coupon_code,
    'active',v.active,'eligible',v.eligible,'access_suspended',v.access_suspended,
    'sales_link',CASE WHEN v.sales_owned THEN CASE WHEN v.sales_code LIKE 'HJ-%' THEN 'https://autojualan.biz.id/?ref='||v.sales_code
       ELSE 'https://autojualan.biz.id/'||lower(v.sales_code) END ELSE NULL END,
    'contest_link',CASE WHEN v.contest_code ~ '^[A-Z0-9][A-Z0-9-]{2,29}$' THEN 'https://autojualan.biz.id/50juta/'||v.contest_code ELSE NULL END,
    'sales_ready',coalesce(v.sales_owned AND v.eligible AND v.program_enabled AND v.parent_enabled
       AND hajji_ticket_private.affiliate_owner(v.sales_code)=v.id
       AND NOT EXISTS(SELECT 1 FROM hajji_ticket_private.promo_coupons pc WHERE pc.code=v.sales_code),false),
    'coupon_ready',coalesce(v.eligible AND v.program_enabled AND v.parent_enabled
       AND hajji_ticket_private.affiliate_owner(v.coupon_code)=v.id
       AND NOT EXISTS(SELECT 1 FROM hajji_ticket_private.promo_coupons pc WHERE pc.code=v.coupon_code),false),
    'contest_ready',coalesce(v.eligible AND v.program_enabled AND hajji_ticket_private.affiliate_owner(v.contest_code)=v.id,false)
    ) ORDER BY v.id),'[]'::jsonb))
   INTO result FROM validated v;
   RETURN result;
  END IF;

  IF EXISTS(SELECT 1 FROM jsonb_object_keys(data) AS x(key) WHERE x.key NOT IN ('search','status','attribution','affiliate_id','page','page_size')) THEN
   RAISE EXCEPTION 'Filter transaksi tidak valid.';
  END IF;
  IF (data ? 'search' AND jsonb_typeof(data->'search') IS DISTINCT FROM 'string') OR length(coalesce(data->>'search',''))>120 OR
   (data ? 'status' AND jsonb_typeof(data->'status') IS DISTINCT FROM 'string') OR
   (data ? 'attribution' AND jsonb_typeof(data->'attribution') IS DISTINCT FROM 'string') OR
   (data ? 'affiliate_id' AND jsonb_typeof(data->'affiliate_id') IS DISTINCT FROM 'string') OR
   (data ? 'page' AND (jsonb_typeof(data->'page') IS DISTINCT FROM 'number' OR coalesce(data->>'page','') !~ '^[0-9]{1,5}$')) OR
   (data ? 'page_size' AND (jsonb_typeof(data->'page_size') IS DISTINCT FROM 'number' OR coalesce(data->>'page_size','') !~ '^[0-9]{1,3}$')) THEN
   RAISE EXCEPTION 'Filter transaksi tidak valid.';
  END IF;
  term:=lower(trim(coalesce(data->>'search','')));
  status_filter:=coalesce(data->>'status','all');
  source_filter:=coalesce(data->>'attribution','all');
  member_filter:=nullif(upper(trim(coalesce(data->>'affiliate_id',''))),'');
  page_no:=coalesce((data->>'page')::integer,0);
  page_size_value:=coalesce((data->>'page_size')::integer,25);
  IF status_filter NOT IN ('all','pending','reported','approved') OR source_filter NOT IN ('all','affiliate','organic') OR
   (member_filter IS NOT NULL AND member_filter !~ '^HJ-[A-F0-9]{12}$') OR page_no NOT BETWEEN 0 AND 10000 OR page_size_value NOT BETWEEN 1 AND 100 THEN
   RAISE EXCEPTION 'Filter transaksi tidak valid.';
  END IF;

  -- Attribution and commission are the persisted checkout snapshot. Current
  -- affiliate codes are supplementary profile metadata, not historical codes.
  -- Pending/reported records may have a potential commission but are NOT earned.
  -- Free contest enrollments are not member purchase transactions.
  WITH matches AS (
   SELECT r.id,r.name,r.email,r.phone,r.program,r.status,r.amount,r.discount,r.created,r.approved,
    r.referrer_id,owner_row.name AS referrer_name,am.code AS affiliate_code,am.coupon_code AS affiliate_coupon_code,
    r.coupon_code,r.payment_method,r.referral_commission,
    CASE WHEN r.referrer_id IS NOT NULL AND r.status='approved' AND r.amount>=1000 THEN r.referral_commission ELSE 0 END AS commission_earned,
    CASE WHEN r.referrer_id IS NOT NULL AND r.status IN ('pending','reported') AND r.amount>=1000 THEN r.referral_commission ELSE 0 END AS commission_pending
   FROM hajji_ticket_private.registrations r
   LEFT JOIN hajji_ticket_private.registrations owner_row ON owner_row.id=r.referrer_id
   LEFT JOIN hajji_ticket_private.affiliate_members am ON am.registration_id=r.referrer_id
   WHERE r.program IN ('hajj','umrah') AND r.status IN ('pending','reported','approved') AND r.amount>=1000
    AND (status_filter='all' OR r.status=status_filter)
    AND (source_filter='all' OR (source_filter='affiliate' AND r.referrer_id IS NOT NULL) OR (source_filter='organic' AND r.referrer_id IS NULL))
    AND (member_filter IS NULL OR r.referrer_id=member_filter)
    AND (term='' OR strpos(lower(concat_ws(' ',r.id,r.name,r.email,r.phone,r.coupon_code,r.referrer_id,owner_row.name,am.code,am.coupon_code)),term)>0 OR
      (term ~ '^[+0-9[:space:]()-]+$' AND length(hajji_ticket_private.normalize_phone(term))>=3 AND
       strpos(hajji_ticket_private.normalize_phone(r.phone),hajji_ticket_private.normalize_phone(term))>0))
  )
  SELECT jsonb_build_object(
   'rows',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.created DESC,p.id DESC),'[]'::jsonb)
    FROM (SELECT * FROM matches ORDER BY created DESC,id DESC OFFSET page_no*page_size_value LIMIT page_size_value)p),
   'total',count(*),'page',page_no,'page_size',page_size_value,
   'summary',jsonb_build_object(
    'registrations',count(*),
    'attributed',count(*) FILTER(WHERE referrer_id IS NOT NULL),
    'approved_count',count(*) FILTER(WHERE status='approved'),
    'approved_amount',coalesce(sum(amount) FILTER(WHERE status='approved'),0),
    'attributed_approved_count',count(*) FILTER(WHERE status='approved' AND referrer_id IS NOT NULL),
    'earned_commission',coalesce(sum(commission_earned),0),
    'potential_commission',coalesce(sum(commission_pending),0)))
  INTO result FROM matches;
  RETURN result;
 END $fn$;

CREATE OR REPLACE FUNCTION public.autojualan_affiliate_admin_read(op text,data jsonb)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT hajji_ticket_private.affiliate_admin_read(op,data) $fn$;
REVOKE ALL ON FUNCTION hajji_ticket_private.affiliate_admin_read(text,jsonb),public.autojualan_affiliate_admin_read(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION hajji_ticket_private.affiliate_admin_read(text,jsonb),public.autojualan_affiliate_admin_read(text,jsonb) TO authenticated;
NOTIFY pgrst, 'reload schema';
