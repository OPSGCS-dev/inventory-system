-- Run once in the Supabase SQL editor of whichever Inventory project shows the "RLS Disabled in Public"
-- warning (safe to repeat; does nothing for a table that doesn't exist).
--
-- recount_nov_2026_load.sql keeps a one-time copy of stock before it changes anything
-- (stock_on_hand_pre_recount, stock_location_pre_recount). A table made with
-- "create table ... as" does not inherit row level security, so these two were readable through the
-- API by anyone holding the site's public key. The app never reads them.
--
-- Fix: turn RLS on and add no policy (so the API sees nothing) and take the API roles' grants away.
-- The SQL editor / postgres role is unaffected, so the copies can still be queried to restore from.

do $$
declare t text;
begin
  foreach t in array array['stock_on_hand_pre_recount', 'stock_location_pre_recount'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('revoke all on table public.%I from anon, authenticated', t);
    end if;
  end loop;
end $$;

-- Check: lists any other table in public that still has RLS off (expected: no rows).
select c.relname as table_without_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
order by 1;
