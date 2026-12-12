-- =====================================================================================
-- QUIZ MANIA  -  event quiz: "Quiz Mania: Anatomy Challenge"  (15 questions, 15 minutes, all 3D question types)
-- Run in the Supabase SQL editor AFTER install.sql. Run once (it stops if the quiz already exists).
--
--   3 x 3D identification, 3 x Find the structure, 3 x Label anatomy,
--   3 x Select multiple structures, 3 x Sequence  -  covering 10 body systems.
--
-- The quiz is published but assigned to nobody, so it shows in Quiz Mania and not on
-- students' Assessment page. Its questions carry the tag "quiz-mania".
-- To delete it after the event, run the block at the end of remove.sql.
-- =====================================================================================

-- structure / system lookups by exact name (stops with a clear error if a name is missing)
create or replace function pg_temp.qm_s(n text) returns uuid language plpgsql as $f$
declare v uuid;
begin
  select id into v from public.anatomy_structures where name = n order by id limit 1;
  if v is null then raise exception 'Anatomy structure not found: %', n; end if;
  return v;
end $f$;
create or replace function pg_temp.qm_sys(n text) returns uuid language plpgsql as $f$
declare v uuid;
begin
  select id into v from public.anatomy_systems where name = n limit 1;
  if v is null then raise exception 'Anatomy system not found: %', n; end if;
  return v;
end $f$;

