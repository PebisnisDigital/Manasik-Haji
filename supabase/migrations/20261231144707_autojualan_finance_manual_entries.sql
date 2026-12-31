-- Manual cash entries are isolated from registration and commission records.
create table hajji_ticket_private.finance_manual_entries (
  id uuid primary key,
  entry_day date not null,
  kind text not null check (kind in ('income','expense','capital_in','capital_out')),
  amount bigint not null check (amount between 1 and 999999999999),
  category text not null check (length(category) between 1 and 50),
  description text not null check (length(description) between 1 and 160),
  created_by uuid not null,
  created_at timestamptz not null default statement_timestamp(),
  voided_by uuid,
  voided_at timestamptz,
  check ((voided_by is null) = (voided_at is null))
);
alter table hajji_ticket_private.finance_manual_entries enable row level security;
revoke all on hajji_ticket_private.finance_manual_entries from public, anon, authenticated;

-- The original reader verifies superadmin status against the current auth.users row.
-- Retain the old endpoint for clients already open during deployment.
create function hajji_ticket_private.autojualan_finance_book_admin()
returns jsonb language plpgsql stable security definer set search_path=''
as $book$
declare
  base jsonb;
  merged jsonb;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  base := hajji_ticket_private.autojualan_finance_report_admin();
  select coalesce(jsonb_agg(item order by (item->>'stamp')::timestamptz desc, item->>'id', item->>'kind', (item->>'amount')::bigint desc),'[]'::jsonb)
  into merged from (
    select value item from jsonb_array_elements(base->'entries')
    union all
    select jsonb_build_object(
      'id',m.id,'kind',m.kind,'category',m.category,'description',m.description,
      'stamp',(m.entry_day + (m.created_at at time zone 'Asia/Jakarta')::time) at time zone 'Asia/Jakarta',
      'amount',m.amount,'own',0,'referral',0
    ) from hajji_ticket_private.finance_manual_entries m where m.voided_at is null
  ) ledger;
  return jsonb_set(base,'{entries}',merged);
end
$book$;

create function hajji_ticket_private.autojualan_finance_manual_admin(op text, data jsonb)
returns jsonb language plpgsql volatile security definer set search_path=''
as $manual$
declare
  caller uuid := auth.uid();
  rid uuid;
  day_wib date;
  k text;
  value_rp bigint;
  cat text;
  memo text;
  prior hajji_ticket_private.finance_manual_entries%rowtype;
begin
  if caller is null or not exists (
    select from auth.users u where u.id=caller and u.raw_app_meta_data->>'manasik_superadmin'='true'
  ) then raise exception 'Akses superadmin diperlukan.' using errcode='42501'; end if;
  if jsonb_typeof(data) is distinct from 'object' or coalesce(data->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception 'ID transaksi tidak valid.' using errcode='22023';
  end if;
  rid := (data->>'id')::uuid;
  if op='add' then
    k := data->>'kind';
    cat := btrim(coalesce(data->>'category',''));
    memo := btrim(coalesce(data->>'description',''));
    if k is null or k not in ('income','expense','capital_in','capital_out')
       or coalesce(data->>'amount','') !~ '^[1-9][0-9]{0,11}$'
       or coalesce(data->>'day','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or length(cat) not between 1 and 50 or length(memo) not between 1 and 160 then
      raise exception 'Periksa jenis, tanggal, nominal, kategori dan keterangan.' using errcode='22023';
    end if;
    day_wib := (data->>'day')::date;
    if day_wib > (statement_timestamp() at time zone 'Asia/Jakarta')::date then
      raise exception 'Tanggal transaksi belum terjadi.' using errcode='22023';
    end if;
    value_rp := (data->>'amount')::bigint;
    insert into hajji_ticket_private.finance_manual_entries (id,entry_day,kind,amount,category,description,created_by)
    values (rid,day_wib,k,value_rp,cat,memo,caller) on conflict (id) do nothing;
    if not found then
      select * into strict prior from hajji_ticket_private.finance_manual_entries where id=rid;
      if prior.voided_at is not null or
        (prior.created_by,prior.entry_day,prior.kind,prior.amount,prior.category,prior.description)
          is distinct from (caller,day_wib,k,value_rp,cat,memo) then
        raise exception 'ID transaksi sudah digunakan. Muat ulang laporan.' using errcode='22023';
      end if;
    end if;
  elsif op='void' and data->'confirmed'='true'::jsonb then
    update hajji_ticket_private.finance_manual_entries
       set voided_at=statement_timestamp(), voided_by=caller where id=rid and voided_at is null;
    if not found and not exists(select from hajji_ticket_private.finance_manual_entries where id=rid and voided_at is not null) then
      raise exception 'Transaksi manual tidak ditemukan.' using errcode='22023';
    end if;
  else
    raise exception 'Tindakan tidak valid.' using errcode='22023';
  end if;
  return jsonb_build_object('ok',true,'id',rid);
end
$manual$;

create function public.autojualan_finance_book_admin() returns jsonb
language sql stable security invoker set search_path=''
as $$ select hajji_ticket_private.autojualan_finance_book_admin() $$;
create function public.autojualan_finance_manual_admin(op text, data jsonb) returns jsonb
language sql volatile security invoker set search_path=''
as $$ select hajji_ticket_private.autojualan_finance_manual_admin(op,data) $$;
revoke all on function hajji_ticket_private.autojualan_finance_book_admin(),public.autojualan_finance_book_admin(),
 hajji_ticket_private.autojualan_finance_manual_admin(text,jsonb),public.autojualan_finance_manual_admin(text,jsonb)
 from public,anon,authenticated;
grant execute on function hajji_ticket_private.autojualan_finance_book_admin(),public.autojualan_finance_book_admin(),
 hajji_ticket_private.autojualan_finance_manual_admin(text,jsonb),public.autojualan_finance_manual_admin(text,jsonb)
 to authenticated;
