-- 006 Practice engine: sessions, server-side answer checking, bookmarks, reports, activity.
-- Students never read answer keys directly; keys are revealed by RPCs only after an answer (or session end).

create table public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('quick','chapter','topic','board','custom','wrong','bookmarks')),
  feedback text not null default 'instant' check (feedback in ('instant','end')),
  config jsonb not null default '{}'::jsonb,
  question_ids uuid[] not null,
  status text not null default 'in_progress' check (status in ('in_progress','completed')),
  started_at timestamptz not null default now(),
  completed_at timestamptz
);
create index on public.practice_sessions (user_id, started_at desc);

create table public.practice_answers (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.practice_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  question_version int not null,
  selected_label smallint not null,
  is_correct boolean not null,
  time_ms int check (time_ms between 0 and 3600000),
  answered_at timestamptz not null default now(),
  unique (session_id, question_id)
);
create index on public.practice_answers (user_id, answered_at desc);
create index on public.practice_answers (user_id, question_id, answered_at desc);
create index on public.practice_answers (question_id);

create table public.bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index on public.bookmarks (question_id);

create table public.question_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  reason text not null check (reason in ('wrong_answer','typo','unclear','out_of_syllabus','other')),
  note text check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now(),
  resolved_by uuid references auth.users(id),
  resolved_at timestamptz,
  resolution_note text check (char_length(resolution_note) <= 500)
);
create unique index question_reports_one_open on public.question_reports (user_id, question_id) where status = 'open';
create index on public.question_reports (status, created_at desc);
create index on public.question_reports (question_id);
create index on public.question_reports (resolved_by);

alter table public.practice_sessions enable row level security;
alter table public.practice_answers enable row level security;
alter table public.bookmarks enable row level security;
alter table public.question_reports enable row level security;
revoke all on public.practice_sessions, public.practice_answers, public.bookmarks, public.question_reports from anon, authenticated;
grant select on public.practice_sessions, public.practice_answers, public.question_reports to authenticated;
grant select, insert, delete on public.bookmarks to authenticated;
create policy sessions_own_read on public.practice_sessions for select to authenticated using (user_id = (select auth.uid()));
create policy answers_own_read on public.practice_answers for select to authenticated using (user_id = (select auth.uid()));
create policy bookmarks_own_read on public.bookmarks for select to authenticated using (user_id = (select auth.uid()));
create policy bookmarks_own_insert on public.bookmarks for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.questions q where q.id = question_id));  -- questions RLS: only visible (published) ones
create policy bookmarks_own_delete on public.bookmarks for delete to authenticated using (user_id = (select auth.uid()));
create policy reports_own_read on public.question_reports for select to authenticated using (user_id = (select auth.uid()));

create function public.start_practice_session(
  _mode text, _chapter uuid default null, _topic uuid default null, _subject uuid default null, _board uuid default null,
  _year smallint default null, _difficulty smallint default null, _count int default 10, _feedback text default 'instant')
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); trk public.edu_track; ids uuid[]; sid uuid; n int := least(greatest(coalesce(_count,10),1),50);
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if _mode not in ('quick','chapter','topic','board','custom','wrong','bookmarks') then raise exception 'invalid mode'; end if;
  if _feedback not in ('instant','end') then raise exception 'invalid feedback'; end if;
  if _mode = 'chapter' and _chapter is null then raise exception 'chapter required'; end if;
  if _mode = 'topic' and _topic is null then raise exception 'topic required'; end if;
  select track into trk from profiles where id = uid;
  select coalesce(array_agg(x.id), '{}') into ids from (
    select q.id from questions q
      join chapters c on c.id = q.chapter_id join syllabus_versions v on v.id = c.syllabus_version_id
    where q.status = 'published' and v.status = 'published'
      and (trk is null or v.track = trk)
      and (_chapter is null or q.chapter_id = _chapter) and (_topic is null or q.topic_id = _topic)
      and (_subject is null or c.subject_id = _subject) and (_difficulty is null or q.difficulty = _difficulty)
      and (_mode <> 'board' or q.provenance = 'board_exact')
      and (_board is null or q.source_board_id = _board) and (_year is null or q.source_year = _year)
      and (_mode <> 'wrong' or q.id in (
            select l.question_id from (select distinct on (question_id) question_id, is_correct from practice_answers
                                       where user_id = uid order by question_id, answered_at desc) l where not l.is_correct))
      and (_mode <> 'bookmarks' or q.id in (select question_id from bookmarks where user_id = uid))
    order by random() limit n) x;
  if cardinality(ids) = 0 then raise exception 'no_questions'; end if;
  insert into practice_sessions(user_id, mode, feedback, config, question_ids)
  values (uid, _mode, _feedback, jsonb_strip_nulls(jsonb_build_object('chapter',_chapter,'topic',_topic,'subject',_subject,'board',_board,'year',_year,'difficulty',_difficulty,'count',n)), ids)
  returning id into sid;
  return sid;
end $$;

