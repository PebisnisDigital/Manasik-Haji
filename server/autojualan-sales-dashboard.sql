-- Read-only admin sales/marketing analytics. Does not modify registrations,
-- commissions, prices, KULWA attribution, access, or publication schedules.
create or replace function public.hajji_sales_dashboard_admin(p_days integer default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  uid uuid := auth.uid();
  ts timestamptz := statement_timestamp();
  start_ts timestamptz;
  result jsonb;
begin
  -- Same fresh server-side account authority as the existing ticket admin RPC.
  if uid is null or not exists (
    select 1 from auth.users u
    where u.id=uid and u.raw_app_meta_data->>'manasik_superadmin'='true'
  ) then
    raise exception 'Akses superadmin diperlukan.' using errcode='42501';
  end if;
  if p_days is null or p_days not in (1,7,30) then
    raise exception 'Periode harus 1, 7, atau 30 hari.' using errcode='22023';
  end if;
  -- Calendar dates including today's partial day, not rolling 24h/168h intervals.
  start_ts := (((ts at time zone 'Asia/Jakarta')::date - (p_days-1))::timestamp at time zone 'Asia/Jakarta');

  with registrations as (
    select count(*) filter (where r.created>=start_ts and r.created<=ts) as registrations,
      count(*) filter (where r.created>=start_ts and r.created<=ts and r.status='approved') as cohort_paid,
      count(*) filter (where r.status='approved' and r.approved>=start_ts and r.approved<=ts) as approvals,
      coalesce(sum(r.amount) filter (where r.status='approved' and r.approved>=start_ts and r.approved<=ts),0) as gross,
      count(*) filter (where r.status='approved' and r.approved>=start_ts and r.approved<=ts and r.referrer_id is not null) as affiliate_approvals,
      count(distinct r.referrer_id) filter (where r.status='approved' and r.approved>=start_ts and r.approved<=ts) as selling_affiliates,
      count(*) filter (where r.status='pending' and not r.access_suspended and r.created>=ts-interval '24 hours' and r.created<=ts) as pending_recent,
      count(*) filter (where r.status='pending' and not r.access_suspended and r.created<ts-interval '24 hours') as pending_older,
      coalesce(sum(r.amount) filter (where r.status='pending' and not r.access_suspended),0) as pending_amount,
      count(*) filter (where r.status='reported' and not r.access_suspended) as reported
    from hajji_ticket_private.registrations r
  ), leads as (
    select count(*) as leads,
      count(*) filter (where r.id is not null) as linked,
      count(*) filter (where r.status='approved') as linked_paid,
      count(*) filter (where r.id is null and l.affiliate_contact_consent_at is not null) as unlinked_affiliate_consent
    from hajji_ticket_private.kulwa_leads l
    left join hajji_ticket_private.registrations r on r.id=l.converted_registration_id
    where l.created_at>=start_ts and l.created_at<=ts
  ), traffic as (
    select count(*) as visits,
      count(*) filter (where v.channel='game') as registration_visits,
      count(*) filter (where v.channel='kulwa') as kulwa_visits,
      count(distinct v.affiliate_id) as affiliate_links
    from hajji_ticket_private.affiliate_visits v
    where v.created_at>=start_ts and v.created_at<=ts
  ), publication as (
    select count(*) filter (where q.delivery_state='published') as published,
      count(*) filter (where q.delivery_state='failed') as failed,
      count(*) filter (where q.delivery_state='uncertain') as uncertain,
      count(*) filter (where q.delivery_state='cancelled') as cancelled,
      count(*) filter (where q.delivery_state='published' and q.platform='threads') as threads_published,
      count(*) filter (where q.delivery_state='failed' and q.platform='threads') as threads_failed,
      count(*) filter (where q.delivery_state='published' and q.platform='whatsapp') as whatsapp_published,
      count(*) filter (where q.delivery_state='failed' and q.platform='whatsapp') as whatsapp_failed
    from hajji_ticket_private.autojualan_plan q
    where q.schedule_at>=start_ts and q.schedule_at<=ts
  ), affiliate as (
    select count(*) as active_affiliates
    from hajji_ticket_private.affiliate_members a
    join hajji_ticket_private.registrations r on r.id=a.registration_id
    where a.active and a.approved_at is not null and r.status='approved' and not r.access_suspended
  )
  select jsonb_build_object('days',p_days,'as_of',ts,'start_at',start_ts,
    'sales',to_jsonb(s),'kulwa',to_jsonb(k),'traffic',to_jsonb(t),
    'publication',to_jsonb(p),'affiliate',to_jsonb(a))
  into result from registrations s, leads k, traffic t, publication p, affiliate a;
  return result;
end;
$function$;

-- This RPC exposes only aggregates, to signed-in callers with the guarded role.
-- No new table or exposed view is created and no RLS policy is changed.
revoke all on function public.hajji_sales_dashboard_admin(integer) from public, anon, authenticated;
grant execute on function public.hajji_sales_dashboard_admin(integer) to authenticated;

-- Read-only post-deployment checks for the operator:
-- SELECT proconfig, prosecdef, provolatile FROM pg_proc WHERE oid='public.hajji_sales_dashboard_admin(integer)'::regprocedure;
-- SELECT has_function_privilege('anon','public.hajji_sales_dashboard_admin(integer)','execute'),
--        has_function_privilege('authenticated','public.hajji_sales_dashboard_admin(integer)','execute');
-- Call via the existing authenticated admin client, with a real authorized
-- session only: {"p_days":7}. Expected JSON groups: sales, kulwa, traffic,
-- publication and affiliate. Never impersonate a user or change their claims.
