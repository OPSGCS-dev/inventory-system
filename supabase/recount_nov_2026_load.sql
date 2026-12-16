-- Nov 2026 physical recount: ownership and locations for the parts the recount changes.
-- GENERATED from the recount workbook, the 2026-11-18 tracker (column Q = Oshawa) and the sandbox exports of 2026-12-08.
-- Do not edit by hand.
--
-- Run in the SANDBOX Supabase SQL editor, AFTER add_nrg_location.sql. It is ONE statement (a DO block): all or nothing.
--
-- What it does (only for the 68 parts listed below; every other part is left alone):
--   * ownership of those parts is set per entity (the recount's counts; FLOPS owns whatever Oshawa holds beyond them);
--   * every location row of those parts is replaced: Oshawa, Barn, Office, NRG and entity sites.
-- Before changing anything it checks that the database still holds EXACTLY what the 2026-12-08 exports showed for these
-- parts; if anything differs it stops, says which parts, and changes nothing. It keeps a one-time copy of the stock tables
-- (stock_on_hand_pre_recount, stock_location_pre_recount) and writes one History entry (type 'count') with every change.

do $load$
declare r record; jid bigint; n_own integer; n_loc integer; bad text;
begin

if (select pg_get_constraintdef(c.oid) from pg_constraint c where c.conrelid = 'public.stock_location'::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) like '%location%in%' limit 1) not like '%nrg%' then
  raise exception 'Run supabase/add_nrg_location.sql first (NRG is not an allowed location yet).';
end if;

create temp table _ent on commit drop as
  select n.name, (select array_agg(p.id) from public.projects p where p.name = n.name) as ids
  from (values ('Firelight Operations LP'), ('Firelight Solar LP'), ('SunE Alfred LP'), ('SunE Hwy 2S LP'), ('SunE Norfolk Bloomsburg LP'), ('SunE Odessa LP'), ('SunE Ray LP'), ('SunE Rutley LP'), ('SunE Sandhurst LP'), ('SunE South Stormont LP'), ('SunE Unity LP')) as n(name);
for r in select * from _ent where coalesce(cardinality(ids), 0) <> 1 loop
  raise exception 'Entity "%" matched % entities (needs exactly 1).', r.name, coalesce(cardinality(r.ids), 0);
end loop;

create temp table _touched (part integer primary key) on commit drop;
insert into _touched values (1), (3), (6), (22), (23), (24), (25), (26), (27), (40), (44), (63), (78), (81), (82), (83), (91), (95), (96), (139), (146), (160), (163), (167), (172), (174), (179), (181), (197), (199), (202), (203), (218), (220), (223), (232), (233), (237), (239), (245), (263), (286), (293), (300), (302), (318), (319), (321), (324), (327), (328), (337), (340), (341), (342), (343), (344), (345), (358), (359), (360), (365), (367), (369), (370), (373), (376), (429);
-- a part that this database's Master List doesn't have (e.g. one added on the live site only) is skipped, not invented
select string_agg(t.part::text, ', ') into bad from _touched t where not exists (select 1 from public.parts p where p.gcs_id = t.part);
if bad is not null then
  raise notice 'Skipped, not in this database''s Master List: %. Add them to the Master List and their stock separately.', bad;
  delete from _touched t where not exists (select 1 from public.parts p where p.gcs_id = t.part);
end if;

