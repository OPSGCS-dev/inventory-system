-- Which parts have stock the app can't attribute with certainty?  READ-ONLY: changes nothing, safe to run any time.
-- Run it in the Inventory project's SQL editor (it is a check, not a migration).
--
-- Why this exists: the database keeps ownership per entity and location per place, and the places Oshawa, Barn,
-- Office and NRG have no owner. So "how many of X's units are in shared storage" is never stored; the screens
-- and the stock functions work it out as  owned - what sits on X's own shelf.  That is exact only while
--   (a) a part sits in ONE shared place (otherwise nobody can tell which place X's units are in), and
--   (b) a shelf holds only what its own entity owns (it can now hold another entity's units, e.g. the
--       generator on South Stormont's shelf).
-- A use or transfer "from Oshawa, for X" can then be accepted although X's units are in the Barn, and the wrong
-- entity's count goes down. Every part this returns has that risk; a part it doesn't return is safe.
--
-- One row per part, with the reason(s):
--   In N shared places                     the part is held in 2+ of Oshawa / Barn / Office / NRG
--   Shelf holds more than its entity owns  some entity's shelf has more units than that entity owns (someone else's)
--   Entities claim N in shared places...   the owned-minus-own-shelf figures don't add up to what the shared places hold

with owned as (
  select part_gcs_id, project_id, quantity from public.stock_on_hand where quantity > 0
), shelf as (
  select part_gcs_id, project_id, quantity from public.stock_location where location = 'site' and quantity > 0
), pools as (
  select part_gcs_id, location, sum(quantity)::int as qty
  from public.stock_location where location <> 'site' and quantity > 0
  group by part_gcs_id, location
), pool_by_part as (
  select part_gcs_id, count(*) as places, sum(qty)::int as in_shared,
         string_agg(case location when 'storage' then 'Oshawa' when 'barn' then 'Barn' when 'office' then 'Office'
                                  when 'nrg' then 'NRG' else location end || ' ' || qty, ', ' order by location) as shared_places
  from pools group by part_gcs_id
), assumed as (   -- what the app believes each entity has in shared places
  select o.part_gcs_id, o.project_id, greatest(o.quantity - coalesce(s.quantity, 0), 0) as shared_units
  from owned o left join shelf s on s.part_gcs_id = o.part_gcs_id and s.project_id = o.project_id
), claimed as (
  select a.part_gcs_id, sum(a.shared_units)::int as claimed,
         string_agg(p.name || ' ' || a.shared_units, ', ' order by p.name) filter (where a.shared_units > 0) as who
  from assumed a join public.projects p on p.id = a.project_id
  group by a.part_gcs_id
), foreign_shelf as (
  select s.part_gcs_id,
         string_agg(p.name || ': ' || s.quantity || ' on its shelf, owns ' || coalesce(o.quantity, 0), '; ' order by p.name) as detail
  from shelf s
  join public.projects p on p.id = s.project_id
  left join owned o on o.part_gcs_id = s.part_gcs_id and o.project_id = s.project_id
  where s.quantity > coalesce(o.quantity, 0)
  group by s.part_gcs_id
)
select
  pt.gcs_id as "GCS P/N",
  split_part(pt.description, E'\n', 1) as "Part",
  concat_ws('; ',
    case when pb.places >= 2 then 'In ' || pb.places || ' shared places' end,
    case when fs.detail is not null then 'Shelf holds more than its entity owns' end,
    case when coalesce(c.claimed, 0) <> coalesce(pb.in_shared, 0)
         then 'Entities claim ' || coalesce(c.claimed, 0) || ' in shared places, but ' || coalesce(pb.in_shared, 0) || ' are there' end
  ) as "Why it is ambiguous",
  pb.shared_places as "Shared places",
  c.who as "Assumed in shared places (owned minus own shelf)",
  fs.detail as "Shelf holding others' units"
from public.parts pt
left join pool_by_part pb on pb.part_gcs_id = pt.gcs_id
left join claimed c on c.part_gcs_id = pt.gcs_id
left join foreign_shelf fs on fs.part_gcs_id = pt.gcs_id
where pb.places >= 2
   or fs.detail is not null
   or coalesce(c.claimed, 0) <> coalesce(pb.in_shared, 0)
order by pt.gcs_id;
