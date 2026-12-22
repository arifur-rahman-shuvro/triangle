-- 007 Mock exam engine: versioned-by-snapshot blueprints, timed attempts, server clock, server scoring.
-- Negative marking is per-blueprint data and OFF (0) by default. Students never read keys until an attempt is submitted.

create table public.exam_blueprints (
  id uuid primary key default gen_random_uuid(),
  track public.edu_track not null,
  title text not null check (char_length(title) between 3 and 120),
  description text check (char_length(description) <= 600),
  duration_min int not null check (duration_min between 5 and 300),
  marks_per_question numeric(5,2) not null default 1 check (marks_per_question > 0 and marks_per_question <= 10),
  negative_fraction numeric(4,3) not null default 0 check (negative_fraction between 0 and 1),  -- fraction of a question's marks lost per wrong answer
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index on public.exam_blueprints (track, status);
create index on public.exam_blueprints (created_by);

create table public.exam_blueprint_rules (
  id uuid primary key default gen_random_uuid(),
  blueprint_id uuid not null references public.exam_blueprints(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id),
  question_count int not null check (question_count between 1 and 100),
  unique (blueprint_id, chapter_id)
);
create index on public.exam_blueprint_rules (chapter_id);

create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  blueprint_id uuid not null references public.exam_blueprints(id),
  snapshot jsonb not null,                       -- title, duration, marks, negative at start time
  question_ids uuid[] not null,
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  status text not null default 'in_progress' check (status in ('in_progress','submitted','expired')),
  submitted_at timestamptz,
  total int, correct int, wrong int, skipped int, score numeric(8,2), max_score numeric(8,2)
);
create index on public.exam_attempts (user_id, started_at desc);
create index on public.exam_attempts (blueprint_id);
create unique index exam_one_open_per_blueprint on public.exam_attempts (user_id, blueprint_id) where status = 'in_progress';

create table public.exam_answers (
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  selected_label smallint,
  marked boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);
create index on public.exam_answers (question_id);

alter table public.exam_blueprints enable row level security;
alter table public.exam_blueprint_rules enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.exam_answers enable row level security;
revoke all on public.exam_blueprints, public.exam_blueprint_rules, public.exam_attempts, public.exam_answers from anon, authenticated;
grant select on public.exam_blueprints, public.exam_blueprint_rules, public.exam_attempts, public.exam_answers to authenticated;
create policy blueprints_staff_read on public.exam_blueprints for select to authenticated using (public.is_staff());
create policy rules_staff_read on public.exam_blueprint_rules for select to authenticated using (public.is_staff());
create policy attempts_own_read on public.exam_attempts for select to authenticated using (user_id = (select auth.uid()));
create policy exam_answers_own_read on public.exam_answers for select to authenticated
  using (exists (select 1 from public.exam_attempts a where a.id = attempt_id and a.user_id = (select auth.uid())));

-- ---------- admin ----------
create function public.admin_save_blueprint(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); bid uuid := nullif(p->>'id','')::uuid; b public.exam_blueprints; r jsonb; trk public.edu_track := (p->>'track')::public.edu_track;
begin
  perform public.require_any_role(array['super_admin','academic_admin','exam_manager']::public.app_role[]);
  if bid is null then
    insert into exam_blueprints(track,title,description,duration_min,marks_per_question,negative_fraction,created_by)
    values (trk, btrim(p->>'title'), nullif(btrim(coalesce(p->>'description','')),''), (p->>'duration_min')::int,
            coalesce((p->>'marks_per_question')::numeric,1), coalesce((p->>'negative_fraction')::numeric,0), uid) returning id into bid;
  else
    select * into b from exam_blueprints where id = bid;
    if b.id is null then raise exception 'not_found'; end if;
    if b.status <> 'draft' then raise exception 'only_draft_editable'; end if;
    update exam_blueprints set track = trk, title = btrim(p->>'title'), description = nullif(btrim(coalesce(p->>'description','')),''),
      duration_min = (p->>'duration_min')::int, marks_per_question = coalesce((p->>'marks_per_question')::numeric,1),
      negative_fraction = coalesce((p->>'negative_fraction')::numeric,0) where id = bid;
    delete from exam_blueprint_rules where blueprint_id = bid;
  end if;
  for r in select * from jsonb_array_elements(coalesce(p->'rules','[]'::jsonb)) loop
    if not exists (select 1 from chapters c join syllabus_versions v on v.id = c.syllabus_version_id where c.id = (r->>'chapter_id')::uuid and v.track = trk) then
      raise exception 'chapter_track_mismatch'; end if;
    insert into exam_blueprint_rules(blueprint_id, chapter_id, question_count) values (bid, (r->>'chapter_id')::uuid, (r->>'question_count')::int);
  end loop;
  perform public.write_audit('save_blueprint', 'exam_blueprints', bid::text, null, p - 'rules', null);
  return bid;
end $$;