-- what the database must hold now (from the 2026-12-08 exports)
create temp table _own_before (part integer, ent text, qty integer) on commit drop;
insert into _own_before values
  (1, 'SunE Ray LP', 1),
  (22, 'SunE Hwy 2S LP', 1),
  (24, 'SunE Alfred LP', 1),
  (24, 'SunE Norfolk Bloomsburg LP', 2),
  (24, 'SunE Odessa LP', 2),
  (24, 'SunE Unity LP', 1),
  (25, 'SunE South Stormont LP', 2),
  (26, 'SunE Hwy 2S LP', 1),
  (27, 'SunE Hwy 2S LP', 1),
  (40, 'SunE Alfred LP', 1),
  (40, 'SunE South Stormont LP', 1),
  (40, 'SunE Unity LP', 1),
  (63, 'SunE Alfred LP', 1),
  (63, 'SunE South Stormont LP', 1),
  (78, 'SunE Ray LP', 2),
  (78, 'SunE South Stormont LP', 1),
  (81, 'SunE Norfolk Bloomsburg LP', 1),
  (81, 'SunE Odessa LP', 1),
  (81, 'SunE Rutley LP', 1),
  (83, 'SunE Alfred LP', 2),
  (83, 'SunE Ray LP', 2),
  (83, 'SunE Unity LP', 3),
  (91, 'SunE Alfred LP', 1),
  (91, 'SunE Hwy 2S LP', 1),
  (91, 'SunE Norfolk Bloomsburg LP', 1),
  (91, 'SunE Ray LP', 1),
  (91, 'SunE Rutley LP', 1),
  (91, 'SunE Sandhurst LP', 1),
  (96, 'Firelight Operations LP', 4),
  (146, 'Firelight Operations LP', 10),
  (160, 'SunE Odessa LP', 1),
  (163, 'SunE Odessa LP', 1),
  (167, 'SunE Rutley LP', 1),
  (172, 'SunE Hwy 2S LP', 1),
  (172, 'SunE Odessa LP', 1),
  (174, 'SunE Hwy 2S LP', 1),
  (174, 'SunE Odessa LP', 1),
  (179, 'SunE Hwy 2S LP', 2),
  (179, 'SunE Odessa LP', 1),
  (181, 'SunE Rutley LP', 3),
  (181, 'SunE Sandhurst LP', 7),
  (181, 'SunE Unity LP', 1),
  (197, 'SunE Alfred LP', 3),
  (197, 'SunE Hwy 2S LP', 3),
  (197, 'SunE Norfolk Bloomsburg LP', 2),
  (197, 'SunE Odessa LP', 5),
  (197, 'SunE Ray LP', 1),
  (197, 'SunE Unity LP', 3),
  (199, 'SunE Hwy 2S LP', 1),
  (202, 'SunE Norfolk Bloomsburg LP', 1),
  (203, 'SunE Norfolk Bloomsburg LP', 1),
  (218, 'SunE Sandhurst LP', 7),
  (220, 'SunE Sandhurst LP', 1),
  (232, 'SunE Rutley LP', 3),
  (232, 'SunE Sandhurst LP', 2),
  (233, 'SunE Rutley LP', 13),
  (233, 'SunE Sandhurst LP', 1),
  (237, 'SunE Rutley LP', 2),
  (239, 'SunE Rutley LP', 3),
  (239, 'SunE Sandhurst LP', 48),
  (245, 'SunE Rutley LP', 2),
  (245, 'SunE Sandhurst LP', 3),
  (263, 'SunE Alfred LP', 2),
  (263, 'SunE Hwy 2S LP', 2),
  (263, 'SunE Norfolk Bloomsburg LP', 2),
  (263, 'SunE Odessa LP', 2),
  (263, 'SunE Ray LP', 1),
  (263, 'SunE Unity LP', 1),
  (286, 'SunE Rutley LP', 44),
  (286, 'SunE Sandhurst LP', 41),
  (293, 'SunE Hwy 2S LP', 9),
  (293, 'SunE Norfolk Bloomsburg LP', 9),
  (293, 'SunE Odessa LP', 9),
  (293, 'SunE Unity LP', 9),
  (300, 'SunE Rutley LP', 4),
  (300, 'SunE Sandhurst LP', 2),
  (302, 'SunE Rutley LP', 1),
  (302, 'SunE Sandhurst LP', 1),
  (318, 'SunE Sandhurst LP', 1),
  (321, 'SunE Alfred LP', 4),
  (321, 'SunE Hwy 2S LP', 6),
  (321, 'SunE Odessa LP', 12),
  (321, 'SunE Ray LP', 1),
  (321, 'SunE Unity LP', 4),
  (327, 'SunE Rutley LP', 4),
  (327, 'SunE Sandhurst LP', 4),
  (328, 'SunE Rutley LP', 3),
  (328, 'SunE Sandhurst LP', 2),
  (337, 'SunE Rutley LP', 1),
  (337, 'SunE Sandhurst LP', 1),
  (340, 'SunE Alfred LP', 1),
  (340, 'SunE Norfolk Bloomsburg LP', 1),
  (341, 'SunE Alfred LP', 1),
  (342, 'SunE Hwy 2S LP', 2),
  (343, 'SunE Hwy 2S LP', 2),
  (343, 'SunE Norfolk Bloomsburg LP', 1),
  (343, 'SunE Odessa LP', 2),
  (344, 'SunE Hwy 2S LP', 2),
  (376, 'Firelight Operations LP', 12);
