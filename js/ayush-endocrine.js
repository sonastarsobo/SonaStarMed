// Hormone Control Simulator: glands and organs on the AYUSH 3D body, and the flows between them.
// Real organs (from js/ayush-anatomy.js) replace the simple stand-in shapes when they load. Each organ
// glows with its activity; hormones travel as particles through the blood (via the heart), secretions
// along short duct paths, nerve signals down the spinal cord. Sweat droplets and a moving food bolus
// show the thermoregulation and digestion effects. Used by js/ayush-scene.js.
import * as THREE from "three";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const col = (c) => new THREE.Color(c);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// Organ colours (glow + emissive tint)
const TINT = {
  hypothalamus: "#ff4fa3", pituitary: "#ff7ab6", thyroid: "#b48cff", parathyroid: "#4fd18b", salivary: "#bde0fe",
  heart: "#ff4d4d", lungs: "#ff8fa3", liver: "#d9734e", stomach: "#ff8a65", pancreas: "#ffd166", gallbladder: "#9acd32",
  intestine: "#ffb38a", adrenal: "#ff9f43", kidney: "#c0504a", muscles: "#e06a5a", bone: "#f2ead8", skin: "#ffc9b0", mouth: "#ff8a8a",
};
// Roles from js/ayush-anatomy.js whose real meshes become organs here
export const ENDO_ROLES = ["pituitary", "thyroid", "parathyroid", "adrenal", "kidney", "pancreas", "liver", "gallbladder", "intestine", "salivary"];

// Stand-in positions on the default figure (1.75 m, feet at y = 0, facing +z, +x = figure's left)
function defaultPoints(A) {
  return {
    hypothalamus: [V(0, 1.63, 0.012)],
    pituitary: [V(0, 1.615, 0.02)],
    thyroid: [V(0, 1.465, 0.04)],
    parathyroid: [V(0.018, 1.468, 0.028), V(-0.018, 1.468, 0.028)],
    salivary: [V(0.05, 1.585, 0.035), V(-0.05, 1.585, 0.035)],
    heart: [A.heart.clone()],
    lungs: [A.lungL.clone(), A.lungR.clone()],
    liver: [V(-0.055, 1.16, 0.02)],
    stomach: [V(0.035, 1.12, 0.015)],
    pancreas: [V(0.02, 1.09, -0.005)],
    gallbladder: [V(-0.065, 1.105, 0.06)],
    intestine: [V(-0.035, 1.065, 0.01)],
    adrenal: [V(0.05, 1.135, -0.055), V(-0.05, 1.13, -0.055)],
    kidney: [V(0.058, 1.075, -0.06), V(-0.058, 1.06, -0.06)],
    muscles: [V(0.09, 0.74, 0.06), V(-0.09, 0.74, 0.06)],
    bone: [V(0.09, 0.74, 0.0), V(-0.09, 0.74, 0.0)],
    skin: [V(0.07, 1.3, 0.12), V(-0.07, 1.3, 0.12)],
  };
}