create function public.get_practice_session(_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); s public.practice_sessions; reveal boolean;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from practice_sessions where id = _id and user_id = uid;
  if s.id is null then raise exception 'not_found'; end if;
  reveal := s.feedback = 'instant' or s.status = 'completed';
  return jsonb_build_object(
    'session', jsonb_build_object('id', s.id, 'mode', s.mode, 'feedback', s.feedback, 'status', s.status, 'total', cardinality(s.question_ids)),
    'questions', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.id, 'stem_bn', q.stem_bn, 'stem_image_path', q.stem_image_path, 'provenance', q.provenance, 'difficulty', q.difficulty,
        'board', b.name_bn, 'year', q.source_year, 'source_note', q.source_note,
        'options', (select jsonb_agg(jsonb_build_object('label', o.label, 'text_bn', o.text_bn) order by o.label) from question_options o where o.question_id = q.id),
        'bookmarked', exists (select 1 from bookmarks bm where bm.user_id = uid and bm.question_id = q.id)) order by t.ord), '[]'::jsonb)
      from unnest(s.question_ids) with ordinality t(qid, ord) join questions q on q.id = t.qid left join boards b on b.id = q.source_board_id),
    'answers', (select coalesce(jsonb_object_agg(a.question_id::text,
        jsonb_build_object('selected', a.selected_label, 'time_ms', a.time_ms) ||
        case when reveal then jsonb_build_object('correct', a.is_correct, 'correct_label', k.correct_label, 'explanation', k.explanation_bn, 'rationales', k.rationales) else '{}'::jsonb end), '{}'::jsonb)
      from practice_answers a join question_keys k on k.question_id = a.question_id where a.session_id = s.id));
end $$;

create function public.submit_practice_answer(_session uuid, _question uuid, _label smallint, _time_ms int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s public.practice_sessions; k public.question_keys; a public.practice_answers; ver int;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from practice_sessions where id = _session and user_id = uid;
  if s.id is null then raise exception 'not_found'; end if;
  if s.status <> 'in_progress' then raise exception 'session_completed'; end if;
  if not (_question = any(s.question_ids)) then raise exception 'question_not_in_session'; end if;
  if not exists (select 1 from question_options where question_id = _question and label = _label) then raise exception 'invalid_option'; end if;
  select * into k from question_keys where question_id = _question;
  select version into ver from questions where id = _question;
  if s.feedback = 'instant' then
    -- Answer is final once feedback has been shown; resubmitting returns the original answer (idempotent).
    insert into practice_answers(session_id, user_id, question_id, question_version, selected_label, is_correct, time_ms)
    values (_session, uid, _question, ver, _label, _label = k.correct_label, _time_ms) on conflict (session_id, question_id) do nothing;
  else
    insert into practice_answers(session_id, user_id, question_id, question_version, selected_label, is_correct, time_ms)
    values (_session, uid, _question, ver, _label, _label = k.correct_label, _time_ms)
    on conflict (session_id, question_id) do update set selected_label = excluded.selected_label, is_correct = excluded.is_correct,
      time_ms = excluded.time_ms, question_version = excluded.question_version, answered_at = now();
  end if;
  select * into a from practice_answers where session_id = _session and question_id = _question;
  return jsonb_build_object('selected', a.selected_label) ||
    case when s.feedback = 'instant' then jsonb_build_object('correct', a.is_correct, 'correct_label', k.correct_label, 'explanation', k.explanation_bn, 'rationales', k.rationales) else '{}'::jsonb end;
end $$;

create function public.complete_practice_session(_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s public.practice_sessions; total int; answered int; correct int;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from practice_sessions where id = _id and user_id = uid;
  if s.id is null then raise exception 'not_found'; end if;
  update practice_sessions set status = 'completed', completed_at = coalesce(completed_at, now()) where id = _id;
  total := cardinality(s.question_ids);
  select count(*), count(*) filter (where is_correct) into answered, correct from practice_answers where session_id = _id;
  return jsonb_build_object('total', total, 'answered', answered, 'correct', correct, 'wrong', answered - correct, 'skipped', total - answered,
    'accuracy', case when answered > 0 then round(correct * 100.0 / answered, 1) end,
    'time_ms', (select coalesce(sum(time_ms), 0) from practice_answers where session_id = _id),
    'mode', s.mode,
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'question_id', q.id, 'stem_bn', q.stem_bn, 'selected', a.selected_label, 'is_correct', a.is_correct,
        'correct_label', k.correct_label, 'explanation', k.explanation_bn, 'rationales', k.rationales,
        'options', (select jsonb_agg(jsonb_build_object('label', o.label, 'text_bn', o.text_bn) order by o.label) from question_options o where o.question_id = q.id)
      ) order by t.ord), '[]'::jsonb)
      from unnest(s.question_ids) with ordinality t(qid, ord) join questions q on q.id = t.qid
      join question_keys k on k.question_id = q.id
      left join practice_answers a on a.session_id = _id and a.question_id = q.id));
end $$;