create temp table _loc_before (part integer, loc text, ent text, qty integer) on commit drop;
insert into _loc_before values
  (1, 'site', 'SunE Ray LP', 1),
  (22, 'storage', null, 1),
  (24, 'site', 'SunE Alfred LP', 1),
  (24, 'site', 'SunE Norfolk Bloomsburg LP', 2),
  (24, 'site', 'SunE Odessa LP', 2),
  (24, 'site', 'SunE Unity LP', 1),
  (25, 'site', 'SunE South Stormont LP', 2),
  (26, 'site', 'SunE Hwy 2S LP', 1),
  (27, 'site', 'SunE Hwy 2S LP', 1),
  (40, 'site', 'SunE Alfred LP', 1),
  (40, 'site', 'SunE South Stormont LP', 1),
  (40, 'site', 'SunE Unity LP', 1),
  (63, 'site', 'SunE Alfred LP', 1),
  (63, 'site', 'SunE South Stormont LP', 1),
  (78, 'site', 'SunE Ray LP', 2),
  (78, 'site', 'SunE South Stormont LP', 1),
  (81, 'site', 'SunE Norfolk Bloomsburg LP', 1),
  (81, 'site', 'SunE Odessa LP', 1),
  (81, 'site', 'SunE Rutley LP', 1),
  (83, 'site', 'SunE Alfred LP', 2),
  (83, 'site', 'SunE Ray LP', 2),
  (83, 'site', 'SunE Unity LP', 3),
  (91, 'site', 'SunE Alfred LP', 1),
  (91, 'site', 'SunE Hwy 2S LP', 1),
  (91, 'site', 'SunE Norfolk Bloomsburg LP', 1),
  (91, 'site', 'SunE Ray LP', 1),
  (91, 'site', 'SunE Rutley LP', 1),
  (91, 'site', 'SunE Sandhurst LP', 1),
  (96, 'storage', null, 4),
  (146, 'storage', null, 10),
  (160, 'site', 'SunE Odessa LP', 1),
  (163, 'site', 'SunE Odessa LP', 1),
  (167, 'site', 'SunE Rutley LP', 1),
  (172, 'site', 'SunE Hwy 2S LP', 1),
  (172, 'site', 'SunE Odessa LP', 1),
  (174, 'site', 'SunE Hwy 2S LP', 1),
  (174, 'site', 'SunE Odessa LP', 1),
  (179, 'site', 'SunE Hwy 2S LP', 2),
  (179, 'site', 'SunE Odessa LP', 1),
  (181, 'office', null, 2),
  (181, 'site', 'SunE Rutley LP', 3),
  (181, 'site', 'SunE Sandhurst LP', 5),
  (181, 'site', 'SunE Unity LP', 1),
  (197, 'site', 'SunE Alfred LP', 3),
  (197, 'site', 'SunE Hwy 2S LP', 3),
  (197, 'site', 'SunE Norfolk Bloomsburg LP', 2),
  (197, 'site', 'SunE Odessa LP', 5),
  (197, 'site', 'SunE Ray LP', 1),
  (197, 'site', 'SunE Unity LP', 3),
  (199, 'site', 'SunE Hwy 2S LP', 1),
  (202, 'storage', null, 1),
  (203, 'storage', null, 1),
  (218, 'site', 'SunE Sandhurst LP', 7),
  (220, 'site', 'SunE Sandhurst LP', 1),
  (232, 'site', 'SunE Rutley LP', 3),
  (232, 'site', 'SunE Sandhurst LP', 2),
  (233, 'office', null, 6),
  (233, 'site', 'SunE Rutley LP', 7),
  (233, 'site', 'SunE Sandhurst LP', 1),
  (237, 'site', 'SunE Rutley LP', 2),
  (239, 'storage', null, 51),
  (245, 'site', 'SunE Rutley LP', 2),
  (245, 'site', 'SunE Sandhurst LP', 3),
  (263, 'site', 'SunE Alfred LP', 2),
  (263, 'site', 'SunE Hwy 2S LP', 2),
  (263, 'site', 'SunE Norfolk Bloomsburg LP', 2),
  (263, 'site', 'SunE Odessa LP', 2),
  (263, 'site', 'SunE Ray LP', 1),
  (263, 'site', 'SunE Unity LP', 1),
  (286, 'site', 'SunE Rutley LP', 44),
  (286, 'site', 'SunE Sandhurst LP', 41),
  (293, 'site', 'SunE Hwy 2S LP', 9),
  (293, 'site', 'SunE Norfolk Bloomsburg LP', 9),
  (293, 'site', 'SunE Odessa LP', 9),
  (293, 'site', 'SunE Unity LP', 9),
  (300, 'site', 'SunE Rutley LP', 4),
  (300, 'site', 'SunE Sandhurst LP', 2),
  (302, 'site', 'SunE Rutley LP', 1),
  (302, 'site', 'SunE Sandhurst LP', 1),
  (318, 'site', 'SunE Sandhurst LP', 1),
  (321, 'site', 'SunE Alfred LP', 4),
  (321, 'site', 'SunE Hwy 2S LP', 6),
  (321, 'site', 'SunE Odessa LP', 12),
  (321, 'site', 'SunE Ray LP', 1),
  (321, 'site', 'SunE Unity LP', 4),
  (327, 'site', 'SunE Rutley LP', 4),
  (327, 'site', 'SunE Sandhurst LP', 4),
  (328, 'site', 'SunE Rutley LP', 3),
  (328, 'site', 'SunE Sandhurst LP', 2),
  (337, 'storage', null, 2),
  (340, 'site', 'SunE Alfred LP', 1),
  (340, 'site', 'SunE Norfolk Bloomsburg LP', 1),
  (341, 'site', 'SunE Alfred LP', 1),
  (342, 'site', 'SunE Hwy 2S LP', 2),
  (343, 'site', 'SunE Hwy 2S LP', 2),
  (343, 'site', 'SunE Norfolk Bloomsburg LP', 1),
  (343, 'site', 'SunE Odessa LP', 2),
  (344, 'site', 'SunE Hwy 2S LP', 2),
  (376, 'storage', null, 12);

