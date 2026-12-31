-- Only the superadmin can read the complete destination on demand.
-- A direct payout records the exact stored account after the administrator
-- confirms the transfer. Existing requests and historical rows stay unchanged.
do $migration$
declare
  source text;
  old_branch text := $old$
 elsif op='payout-record-quick' then
  declare rid text:=data->>'id'; key uuid; amt integer;
  begin
   if coalesce(data->>'amount','') !~ '^[0-9]{1,9}$' then raise exception 'Nominal tidak valid.';end if;
   amt=(data->>'amount')::integer;key=(data->>'request_id')::uuid;
   if key is null or amt<=0 then raise exception 'Nominal atau ID tidak valid.';end if;
   perform 1 from hajji_ticket_private.affiliate_members where registration_id=rid for update;
   if not found then raise exception 'Affiliate tidak ditemukan.';end if;
   select * into w from hajji_ticket_private.affiliate_withdrawals where id=key;
   if found then
    if w.registration_id<>rid or w.amount<>amt or w.status<>'paid' or not w.admin_quick_record then raise exception 'ID pencatatan sudah digunakan.';end if;
   else
    if amt>(hajji_ticket_private.affiliate_wallet(rid)->>'available')::bigint then raise exception 'Nominal melebihi saldo tersedia. Muat ulang data.';end if;
    insert into hajji_ticket_private.affiliate_withdrawals(id,registration_id,amount,bank,holder,account,status,processed_by,reference,note,admin_quick_record)
    values(key,rid,amt,null,null,null,'paid',u,'manual-'||key::text,'Pembayaran manual dikonfirmasi admin; rekening dan bukti transfer tidak dicatat.',true);
    insert into hajji_ticket_private.audit(actor,action,registration_id) values(u,'payout-record-quick',rid);
   end if;
  end;
$old$;
  new_branch text := $new$
 elsif op='payout-bank-get' then
  declare rid text:=data->>'id'; member_name text; wallet jsonb;
  begin
   select r.name into member_name from hajji_ticket_private.registrations r
    join hajji_ticket_private.affiliate_members m on m.registration_id=r.id
    where r.id=rid and not r.access_suspended and m.approved_at is not null
      and ((r.status='approved' and r.program in ('hajj','umrah'))
        or (hajji_ticket_private.contest_free_access(r.id) and m.contest_identity_verified_at is not null and m.contest_identity_verified_by is not null));
   if not found then raise exception 'Akses pencairan member belum terverifikasi.' using errcode='42501';end if;
   wallet:=hajji_ticket_private.affiliate_wallet(rid);
   return jsonb_build_object('name',member_name,'available',wallet->'available','shortfall',wallet->'shortfall',
    'bank_profile',(select jsonb_build_object('bank',bp.bank,'holder',bp.holder,'account',bp.account,'updated_at',bp.updated_at) from hajji_ticket_private.affiliate_bank_profiles bp where bp.registration_id=rid));
  end;
 elsif op='payout-record-quick' then
  declare rid text:=data->>'id'; key uuid; amt integer; bp hajji_ticket_private.affiliate_bank_profiles; wallet jsonb;
  begin
   if data->'confirmed' is distinct from 'true'::jsonb or jsonb_typeof(data->'bank_version') is distinct from 'string' then raise exception 'Konfirmasi transfer dan versi rekening diperlukan.';end if;
   if coalesce(data->>'amount','') !~ '^[0-9]{1,9}$' then raise exception 'Nominal tidak valid.';end if;
   amt=(data->>'amount')::integer;key=(data->>'request_id')::uuid;
   if key is null or amt<=0 then raise exception 'Nominal atau ID tidak valid.';end if;
   perform 1 from hajji_ticket_private.affiliate_members where registration_id=rid for update;
   if not found then raise exception 'Affiliate tidak ditemukan.';end if;
   select * into w from hajji_ticket_private.affiliate_withdrawals where id=key;
   if found then
    if w.registration_id<>rid or w.amount<>amt or w.status<>'paid' or not w.admin_quick_record or w.bank is null or w.holder is null or w.account is null then raise exception 'ID pencatatan sudah digunakan.';end if;
   else
    if not exists(select 1 from hajji_ticket_private.registrations r join hajji_ticket_private.affiliate_members m on m.registration_id=r.id where r.id=rid and not r.access_suspended and m.approved_at is not null and ((r.status='approved' and r.program in ('hajj','umrah')) or (hajji_ticket_private.contest_free_access(r.id) and m.contest_identity_verified_at is not null and m.contest_identity_verified_by is not null))) then raise exception 'Akses pencairan member belum terverifikasi.' using errcode='42501';end if;
    select * into bp from hajji_ticket_private.affiliate_bank_profiles where registration_id=rid and to_jsonb(updated_at)=data->'bank_version' for update;
    if not found then raise exception 'Rekening belum tersimpan atau telah berubah. Jangan transfer ulang; periksa rekening dan riwayat dengan admin.';end if;
    wallet:=hajji_ticket_private.affiliate_wallet(rid);
    if (wallet->>'shortfall')::bigint<>0 or amt>(wallet->>'available')::bigint then raise exception 'Nominal melebihi saldo tersedia. Muat ulang data.';end if;
    insert into hajji_ticket_private.affiliate_withdrawals(id,registration_id,amount,bank,holder,account,status,processed_by,reference,note,admin_quick_record)
    values(key,rid,amt,bp.bank,bp.holder,bp.account,'paid',u,'manual-'||key::text,'Transfer manual dikonfirmasi admin; rekening tujuan tercatat.',true);
    insert into hajji_ticket_private.audit(actor,action,registration_id) values(u,'payout-record-quick',rid);
   end if;
  end;
$new$;
begin
  source:=pg_get_functiondef('hajji_ticket_private.referral_admin(text,jsonb)'::regprocedure);
  if strpos(source,new_branch)>0 then return;end if;
  if strpos(source,old_branch)=0 or (length(source)-length(replace(source,old_branch,'')))/length(old_branch)<>1 then
    raise exception 'referral_admin source changed: review before patch';
  end if;
  execute replace(source,old_branch,new_branch);
end;
$migration$;
