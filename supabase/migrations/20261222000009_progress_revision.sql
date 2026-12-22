-- 009 Progress analytics, spaced revision, and no key reveal while the student has a live exam.

create function public._assert_no_open_exam()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from exam_attempts where user_id = auth.uid() and status = 'in_progress' and deadline_at > now()) then
    raise exception 'exam_in_progress';
  end if;
end $$;

-- Practice and reveal RPCs could otherwise be used to read keys of the running exam's questions.
do $patch$
declare f regprocedure; def text; patched text;
begin
  foreach f in array array['public.start_practice_session(text,uuid,uuid,uuid,uuid,smallint,smallint,int,text)','public.get_practice_session(uuid)',
      'public.submit_practice_answer(uuid,uuid,smallint,int)','public.complete_practice_session(uuid)','public.reveal_question(uuid,smallint)']::regprocedure[] loop
    def := pg_get_functiondef(f);
    patched := regexp_replace(def, E'\nbegin\n', E'\nbegin\n  perform public._assert_no_open_exam();\n');
    if patched = def then raise exception 'could not patch %', f; end if;
    execute patched;
  end loop;
  def := pg_get_functiondef('public.get_exam_attempt(uuid)'::regprocedure);
  patched := replace(def, $a$done := a.status <> 'in_progress';$a$, $b$done := a.status <> 'in_progress';
  if done then perform public._assert_no_open_exam(); end if;$b$);
  if patched = def then raise exception 'could not patch get_exam_attempt'; end if;
  execute patched;
end $patch$;

-- Every graded answer of one user. Unfinished "answers at the end" sessions and running exams are excluded.
create function public._my_answers(_uid uuid)
returns table(question_id uuid, is_correct boolean, at timestamptz) language sql stable security definer set search_path = public as $$
  select a.question_id, a.is_correct, a.answered_at from practice_answers a join practice_sessions s on s.id = a.session_id
   where a.user_id = _uid and (s.feedback = 'instant' or s.status = 'completed')
  union all
  select ea.question_id, ea.selected_label = k.correct_label, e.submitted_at from exam_answers ea
    join exam_attempts e on e.id = ea.attempt_id join question_keys k on k.question_id = ea.question_id
   where e.user_id = _uid and e.status <> 'in_progress' and ea.selected_label is not null
$$;

-- Spaced revision for questions ever missed: due 1, 3, 7, 14 days apart; each step needs a correct answer on a new (Asia/Dhaka) day.
create function public._revision_state(_uid uuid)
returns table(question_id uuid, step int, due_on date) language sql stable security definer set search_path = public as $$
  with a as (select question_id, is_correct, (at at time zone 'Asia/Dhaka')::date d from public._my_answers(_uid)),
  w as (select question_id, max(d) wrong_day from a where not is_correct group by question_id),
  s as (select w.question_id, w.wrong_day, count(distinct a.d)::int step, max(a.d) last_right
          from w left join a on a.question_id = w.question_id and a.is_correct and a.d > w.wrong_day group by 1, 2)
  select s.question_id, s.step, coalesce(s.last_right, s.wrong_day) + (array[1,3,7,14])[s.step + 1]
    from s join questions q on q.id = s.question_id join chapters c on c.id = q.chapter_id join syllabus_versions v on v.id = c.syllabus_version_id
   where s.step < 4 and q.status = 'published' and v.status = 'published'
$$;

create function public.my_progress()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); today date := (now() at time zone 'Asia/Dhaka')::date;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'chapters', (select coalesce(jsonb_agg(to_jsonb(t) order by t.subject, t.number), '[]'::jsonb) from (
        select c.id, s.name_bn as subject, c.number, c.name_bn as name, count(*)::int answered, (count(*) filter (where a.is_correct))::int correct,
               count(distinct a.question_id)::int unique_questions, count(distinct (a.at at time zone 'Asia/Dhaka')::date)::int days
          from public._my_answers(uid) a join questions q on q.id = a.question_id join chapters c on c.id = q.chapter_id join subjects s on s.id = c.subject_id
         group by c.id, s.name_bn, c.number, c.name_bn) t),
    'topics', (select coalesce(jsonb_agg(to_jsonb(t) order by t.chapter_id, t.name), '[]'::jsonb) from (
        select tp.id, tp.chapter_id, tp.name_bn as name, count(*)::int answered, (count(*) filter (where a.is_correct))::int correct
          from public._my_answers(uid) a join questions q on q.id = a.question_id join topics tp on tp.id = q.topic_id
         group by tp.id, tp.chapter_id, tp.name_bn) t),
    'revision', (select jsonb_build_object('due', count(*) filter (where due_on <= today), 'later', count(*) filter (where due_on > today),
        'next_due', min(due_on) filter (where due_on > today)) from public._revision_state(uid)));
end $$;

create function public.start_revision(_count int default 10)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); ids uuid[]; sid uuid;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public._assert_no_open_exam();
  select coalesce(array_agg(question_id), '{}') into ids from (
    select question_id from public._revision_state(uid) where due_on <= (now() at time zone 'Asia/Dhaka')::date
     order by due_on, random() limit least(greatest(coalesce(_count,10),1),50)) x;
  if cardinality(ids) = 0 then raise exception 'no_questions'; end if;
  insert into practice_sessions(user_id, mode, feedback, config, question_ids) values (uid, 'wrong', 'instant', '{"revision": true}'::jsonb, ids) returning id into sid;
  return sid;
end $$;

revoke execute on function public._assert_no_open_exam(), public._my_answers(uuid), public._revision_state(uuid) from public, anon, authenticated;
revoke execute on function public.my_progress(), public.start_revision(int) from public, anon;
grant execute on function public.my_progress(), public.start_revision(int) to authenticated;