-- what it must hold afterwards
create temp table _own_after (part integer, ent text, qty integer) on commit drop;
insert into _own_after values
  (1, 'SunE Ray LP', 1),
  (1, 'SunE Unity LP', 1),
  (3, 'Firelight Operations LP', 1),
  (6, 'Firelight Operations LP', 1),
  (23, 'Firelight Operations LP', 9),
  (24, 'SunE Alfred LP', 2),
  (24, 'SunE Norfolk Bloomsburg LP', 2),
  (24, 'SunE Odessa LP', 3),
  (24, 'SunE Unity LP', 1),
  (24, 'SunE South Stormont LP', 6),
  (25, 'SunE South Stormont LP', 1),
  (25, 'SunE Ray LP', 1),
  (25, 'Firelight Operations LP', 1),
  (26, 'SunE Hwy 2S LP', 1),
  (26, 'Firelight Operations LP', 1),
  (27, 'SunE Hwy 2S LP', 1),
  (27, 'Firelight Operations LP', 1),
  (40, 'SunE Alfred LP', 1),
  (40, 'SunE South Stormont LP', 1),
  (40, 'SunE Unity LP', 1),
  (40, 'Firelight Operations LP', 6),
  (44, 'SunE South Stormont LP', 1),
  (78, 'SunE Ray LP', 2),
  (78, 'SunE South Stormont LP', 4),
  (78, 'Firelight Operations LP', 6),
  (81, 'SunE Norfolk Bloomsburg LP', 1),
  (81, 'SunE Odessa LP', 1),
  (81, 'SunE Rutley LP', 1),
  (82, 'SunE Norfolk Bloomsburg LP', 2),
  (82, 'Firelight Operations LP', 9),
  (83, 'SunE Alfred LP', 2),
  (83, 'SunE Ray LP', 2),
  (83, 'SunE Unity LP', 3),
  (83, 'Firelight Operations LP', 5),
  (91, 'SunE Alfred LP', 1),
  (91, 'SunE Hwy 2S LP', 1),
  (91, 'SunE Norfolk Bloomsburg LP', 1),
  (91, 'SunE Ray LP', 2),
  (91, 'SunE Rutley LP', 1),
  (91, 'SunE Sandhurst LP', 2),
  (91, 'SunE Odessa LP', 1),
  (91, 'SunE Unity LP', 3),
  (95, 'Firelight Operations LP', 4),
  (96, 'Firelight Operations LP', 3),
  (139, 'Firelight Operations LP', 4),
  (179, 'SunE Hwy 2S LP', 2),
  (179, 'SunE Odessa LP', 1),
  (179, 'Firelight Operations LP', 1),
  (181, 'SunE Rutley LP', 3),
  (181, 'SunE Unity LP', 1),
  (181, 'Firelight Operations LP', 2),
  (197, 'SunE Alfred LP', 2),
  (197, 'SunE Hwy 2S LP', 1),
  (197, 'SunE Norfolk Bloomsburg LP', 3),
  (197, 'SunE Odessa LP', 2),
  (197, 'SunE Ray LP', 2),
  (197, 'SunE Unity LP', 4),
  (197, 'SunE South Stormont LP', 2),
  (199, 'SunE Hwy 2S LP', 2),
  (202, 'SunE Norfolk Bloomsburg LP', 1),
  (202, 'Firelight Operations LP', 1),
  (203, 'SunE Norfolk Bloomsburg LP', 1),
  (203, 'Firelight Operations LP', 1),
  (218, 'SunE Sandhurst LP', 7),
  (218, 'Firelight Operations LP', 5),
  (220, 'SunE Sandhurst LP', 6),
  (223, 'Firelight Operations LP', 15),
  (232, 'SunE Rutley LP', 10),
  (232, 'SunE Sandhurst LP', 2),
  (233, 'SunE Rutley LP', 13),
  (233, 'SunE Sandhurst LP', 1),
  (233, 'Firelight Operations LP', 1),
  (237, 'SunE Rutley LP', 13),
  (239, 'SunE Rutley LP', 2),
  (239, 'SunE Sandhurst LP', 80),
  (245, 'SunE Rutley LP', 3),
  (245, 'SunE Sandhurst LP', 2),
  (286, 'SunE Rutley LP', 44),
  (293, 'SunE Hwy 2S LP', 9),
  (293, 'SunE Norfolk Bloomsburg LP', 9),
  (293, 'SunE Odessa LP', 180),
  (300, 'SunE Sandhurst LP', 3),
  (302, 'SunE Rutley LP', 1),
  (302, 'SunE Sandhurst LP', 3),
  (319, 'SunE Alfred LP', 2),
  (319, 'SunE Hwy 2S LP', 2),
  (319, 'SunE Odessa LP', 2),
  (319, 'SunE Ray LP', 2),
  (319, 'SunE Norfolk Bloomsburg LP', 2),
  (321, 'SunE Hwy 2S LP', 2),
  (321, 'SunE Odessa LP', 4),
  (321, 'SunE Unity LP', 2),
  (321, 'SunE Norfolk Bloomsburg LP', 14),
  (324, 'Firelight Operations LP', 2),
  (328, 'SunE Rutley LP', 4),
  (328, 'SunE Sandhurst LP', 3),
  (337, 'SunE Sandhurst LP', 1),
  (341, 'SunE Alfred LP', 1),
  (343, 'SunE Hwy 2S LP', 2),
  (343, 'SunE Odessa LP', 2),
  (345, 'SunE Norfolk Bloomsburg LP', 24),
  (358, 'Firelight Solar LP', 3),
  (359, 'Firelight Solar LP', 2),
  (360, 'Firelight Solar LP', 1),
  (365, 'Firelight Solar LP', 1),
  (367, 'Firelight Solar LP', 1),
  (369, 'Firelight Solar LP', 5),
  (370, 'Firelight Solar LP', 1),
  (370, 'Firelight Operations LP', 1),
  (373, 'Firelight Operations LP', 1),
  (376, 'Firelight Operations LP', 1),
  (429, 'SunE Unity LP', 1);
