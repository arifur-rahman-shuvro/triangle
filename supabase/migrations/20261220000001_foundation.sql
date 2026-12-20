-- 001 Foundation: profiles, roles, audit log, RBAC helpers, RLS.
-- Additive only. Business rules live in the database so every client (web, future Flutter) shares them.

create type public.app_role as enum (
  'super_admin','academic_admin','question_editor','reviewer',
  'exam_manager','support','analytics_viewer'
);

create type public.edu_track as enum ('ssc','hsc');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'শিক্ষার্থী' check (char_length(display_name) between 1 and 40),
  track public.edu_track,
  class_level smallint check (class_level between 9 and 12),
  group_name text check (char_length(group_name) <= 40),
  board text check (char_length(board) <= 40),
  exam_year smallint check (exam_year between 2020 and 2100),
  daily_goal smallint check (daily_goal between 1 and 500),
  onboarded boolean not null default false,
  status text not null default 'active' check (status in ('active','suspended')),
  leaderboard_visible boolean not null default false,   -- privacy by default
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id),
  actor_roles public.app_role[] not null default '{}',
  action text not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  reason text,
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);
create index audit_log_entity_idx on public.audit_log (entity_type, entity_id);

-- RBAC helpers (security definer, fixed search_path)
create function public.has_role(_role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = _role);
$$;

create function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid());
$$;

create function public.my_roles()
returns public.app_role[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(role), '{}') from public.user_roles where user_id = auth.uid();
$$;

-- Append-only audit writer. Clients cannot insert into audit_log directly.
create function public.write_audit(
  _action text, _entity_type text, _entity_id text,
  _before jsonb default null, _after jsonb default null, _reason text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.audit_log(actor_id, actor_roles, action, entity_type, entity_id, before_data, after_data, reason)
  values (auth.uid(), public.my_roles(), _action, _entity_type, _entity_id, _before, _after, _reason);
end $$;

-- New auth user -> profile row. No role is ever granted here (no default admins).
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, display_name)
  values (new.id, coalesce(nullif(left(new.raw_user_meta_data->>'display_name', 40), ''), 'শিক্ষার্থী'));
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users for each row execute function public.handle_new_user();

create function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();

-- RLS
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.audit_log enable row level security;

create policy profiles_self_read on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_staff_read on public.profiles for select to authenticated
  using (public.has_role('super_admin') or public.has_role('support'));
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Students may edit only their own non-privileged columns (status etc. stay server-controlled).
revoke update on public.profiles from authenticated, anon;
grant update (display_name, track, class_level, group_name, board, exam_year,
              daily_goal, onboarded, leaderboard_visible) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated, anon;

create policy roles_self_read on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));
create policy roles_admin_read on public.user_roles for select to authenticated
  using (public.has_role('super_admin'));
-- Role changes go through audited RPCs only (added with the admin portal); no direct writes.
revoke insert, update, delete on public.user_roles from authenticated, anon;

create policy audit_super_admin_read on public.audit_log for select to authenticated
  using (public.has_role('super_admin'));
revoke insert, update, delete on public.audit_log from authenticated, anon;

revoke execute on function public.write_audit from anon;
revoke execute on function public.handle_new_user from anon, authenticated;
