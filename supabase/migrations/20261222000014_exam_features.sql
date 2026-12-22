-- Custom tests, exam schedule, delayed result release, re-scoring after a key fix.
alter table public.exam_attempts alter column blueprint_id drop not null;
create unique index exam_one_open_custom on public.exam_attempts (user_id) where status = 'in_progress' and blueprint_id is null;
alter table public.exam_blueprints add column opens_at timestamptz, add column closes_at timestamptz, add column results_at timestamptz,
  add constraint exam_window check (opens_at is null or closes_at is null or closes_at > opens_at);

create function public._results_hidden(_bp uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from exam_blueprints where id = _bp and results_at > now())
$$;

create or replace function public._my_answers(_uid uuid)
returns table(question_id uuid, is_correct boolean, at timestamptz) language sql stable security definer set search_path = public as $$
  select a.question_id, a.is_correct, a.answered_at from practice_answers a join practice_sessions s on s.id = a.session_id
   where a.user_id = _uid and (s.feedback = 'instant' or s.status = 'completed')
  union all
  select ea.question_id, ea.selected_label = k.correct_label, e.submitted_at from exam_answers ea
    join exam_attempts e on e.id = ea.attempt_id join question_keys k on k.question_id = ea.question_id
   where e.user_id = _uid and e.status <> 'in_progress' and ea.selected_label is not null and not public._results_hidden(e.blueprint_id)
$$;

create or replace function public._xp_by_day(_uid uuid)
returns table(d date, xp int) language sql stable security definer set search_path = public as $$
  with ok as (
    select a.question_id q, (a.answered_at at time zone 'Asia/Dhaka')::date d from practice_answers a join practice_sessions s on s.id = a.session_id
     where a.user_id = _uid and a.is_correct and (s.feedback = 'instant' or s.status = 'completed') and coalesce(s.config->>'offline','') <> 'true'
    union
    select ea.question_id, (e.submitted_at at time zone 'Asia/Dhaka')::date from exam_answers ea join exam_attempts e on e.id = ea.attempt_id
      join question_keys k on k.question_id = ea.question_id
     where e.user_id = _uid and e.status <> 'in_progress' and ea.selected_label = k.correct_label and not public._results_hidden(e.blueprint_id)),
  base as (select d, least(count(*) * 10, 300)::int xp from ok group by d),
  bonus as (select (config->>'daily')::date d, 50 xp from practice_sessions where user_id = _uid and config ? 'daily' and status = 'completed')
  select d, sum(xp)::int from (select * from base union all select * from bonus) x group by d
$$;

create or replace function public.list_exams()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); trk public.edu_track; stale uuid;
begin
  perform public._assert_active();
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select track into trk from profiles where id = uid;
  for stale in select id from exam_attempts where user_id = uid and status = 'in_progress' and now() > deadline_at loop
    perform public._finalize_exam(stale);
  end loop;
  return jsonb_build_object(
    'exams', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'title', b.title, 'description', b.description, 'duration_min', b.duration_min,
        'total', (select sum(question_count) from exam_blueprint_rules where blueprint_id = b.id), 'negative_fraction', b.negative_fraction,
        'marks_per_question', b.marks_per_question, 'opens_at', b.opens_at, 'closes_at', b.closes_at, 'results_at', b.results_at,
        'window', case when b.opens_at > now() then 'upcoming' when b.closes_at <= now() then 'closed' else 'open' end,
        'taken', (b.closes_at is not null or b.results_at is not null) and exists (select 1 from exam_attempts a where a.user_id = uid and a.blueprint_id = b.id and a.status <> 'in_progress'),
        'ready', not exists (select 1 from exam_blueprint_rules r where r.blueprint_id = b.id and
                  (select count(*) from questions q where q.chapter_id = r.chapter_id and q.status = 'published') < r.question_count),
        'open_attempt', (select a.id from exam_attempts a where a.user_id = uid and a.blueprint_id = b.id and a.status = 'in_progress' and a.deadline_at > now())
      ) order by b.published_at desc), '[]'::jsonb) from exam_blueprints b where b.status = 'published' and (trk is null or b.track = trk)),
    'custom_open', (select id from exam_attempts where user_id = uid and blueprint_id is null and status = 'in_progress'),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.snapshot->>'title', 'status', a.status, 'submitted_at', a.submitted_at,
        'pending', public._results_hidden(a.blueprint_id),
        'score', case when public._results_hidden(a.blueprint_id) then null else a.score end, 'max_score', a.max_score,
        'correct', case when public._results_hidden(a.blueprint_id) then null else a.correct end, 'total', a.total) order by a.started_at desc), '[]'::jsonb)
      from (select * from exam_attempts where user_id = uid and status <> 'in_progress' order by started_at desc limit 20) a));
