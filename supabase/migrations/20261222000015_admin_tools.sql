-- Question remapping to a new syllabus version, question quality analytics, private source attachments.
create function public.admin_remap_questions(_new_version uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.syllabus_versions; nq int; nr int;
begin
  perform public.require_any_role(array['super_admin','academic_admin']::public.app_role[]);
  select * into v from syllabus_versions where id = _new_version;
  if v.id is null or v.status <> 'published' then raise exception 'not_published'; end if;
  -- topic is matched by name inside the successor chapter, else cleared
  update questions q set chapter_id = c.id,
      topic_id = (select t2.id from topics t1 join topics t2 on t2.name_bn = t1.name_bn and t2.chapter_id = c.id where t1.id = q.topic_id limit 1),
      updated_at = now()
    from chapters c where c.syllabus_version_id = _new_version and c.origin_chapter_id = q.chapter_id;
  get diagnostics nq = row_count;
  update exam_blueprint_rules r set chapter_id = c.id from chapters c, exam_blueprints b
    where c.syllabus_version_id = _new_version and c.origin_chapter_id = r.chapter_id and b.id = r.blueprint_id and b.status <> 'archived';
  get diagnostics nr = row_count;
  perform public.write_audit('remap_questions', 'syllabus_versions', _new_version::text, null, jsonb_build_object('questions', nq, 'exam_rules', nr), null);
  return jsonb_build_object('questions', nq, 'rules', nr);
end $$;

-- First answer of each student per question; only questions with at least _min such answers (no small-sample statistics).
create function public.admin_question_quality(_min int default 20)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_any_role(array['super_admin','academic_admin','reviewer']::public.app_role[]);
  return (
    with firsts as (
      select distinct on (user_id, question_id) user_id, question_id, label from (
        select user_id, question_id, selected_label label, answered_at at from practice_answers
        union all
        select e.user_id, ea.question_id, ea.selected_label, e.submitted_at from exam_answers ea join exam_attempts e on e.id = ea.attempt_id
          where e.status <> 'in_progress' and ea.selected_label is not null) a
      order by user_id, question_id, at),
    per as (select question_id, label, count(*) n from firsts group by 1, 2),
    agg as (
      select p.question_id, sum(p.n)::int total, coalesce(sum(p.n) filter (where p.label = k.correct_label),0)::int correct,
             coalesce(max(p.n) filter (where p.label <> k.correct_label),0)::int top_wrong,
             jsonb_object_agg(p.label, p.n) dist, k.correct_label
        from per p join question_keys k on k.question_id = p.question_id group by p.question_id, k.correct_label)
    select coalesce(jsonb_agg(x order by x.suspect desc, x.percent), '[]'::jsonb) from (
      select q.id, q.stem_bn, a.total, round(100.0 * a.correct / a.total)::int percent, a.dist, a.correct_label,
             (a.top_wrong > a.correct) suspect
        from agg a join questions q on q.id = a.question_id
       where q.status = 'published' and a.total >= greatest(_min, 10)) x);
end $$;

create table public.question_attachments (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  path text not null unique check (path ~ '^[0-9a-f-]{36}\.(pdf|png|jpg|webp)$'),
  name text not null check (char_length(name) between 1 and 150),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index on public.question_attachments (question_id);
create index on public.question_attachments (created_by);
alter table public.question_attachments enable row level security;
revoke all on public.question_attachments from anon, authenticated;
grant select, insert on public.question_attachments to authenticated;
create policy attachments_staff_read on public.question_attachments for select to authenticated using (public.is_staff());
create policy attachments_editor_add on public.question_attachments for insert to authenticated
  with check (created_by = (select auth.uid()) and public.has_any_role(array['super_admin','academic_admin','question_editor']::public.app_role[]));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('source-files', 'source-files', false, 5242880, array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;
create policy source_files_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'source-files' and name ~ '^[0-9a-f-]{36}\.(pdf|png|jpg|webp)$'
              and public.has_any_role(array['super_admin','academic_admin','question_editor']::public.app_role[]));
create policy source_files_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'source-files' and public.has_any_role(array['super_admin','academic_admin','question_editor','reviewer']::public.app_role[]));

revoke execute on function public.admin_remap_questions(uuid), public.admin_question_quality(int) from public, anon;
grant execute on function public.admin_remap_questions(uuid), public.admin_question_quality(int) to authenticated;
