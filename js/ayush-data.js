// Content for the AYUSH page (Yoga + Ayurveda). Text only; positions/colours used by the 3D scene too.
// These are traditional models taught in Yoga and Ayurveda, shown alongside anatomy for comparison.

// ---------- 7 chakras, bottom to top (y = height on the figure in metres) ----------
export const CHAKRAS = [
  { key: "muladhara", level: "Coccyx, at the pelvic floor", name: "Muladhara", en: "Root", loc: "Base of the spine (perineum)", element: "Earth (Prithvi)", bija: "LAM", petals: 4, color: "#ff3b3b", pos: [0, 0.925, -0.02] },
  { key: "svadhisthana", level: "Sacrum", name: "Svadhisthana", en: "Sacral", loc: "Lower abdomen, below the navel", element: "Water (Jala)", bija: "VAM", petals: 6, color: "#ff8c1a", pos: [0, 1.02, -0.015] },
  { key: "manipura", level: "L1-L2, behind the navel", name: "Manipura", en: "Solar plexus", loc: "Navel region", element: "Fire (Agni)", bija: "RAM", petals: 10, color: "#ffd21a", pos: [0, 1.12, -0.01] },
  { key: "anahata", level: "T4-T6, heart level", name: "Anahata", en: "Heart", loc: "Centre of the chest", element: "Air (Vayu)", bija: "YAM", petals: 12, color: "#3ddc6a", pos: [0, 1.29, -0.01] },
  { key: "vishuddha", level: "C3-C5, throat", name: "Vishuddha", en: "Throat", loc: "Throat", element: "Space (Akasha)", bija: "HAM", petals: 16, color: "#2fa8ff", pos: [0, 1.49, 0] },
  { key: "ajna", level: "Between the eyebrows (glabella)", name: "Ajna", en: "Third eye", loc: "Between the eyebrows", element: "Mind (Manas)", bija: "OM", petals: 2, color: "#6b6bff", pos: [0, 1.665, 0.035] },
  { key: "sahasrara", level: "Vertex of the skull", name: "Sahasrara", en: "Crown", loc: "Top of the head", element: "Pure awareness", bija: "(silence)", petals: 1000, color: "#c06bff", pos: [0, 1.775, 0] },
];

// ---------- breathing patterns: seconds for [inhale, hold in, exhale, hold out] ----------
export const PATTERNS = [
  { key: "coherent", name: "Dirgha (deep, even)", phases: [5, 0, 5, 0], note: "Slow, equal in and out breath, about 6 breaths a minute. Good to start with." },
  { key: "box", name: "Sama Vritti (box)", phases: [4, 4, 4, 4], note: "Equal inhale, hold, exhale and hold. Builds breath control (kumbhaka)." },
  { key: "478", name: "4-7-8 (calming)", phases: [4, 7, 8, 0], note: "Long hold and longer exhale. Calming; stop if you feel light-headed." },
  { key: "ujjayi", name: "Ujjayi rhythm", phases: [4, 2, 6, 0], note: "Exhale longer than inhale, with a soft throat sound in practice." },
];
export const PHASES = [
  { name: "Inhale", sk: "Puraka", hold: true },
  { name: "Hold", sk: "Antara kumbhaka", hold: true },
  { name: "Exhale", sk: "Rechaka", hold: false },
  { name: "Hold", sk: "Bahya kumbhaka", hold: false },
];

// ---------- doshas ----------
export const DOSHAS = {
  vata: {
    name: "Vata", body: "Ectomorph: light, thin frame", elements: "Air + Space",
    gunas: ["dry", "light", "cold", "rough", "mobile", "subtle"],
    agni: "Vishama agni (irregular)",
    digestion: "Appetite and digestion vary from day to day; tends to gas and bloating.",
    color: "#9b8cff",
  },
  pitta: {
    name: "Pitta", body: "Mesomorph: medium, muscular frame", elements: "Fire + Water",
    gunas: ["hot", "sharp", "light", "oily", "liquid", "spreading"],
    agni: "Tikshna agni (sharp)",
    digestion: "Strong, fast digestion and high metabolic heat; tends to acidity if meals are missed.",
    color: "#ff6a2b",
  },
  kapha: {
    name: "Kapha", body: "Endomorph: broad, solid frame", elements: "Earth + Water",
    gunas: ["heavy", "slow", "cool", "oily", "smooth", "stable"],
    agni: "Manda agni (slow)",
    digestion: "Slow, steady digestion; feels heavy after large meals, gains weight easily.",
    color: "#59c7b0",
  },
};
// Values 0-100 per dosha, blended by the slider.
export const AGNI_METRICS = [
  { key: "speed", label: "Digestion speed", v: 55, p: 92, k: 28 },
  { key: "heat", label: "Metabolic heat", v: 35, p: 95, k: 25 },
  { key: "regular", label: "Regularity", v: 20, p: 72, k: 85 },
  { key: "mass", label: "Body mass", v: 22, p: 55, k: 90 },
];

