-- Default PUBLIC execute made these callable by anon. Restrict explicitly.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.write_audit(text,text,text,jsonb,jsonb,text) from public, anon;
revoke execute on function public.has_role(public.app_role) from public, anon;
revoke execute on function public.is_staff() from public, anon;
revoke execute on function public.my_roles() from public, anon;
-- Helpers are used inside RLS policies and only ever reveal the caller's own roles.
grant execute on function public.has_role(public.app_role) to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.my_roles() to authenticated;
grant execute on function public.write_audit(text,text,text,jsonb,jsonb,text) to authenticated;
