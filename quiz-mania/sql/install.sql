-- =====================================================================================
-- QUIZ MANIA  (temporary event add-on)  -  INSTALL
-- Run once in the Supabase SQL editor. Safe to re-run.
--
-- Guests join with only a name and get a player code (AS001, AS002, ...). No e-mail,
-- no password, no Supabase auth account, no row in profiles. Everything lives in the
-- qm_* tables / functions below and is removed by quiz-mania/sql/remove.sql.
--
-- Quizzes: every PUBLISHED quiz from the regular Assessment page, read-only. Guest
-- attempts never touch assessment_attempts, so student results and the regular
-- leaderboards are not affected.
-- =====================================================================================

-- ---------- tables ----------
create sequence if not exists public.qm_player_seq;

create table if not exists public.qm_players (
  id bigint primary key,
  code text not null unique,                       -- AS001, AS002, ...
  name text not null check (char_length(name) between 2 and 40),
  token uuid not null unique default gen_random_uuid(),  -- kept in the guest's browser
  created_at timestamptz not null default now()
);

create table if not exists public.qm_attempts (
  id uuid primary key default gen_random_uuid(),
  player_id bigint not null references public.qm_players(id) on delete cascade,
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  question_ids uuid[] not null,
  answers jsonb not null default '{}'::jsonb,      -- { question_id: {answer, flagged, feedback, correct, earned} }
  started_at timestamptz not null default now(),
  deadline timestamptz not null,
  submitted_at timestamptz,
  score numeric, total numeric, percentage numeric, time_s int,
  status text not null default 'IN_PROGRESS' check (status in ('IN_PROGRESS', 'COMPLETED', 'TIMEOUT'))
);
create index if not exists qm_attempts_player_idx on public.qm_attempts (player_id, quiz_id);
create index if not exists qm_attempts_board_idx on public.qm_attempts (quiz_id, status);

-- No policies: the tables are reachable only through the functions below.
alter table public.qm_players enable row level security;
alter table public.qm_attempts enable row level security;

-- Guests are not signed in, but 3D questions need the anatomy list (names + model node ids).
drop policy if exists qm_anon_read_systems on public.anatomy_systems;
create policy qm_anon_read_systems on public.anatomy_systems for select to anon using (true);
drop policy if exists qm_anon_read_structures on public.anatomy_structures;
create policy qm_anon_read_structures on public.anatomy_structures for select to anon using (true);

-- ---------- settings ----------
-- How many times a guest may play the same quiz. 1 keeps the competition fair; raise it for practice.
create or replace function public.qm_max_attempts() returns int language sql immutable as $$ select 1 $$;

-- ---------- internal helpers ----------
create or replace function public.qm_is_live(p_quiz uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from quizzes z
     where z.id = p_quiz
       and coalesce(to_jsonb(z)->>'status',
                    case when (to_jsonb(z)->>'published')::boolean then 'PUBLISHED' end) = 'PUBLISHED')
$$;

