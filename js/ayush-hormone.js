// Hormone Control Simulator (AYUSH Interactive tab).
// Six simplified, illustrative models of hormone control. Each one steps a few variables over time,
// says how active each organ is, how strongly each hormone (or secretion, or nerve signal) is flowing,
// and explains the response in words. js/ayush-scene.js draws the organs and flows on the 3D body.
// These are teaching models, NOT quantitative physiology. Numbers are shaped to look plausible only.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x, target, dt, tau) => x + (target - x) * (1 - Math.exp(-dt / tau));
const bump = (t, peak, width) => (t < 0 ? 0 : Math.exp(-(((t - peak) / width) ** 2)));
const sig = (x) => 1 / (1 + Math.exp(-x));

// Organs the simulator can show (labels for the 3D view and the panel)
export const ORGANS = {
  hypothalamus: "Hypothalamus",
  pituitary: "Pituitary gland",
  thyroid: "Thyroid gland",
  parathyroid: "Parathyroid glands",
  salivary: "Salivary glands",
  heart: "Heart",
  lungs: "Lungs",
  liver: "Liver",
  stomach: "Stomach",
  pancreas: "Pancreas",
  gallbladder: "Gallbladder",
  intestine: "Small intestine",
  adrenal: "Adrenal glands",
  kidney: "Kidneys",
  muscles: "Skeletal muscle",
  bone: "Bone",
  skin: "Skin",
};

// Flow colours (one per hormone / secretion), shared by the legend and the particles
const C = {
  insulin: "#26bbff", glucagon: "#ffb020", glucose: "#f4f4f4",
  trh: "#ff4fa3", tsh: "#ff7ab6", t4: "#b48cff",
  pth: "#4fd18b", calcitonin: "#8ad8ff", calcitriol: "#ffd166", calcium: "#e8e8e8",
  crh: "#ff4fa3", acth: "#ff7ab6", cortisol: "#ff9f43", adrenaline: "#ff4d4d", nerve: "#ffe08a",
  gastrin: "#ff8a65", secretin: "#7bdff2", cck: "#c3f584", bile: "#9acd32", juice: "#6fa2ff", saliva: "#bde0fe",
};