create function public.admin_list_blueprints()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_any_role(array['super_admin','academic_admin','exam_manager']::public.app_role[]);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'title', b.title, 'track', b.track, 'status', b.status, 'duration_min', b.duration_min,
      'negative_fraction', b.negative_fraction, 'marks_per_question', b.marks_per_question,
      'total_questions', (select coalesce(sum(question_count),0) from exam_blueprint_rules where blueprint_id = b.id),
      'rules', (select coalesce(jsonb_agg(jsonb_build_object('chapter_id', r.chapter_id, 'count', r.question_count,
           'chapter', c.name_bn, 'available', (select count(*) from questions q where q.chapter_id = r.chapter_id and q.status = 'published'))), '[]'::jsonb)
           from exam_blueprint_rules r join chapters c on c.id = r.chapter_id where r.blueprint_id = b.id)) order by b.created_at desc), '[]'::jsonb)
    from exam_blueprints b);
end $$;

create function public.set_blueprint_status(_id uuid, _to text)
returns void language plpgsql security definer set search_path = public as $$
declare b public.exam_blueprints; short text;
begin
  perform public.require_any_role(array['super_admin','academic_admin','exam_manager']::public.app_role[]);
  select * into b from exam_blueprints where id = _id;
  if b.id is null then raise exception 'not_found'; end if;
  if _to = 'published' then
    if b.status <> 'draft' then raise exception 'only_draft_publishable'; end if;
    if not exists (select 1 from exam_blueprint_rules where blueprint_id = _id) then raise exception 'no_rules'; end if;
    select c.name_bn into short from exam_blueprint_rules r join chapters c on c.id = r.chapter_id
      where r.blueprint_id = _id and (select count(*) from questions q where q.chapter_id = r.chapter_id and q.status = 'published') < r.question_count limit 1;
    if short is not null then raise exception 'not_enough_questions: %', short; end if;
    update exam_blueprints set status = 'published', published_at = now() where id = _id;
  elsif _to = 'archived' then
    update exam_blueprints set status = 'archived' where id = _id;
  else raise exception 'invalid_status'; end if;
  perform public.write_audit('blueprint_' || _to, 'exam_blueprints', _id::text, jsonb_build_object('status', b.status), jsonb_build_object('status', _to), null);
end $$;

-- ---------- student ----------
create function public.list_exams()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); trk public.edu_track;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select track into trk from profiles where id = uid;
  return jsonb_build_object(
    'exams', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'title', b.title, 'description', b.description, 'duration_min', b.duration_min,
        'total', (select sum(question_count) from exam_blueprint_rules where blueprint_id = b.id), 'negative_fraction', b.negative_fraction,
        'marks_per_question', b.marks_per_question,
        'ready', not exists (select 1 from exam_blueprint_rules r where r.blueprint_id = b.id and
                  (select count(*) from questions q where q.chapter_id = r.chapter_id and q.status = 'published') < r.question_count),
        'open_attempt', (select a.id from exam_attempts a where a.user_id = uid and a.blueprint_id = b.id and a.status = 'in_progress' and a.deadline_at > now())
      ) order by b.published_at desc), '[]'::jsonb) from exam_blueprints b where b.status = 'published' and (trk is null or b.track = trk)),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.snapshot->>'title', 'status', a.status, 'submitted_at', a.submitted_at,
        'score', a.score, 'max_score', a.max_score, 'correct', a.correct, 'total', a.total) order by a.started_at desc), '[]'::jsonb)
      from (select * from exam_attempts where user_id = uid and status <> 'in_progress' order by started_at desc limit 20) a));
end $$;