// Prakriti self-check. Answers are [vata, pitta, kapha].
export const PRAKRITI_QUIZ = [
  { q: "Body frame", a: ["Thin, light, hard to gain weight", "Medium, muscular", "Broad, solid, gains weight easily"] },
  { q: "Skin", a: ["Dry, cool, rough", "Warm, oily, reddens easily", "Thick, smooth, cool and moist"] },
  { q: "Appetite", a: ["Irregular, sometimes I forget to eat", "Strong; irritable if I miss a meal", "Steady but low; I can skip meals easily"] },
  { q: "Digestion", a: ["Variable, with gas or bloating", "Fast, sometimes acidity", "Slow, heavy after meals"] },
  { q: "Body temperature", a: ["I feel cold easily", "I feel hot easily", "I dislike cold and damp"] },
  { q: "Sleep", a: ["Light, often interrupted", "Moderate and sound", "Deep and long, hard to wake"] },
  { q: "Under stress I become", a: ["Anxious and worried", "Irritable and critical", "Withdrawn and stubborn"] },
  { q: "Energy and pace", a: ["Quick bursts, tire fast", "Focused and intense", "Slow, steady, great stamina"] },
];

// ---------- Pancha Kosha (Taittiriya Upanishad) ----------
export const KOSHAS = [
  {
    name: "Annamaya", en: "Food sheath (physical body)",
    text: "The densest layer, built and sustained by food (anna): bones, muscles and tissues.",
    shows: "Solid skeleton, muscle layer and skin.",
  },
  {
    name: "Pranamaya", en: "Vital-energy sheath",
    text: "Life force (prana) carried by the breath. Yoga describes five movements of prana, the vayus.",
    shows: "Body fades; the respiratory system breathes and the five vayus flow.",
  },
  {
    name: "Manomaya", en: "Mental sheath",
    text: "The mind (manas) that receives the senses and reacts with emotion.",
    shows: "Sense organs and their pathways into the brain's emotional centres (limbic system).",
  },
  {
    name: "Vijnanamaya", en: "Wisdom sheath",
    text: "The discerning intellect (buddhi) that judges, decides and witnesses.",
    shows: "Forebrain glow and a halo of awareness.",
  },
  {
    name: "Anandamaya", en: "Bliss sheath",
    text: "The innermost sheath of deep joy and peace, said to be glimpsed in deep sleep and meditation.",
    shows: "The body dissolves into a soft aura.",
  },
];

export const VAYUS = [
  { name: "Prana", dir: "Inward", seat: "Chest and head", role: "Takes in breath, food and impressions.", color: "#ffd54a" },
  { name: "Apana", dir: "Downward and out", seat: "Pelvis", role: "Elimination and grounding.", color: "#ff6b4a" },
  { name: "Samana", dir: "Circling to the centre", seat: "Navel", role: "Digestion and assimilation.", color: "#3ddc97" },
  { name: "Udana", dir: "Upward", seat: "Throat", role: "Speech, effort and rising awareness.", color: "#6fa2ff" },
  { name: "Vyana", dir: "Outward, everywhere", seat: "Whole body", role: "Circulation and coordination.", color: "#e9a6ff" },
];

export const SENSES = [
  { key: "sight", name: "Sight (eyes)", path: "Eye → optic nerve → thalamus → limbic system", color: "#6fa2ff" },
  { key: "hearing", name: "Hearing (ears)", path: "Ear → auditory nerve → thalamus → limbic system", color: "#b98cff" },
  { key: "smell", name: "Smell (nose)", path: "Nose → olfactory bulb → limbic system (skips the thalamus)", color: "#3ddc97" },
  { key: "taste", name: "Taste (tongue)", path: "Tongue → brainstem → thalamus → limbic system", color: "#ffc54d" },
  { key: "touch", name: "Touch (skin)", path: "Hand → spinal cord → brainstem → thalamus → limbic system", color: "#ff8a65" },
];