-- jsonb array of ids -> uuid[] (anything that is not a uuid is dropped)
create or replace function public.qm_uuids(p jsonb) returns uuid[]
language sql immutable as $$
  select coalesce(array(
    select e::uuid from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) e
     where e ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'), '{}')
$$;

-- structures (with all their children) -> [{s: system_id, o: model node}] for the 3D viewer
create or replace function public.qm_objs(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  with recursive t as (
    select s.id, s.system_id as sys from anatomy_structures s where s.id = any(p_ids)
    union
    select c.id, t.sys from anatomy_structures c join t on c.parent_id = t.id
  )
  select coalesce(jsonb_agg(distinct jsonb_build_object('s', t.sys, 'o', s.model_object_id)), '[]'::jsonb)
    from t join anatomy_structures s on s.id = t.id
   where s.model_object_id is not null
$$;

-- is p_child one of p_roots, or inside one of them?
create or replace function public.qm_in_subtree(p_child uuid, p_roots uuid[]) returns boolean
language sql stable security definer set search_path = public as $$
  with recursive up as (
    select id, parent_id from anatomy_structures where id = p_child
    union
    select s.id, s.parent_id from anatomy_structures s join up on s.id = up.parent_id
  )
  select p_child = any(p_roots) or exists (select 1 from up where up.id = any(p_roots))
$$;

-- One question in the shape the shared QuestionView renders (no answer keys).
create or replace function public.qm_shape(p_q uuid, p_shuffle boolean, p_seed text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; t text; o jsonb; v_labels uuid[]; v_choices uuid[];
begin
  select to_jsonb(q) into r from questions q where q.id = p_q;
  if r is null then return null; end if;
  t := r->>'question_type';
  o := jsonb_build_object(
    'id', p_q, 'type', t, 'text', r->>'question_text',
    'points', coalesce((r->>'points')::numeric, 1),
    'image_path', r->'image_path', 'camera', r->'camera',
    'color', coalesce(r->>'highlight_color', '#00e1ff'), 'system_id', r->'system_id');

  if t in ('MULTIPLE_CHOICE', 'IDENTIFY_3D') then
    o := o || jsonb_build_object('options', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'text', x.option_text)
               order by case when p_shuffle then md5(p_seed || x.id::text) end,
                        (to_jsonb(x)->>'display_order')::int nulls last, x.option_text), '[]'::jsonb)
        from question_options x where x.question_id = p_q));
  end if;

  if t in ('IDENTIFY_3D', 'SYSTEM_IDENTIFICATION') then
    o := o || jsonb_build_object('highlight', qm_objs(qm_uuids(r->'payload'->'target_structure_ids')));
  end if;

  if t = 'SYSTEM_IDENTIFICATION' then
    v_choices := qm_uuids(r->'payload'->'system_choices');
    o := o || jsonb_build_object('systems', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.display_order, s.name), '[]'::jsonb)
        from anatomy_systems s where cardinality(v_choices) = 0 or s.id = any(v_choices)));
  end if;

  if t = 'LABEL_ANATOMY' then
    v_labels := qm_uuids(r->'payload'->'labels');
    o := o || jsonb_build_object(
      'pins', (select coalesce(jsonb_agg(jsonb_build_object('n', u.ord, 'objects', qm_objs(array[u.id])) order by u.ord), '[]'::jsonb)
                 from unnest(v_labels) with ordinality u(id, ord)),
      'wordbank', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'text', s.name) order by md5(p_seed || s.id::text)), '[]'::jsonb)
                     from anatomy_structures s
                    where s.id = any(v_labels || qm_uuids(r->'payload'->'distractor_ids'))));
  end if;

  if t = 'SEQUENCE' then
    o := o || jsonb_build_object('items', (
      select coalesce(jsonb_agg(jsonb_build_object('id', 'i' || (u.ord - 1), 'text', u.it->>'text') order by md5(p_seed || u.ord::text)), '[]'::jsonb)
        from jsonb_array_elements(coalesce(r->'payload'->'items', '[]'::jsonb)) with ordinality u(it, ord)));
  end if;
  return o;
end $$;

-- Grades one answer: 0..1 (label questions give partial credit, the rest are all-or-nothing).
create or replace function public.qm_grade(p_q uuid, p_ans jsonb) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; t text; v_ids uuid[]; v_key uuid[]; n int; k int;
begin
  if p_ans is null or jsonb_typeof(p_ans) <> 'object' or p_ans = '{}'::jsonb then return 0; end if;
  select to_jsonb(q) into r from questions q where q.id = p_q;
  if r is null then return 0; end if;
  t := r->>'question_type';

  if t in ('MULTIPLE_CHOICE', 'IDENTIFY_3D') then
    return case when exists (select 1 from question_options x
                              where x.question_id = p_q and x.is_correct and x.id::text = p_ans->>'option_id') then 1 else 0 end;

  elsif t = 'SYSTEM_IDENTIFICATION' then
    return case when p_ans->>'system_id' = r->>'correct_system_id' then 1 else 0 end;

  elsif t = 'FIND_STRUCTURE' then
    v_key := qm_uuids(r->'answer_key'->'structure_ids') || qm_uuids(jsonb_build_array(r->'correct_structure_id'));
    v_ids := qm_uuids(jsonb_build_array(p_ans->'structure_id'));
    return case when cardinality(v_ids) = 1 and cardinality(v_key) > 0 and qm_in_subtree(v_ids[1], v_key) then 1 else 0 end;

  elsif t = 'MULTI_STRUCTURE' then
    v_key := qm_uuids(r->'answer_key'->'structure_ids');
    v_ids := qm_uuids(p_ans->'structure_ids');
    if cardinality(v_key) = 0 or cardinality(v_ids) = 0 then return 0; end if;
    -- every pick lies inside a correct structure, and every correct structure was picked
    if exists (select 1 from unnest(v_ids) p where not qm_in_subtree(p, v_key)) then return 0; end if;
    if exists (select 1 from unnest(v_key) kk
                where not exists (select 1 from unnest(v_ids) p where qm_in_subtree(p, array[kk]))) then return 0; end if;
    return 1;

  elsif t = 'LABEL_ANATOMY' then
    v_key := qm_uuids(r->'payload'->'labels');
    n := cardinality(v_key);
    if n = 0 then return 0; end if;
    select count(*) into k from unnest(v_key) with ordinality u(id, ord)
     where p_ans->'labels'->>(u.ord::int - 1) = u.id::text;
    return round(k::numeric / n, 4);

  elsif t = 'SEQUENCE' then
    n := jsonb_array_length(coalesce(r->'payload'->'items', '[]'::jsonb));
    if n = 0 or jsonb_typeof(p_ans->'order') <> 'array' then return 0; end if;
    return case when p_ans->'order' = (select jsonb_agg('i' || g order by g) from generate_series(0, n - 1) g) then 1 else 0 end;
  end if;
  return 0;
