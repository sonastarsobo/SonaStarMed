-- =====================================================================================
-- QUIZ MANIA  (temporary event add-on)  -  REMOVE AFTER THE EVENT
-- Run in the Supabase SQL editor. Deletes every guest, every guest attempt, the event quiz
-- "Quiz Mania: Anatomy Challenge" with its questions, and every Quiz Mania function / policy.
-- Everything else in the regular app (other quizzes, questions, students, attempts) is not touched.
--
-- Optional first: export the final leaderboard
--   select * from qm_leaderboard(null, null, 100);
--
-- Then, in the code:
--   1. delete the folder  quiz-mania/
--   2. remove the lines marked  QUIZ-MANIA  in  login.html  and  js/session.js
-- =====================================================================================

-- The event quiz from seed_quiz.sql and its questions (questions still used by another quiz are kept).
delete from public.quizzes where title = 'Quiz Mania: Anatomy Challenge';
delete from public.questions q
 where 'quiz-mania' = any(q.tags)
   and not exists (select 1 from public.quiz_questions qq where qq.question_id = q.id);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig
             from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname like 'qm\_%'
  loop
    execute 'drop function if exists ' || f.sig || ' cascade';
  end loop;
end $$;

drop table if exists public.qm_attempts cascade;
drop table if exists public.qm_players cascade;
drop sequence if exists public.qm_player_seq;

drop policy if exists qm_anon_read_systems on public.anatomy_systems;
drop policy if exists qm_anon_read_structures on public.anatomy_structures;

notify pgrst, 'reload schema';