export const KOSHA_QUIZ = [
  { s: "Sustained by food: bones, muscles and tissues.", a: 0 },
  { s: "Hunger, thirst and physical health belong here.", a: 0 },
  { s: "The five vayus such as Udana and Apana move here.", a: 1 },
  { s: "Breath and vital energy.", a: 1 },
  { s: "The senses feed it; it feels emotions and reacts.", a: 2 },
  { s: "Thoughts, likes and dislikes.", a: 2 },
  { s: "The discerning intellect (buddhi) that judges and decides.", a: 3 },
  { s: "Insight and witnessing awareness.", a: 3 },
  { s: "The innermost layer of deep joy, glimpsed in deep sleep.", a: 4 },
  { s: "Peace that lies beyond thought.", a: 4 },
];

// How each real structure ties to the AYUSH models (shown in Learn when a structure is clicked)
export const ROLE_NOTES = {
  lungs: "Pranayama trains slow, full breathing that uses the whole lung, including the lower lobes that shallow chest breathing leaves underused.",
  diaphragm: "The main muscle of pranayama. Each inhale (puraka) contracts and flattens it; each exhale (rechaka) lets it rise again.",
  ribs: "The rib cage widens and lifts as you breathe in (bucket-handle and pump-handle movements), which deep yogic breathing exaggerates.",
  airway: "The path of the breath in pranayama: nose, pharynx, larynx, trachea, then the two main bronchi. Ujjayi narrows the glottis to make its soft sound.",
  vertebrae: "Yoga places the sushumna channel and the seven chakras along the spine, from the coccyx to the crown.",
  skull: "Sahasrara, the crown chakra, is placed at the vertex of the skull.",
  heart: "Anahata, the heart chakra, sits at heart level; Prana vayu is said to be seated in the chest.",
  stomach: "Ayurveda locates jatharagni, the main digestive fire, in the stomach and small intestine. Its strength differs by dosha.",
  brain: "Manomaya kosha, the mental sheath, works through the brain and senses; Vijnanamaya, the wisdom sheath, through discernment.",
  thalamus: "The relay station for every sense except smell, on the way to the cortex and the limbic system.",
  limbic: "Amygdala and hippocampus tag sensory input with emotion and memory: the reactive mind of Manomaya kosha.",
  spinalCord: "Carries touch and body sensation up to the brain; in Yoga it runs alongside the sushumna channel.",
  eye: "Sight, one of the five jnanendriyas (organs of perception) of Manomaya kosha.",
  ear: "Hearing, one of the five jnanendriyas; linked to Akasha (space).",
  nose: "Smell, linked to Prithvi (earth). The only sense that reaches the limbic system without passing through the thalamus.",
  tongue: "Taste (rasa), linked to Jala (water). Ayurveda classifies foods by six tastes.",
  skeleton: "Part of Annamaya kosha, the physical sheath built from food.",
  muscles: "Part of Annamaya kosha, the physical sheath built from food.",
};

// Interactive tab: 3D explorers (free exploration with an X-ray slider) and games
export const EXPLORERS = [
  { key: "x-pranayama", name: "Breath & chakras", topic: "pranayama", text: "Real lungs, ribs and diaphragm breathe with the pattern you pick while the chakras light up along the spine." },
  { key: "x-dosha", name: "Dosha body", topic: "dosha", text: "Slide from Vata through Pitta to Kapha and watch the body and the digestive fire change." },
  { key: "x-kosha", name: "Pancha Kosha", topic: "kosha", text: "Move through the five sheaths: body, vayus, senses, intellect and bliss." },
];

export const GAMES = [
  { key: "sync", name: "Breath Sync", topic: "pranayama", text: "Hold Space while breathing in and holding; let go to breathe out. Match the guide for 4 breaths." },
  { key: "locator", name: "Chakra Locator", topic: "locator", text: "Click the body where each chakra sits. Points for every centimetre you get close." },
  { key: "prakriti", name: "Prakriti self-check", topic: "dosha", text: "Eight questions about your body and habits. The body morphs to your result." },
  { key: "sheath", name: "Which sheath?", topic: "kosha", text: "Read a statement and pick the kosha it describes. The body moves to the right layer." },
  { key: "hormone", name: "Hormone Control Simulator", topic: "hormone", text: "Change a meal, a gland's activity, calcium, stress, temperature or food, and watch real glands respond and hormones travel through the body. Then predict the outcomes." },
];
