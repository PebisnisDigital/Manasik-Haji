-- Both the old guide URL and its new canonical URL are reserved.
do $migration$
declare src text;
  old_token text := $$'50juta','kontes50juta','kontes','daftar-affiliate'$$;
  new_token text := $$'50juta','kontes50juta','panduan50juta','kontes','daftar-affiliate'$$;
begin
  if exists(select 1 from hajji_ticket_private.affiliate_aliases where lower(code)='panduan50juta') or exists(select 1 from hajji_ticket_private.promo_coupons where lower(code)='panduan50juta') then raise exception 'Guide slug already in use'; end if;
  src:=pg_get_functiondef('hajji_ticket_private.gateway(text,text,text,text,jsonb)'::regprocedure);
  if strpos(src,new_token)>0 then return;end if;
  if strpos(src,old_token)=0 or (length(src)-length(replace(src,old_token,'')))/length(old_token)<>1 then raise exception 'Gateway reserved list changed';end if;
  execute replace(src,old_token,new_token);
end
$migration$;
