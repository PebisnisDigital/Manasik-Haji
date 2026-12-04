-- Optional LP3 instrumentation. Apply in a separate environment before enabling LP3_FUNNEL_ENABLED.
-- Existing checkout, payment methods, and their tables keep their current write paths.
begin;

create table if not exists hajji_ticket_private.lp3_events (
  visit uuid not null,
  event text not null,
  variant text not null default '',
  occurred_at timestamptz not null default now(),
  device text,
  source text,
  medium text,
  campaign text,
  referral_key text,
  primary key (visit, event, variant)
);

create table if not exists hajji_ticket_private.lp3_registrations (
  registration_id text primary key,
  visit uuid not null,
  created_at timestamptz not null default now()
);

create table if not exists hajji_ticket_private.lp3_rate (
  bucket text primary key,
  started timestamptz not null default now(),
  hits integer not null default 1
);

revoke all on hajji_ticket_private.lp3_events, hajji_ticket_private.lp3_registrations,
  hajji_ticket_private.lp3_rate from public, anon, authenticated;

create or replace function public.hajji_lp3_funnel(k text, op text, data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  visit_id uuid;
  event_name text := data->>'event';
  dimension text := '';
  bucket_key text := data->>'bucket';
  hit_count integer;
begin
  if k is null or length(k) <> 64 or not exists (
    select 1 from hajji_ticket_private.settings
    where id and gateway_hash = hajji_ticket_private.hash(k)
  ) then
    raise exception 'LP3 funnel unavailable' using errcode = '42501';
  end if;

  visit_id := (data->>'visit')::uuid;
  if op = 'bind' then
    insert into hajji_ticket_private.lp3_registrations (registration_id, visit, created_at)
    select r.id, visit_id, r.created
    from hajji_ticket_private.registrations r
    where r.id = data->>'registration' and r.status = 'pending' and r.created >= now() - interval '5 minutes'
    on conflict do nothing;
    return;
  end if;

  if op is distinct from 'event' or bucket_key is null or bucket_key !~ '^[a-f0-9]{64}$' then return; end if;
  case event_name
    when 'landing_view' then
      if coalesce(data->>'device', '') not in ('mobile', 'wide') then return; end if;
    when 'cta_click' then
      dimension := data->>'placement';
      if coalesce(dimension, '') not in ('header', 'hero', 'about', 'game', 'price', 'closing', 'sticky') then return; end if;
    when 'begin_checkout' then null;
    when 'signup_form_started' then null;
    when 'payment_initiated' then
      dimension := data->>'method';
      if coalesce(dimension, '') not in ('qris', 'transfer') then return; end if;
    when 'payment_reported' then
      dimension := 'transfer';
    when 'checkout_error' then
      dimension := data->>'stage';
      if coalesce(dimension, '') not in ('quote', 'settings', 'validation', 'registration', 'payment', 'payment_display', 'report') then return; end if;
    else return;
  end case;

  insert into hajji_ticket_private.lp3_rate (bucket) values (bucket_key)
  on conflict (bucket) do update set
    hits = case when lp3_rate.started < now() - interval '10 minutes' then 1 else least(lp3_rate.hits + 1, 301) end,
    started = case when lp3_rate.started < now() - interval '10 minutes' then now() else lp3_rate.started end
  returning hits into hit_count;
  if hit_count > 300 then return; end if;

  insert into hajji_ticket_private.lp3_events (visit, event, variant, device, source, medium, campaign, referral_key)
  values (
    visit_id, event_name, dimension, data->>'device', data->>'source', data->>'medium',
    data->>'campaign', data->>'referral_key'
  ) on conflict do nothing;
end;
$$;

revoke execute on function public.hajji_lp3_funnel(text, text, jsonb) from public, authenticated;
grant execute on function public.hajji_lp3_funnel(text, text, jsonb) to anon;

create or replace view hajji_ticket_private.lp3_purchase as
select a.visit, hajji_ticket_private.hash(r.id) as transaction_id,
       r.approved as occurred_at, r.amount as value, 'IDR'::text as currency, r.payment_method
from hajji_ticket_private.lp3_registrations a
join hajji_ticket_private.registrations r on r.id = a.registration_id
where r.status = 'approved' and r.approved is not null and r.amount > 0 and (
  (r.payment_method = 'transfer' and r.approved_by is not null)
  or
  (r.payment_method = 'qris' and exists (
    select 1 from hajji_ticket_private.qris_orders q
    where q.registration_id = r.id and q.status = 'success' and not q.is_test
      and r.bank_reference = 'buatqris:' || q.transaction_id
  ))
);

create or replace view hajji_ticket_private.lp3_funnel as
select visit, event, variant, occurred_at, null::text as transaction_id, null::integer as value, null::text as currency
from hajji_ticket_private.lp3_events
union all
select visit, 'registration_created', '', created_at, hajji_ticket_private.hash(registration_id), null, null
from hajji_ticket_private.lp3_registrations
union all
select visit, 'purchase', payment_method, occurred_at, transaction_id, value, currency
from hajji_ticket_private.lp3_purchase;

revoke all on hajji_ticket_private.lp3_purchase, hajji_ticket_private.lp3_funnel from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