end $$;

create or replace function public.start_exam(_blueprint uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); b public.exam_blueprints; trk public.edu_track; ids uuid[] := '{}'; r record; picked uuid[]; aid uuid;
begin
  perform public._assert_active();
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select track into trk from profiles where id = uid;
  select * into b from exam_blueprints where id = _blueprint and status = 'published';
  if b.id is null or (trk is not null and b.track <> trk) then raise exception 'not_found'; end if;
  select id into aid from exam_attempts where user_id = uid and blueprint_id = _blueprint and status = 'in_progress';
  if aid is not null then
    if (select deadline_at from exam_attempts where id = aid) > now() then return aid; end if;
    perform public._finalize_exam(aid);
  end if;
  if b.opens_at > now() then raise exception 'not_open'; end if;
  if b.closes_at <= now() then raise exception 'closed'; end if;
  if (b.closes_at is not null or b.results_at is not null)
     and exists (select 1 from exam_attempts where user_id = uid and blueprint_id = _blueprint) then raise exception 'already_taken'; end if;
  for r in select * from exam_blueprint_rules where blueprint_id = _blueprint loop
    select coalesce(array_agg(x.id), '{}') into picked from (select q.id from questions q where q.chapter_id = r.chapter_id and q.status = 'published' order by random() limit r.question_count) x;
    if cardinality(picked) < r.question_count then raise exception 'not_enough_questions'; end if;
    ids := ids || picked;
  end loop;
  select coalesce(array_agg(x order by random()), '{}') into ids from unnest(ids) x;
  insert into exam_attempts(user_id, blueprint_id, snapshot, question_ids, deadline_at)
  values (uid, _blueprint, jsonb_build_object('title', b.title, 'duration_min', b.duration_min, 'marks_per_question', b.marks_per_question, 'negative_fraction', b.negative_fraction),
          ids, least(now() + make_interval(mins => b.duration_min), b.closes_at)) returning id into aid;
  return aid;
end $$;

create function public.start_custom_exam(_chapters uuid[], _count int, _minutes int, _negative numeric default 0)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); trk public.edu_track; ids uuid[]; aid uuid;
begin
  perform public._assert_active();
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if _count not between 5 and 100 or _minutes not between 5 and 180 or _negative not in (0, 0.25, 0.5)
     or coalesce(cardinality(_chapters),0) not between 1 and 50 then raise exception 'invalid_config'; end if;
  select id into aid from exam_attempts where user_id = uid and blueprint_id is null and status = 'in_progress';
  if aid is not null then
    if (select deadline_at from exam_attempts where id = aid) > now() then return aid; end if;
    perform public._finalize_exam(aid);
  end if;
  select track into trk from profiles where id = uid;
  select coalesce(array_agg(x.id), '{}') into ids from (
    select q.id from questions q join chapters c on c.id = q.chapter_id join syllabus_versions v on v.id = c.syllabus_version_id
     where q.status = 'published' and q.chapter_id = any(_chapters) and v.status = 'published' and v.track = trk
     order by random() limit _count) x;
  if cardinality(ids) < 5 then raise exception 'not_enough_questions'; end if;
  insert into exam_attempts(user_id, blueprint_id, snapshot, question_ids, deadline_at)
  values (uid, null, jsonb_build_object('title', 'নিজের টেস্ট', 'duration_min', _minutes, 'marks_per_question', 1, 'negative_fraction', _negative),
          ids, now() + make_interval(mins => _minutes)) returning id into aid;
  return aid;
end $$;

