-- The overview returns settings and counts only. No member, credential, link or bank details.
create function hajji_ticket_private.autojualan_settings_summary_admin()
returns jsonb language plpgsql stable security definer set search_path = ''
as $summary$
declare caller uuid := auth.uid();
begin
  if caller is null or not exists (
    select from auth.users u where u.id = caller
      and u.raw_app_meta_data->>'manasik_superadmin' = 'true'
  ) then
    raise exception 'Akses superadmin diperlukan.' using errcode = '42501';
  end if;
  return (
  select jsonb_build_object(
    'price', hajji_ticket_private.price_schedule_state(s.ticket_price)->'price',
    'minutes', s.checkout_minutes,
    'coupons', (select count(*) from hajji_ticket_private.promo_coupons where enabled),
    'transfer', s.enabled,
    'qris', case when not q.enabled then 'off' when q.test_mode then 'test' else 'live' end,
    'member_group', coalesce(length(trim(s.whatsapp_group_url)) > 0,false),
    'contest_group', coalesce(length(trim(r.contest_group_url)) > 0,false),
    'affiliate', r.enabled, 'paid_rate', r.commission_percent, 'free_rate', r.free_commission_percent,
    'payout', r.payout_enabled, 'minimum', r.payout_minimum,
    'automatic', a.auto_enabled, 'planner', a.planner_enabled,
    'proofs', (select count(*) from public.hajji_social_proof where published and consent)
  )
  from hajji_ticket_private.settings s
  join hajji_ticket_private.referral_settings r on r.id
  join hajji_ticket_private.qris_config q on q.id
  join hajji_ticket_private.autojualan_settings a on a.id
  where s.id
  );
end;
$summary$;

revoke all on function hajji_ticket_private.autojualan_settings_summary_admin() from public, anon, authenticated;
grant execute on function hajji_ticket_private.autojualan_settings_summary_admin() to authenticated;

create function public.autojualan_settings_summary_admin()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select hajji_ticket_private.autojualan_settings_summary_admin() $$;
revoke all on function public.autojualan_settings_summary_admin() from public, anon, authenticated;
grant execute on function public.autojualan_settings_summary_admin() to authenticated;
