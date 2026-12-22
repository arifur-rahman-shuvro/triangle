-- 011 Admin overview, student and role management, suspension enforced in RPCs, AI registry (inactive).

create function public._assert_active()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from profiles where id = auth.uid() and status <> 'active') then raise exception 'account_suspended'; end if;
end $$;

-- Suspension must hold even for direct RPC calls, not only in page guards.
do $patch$
declare f text; def text; patched text;
begin
  foreach f in array array['start_practice_session','get_practice_session','submit_practice_answer','complete_practice_session','reveal_question',
      'report_question','start_exam','get_exam_attempt','save_exam_answer','submit_exam','list_exams','start_revision','start_daily_challenge',
      'get_offline_pack','sync_offline_answers','set_leaderboard_visible'] loop
    select pg_get_functiondef(p.oid) into strict def from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = f;
    patched := regexp_replace(def, E'\nbegin\n', E'\nbegin\n  perform public._assert_active();\n');
    if patched = def then raise exception 'could not patch %', f; end if;
    execute patched;
  end loop;
end $patch$;

create function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'students', (select count(*) from profiles p where not exists (select 1 from user_roles r where r.user_id = p.id)),
    'onboarded', (select count(*) from profiles p where onboarded and not exists (select 1 from user_roles r where r.user_id = p.id)),
    'active_7d', (select count(distinct user_id) from (select user_id from practice_answers where answered_at > now() - interval '7 days'
                    union all select user_id from exam_attempts where started_at > now() - interval '7 days') x),
    'questions', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from questions group by status) q),
    'open_reports', (select count(*) from question_reports where status = 'open'),
    'published_exams', (select count(*) from exam_blueprints where status = 'published'),
    'exam_attempts_7d', (select count(*) from exam_attempts where started_at > now() - interval '7 days'),
    'independent_review', public.review_independence_required());
end $$;

-- Privacy-aware: emails are masked; searching by email needs the exact address.
create function public.admin_list_students(_search text default null, _limit int default 30, _offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s text := nullif(btrim(coalesce(_search,'')),'');
begin
  perform public.require_any_role(array['super_admin','academic_admin','support']::public.app_role[]);
  return (with m as (
      select p.id, p.display_name, p.track, p.class_level, p.status, p.created_at, u.email from profiles p join auth.users u on u.id = p.id
       where not exists (select 1 from user_roles r where r.user_id = p.id)
         and (s is null or p.display_name ilike '%' || replace(replace(replace(s,'\','\\'),'%','\%'),'_','\_') || '%' or lower(u.email) = lower(s)))
    select jsonb_build_object('total', (select count(*) from m), 'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', x.id, 'name', x.display_name, 'email', left(x.email,2) || '***@' || split_part(x.email,'@',2), 'track', x.track, 'class_level', x.class_level,
        'status', x.status, 'joined', x.created_at, 'last_answer', (select max(answered_at) from practice_answers a where a.user_id = x.id)) order by x.created_at desc)
      from (select * from m order by created_at desc limit least(greatest(_limit,1),100) offset greatest(_offset,0)) x), '[]'::jsonb)));
end $$;

create function public.admin_set_student_status(_id uuid, _status text)
returns void language plpgsql security definer set search_path = public as $$
declare old text;
begin
  perform public.require_any_role(array['super_admin','support']::public.app_role[]);
  if _status not in ('active','suspended') then raise exception 'invalid_status'; end if;
  if exists (select 1 from user_roles where user_id = _id) then raise exception 'cannot_change_staff'; end if;
  select status into old from profiles where id = _id for update;
  if old is null then raise exception 'not_found'; end if;
  update profiles set status = _status where id = _id;
  perform public.write_audit('student_status', 'profiles', _id::text, jsonb_build_object('status', old), jsonb_build_object('status', _status), null);
end $$;

create function public.admin_list_staff()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_any_role(array['super_admin']::public.app_role[]);
  return (select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'email', x.email, 'roles', x.roles) order by x.email), '[]'::jsonb)
    from (select r.user_id, u.email, jsonb_agg(r.role order by r.role) roles from user_roles r join auth.users u on u.id = r.user_id group by 1,2) x);
end $$;

create function public.admin_set_role(_email text, _role public.app_role, _grant boolean)
returns void language plpgsql security definer set search_path = public as $$
declare target uuid;
begin
  perform public.require_any_role(array['super_admin']::public.app_role[]);
  perform pg_advisory_xact_lock(hashtext('admin_set_role'));
  select id into target from auth.users where lower(email) = lower(btrim(_email)) and email_confirmed_at is not null;
  if target is null then raise exception 'user_not_found'; end if;
  if _grant then
    insert into user_roles(user_id, role, granted_by) values (target, _role, auth.uid()) on conflict do nothing;
  else
    if _role = 'super_admin' and target = auth.uid() then raise exception 'cannot_remove_own_super_admin'; end if;
    delete from user_roles where user_id = target and role = _role;
  end if;
  perform public.write_audit(case when _grant then 'grant_role' else 'revoke_role' end, 'user_roles', target::text, null, jsonb_build_object('role', _role), null);
end $$;

-- AI: registry only. No provider is configured; the constraint keeps every feature off until a later, reviewed migration.
create table public.ai_features (
  key text primary key,
  label_bn text not null,
  description_bn text not null,
  enabled boolean not null default false constraint ai_disabled_without_provider check (enabled = false),
  monthly_budget_usd numeric(10,2) not null default 0
);
insert into public.ai_features(key, label_bn, description_bn) values
  ('question_draft','প্রশ্নের খসড়া','এডিটরের জন্য খসড়া তৈরি; প্রকাশ করতে পারবে না।'),
  ('explanation_draft','ব্যাখ্যার খসড়া','মানব পর্যালোচনার পরই ব্যবহারযোগ্য।'),
  ('duplicate_check','অনুরূপ প্রশ্ন শনাক্ত','বর্তমানে AI ছাড়াই trigram মিল দিয়ে চলছে।'),
  ('study_hint','শিক্ষার্থীর ইঙ্গিত','উত্তর-চাবি বদলাতে পারবে না।');
alter table public.ai_features enable row level security;
revoke all on public.ai_features from anon, authenticated;
grant select on public.ai_features to authenticated;
create policy ai_features_staff_read on public.ai_features for select to authenticated using (public.is_staff());

revoke execute on function public._assert_active() from public, anon, authenticated;
revoke execute on function public.admin_overview(), public.admin_list_students(text,int,int), public.admin_set_student_status(uuid,text),
  public.admin_list_staff(), public.admin_set_role(text,public.app_role,boolean) from public, anon;
grant execute on function public.admin_overview(), public.admin_list_students(text,int,int), public.admin_set_student_status(uuid,text),
  public.admin_list_staff(), public.admin_set_role(text,public.app_role,boolean) to authenticated;
