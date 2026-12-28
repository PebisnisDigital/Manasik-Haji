-- Invoice deadlines are independent of the calendar price schedule.
-- No backfill. Pending invoices issued before this release keep their terms.
alter table hajji_ticket_private.settings add column checkout_minutes integer not null default 30 check (checkout_minutes between 1 and 1440);
alter table hajji_ticket_private.registrations add column checkout_expires_at timestamptz;
-- Keep one identity for contest, referral and payment records. Snapshot the old
-- offer when the customer explicitly submits a new order after expiry.
create table hajji_ticket_private.expired_checkouts (
 registration_id text not null, started_at timestamptz not null, expires_at timestamptz not null,
 amount integer not null, discount integer not null, coupon_code text, referrer_id text,
 payment_method text, primary key(registration_id,expires_at)
);
alter table hajji_ticket_private.expired_checkouts enable row level security;
revoke all on hajji_ticket_private.expired_checkouts from public,anon,authenticated;

-- A computed state takes effect even without a browser, scheduler or cleanup job.
-- Keep payment status separate to preserve contest access and QR reconciliation.
create function hajji_ticket_private.checkout_expired(st text, deadline timestamptz)
returns boolean language sql stable set search_path='' as $f$
 select coalesce(st='pending' and deadline <= statement_timestamp(),false)
$f$;
revoke all on function hajji_ticket_private.checkout_expired(text,timestamptz) from public,anon;
grant execute on function hajji_ticket_private.checkout_expired(text,timestamptz) to authenticated;

-- Move the parent reference before retiring the old code. Preserve historical
-- invoice text and amounts. Fail atomically on a collision or missing parent.
do $coupon$
declare snapshot jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(940622);
 if exists(select 1 from hajji_ticket_private.affiliate_aliases where code='MAUCUAN') then raise exception 'Kupon sudah dipakai'; end if;
 insert into hajji_ticket_private.promo_coupons(code,kind,value,enabled)
 select 'MAUCUAN',kind,value,enabled from hajji_ticket_private.promo_coupons where code='MAUHAJJI' for update;
 if not found then raise exception 'Kupon induk tidak ditemukan'; end if;
 -- The personal-edit trigger also treats a parent FK rename as a new
 -- personal coupon and consumes the member's 30-day allowance. Isolate
 -- this one metadata move. No concurrent edit can run under this lock.
 lock table hajji_ticket_private.affiliate_members in access exclusive mode;
 select jsonb_object_agg(registration_id,jsonb_build_array(code,coupon_code,code_changed_at,coupon_changed_at))
 into snapshot from hajji_ticket_private.affiliate_members where parent_coupon_code='MAUHAJJI';
 alter table hajji_ticket_private.affiliate_members disable trigger affiliate_code_change_guard;
 update hajji_ticket_private.affiliate_members set parent_coupon_code='MAUCUAN' where parent_coupon_code='MAUHAJJI';
 alter table hajji_ticket_private.affiliate_members enable trigger affiliate_code_change_guard;
 if snapshot is distinct from (select jsonb_object_agg(registration_id,jsonb_build_array(code,coupon_code,code_changed_at,coupon_changed_at))
      from hajji_ticket_private.affiliate_members where parent_coupon_code='MAUCUAN') then
  raise exception 'Perubahan kode pribadi atau waktu kunci affiliate tidak diizinkan.';
 end if;
 alter table hajji_ticket_private.affiliate_members alter column parent_coupon_code set default 'MAUCUAN';
 delete from hajji_ticket_private.promo_coupons where code='MAUHAJJI';
end $coupon$;

