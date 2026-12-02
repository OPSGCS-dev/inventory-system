-- Run this once in the Supabase SQL editor IN THE INVENTORY PROJECT. Safe to repeat.
-- Run it after add_budget_types.sql (and add_budget_amounts.sql, for is_app_admin()).
--
-- Initiatives. On the live site "Planned Initiatives" was a budget category with a list of sub-categories (Snow Camera,
-- Fence Repairs and Improvements, ...). In the new budget types "Planned Initiatives" is only ONE sub-category of
-- O&M Overage (Ground Mount calls it "Planned O&M Initiatives", Rooftop "Planned Initiatives"), so the specific
-- initiatives become a third level under a sub-category:
--
--   Budget type > Category (O&M Overage) > Sub-category (Planned Initiatives) > Initiative (Snow Camera)
--
--   * `budget_initiatives` holds them: any sub-category that has initiatives makes the PO form show an
--     "Initiative" dropdown once that sub-category is picked (and requires one). Managed in Admin > Budget Initiatives.
--   * `purchase_requests.budget_initiative_id` is the one the PO chose.
--   * Seeded here under both "Planned" sub-categories, with the initiative names the live site already has (the
--     sub-categories of the old Regular O&M "Planned Initiatives" category, as they are now); if the old category
--     can't be found, the original 27 from add_budget_categories.sql are used. Both lists start the same; retire
--     (untick Active) or add per type in Admin.
--   * Nothing existing is changed or moved: POs already on the old Regular O&M type keep their old sub-category.

create table if not exists public.budget_initiatives (
  id bigint generated always as identity primary key,
  subcategory_id bigint not null references public.budget_subcategories(id) on delete cascade,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (subcategory_id, name)
);

-- A PO points at the initiative; the database refuses to delete one that a PO uses (no cascade).
alter table public.purchase_requests
  add column if not exists budget_initiative_id bigint references public.budget_initiatives(id);

alter table public.budget_initiatives enable row level security;

drop policy if exists "initiatives read" on public.budget_initiatives;
drop policy if exists "initiatives admin insert" on public.budget_initiatives;
drop policy if exists "initiatives admin update" on public.budget_initiatives;
drop policy if exists "initiatives admin delete" on public.budget_initiatives;
create policy "initiatives read" on public.budget_initiatives for select to authenticated using (true);
create policy "initiatives admin insert" on public.budget_initiatives for insert to authenticated with check (public.is_app_admin());
create policy "initiatives admin update" on public.budget_initiatives for update to authenticated
  using (public.is_app_admin()) with check (public.is_app_admin());
create policy "initiatives admin delete" on public.budget_initiatives for delete to authenticated using (public.is_app_admin());

-- A PO's initiative has to belong to the sub-category it chose.
create or replace function public.fn_po_initiative_guard() returns trigger
language plpgsql set search_path = public, pg_temp
as $$
begin
  if new.budget_initiative_id is not null
     and not exists (
       select 1 from public.budget_initiatives i
       where i.id = new.budget_initiative_id and i.subcategory_id is not distinct from new.budget_subcategory_id
     ) then
    raise exception 'The initiative chosen does not belong to the PO''s budget sub-category.';
  end if;
  return new;
end $$;

drop trigger if exists po_initiative_guard on public.purchase_requests;
create trigger po_initiative_guard
  before insert or update of budget_initiative_id, budget_subcategory_id on public.purchase_requests
  for each row execute function public.fn_po_initiative_guard();

-- Seed ----------------------------------------------------------------------------------------------------------

do $$
declare
  planned record;
  names text[];
begin
  -- The initiative names the live site has now: the sub-categories of the old Regular O&M "Planned Initiatives".
  select coalesce(array_agg(s.name order by s.id), '{}') into names
  from public.budget_subcategories s
  join public.budget_categories c on c.id = s.category_id
  join public.programs g on g.id = c.program_id
  where lower(trim(c.name)) = 'planned initiatives';

  if coalesce(array_length(names, 1), 0) = 0 then
    names := array[
      'Procurement of On-Site Generator', 'Disposal/Bins', 'VPN Router upgrade', 'Upgrade Server',
      'Fence Repairs and Improvements', 'Pest Control: Clusterfly & Wasp Spray', 'Procurement of Fire Extinguishers',
      'Additional PTZ Camera for Site View', 'Extending Tx valves for oil testing', 'Switchgear bus bar covers',
      'PLC Repair / Beckhoff', 'MC4 Repair Budget', 'Greasing of Knuckles', 'Annual Civil Maintenance',
      'Access Issue: I-house Keys / Locksmith', 'Kirk Key Repairs', 'Pile Repair Maintenance',
      'PLC Upgrade / Installation of Fans', 'Fan / Ventillation Improvements', 'Pro-active Modem Replacement',
      'Wind Deflector Repair', 'Snow Camera', 'AEI Communication Module Replacement',
      'Snow Clearing (North Area - Loblaw Sites)', 'Transformer Spare', 'Weather Station Replacement',
      'Monitoring Platform Transition'
    ];
  end if;

  -- The "planned" sub-categories of the O&M Overage categories (Ground Mount: Planned O&M Initiatives; Rooftop: Planned
  -- Initiatives). Matched loosely on purpose (any budget type, any "O&M Overage..." category, any sub-category with
  -- "planned ... initiative" in its name, but not "Unplanned"), so a rename in Admin doesn't make the seed miss them.
  for planned in
    select s.id
    from public.budget_subcategories s
    join public.budget_categories c on c.id = s.category_id
    where c.name ilike 'O&M Overage%'
      and s.name ilike '%planned%initiative%'
      and s.name not ilike '%unplanned%'
  loop
    insert into public.budget_initiatives (subcategory_id, name)
    select planned.id, n from unnest(names) as n
    on conflict (subcategory_id, name) do nothing;
  end loop;

  raise notice 'Initiatives per sub-category: %', (
    select string_agg(g.name || ' / ' || c.name || ' / ' || s.name || ': ' || t.n, '; ')
    from (select subcategory_id, count(*) n from public.budget_initiatives group by subcategory_id) t
    join public.budget_subcategories s on s.id = t.subcategory_id
    join public.budget_categories c on c.id = s.category_id
    join public.programs g on g.id = c.program_id);
end $$;

-- What this found: every sub-category of an "O&M Overage" category with how many initiatives it now has. The two
-- "planned" ones should show a count (27 or so). If one shows 0, tell the developer its exact name; in the meantime the
-- initiatives can be added by hand in Admin > Budget Initiatives.
select g.name as budget_type, c.name as category, s.name as sub_category, count(i.id) as initiatives
from public.budget_subcategories s
join public.budget_categories c on c.id = s.category_id
join public.programs g on g.id = c.program_id
left join public.budget_initiatives i on i.subcategory_id = s.id
where c.name ilike '%overage%'
group by g.name, c.name, s.name, g.sort_order, c.id, s.id
order by g.sort_order, c.id, s.id;
