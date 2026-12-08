-- NRG as a physical location, and a site that may hold another entity's units.
-- Run AFTER add_office_location.sql and add_stock_location_choice.sql. Idempotent.
--
-- 1. 'nrg' joins 'storage' (Oshawa), 'barn' and 'office' as a place with no entity attached: a third party's
--    facility where GCS keeps some parts. The stock functions accept it everywhere the Office is accepted.
-- 2. Rule R1 ("a site holds only what its own entity owns") is relaxed: a site's shelf may now hold units that
--    another entity owns (e.g. Alfred's portable generator standing at South Stormont). R2 (ownership and
--    locations add up per part) and R3 (an entity with no site holds nothing on one) are unchanged. The
--    screens still only OFFER a site shelf for what that entity owns (fn_move_location keeps its own check),
--    so a cross-site placement comes from a count / data load, not from a stray click.

-- 1. the location value ----------------------------------------------------------------------
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.stock_location'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%barn%'
  loop
    execute format('alter table public.stock_location drop constraint %I', c);
  end loop;
end $$;
alter table public.stock_location add constraint stock_location_location_check
  check (location in ('storage', 'barn', 'office', 'nrg', 'site'));

-- 2. let the stock functions take 'nrg' wherever they take 'office' (their text is patched in place, so this
--    never goes stale against what add_office_location / add_stock_location_choice defined)
do $$
declare f record; def text; newdef text; patched integer := 0;
begin
  for f in
    select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public'
      and p.proname in ('fn_stock_transfer', 'fn_move_location', 'fn_record_use', 'fn_apply_count', 'fn_receive_po_parts')
  loop
    def := pg_get_functiondef(f.oid);
    if def like '%''nrg''%' then continue; end if;
    newdef := replace(def, '''barn'', ''office''', '''barn'', ''office'', ''nrg''');
    newdef := replace(newdef, 'when ''barn'' then ''the Barn'' else ''the Office'' end',
                              'when ''barn'' then ''the Barn'' when ''nrg'' then ''NRG'' else ''the Office'' end');
    if newdef <> def then execute newdef; patched := patched + 1; end if;
  end loop;
  raise notice 'NRG: % stock function(s) updated.', patched;
end $$;

-- 3. R1 relaxed (see the top of this file) ---------------------------------------------------
create or replace function inv_private.assert_part_ok(p_part integer)
returns void language plpgsql set search_path = public, pg_temp
as $$
declare r record; sum_o bigint; sum_l bigint;
begin
  for r in
    select l.project_id, l.quantity as at_site, coalesce(p.has_site_stock, true) as has_site, p.name
    from public.stock_location l left join public.projects p on p.id = l.project_id
    where l.part_gcs_id = p_part and l.location = 'site'
  loop
    if r.at_site > 0 and not r.has_site then
      raise exception '% has no site of its own, so it can''t hold parts there. Use Oshawa, the Barn, the Office or NRG.', r.name;
    end if;
  end loop;
  select coalesce(sum(quantity), 0) into sum_o from public.stock_on_hand where part_gcs_id = p_part;
  select coalesce(sum(quantity), 0) into sum_l from public.stock_location where part_gcs_id = p_part;
  if sum_o <> sum_l then
    raise exception 'Ownership (%) and physical locations (%) would no longer match for this part.', sum_o, sum_l;
  end if;
end;
$$;
