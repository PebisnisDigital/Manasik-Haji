-- Apply after the API accepts both production hosts. Keep prior SQL migrations intact.
-- Change URL generation, never rewrite a consent snapshot or resubmit a schedule.
DO $migration$
declare
 item record;
 fn regprocedure;
 original text;
 updated text;
 definition text;
 prior_live uuid[];
 normalized constant text := $expr$regexp_replace(p.link_snapshot,'^https://hajji[.]digital/','https://autojualan.biz.id/')$expr$;
begin
 select array_agg(p.id) into prior_live
 from hajji_ticket_private.autojualan_plan p
 where p.schedule_at>now() and p.delivery_state in ('scheduled','draft','uncertain')
 and hajji_ticket_private.autojualan_live(p);

 for item in select * from (values
   ('hajji_ticket_private.autojualan_admin(text,jsonb)', 'fe598b9fab2dde333408626f7379ed07'),
   ('hajji_ticket_private.autojualan_live(hajji_ticket_private.autojualan_plan)', '933ebc7aefbeb340ccec29ed88f9b0a6'),
   ('hajji_ticket_private.autojualan_member(text,text,jsonb)', 'c03819ed67dec334771f22586adc7fa5'),
   ('hajji_ticket_private.autojualan_wake()', '7591b7b90c155a5cf4e1ec4df7acd446'),
   ('public.hajji_autojualan_bridge(text,text,jsonb)', '905e80e17f717490f15eb37d13011de9'),
   ('hajji_ticket_private.lead_factory_eligible(hajji_ticket_private.lead_factory_migration)', '31cf8dd0a279c10eb4ab3f13c40aeaea'),
   ('hajji_ticket_private.threads_gateway(text,text,text,jsonb)', '8dcb72774abeb8d3fa9825d2baa3af2b')
 ) as audited(signature,revision) loop
  fn := item.signature::regprocedure;
  select p.prosrc, pg_get_functiondef(p.oid) into strict original, definition
  from pg_proc p where p.oid=fn;
  if md5(original)<>item.revision or strpos(definition,original)=0 then
   raise exception 'Review updated function % before migrating',fn;
  end if;
  updated := replace(original,'https://hajji.digital/','https://autojualan.biz.id/');
  updated := replace(updated,'https://hajji[.]digital/','https://autojualan[.]biz[.]id/');
  if split_part(item.signature,'(',1) in ('hajji_ticket_private.autojualan_live',
     'hajji_ticket_private.lead_factory_eligible','public.hajji_autojualan_bridge') then
   -- Only normalize the exact legacy prefix. The code, coupon, and owner must still match.
   if (length(updated)-length(replace(updated,'p.link_snapshot','')))<>length('p.link_snapshot') then
    raise exception 'Unexpected snapshot checks in %',fn;
   end if;
   updated := replace(updated,'p.link_snapshot',normalized);
  end if;
  if updated=original or position('https://hajji.digital/' in updated)>0 then
   raise exception 'Incomplete domain migration for %',fn;
  end if;
  execute replace(definition,original,updated);
 end loop;
 if exists(select 1 from hajji_ticket_private.autojualan_plan p
   where p.id=any(prior_live) and not hajji_ticket_private.autojualan_live(p)) then
  raise exception 'Existing schedules lost eligibility';
 end if;
end
$migration$;
