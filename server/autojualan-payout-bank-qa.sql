-- Synthetic fixtures only. Never remove ROLLBACK. Run after candidate migration.
begin;
do $qa$
declare
  admin_id uuid:=gen_random_uuid(); nonadmin_id uuid:=gen_random_uuid();
  rid text:='HJ-QABANK-'||substr(md5(random()::text),1,12);
  buyer text:=rid||'-BUYER'; qid uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid();
  dest jsonb; payload jsonb; saved hajji_ticket_private.affiliate_withdrawals; result jsonb;
begin
  insert into auth.users(id,raw_app_meta_data) values(admin_id,'{"manasik_superadmin":"true"}'),(nonadmin_id,'{}');
  insert into hajji_ticket_private.registrations(id,secret_hash,name,phone,program,avatar,status,amount,approved) values(rid,md5(rid),'QA Synthetic Member','628000000000001','hajj','male','approved',100000,now());
  insert into hajji_ticket_private.registrations(id,secret_hash,name,phone,program,avatar,status,amount,approved,referrer_id,referral_commission) values(buyer,md5(buyer),'QA Synthetic Buyer','628000000000002','hajj','male','approved',100000,now(),rid,50000);
  perform set_config('request.jwt.claim.sub',nonadmin_id::text,true);
  begin
   perform hajji_ticket_private.referral_admin('payout-bank-get',jsonb_build_object('id',rid));
   raise exception 'Nonadmin read was not denied';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  dest:=hajji_ticket_private.referral_admin('payout-bank-get',jsonb_build_object('id',rid));
  if dest->'bank_profile' is distinct from 'null'::jsonb or (dest->>'available')::int<>50000 then raise exception 'Missing bank / available failed';end if;
  insert into hajji_ticket_private.affiliate_bank_profiles(registration_id,bank,holder,account) values(rid,'QA BANK','QA NAME','01234567890');
  dest:=hajji_ticket_private.referral_admin('payout-bank-get',jsonb_build_object('id',rid));
  if dest->'bank_profile'->>'account'<>'01234567890' or dest->'bank_profile'->>'holder'<>'QA NAME' or dest->'bank_profile'->>'bank'<>'QA BANK' then raise exception 'Bank lookup mismatch';end if;
  payload:=jsonb_build_object('id',rid,'request_id',qid,'amount',40000,'bank_version',dest->'bank_profile'->'updated_at','confirmed',true);
  begin
    perform hajji_ticket_private.referral_admin('payout-record-quick',payload||'{"confirmed":false}'::jsonb);
    raise exception 'QA confirmation failure' using errcode='XX000';
  exception when raise_exception then null;end;
  begin
    perform hajji_ticket_private.referral_admin('payout-record-quick',payload||'{"bank_version":"2000-01-01T00:00:00Z"}'::jsonb);
    raise exception 'QA stale bank failure' using errcode='XX000';
  exception when raise_exception then null;end;
  begin
    perform hajji_ticket_private.referral_admin('payout-record-quick',payload||'{"amount":50001}'::jsonb);
    raise exception 'QA overdraw failure' using errcode='XX000';
  exception when raise_exception then null;end;
  result:=hajji_ticket_private.referral_admin('payout-record-quick',payload);
  select * into saved from hajji_ticket_private.affiliate_withdrawals where id=qid;
  if saved.account<>'01234567890' or saved.holder<>'QA NAME' or saved.bank<>'QA BANK' or saved.status<>'paid' or saved.amount<>40000 then raise exception 'Snapshot wrong';end if;
  if (hajji_ticket_private.affiliate_wallet(rid)->>'available')::int<>10000 then raise exception 'Wallet wrong';end if;
  update hajji_ticket_private.affiliate_bank_profiles set account='09876543210',updated_at=clock_timestamp() where registration_id=rid;
  perform hajji_ticket_private.referral_admin('payout-record-quick',payload);
  if (select count(*) from hajji_ticket_private.affiliate_withdrawals where registration_id=rid)<>1 or (select account from hajji_ticket_private.affiliate_withdrawals where id=qid)<>'01234567890' then raise exception 'Idempotency or immutable bank failed';end if;
  -- No new payout can use a stale destination after the member changes it.
  begin
    perform hajji_ticket_private.referral_admin('payout-record-quick',payload||jsonb_build_object('request_id',other_id,'amount',10000));
    raise exception 'QA stale bank after update failed' using errcode='XX000';
  exception when raise_exception then null;end;
  if exists(select 1 from hajji_ticket_private.affiliate_withdrawals where id=other_id) then raise exception 'Stale bank payout was recorded';end if;
end
$qa$;
rollback;
