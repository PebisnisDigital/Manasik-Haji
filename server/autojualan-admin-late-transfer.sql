-- Permit only explicitly confirmed late bank transfers through the existing admin approve operation.
-- Do not reopen public checkout, alter deadlines, or relax QRIS or ordinary member-edit guards.
do $migration$
declare src text; old_guard text; new_guard text;
begin
 select pg_get_functiondef('hajji_ticket_private.admin(text,jsonb)'::regprocedure) into src;
 old_guard := $old$  if hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at) then
   raise exception 'Waktu pendaftaran habis. Minta peserta daftar ulang. Periksa mutasi sebelum meminta pembayaran lagi.';
  end if;$old$;
 new_guard := $new$  if hajji_ticket_private.checkout_expired(r.status,r.checkout_expires_at) then
   if op <> 'approve'
      or data->'late_payment_confirmed' is distinct from 'true'::jsonb
      or r.status is distinct from 'pending'
      or r.payment_method is distinct from 'transfer'
      or r.program not in ('hajj','umrah')
      or r.amount < 1000
      or r.access_suspended
      or exists(select 1 from hajji_ticket_private.qris_orders q where q.registration_id=rid and not q.is_test)
   then raise exception 'Waktu pendaftaran habis. Periksa mutasi dan gunakan ACC pembayaran kedaluwarsa khusus transfer.';
   end if;
   if (data->>'updated_at')::timestamptz is distinct from r.updated_at then
    raise exception 'Data berubah. Muat ulang sebelum ACC pembayaran.';
   end if;
  end if;$new$;
 if position(new_guard in src)>0 then return; end if;
 if position(old_guard in src)=0 then raise exception 'Versi admin berubah; periksa sebelum migrasi.'; end if;
 execute replace(src,old_guard,new_guard);
end $migration$;
