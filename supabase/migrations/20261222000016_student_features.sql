-- Study plan date, confidence and mistake tags, friend challenge (code only, no names or chat), weekly rest day.
alter table public.profiles add column exam_date date check (exam_date between '2026-01-01' and '2100-01-01');
grant update (exam_date) on public.profiles to authenticated;

create table public.answer_confidence (
  session_id uuid not null references public.practice_sessions(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sure boolean not null,
  primary key (session_id, question_id)
);
create table public.mistake_reasons (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  reason text not null check (reason in ('concept','memory','careless','misread')),
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index on public.answer_confidence (user_id);
create index on public.answer_confidence (question_id);
create index on public.mistake_reasons (question_id);
alter table public.answer_confidence enable row level security;
alter table public.mistake_reasons enable row level security;
revoke all on public.answer_confidence, public.mistake_reasons from anon, authenticated;
grant select, insert, update on public.answer_confidence, public.mistake_reasons to authenticated;
create policy confidence_own on public.answer_confidence for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.practice_sessions s where s.id = session_id and s.user_id = (select auth.uid()) and question_id = any(s.question_ids)));
create policy mistakes_own on public.mistake_reasons for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.challenges (
  code text primary key,
  creator uuid not null references auth.users(id) on delete cascade,
  track public.edu_track not null,
  question_ids uuid[] not null,
  created_at timestamptz not null default now()
);
create table public.challenge_entries (
  code text not null references public.challenges(code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.practice_sessions(id) on delete cascade,
  primary key (code, user_id)
);
create index on public.challenges (creator, created_at);
create index on public.challenge_entries (user_id);
create index on public.challenge_entries (session_id);
alter table public.challenges enable row level security;
alter table public.challenge_entries enable row level security;
revoke all on public.challenges, public.challenge_entries from anon, authenticated;

create function public.create_challenge(_session uuid)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s public.practice_sessions; c text; trk public.edu_track;
begin
  perform public._assert_active();
  perform public._assert_no_open_exam();
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into s from practice_sessions where id = _session and user_id = uid and status = 'completed';
  if s.id is null then raise exception 'not_found'; end if;
  if cardinality(s.question_ids) < 5 then raise exception 'too_short'; end if;
  select code into c from challenge_entries where user_id = uid and session_id = _session;
  if c is not null then return c; end if;
  if (select count(*) from challenges where creator = uid and created_at > now() - interval '1 day') >= 10 then raise exception 'limit'; end if;
  select track into trk from profiles where id = uid;
  c := upper(substr(md5(gen_random_uuid()::text), 1, 8));
  insert into challenges(code, creator, track, question_ids) values (c, uid, trk, s.question_ids);
  insert into challenge_entries(code, user_id, session_id) values (c, uid, _session);
  return c;
end $$;

create function public.join_challenge(_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); ch public.challenges; sid uuid; ids uuid[];
begin
  perform public._assert_active();
  perform public._assert_no_open_exam();
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into ch from challenges where code = upper(btrim(_code)) and created_at > now() - interval '14 days';
  if ch.code is null or ch.track is distinct from (select track from profiles where id = uid) then raise exception 'not_found'; end if;
  select session_id into sid from challenge_entries where code = ch.code and user_id = uid;
  if sid is not null then return sid; end if;
  select coalesce(array_agg(q.id order by t.ord), '{}') into ids from unnest(ch.question_ids) with ordinality t(qid, ord)
    join questions q on q.id = t.qid and q.status = 'published';
  if cardinality(ids) < 5 then raise exception 'not_found'; end if;
  insert into practice_sessions(user_id, mode, feedback, config, question_ids)
  values (uid, 'custom', 'end', jsonb_build_object('challenge', ch.code), ids) returning id into sid;
  insert into challenge_entries(code, user_id, session_id) values (ch.code, uid, sid);
  return sid;
end $$;

-- Only participants see results; others appear as the same anonymous alias as on the leaderboard.
create function public.challenge_board(_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  perform public._assert_active();
  if not exists (select 1 from challenge_entries where code = _code and user_id = uid) then raise exception 'not_found'; end if;
  return (select coalesce(jsonb_agg(x order by x.correct desc nulls last), '[]'::jsonb) from (
    select 'শিক্ষার্থী-' || upper(substr(md5(e.user_id::text || 'trivuz'),1,5)) alias, e.user_id = uid me,
           cardinality(s.question_ids) total,
           case when s.status = 'completed' then (select count(*) from practice_answers a where a.session_id = s.id and a.is_correct) end correct
      from challenge_entries e join practice_sessions s on s.id = e.session_id where e.code = _code limit 50) x);
end $$;

-- Current streak now forgives one missed day in any seven (a rest day does not count as a study day).
create or replace function public.my_activity()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); today date := (now() at time zone 'Asia/Dhaka')::date; d date; streak int := 0;
  today_n int; total_n int; correct_n int; goal smallint; days date[]; last_rest date;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select count(*) filter (where (answered_at at time zone 'Asia/Dhaka')::date = today), count(*), count(*) filter (where is_correct)
    into today_n, total_n, correct_n from practice_answers where user_id = uid;
  select daily_goal into goal from profiles where id = uid;
  select coalesce(array_agg(distinct (answered_at at time zone 'Asia/Dhaka')::date), '{}') into days from practice_answers where user_id = uid;
  d := case when today = any(days) then today else today - 1 end;
  loop
    if d = any(days) then streak := streak + 1;
    elsif streak > 0 and (d - 1) = any(days) and (last_rest is null or last_rest - d >= 7) then last_rest := d;
    else exit; end if;
    d := d - 1;
  end loop;
  return jsonb_build_object('today_answered', today_n, 'total_answered', total_n, 'total_correct', correct_n, 'streak_days', streak, 'daily_goal', goal,
    'in_progress', (select id from practice_sessions where user_id = uid and status = 'in_progress' order by started_at desc limit 1));
end $$;

revoke execute on function public.create_challenge(uuid), public.join_challenge(text), public.challenge_board(text) from public, anon;
grant execute on function public.create_challenge(uuid), public.join_challenge(text), public.challenge_board(text) to authenticated;