// ---------------------------------------------------------------------------------------------
// 1. Blood glucose
// ---------------------------------------------------------------------------------------------
const glucose = {
  key: "glucose",
  name: "Blood glucose",
  short: "Insulin & glucagon",
  unit: "min",
  rate: 4, // simulated minutes per second
  window: 240,
  organs: ["pancreas", "liver", "intestine", "muscles", "heart", "stomach"],
  controls: [
    { id: "scenario", label: "Physiological scenario", type: "seg", reset: true, options: [["meal", "After a meal"], ["fasting", "Fasting"]] },
    { id: "condition", label: "Patient condition", type: "seg", reset: true, options: [["normal", "Normal physiology"], ["t1", "Type 1 diabetes"], ["t2", "Type 2 diabetes"]] },
    { id: "eat", type: "button", label: "Eat another meal", when: (c) => c.scenario === "meal" },
  ],
  defaults: { scenario: "meal", condition: "normal" },
  vars: [
    { key: "G", label: "Blood glucose", unit: "mg/dL", lo: 70, hi: 140, min: 40, max: 400, color: C.glucose, digits: 0 },
    { key: "I", label: "Insulin", unit: "", min: 0, max: 1.2, color: C.insulin, rel: true },
    { key: "N", label: "Glucagon", unit: "", min: 0, max: 1.2, color: C.glucagon, rel: true },
  ],
  main: "G",
  flows: [
    { id: "ins-liver", from: "pancreas", to: "liver", kind: "blood", color: C.insulin, label: "Insulin" },
    { id: "ins-muscle", from: "pancreas", to: "muscles", kind: "blood", color: C.insulin, label: "Insulin" },
    { id: "glucagon", from: "pancreas", to: "liver", kind: "blood", color: C.glucagon, label: "Glucagon" },
    { id: "absorb", from: "intestine", to: "liver", kind: "duct", color: C.glucose, label: "Glucose from food (portal vein)" },
    { id: "release", from: "liver", to: "heart", kind: "duct", color: C.glucose, label: "Glucose released by the liver" },
  ],
  init(c) {
    const s = { t: 0, G: 90, I: 0.15, N: 0.3, meals: [] };
    for (let i = 0; i < 900; i++) this.step(s, { ...c, scenario: "fasting" }, 1); // settle to this patient's fasting level
    s.t = 0;
    s.meals = c.scenario === "meal" ? [0] : [];
    return s;
  },
  action(s, id) {
    if (id === "eat") s.meals.push(s.t);
  },
  step(s, c, dt) {
    s.t += dt;
    const absorb = s.meals.reduce((a, m) => a + 4.2 * ((s.t - m) / 35) * Math.exp(1 - (s.t - m) / 35) * (s.t > m ? 1 : 0), 0);
    const sens = c.condition === "t2" ? 0.35 : 1; // insulin resistance
    const beta = c.condition === "t1" ? 0.04 : c.condition === "t2" ? 0.75 : 1; // insulin-making beta cells
    const iTarget = beta * clamp((s.G - 75) / 70, 0.02, 1.2);
    s.I = ease(s.I, iTarget, dt, c.condition === "t2" ? 22 : 8); // type 2: slow, blunted first phase
    const nTarget = clamp((105 - s.G) / 35, 0, 1) * (1 - 0.6 * clamp(s.I * sens)) + (c.condition === "t1" ? 0.25 : 0);
    s.N = ease(s.N, clamp(nTarget, 0, 1.2), dt, 6);
    const brain = 0.6 * (s.G / 90); // uptake that needs no insulin (brain, red cells)
    const tissue = 1.3 * s.I * sens * (s.G / 90); // insulin-driven uptake by muscle and fat
    const unchecked = c.condition === "t1" ? 0.6 : c.condition === "t2" ? 1 : 0; // liver output insulin fails to restrain
    const liver = Math.max(0, 0.45 + unchecked + 1.2 * s.N - 0.9 * s.I * sens); // glycogen breakdown + new glucose
    const store = Math.max(0, 0.9 * s.I * sens - 0.45 - 1.2 * s.N); // liver taking glucose up (glycogen)
    const renal = Math.max(0, (s.G - 180) * 0.02); // glucose spills into urine above ~180
    s.G = clamp(s.G + dt * (absorb + liver - brain - tissue - store - renal), 40, 450);
    s.absorb = absorb;
    s.liverOut = liver;
    s.liverIn = store;
    s.uptake = tissue;
  },
  rates: (s) => ({
    "ins-liver": clamp(s.I), "ins-muscle": clamp(s.I), glucagon: clamp(s.N * 1.2),
    absorb: clamp(s.absorb / 3), release: clamp((s.liverOut - 0.3) / 1.2),
  }),
  act: (s) => ({
    pancreas: clamp(Math.max(s.I, s.N)), liver: clamp(Math.max(s.liverOut - 0.3, s.liverIn) / 1.2), intestine: clamp(s.absorb / 3),
    stomach: clamp(s.absorb / 4), muscles: clamp(s.uptake / 1.6), heart: 0.2,
  }),
  response(s, c) {
    const meal = c.scenario === "meal", t = s.t, high = s.G > 180, low = s.G < 70;
    if (c.condition === "t1") {
      return meal
        ? { title: "Little or no insulin is released", text: `The immune system has destroyed the beta cells, so the pancreas cannot answer the rise in glucose. Cells cannot take the sugar in and the liver keeps releasing more, so glucose ${high ? "stays far above normal and spills into the urine" : "keeps climbing"}. This is why people with type 1 diabetes inject insulin with meals.` }
        : { title: "Glucose drifts high even without food", text: "Without insulin to restrain it, the liver keeps breaking down glycogen and making new glucose (glucagon is also unopposed). Fasting glucose sits well above the normal 70-100 mg/dL." };
    }
    if (c.condition === "t2") {
      return meal
        ? { title: "Insulin is released, but cells respond weakly", text: `In insulin resistance, muscle, fat and liver cells answer insulin poorly, and the pancreas releases it late. Glucose ${t < 90 ? "rises higher than normal" : "comes down slowly"}${high ? " and passes 180 mg/dL" : ""}. Exercise, weight loss and diet improve insulin sensitivity.` }
        : { title: "Fasting glucose is above normal", text: "The liver does not respond fully to insulin, so it releases too much glucose overnight. Fasting glucose stays above the normal range even though insulin is present." };
    }
    if (meal) {
      if (s.I <= 0.45 && (t - s.meals[s.meals.length - 1] < 15 || s.absorb > 1)) return { title: "Food is being absorbed", text: "Carbohydrate is digested to glucose, absorbed through the small intestine and carried by the portal vein to the liver." };
      if (s.I > 0.45) return { title: "Insulin secretion increases", text: "Beta cells in the pancreatic islets sense the higher glucose and release insulin. Insulin promotes glucose uptake by muscle and fat and storage as glycogen in the liver, helping lower elevated blood glucose. Glucagon is switched off." };
      return { title: "Back to normal", text: "As glucose falls back towards 90 mg/dL, insulin returns to its low background level: negative feedback has done its job." };
    }
    return low
      ? { title: "Glucagon rises sharply", text: "Low glucose triggers the alpha cells. Glucagon tells the liver to release stored glucose." }
      : { title: "Glucagon keeps glucose steady", text: "Between meals, alpha cells in the pancreas release glucagon. It tells the liver to break down glycogen and make new glucose, so the brain keeps a steady supply. Insulin stays low." };
  },
  quiz: {
    setup: { scenario: "meal", condition: "t1" },
    q: "A person with type 1 diabetes eats a meal without taking insulin. What happens to blood glucose?",
    opts: ["It rises and stays high", "It rises briefly, then returns to normal", "It falls below normal", "It does not change"],
    a: 0,
    why: "Type 1 diabetes destroys the insulin-making beta cells, so nothing brings the glucose back down.",
  },
};