create temp table _loc_after (part integer, loc text, ent text, qty integer) on commit drop;
insert into _loc_after values
  (1, 'storage', null, 1),
  (1, 'site', 'SunE Ray LP', 1),
  (3, 'storage', null, 1),
  (6, 'storage', null, 1),
  (23, 'storage', null, 9),
  (24, 'storage', null, 5),
  (24, 'site', 'SunE Norfolk Bloomsburg LP', 2),
  (24, 'site', 'SunE Unity LP', 1),
  (24, 'site', 'SunE South Stormont LP', 6),
  (25, 'storage', null, 3),
  (26, 'storage', null, 1),
  (26, 'site', 'SunE Hwy 2S LP', 1),
  (27, 'storage', null, 1),
  (27, 'site', 'SunE Hwy 2S LP', 1),
  (40, 'storage', null, 6),
  (40, 'site', 'SunE Alfred LP', 1),
  (40, 'site', 'SunE South Stormont LP', 1),
  (40, 'site', 'SunE Unity LP', 1),
  (44, 'site', 'SunE South Stormont LP', 1),
  (78, 'storage', null, 6),
  (78, 'site', 'SunE Ray LP', 2),
  (78, 'site', 'SunE South Stormont LP', 4),
  (81, 'storage', null, 1),
  (81, 'site', 'SunE Odessa LP', 1),
  (81, 'site', 'SunE Rutley LP', 1),
  (82, 'storage', null, 9),
  (82, 'site', 'SunE Norfolk Bloomsburg LP', 2),
  (83, 'storage', null, 5),
  (83, 'site', 'SunE Alfred LP', 2),
  (83, 'site', 'SunE Ray LP', 2),
  (83, 'site', 'SunE Unity LP', 3),
  (91, 'storage', null, 9),
  (91, 'site', 'SunE Norfolk Bloomsburg LP', 1),
  (91, 'site', 'SunE Rutley LP', 1),
  (91, 'site', 'SunE Sandhurst LP', 1),
  (95, 'storage', null, 4),
  (96, 'storage', null, 3),
  (139, 'storage', null, 4),
  (179, 'storage', null, 2),
  (179, 'site', 'SunE Hwy 2S LP', 2),
  (181, 'office', null, 2),
  (181, 'site', 'SunE Rutley LP', 3),
  (181, 'site', 'SunE Unity LP', 1),
  (197, 'storage', null, 11),
  (197, 'site', 'SunE Norfolk Bloomsburg LP', 3),
  (197, 'site', 'SunE Ray LP', 2),
  (199, 'site', 'SunE Hwy 2S LP', 2),
  (202, 'storage', null, 1),
  (202, 'site', 'SunE Norfolk Bloomsburg LP', 1),
  (203, 'storage', null, 1),
  (203, 'site', 'SunE Norfolk Bloomsburg LP', 1),
  (218, 'storage', null, 5),
  (218, 'site', 'SunE Sandhurst LP', 7),
  (220, 'site', 'SunE Sandhurst LP', 6),
  (223, 'storage', null, 15),
  (232, 'site', 'SunE Rutley LP', 10),
  (232, 'site', 'SunE Sandhurst LP', 2),
  (233, 'storage', null, 1),
  (233, 'office', null, 6),
  (233, 'site', 'SunE Rutley LP', 7),
  (233, 'site', 'SunE Sandhurst LP', 1),
  (237, 'site', 'SunE Rutley LP', 13),
  (239, 'storage', null, 80),
  (239, 'site', 'SunE Rutley LP', 2),
  (245, 'site', 'SunE Rutley LP', 3),
  (245, 'site', 'SunE Sandhurst LP', 2),
  (286, 'site', 'SunE Rutley LP', 44),
  (293, 'site', 'SunE Hwy 2S LP', 9),
  (293, 'site', 'SunE Norfolk Bloomsburg LP', 9),
  (293, 'site', 'SunE Odessa LP', 180),
  (300, 'site', 'SunE Sandhurst LP', 3),
  (302, 'site', 'SunE Rutley LP', 1),
  (302, 'site', 'SunE Sandhurst LP', 3),
  (319, 'barn', null, 2),
  (319, 'site', 'SunE Hwy 2S LP', 2),
  (319, 'site', 'SunE Odessa LP', 2),
  (319, 'site', 'SunE Ray LP', 2),
  (319, 'site', 'SunE Norfolk Bloomsburg LP', 2),
  (321, 'site', 'SunE Hwy 2S LP', 2),
  (321, 'site', 'SunE Odessa LP', 4),
  (321, 'site', 'SunE Unity LP', 2),
  (321, 'site', 'SunE Norfolk Bloomsburg LP', 14),
  (324, 'storage', null, 2),
  (328, 'site', 'SunE Rutley LP', 4),
  (328, 'site', 'SunE Sandhurst LP', 3),
  (337, 'nrg', null, 1),
  (341, 'site', 'SunE South Stormont LP', 1),
  (343, 'site', 'SunE Hwy 2S LP', 2),
  (343, 'site', 'SunE Odessa LP', 2),
  (345, 'site', 'SunE Norfolk Bloomsburg LP', 24),
  (358, 'storage', null, 3),
  (359, 'storage', null, 2),
  (360, 'storage', null, 1),
  (365, 'nrg', null, 1),
  (367, 'storage', null, 1),
  (369, 'storage', null, 5),
  (370, 'storage', null, 2),
  (373, 'storage', null, 1),
  (376, 'storage', null, 1),
  (429, 'site', 'SunE Unity LP', 1);

