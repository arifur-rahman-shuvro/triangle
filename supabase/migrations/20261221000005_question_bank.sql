-- 005 Question bank + review workflow enforced in the database.
-- Answer keys live in a separate staff-only table so students can never read them directly.

-- write_audit is only called from SECURITY DEFINER functions; clients must not forge audit entries.
revoke execute on function public.write_audit(text,text,text,jsonb,jsonb,text) from authenticated;

create type public.question_status as enum ('draft','editor_check','academic_review','approved','published','archived');
create type public.question_provenance as enum ('board_exact','board_style','admin_curated','adapted','ai_draft');

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
insert into public.app_settings(key, value) values ('review.require_independent', 'true'::jsonb);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id),
  topic_id uuid references public.topics(id),
  stem_bn text not null check (char_length(stem_bn) between 3 and 4000),
  stem_image_path text,
  difficulty smallint check (difficulty between 1 and 3),
  provenance public.question_provenance not null,
  source_board_id uuid references public.boards(id),
  source_year smallint check (source_year between 1990 and 2100),
  source_note text check (char_length(source_note) <= 500),
  status public.question_status not null default 'draft',
  version int not null default 1,
  created_by uuid not null references auth.users(id),
  updated_by uuid not null references auth.users(id),
  reviewed_by uuid references auth.users(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Never fabricate provenance: board + year exist exactly when the question is an exact board question.
  constraint board_exact_has_source check (provenance <> 'board_exact' or (source_board_id is not null and source_year is not null)),
  constraint only_board_exact_has_board check (provenance = 'board_exact' or (source_board_id is null and source_year is null)),
  -- AI drafts can never reach approved/published without a human re-classifying them (which resets to draft).
  constraint ai_draft_never_live check (provenance <> 'ai_draft' or status in ('draft','editor_check','academic_review','archived'))
);
create index on public.questions (chapter_id);
create index on public.questions (topic_id);
create index on public.questions (status);
create index on public.questions (source_board_id);
create index on public.questions (created_by);
create index on public.questions using gin (stem_bn extensions.gin_trgm_ops);