// ---------------------------------------------------------------------------------------------
// 2. Thyroid
// ---------------------------------------------------------------------------------------------
const thyroid = {
  key: "thyroid",
  name: "Thyroid regulation",
  short: "TRH, TSH, T3/T4",
  unit: "day",
  rate: 1.5,
  window: 60,
  organs: ["hypothalamus", "pituitary", "thyroid", "heart", "muscles", "liver"],
  controls: [
    { id: "gland", label: "Thyroid hormone activity", type: "range", min: 0.2, max: 2.2, step: 0.05, fmt: (v) => (v < 0.75 ? "Underactive" : v > 1.3 ? "Overactive" : "Normal") + ` (${Math.round(v * 100)}%)` },
    { id: "preset", type: "chips", options: [["0.35", "Hypothyroid"], ["1", "Normal"], ["2", "Hyperthyroid"]], sets: "gland" },
  ],
  defaults: { gland: 1 },
  vars: [
    { key: "T", label: "T3 / T4", unit: "x normal", lo: 0.8, hi: 1.2, min: 0, max: 2, color: C.t4, digits: 2 },
    { key: "TSH", label: "TSH", unit: "x normal", lo: 0.7, hi: 1.4, min: 0, max: 2.5, color: C.tsh, digits: 2 },
    { key: "BMR", label: "Metabolic rate", unit: "%", lo: 90, hi: 110, min: 60, max: 140, color: "#ffd166", digits: 0 },
    { key: "HR", label: "Heart rate", unit: "bpm", lo: 60, hi: 100, min: 40, max: 140, color: "#ff6b6b", digits: 0 },
  ],
  main: "T",
  flows: [
    { id: "trh", from: "hypothalamus", to: "pituitary", kind: "duct", color: C.trh, label: "TRH" },
    { id: "tsh", from: "pituitary", to: "thyroid", kind: "blood", color: C.tsh, label: "TSH" },
    { id: "t4-heart", from: "thyroid", to: "heart", kind: "blood", color: C.t4, label: "T3/T4" },
    { id: "t4-muscle", from: "thyroid", to: "muscles", kind: "blood", color: C.t4, label: "T3/T4" },
    { id: "t4-liver", from: "thyroid", to: "liver", kind: "blood", color: C.t4, label: "T3/T4" },
    { id: "feedback", from: "thyroid", to: "pituitary", kind: "duct", color: "#e0e0e0", label: "Negative feedback" },
  ],
  init() {
    return { t: 0, T: 1, TSH: 1, TRH: 1, BMR: 100, HR: 72, Temp: 36.8 };
  },
  step(s, c, dt) {
    s.t += dt;
    s.TRH = ease(s.TRH, clamp(1.6 - 0.6 * s.T, 0.2, 2), dt, 0.5);
    s.TSH = ease(s.TSH, clamp(s.TRH * (2 - s.T), 0.03, 3), dt, 1);
    s.T = ease(s.T, c.gland * (0.4 + 0.6 * clamp(s.TSH, 0, 2.4)), dt, 5); // T4 half-life ~ a week
    s.BMR = ease(s.BMR, 100 * (0.6 + 0.4 * s.T), dt, 3);
    s.HR = ease(s.HR, 72 * (0.72 + 0.28 * s.T), dt, 2);
    s.Temp = 36.8 + 0.35 * (s.T - 1);
  },
  rates: (s) => ({ trh: clamp(s.TRH / 1.6), tsh: clamp(s.TSH / 1.8), "t4-heart": clamp(s.T / 1.6), "t4-muscle": clamp(s.T / 1.6), "t4-liver": clamp(s.T / 1.6), feedback: clamp(s.T / 1.8) }),
  act: (s) => ({ hypothalamus: clamp(s.TRH / 1.6), pituitary: clamp(s.TSH / 1.8), thyroid: clamp(s.T / 1.6), heart: clamp((s.HR - 50) / 70), muscles: clamp((s.BMR - 60) / 70), liver: clamp((s.BMR - 60) / 70) }),
  response(s, c) {
    if (c.gland < 0.75)
      return { title: s.TSH > 1.2 ? "TSH rises to push a weak gland" : "Thyroid output is falling", text: `With an underactive gland, T3/T4 falls. Less negative feedback reaches the hypothalamus and pituitary, so TRH and TSH rise (TSH is ${s.TSH.toFixed(1)}x normal): the classic blood test of hypothyroidism. Metabolism slows (${Math.round(s.BMR)}%), the heart slows, and people feel cold, tired and gain weight.` };
    if (c.gland > 1.3)
      return { title: s.TSH < 0.7 ? "TSH is suppressed by high T3/T4" : "Thyroid output is rising", text: `An overactive gland (for example Graves' disease) floods the body with T3/T4. Strong negative feedback switches off TRH and TSH (TSH ${s.TSH.toFixed(2)}x normal). Metabolism speeds up (${Math.round(s.BMR)}%), the heart races (${Math.round(s.HR)} bpm), and people feel hot, anxious and lose weight.` };
    return { title: "Feedback holds T3/T4 steady", text: "The hypothalamus releases TRH, the pituitary releases TSH, and the thyroid releases T3/T4. T3/T4 then feed back to switch TRH and TSH down, so their level stays steady. T3/T4 set the metabolic rate of almost every cell." };
  },
  quiz: {
    setup: { gland: 0.35 },
    q: "The thyroid gland becomes underactive. What happens to TSH from the pituitary?",
    opts: ["TSH rises", "TSH falls", "TSH stays the same", "TSH stops completely"],
    a: 0,
    why: "Less T3/T4 means less negative feedback, so the pituitary releases more TSH to stimulate the gland.",
  },
};

