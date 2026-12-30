-- Extend only the existing per-member projection. Keep activation, permissions,
-- provider state, and campaign data untouched.
do $migration$
declare
  f regprocedure := 'hajji_ticket_private.autojualan_member(text,text,jsonb)'::regprocedure;
  def text := pg_get_functiondef(f);
  marker text := $m$count(p.id) filter(where p.delivery_state='cancelled') cancelled$m$;
  extra text := $s$,
    max(p.schedule_at) filter(where p.delivery_state='published') last_published_at,
    min(p.schedule_at) filter(where c.dispatch_state='approved' and p.delivery_state='scheduled' and p.schedule_at>now()) next_schedule_at,
    max(p.schedule_at) filter(where p.delivery_state='failed') latest_failed_at,
    count(p.id) filter(where p.delivery_state='failed') failed_count,
    count(p.id) filter(where p.delivery_state='uncertain') uncertain_count$s$;
begin
  if strpos(def,marker||extra)>0 then return; end if;
  if array_length(string_to_array(def,marker),1)<>2 or
     strpos(def,'next_schedule_at')>0 or
     strpos(def,'where c.auto_registration_id=rid and c.auto_closed_at is null group by c.id)z')=0 then
    raise exception 'Unexpected Autojualan package projection';
  end if;
  execute replace(def,marker,marker||extra);
  -- Compile and run the aggregate for an impossible owner before committing.
  if hajji_ticket_private.autojualan_member('member-summary-check','auto-status','{}'::jsonb)->'packages' is distinct from '[]'::jsonb then
    raise exception 'Unexpected member package access';
  end if;
end $migration$;
