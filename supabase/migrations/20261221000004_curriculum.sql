-- 004 Curriculum: configurable hierarchy with syllabus versioning. No academic data is hardcoded or seeded.
create extension if not exists pg_trgm with schema extensions;

create function public.has_any_role(_roles public.app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = any(_roles));
$$;

create function public.require_any_role(_roles public.app_role[])
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.has_any_role(_roles) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;

-- Generic audit trigger: every admin change to curated data is logged automatically.
create function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log(actor_id, actor_roles, action, entity_type, entity_id, before_data, after_data)
  values (auth.uid(), public.my_roles(), tg_op, tg_table_name,
          coalesce((case when tg_op='DELETE' then old.id else new.id end)::text, ''),
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  name_bn text not null unique check (char_length(name_bn) between 1 and 60),
  name_en text, active boolean not null default true
);
create table public.edu_groups (
  id uuid primary key default gen_random_uuid(),
  track public.edu_track not null,
  name_bn text not null check (char_length(name_bn) between 1 and 60),
  active boolean not null default true,
  unique (track, name_bn)
);
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  track public.edu_track not null,
  name_bn text not null check (char_length(name_bn) between 1 and 80),
  name_en text, code text,
  class_levels smallint[] not null default '{}',
  sort int not null default 0,
  active boolean not null default true,
  unique (track, name_bn)
);
create table public.subject_groups (
  subject_id uuid not null references public.subjects(id) on delete cascade,
  group_id uuid not null references public.edu_groups(id) on delete cascade,
  primary key (subject_id, group_id)
);
create table public.papers (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  name_bn text not null check (char_length(name_bn) between 1 and 60),
  sort int not null default 0,
  unique (subject_id, name_bn)
);
create table public.syllabus_versions (
  id uuid primary key default gen_random_uuid(),
  track public.edu_track not null,
  label text not null check (char_length(label) between 1 and 80),
  academic_year smallint check (academic_year between 2020 and 2100),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  source_title text, source_url text,
  verified boolean not null default false,      -- true only after a human checked it against the official source
  notes text,
  created_by uuid references auth.users(id),
  published_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.chapters (
  id uuid primary key default gen_random_uuid(),
  syllabus_version_id uuid not null references public.syllabus_versions(id) on delete cascade,
  subject_id uuid not null references public.subjects(id),
  paper_id uuid references public.papers(id),
  origin_chapter_id uuid references public.chapters(id) on delete set null,
  number int not null check (number > 0),
  name_bn text not null check (char_length(name_bn) between 1 and 200),
  name_en text,
  sort int not null default 0,
  active boolean not null default true
);
create unique index chapters_unique_number on public.chapters
  (syllabus_version_id, subject_id, coalesce(paper_id,'00000000-0000-0000-0000-000000000000'::uuid), number);
create table public.topics (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  name_bn text not null check (char_length(name_bn) between 1 and 200),
  sort int not null default 0
);
create table public.learning_outcomes (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  text_bn text not null check (char_length(text_bn) between 1 and 500),
  sort int not null default 0
);
create index on public.chapters (syllabus_version_id, subject_id);
create index on public.chapters (subject_id);
create index on public.chapters (paper_id);
create index on public.chapters (origin_chapter_id);
create index on public.topics (chapter_id);
create index on public.learning_outcomes (topic_id);
create index on public.papers (subject_id);
create index on public.subject_groups (group_id);
create index on public.syllabus_versions (track, status);

-- Published/archived syllabus structure is immutable. Changes require a new draft version (clone_syllabus_version).
create function public.guard_published_syllabus()
returns trigger language plpgsql set search_path = public as $$
declare v_status text; v_id uuid;
begin
  if tg_table_name = 'chapters' then
    v_id := coalesce(new.syllabus_version_id, old.syllabus_version_id);
  elsif tg_table_name = 'topics' then
    select syllabus_version_id into v_id from chapters where id = coalesce(new.chapter_id, old.chapter_id);
  else
    select c.syllabus_version_id into v_id from topics t join chapters c on c.id = t.chapter_id
      where t.id = coalesce(new.topic_id, old.topic_id);
  end if;
  select status into v_status from syllabus_versions where id = v_id;
  if v_status is distinct from 'draft' and not (tg_op = 'DELETE' and v_status is null) then
    raise exception 'syllabus version is % and cannot be edited; clone it to a new draft', v_status using errcode = '23514';
  end if;
  return coalesce(new, old);
end $$;
create trigger chapters_guard before insert or update or delete on public.chapters for each row execute function public.guard_published_syllabus();
create trigger topics_guard before insert or update or delete on public.topics for each row execute function public.guard_published_syllabus();
create trigger outcomes_guard before insert or update or delete on public.learning_outcomes for each row execute function public.guard_published_syllabus();

-- Publishing is a controlled transition (audited): draft -> published, older published of same track -> archived.
create function public.publish_syllabus_version(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v public.syllabus_versions;
begin
  perform public.require_any_role(array['super_admin','academic_admin']::public.app_role[]);
  select * into v from syllabus_versions where id = _id for update;
  if v.id is null or v.status <> 'draft' then raise exception 'only a draft version can be published'; end if;
  if not exists (select 1 from chapters where syllabus_version_id = _id) then
    raise exception 'cannot publish an empty syllabus version';
  end if;
  perform set_config('app.allow_status_change','1',true);
  update syllabus_versions set status='archived' where track = v.track and status='published';
  update syllabus_versions set status='published', published_at=now() where id=_id;
  perform public.write_audit('publish_syllabus_version','syllabus_versions',_id::text, to_jsonb(v), null, null);
end $$;

create function public.clone_syllabus_version(_src uuid, _label text, _year smallint)
returns uuid language plpgsql security definer set search_path = public as $$
declare s public.syllabus_versions; nid uuid; c record; nc uuid; t record; nt uuid;
begin
  perform public.require_any_role(array['super_admin','academic_admin']::public.app_role[]);
  select * into s from syllabus_versions where id=_src;
  if s.id is null then raise exception 'source version not found'; end if;
  insert into syllabus_versions(track,label,academic_year,source_title,source_url,notes,created_by)
  values (s.track,_label,_year,s.source_title,s.source_url,'Cloned from: '||s.label, auth.uid()) returning id into nid;
  for c in select * from chapters where syllabus_version_id=_src loop
    insert into chapters(syllabus_version_id,subject_id,paper_id,origin_chapter_id,number,name_bn,name_en,sort,active)
    values (nid,c.subject_id,c.paper_id,c.id,c.number,c.name_bn,c.name_en,c.sort,c.active) returning id into nc;
    for t in select * from topics where chapter_id=c.id loop
      insert into topics(chapter_id,name_bn,sort) values (nc,t.name_bn,t.sort) returning id into nt;
      insert into learning_outcomes(topic_id,text_bn,sort) select nt,text_bn,sort from learning_outcomes where topic_id=t.id;
    end loop;
  end loop;
  perform public.write_audit('clone_syllabus_version','syllabus_versions',nid::text,null,jsonb_build_object('from',_src),null);
  return nid;
end $$;

-- RLS
do $$ declare t text; begin
  foreach t in array array['boards','edu_groups','subjects','subject_groups','papers','syllabus_versions','chapters','topics','learning_outcomes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy %I on public.%I for all to authenticated
      using (public.has_any_role(array['super_admin','academic_admin']::public.app_role[]))
      with check (public.has_any_role(array['super_admin','academic_admin']::public.app_role[]))$p$, t||'_admin_write', t);
  end loop;
  foreach t in array array['boards','edu_groups','subjects','subject_groups','papers'] loop
    execute format('create policy %I on public.%I for select to authenticated using (true)', t||'_read', t);
  end loop;
end $$;
create policy syllabus_read on public.syllabus_versions for select to authenticated
  using (status = 'published' or public.is_staff());
create policy chapters_read on public.chapters for select to authenticated
  using (public.is_staff() or exists (select 1 from public.syllabus_versions v where v.id = syllabus_version_id and v.status='published'));
create policy topics_read on public.topics for select to authenticated
  using (public.is_staff() or exists (select 1 from public.chapters c join public.syllabus_versions v on v.id=c.syllabus_version_id where c.id = chapter_id and v.status='published'));
create policy outcomes_read on public.learning_outcomes for select to authenticated
  using (public.is_staff() or exists (select 1 from public.topics t join public.chapters c on c.id=t.chapter_id join public.syllabus_versions v on v.id=c.syllabus_version_id where t.id = topic_id and v.status='published'));

-- Direct status changes on versions are blocked: use publish_syllabus_version.
create function public.guard_version_status()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op='UPDATE' and new.status is distinct from old.status and current_setting('app.allow_status_change', true) is distinct from '1' then
    raise exception 'use publish_syllabus_version to change status' using errcode='42501';
  end if;
  return new;
end $$;
create trigger syllabus_status_guard before update on public.syllabus_versions for each row execute function public.guard_version_status();

create function public.guard_version_delete()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.status <> 'draft' then raise exception 'published or archived versions cannot be deleted' using errcode='23514'; end if;
  return old;
end $$;
create trigger syllabus_delete_guard before delete on public.syllabus_versions for each row execute function public.guard_version_delete();

create trigger audit_boards after insert or update or delete on public.boards for each row execute function public.audit_row_change();
create trigger audit_subjects after insert or update or delete on public.subjects for each row execute function public.audit_row_change();
create trigger audit_versions after insert or update or delete on public.syllabus_versions for each row execute function public.audit_row_change();
create trigger audit_chapters after insert or update or delete on public.chapters for each row execute function public.audit_row_change();

revoke execute on function public.has_any_role(public.app_role[]), public.require_any_role(public.app_role[]),
  public.audit_row_change(), public.guard_published_syllabus(), public.guard_version_status(), public.guard_version_delete() from public, anon, authenticated;
revoke execute on function public.publish_syllabus_version(uuid), public.clone_syllabus_version(uuid,text,smallint) from public, anon;
grant execute on function public.has_any_role(public.app_role[]) to authenticated;
grant execute on function public.publish_syllabus_version(uuid), public.clone_syllabus_version(uuid,text,smallint) to authenticated;