// ---------------------------------------------------------------------------------------------
// 3. Calcium
// ---------------------------------------------------------------------------------------------
const calcium = {
  key: "calcium",
  name: "Calcium regulation",
  short: "PTH & calcitonin",
  unit: "h",
  rate: 1.5,
  window: 48,
  organs: ["parathyroid", "thyroid", "bone", "kidney", "intestine", "heart"],
  controls: [
    { id: "ca", label: "Blood calcium (set by you)", type: "range", min: 7, max: 12.5, step: 0.1, fmt: (v) => `${v.toFixed(1)} mg/dL` + (v < 8.5 ? " (low)" : v > 10.5 ? " (high)" : " (normal)") },
    { id: "preset", type: "chips", options: [["7.6", "Low"], ["9.5", "Normal"], ["11.8", "High"]], sets: "ca" },
  ],
  defaults: { ca: 9.5 },
  vars: [
    { key: "Ca", label: "Blood calcium", unit: "mg/dL", lo: 8.5, hi: 10.5, min: 6.5, max: 13, color: C.calcium, digits: 1 },
    { key: "PTH", label: "PTH", unit: "x normal", lo: 0.6, hi: 1.5, min: 0, max: 3, color: C.pth, digits: 2 },
    { key: "CT", label: "Calcitonin", unit: "", min: 0, max: 1.2, color: C.calcitonin, rel: true },
    { key: "D", label: "Calcitriol", unit: "", min: 0, max: 2, color: C.calcitriol, rel: true },
  ],
  main: "PTH",
  flows: [
    { id: "pth-bone", from: "parathyroid", to: "bone", kind: "blood", color: C.pth, label: "PTH" },
    { id: "pth-kidney", from: "parathyroid", to: "kidney", kind: "blood", color: C.pth, label: "PTH" },
    { id: "calcitriol", from: "kidney", to: "intestine", kind: "blood", color: C.calcitriol, label: "Calcitriol (active vitamin D)" },
    { id: "ca-bone", from: "bone", to: "heart", kind: "duct", color: C.calcium, label: "Calcium released from bone" },
    { id: "ca-gut", from: "intestine", to: "heart", kind: "duct", color: C.calcium, label: "Calcium absorbed from food" },
    { id: "calcitonin", from: "thyroid", to: "bone", kind: "blood", color: C.calcitonin, label: "Calcitonin" },
    { id: "ca-store", from: "heart", to: "bone", kind: "duct", color: C.calcitonin, label: "Calcium laid down in bone" },
  ],
  init(c) {
    return { t: 0, Ca: c.ca, PTH: 1, CT: 0.1, D: 1 };
  },
  step(s, c, dt) {
    s.t += dt;
    s.Ca = ease(s.Ca, c.ca, dt, 0.6);
    s.PTH = ease(s.PTH, 3 * sig((9.23 - s.Ca) * 2.6), dt, 0.15); // parathyroid cells sense calcium within minutes
    s.CT = ease(s.CT, clamp((s.Ca - 10.2) / 1.6, 0.03, 1.2), dt, 0.5);
    s.D = ease(s.D, clamp(0.3 + 0.7 * s.PTH, 0.2, 2), dt, 6); // the kidney activates vitamin D over hours to days
  },
  rates: (s) => ({
    "pth-bone": clamp(s.PTH / 2.2), "pth-kidney": clamp(s.PTH / 2.2), calcitriol: clamp((s.D - 0.4) / 1.4),
    "ca-bone": clamp((s.PTH - 0.9) / 1.6), "ca-gut": clamp((s.D - 0.6) / 1.2), calcitonin: clamp(s.CT), "ca-store": clamp(s.CT - 0.1),
  }),
  act: (s) => ({ parathyroid: clamp(s.PTH / 2.2), thyroid: clamp(s.CT), bone: clamp(Math.abs(s.PTH - 1) / 1.5 + s.CT * 0.6), kidney: clamp(s.PTH / 2.2), intestine: clamp((s.D - 0.4) / 1.4), heart: 0.2 }),
  response(s, c) {
    if (c.ca < 8.5)
      return { title: "PTH secretion increases", text: `The parathyroid glands sense low calcium and release PTH (${s.PTH.toFixed(1)}x normal). PTH frees calcium from bone, makes the kidneys keep calcium and activate vitamin D (calcitriol), and calcitriol increases calcium absorption from food. Low calcium makes nerves and muscles over-excitable (tingling, cramps).` };
    if (c.ca > 10.5)
      return { title: "PTH is switched off", text: `High calcium suppresses PTH (${s.PTH.toFixed(2)}x normal). The thyroid's C cells release calcitonin, which slows bone breakdown so calcium is laid down in bone. Very high calcium causes tiredness, kidney stones and heart rhythm changes.` };
    return { title: "Calcium is held in a narrow range", text: "Normal calcium (8.5-10.5 mg/dL) keeps PTH at a low background level. Calcium is vital for nerve signals, muscle contraction, heart rhythm and blood clotting." };
  },
  quiz: {
    setup: { ca: 7.6 },
    q: "Blood calcium drops below normal. What do the parathyroid glands do?",
    opts: ["Release more PTH", "Release less PTH", "Release calcitonin", "Stop working"],
    a: 0,
    why: "Low calcium triggers PTH, which releases calcium from bone, keeps it in the kidneys and boosts vitamin D.",
  },
};