do $$
declare v_quiz uuid; v_q uuid;
begin
  if exists (select 1 from public.quizzes where title = 'Quiz Mania: Anatomy Challenge') then
    raise exception 'The quiz "%" already exists. Delete it first (see remove.sql) to re-create it.', 'Quiz Mania: Anatomy Challenge';
  end if;

  insert into public.quizzes (title, description, category, difficulty, duration_seconds, passing_score,
                              status, shuffle_questions, shuffle_options, immediate_feedback)
  values ('Quiz Mania: Anatomy Challenge',
          'Event quiz: 15 clinical anatomy questions in 15 minutes, answered on the 3D model.',
          'Quiz Mania', 'HARD', 900, 50, 'PUBLISHED', true, true, false)
  returning id into v_quiz;


  -- 1. IDENTIFY_3D - Skeleton
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('The highlighted carpal bone is the most frequently fractured carpal bone, and a fracture through its waist risks avascular necrosis of the proximal pole because its blood supply enters distally (retrograde). Identify the bone.', 'IDENTIFY_3D', 2, 'HARD', pg_temp.qm_sys('Skeleton'), array['skeleton', 'carpals', 'clinical', 'quiz-mania']::text[],
          'The scaphoid forms the floor of the anatomical snuffbox and receives its blood supply from the radial artery via distal branches. Tenderness in the snuffbox after a fall on an outstretched hand suggests scaphoid fracture; initial X-rays may be normal.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', jsonb_build_object('target_structure_ids', to_jsonb(array[pg_temp.qm_s('Scaphoid bone (right)')]::uuid[])), '{}'::jsonb, null, 'APPROVED')
  returning id into v_q;
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Scaphoid', true, 0);
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Lunate', false, 1);
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Capitate', false, 2);
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Triquetrum', false, 3);
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 1);

  -- 2. IDENTIFY_3D - Muscular
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('Paralysis of the highlighted muscle, from injury to the long thoracic nerve (C5-C7) during mastectomy or axillary dissection, produces winging of the scapula. Identify the muscle.', 'IDENTIFY_3D', 2, 'HARD', pg_temp.qm_sys('Muscular'), array['muscular', 'thorax', 'clinical', 'quiz-mania']::text[],
          'Serratus anterior protracts and rotates the scapula upward, holding its medial border against the thoracic wall. Injury to the long thoracic nerve of Bell causes medial winging, evident when pushing against a wall.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', jsonb_build_object('target_structure_ids', to_jsonb(array[pg_temp.qm_s('Serratus anterior muscle (right)')]::uuid[])), '{}'::jsonb, null, 'APPROVED')
  returning id into v_q;
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Rhomboid major', false, 0);
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Latissimus dorsi', false, 1);
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Serratus anterior', true, 2);
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Trapezius', false, 3);
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 2);

  -- 3. IDENTIFY_3D - Respiratory
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('The highlighted laryngeal cartilage is the only one that forms a complete ring and is the site of emergency cricothyroidotomy via the cricothyroid membrane. Identify it.', 'IDENTIFY_3D', 2, 'HARD', pg_temp.qm_sys('Respiratory'), array['respiratory', 'larynx', 'cartilages', 'quiz-mania']::text[],
          'The cricoid lies at the C6 level and marks the junction of the larynx and trachea (also pharynx and esophagus). Its complete ring prevents collapse of the subglottic airway.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', jsonb_build_object('target_structure_ids', to_jsonb(array[pg_temp.qm_s('Cricoid cartilage')]::uuid[])), '{}'::jsonb, null, 'APPROVED')
  returning id into v_q;
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Arytenoid cartilage', false, 0);
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Thyroid cartilage', false, 1);
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Cricoid cartilage', true, 2);
  insert into public.question_options (question_id, option_text, is_correct, display_order) values (v_q, 'Epiglottis', false, 3);
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 3);

  -- 4. FIND_STRUCTURE - Nervous
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('Click the lobe containing Broca''s area (inferior frontal gyrus, dominant hemisphere), a lesion of which causes non-fluent expressive aphasia with preserved comprehension.', 'FIND_STRUCTURE', 2, 'HARD', pg_temp.qm_sys('Nervous'), array['nervous', 'cerebrum', 'language', 'quiz-mania']::text[],
          'Broca''s area (Brodmann areas 44 and 45) lies in the inferior frontal gyrus. Wernicke''s area (area 22) in the temporal lobe gives fluent but meaningless speech.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', '{}'::jsonb, jsonb_build_object('structure_ids', to_jsonb('{}'::uuid[])), pg_temp.qm_s('Frontal lobe'), 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 4);

  -- 5. FIND_STRUCTURE - Cardiovascular
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('Click the coronary artery that supplies the SA node in about 60% of people and the AV node in about 80%.', 'FIND_STRUCTURE', 2, 'HARD', pg_temp.qm_sys('Cardiovascular'), array['cardiovascular', 'coronary arteries', 'quiz-mania']::text[],
          'The right coronary artery runs in the right atrioventricular groove. Proximal RCA occlusion can cause sinus bradycardia or AV block and inferior wall infarction.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', '{}'::jsonb, jsonb_build_object('structure_ids', to_jsonb('{}'::uuid[])), pg_temp.qm_s('Right coronary artery'), 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 5);

  -- 6. FIND_STRUCTURE - Digestive
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('Click the vermiform appendix, whose base is surface-marked at McBurney''s point and is most commonly retrocaecal in position.', 'FIND_STRUCTURE', 2, 'HARD', pg_temp.qm_sys('Digestive'), array['digestive', 'appendix', 'clinical', 'quiz-mania']::text[],
          'The appendix arises from the posteromedial wall of the caecum where the three taeniae coli converge. McBurney''s point lies one-third of the way from the right ASIS to the umbilicus.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', '{}'::jsonb, jsonb_build_object('structure_ids', to_jsonb('{}'::uuid[])), pg_temp.qm_s('Vermiform appendix'), 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 6);

  -- 7. LABEL_ANATOMY - Nervous
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('Pin 1 marks the only cranial nerve that emerges from the dorsal surface of the brainstem and decussates before exiting. Choose its name.', 'LABEL_ANATOMY', 2, 'HARD', pg_temp.qm_sys('Nervous'), array['nervous', 'cranial nerves', 'brainstem', 'quiz-mania']::text[],
          'The trochlear nerve supplies superior oblique and has the longest intracranial course. A lesion causes vertical diplopia and a compensatory head tilt away from the affected side.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', jsonb_build_object('labels', to_jsonb(array[pg_temp.qm_s('Trochlear nerve (IV) (right)')]::uuid[]), 'distractor_ids', to_jsonb(array[pg_temp.qm_s('Facial nerve (VII) (right)'), pg_temp.qm_s('Trigeminal nerve (V) (right)'), pg_temp.qm_s('Abducens nerve (VI) (right)')]::uuid[])), '{}'::jsonb, null, 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 7);

  -- 8. LABEL_ANATOMY - Cardiovascular
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('Pin 1 marks the cardiac vein that ascends in the anterior interventricular groove beside the LAD and drains to the coronary sinus. Choose its name.', 'LABEL_ANATOMY', 2, 'HARD', pg_temp.qm_sys('Cardiovascular'), array['cardiovascular', 'cardiac veins', 'quiz-mania']::text[],
          'The great cardiac vein accompanies the LAD, turns into the left AV groove, and becomes the coronary sinus at the oblique vein of the left atrium. The middle cardiac vein accompanies the posterior interventricular artery.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', jsonb_build_object('labels', to_jsonb(array[pg_temp.qm_s('Great cardiac vein')]::uuid[]), 'distractor_ids', to_jsonb(array[pg_temp.qm_s('Middle cardiac vein'), pg_temp.qm_s('Coronary sinus')]::uuid[])), '{}'::jsonb, null, 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 8);

  -- 9. LABEL_ANATOMY - Endocrine
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('Pins 1 and 2 mark the small glands embedded in the posterior surface of the right thyroid lobe, whose accidental removal in thyroidectomy causes hypocalcaemic tetany. Name each pin.', 'LABEL_ANATOMY', 2, 'HARD', pg_temp.qm_sys('Endocrine'), array['endocrine', 'neck', 'parathyroid', 'quiz-mania']::text[],
          'The superior parathyroids derive from the 4th pharyngeal pouch and the inferior parathyroids from the 3rd. PTH raises serum calcium.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', jsonb_build_object('labels', to_jsonb(array[pg_temp.qm_s('Superior parathyroid gland (right)'), pg_temp.qm_s('Inferior parathyroid gland (right)')]::uuid[]), 'distractor_ids', to_jsonb(array[pg_temp.qm_s('Thyroid gland'), pg_temp.qm_s('Right lobe of thymus')]::uuid[])), '{}'::jsonb, null, 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 9);

  -- 10. MULTI_STRUCTURE - Skeleton
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('On the RIGHT side of the skull, select ALL bones that meet at the pterion, the weakest part of the lateral skull wall overlying the anterior division of the middle meningeal artery.', 'MULTI_STRUCTURE', 3, 'HARD', pg_temp.qm_sys('Skeleton'), array['skeleton', 'skull', 'pterion', 'clinical', 'quiz-mania']::text[],
          'The pterion is an H-shaped sutural junction of the frontal, parietal, temporal (squamous part) and sphenoid (greater wing). A blow here can tear the middle meningeal artery and cause an extradural haematoma.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', '{}'::jsonb, jsonb_build_object('structure_ids', to_jsonb(array[pg_temp.qm_s('Frontal bone'), pg_temp.qm_s('Parietal bone (right)'), pg_temp.qm_s('Temporal bone (right)'), pg_temp.qm_s('Sphenoid bone')]::uuid[])), null, 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 10);

  -- 11. MULTI_STRUCTURE - Muscular
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('In the RIGHT upper limb, select ALL muscles supplied by the radial nerve (including its deep branch, the posterior interosseous nerve): there are three to find among triceps, brachioradialis, supinator, pronator teres, flexor carpi ulnaris and biceps.', 'MULTI_STRUCTURE', 3, 'HARD', pg_temp.qm_sys('Muscular'), array['muscular', 'upper limb', 'radial nerve', 'quiz-mania']::text[],
          'The radial nerve supplies all extensors of the arm and forearm plus brachioradialis and supinator. Pronator teres is median; biceps is musculocutaneous; flexor carpi ulnaris is ulnar. Injury in the spiral groove spares triceps but causes wrist drop.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', '{}'::jsonb, jsonb_build_object('structure_ids', to_jsonb(array[pg_temp.qm_s('Triceps brachii'), pg_temp.qm_s('Brachioradialis muscle (right)'), pg_temp.qm_s('Supinator (right)')]::uuid[])), null, 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 11);

  -- 12. MULTI_STRUCTURE - Digestive
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('Select ALL secondarily retroperitoneal structures.', 'MULTI_STRUCTURE', 3, 'HARD', pg_temp.qm_sys('Digestive'), array['digestive', 'peritoneum', 'quiz-mania']::text[],
          'Secondarily retroperitoneal organs were intraperitoneal in the embryo and fused to the posterior wall. Transverse colon, sigmoid colon and stomach remain intraperitoneal.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', '{}'::jsonb, jsonb_build_object('structure_ids', to_jsonb(array[pg_temp.qm_s('Ascending colon'), pg_temp.qm_s('Descending colon'), pg_temp.qm_s('Pancreas')]::uuid[])), null, 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 12);

  -- 13. SEQUENCE - Urinary
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('Arrange the passage of filtrate through the nephron.', 'SEQUENCE', 3, 'HARD', pg_temp.qm_sys('Urinary'), array['urinary', 'nephron', 'quiz-mania']::text[],
          'About 65% of filtrate is reabsorbed in the PCT. The ascending limb is impermeable to water, creating the medullary gradient, and the collecting duct responds to ADH.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', jsonb_build_object('items', '[{"text": "Bowman''s capsule"}, {"text": "Proximal convoluted tubule"}, {"text": "Descending limb of loop of Henle"}, {"text": "Ascending limb of loop of Henle"}, {"text": "Distal convoluted tubule"}, {"text": "Collecting duct"}]'::jsonb), '{}'::jsonb, null, 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 13);

  -- 14. SEQUENCE - Reproductive
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('Arrange the path of the ovum after ovulation through the uterine tube.', 'SEQUENCE', 3, 'HARD', pg_temp.qm_sys('Reproductive'), array['reproductive', 'female', 'ovum', 'quiz-mania']::text[],
          'Fimbriae sweep the oocyte into the infundibulum. The ovum is transported by ciliary action and peristalsis, and implantation normally takes place in the posterior uterine wall.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', jsonb_build_object('items', '[{"text": "Infundibulum (fimbriae)"}, {"text": "Ampulla"}, {"text": "Isthmus"}, {"text": "Intramural (uterine) part"}, {"text": "Uterine cavity"}]'::jsonb), '{}'::jsonb, null, 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 14);

  -- 15. SEQUENCE - Lymphatic
  insert into public.questions (question_text, question_type, points, difficulty, system_id, tags, explanation,
                                reference_material, highlight_color, payload, answer_key, correct_structure_id, review_status)
  values ('Arrange the sequence of lymph flow in the deep lymphatics of the lower limb.', 'SEQUENCE', 3, 'HARD', pg_temp.qm_sys('Lymphatic'), array['lymphatic', 'lower limb', 'quiz-mania']::text[],
          'Lymph from the lower limb eventually reaches the thoracic duct via the cisterna chyli. Testicular lymph bypasses the inguinal nodes and drains directly to para-aortic nodes.', 'Gray''s Anatomy for Students; BD Chaurasia''s Human Anatomy; Snell''s Clinical Anatomy', '#00e1ff', jsonb_build_object('items', '[{"text": "Popliteal nodes"}, {"text": "Deep inguinal nodes"}, {"text": "External iliac nodes"}, {"text": "Common iliac nodes"}, {"text": "Lumbar (para-aortic) nodes"}, {"text": "Cisterna chyli"}]'::jsonb), '{}'::jsonb, null, 'APPROVED')
  returning id into v_q;
  insert into public.quiz_questions (quiz_id, question_id, display_order) values (v_quiz, v_q, 15);

  raise notice 'Created quiz % with 15 questions.', v_quiz;
end $$;

notify pgrst, 'reload schema';
