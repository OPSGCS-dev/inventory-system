-- Run this once in the Inventory project's Supabase SQL editor (any time; idempotent).
--
-- An entity added only so it can be used on purchase orders (it has no spare parts of its own) was showing up on
-- Required Inventory, Ownership and Physical Location, because those screens listed every entity in a budget type
-- that "keeps inventory". This adds a setting on the entity itself, "Holds inventory" (Admin > Entities, a tick
-- box). Unticked, the entity can still be chosen on POs but is left off the three stock screens.
--
-- Every existing entity starts TICKED, so nothing disappears when this is run. Untick the PO-only ones in Admin >
-- Entities. To help, the messages below list the entities that have no required parts and no stock at all (the
-- likely candidates). Entities added from now on start UNTICKED; tick the box for one that will keep parts.
-- Running the file again changes nothing.

do $$
declare
  r record;
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'projects' and column_name = 'holds_inventory'
  ) then
    alter table projects add column holds_inventory boolean not null default true;

    for r in
      select p.name
        from projects p
       where not exists (select 1 from project_parts pp where pp.project_id = p.id)
         and not exists (select 1 from stock_on_hand s where s.project_id = p.id and s.quantity <> 0)
       order by p.name
    loop
      raise notice 'No required parts and no stock (probably untick "Holds inventory"): %', r.name;
    end loop;
  end if;
end $$;

-- new entities start unticked
alter table projects alter column holds_inventory set default false;
