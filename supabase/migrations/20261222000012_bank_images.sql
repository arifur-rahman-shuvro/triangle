-- 012 Question images (Storage) and the student question bank (browse never returns answer keys).

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('question-images', 'question-images', true, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

-- Upload only; no update/delete policy, so an image on a reviewed question cannot be swapped underneath it.
create policy question_images_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'question-images' and name ~ '^[0-9a-f-]{36}\.(png|jpg|webp)$'
              and public.has_any_role(array['super_admin','academic_admin','question_editor']::public.app_role[]));

alter table public.questions add constraint question_image_path_format
  check (stem_image_path is null or stem_image_path ~ '^[0-9a-f-]{36}\.(png|jpg|webp)$');

create function public.browse_questions(
  _subject uuid default null, _chapter uuid default null, _topic uuid default null, _board uuid default null, _year smallint default null,
  _difficulty smallint default null, _state text default 'all', _search text default null, _id uuid default null, _limit int default 20, _offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); trk public.edu_track; s text := nullif(btrim(coalesce(_search,'')),'');
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public._assert_active();
  perform public._assert_no_open_exam();
  if _state not in ('all','unattempted','incorrect','bookmarked') then raise exception 'invalid_state'; end if;
  select track into trk from profiles where id = uid;
  s := replace(replace(replace(s,'\','\\'),'%','\%'),'_','\_');
  return (
    with mine as (select distinct on (question_id) question_id, is_correct from _my_answers(uid) order by question_id, at desc),
    m as (
      select q.id, q.stem_bn, q.stem_image_path, q.provenance, q.difficulty, q.source_year, q.source_note, q.published_at,
             b.name_bn board, c.number chapter_number, c.name_bn chapter, t.name_bn topic, mine.is_correct,
             exists (select 1 from bookmarks bm where bm.user_id = uid and bm.question_id = q.id) bookmarked
        from questions q join chapters c on c.id = q.chapter_id join syllabus_versions v on v.id = c.syllabus_version_id
        left join topics t on t.id = q.topic_id left join boards b on b.id = q.source_board_id left join mine on mine.question_id = q.id
       where q.status = 'published' and v.status = 'published' and v.track = trk
         and (_id is null or q.id = _id) and (_subject is null or c.subject_id = _subject)
         and (_chapter is null or q.chapter_id = _chapter) and (_topic is null or q.topic_id = _topic)
         and (_board is null or q.source_board_id = _board) and (_year is null or q.source_year = _year)
         and (_difficulty is null or q.difficulty = _difficulty)
         and (s is null or q.stem_bn ilike '%'||s||'%' or t.name_bn ilike '%'||s||'%'
              or exists (select 1 from question_options o where o.question_id = q.id and o.text_bn ilike '%'||s||'%'))),
    f as (select * from m where _state = 'all' or (_state = 'unattempted' and is_correct is null)
          or (_state = 'incorrect' and is_correct = false) or (_state = 'bookmarked' and bookmarked))
    select jsonb_build_object('total', (select count(*) from f), 'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', x.id, 'stem', x.stem_bn, 'image', x.stem_image_path, 'provenance', x.provenance, 'difficulty', x.difficulty, 'board', x.board,
        'year', x.source_year, 'source_note', x.source_note, 'chapter_number', x.chapter_number, 'chapter', x.chapter, 'topic', x.topic,
        'bookmarked', x.bookmarked, 'last_correct', x.is_correct,
        'options', (select jsonb_agg(jsonb_build_object('label', o.label, 'text_bn', o.text_bn) order by o.label) from question_options o where o.question_id = x.id))
        order by x.published_at desc, x.id)
      from (select * from f order by published_at desc, id limit least(greatest(_limit,1),50) offset greatest(_offset,0)) x), '[]'::jsonb)));
end $$;

-- Boards and years that actually have published exact board questions on the student's track.
create function public.bank_filters()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); trk public.edu_track;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select track into trk from profiles where id = uid;
  return (with x as (select b.id, b.name_bn, q.source_year y from questions q join boards b on b.id = q.source_board_id
      join chapters c on c.id = q.chapter_id join syllabus_versions v on v.id = c.syllabus_version_id
     where q.status = 'published' and v.status = 'published' and v.track = trk)
    select jsonb_build_object('boards', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name_bn) order by name_bn) from (select distinct id, name_bn from x) b), '[]'::jsonb),
      'years', coalesce((select jsonb_agg(y order by y desc) from (select distinct y from x) z), '[]'::jsonb)));
end $$;

-- Show images in the session review; keep image questions out of offline packs (images are not stored on the device).
do $patch$
declare def text; patched text;
begin
  def := pg_get_functiondef('public.complete_practice_session(uuid)'::regprocedure);
  patched := replace(def, $a$'stem_bn', q.stem_bn, 'selected'$a$, $b$'stem_bn', q.stem_bn, 'stem_image_path', q.stem_image_path, 'selected'$b$);
  if patched = def then raise exception 'could not patch complete_practice_session'; end if;
  execute patched;
  def := pg_get_functiondef('public.get_offline_pack(uuid)'::regprocedure);
  patched := replace(def, $a$chapter_id = c.id and status = 'published'$a$, $b$chapter_id = c.id and status = 'published' and stem_image_path is null$b$);
  if patched = def then raise exception 'could not patch get_offline_pack'; end if;
  execute patched;
end $patch$;

revoke execute on function public.browse_questions(uuid,uuid,uuid,uuid,smallint,smallint,text,text,uuid,int,int), public.bank_filters() from public, anon;
grant execute on function public.browse_questions(uuid,uuid,uuid,uuid,smallint,smallint,text,text,uuid,int,int), public.bank_filters() to authenticated;