create function public.reveal_question(_id uuid, _label smallint default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k public.question_keys;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select k2.* into k from question_keys k2 join questions q on q.id = k2.question_id
    join chapters c on c.id = q.chapter_id join syllabus_versions v on v.id = c.syllabus_version_id
  where q.id = _id and q.status = 'published' and v.status = 'published';
  if k.question_id is null then raise exception 'not_found'; end if;
  return jsonb_build_object('correct_label', k.correct_label, 'explanation', k.explanation_bn, 'rationales', k.rationales,
                            'correct', case when _label is not null then _label = k.correct_label end);
end $$;

create function public.report_question(_question uuid, _reason text, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from questions where id = _question and status = 'published') then raise exception 'not_found'; end if;
  if (select count(*) from question_reports where user_id = uid and created_at > now() - interval '1 day') >= 20 then raise exception 'rate_limited'; end if;
  begin
    insert into question_reports(user_id, question_id, reason, note) values (uid, _question, _reason, nullif(left(btrim(_note), 500), ''));
  exception when unique_violation then raise exception 'already_reported'; end;
end $$;

create function public.list_reports(_status text default 'open')
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_any_role(array['super_admin','academic_admin','question_editor','reviewer','support']::public.app_role[]);
  return (select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) from (
    select r.id, r.question_id, r.reason, r.note, r.status, r.created_at, left(q.stem_bn, 160) as stem,
      (select count(*) from question_reports r2 where r2.question_id = r.question_id and r2.status = 'open') as open_for_question
    from question_reports r join questions q on q.id = r.question_id
    where r.status = _status order by r.created_at desc limit 100) t);
end $$;

create function public.resolve_report(_id uuid, _status text, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_any_role(array['super_admin','academic_admin','question_editor','reviewer','support']::public.app_role[]);
  if _status not in ('resolved','dismissed') then raise exception 'invalid status'; end if;
  update question_reports set status = _status, resolved_by = auth.uid(), resolved_at = now(), resolution_note = nullif(left(btrim(_note), 500), '')
  where id = _id and status = 'open';
  if not found then raise exception 'not_found'; end if;
  perform public.write_audit('resolve_report', 'question_reports', _id::text, null, jsonb_build_object('status', _status), _note);
end $$;

create function public.my_activity()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); today date := (now() at time zone 'Asia/Dhaka')::date; d date; streak int := 0;
  today_n int; total_n int; correct_n int; goal smallint;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select count(*) filter (where (answered_at at time zone 'Asia/Dhaka')::date = today), count(*), count(*) filter (where is_correct)
    into today_n, total_n, correct_n from practice_answers where user_id = uid;
  select daily_goal into goal from profiles where id = uid;
  d := case when exists (select 1 from practice_answers where user_id = uid and (answered_at at time zone 'Asia/Dhaka')::date = today) then today else today - 1 end;
  while exists (select 1 from practice_answers where user_id = uid and (answered_at at time zone 'Asia/Dhaka')::date = d) loop
    streak := streak + 1; d := d - 1;
  end loop;
  return jsonb_build_object('today_answered', today_n, 'total_answered', total_n, 'total_correct', correct_n, 'streak_days', streak, 'daily_goal', goal,
    'in_progress', (select id from practice_sessions where user_id = uid and status = 'in_progress' order by started_at desc limit 1));
end $$;

create function public.syllabus_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); trk public.edu_track; vid uuid; res jsonb;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select track into trk from profiles where id = uid;
  if trk is null then return '[]'::jsonb; end if;
  select id into vid from syllabus_versions where track = trk and status = 'published' limit 1;
  if vid is null then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object('subject_id', s.id, 'name_bn', s.name_bn, 'chapters', (
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'number', c.number, 'name_bn', c.name_bn, 'paper', p.name_bn,
          'question_count', (select count(*) from questions q where q.chapter_id = c.id and q.status = 'published'),
          'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name_bn', t.name_bn,
                'question_count', (select count(*) from questions q where q.topic_id = t.id and q.status = 'published')) order by t.sort, t.name_bn), '[]'::jsonb)
                from topics t where t.chapter_id = c.id)) order by p.sort nulls first, c.number), '[]'::jsonb)
      from chapters c left join papers p on p.id = c.paper_id where c.syllabus_version_id = vid and c.subject_id = s.id and c.active)
    ) order by s.sort, s.name_bn), '[]'::jsonb) into res
  from subjects s where s.active and exists (select 1 from chapters c where c.syllabus_version_id = vid and c.subject_id = s.id);
  return res;
end $$;

revoke execute on function public.start_practice_session(text,uuid,uuid,uuid,uuid,smallint,smallint,int,text), public.get_practice_session(uuid),
  public.submit_practice_answer(uuid,uuid,smallint,int), public.complete_practice_session(uuid), public.reveal_question(uuid,smallint),
  public.report_question(uuid,text,text), public.list_reports(text), public.resolve_report(uuid,text,text), public.my_activity(), public.syllabus_overview()
  from public, anon;
grant execute on function public.start_practice_session(text,uuid,uuid,uuid,uuid,smallint,smallint,int,text), public.get_practice_session(uuid),
  public.submit_practice_answer(uuid,uuid,smallint,int), public.complete_practice_session(uuid), public.reveal_question(uuid,smallint),
  public.report_question(uuid,text,text), public.list_reports(text), public.resolve_report(uuid,text,text), public.my_activity(), public.syllabus_overview()
  to authenticated;