end $$;

-- Scores a finished attempt and closes it.
create or replace function public.qm_finalize(p_att uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare a qm_attempts; q uuid; v_pts numeric; v_frac numeric; v_score numeric := 0; v_total numeric := 0; v_ans jsonb; v_end timestamptz;
begin
  select * into a from qm_attempts where id = p_att for update;
  if not found or a.status <> 'IN_PROGRESS' then return; end if;
  v_ans := a.answers;
  foreach q in array a.question_ids loop
    select coalesce(x.points, 1) into v_pts from questions x where x.id = q;
    if not found then continue; end if;  -- question deleted meanwhile
    v_frac := qm_grade(q, v_ans->q::text->'answer');
    v_total := v_total + v_pts;
    v_score := v_score + v_frac * v_pts;
    v_ans := jsonb_set(v_ans, array[q::text],
      coalesce(v_ans->q::text, '{}'::jsonb) || jsonb_build_object('correct', v_frac >= 1, 'earned', round(v_frac * v_pts, 2)));
  end loop;
  v_end := least(now(), a.deadline);
  update qm_attempts
     set status = p_status, answers = v_ans, submitted_at = v_end,
         score = round(v_score, 2), total = v_total,
         percentage = case when v_total > 0 then round(100 * v_score / v_total, 1) else 0 end,
         time_s = greatest(0, round(extract(epoch from v_end - a.started_at)))::int
   where id = p_att;
end $$;

-- Attempts whose time ran out while the guest was away.
create or replace function public.qm_expire(p_player bigint default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform qm_finalize(a.id, 'TIMEOUT') from qm_attempts a
   where a.status = 'IN_PROGRESS' and a.deadline < now() - interval '5 seconds'
     and (p_player is null or a.player_id = p_player);
end $$;

create or replace function public.qm_player_of(p_token uuid) returns qm_players
language plpgsql stable security definer set search_path = public as $$
declare p qm_players;
begin
  select * into p from qm_players where token = p_token;
  if not found then raise exception 'Guest session not found. Please join Quiz Mania again.'; end if;
  return p;
end $$;

create or replace function public.qm_attempt_of(p_token uuid, p_att uuid) returns qm_attempts
language plpgsql security definer set search_path = public as $$
declare p qm_players := qm_player_of(p_token); a qm_attempts;
begin
  select * into a from qm_attempts where id = p_att and player_id = p.id;
  if not found then raise exception 'Quiz attempt not found.'; end if;
  if a.status = 'IN_PROGRESS' and a.deadline < now() - interval '5 seconds' then
    perform qm_finalize(a.id, 'TIMEOUT');
    select * into a from qm_attempts where id = p_att;
  end if;
  return a;
end $$;

-- Ranking. p_quiz given: best attempt per guest (ties: faster). p_quiz null: total best points over all quizzes.
create or replace function public.qm_board(p_quiz uuid)
returns table (player_id bigint, rk bigint, pct numeric, time_s int, points numeric, quizzes int)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_quiz is not null then
    return query
      with best as (
        select distinct on (a.player_id) a.player_id, a.percentage, a.time_s, a.score
          from qm_attempts a where a.quiz_id = p_quiz and a.status <> 'IN_PROGRESS'
         order by a.player_id, a.percentage desc, a.time_s asc)
      select b.player_id, rank() over (order by b.percentage desc, b.time_s asc), b.percentage, b.time_s, b.score, 1
        from best b;
  else
    return query
      with best as (
        select distinct on (a.player_id, a.quiz_id) a.player_id, a.quiz_id, a.percentage, a.time_s, a.score
          from qm_attempts a where a.status <> 'IN_PROGRESS'
         order by a.player_id, a.quiz_id, a.score desc, a.time_s asc),
      per as (
        select b.player_id, sum(b.score) as pts, round(avg(b.percentage), 1) as pc,
               sum(b.time_s)::int as t, count(*)::int as n
          from best b group by b.player_id)
      select u.player_id, rank() over (order by u.pts desc, u.t asc), u.pc, u.t, u.pts, u.n from per u;
  end if;
end $$;

-- ---------- public API (callable without signing in) ----------
create or replace function public.qm_join(p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'); v_n bigint; p qm_players;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 40 then
    raise exception 'Enter your name (2 to 40 characters).';
  end if;
  if (select count(*) from qm_players) >= 5000 then raise exception 'Quiz Mania is full.'; end if;
  v_n := nextval('qm_player_seq');
  insert into qm_players (id, code, name) values (v_n, 'AS' || case when v_n < 1000 then lpad(v_n::text, 3, '0') else v_n::text end, v_name) returning * into p;
  return jsonb_build_object('code', p.code, 'name', p.name, 'token', p.token);
end $$;

-- Sign back in on another device: player code + the same name.
create or replace function public.qm_login(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p qm_players;
begin
  select * into p from qm_players
   where code = upper(trim(coalesce(p_code, '')))
     and lower(name) = lower(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'));
  if not found then raise exception 'No player found with that code and name.'; end if;
  return jsonb_build_object('code', p.code, 'name', p.name, 'token', p.token);
end $$;

create or replace function public.qm_me(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p qm_players := qm_player_of(p_token);
begin
  return jsonb_build_object('code', p.code, 'name', p.name);
end $$;

create or replace function public.qm_quizzes(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p qm_players := qm_player_of(p_token); v jsonb;
begin
  perform qm_expire(p.id);
  select coalesce(jsonb_agg(x order by x->>'title'), '[]'::jsonb) into v from (
    select jsonb_build_object(
      'id', z.id, 'title', z.title,
      'description', to_jsonb(z)->>'description', 'category', to_jsonb(z)->>'category',
      'difficulty', to_jsonb(z)->>'difficulty',
      'duration_seconds', z.duration_seconds, 'passing_score', z.passing_score,
      'question_count', (select count(*) from quiz_questions qq join questions q on q.id = qq.question_id where qq.quiz_id = z.id),
      'attempts_used', (select count(*) from qm_attempts a where a.player_id = p.id and a.quiz_id = z.id),
      'max_attempts', qm_max_attempts(),
      'in_progress_id', (select a.id from qm_attempts a where a.player_id = p.id and a.quiz_id = z.id and a.status = 'IN_PROGRESS' limit 1),
      'best', (select max(a.percentage) from qm_attempts a where a.player_id = p.id and a.quiz_id = z.id and a.status <> 'IN_PROGRESS'),
      'last_attempt_id', (select a.id from qm_attempts a where a.player_id = p.id and a.quiz_id = z.id and a.status <> 'IN_PROGRESS'
                           order by a.submitted_at desc limit 1)) as x
      from quizzes z where qm_is_live(z.id)) s;
  return v;
end $$;

create or replace function public.qm_start(p_token uuid, p_quiz uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare p qm_players := qm_player_of(p_token); z jsonb; v_id uuid; v_qs uuid[]; v_shuffle boolean;
begin
  perform 1 from qm_players where id = p.id for update;  -- one start at a time per guest
  perform qm_expire(p.id);
  if not qm_is_live(p_quiz) then raise exception 'This quiz is not available.'; end if;
  select a.id into v_id from qm_attempts a where a.player_id = p.id and a.quiz_id = p_quiz and a.status = 'IN_PROGRESS' limit 1;
  if v_id is not null then return v_id; end if;
  if (select count(*) from qm_attempts a where a.player_id = p.id and a.quiz_id = p_quiz) >= qm_max_attempts() then
    raise exception 'You have already played this quiz.';
  end if;
  select to_jsonb(q) into z from quizzes q where q.id = p_quiz;
  v_shuffle := coalesce((z->>'shuffle_questions')::boolean, false);
  v_qs := array(select qq.question_id from quiz_questions qq join questions q on q.id = qq.question_id
                 where qq.quiz_id = p_quiz
                 order by case when v_shuffle then random() end, qq.display_order);
  if cardinality(v_qs) = 0 then raise exception 'This quiz has no questions.'; end if;
  insert into qm_attempts (player_id, quiz_id, question_ids, deadline)
  values (p.id, p_quiz, v_qs, now() + make_interval(secs => (z->>'duration_seconds')::int))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.qm_get_attempt(p_token uuid, p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a qm_attempts := qm_attempt_of(p_token, p_attempt); z jsonb;
begin
  if a.status <> 'IN_PROGRESS' then return jsonb_build_object('done', true, 'attempt_id', a.id); end if;
  select to_jsonb(q) into z from quizzes q where q.id = a.quiz_id;
  return jsonb_build_object(
    'quiz', jsonb_build_object('id', a.quiz_id, 'title', z->>'title', 'system_id', z->'system_id',
                               'duration_seconds', (z->>'duration_seconds')::int,
                               'immediate_feedback', coalesce((z->>'immediate_feedback')::boolean, false)),
    'questions', (select coalesce(jsonb_agg(s.q order by u.ord), '[]'::jsonb)
                    from unnest(a.question_ids) with ordinality u(id, ord)
                    cross join lateral (select qm_shape(u.id, coalesce((z->>'shuffle_options')::boolean, false), a.id::text) as q) s
                   where s.q is not null),
    'answers', a.answers,
    'attempt', jsonb_build_object('deadline', a.deadline, 'server_now', now()));
end $$;

create or replace function public.qm_save_answer(
  p_token uuid, p_attempt uuid, p_question uuid, p_answer jsonb, p_flagged boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a qm_attempts := qm_attempt_of(p_token, p_attempt); v_imm boolean; v_old jsonb; v_entry jsonb; v_fb jsonb;
begin
  select * into a from qm_attempts where id = a.id for update;
  if a.status <> 'IN_PROGRESS' then raise exception 'Time is up: this quiz is already submitted.'; end if;
  if now() > a.deadline + interval '5 seconds' then raise exception 'Time is up.'; end if;
  if not (p_question = any(a.question_ids)) then raise exception 'Question is not part of this quiz.'; end if;
  if pg_column_size(p_answer) > 8000 then raise exception 'Answer too large.'; end if;
  select coalesce((to_jsonb(z)->>'immediate_feedback')::boolean, false) into v_imm from quizzes z where z.id = a.quiz_id;
  v_old := a.answers->p_question::text;
  if v_imm and v_old->'feedback' is not null and v_old->'feedback' <> 'null'::jsonb then
    -- already checked: the answer is locked, only the review flag can change
    a.answers := jsonb_set(a.answers, array[p_question::text], v_old || jsonb_build_object('flagged', coalesce(p_flagged, false)));
    update qm_attempts set answers = a.answers where id = a.id;
    return jsonb_build_object('feedback', v_old->'feedback');
  end if;
  v_entry := jsonb_build_object('answer', p_answer, 'flagged', coalesce(p_flagged, false));
  if v_imm and p_answer is not null and jsonb_typeof(p_answer) = 'object' and p_answer <> '{}'::jsonb then
    v_fb := jsonb_build_object('is_correct', qm_grade(p_question, p_answer) >= 1,
                               'explanation', (select x.explanation from questions x where x.id = p_question));
    v_entry := v_entry || jsonb_build_object('feedback', v_fb);
  end if;
  update qm_attempts set answers = jsonb_set(answers, array[p_question::text], v_entry) where id = a.id;
  return jsonb_build_object('feedback', v_fb);
end $$;

create or replace function public.qm_submit(p_token uuid, p_attempt uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare a qm_attempts := qm_attempt_of(p_token, p_attempt);
begin
  if a.status = 'IN_PROGRESS' then
    perform qm_finalize(a.id, case when now() > a.deadline then 'TIMEOUT' else 'COMPLETED' end);
  end if;
  return a.id;
end $$;

create or replace function public.qm_result(p_token uuid, p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a qm_attempts := qm_attempt_of(p_token, p_attempt); z jsonb; v_rank bigint; v_n bigint;
begin
  if a.status = 'IN_PROGRESS' then raise exception 'This quiz is still in progress.'; end if;
  select to_jsonb(q) into z from quizzes q where q.id = a.quiz_id;
  select b.rk into v_rank from qm_board(a.quiz_id) b where b.player_id = a.player_id;
  select count(*) into v_n from qm_board(a.quiz_id);
  return jsonb_build_object(
    'quiz_id', a.quiz_id, 'title', z->>'title', 'passing_score', (z->>'passing_score')::numeric,
    'status', a.status, 'score', a.score, 'total', a.total, 'percentage', a.percentage, 'time_s', a.time_s,
    'rank', v_rank, 'players', v_n,
    'questions', (select coalesce(jsonb_agg(jsonb_build_object(
                     'n', u.ord, 'text', x.question_text, 'type', x.question_type, 'points', x.points,
                     'answered', coalesce(a.answers->u.id::text->'answer', '{}'::jsonb) <> '{}'::jsonb
                                 and a.answers->u.id::text->'answer' <> 'null'::jsonb,
                     'correct', coalesce((a.answers->u.id::text->>'correct')::boolean, false),
                     'earned', coalesce((a.answers->u.id::text->>'earned')::numeric, 0),
                     'explanation', x.explanation) order by u.ord), '[]'::jsonb)
                    from unnest(a.question_ids) with ordinality u(id, ord)
                    join questions x on x.id = u.id));
end $$;

-- Public board (no sign-in needed, e.g. for a projector). Top p_limit plus the caller's own row.
create or replace function public.qm_leaderboard(p_quiz uuid default null, p_token uuid default null, p_limit int default 20)
returns table (rank bigint, code text, name text, pct numeric, points numeric, quizzes int, time_s int, is_me boolean)
language plpgsql security definer set search_path = public as $$
begin
  perform qm_expire(null);
  return query
    select b.rk, p.code, p.name, b.pct, b.points, b.quizzes, b.time_s, (p_token is not null and p.token = p_token)
      from qm_board(p_quiz) b join qm_players p on p.id = b.player_id
     where b.rk <= least(greatest(coalesce(p_limit, 20), 1), 100) or (p_token is not null and p.token = p_token)
     order by b.rk, p.code;
end $$;

create or replace function public.qm_quiz_titles() returns table (id uuid, title text)
language sql stable security definer set search_path = public as $$
  select z.id, z.title from quizzes z where qm_is_live(z.id) order by z.title
$$;

-- ---------- permissions ----------
-- Internal helpers: nobody may call them directly.
revoke all on function public.qm_max_attempts() from public, anon, authenticated;
revoke all on function public.qm_is_live(uuid) from public, anon, authenticated;
revoke all on function public.qm_uuids(jsonb) from public, anon, authenticated;
revoke all on function public.qm_objs(uuid[]) from public, anon, authenticated;
revoke all on function public.qm_in_subtree(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.qm_shape(uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.qm_grade(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.qm_finalize(uuid, text) from public, anon, authenticated;
revoke all on function public.qm_expire(bigint) from public, anon, authenticated;
revoke all on function public.qm_player_of(uuid) from public, anon, authenticated;
revoke all on function public.qm_attempt_of(uuid, uuid) from public, anon, authenticated;
revoke all on function public.qm_board(uuid) from public, anon, authenticated;

-- Guest API.
do $$
declare f text;
begin
  foreach f in array array[
    'qm_join(text)', 'qm_login(text, text)', 'qm_me(uuid)', 'qm_quizzes(uuid)', 'qm_start(uuid, uuid)',
    'qm_get_attempt(uuid, uuid)', 'qm_save_answer(uuid, uuid, uuid, jsonb, boolean)', 'qm_submit(uuid, uuid)',
    'qm_result(uuid, uuid)', 'qm_leaderboard(uuid, uuid, int)', 'qm_quiz_titles()']
  loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