create or replace function public.get_exam_attempt(_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a public.exam_attempts; done boolean; hidden boolean; show boolean;
begin
  perform public._assert_active();
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into a from exam_attempts where id = _id and user_id = uid;
  if a.id is null then raise exception 'not_found'; end if;
  if a.status = 'in_progress' and now() > a.deadline_at then perform public._finalize_exam(_id); select * into a from exam_attempts where id = _id; end if;
  done := a.status <> 'in_progress';
  if done then perform public._assert_no_open_exam(); end if;
  hidden := done and public._results_hidden(a.blueprint_id);
  show := done and not hidden;
  return jsonb_build_object(
    'attempt', jsonb_build_object('id', a.id, 'status', a.status, 'title', a.snapshot->>'title', 'negative_fraction', (a.snapshot->>'negative_fraction')::numeric,
       'marks_per_question', (a.snapshot->>'marks_per_question')::numeric, 'total', cardinality(a.question_ids),
       'seconds_left', greatest(0, floor(extract(epoch from (a.deadline_at - now()))))::int,
       'pending', hidden, 'results_at', case when hidden then (select results_at from exam_blueprints where id = a.blueprint_id) end,
       'score', case when show then a.score end, 'max_score', a.max_score, 'correct', case when show then a.correct end,
       'wrong', case when show then a.wrong end, 'skipped', case when show then a.skipped end),
    'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'stem_bn', q.stem_bn, 'stem_image_path', q.stem_image_path, 'provenance', q.provenance,
        'options', (select coalesce(jsonb_agg(jsonb_build_object('label', o.label, 'text_bn', o.text_bn) order by o.label), '[]'::jsonb) from question_options o where o.question_id = q.id)
        ) || case when show then jsonb_build_object('correct_label', k.correct_label, 'explanation', k.explanation_bn) else '{}'::jsonb end
        order by array_position(a.question_ids, q.id)), '[]'::jsonb)
      from questions q left join question_keys k on k.question_id = q.id where q.id = any(a.question_ids)),
    'answers', (select coalesce(jsonb_object_agg(ea.question_id, jsonb_build_object('selected', ea.selected_label, 'marked', ea.marked)), '{}'::jsonb)
      from exam_answers ea where ea.attempt_id = _id));
end $$;

create function public.admin_set_exam_schedule(_id uuid, _opens timestamptz, _closes timestamptz, _results timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_any_role(array['super_admin','academic_admin','exam_manager']::public.app_role[]);
  update exam_blueprints set opens_at = _opens, closes_at = _closes, results_at = _results where id = _id and status <> 'archived';
  if not found then raise exception 'not_found'; end if;
  perform public.write_audit('blueprint_schedule', 'exam_blueprints', _id::text, null,
    jsonb_build_object('opens_at', _opens, 'closes_at', _closes, 'results_at', _results), null);
end $$;

do $$
declare d text := pg_get_functiondef('public.admin_list_blueprints()'::regprocedure);
begin
  if position('''total_questions''' in d) = 0 then raise exception 'patch target missing'; end if;
  execute replace(d, '''total_questions''', '''opens_at'', b.opens_at, ''closes_at'', b.closes_at, ''results_at'', b.results_at, ''total_questions''');
end $$;

-- After a wrong answer key has been corrected: recompute stored results. Labels must still mean the same option.
create function public.admin_rescore_question(_question uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare k int; np int; ne int;
begin
  perform public.require_any_role(array['super_admin','academic_admin']::public.app_role[]);
  select correct_label into k from question_keys where question_id = _question;
  if k is null or not exists (select 1 from questions where id = _question and status = 'published') then raise exception 'not_published'; end if;
  update practice_answers set is_correct = (selected_label = k) where question_id = _question and is_correct <> (selected_label = k);
  get diagnostics np = row_count;
  with s as (
    select e.id, count(*) filter (where ea.selected_label = qk.correct_label) c,
           count(*) filter (where ea.selected_label is not null and ea.selected_label <> qk.correct_label) w
      from exam_attempts e left join exam_answers ea on ea.attempt_id = e.id left join question_keys qk on qk.question_id = ea.question_id
     where e.status <> 'in_progress' and _question = any(e.question_ids) group by e.id)
  update exam_attempts e set correct = s.c, wrong = s.w, skipped = e.total - s.c - s.w,
      score = s.c * (e.snapshot->>'marks_per_question')::numeric - s.w * (e.snapshot->>'marks_per_question')::numeric * (e.snapshot->>'negative_fraction')::numeric
    from s where s.id = e.id and (e.correct <> s.c or e.wrong <> s.w);
  get diagnostics ne = row_count;
  perform public.write_audit('rescore_question', 'questions', _question::text, null, jsonb_build_object('practice', np, 'exams', ne), null);
  return jsonb_build_object('practice', np, 'exams', ne);
end $$;

revoke execute on function public._results_hidden(uuid) from public, anon, authenticated;
revoke execute on function public.start_custom_exam(uuid[],int,int,numeric), public.admin_set_exam_schedule(uuid,timestamptz,timestamptz,timestamptz),
  public.admin_rescore_question(uuid) from public, anon;
grant execute on function public.start_custom_exam(uuid[],int,int,numeric), public.admin_set_exam_schedule(uuid,timestamptz,timestamptz,timestamptz),
  public.admin_rescore_question(uuid) to authenticated;