// ---------------------------------------------------------------------------------------------
// 4. Stress
// ---------------------------------------------------------------------------------------------
const stress = {
  key: "stress",
  name: "Stress response",
  short: "Adrenaline & cortisol",
  unit: "min",
  rate: 3,
  window: 120,
  organs: ["hypothalamus", "pituitary", "adrenal", "heart", "lungs", "liver", "muscles"],
  controls: [
    { id: "trigger", type: "button", label: "Trigger a stressful situation" },
    { id: "kind", label: "Kind of stress", type: "seg", options: [["acute", "Sudden fright"], ["chronic", "Ongoing stress"]] },
    { id: "breath", label: "Slow breathing (pranayama)", type: "seg", options: [["off", "Off"], ["on", "On"]] },
  ],
  defaults: { kind: "acute", breath: "off" },
  vars: [
    { key: "HR", label: "Heart rate", unit: "bpm", lo: 60, hi: 100, min: 50, max: 160, color: "#ff6b6b", digits: 0 },
    { key: "Adr", label: "Adrenaline", unit: "", min: 0, max: 1.2, color: C.adrenaline, rel: true },
    { key: "Cort", label: "Cortisol", unit: "", min: 0, max: 1.4, color: C.cortisol, rel: true },
    { key: "G", label: "Blood glucose", unit: "mg/dL", lo: 70, hi: 140, min: 60, max: 180, color: C.glucose, digits: 0 },
  ],
  main: "HR",
  flows: [
    { id: "nerve", from: "hypothalamus", to: "adrenal", kind: "nerve", color: C.nerve, label: "Sympathetic nerves" },
    { id: "adr-heart", from: "adrenal", to: "heart", kind: "blood", color: C.adrenaline, label: "Adrenaline" },
    { id: "adr-lungs", from: "adrenal", to: "lungs", kind: "blood", color: C.adrenaline, label: "Adrenaline" },
    { id: "adr-liver", from: "adrenal", to: "liver", kind: "blood", color: C.adrenaline, label: "Adrenaline" },
    { id: "crh", from: "hypothalamus", to: "pituitary", kind: "duct", color: C.crh, label: "CRH" },
    { id: "acth", from: "pituitary", to: "adrenal", kind: "blood", color: C.acth, label: "ACTH" },
    { id: "cort-liver", from: "adrenal", to: "liver", kind: "blood", color: C.cortisol, label: "Cortisol" },
    { id: "cort-muscle", from: "adrenal", to: "muscles", kind: "blood", color: C.cortisol, label: "Cortisol" },
    { id: "cort-fb", from: "adrenal", to: "hypothalamus", kind: "blood", color: "#e0e0e0", label: "Negative feedback" },
  ],
  init() {
    return { t: 0, S: 0, P: 0, Adr: 0.05, ACTH: 0.1, Cort: 0.25, HR: 70, G: 90, lastTrig: -999 };
  },
  action(s, id) {
    if (id === "trigger") (s.S = 1), (s.P = 1), (s.lastTrig = s.t);
  },
  step(s, c, dt) {
    s.t += dt;
    const calm = c.breath === "on";
    const chronic = c.kind === "chronic" && s.lastTrig > -999; // the stressor does not go away
    s.S = chronic ? Math.max(s.S * Math.exp(-dt / 4), 0.4) : s.S * Math.exp(-dt / (calm ? 2 : 4)); // nerve drive
    s.P = chronic ? Math.max(s.P, 0.85) : s.P * Math.exp(-dt / (calm ? 10 : 18)); // perceived stress
    s.Adr = ease(s.Adr, clamp(0.05 + s.S * (calm ? 0.65 : 1)), dt, 0.4); // nerve signal: seconds
    s.ACTH = ease(s.ACTH, clamp(0.1 + 1.1 * s.P - 0.45 * s.Cort, 0.02, 1.2), dt, 3);
    s.Cort = ease(s.Cort, clamp(0.2 + 1.1 * s.ACTH, 0, 1.4), dt, 10); // hormone chain: tens of minutes
    s.HR = ease(s.HR, 68 + 75 * s.Adr - (calm ? 6 : 0), dt, 0.5);
    s.G = ease(s.G, 90 + 35 * s.Adr + 30 * Math.max(0, s.Cort - 0.3), dt, 6);
  },
  rates: (s) => ({
    nerve: clamp(s.S * 1.2), "adr-heart": clamp(s.Adr), "adr-lungs": clamp(s.Adr), "adr-liver": clamp(s.Adr),
    crh: clamp(s.P + 0.1), acth: clamp(s.ACTH), "cort-liver": clamp(s.Cort / 1.2), "cort-muscle": clamp(s.Cort / 1.2), "cort-fb": clamp((s.Cort - 0.3) / 1.1),
  }),
  act: (s) => ({
    hypothalamus: clamp(Math.max(s.S, s.P) + 0.1), pituitary: clamp(s.ACTH), adrenal: clamp(Math.max(s.Adr, s.Cort / 1.2)), heart: clamp((s.HR - 60) / 80),
    lungs: clamp(s.Adr), liver: clamp(Math.max(s.Adr, s.Cort - 0.3)), muscles: clamp(s.Adr * 0.8),
  }),
  response(s, c) {
    if (s.lastTrig < -900) return { title: "Calm and balanced", text: "At rest, adrenaline is low and cortisol follows its normal daily rhythm. Press the button to trigger a stressful situation." };
    const since = s.t - s.lastTrig;
    if (since < 8 && s.Adr > 0.4)
      return { title: "Fight or flight: adrenaline in seconds", text: `The hypothalamus fires the sympathetic nerves straight to the adrenal medulla, which releases adrenaline within seconds. The heart races (${Math.round(s.HR)} bpm), the airways widen, and the liver releases glucose for the muscles.` };
    if (c.kind === "chronic")
      return { title: "Cortisol stays high", text: `With ongoing stress, the CRH, ACTH and cortisol chain keeps running. Cortisol holds glucose up and dampens the immune system; over weeks this harms sleep, mood, blood pressure and blood sugar.${c.breath === "on" ? " Slow breathing lowers the adrenaline part but cannot remove the stressor." : ""}` };
    if (s.Cort > 0.6)
      return { title: "Cortisol: the slower wave", text: `The hypothalamus releases CRH, the pituitary releases ACTH, and the adrenal cortex releases cortisol. It peaks 15-30 minutes after the stress and keeps glucose available. Cortisol then feeds back to switch CRH and ACTH off.${c.breath === "on" ? " Slow breathing (pranayama) calms the sympathetic system, so heart rate and adrenaline settle faster." : ""}` };
    return { title: "Recovery", text: "Adrenaline is cleared within minutes and cortisol slowly returns to baseline, helped by its own negative feedback." };
  },
  quiz: {
    setup: { kind: "acute", breath: "off", trigger: true },
    q: "A sudden fright: which hormone rises first?",
    opts: ["Adrenaline", "Cortisol", "Insulin", "Thyroid hormone"],
    a: 0,
    why: "Adrenaline comes from a direct nerve signal and rises in seconds; cortisol needs the CRH-ACTH hormone chain and peaks after 15-30 minutes.",
  },
};

