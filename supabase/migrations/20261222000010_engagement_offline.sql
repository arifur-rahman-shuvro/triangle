-- 010 XP/streaks/badges (derived from answer history), daily challenge, opt-in pseudonymous leaderboard,
-- announcements, offline packs and idempotent offline sync.

-- XP is computed, not stored: 10 per question first answered correctly on a day, max 300/day, +50 per finished daily challenge.
-- Offline answers earn no XP (the pack on the device contains the keys).
create function public._xp_by_day(_uid uuid)
returns table(d date, xp int) language sql stable security definer set search_path = public as $$
  with ok as (
    select a.question_id q, (a.answered_at at time zone 'Asia/Dhaka')::date d from practice_answers a join practice_sessions s on s.id = a.session_id
     where a.user_id = _uid and a.is_correct and (s.feedback = 'instant' or s.status = 'completed') and coalesce(s.config->>'offline','') <> 'true'
    union
    select ea.question_id, (e.submitted_at at time zone 'Asia/Dhaka')::date from exam_answers ea join exam_attempts e on e.id = ea.attempt_id
      join question_keys k on k.question_id = ea.question_id where e.user_id = _uid and e.status <> 'in_progress' and ea.selected_label = k.correct_label),
  base as (select d, least(count(*) * 10, 300)::int xp from ok group by d),
  bonus as (select (config->>'daily')::date d, 50 xp from practice_sessions where user_id = _uid and config ? 'daily' and status = 'completed')
  select d, sum(xp)::int from (select * from base union all select * from bonus) x group by d
$$;

create function public.my_rewards()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); today date := (now() at time zone 'Asia/Dhaka')::date; total int; week int; best int; n_answers int; exams int; mastered int; visible boolean;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(sum(xp),0), coalesce(sum(xp) filter (where d > today - 7),0) into total, week from _xp_by_day(uid);
  select coalesce(max(len),0) into best from (select count(*) len from (
      select d, d - (row_number() over (order by d))::int g from (select distinct (at at time zone 'Asia/Dhaka')::date d from _my_answers(uid)) x) y group by g) z;
  select count(*) into n_answers from _my_answers(uid);
  select count(*) into exams from exam_attempts where user_id = uid and status <> 'in_progress';
  select count(*) into mastered from (select q.chapter_id from _my_answers(uid) a join questions q on q.id = a.question_id group by q.chapter_id
      having count(*) >= 10 and avg(a.is_correct::int) >= 0.8 and count(distinct (a.at at time zone 'Asia/Dhaka')::date) >= 2) m;
  select leaderboard_visible into visible from profiles where id = uid;
  return jsonb_build_object('xp_total', total, 'xp_week', week, 'best_streak', best, 'leaderboard_visible', coalesce(visible,false),
    'badges', jsonb_build_array(
      jsonb_build_object('id','first_answer','earned', n_answers >= 1),
      jsonb_build_object('id','hundred','earned', n_answers >= 100),
      jsonb_build_object('id','streak7','earned', best >= 7),
      jsonb_build_object('id','first_exam','earned', exams >= 1),
      jsonb_build_object('id','chapter_master','earned', mastered >= 1)));
end $$;

create function public.set_leaderboard_visible(_visible boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  update profiles set leaderboard_visible = coalesce(_visible,false) where id = auth.uid();
end $$;

-- Opt-in only, same track, this week, generated alias instead of names (students are minors).
create function public.weekly_leaderboard()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); trk public.edu_track; today date := (now() at time zone 'Asia/Dhaka')::date;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select track into trk from profiles where id = uid;
  return (select coalesce(jsonb_agg(jsonb_build_object('rank', rnk, 'alias', alias, 'xp', xp, 'me', me) order by rnk, alias), '[]'::jsonb) from (
    select rank() over (order by w.xp desc) rnk, 'শিক্ষার্থী-' || upper(substr(md5(p.id::text || 'trivuz'),1,5)) alias, w.xp, p.id = uid me
      from profiles p cross join lateral (select coalesce(sum(x.xp),0)::int xp from _xp_by_day(p.id) x where x.d > today - 7) w
     where p.leaderboard_visible and p.status = 'active' and p.track = trk and w.xp > 0 order by w.xp desc limit 20) t);
end $$;

-- Same 10 questions for everyone on a track on a given day; one session per user per day.
create function public.start_daily_challenge()
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); trk public.edu_track; today date := (now() at time zone 'Asia/Dhaka')::date; sid uuid; ids uuid[];
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public._assert_no_open_exam();
  perform pg_advisory_xact_lock(hashtext('daily' || uid::text));
  select id into sid from practice_sessions where user_id = uid and config->>'daily' = today::text limit 1;
  if sid is not null then return sid; end if;
  select track into trk from profiles where id = uid;
  select coalesce(array_agg(id), '{}') into ids from (
    select q.id from questions q join chapters c on c.id = q.chapter_id join syllabus_versions v on v.id = c.syllabus_version_id
     where q.status = 'published' and v.status = 'published' and v.track = trk order by md5(q.id::text || today::text) limit 10) x;
  if cardinality(ids) = 0 then raise exception 'no_questions'; end if;
  insert into practice_sessions(user_id, mode, feedback, config, question_ids) values (uid, 'custom', 'instant', jsonb_build_object('daily', today), ids) returning id into sid;
  return sid;