delete from _own_before where part not in (select part from _touched);
delete from _loc_before where part not in (select part from _touched);
delete from _own_after where part not in (select part from _touched);
delete from _loc_after where part not in (select part from _touched);

-- 1. precondition: the database still matches the exports for these parts
create temp table _own_now on commit drop as
  select s.part_gcs_id as part, p.name::text as ent, s.quantity as qty
  from public.stock_on_hand s join public.projects p on p.id = s.project_id
  where s.quantity > 0 and s.part_gcs_id in (select part from _touched);
create temp table _loc_now on commit drop as
  select l.part_gcs_id as part, l.location::text as loc, p.name::text as ent, l.quantity as qty
  from public.stock_location l left join public.projects p on p.id = l.project_id
  where l.quantity > 0 and l.part_gcs_id in (select part from _touched);
select string_agg(distinct d.part::text, ', ') into bad from (
  select part from ((select part, ent, qty from _own_before except select part, ent, qty from _own_now)
                    union all (select part, ent, qty from _own_now except select part, ent, qty from _own_before)) a
  union
  select part from ((select part, loc, coalesce(ent, '') as ent, qty from _loc_before except select part, loc, coalesce(ent, ''), qty from _loc_now)
                    union all (select part, loc, coalesce(ent, ''), qty from _loc_now except select part, loc, coalesce(ent, ''), qty from _loc_before)) b
) d;
if bad is not null then
  raise exception 'Stock has changed since the 2026-12-08 exports (parts: %). Nothing was changed. Export Ownership and Physical Location again and regenerate this file.', bad;