// ---------------------------------------------------------------------------------------------
// 5. Thermoregulation
// ---------------------------------------------------------------------------------------------
const thermo = {
  key: "thermo",
  name: "Thermoregulation",
  short: "Sweating & shivering",
  unit: "min",
  rate: 3,
  window: 120,
  organs: ["hypothalamus", "skin", "muscles", "heart", "thyroid"],
  controls: [
    { id: "env", label: "Environmental temperature", type: "range", min: 0, max: 45, step: 1, fmt: (v) => `${v} °C` },
    { id: "preset", type: "chips", options: [["5", "Cold"], ["24", "Mild"], ["40", "Hot"]], sets: "env" },
    { id: "exercise", label: "Activity", type: "seg", options: [["rest", "Resting"], ["exercise", "Exercising"]] },
  ],
  defaults: { env: 24, exercise: "rest" },
  vars: [
    { key: "Tc", label: "Core temperature", unit: "°C", lo: 36.5, hi: 37.5, min: 35, max: 40, color: "#ff9f43", digits: 1 },
    { key: "sweat", label: "Sweat production", unit: "", min: 0, max: 1, color: "#8ad8ff", rel: true },
    { key: "shiver", label: "Shivering", unit: "", min: 0, max: 1, color: "#b48cff", rel: true },
    { key: "flow", label: "Skin blood flow", unit: "", min: -1, max: 1, color: "#ff6b6b", rel: true },
  ],
  main: "Tc",
  flows: [
    { id: "n-skin", from: "hypothalamus", to: "skin", kind: "nerve", color: C.nerve, label: "Nerves to sweat glands and skin vessels" },
    { id: "n-muscle", from: "hypothalamus", to: "muscles", kind: "nerve", color: "#b48cff", label: "Nerves that drive shivering" },
    { id: "heat", from: "heart", to: "skin", kind: "blood", color: "#ff6b6b", label: "Warm blood sent to the skin" },
  ],
  init(c) {
    const s = { t: 0, Tc: 37, sweat: 0, shiver: 0, flow: 0 };
    for (let i = 0; i < 400; i++) this.step(s, { ...c, env: 24, exercise: "rest" }, 1);
    s.t = 0;
    return s;
  },
  step(s, c, dt) {
    s.t += dt;
    const e = s.Tc - 36.9; // the hypothalamus compares core temperature with its set point
    s.sweat = ease(s.sweat, clamp(e * 2.2 + (c.env - 32) * 0.03), dt, 3);
    s.shiver = ease(s.shiver, clamp(-e * 2.4 - (c.env - 14) * 0.02), dt, 2);
    s.flow = ease(s.flow, clamp(e * 2.5 + (c.env - 26) * 0.03, -1, 1), dt, 2);
    // heat gained from the air (less when skin vessels narrow), exercise and shivering; lost by sweating and warm skin
    const gain = 0.012 * (c.env - 24) * (s.flow < 0 ? 1 - 0.6 * -s.flow : 1) + (c.exercise === "exercise" ? 0.06 : 0) + 0.1 * s.shiver;
    const loss = 0.16 * s.sweat * (c.env > 37 ? 0.8 : 1) + 0.03 * Math.max(0, s.flow);
    s.Tc = clamp(s.Tc + dt * (gain - loss - 0.03 * (s.Tc - 37)), 34, 41);
  },
  rates: (s) => ({ "n-skin": clamp(Math.max(s.sweat, -s.flow)), "n-muscle": clamp(s.shiver), heat: clamp(s.flow) }),
  act: (s) => ({ hypothalamus: clamp(Math.abs(s.Tc - 36.9) * 2 + 0.15), skin: clamp(Math.max(s.sweat, Math.abs(s.flow))), muscles: clamp(s.shiver), heart: clamp(0.2 + 0.5 * Math.max(0, s.flow)), thyroid: clamp(s.shiver * 0.4) }),
  fx: (s) => ({ sweat: s.sweat, flush: s.flow, shiver: s.shiver }),
  response(s, c) {
    if (s.sweat > 0.3)
      return { title: "Sweat production increases", text: `The hypothalamus senses warm blood (${s.Tc.toFixed(1)} °C) and signals through sympathetic nerves: skin vessels widen (the skin flushes) and sweat glands pour out sweat. Evaporation carries heat away${c.env > 37 ? "; in very hot, humid air this works less well, so core temperature can still climb" : ""}.` };
    if (s.shiver > 0.3)
      return { title: "Shivering and skin vessels narrowing", text: "In the cold, skin vessels narrow so the skin looks pale and less heat is lost, and the muscles shiver to make heat. Over weeks of cold, thyroid hormone also raises the metabolic rate." };
    return { title: "Comfortable: the set point is held", text: `Core temperature stays near 37 °C (now ${s.Tc.toFixed(1)} °C) with small changes in skin blood flow only. Try a hot or cold environment, or exercise.` };
  },
  quiz: {
    setup: { env: 40, exercise: "exercise" },
    q: "Exercising on a hot day: what does the body do to stay cool?",
    opts: ["Sweats and widens skin blood vessels", "Shivers", "Narrows skin blood vessels", "Stops making heat"],
    a: 0,
    why: "The hypothalamus turns on sweating and widens skin vessels; the evaporating sweat carries heat away.",
  },
};

