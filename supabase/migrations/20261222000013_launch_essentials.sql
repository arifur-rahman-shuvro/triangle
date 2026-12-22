create table public.account_deletion_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now()
);
alter table public.account_deletion_requests enable row level security;
revoke all on public.account_deletion_requests from anon, authenticated;
grant select on public.account_deletion_requests to authenticated;
create policy deletion_own_read on public.account_deletion_requests for select to authenticated using (user_id = (select auth.uid()));

create function public.set_account_deletion(_requested boolean)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from user_roles where user_id = uid) then raise exception 'staff_account'; end if;
  if _requested then insert into account_deletion_requests(user_id) values (uid) on conflict do nothing;
  else delete from account_deletion_requests where user_id = uid; end if;
end $$;

create function public.admin_list_deletions()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_any_role(array['super_admin']::public.app_role[]);
  return (select coalesce(jsonb_agg(jsonb_build_object('user_id', d.user_id, 'name', p.display_name,
      'email', left(u.email,2) || '***@' || split_part(u.email,'@',2), 'requested_at', d.requested_at,
      'ready', d.requested_at < now() - interval '7 days') order by d.requested_at), '[]'::jsonb)
    from account_deletion_requests d join auth.users u on u.id = d.user_id join profiles p on p.id = d.user_id);
end $$;

-- Permanent. Only for a student who asked, at least 7 days ago (they can cancel until then).
create function public.admin_delete_account(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_any_role(array['super_admin']::public.app_role[]);
  if exists (select 1 from user_roles where user_id = _id) then raise exception 'staff_account'; end if;
  if not exists (select 1 from account_deletion_requests where user_id = _id and requested_at < now() - interval '7 days') then
    raise exception 'not_ready'; end if;
  delete from auth.users where id = _id;
  perform public.write_audit('delete_account', 'auth.users', _id::text, null, null, null);
end $$;

create table public.client_errors (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  path text not null check (char_length(path) <= 200),
  message text not null check (char_length(message) <= 500),
  created_at timestamptz not null default now()
);
create index on public.client_errors (user_id, created_at);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;
grant select on public.client_errors to authenticated;
create policy client_errors_admin_read on public.client_errors for select to authenticated using (public.has_role('super_admin'));

create function public.log_client_error(_path text, _message text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return; end if;
  if (select count(*) from client_errors where user_id = uid and created_at > now() - interval '1 day') >= 20 then return; end if;
  insert into client_errors(user_id, path, message) values (uid, left(coalesce(_path,''),200), left(coalesce(_message,''),500));
end $$;

-- Content backup (no student data).
create function public.admin_export_content()
returns jsonb language plpgsql security definer set search_path = public as $$
declare res jsonb;
begin
  perform public.require_any_role(array['super_admin']::public.app_role[]);
  res := jsonb_build_object('exported_at', now(),
    'boards', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from boards x),
    'subjects', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from subjects x),
    'papers', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from papers x),
    'syllabus_versions', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from syllabus_versions x),
    'chapters', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from chapters x),
    'topics', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from topics x),
    'questions', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from questions x),
    'question_options', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from question_options x),
    'question_keys', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from question_keys x),
    'exam_blueprints', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from exam_blueprints x),
    'exam_blueprint_rules', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from exam_blueprint_rules x));
  perform public.write_audit('export_content', 'content', 'all', null, null, null);
  return res;
end $$;

revoke execute on function public.set_account_deletion(boolean), public.admin_list_deletions(), public.admin_delete_account(uuid),
  public.log_client_error(text,text), public.admin_export_content() from public, anon;
grant execute on function public.set_account_deletion(boolean), public.admin_list_deletions(), public.admin_delete_account(uuid),
  public.log_client_error(text,text), public.admin_export_content() to authenticated;