end if;

-- 2. one-time safety copy
if to_regclass('public.stock_on_hand_pre_recount') is null then
  create table public.stock_on_hand_pre_recount as table public.stock_on_hand;
end if;
if to_regclass('public.stock_location_pre_recount') is null then
  create table public.stock_location_pre_recount as table public.stock_location;
end if;
-- A table made with "create table as" has RLS off, which would expose these copies through the API.
-- Lock them: RLS on with no policy, and no grants for the API roles (the SQL editor can still read them).
alter table public.stock_on_hand_pre_recount enable row level security;
alter table public.stock_location_pre_recount enable row level security;
revoke all on table public.stock_on_hand_pre_recount from anon, authenticated;
revoke all on table public.stock_location_pre_recount from anon, authenticated;

-- 3. History entry, then the changes
insert into public.inventory_journal (entry_type, note)
values ('count', 'Nov 2026 physical recount: ownership and locations from the recount workbook; Oshawa from the tracker''s Actual on Site (column Q)')
returning id into jid;

insert into public.project_parts (project_id, part_gcs_id)
select distinct e.ids[1], a.part from _own_after a join _ent e on e.name = a.ent
on conflict (project_id, part_gcs_id) do nothing;

insert into public.inventory_journal_lines (journal_id, project_id, part_gcs_id, previous_quantity, new_quantity)
select jid, e.ids[1], x.part, coalesce(b.qty, 0), coalesce(a.qty, 0)
from (select part, ent from _own_before union select part, ent from _own_after) x
join _ent e on e.name = x.ent
left join _own_before b on b.part = x.part and b.ent = x.ent
left join _own_after a on a.part = x.part and a.ent = x.ent
where coalesce(b.qty, 0) <> coalesce(a.qty, 0);
get diagnostics n_own = row_count;