// ---------------------------------------------------------------------------------------------
// 6. Digestion
// ---------------------------------------------------------------------------------------------
const FOODS = {
  carb: { name: "Carbohydrate (rice, chapati)", saliva: 1, gastrin: 0.45, acid: 0.45, cck: 0.3, bile: 0.25, juice: 0.65, secretin: 0.45, empty: 1, enzyme: "amylase" },
  protein: { name: "Protein (dal, paneer, egg)", saliva: 0.5, gastrin: 1, acid: 1, cck: 0.8, bile: 0.4, juice: 0.95, secretin: 0.95, empty: 1.3, enzyme: "pepsin and trypsin" },
  fat: { name: "Fat (ghee, butter, nuts)", saliva: 0.35, gastrin: 0.35, acid: 0.4, cck: 1, bile: 1, juice: 0.85, secretin: 0.55, empty: 1.7, enzyme: "lipase" },
};
const digestion = {
  key: "digestion",
  name: "Digestion",
  short: "Gastrin, secretin, CCK",
  unit: "min",
  rate: 4,
  window: 240,
  organs: ["salivary", "stomach", "intestine", "pancreas", "gallbladder", "liver"],
  controls: [
    { id: "food", label: "Introduce a food", type: "seg", reset: true, options: [["carb", "Carbohydrate"], ["protein", "Protein"], ["fat", "Fat"]] },
    { id: "eat", type: "button", label: "Eat it again" },
  ],
  defaults: { food: "carb" },
  vars: [
    { key: "acid", label: "Stomach acid", unit: "", min: 0, max: 1.1, color: C.gastrin, rel: true },
    { key: "bile", label: "Bile", unit: "", min: 0, max: 1.1, color: C.bile, rel: true },
    { key: "juice", label: "Pancreatic juice", unit: "", min: 0, max: 1.1, color: C.juice, rel: true },
    { key: "saliva", label: "Saliva", unit: "", min: 0, max: 1.1, color: C.saliva, rel: true },
  ],
  main: "acid",
  flows: [
    { id: "saliva", from: "salivary", to: "mouth", kind: "duct", color: C.saliva, label: "Saliva (amylase)" },
    { id: "gastrin", from: "stomach", to: "heart", kind: "blood", color: C.gastrin, label: "Gastrin (stimulates stomach acid)" },
    { id: "secretin", from: "intestine", to: "pancreas", kind: "blood", color: C.secretin, label: "Secretin" },
    { id: "cck-panc", from: "intestine", to: "pancreas", kind: "blood", color: C.cck, label: "CCK" },
    { id: "cck-gb", from: "intestine", to: "gallbladder", kind: "blood", color: C.cck, label: "CCK" },
    { id: "bile", from: "gallbladder", to: "intestine", kind: "duct", color: C.bile, label: "Bile (emulsifies fat)" },
    { id: "juice", from: "pancreas", to: "intestine", kind: "duct", color: C.juice, label: "Pancreatic juice (enzymes + bicarbonate)" },
  ],
  init() {
    return { t: 0, meal: 0, saliva: 0, gastrin: 0, acid: 0.08, secretin: 0, cck: 0, bile: 0.05, juice: 0.05, pos: 0 };
  },
  action(s, id) {
    if (id === "eat") s.meal = s.t;
  },
  step(s, c, dt) {
    s.t += dt;
    const f = FOODS[c.food], m = s.t - s.meal, e = f.empty;
    const mouth = bump(m, 2, 3), gastric = bump(m, 30 * e, 30 * e), gut = bump(m, 70 * e, 45 * e);
    s.saliva = ease(s.saliva, f.saliva * mouth + 0.05, dt, 0.8);
    s.gastrin = ease(s.gastrin, f.gastrin * gastric + 0.05, dt, 3);
    s.acid = ease(s.acid, clamp(0.08 + 0.95 * s.gastrin * (f.acid / f.gastrin) * 0.9), dt, 4);
    s.secretin = ease(s.secretin, f.secretin * gut, dt, 4);
    s.cck = ease(s.cck, f.cck * gut, dt, 4);
    s.bile = ease(s.bile, 0.05 + f.bile * s.cck / Math.max(0.3, f.cck), dt, 5);
    s.juice = ease(s.juice, 0.05 + f.juice * Math.max(s.cck, s.secretin) / Math.max(0.3, Math.max(f.cck, f.secretin)), dt, 5);
    // where the food is: mouth (0) -> stomach (0.45) -> small intestine (1)
    s.pos = m < 0 ? -1 : m < 4 ? (m / 4) * 0.35 : m < 50 * e ? 0.35 + ((m - 4) / (50 * e - 4)) * 0.3 : m < 160 * e ? 0.65 + ((m - 50 * e) / (110 * e)) * 0.35 : -1;
  },
  rates: (s) => ({ saliva: clamp(s.saliva), gastrin: clamp(s.gastrin), secretin: clamp(s.secretin), "cck-panc": clamp(s.cck), "cck-gb": clamp(s.cck), bile: clamp(s.bile), juice: clamp(s.juice) }),
  act: (s) => ({ salivary: clamp(s.saliva), stomach: clamp(Math.max(s.gastrin, s.acid)), intestine: clamp(Math.max(s.cck, s.secretin)), pancreas: clamp(s.juice), gallbladder: clamp(s.bile), liver: clamp(s.bile * 0.6) }),
  fx: (s) => ({ bolus: s.pos }),
  response(s, c) {
    const f = FOODS[c.food], m = s.t - s.meal;
    if (m < 5) return { title: "Mouth: saliva flows", text: `Chewing ${f.name.split(" (")[0].toLowerCase()} triggers the salivary glands through nerves. Saliva moistens the food${c.food === "carb" ? " and its amylase already starts breaking starch into sugars" : ""}.` };
    if (s.gastrin > Math.max(s.cck, s.secretin))
      return { title: "Stomach: gastrin and acid", text: `Food stretching the stomach${c.food === "protein" ? ", and especially protein," : ""} makes G cells release gastrin into the blood. Gastrin tells the stomach lining to secrete hydrochloric acid and pepsinogen; acid turns it into pepsin, which starts digesting protein.` };
    if (s.cck > 0.15 || s.secretin > 0.15)
      return { title: "Small intestine: secretin and CCK", text: `Acidic chyme entering the duodenum releases secretin, which makes the pancreas pour out bicarbonate to neutralise the acid. ${c.food === "fat" ? "Fat is the strongest trigger for CCK" : "Fat and protein trigger CCK"}: it makes the gallbladder squeeze bile into the duodenum and the pancreas release enzymes (${f.enzyme}).${c.food === "fat" ? " Fat also slows stomach emptying, so this meal takes longer." : ""}` };
    return { title: "Absorption is finishing", text: "Digested nutrients are absorbed through the small intestine wall; secretions fall back to their resting level." };
  },
  quiz: {
    setup: { food: "fat" },
    q: "A fatty meal reaches the small intestine. Which organ squeezes out bile in response to CCK?",
    opts: ["Gallbladder", "Stomach", "Salivary glands", "Thyroid"],
    a: 0,
    why: "CCK from the duodenum makes the gallbladder contract and release bile, which emulsifies fat so lipase can digest it.",
  },
};

