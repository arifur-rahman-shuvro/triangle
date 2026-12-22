-- 008 Make deadline closing persist (007 raised after finalizing, which rolled it back).
create or replace function public.list_exams()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); trk public.edu_track; stale uuid;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select track into trk from profiles where id = uid;
  -- close this user's overdue attempts so they show up in history
  for stale in select id from exam_attempts where user_id = uid and status = 'in_progress' and now() > deadline_at loop
    perform public._finalize_exam(stale);
  end loop;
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

create or replace function public.save_exam_answer(_attempt uuid, _question uuid, _label smallint, _marked boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a public.exam_attempts;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into a from exam_attempts where id = _attempt and user_id = uid;
  if a.id is null then raise exception 'not_found'; end if;
  if a.status <> 'in_progress' then raise exception 'attempt_closed'; end if;
  if now() > a.deadline_at + interval '5 seconds' then
    perform public._finalize_exam(_attempt);  -- returned, not raised: an exception would roll the close back
    return jsonb_build_object('ok', false, 'error', 'time_up');
  end if;
  if not (_question = any(a.question_ids)) then raise exception 'question_not_in_attempt'; end if;
  if _label is not null and not exists (select 1 from question_options where question_id = _question and label = _label) then raise exception 'invalid_option'; end if;
  insert into exam_answers(attempt_id, question_id, selected_label, marked) values (_attempt, _question, _label, coalesce(_marked, false))
  on conflict (attempt_id, question_id) do update set selected_label = excluded.selected_label, marked = excluded.marked, updated_at = now();
  return jsonb_build_object('ok', true, 'seconds_left', greatest(0, floor(extract(epoch from (a.deadline_at - now()))))::int);
end $$;