-- Preserve all other gateway branches, ownership, permissions and search paths.
-- Abort on incompatible versions instead of silently skipping an edit.
do $upgrade$
declare src text;
begin

 select pg_get_functiondef('hajji_ticket_private.landing_reward_coupon(text)'::regprocedure) into src;
 if strpos(src,$old$MAUHAJJI$old$)=0 then raise exception 'Versi landing_reward_coupon berubah'; end if;
 src:=replace(src,$old$MAUHAJJI$old$,$new$MAUCUAN$new$);
 execute src;

 select pg_get_functiondef('hajji_ticket_private.pricing_admin(text,jsonb)'::regprocedure) into src;
 if strpos(src,$old$MAUHAJJI$old$)=0 then raise exception 'Versi pricing_admin berubah'; end if;
 src:=replace(src,$old$MAUHAJJI$old$,$new$MAUCUAN$new$);
 if strpos(src,$old$ if op='pricing-save' then$old$)=0 then raise exception 'Versi pricing_admin berubah'; end if;
 src:=replace(src,$old$ if op='pricing-save' then$old$,$new$ if op='checkout-time-save' then
  if coalesce(data->>'minutes','') !~ '^[0-9]{1,4}$' or (data->>'minutes')::int not between 1 and 1440 then
   raise exception 'Durasi harus 1–1.440 menit.';
  end if;
  update hajji_ticket_private.settings set checkout_minutes=(data->>'minutes')::int where id;
 elsif op='pricing-save' then$new$);
 if strpos(src,$old$return jsonb_build_object('price',price,$old$)=0 then raise exception 'Versi pricing_admin berubah'; end if;
 src:=replace(src,$old$return jsonb_build_object('price',price,$old$,$new$return jsonb_build_object('checkout_minutes',(select checkout_minutes from hajji_ticket_private.settings where id),'price',price,$new$);
 execute src;

 select pg_get_functiondef('hajji_ticket_private.admin(text,jsonb)'::regprocedure) into src;
 if strpos(src,$old$if op in ('pricing-get',$old$)=0 then raise exception 'Versi admin berubah'; end if;
 src:=replace(src,$old$if op in ('pricing-get',$old$,$new$if op in ('activate-member','resume-link','edit-member','approve') and rid is not null then
  select * into r from hajji_ticket_private.registrations where id=rid for update;
  if hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at) then
   raise exception 'Waktu pendaftaran habis. Minta peserta daftar ulang. Periksa mutasi sebelum meminta pembayaran lagi.';
  end if;
 end if;
 if op in ('checkout-time-save','pricing-get',$new$);
 if strpos(src,$old$count(*) filter(where status='pending')$old$)=0 then raise exception 'Versi admin berubah'; end if;
 src:=replace(src,$old$count(*) filter(where status='pending')$old$,$new$count(*) filter(where status='pending' and not hajji_ticket_private.checkout_expired(status,checkout_expires_at))$new$);
 if strpos(src,$old$gr.avatar,gr.status,gr.amount$old$)=0 then raise exception 'Versi admin berubah'; end if;
 src:=replace(src,$old$gr.avatar,gr.status,gr.amount$old$,$new$gr.avatar,gr.status,hajji_ticket_private.checkout_expired(gr.status,gr.checkout_expires_at) as checkout_expired,gr.checkout_expires_at,gr.amount$new$);
 if strpos(src,$old$state=g.status and$old$)=0 then raise exception 'Versi admin berubah'; end if;
 src:=replace(src,$old$state=g.status and$old$,$new$(case when g.checkout_expired then 'expired' else g.status end)=state and$new$);
 execute src;

 select pg_get_functiondef('hajji_ticket_private.admin_crm(text,jsonb)'::regprocedure) into src;
 if strpos(src,$old$select r.status,r.access_suspended into payment_state$old$)=0 then raise exception 'Versi admin_crm berubah'; end if;
 src:=replace(src,$old$select r.status,r.access_suspended into payment_state$old$,$new$select case when hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at) then 'expired' else r.status end,r.access_suspended into payment_state$new$);
 if strpos(src,$old$if state not in ('','pending',$old$)=0 then raise exception 'Versi admin_crm berubah'; end if;
 src:=replace(src,$old$if state not in ('','pending',$old$,$new$if state not in ('','expired','pending',$new$);
 if strpos(src,$old$gr.created,gr.status,gr.access_suspended$old$)=0 then raise exception 'Versi admin_crm berubah'; end if;
 src:=replace(src,$old$gr.created,gr.status,gr.access_suspended$old$,$new$gr.created,case when hajji_ticket_private.checkout_expired(gr.status,gr.checkout_expires_at) then 'expired' else gr.status end as status,gr.access_suspended$new$);
 if strpos(src,$old$'status',gr.status,'amount'$old$)=0 then raise exception 'Versi admin_crm berubah'; end if;
 src:=replace(src,$old$'status',gr.status,'amount'$old$,$new$'status',gr.status,'checkout_expired',hajji_ticket_private.checkout_expired(gr.status,gr.checkout_expires_at),'checkout_expires_at',gr.checkout_expires_at,'amount'$new$);
 execute src;

 select pg_get_functiondef('hajji_ticket_private.public_row(hajji_ticket_private.registrations)'::regprocedure) into src;
 if strpos(src,$old$'status',r.status,$old$)=0 then raise exception 'Versi public_row berubah'; end if;
 src:=replace(src,$old$'status',r.status,$old$,$new$'status',r.status,'checkout_expired',hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at),'checkout_expires_at',r.checkout_expires_at,$new$);
 execute src;

 select pg_get_functiondef('hajji_ticket_private.gateway(text,text,text,text,jsonb)'::regprocedure) into src;
 if strpos(src,$old$elsif op='create' and r.id is null then$old$)=0 then raise exception 'Versi gateway berubah'; end if;
 src:=replace(src,$old$elsif op='create' and r.id is null then$old$,$new$elsif op='create' and (r.id is null or hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at)) then$new$);
 if strpos(src,$old$if hajji_ticket_private.possible_member(data->>'name',mail,data->>'phone') then$old$)=0 then raise exception 'Versi gateway berubah'; end if;
 src:=replace(src,$old$if hajji_ticket_private.possible_member(data->>'name',mail,data->>'phone') then$old$,$new$if r.id is not null then
   select rr.* into r from hajji_ticket_private.registrations rr where rr.id=r.id for update;
   if not found or r.access_suspended or not hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at)
      or r.secret_hash is distinct from hajji_ticket_private.hash(secret)
      or r.id is distinct from data->>'renew_id'
      or r.checkout_expires_at is distinct from (data->>'renew_until')::timestamptz
      or lower(trim(r.email)) is distinct from mail or hajji_ticket_private.normalize_phone(r.phone) is distinct from phone_norm
      or lower(trim(r.name)) is distinct from lower(trim(data->>'name')) or r.program is distinct from data->>'program'
      or r.approved is not null or r.bank_reference is not null then
    raise exception 'Periksa kembali data pendaftaran sebelumnya atau hubungi admin.';
   end if;
   if exists(select 1 from hajji_ticket_private.qris_orders where registration_id=r.id and not is_test and status in ('pending','creating','success')) then
    raise exception 'Periksa status QRIS sebelumnya dengan admin. Jangan bayar dua kali.';
   end if;
  elsif hajji_ticket_private.possible_member(data->>'name',mail,data->>'phone') then$new$);
 if strpos(src,$old$  rid='HJ-'||upper($old$)=0 then raise exception 'Versi gateway berubah'; end if;
 src:=replace(src,$old$  rid='HJ-'||upper($old$,$new$  if r.id is not null then
   insert into hajji_ticket_private.expired_checkouts values(r.id,r.created,r.checkout_expires_at,r.amount,r.discount,r.coupon_code,r.referrer_id,r.payment_method);
   update hajji_ticket_private.resume_tokens set used=true where registration_id=r.id and not used;
   newsecret=hajji_ticket_private.random_token();
   update hajji_ticket_private.registrations set
    secret_hash=hajji_ticket_private.hash(newsecret),created=statement_timestamp(),
    checkout_expires_at=statement_timestamp()+make_interval(mins=>cfg.checkout_minutes),
    payment_method=method,amount=(coupon->>'amount')::integer,discount=(coupon->>'discount')::integer,
    coupon_code=nullif(coupon->>'code',''),referrer_id=coupon->>'referrer_id',referral_commission=(coupon->>'commission')::integer,
    transfer_destination=destination,reference=null,claimed=null
   where id=r.id returning * into r;
  else
  rid='HJ-'||upper($new$);
 if strpos(src,$old$transfer_destination,coupon_code) values(rid$old$)=0 then raise exception 'Versi gateway berubah'; end if;
 src:=replace(src,$old$transfer_destination,coupon_code) values(rid$old$,$new$transfer_destination,coupon_code,checkout_expires_at) values(rid$new$);
 if strpos(src,$old$destination,nullif(coupon->>'code','')) returning * into r;$old$)=0 then raise exception 'Versi gateway berubah'; end if;
 src:=replace(src,$old$destination,nullif(coupon->>'code','')) returning * into r;$old$,$new$destination,nullif(coupon->>'code',''),statement_timestamp()+make_interval(mins=>cfg.checkout_minutes)) returning * into r;
  end if;$new$);
 if strpos(src,$old$ elsif op='report' then$old$)=0 then raise exception 'Versi gateway berubah'; end if;
 src:=replace(src,$old$ elsif op='report' then$old$,$new$ elsif op='report' then
  select rr.* into r from hajji_ticket_private.registrations rr where rr.id=r.id for update;
  if hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at) then raise exception 'Waktu habis. Jika sudah transfer, hubungi admin. Jangan bayar lagi.'; end if;
  if r.checkout_expires_at is not null and (r.id is distinct from data->>'invoice_id' or r.checkout_expires_at is distinct from (data->>'invoice_until')::timestamptz or r.secret_hash is distinct from hajji_ticket_private.hash(secret)) then raise exception 'Tagihan berubah. Periksa kembali sebelum melaporkan transfer.'; end if;$new$);
 if strpos(src,$old$result=jsonb_build_object('ticket',jsonb_build_object('amount',cfg.ticket_price,$old$)=0 then raise exception 'Versi gateway berubah'; end if;
 src:=replace(src,$old$result=jsonb_build_object('ticket',jsonb_build_object('amount',cfg.ticket_price,$old$,$new$result=jsonb_build_object('server_now',clock_timestamp(),'ticket',jsonb_build_object('checkout_minutes',cfg.checkout_minutes,'amount',cfg.ticket_price,$new$);
 execute src;

 select pg_get_functiondef('hajji_ticket_private.qris_gateway(text,text,text,jsonb)'::regprocedure) into src;
 if strpos(src,$old$if op='reserve' then$old$)=0 then raise exception 'Versi qris_gateway berubah'; end if;
 src:=replace(src,$old$if op='reserve' then$old$,$new$if op='reserve' then
  if hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at) or r.secret_hash is distinct from hajji_ticket_private.hash(secret) then raise exception 'Tagihan kedaluwarsa. Daftar ulang.'; end if;$new$);
 if strpos(src,$old$where id=rid and status='pending';$old$)=0 then raise exception 'Versi qris_gateway berubah'; end if;
 src:=replace(src,$old$where id=rid and status='pending';$old$,$new$where id=rid and status='pending' and (checkout_expires_at is null or q.created>=r.created);$new$);
 execute src;
end $upgrade$;
do $verify$
declare quote jsonb;
begin
 quote=hajji_ticket_private.landing_reward_coupon('');
 if quote->>'code' is distinct from 'MAUCUAN' or (quote->>'discount')::int is distinct from 400000 then raise exception 'Periksa kupon utama';end if;
 if not hajji_ticket_private.checkout_expired('pending',statement_timestamp())
 or hajji_ticket_private.checkout_expired('pending',null)
 or hajji_ticket_private.checkout_expired('pending',statement_timestamp()+interval '1 minute')
 or hajji_ticket_private.checkout_expired('reported',statement_timestamp())
 or hajji_ticket_private.checkout_expired('approved',statement_timestamp()) then raise exception 'Periksa batas pembayaran';end if;
end $verify$;