insert into public.inventory_journal_lines (journal_id, part_gcs_id, location, location_project_id, previous_location_qty, new_location_qty)
select jid, x.part, x.loc, e.ids[1], coalesce(b.qty, 0), coalesce(a.qty, 0)
from (select part, loc, ent from _loc_before union select part, loc, ent from _loc_after) x
left join _ent e on e.name = x.ent
left join _loc_before b on b.part = x.part and b.loc = x.loc and coalesce(b.ent, '') = coalesce(x.ent, '')
left join _loc_after a on a.part = x.part and a.loc = x.loc and coalesce(a.ent, '') = coalesce(x.ent, '')
where coalesce(b.qty, 0) <> coalesce(a.qty, 0);
get diagnostics n_loc = row_count;

update public.stock_on_hand set quantity = 0, updated_at = now() where part_gcs_id in (select part from _touched) and quantity <> 0;
insert into public.stock_on_hand (project_id, part_gcs_id, quantity)
select e.ids[1], a.part, a.qty from _own_after a join _ent e on e.name = a.ent
on conflict (project_id, part_gcs_id) do update set quantity = excluded.quantity, updated_at = now();

delete from public.stock_location where part_gcs_id in (select part from _touched);
insert into public.stock_location (part_gcs_id, location, project_id, quantity)
select a.part, a.loc, case when a.loc = 'site' then e.ids[1] end, a.qty
from _loc_after a left join _ent e on e.name = a.ent;

-- 4. the rules must hold for every changed part, or none of this is applied
perform inv_private.assert_part_ok(t.part) from _touched t;

raise notice 'recount load ok: % parts changed, % ownership changes and % location changes recorded in History', (select count(*) from _touched), n_own, n_loc;
end
$load$;