create table public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  label smallint not null check (label between 1 and 6),
  text_bn text not null check (char_length(text_bn) between 1 and 1000),
  unique (question_id, label)
);
create table public.question_keys (
  question_id uuid primary key references public.questions(id) on delete cascade,
  correct_label smallint not null check (correct_label between 1 and 6),
  explanation_bn text check (char_length(explanation_bn) <= 4000),
  rationales jsonb not null default '{}'::jsonb
);
create table public.question_versions (
  id bigint generated always as identity primary key,
  question_id uuid not null references public.questions(id) on delete cascade,
  version int not null,
  snapshot jsonb not null,
  changed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index on public.question_versions (question_id, version);
create table public.question_reviews (
  id bigint generated always as identity primary key,
  question_id uuid not null references public.questions(id) on delete cascade,
  from_status public.question_status,
  to_status public.question_status not null,
  actor_id uuid not null references auth.users(id),
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index on public.question_reviews (question_id, created_at);

-- Audit every change to questions and answer keys.
create trigger audit_questions after insert or update or delete on public.questions for each row execute function public.audit_row_change();
create function public.audit_key_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log(actor_id, actor_roles, action, entity_type, entity_id, before_data, after_data)
  values (auth.uid(), public.my_roles(), tg_op, 'question_keys', coalesce(new.question_id, old.question_id)::text,
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
create trigger audit_question_keys after insert or update or delete on public.question_keys for each row execute function public.audit_key_change();

create function public.review_independence_required()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select value = 'true'::jsonb from public.app_settings where key = 'review.require_independent'), true);
$$;

create function public.set_app_setting(_key text, _value jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare old_v jsonb;
begin
  perform public.require_any_role(array['super_admin']::public.app_role[]);
  select value into old_v from app_settings where key = _key;
  insert into app_settings(key, value, updated_by) values (_key, _value, auth.uid())
  on conflict (key) do update set value = excluded.value, updated_by = auth.uid(), updated_at = now();
  perform public.write_audit('set_app_setting', 'app_settings', _key, to_jsonb(old_v), _value, null);
end $$;

-- Create or edit a question atomically. Any content change to a non-draft question sends it back to draft.
create function public.save_question(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); qid uuid := nullif(p->>'id','')::uuid; q public.questions;
  opts jsonb := coalesce(p->'options','[]'::jsonb); n int := jsonb_array_length(coalesce(p->'options','[]'::jsonb));
  correct smallint := (p->>'correct_label')::smallint; prov public.question_provenance := (p->>'provenance')::public.question_provenance;
  chap uuid := (p->>'chapter_id')::uuid; topic uuid := nullif(p->>'topic_id','')::uuid;
  i int; txt text;
begin
  perform public.require_any_role(array['super_admin','academic_admin','question_editor']::public.app_role[]);
  if n < 2 or n > 6 then raise exception 'a question needs between 2 and 6 options'; end if;
  if correct is null or correct < 1 or correct > n then raise exception 'choose exactly one correct option'; end if;
  for i in 0..n-1 loop
    txt := btrim(opts->>i);
    if txt is null or txt = '' then raise exception 'option % is empty', i+1; end if;
  end loop;
  if prov = 'board_exact' and (nullif(p->>'source_board_id','') is null or nullif(p->>'source_year','') is null) then
    raise exception 'an exact board question needs a board and a year';
  end if;
  if prov <> 'board_exact' and (nullif(p->>'source_board_id','') is not null or nullif(p->>'source_year','') is not null) then
    raise exception 'only exact board questions may carry a board and year; use the source note for other references';
  end if;
  if topic is not null and not exists (select 1 from topics where id = topic and chapter_id = chap) then
    raise exception 'topic does not belong to the chapter';
  end if;

  if qid is null then
    insert into questions(chapter_id, topic_id, stem_bn, stem_image_path, difficulty, provenance, source_board_id, source_year, source_note, created_by, updated_by)
    values (chap, topic, btrim(p->>'stem_bn'), nullif(p->>'stem_image_path',''), nullif(p->>'difficulty','')::smallint, prov,
            nullif(p->>'source_board_id','')::uuid, nullif(p->>'source_year','')::smallint, nullif(btrim(p->>'source_note'),''), uid, uid)
    returning id into qid;
  else
    select * into q from questions where id = qid for update;
    if q.id is null then raise exception 'question not found'; end if;
    update questions set chapter_id = chap, topic_id = topic, stem_bn = btrim(p->>'stem_bn'), stem_image_path = nullif(p->>'stem_image_path',''),
      difficulty = nullif(p->>'difficulty','')::smallint, provenance = prov,
      source_board_id = nullif(p->>'source_board_id','')::uuid, source_year = nullif(p->>'source_year','')::smallint,
      source_note = nullif(btrim(p->>'source_note'),''), updated_by = uid, updated_at = now(), version = version + 1,
      status = 'draft', published_at = null, reviewed_by = null
    where id = qid;
    if q.status <> 'draft' then
      insert into question_reviews(question_id, from_status, to_status, actor_id, note) values (qid, q.status, 'draft', uid, 'content edited');
    end if;
    delete from question_options where question_id = qid;
  end if;

  for i in 0..n-1 loop
    insert into question_options(question_id, label, text_bn) values (qid, i+1, btrim(opts->>i));
  end loop;
  insert into question_keys(question_id, correct_label, explanation_bn, rationales)
  values (qid, correct, nullif(btrim(p->>'explanation_bn'),''), coalesce(p->'rationales','{}'::jsonb))
  on conflict (question_id) do update set correct_label = excluded.correct_label, explanation_bn = excluded.explanation_bn, rationales = excluded.rationales;

  insert into question_versions(question_id, version, snapshot, changed_by)
  select qid, version, jsonb_build_object('question', to_jsonb(questions),
           'options', (select jsonb_agg(to_jsonb(o) order by label) from question_options o where o.question_id = qid),
           'key', (select to_jsonb(k) from question_keys k where k.question_id = qid)), uid
  from questions where id = qid;
  return qid;
end $$;

create function public.transition_question(_id uuid, _to public.question_status, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); q public.questions; roles public.app_role[] := public.my_roles();
  editorish boolean := roles && array['super_admin','academic_admin','question_editor']::public.app_role[];
  reviewerish boolean := roles && array['super_admin','academic_admin','reviewer']::public.app_role[];
  adminish boolean := roles && array['super_admin','academic_admin']::public.app_role[];
  indep boolean := public.review_independence_required(); n int;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into q from questions where id = _id for update;
  if q.id is null then raise exception 'question not found'; end if;

  if q.status = 'draft' and _to = 'editor_check' then
    if not editorish then raise exception 'forbidden' using errcode = '42501'; end if;
  elsif q.status = 'editor_check' and _to = 'academic_review' then
    if not (editorish or reviewerish) then raise exception 'forbidden' using errcode = '42501'; end if;
    if indep and uid in (q.created_by, q.updated_by) then raise exception 'independent check required: you authored this question'; end if;
  elsif q.status = 'academic_review' and _to = 'approved' then
    if not reviewerish then raise exception 'forbidden' using errcode = '42501'; end if;
    if indep and (uid in (q.created_by, q.updated_by) or exists (
         select 1 from question_reviews r where r.question_id = _id and r.actor_id = uid and r.created_at >= q.updated_at)) then
      raise exception 'independent review required: you authored or already checked this question';
    end if;
  elsif q.status = 'approved' and _to = 'published' then
    if not reviewerish then raise exception 'forbidden' using errcode = '42501'; end if;
    select count(*) into n from question_options where question_id = _id;
    if n < 2 or not exists (select 1 from question_keys where question_id = _id) then raise exception 'question has no valid options/answer key'; end if;
    if q.provenance = 'ai_draft' then raise exception 'AI drafts cannot be published'; end if;
  elsif q.status in ('editor_check','academic_review','approved') and _to = 'draft' then
    if not (editorish or reviewerish) then raise exception 'forbidden' using errcode = '42501'; end if;
  elsif q.status = 'published' and _to = 'archived' then
    if not adminish then raise exception 'forbidden' using errcode = '42501'; end if;
  elsif q.status in ('archived','published') and _to = 'draft' then
    if not adminish then raise exception 'forbidden' using errcode = '42501'; end if;
  else
    raise exception 'invalid transition % -> %', q.status, _to;
  end if;

  update questions set status = _to,
    reviewed_by = case when _to in ('approved','published') then uid when _to = 'draft' then null else reviewed_by end,
    published_at = case when _to = 'published' then now() when _to in ('draft','archived') then null else published_at end
  where id = _id;
  insert into question_reviews(question_id, from_status, to_status, actor_id, note) values (_id, q.status, _to, uid, nullif(btrim(_note),''));
end $$;

create function public.admin_list_questions(_status public.question_status default null, _chapter uuid default null,
  _search text default null, _limit int default 50, _offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare total int; items jsonb;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select count(*) into total from questions q
   where (_status is null or q.status = _status) and (_chapter is null or q.chapter_id = _chapter)
     and (_search is null or _search = '' or position(lower(_search) in lower(q.stem_bn)) > 0);
  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into items from (
    select q.id, q.stem_bn, q.status, q.provenance, q.difficulty, q.chapter_id, q.version, q.updated_at, q.created_by, q.updated_by
    from questions q
    where (_status is null or q.status = _status) and (_chapter is null or q.chapter_id = _chapter)
      and (_search is null or _search = '' or position(lower(_search) in lower(q.stem_bn)) > 0)
    order by q.updated_at desc limit least(greatest(_limit,1),200) offset greatest(_offset,0)) t;
  return jsonb_build_object('total', total, 'items', items);
end $$;

create function public.admin_get_question(_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select jsonb_build_object(
    'question', to_jsonb(q),
    'options', (select coalesce(jsonb_agg(jsonb_build_object('label', o.label, 'text_bn', o.text_bn) order by o.label), '[]'::jsonb) from question_options o where o.question_id = q.id),
    'key', (select to_jsonb(k) from question_keys k where k.question_id = q.id),
    'reviews', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]'::jsonb) from question_reviews r where r.question_id = q.id),
    'versions', (select count(*) from question_versions v where v.question_id = q.id))
  from questions q where q.id = _id);
end $$;

create function public.find_similar_questions(_stem text, _exclude uuid default null, _threshold real default 0.5)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) from (
    select q.id, q.stem_bn, q.status, round(similarity(q.stem_bn, _stem)::numeric, 2) as similarity
    from questions q
    where (_exclude is null or q.id <> _exclude) and similarity(q.stem_bn, _stem) >= _threshold
    order by similarity(q.stem_bn, _stem) desc limit 5) t);
