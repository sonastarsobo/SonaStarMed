-- =====================================================================================
-- QUIZ MANIA  (temporary event add-on)  -  REMOVE AFTER THE EVENT
-- Run in the Supabase SQL editor. Deletes every guest, every guest attempt and every
-- Quiz Mania function / policy. The regular app's data (quizzes, questions, students,
-- assessment attempts) is not touched.
--
-- Optional first: export the final leaderboard
--   select * from qm_leaderboard(null, null, 100);
--
-- Then, in the code:
--   1. delete the folder  quiz-mania/
--   2. remove the lines marked  QUIZ-MANIA  in  login.html  and  js/session.js
-- =====================================================================================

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
