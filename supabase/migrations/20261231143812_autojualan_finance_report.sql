-- Read-only business ledger. Do not return customer, account or payout identifiers.
create function hajji_ticket_private.autojualan_finance_report_admin()
returns jsonb language plpgsql stable security definer set search_path = ''
as $report$
declare
  caller uuid := auth.uid();
  result jsonb;
begin
  if caller is null or not exists (
    select from auth.users u where u.id = caller
      and u.raw_app_meta_data->>'manasik_superadmin' = 'true'
  ) then
    raise exception 'Akses superadmin diperlukan.' using errcode = '42501';
  end if;

  -- Match hajji_sales_dashboard_admin and affiliate_wallet. Only paid withdrawals
  -- move cash. Allocation of an earned commission and settlement are distinct.
  with entries as (
    select r.approved as stamp,
      case r.payment_method when 'transfer' then 'transfer' when 'qris' then 'qris' else 'other' end as kind,
      r.amount as amount,
      case when r.referrer_id is not null then coalesce(r.referral_commission,0) else 0 end as referral,
      case when c.upgrade_commission_policy and c.self_base_amount = r.amount
        then coalesce(c.self_commission,0) else 0 end as own
    from hajji_ticket_private.registrations r
    left join hajji_ticket_private.contest_purchases c on c.registration_id = r.id
    where r.status = 'approved' and r.program in ('hajj','umrah') and r.amount >= 1000
    union all
    select coalesce(e.paid_at,w.updated_at), 'payout', w.amount, 0, 0
    from hajji_ticket_private.affiliate_withdrawals w
    left join lateral (
      select min(pe.created_at) as paid_at
      from hajji_ticket_private.affiliate_payout_events pe
      where pe.withdrawal_id = w.id and pe.status = 'paid'
    ) e on true
    where w.status = 'paid'
  )
  select jsonb_build_object(
    'as_of',statement_timestamp(),
    'entries',coalesce(jsonb_agg(to_jsonb(x) order by x.stamp desc, x.kind, x.amount desc),'[]'::jsonb)
  ) into result from entries x;
  return result;
end
$report$;

revoke all on function hajji_ticket_private.autojualan_finance_report_admin() from public, anon, authenticated;
grant execute on function hajji_ticket_private.autojualan_finance_report_admin() to authenticated;

create function public.autojualan_finance_report_admin()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select hajji_ticket_private.autojualan_finance_report_admin() $$;
revoke all on function public.autojualan_finance_report_admin() from public, anon, authenticated;
grant execute on function public.autojualan_finance_report_admin() to authenticated;