-- internal: score and close an attempt. Idempotent. Not granted to clients.
create function public._finalize_exam(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts; c int; w int; tot int; mk numeric; neg numeric;
begin
  select * into a from exam_attempts where id = _id for update;
  if a.id is null or a.status <> 'in_progress' then return; end if;
  mk := (a.snapshot->>'marks_per_question')::numeric; neg := (a.snapshot->>'negative_fraction')::numeric; tot := cardinality(a.question_ids);
  select count(*) filter (where ea.selected_label = k.correct_label), count(*) filter (where ea.selected_label is not null and ea.selected_label <> k.correct_label)
    into c, w from exam_answers ea join question_keys k on k.question_id = ea.question_id where ea.attempt_id = _id;
  update exam_attempts set status = case when now() > deadline_at then 'expired' else 'submitted' end, submitted_at = now(),
    total = tot, correct = c, wrong = w, skipped = tot - c - w, score = c * mk - w * mk * neg, max_score = tot * mk where id = _id;
end $$;

create function public.start_exam(_blueprint uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); b public.exam_blueprints; trk public.edu_track; ids uuid[] := '{}'; r record; picked uuid[]; aid uuid;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select track into trk from profiles where id = uid;
  select * into b from exam_blueprints where id = _blueprint and status = 'published';
  if b.id is null or (trk is not null and b.track <> trk) then raise exception 'not_found'; end if;
  -- close an overdue attempt, resume a live one
  select id into aid from exam_attempts where user_id = uid and blueprint_id = _blueprint and status = 'in_progress';
  if aid is not null then
    if (select deadline_at from exam_attempts where id = aid) > now() then return aid; end if;
    perform public._finalize_exam(aid);
  end if;
  for r in select * from exam_blueprint_rules where blueprint_id = _blueprint loop
    select coalesce(array_agg(x.id), '{}') into picked from (select q.id from questions q where q.chapter_id = r.chapter_id and q.status = 'published' order by random() limit r.question_count) x;
    if cardinality(picked) < r.question_count then raise exception 'not_enough_questions'; end if;
    ids := ids || picked;
  end loop;
  select coalesce(array_agg(x order by random()), '{}') into ids from unnest(ids) x;
  insert into exam_attempts(user_id, blueprint_id, snapshot, question_ids, deadline_at)
  values (uid, _blueprint, jsonb_build_object('title', b.title, 'duration_min', b.duration_min, 'marks_per_question', b.marks_per_question, 'negative_fraction', b.negative_fraction),
          ids, now() + make_interval(mins => b.duration_min)) returning id into aid;
  return aid;
end $$;

create function public.get_exam_attempt(_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a public.exam_attempts; done boolean;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into a from exam_attempts where id = _id and user_id = uid;
  if a.id is null then raise exception 'not_found'; end if;
  if a.status = 'in_progress' and now() > a.deadline_at then perform public._finalize_exam(_id); select * into a from exam_attempts where id = _id; end if;
  done := a.status <> 'in_progress';
  return jsonb_build_object(
    'attempt', jsonb_build_object('id', a.id, 'status', a.status, 'title', a.snapshot->>'title', 'negative_fraction', (a.snapshot->>'negative_fraction')::numeric,
       'marks_per_question', (a.snapshot->>'marks_per_question')::numeric, 'total', cardinality(a.question_ids),
       'seconds_left', greatest(0, floor(extract(epoch from (a.deadline_at - now()))))::int,
       'score', a.score, 'max_score', a.max_score, 'correct', a.correct, 'wrong', a.wrong, 'skipped', a.skipped),
    'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'stem_bn', q.stem_bn, 'stem_image_path', q.stem_image_path, 'provenance', q.provenance,
        'options', (select coalesce(jsonb_agg(jsonb_build_object('label', o.label, 'text_bn', o.text_bn) order by o.label), '[]'::jsonb) from question_options o where o.question_id = q.id)
        ) || case when done then jsonb_build_object('correct_label', k.correct_label, 'explanation', k.explanation_bn) else '{}'::jsonb end
        order by array_position(a.question_ids, q.id)), '[]'::jsonb)
      from questions q left join question_keys k on k.question_id = q.id where q.id = any(a.question_ids)),
    'answers', (select coalesce(jsonb_object_agg(ea.question_id, jsonb_build_object('selected', ea.selected_label, 'marked', ea.marked)), '{}'::jsonb)
      from exam_answers ea where ea.attempt_id = _id));
end $$;

-- Autosave. _label null clears the answer. Rejected after the server deadline (5s network grace).
create function public.save_exam_answer(_attempt uuid, _question uuid, _label smallint, _marked boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a public.exam_attempts;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into a from exam_attempts where id = _attempt and user_id = uid;
  if a.id is null then raise exception 'not_found'; end if;
  if a.status <> 'in_progress' then raise exception 'attempt_closed'; end if;
  if now() > a.deadline_at + interval '5 seconds' then perform public._finalize_exam(_attempt); raise exception 'time_up'; end if;
  if not (_question = any(a.question_ids)) then raise exception 'question_not_in_attempt'; end if;
  if _label is not null and not exists (select 1 from question_options where question_id = _question and label = _label) then raise exception 'invalid_option'; end if;
  insert into exam_answers(attempt_id, question_id, selected_label, marked) values (_attempt, _question, _label, coalesce(_marked, false))
  on conflict (attempt_id, question_id) do update set selected_label = excluded.selected_label, marked = excluded.marked, updated_at = now();
  return jsonb_build_object('ok', true, 'seconds_left', greatest(0, floor(extract(epoch from (a.deadline_at - now()))))::int);
end $$;

create function public.submit_exam(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from exam_attempts where id = _id and user_id = uid) then raise exception 'not_found'; end if;
  perform public._finalize_exam(_id);   -- idempotent: a second call changes nothing
end $$;

revoke execute on function public._finalize_exam(uuid) from public, anon, authenticated;
revoke execute on function public.admin_save_blueprint(jsonb), public.admin_list_blueprints(), public.set_blueprint_status(uuid,text), public.list_exams(),
  public.start_exam(uuid), public.get_exam_attempt(uuid), public.save_exam_answer(uuid,uuid,smallint,boolean), public.submit_exam(uuid) from public, anon;
grant execute on function public.admin_save_blueprint(jsonb), public.admin_list_blueprints(), public.set_blueprint_status(uuid,text), public.list_exams(),
  public.start_exam(uuid), public.get_exam_attempt(uuid), public.save_exam_answer(uuid,uuid,smallint,boolean), public.submit_exam(uuid) to authenticated;
