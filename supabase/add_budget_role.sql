-- ============================================================================
-- THE "BUDGET" ROLE: who may change the amounts on the Budget tab
-- ----------------------------------------------------------------------------
-- RUN IN THE INVENTORY PROJECT'S SUPABASE SQL EDITOR, after add_budget_amounts.sql. Safe to re-run.
--
-- Until now only an admin could write public.budget_amounts. This adds a role value 'budget' (shown as "Budget"
-- in Admin > Users, stored in users.roles like the others, so no change to the users table):
--   * can_edit_budget()  admin, or an active user holding the 'budget' role -> insert / update / delete on
--                        budget_amounts
--   * can_view_budget()  now also lets the 'budget' role read the amounts (it still allows admin and the
--                        accounting roles, as before; the app itself shows the Budget tab only to admin and
--                        the Budget role for now)
--
-- TO LET EVERY SIGNED-IN PERSON SEE THE BUDGET LATER: in can_view_budget() below replace the body with
--     select public.is_active_app_user();      -- from the security files; or: select auth.uid() is not null;
-- and change canViewBudget in src/utils.js to return true for any non-vendor user. Editing stays with
-- can_edit_budget().
--
-- Until this file is run, someone with the Budget role sees the tab and the Edit budget button, but the database
-- refuses their save (the app says so).
-- ============================================================================

create or replace function public.can_edit_budget()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.users u
    where u.auth_user_id = auth.uid()
      and u.active
      and u.roles && array['admin', 'budget']::text[]
  );
$$;
revoke all on function public.can_edit_budget() from public, anon;
grant execute on function public.can_edit_budget() to authenticated, service_role;

create or replace function public.can_view_budget()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.users u
    where u.auth_user_id = auth.uid()
      and u.active
      and u.roles && array['admin', 'budget', 'invoice_matching', 'invoice_approval', 'payment']::text[]
  );
$$;
revoke all on function public.can_view_budget() from public, anon;
grant execute on function public.can_view_budget() to authenticated, service_role;

drop policy if exists "budget admin insert" on public.budget_amounts;
drop policy if exists "budget editor insert" on public.budget_amounts;
create policy "budget editor insert" on public.budget_amounts for insert to authenticated
  with check (public.can_edit_budget());

drop policy if exists "budget admin update" on public.budget_amounts;
drop policy if exists "budget editor update" on public.budget_amounts;
create policy "budget editor update" on public.budget_amounts for update to authenticated
  using (public.can_edit_budget()) with check (public.can_edit_budget());

drop policy if exists "budget admin delete" on public.budget_amounts;
drop policy if exists "budget editor delete" on public.budget_amounts;
create policy "budget editor delete" on public.budget_amounts for delete to authenticated
  using (public.can_edit_budget());
