-- Run once in the Inventory project's Supabase SQL editor. Safe to repeat. Run after add_draft_submit_guard.sql.
--
-- Lets a few Purchase Rec people create a request ON BEHALF of someone else. Two people are then on the request:
--   requested_by  the person it is FOR. They stay responsible for it for the rest of its life (receiving, invoice
--                 review, closing, the "Requisitioner" printed on the PO ...) -- everything that already keys off
--                 the requester, unchanged.
--   prepared_by   the person who actually made the request. Empty for an ordinary request (made by the person it is
--                 for). Only the preparer can submit the draft.
-- Who may do this is the "Rec for Others" tick box in Admin > Users (the role value `purchase_req_proxy`, kept in
-- users.roles with the other roles, so it needs no column); it only counts on top of Purchase Rec.
--
-- This also replaces fn_draft_submit_guard (add_draft_submit_guard.sql): the person who made a draft submits it, and
-- may put it in under someone else's name only if they hold Purchase Rec + Rec for Others and the draft was made for
-- that person. Work done from the SQL editor (no signed-in user) is exempt, as before.
--
-- Until this is run the app hides the "Requisitioner" choice on the request form, so nothing changes.

alter table public.purchase_requests
  add column if not exists prepared_by bigint references public.users(id);

create or replace function public.fn_draft_submit_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  me bigint;
  my_roles text[];
  maker bigint;
begin
  if old.status = 'draft' and new.status = 'submitted' and auth.uid() is not null then
    select u.id, coalesce(u.roles, '{}') into me, my_roles
      from public.users u where u.auth_user_id = auth.uid() and u.active;
    if me is null then
      raise exception 'Only the person who created a draft can submit it.' using errcode = 'P0001';
    end if;

    -- whoever made the draft (prepared_by when it was made for someone else, otherwise the requester)
    maker := coalesce(old.prepared_by, old.requested_by);
    if maker is not null and maker <> me then
      raise exception 'Only the person who created a draft can submit it.' using errcode = 'P0001';
    end if;

    if new.requested_by is distinct from me then
      -- a request in someone else's name: only Rec for Others people, and only the person the draft was made for
      if not ('purchase_req' = any (my_roles) and 'purchase_req_proxy' = any (my_roles))
         or new.requested_by is null
         or new.requested_by is distinct from old.requested_by then
        raise exception 'Only the person who created a draft can submit it.' using errcode = 'P0001';
      end if;
      -- and the person it is for must be an active Purchase Rec holder (not, say, someone in accounting)
      if not exists (
        select 1 from public.users t
         where t.id = new.requested_by and t.active and 'purchase_req' = any (coalesce(t.roles, '{}'))
      ) then
        raise exception 'A request can only be made on behalf of someone who holds the Purchase Rec role.' using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.fn_draft_submit_guard() from public, anon, authenticated;

drop trigger if exists trg_draft_submit_guard on public.purchase_requests;
create trigger trg_draft_submit_guard
  before update on public.purchase_requests
  for each row execute function public.fn_draft_submit_guard();