end $$;

-- Table access: students read only published questions' public columns; keys/versions/reviews are staff-only (via RPC).
alter table public.app_settings enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.question_keys enable row level security;
alter table public.question_versions enable row level security;
alter table public.question_reviews enable row level security;
revoke all on public.app_settings, public.questions, public.question_options, public.question_keys, public.question_versions, public.question_reviews from anon, authenticated;
grant select (id, chapter_id, topic_id, stem_bn, stem_image_path, difficulty, provenance, source_board_id, source_year, source_note, version, status)
  on public.questions to authenticated;
grant select (id, question_id, label, text_bn) on public.question_options to authenticated;
grant select on public.app_settings to authenticated;
create policy questions_student_read on public.questions for select to authenticated
  using (status = 'published' and exists (select 1 from public.chapters c join public.syllabus_versions v on v.id = c.syllabus_version_id
                                          where c.id = chapter_id and v.status = 'published'));
create policy options_student_read on public.question_options for select to authenticated
  using (exists (select 1 from public.questions q join public.chapters c on c.id = q.chapter_id join public.syllabus_versions v on v.id = c.syllabus_version_id
                 where q.id = question_id and q.status = 'published' and v.status = 'published'));
create policy settings_staff_read on public.app_settings for select to authenticated using (public.is_staff());

revoke execute on function public.audit_key_change(), public.review_independence_required() from public, anon, authenticated;
revoke execute on function public.set_app_setting(text,jsonb), public.save_question(jsonb), public.transition_question(uuid,public.question_status,text),
  public.admin_list_questions(public.question_status,uuid,text,int,int), public.admin_get_question(uuid),
  public.find_similar_questions(text,uuid,real) from public, anon;
grant execute on function public.set_app_setting(text,jsonb), public.save_question(jsonb), public.transition_question(uuid,public.question_status,text),
  public.admin_list_questions(public.question_status,uuid,text,int,int), public.admin_get_question(uuid),
  public.find_similar_questions(text,uuid,real) to authenticated;
