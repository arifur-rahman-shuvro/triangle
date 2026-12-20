-- This project does not auto-grant new tables to API roles. Grant explicitly; RLS still decides which rows.
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select on public.audit_log to authenticated;
-- UPDATE on profiles is already limited to safe columns (migration 001).