export function createEndocrine({ addLayer, makePoints, glowSprite, std, A, skinSampler }) {
  const root = new THREE.Group();
  const pts = defaultPoints(A); // organ -> [points]
  const groups = {}; // organ -> group (stand-in + real meshes)
  const standIns = {}; // organ -> [mesh]
  const glows = {}; // organ -> [sprite]
  const mats = {}; // organ -> [material] tinted by activity
  const borrowed = {}; // organ -> [{ m, color, intensity }]: real tissue shown by other layers, tinted only while a simulation runs

  const shape = (organ, geo, pos, scale = [1, 1, 1], rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, std(TINT[organ], { roughness: 0.5, emissive: TINT[organ], emissiveIntensity: 0.15, opacity: 0.92 }));
    m.scale.set(...scale);
    m.rotation.set(...rot);
    m.userData.offset = pos; // relative to the organ's point
    (standIns[organ] ||= []).push(m);
    return m;
  };
  const S = (r) => new THREE.SphereGeometry(r, 20, 14);
  const make = {
    pituitary: () => [shape("pituitary", S(0.006), V(0, 0, 0), [1.2, 1, 1])],
    thyroid: () => [
      shape("thyroid", S(0.012), V(0.014, 0, 0), [0.7, 1.5, 0.7]),
      shape("thyroid", S(0.012), V(-0.014, 0, 0), [0.7, 1.5, 0.7]),
      shape("thyroid", new THREE.CylinderGeometry(0.005, 0.005, 0.018, 10), V(0, -0.006, 0.004), [1, 1, 1], [0, 0, Math.PI / 2]),
    ],
    parathyroid: () => [shape("parathyroid", S(0.0035), V(0, 0.008, 0)), shape("parathyroid", S(0.0035), V(0, -0.01, 0))],
    salivary: () => [shape("salivary", S(0.014), V(0, 0, 0), [0.6, 1.2, 0.9])],
    heart: () => [shape("heart", S(0.05), V(0, 0, 0), [0.9, 1.1, 0.85], [0, 0, -0.5])],
    liver: () => [shape("liver", S(0.1), V(0, 0, 0), [1, 0.55, 0.7], [0, 0, 0.15])],
    pancreas: () => [shape("pancreas", new THREE.CapsuleGeometry(0.014, 0.1, 6, 12), V(0, 0, 0), [1, 1, 0.8], [0, 0, Math.PI / 2 - 0.2])],
    gallbladder: () => [shape("gallbladder", S(0.014), V(0, 0, 0), [0.8, 1.5, 0.8], [0.4, 0, 0.3])],
    intestine: () => [shape("intestine", new THREE.TorusGeometry(0.03, 0.01, 10, 24, Math.PI * 1.4), V(0, 0, 0), [1, 1, 1], [0, 0, Math.PI * 0.55])],
    adrenal: () => [shape("adrenal", new THREE.ConeGeometry(0.014, 0.022, 12), V(0, 0, 0))],
    kidney: () => [shape("kidney", S(0.03), V(0, 0, 0), [0.8, 1.6, 0.6])],
  };
  for (const organ of Object.keys(pts)) {
    const g = new THREE.Group();
    groups[organ] = g;
    if (organ !== "heart") root.add(g); // the heart has its own layer: the X-ray "Organs" stop shows it too
    const n = pts[organ].length;
    if (make[organ]) for (let i = 0; i < n; i++) for (const m of make[organ]()) (m.userData.side = i), g.add(m);
    glows[organ] = pts[organ].map(() => {
      const s = glowSprite(TINT[organ], 0.05, 0.9);
      s.renderOrder = 8;
      s.material.depthTest = false;
      root.add(s);
      return s;
    });
    mats[organ] = (standIns[organ] || []).map((m) => m.material);
  }
  const tints = Object.fromEntries(Object.keys(TINT).map((k) => [k, col(TINT[k])]));
  addLayer("glands", root, { order: 3.5 });
  addLayer("heart", groups.heart, { order: 2.5 });

  // ---------- flows ----------
  const SLOTS = 34, MAXF = 10;
  const flowP = makePoints(SLOTS * MAXF, 0.035);
  flowP.pts.renderOrder = 9;
  flowP.pts.material.depthTest = false; // hormones inside the body stay visible through muscle and skin
  root.add(flowP.pts);
  const SWN = 160;
  const sweatP = makePoints(SWN, 0.022);
  sweatP.pts.renderOrder = 9;
  root.add(sweatP.pts);
  const bolus = glowSprite("#ffe0a0", 0.05, 1);
  bolus.renderOrder = 9;
  bolus.material.depthTest = false;
  root.add(bolus);
  let sim = null, curves = [], organsOn = new Set(), bolusCurve = null, sweatPts = [];
  const sweatSeed = Array.from({ length: SWN }, (_, i) => ({ k: (i * 7919) % 997, ph: Math.random(), sp: 0.25 + Math.random() * 0.35 }));

  const P = (key) => (key === "mouth" ? [A.tongue.clone().add(V(0, 0, 0.012))] : pts[key] || [A.heart]);
  function route(kind, a, b) {
    const mid = (p, q, t = 0.5) => p.clone().lerp(q, t);
    if (kind === "nerve") {
      const top = A.brainstem, neck = A.cordNeck, z = neck.z;
      if (b.y > neck.y) return [a, top, mid(top, b), b];
      const level = V(0, Math.max(0.95, b.y), z);
      return [a, top, neck, mid(neck, level), level, mid(level, b).add(V(0, 0, 0.01)), b];
    }
    if (kind === "duct" || a.distanceTo(A.heart) < 0.03 || b.distanceTo(A.heart) < 0.03) {
      const m = mid(a, b).add(V(0, 0.01, 0.02 + a.distanceTo(b) * 0.12));
      return [a, m, b];
    }
    // blood: out of the gland, through the heart, out to the target
    const h = A.heart;
    return [a, mid(a, h, 0.5).add(V(0, 0, 0.025)), h, mid(h, b, 0.5).add(V(0, 0, 0.025)), b];
  }
  function build() {
    curves = [];
    if (!sim) return;
    sim.flows.slice(0, MAXF).forEach((f, fi) => {
      const from = P(f.from), to = P(f.to), list = [];
      const n = Math.max(from.length, to.length);
      for (let i = 0; i < n; i++) list.push(new THREE.CatmullRomCurve3(route(f.kind, from[i % from.length], to[i % to.length])));
      curves.push({ id: f.id, fi, color: col(f.color), list, kind: f.kind });
    });
    // food bolus: mouth -> pharynx -> oesophagus -> stomach -> duodenum
    const st = pts.stomach[0], du = pts.intestine[0];
    bolusCurve = new THREE.CatmullRomCurve3([
      A.tongue.clone().add(V(0, 0, 0.015)), A.pharynx, V(0, A.carina.y, A.carina.z - 0.03), V(0.01, st.y + 0.07, st.z - 0.02),
      st.clone().add(V(0.01, 0.02, 0)), st.clone().add(V(-0.03, -0.02, 0)), du,
    ]);
  }
  // The heart model (assets/ayush/heart.glb) is placed from the lungs: a little left of, below and in front of
  // the point between them, as in the atlas it comes from.
  let heartModel = null;
  const HEART_C = V(0.019, 0.476, 0.043); // centre of the chambers in the model's own coordinates
  function placeHeart() {
    const lungH = 4 * (A.lungL.y - A.lungLowL.y);
    const k = Math.min(1.1, Math.max(0.85, lungH / 0.221));
    const p = A.lungL.clone().lerp(A.lungR, 0.5).add(V(0.016, -0.026, 0.04).multiplyScalar(k));
    pts.heart = [p];
    A.heart = p.clone();
    if (!heartModel) return;
    heartModel.scale.setScalar(k);
    heartModel.position.copy(p).addScaledVector(HEART_C, -k);
  }
  function place() {
    placeHeart();
    for (const [organ, list] of Object.entries(pts)) {
      for (const m of standIns[organ] || []) m.position.copy(list[m.userData.side % list.length]).add(m.userData.offset);
      glows[organ].forEach((s, i) => s.position.copy(list[i % list.length]));
    }
    build();
  }
  place();

  // ---------- API ----------
  return {
    root,
    group: (organ) => groups[organ === "heart" ? "heart" : organ],
    // real meshes arrived for an organ: hide the stand-in and tint the real material with the activity
    real(organ, meshes) {
      (standIns[organ] || []).forEach((m) => (m.visible = false));
      for (const m of meshes) {
        if (m.material.emissive) {
          m.material.emissive.set(TINT[organ]);
          m.material.emissiveIntensity = 0.1;
          mats[organ].push(m.material);
        }
      }
    },
    // real tissue that lives in another layer (muscles, skeleton, lungs, stomach, hypothalamus)
    adopt(organ, meshes) {
      const list = (borrowed[organ] ||= []);
      for (const x of meshes) {
        const m = x.material;
        if (!m?.emissive || list.some((y) => y.m === m)) continue;
        list.push({ m, color: m.emissive.clone(), intensity: m.emissiveIntensity });
      }
    },
    setHeart(model) {
      heartModel = model;
      groups.heart.add(model);
      standIns.heart.forEach((m) => (m.visible = false));
      placeHeart();
    },
    setPoints(gl) {
      for (const [k, v] of Object.entries(gl || {})) if (v?.length) pts[k] = v.map((p) => p.clone());
      place();
    },
    setSim(def) {
      sim = def;
      for (const m of mats.heart) m.emissiveIntensity = 0.1;
      for (const list of Object.values(borrowed)) for (const b of list) b.m.emissive.copy(b.color), (b.m.emissiveIntensity = b.intensity);
      organsOn = new Set(def ? [...def.organs, ...def.flows.flatMap((f) => [f.from, f.to])] : []);
      for (const [organ, g] of Object.entries(groups)) g.visible = organsOn.has(organ);
      for (const [organ, list] of Object.entries(glows)) list.forEach((s) => (s.visible = organsOn.has(organ)));
      sweatPts = [];
      build();
    },
    point: (organ) => (pts[organ] || [])[0],
    animate(t, dt, H) {
      if (!sim || !H) return;
      const { rates = {}, act = {}, fx = {} } = H;
      // organs glow with their activity
      for (const organ of organsOn) {
        const a = clamp01(act[organ] ?? 0);
        glows[organ]?.forEach((s, i) => {
          s.scale.setScalar(0.02 + 0.07 * a * (0.85 + 0.15 * Math.sin(t * 4 + i)));
          s.material.color.copy(tints[organ]).multiplyScalar(0.12 + 0.88 * a); // additive: colour = brightness
        });
        for (const m of mats[organ] || []) m.emissiveIntensity = 0.08 + 0.9 * a;
        for (const b of borrowed[organ] || []) {
          b.m.emissive.copy(tints[organ]);
          b.m.emissiveIntensity = 0.04 + 0.55 * a;
        }
      }
      // hormone / secretion / nerve particles
      let slot = 0;
      for (const c of curves) {
        const r = clamp01(rates[c.id] ?? 0), per = Math.floor(SLOTS / c.list.length);
        const speed = c.kind === "nerve" ? 0.9 : c.kind === "duct" ? 0.35 : 0.22;
        for (let k = 0; k < c.list.length; k++)
          for (let j = 0; j < per; j++) {
            const u = (t * speed + j / per + c.fi * 0.17) % 1;
            c.list[k].getPoint(u, tmp);
            const show = j / per < 0.15 + 0.85 * r; // fewer particles when the flow is weak
            flowP.set(slot++, tmp, c.color, show ? (0.25 + 1.4 * r) * Math.sin(Math.PI * u) ** 0.5 : 0);
          }
      }
      for (; slot < SLOTS * MAXF; slot++) flowP.set(slot, far, c0, 0);
      flowP.done();
      // sweat droplets sliding down the skin
      const sw = clamp01(fx.sweat || 0);
      if (sw > 0.02 && !sweatPts.length) sweatPts = skinSampler(SWN * 3);
      for (let i = 0; i < SWN; i++) {
        const q = sweatSeed[i], p = sweatPts[(q.k + i) % (sweatPts.length || 1)];
        if (!p || sw < 0.02 || i / SWN > sw) {
          sweatP.set(i, far, c0, 0);
          continue;
        }
        const life = (t * q.sp + q.ph) % 1;
        tmp.copy(p).add(V(0, -0.03 * life, 0));
        sweatP.set(i, tmp, waterCol, 0.9 * Math.sin(Math.PI * life));
      }
      sweatP.done();
      // food bolus
      const u = fx.bolus ?? -1;
      bolus.visible = u >= 0 && !!bolusCurve;
      if (bolus.visible) {
        bolusCurve.getPoint(Math.min(1, u), bolus.position);
        bolus.scale.setScalar(0.035 + 0.008 * Math.sin(t * 5));
      }
    },
  };
}
const c0 = new THREE.Color(0, 0, 0);
const tmp = new THREE.Vector3(), far = new THREE.Vector3(0, -9, 0);
const waterCol = new THREE.Color("#bfe9ff");