export const SIMS = [glucose, thyroid, calcium, stress, thermo, digestion];

// A running simulation: controls, state, speed and a short history for the chart.
export function createHormoneSim() {
  const H = { sim: SIMS[0], c: {}, s: null, speed: 1, playing: true, hist: [] };
  const control = (key) => Object.fromEntries(Object.entries(SIMS.find((x) => x.key === key).defaults));
  function reset() {
    H.s = H.sim.init(H.c);
    H.hist = [];
    sample();
  }
  function select(key, setup) {
    H.sim = SIMS.find((x) => x.key === key) || SIMS[0];
    H.c = { ...control(H.sim.key), ...(setup || {}) };
    delete H.c.trigger;
    reset();
    if (setup?.trigger) H.sim.action?.(H.s, "trigger");
  }
  function sample() {
    const p = { t: H.s.t };
    for (const v of H.sim.vars) p[v.key] = H.s[v.key];
    H.hist.push(p);
    const cut = H.s.t - H.sim.window;
    while (H.hist.length > 2 && H.hist[0].t < cut) H.hist.shift();
  }
  let acc = 0;
  function tick(dtReal) {
    if (!H.playing) return;
    let dt = dtReal * H.sim.rate * H.speed;
    while (dt > 0) {
      const d = Math.min(dt, 0.25);
      H.sim.step(H.s, H.c, d);
      dt -= d;
      acc += d;
      if (acc > H.sim.window / 240) (acc = 0), sample();
    }
  }
  function set(id, v) {
    const ctl = H.sim.controls.find((x) => x.id === id);
    if (ctl?.type === "button") return H.sim.action?.(H.s, id);
    H.c[ctl?.sets || id] = ctl?.type === "range" || ctl?.sets ? +v : v;
    if (ctl?.reset) reset();
  }
  const view = () => ({
    rates: H.sim.rates(H.s, H.c),
    act: H.sim.act(H.s, H.c),
    fx: H.sim.fx?.(H.s, H.c) || {},
  });
  select("glucose");
  return { H, select, reset, tick, set, view, response: () => H.sim.response(H.s, H.c) };
}