end $$;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 1 and 1500),
  track public.edu_track,                       -- null = everyone
  published_at timestamptz not null default now(),
  expires_at timestamptz,
  created_by uuid not null references auth.users(id)
);
create index on public.announcements (published_at desc);
create index on public.announcements (created_by);
alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;
grant select, insert, update on public.announcements to authenticated;
create policy announcements_read on public.announcements for select to authenticated using (
  public.is_staff() or ((expires_at is null or expires_at > now()) and
    (track is null or track = (select p.track from public.profiles p where p.id = (select auth.uid())))));
create policy announcements_insert on public.announcements for insert to authenticated
  with check (created_by = (select auth.uid()) and public.has_any_role(array['super_admin','academic_admin','support']::public.app_role[]));
create policy announcements_update on public.announcements for update to authenticated
  using (public.has_any_role(array['super_admin','academic_admin','support']::public.app_role[]))
  with check (public.has_any_role(array['super_admin','academic_admin','support']::public.app_role[]));
create trigger audit_announcements after insert or update or delete on public.announcements for each row execute function public.audit_row_change();

-- Offline practice pack: includes keys, so it is refused during a live exam.
create function public.get_offline_pack(_chapter uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); trk public.edu_track; res jsonb;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public._assert_no_open_exam();
  select track into trk from profiles where id = uid;
  select jsonb_build_object('chapter_id', c.id, 'name', c.name_bn, 'number', c.number, 'subject', s.name_bn,
    'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'stem', q.stem_bn, 'correct', k.correct_label, 'explanation', k.explanation_bn,
         'options', (select jsonb_agg(jsonb_build_object('label', o.label, 'text', o.text_bn) order by o.label) from question_options o where o.question_id = q.id))), '[]'::jsonb)
       from (select * from questions where chapter_id = c.id and status = 'published' order by created_at limit 100) q join question_keys k on k.question_id = q.id))
    into res from chapters c join syllabus_versions v on v.id = c.syllabus_version_id join subjects s on s.id = c.subject_id
   where c.id = _chapter and v.status = 'published' and v.track = trk;
  if res is null then raise exception 'not_found'; end if;
  return res;
end $$;

-- Items: [{run_id, question_id, label, answered_at}]. Graded on the server. Safe to resend. Returns nothing about correctness.
create function public.sync_offline_answers(_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); it jsonb; rid uuid; qid uuid; lbl smallint; ts timestamptz; k smallint; ver int; accepted int := 0; rejected int := 0; owner uuid;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(_items) <> 'array' or jsonb_array_length(_items) > 200 then raise exception 'invalid_batch'; end if;
  for it in select * from jsonb_array_elements(_items) loop
    begin
      rid := (it->>'run_id')::uuid; qid := (it->>'question_id')::uuid; lbl := (it->>'label')::smallint;
      ts := least(greatest((it->>'answered_at')::timestamptz, now() - interval '7 days'), now());
      k := null;
      select kk.correct_label, q.version into k, ver from question_keys kk join questions q on q.id = kk.question_id
       where q.id = qid and q.status = 'published' and exists (select 1 from question_options o where o.question_id = q.id and o.label = lbl);
      if k is null or rid is null or ts is null then rejected := rejected + 1; continue; end if;
      insert into practice_sessions(id, user_id, mode, feedback, config, question_ids, status, started_at, completed_at)
      values (rid, uid, 'custom', 'instant', '{"offline": true}', array[qid], 'completed', ts, ts) on conflict (id) do nothing;
      owner := null;
      select user_id into owner from practice_sessions where id = rid and config->>'offline' = 'true';
      if owner is distinct from uid then rejected := rejected + 1; continue; end if;
      update practice_sessions set question_ids = array_append(question_ids, qid) where id = rid and not (qid = any(question_ids));
      insert into practice_answers(session_id, user_id, question_id, question_version, selected_label, is_correct, answered_at)
      values (rid, uid, qid, ver, lbl, lbl = k, ts) on conflict (session_id, question_id) do nothing;
      accepted := accepted + 1;
    exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then rejected := rejected + 1;
    end;
  end loop;
  return jsonb_build_object('accepted', accepted, 'rejected', rejected);
end $$;

revoke execute on function public._xp_by_day(uuid) from public, anon, authenticated;
revoke execute on function public.my_rewards(), public.set_leaderboard_visible(boolean), public.weekly_leaderboard(), public.start_daily_challenge(),
  public.get_offline_pack(uuid), public.sync_offline_answers(jsonb) from public, anon;
grant execute on function public.my_rewards(), public.set_leaderboard_visible(boolean), public.weekly_leaderboard(), public.start_daily_challenge(),
  public.get_offline_pack(uuid), public.sync_offline_answers(jsonb) to authenticated;
