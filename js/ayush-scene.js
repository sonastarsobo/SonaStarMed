// 3D scene for the AYUSH page.
// A figure with Vata/Pitta/Kapha morph targets (the outer body), plus anatomy that breathes and glows:
// rib cage, lungs, diaphragm, airway, spine with 7 chakras, stomach + agni, brain + senses, vayus, aura.
// Real anatomy from the school's own models replaces the built-in stand-ins through useReal()
// (see js/ayush-anatomy.js); every path and glow is placed from anchor points (setAnchors()).
// Rendering only; page logic (breath timing, sliders, games) lives in js/ayush.js.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createEndocrine, ENDO_ROLES } from "./ayush-endocrine.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CHAKRAS, VAYUS, SENSES } from "./ayush-data.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const col = (hex) => new THREE.Color(hex);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (p) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(p));
const rand = mulberry(7);
function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- outer body shape per dosha (metres) ----------
export const BODY = {
  vata: { sw: 0.172, chest: 0.115, waist: 0.09, hip: 0.118, depth: 0.6, limb: 0.03, leg: 0.044, belly: 0, neck: 0.038 },
  pitta: { sw: 0.215, chest: 0.15, waist: 0.122, hip: 0.15, depth: 0.7, limb: 0.045, leg: 0.064, belly: 0, neck: 0.05 },
  kapha: { sw: 0.245, chest: 0.2, waist: 0.2, hip: 0.215, depth: 0.88, limb: 0.07, leg: 0.1, belly: 0.06, neck: 0.066 },
};
// F: fit to a real skeleton (see fitTo()); null = the built-in proportions.
// Real joints move the limbs; the dosha keeps its own widths relative to the pitta frame.
export const joints = (P, F) => {
  const j = {};
  for (const s of [-1, 1]) {
    const k = s < 0 ? "R" : "L"; // figure faces +z, so +x is the figure's left
    j["shoulder" + k] = V(s * P.sw * 0.88, 1.405, -0.005);
    j["wrist" + k] = V(s * (P.sw * 0.88 + 0.085), 0.86, 0.02);
    j["hand" + k] = V(s * (P.sw * 0.88 + 0.09), 0.8, 0.02);
    j["hip" + k] = V(s * P.hip * 0.5, 0.93, 0);
    j["ankle" + k] = V(s * (P.hip * 0.5 + 0.01), 0.09, 0);
    if (!F) continue;
    // move each real joint outwards by how much wider this dosha is than pitta
    const dx = (key, extra) => {
      const r = F[key + k];
      if (!r) return;
      j[key + k] = r.clone().add(V(s * extra, 0, 0));
    };
    const armOut = (P.sw - BODY.pitta.sw) * 0.88 * F.ws;
    dx("shoulder", armOut);
    dx("wrist", armOut + (P.limb - BODY.pitta.limb));
    dx("hand", armOut + (P.limb - BODY.pitta.limb));
    const legOut = (P.hip - BODY.pitta.hip) * 0.5 * F.hs;
    dx("hip", legOut);
    dx("ankle", legOut);
  }
  return j;
};
function limbGeo(a, b, r, seg = 16) {
  const dir = b.clone().sub(a);
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, dir.length()), 6, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return g;
}
function torsoGeo(P, F) {
  const ys = F ? F.y : (y) => y;
  const prof = [
    [0.002, 0.875], [P.hip * 0.8, 0.885], [P.hip, 0.95], [P.hip * 0.97, 1.0], [P.waist, 1.08],
    [P.chest * 0.93, 1.2], [P.chest, 1.3], [P.sw * 0.8, 1.39], [P.sw * 0.62, 1.445], [P.neck * 1.35, 1.485], [P.neck, 1.5],
  ].map(([r, y]) => new THREE.Vector2(r * (F ? (y > 1.2 ? F.ws : y < 1.05 ? F.hs : (F.ws + F.hs) / 2) : 1), ys(y)));
  const g = new THREE.LatheGeometry(prof, 48, Math.PI); // seam at the back
  const p = g.attributes.position, by = ys(1.06);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    let z = p.getZ(i) * P.depth;
    if (P.belly && z > 0) z += P.belly * Math.exp(-(((y - by) / 0.075) ** 2)) * (z / (Math.hypot(x, z) + 1e-6));
    p.setZ(i, z + (F ? F.z : 0));
  }
  g.computeVertexNormals();
  return g;
}
function bodyGeo(P, F = null) {
  const j = joints(P, F);
  const parts = [torsoGeo(P, F)];
  // head: an ellipsoid around the real skull (with a little soft tissue), else the built-in one
  const hc = F?.head ? F.head.getCenter(V(0, 0, 0)) : V(0, 1.64, 0.005);
  const hs = F?.head ? F.head.getSize(V(0, 0, 0)).addScalar(0.022).multiplyScalar(0.5) : V(0.105 * 0.92, 0.105 * 1.08, 0.105);
  const torsoTop = F ? F.y(1.5) : 1.5;
  const headLow = hc.y - hs.y * 0.8;
  const neckH = Math.max(0.03, headLow - torsoTop + 0.03);
  const neck = new THREE.CylinderGeometry(P.neck, P.neck * 1.12, neckH, 24, 1, true);
  neck.translate(0, torsoTop - 0.015 + neckH / 2, F ? F.z : 0);
  const head = new THREE.SphereGeometry(1, 32, 24);
  head.scale(hs.x, hs.y, hs.z);
  head.translate(hc.x, hc.y, hc.z);
  parts.push(neck, head);
  for (const k of ["L", "R"]) {
    parts.push(limbGeo(j["shoulder" + k], j["wrist" + k], P.limb));
    const hand = new THREE.SphereGeometry(0.03 + P.limb * 0.3, 16, 12);
    hand.scale(0.6, 1.25, 0.9);
    hand.translate(j["hand" + k].x, j["hand" + k].y, j["hand" + k].z);
    parts.push(hand, limbGeo(j["hip" + k], j["ankle" + k], P.leg));
    const foot = new THREE.BoxGeometry(0.075, 0.045, 0.19);
    foot.translate(j["ankle" + k].x, 0.025, 0.045);
    parts.push(foot);
  }
  return mergeGeometries(parts);
}
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.25, "rgba(255,255,255,0.75)");
  r.addColorStop(0.6, "rgba(255,255,255,0.16)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function fiberTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#a83a3a";
  g.fillRect(0, 0, 64, 256);
  for (let x = 0; x < 64; x += 4) {
    g.fillStyle = x % 8 ? "rgba(255,140,140,0.25)" : "rgba(60,0,0,0.35)";
    g.fillRect(x, 0, 2, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Stand-in anchor points (replaced by real anatomy when it loads)
const J = joints(BODY.pitta);
function defaultAnchors() {
  return {
    nose: V(0, 1.627, 0.108),
    pharynx: V(0, 1.565, 0.025),
    carina: V(0, 1.375, 0.012),
    lungL: V(0.066, 1.27, 0),
    lungR: V(-0.066, 1.27, 0),
    lungLowL: V(0.07, 1.2, 0),
    lungLowR: V(-0.07, 1.2, 0),
    heart: V(0, 1.3, 0.02),
    navel: V(0, 1.08, 0.03),
    crown: V(0, 1.775, 0),
    brow: V(0, 1.665, 0.035),
    eyeL: V(0.035, 1.655, 0.096),
    eyeR: V(-0.035, 1.655, 0.096),
    earL: V(0.088, 1.632, -0.005),
    earR: V(-0.088, 1.632, -0.005),
    earInL: V(0.055, 1.632, -0.005),
    earInR: V(-0.055, 1.632, -0.005),
    olfactory: V(0, 1.662, 0.06),
    cordNeck: V(0, 1.45, -0.06),
    cordTop: V(0, 1.565, -0.035),
    tongue: V(0, 1.585, 0.072),
    thalamus: V(0, 1.648, -0.004),
    limbic: V(0, 1.622, 0.012),
    brainstem: V(0, 1.57, -0.025),
    handL: J.handL.clone(),
    handR: J.handR.clone(),
    wristL: J.wristL.clone(),
    wristR: J.wristR.clone(),
    elbowL: J.shoulderL.clone().lerp(J.wristL, 0.5),
    elbowR: J.shoulderR.clone().lerp(J.wristR, 0.5),
    shoulderL: J.shoulderL.clone(),
    shoulderR: J.shoulderR.clone(),
    footL: V(J.ankleL.x, 0.06, 0.04),
    footR: V(J.ankleR.x, 0.06, 0.04),
    chakras: CHAKRAS.map((c) => V(...c.pos)),
    stomachBox: null,
  };
}

export function createAyushScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x302838, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(1.5, 3, 2);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
  camera.position.set(1.1, 1.3, 2.4);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.minDistance = 0.3;
  controls.maxDistance = 5;
  controls.target.set(0, 1, 0);
  let camGoal = null;
  controls.addEventListener("start", () => (camGoal = null));

  const GLOW = glowTexture();
  const A = defaultAnchors();

  // ---------- layers: groups whose opacity fades smoothly between scenes ----------
  const layers = {};
  function registerMats(name, obj) {
    const L = layers[name];
    obj.traverse((o) => {
      if (o.userData.prepass) return; // depth-only copy keeps its own order and material
      if (L.order) o.renderOrder = L.order;
      for (const m of o.material ? [].concat(o.material) : []) {
        if (L.mats.some((x) => x.m === m)) continue;
        m.transparent = true;
        L.mats.push({ m, base: m.opacity, dw: m.depthWrite, add: m.blending === THREE.AdditiveBlending });
      }
    });
  }
  // A see-through layer made of many overlapping meshes (the real muscles) flickers while rotating: the
  // draw order of its parts changes with the camera, so parts seem to hide and show. A depth-only pass
  // drawn just before the layer keeps only its nearest surface, so the look no longer depends on order.
  const PREPASS = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true });
  PREPASS.userData.prepass = true;
  function addPrepass(name, meshes) {
    const L = layers[name];
    for (const m of meshes) {
      const d = new THREE.Mesh(m.geometry, PREPASS);
      d.userData.prepass = true;
      d.renderOrder = L.order - 0.01;
      d.raycast = () => {};
      if (m.morphTargetInfluences) d.morphTargetInfluences = m.morphTargetInfluences;
      m.add(d);
      L.prepass.push(d);
    }
  }
  function addLayer(name, obj, { order = 0, depthSwitch = false } = {}) {
    layers[name] = { obj, mats: [], cur: 0, target: 0, depthSwitch, order, prepass: [] };
    registerMats(name, obj);
    obj.visible = false;
    scene.add(obj);
  }
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...o });
  const glowSprite = (color, scale, opacity = 1) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    s.scale.setScalar(scale);
    return s;
  };
  function makePoints(n, size) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), cl = new Float32Array(n * 3);
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("color", new THREE.BufferAttribute(cl, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({ size, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    const set = (i, p, c, a) => {
      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
      cl[i * 3] = c.r * a;
      cl[i * 3 + 1] = c.g * a;
      cl[i * 3 + 2] = c.b * a;
    };
    const done = () => {
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    };
    return { pts, n, set, done };
  }
  // ---------- skin + muscle (shared morphing geometry) ----------
  const makeBody = (F) => {
    const g = bodyGeo(BODY.pitta, F);
    const gv = bodyGeo(BODY.vata, F), gk = bodyGeo(BODY.kapha, F);
    g.morphAttributes.position = [gv.attributes.position, gk.attributes.position];
    g.morphAttributes.normal = [gv.attributes.normal, gk.attributes.normal];
    return g;
  };
  const bodyG = makeBody(null);
  const skin = new THREE.Mesh(
    bodyG,
    new THREE.MeshPhysicalMaterial({ color: 0xd9a48a, roughness: 0.5, clearcoat: 0.2, sheen: 0.4, sheenColor: 0xffc9b0, depthWrite: false }),
  );
  const skinG = new THREE.Group(); // mannequin, or the real Integumentary model once loaded
  skinG.add(skin);
  addLayer("skin", skinG, { order: 6, depthSwitch: true });
  let realSkin = [];
  const muscleG = new THREE.Group();
  const muscleStandIn = new THREE.Mesh(bodyG, std(0xffffff, { map: fiberTexture(), roughness: 0.65, depthWrite: false }));
  muscleStandIn.scale.set(0.955, 0.995, 0.955);
  muscleG.add(muscleStandIn);
  addLayer("muscle", muscleG, { order: 5, depthSwitch: true });
  const morphMeshes = [skin, muscleStandIn];
  const morphW = [0, 0];
  let bodyFit = null;
  // Real skin (Integumentary model) reshaped per dosha: two absolute morph targets (Vata, Kapha) per mesh,
  // made by widening/narrowing the torso, arms and legs around their own axes. Pitta = the model as is.
  function morphRealSkin() {
    if (!realSkin.length) return;
    const F = bodyFit || {};
    const shY = F.shY ?? 1.405, hipY = F.hipY ?? 0.93, zc = (F.z ?? 0) - 0.005;
    const sh = { L: F.shoulderL || J.shoulderL, R: F.shoulderR || J.shoulderR };
    const hand = { L: F.handL || J.handL, R: F.handR || J.handR };
    const hip = { L: F.hipL || J.hipL, R: F.hipR || J.hipR };
    const ank = { L: F.ankleL || J.ankleL, R: F.ankleR || J.ankleR };
    const P0 = BODY.pitta;
    const ratio = (P, k) => 1 + (P[k] / P0[k] - 1) * 0.8;
    const tmpA = V(0, 0, 0), cp = V(0, 0, 0), p = V(0, 0, 0), q = V(0, 0, 0), d = V(0, 0, 0), acc = V(0, 0, 0);
    const closest = (a, b) => {
      const ab = cp.subVectors(b, a), t = clamp01(tmpA.subVectors(p, a).dot(ab) / ab.lengthSq());
      return cp.copy(a).addScaledVector(ab, t);
    };
    const smooth = (a, b, x) => {
      const t = clamp01((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    };
    const deform = (P) => {
      // torso: widen around the vertical axis, ratio by height (hip -> waist -> chest -> shoulders)
      const f = (p.y - hipY) / (shY - hipY);
      const band = f < 0.35 ? ratio(P, "hip") + (ratio(P, "waist") - ratio(P, "hip")) * clamp01(f / 0.35)
        : f < 0.7 ? ratio(P, "waist") + (ratio(P, "chest") - ratio(P, "waist")) * ((f - 0.35) / 0.35)
        : ratio(P, "chest") + (ratio(P, "sw") - ratio(P, "chest")) * clamp01((f - 0.7) / 0.3);
      const neckFade = 1 - smooth(shY + 0.02, shY + 0.13, p.y); // the head keeps its shape
      const sx = 1 + (band - 1) * neckFade, sz = 1 + (band * ratio(P, "depth") - 1) * neckFade;
      acc.set(p.x * (sx - 1), 0, (p.z - zc) * (sz - 1));
      if (P.belly && p.z > zc)
        acc.z += P.belly * 0.8 * Math.exp(-(((p.y - (hipY + 0.33 * (shY - hipY))) / 0.08) ** 2)) * clamp01((p.z - zc) / 0.08) * neckFade;
      let wsum = Math.exp(-((Math.hypot(p.x, (p.z - zc) * 1.4) / 0.16) ** 2) * 2) * (p.y > hipY - 0.08 ? 1 : 0.15);
      acc.multiplyScalar(wsum);
      // arms and legs: thicker/thinner around their own axes, moved out with the shoulders/hips
      const limb = (a, b, r, k, shift, sgn) => {
        closest(a, b);
        d.subVectors(p, cp);
        const w = Math.exp(-((d.length() / r) ** 2) * 2);
        q.copy(d).multiplyScalar(ratio(P, k) - 1);
        q.x += sgn * shift;
        acc.addScaledVector(q, w);
        wsum += w;
      };
      for (const [k, sgn] of [["L", 1], ["R", -1]]) {
        if (p.y > hand[k].y - 0.12 && p.y < sh[k].y + 0.08) limb(sh[k], hand[k], 0.06, "limb", (ratio(P, "sw") - 1) * Math.abs(sh[k].x), sgn);
        if (p.y < hip[k].y + 0.05) limb(hip[k], ank[k], 0.09, "leg", (ratio(P, "hip") - 1) * Math.abs(hip[k].x) * 0.6, sgn);
      }
      wsum += p.y > shY + 0.1 ? 1 : 0; // head: no change
      return acc.multiplyScalar(1 / Math.max(wsum, 1e-4));
    };
    for (const m of realSkin) {
      m.updateMatrixWorld(true);
      const g = m.geometry, pos = g.attributes.position, inv = m.matrixWorld.clone().invert();
      g.morphAttributes.position = [BODY.vata, BODY.kapha].map((P) => {
        const arr = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          p.add(deform(P)).applyMatrix4(inv);
          arr[i * 3] = p.x;
          arr[i * 3 + 1] = p.y;
          arr[i * 3 + 2] = p.z;
        }
        return new THREE.BufferAttribute(arr, 3);
      });
      g.morphTargetsRelative = false;
      m.updateMorphTargets();
      if (!morphMeshes.includes(m)) morphMeshes.push(m);
    }
  }
  // Rebuild the outer body around a real skeleton (landmarks from js/ayush-anatomy.js).
  function fitTo(L) {
    const avg = (a, b) => (a && b ? a.clone().add(b).multiplyScalar(0.5) : a || b || null);
    const sh = avg(L.shoulderL, L.shoulderR), hip = avg(L.hipL, L.hipR);
    const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
    const ws = L.shoulderL && L.shoulderR ? clamp((L.shoulderL.x - L.shoulderR.x) / 2 / (BODY.pitta.sw * 0.88), 0.75, 1.4) : 1;
    const hs = L.pelvis ? clamp(((L.pelvis.max.x - L.pelvis.min.x) / 2 + 0.02) / BODY.pitta.hip, 0.75, 1.4) : 1;
    const y0 = 0.93, y1 = 1.405, r0 = hip ? hip.y : y0, r1 = sh ? sh.y : y1;
    const y = (v) => (v <= y0 ? v + (r0 - y0) : v >= y1 ? v + (r1 - y1) : r0 + ((v - y0) / (y1 - y0)) * (r1 - r0));
    const z = L.thorax ? clamp(L.thorax.getCenter(V(0, 0, 0)).z + 0.01, -0.06, 0.06) : 0;
    const F = { ...L, ws, hs, y, z, hipY: r0, shY: r1 };
    bodyFit = F;
    morphRealSkin();
    const g = makeBody(F);
    const old = skin.geometry;
    skin.geometry = g;
    muscleStandIn.geometry = g;
    old.dispose();
  }

  // ---------- skeleton stand-in (pitta proportions) ----------
  const boneMat = std(0xefe6d2, { roughness: 0.6 });
  const bones = new THREE.Group();
  const boneStandIn = new THREE.Group();
  bones.add(boneStandIn);
  for (let i = 0; i < 24; i++) {
    const y = 0.955 + i * 0.025;
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.017, 10), boneMat);
    v.position.set(0, y, -0.07 + 0.015 * Math.sin((y - 0.95) * 5));
    boneStandIn.add(v);
  }
  const sacrum = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 10), boneMat);
  sacrum.rotation.x = Math.PI;
  sacrum.position.set(0, 0.92, -0.06);
  const pelvis = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 10, 32), boneMat);
  pelvis.rotation.x = Math.PI / 2.4;
  pelvis.scale.set(1, 0.65, 1);
  pelvis.position.set(0, 0.965, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.097, 24, 18), boneMat);
  skull.scale.set(0.92, 1.05, 1);
  skull.position.set(0, 1.645, 0);
  boneStandIn.add(sacrum, pelvis, skull);
  for (const k of ["L", "R"]) {
    const sh = J["shoulder" + k], wr = J["wrist" + k];
    const el = sh.clone().lerp(wr, 0.52);
    const hp = J["hip" + k], an = J["ankle" + k];
    const kn = hp.clone().lerp(an, 0.5);
    for (const [a, b, r] of [[sh, el, 0.013], [el, wr, 0.01], [hp, kn, 0.017], [kn, an, 0.014]])
      boneStandIn.add(new THREE.Mesh(limbGeo(a, b, r, 8), boneMat));
    const s = k === "L" ? 1 : -1;
    boneStandIn.add(
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.012 * s, 1.425, 0.085), V(0.1 * s, 1.44, 0.05), sh.clone().setY(1.43)]), 16, 0.007, 6), boneMat),
    );
  }
  addLayer("bones", bones, { order: 4.5, depthSwitch: true });

  // ---------- rib cage (widens with breath) ----------
  const ribs = new THREE.Group();
  ribs.position.set(0, 1.3, 0);
  const ribStandIn = new THREE.Group();
  ribs.add(ribStandIn);
  const ribMat = std(0xf3ead8, { roughness: 0.6 });
  for (let i = 0; i < 10; i++) {
    const y = 1.395 - i * 0.024 - 1.3;
    const f = Math.min(1, i / 4);
    const rx = 0.085 + 0.05 * f, rz = 0.06 + 0.03 * f, tEnd = i >= 8 ? 0.62 : 0.97;
    for (const s of [-1, 1]) {
      const pts = [];
      for (let j = 0; j <= 12; j++) {
        const t = 0.04 + ((tEnd - 0.04) * j) / 12;
        pts.push(V(s * rx * Math.sin(Math.PI * t), y - 0.045 * t, -rz * Math.cos(Math.PI * t)));
      }
      ribStandIn.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0055, 5), ribMat));
    }
  }
  const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.15, 0.012), ribMat);
  sternum.position.set(0, 0.005, 0.088);
  ribStandIn.add(sternum);
  addLayer("ribs", ribs, { order: 4.5, depthSwitch: true });

  // ---------- respiratory system ----------
  const resp = new THREE.Group();
  const lungMat = std(0xff8fa3, { emissive: 0xff4d6d, emissiveIntensity: 0.25, roughness: 0.45, opacity: 0.85, depthWrite: false });
  const lungPivots = { L: new THREE.Group(), R: new THREE.Group() };
  const lungStandIns = [];
  for (const [k, s] of [["L", 1], ["R", -1]]) {
    const p = lungPivots[k];
    p.position.set(s * 0.068, 1.285, 0);
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), lungMat);
    m.scale.set(0.062 * 0.85, 0.118 * 0.92, 0.068 * 0.85);
    p.add(m);
    lungStandIns.push(m);
    resp.add(p);
  }
  const airMat = std(0xcfe8ff, { emissive: 0x6fb8ff, emissiveIntensity: 0.2, opacity: 0.8 });
  const airwayStandIn = new THREE.Group();
  airwayStandIn.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 1.565, 0.025), V(0, 1.47, 0.018), V(0, 1.375, 0.012)]), 24, 0.009, 10), airMat));
  for (const s of [-1, 1])
    airwayStandIn.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 1.375, 0.012), V(s * 0.045, 1.33, 0.004), V(s * 0.062, 1.3, 0)]), 16, 0.006, 8), airMat));
  resp.add(airwayStandIn);
  // the diaphragm pivots on its rim: contracting flattens the dome and pulls it down
  const diaPivot = new THREE.Group();
  diaPivot.position.set(0, 1.155, 0);
  const diaStandIn = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    std(0xe86a5a, { opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  );
  diaStandIn.scale.set(0.135, 0.055, 0.095);
  diaPivot.add(diaStandIn);
  resp.add(diaPivot);
  addLayer("resp", resp, { order: 2 });

  // ---------- breath particles: nose -> trachea -> bronchi -> lungs ----------
  let breathPaths = [];
  function buildBreathPaths() {
    breathPaths = ["L", "R"].map((k) => {
      const lung = A["lung" + k], low = A["lungLow" + k];
      const bronch = A.carina.clone().lerp(lung, 0.45);
      return new THREE.CatmullRomCurve3([
        A.nose, A.nose.clone().lerp(A.pharynx, 0.5).add(V(0, 0.01, 0)), A.pharynx, A.pharynx.clone().lerp(A.carina, 0.5), A.carina, bronch, lung, low,
      ]);
    });
  }
  const BN = 280;
  const breathP = makePoints(BN, 0.013);
  const bp = Array.from({ length: BN }, (_, i) => ({ side: i % 2, s: rand(), sp: 0.7 + rand() * 0.6, j: V(rand() - 0.5, rand() - 0.5, rand() - 0.5) }));
  addLayer("breath", breathP.pts, { order: 7 });

  // ---------- chakras + sushumna channel ----------
  const chakraG = new THREE.Group();
  const chakras = CHAKRAS.map((c, i) => {
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 12), new THREE.MeshBasicMaterial({ color: c.color, transparent: true }));
    const glow = glowSprite(c.color, 0.06);
    const petals = makePoints(Math.min(c.petals, 32), 0.009);
    chakraG.add(core, glow, petals.pts);
    return { c, i, p: V(0, 0, 0), core, glow, petals, color: col(c.color), lit: 0 };
  });
  let channel = null;
  const CN = 90;
  const channelP = makePoints(CN, 0.016);
  chakraG.add(channelP.pts);
  function placeChakras() {
    chakras.forEach((k, i) => {
      k.p.copy(A.chakras[i]);
      k.core.position.copy(k.p);
      k.glow.position.copy(k.p);
    });
    channel = new THREE.CatmullRomCurve3(chakras.map((k) => k.p));
  }
  addLayer("chakras", chakraG, { order: 8 });

  // ---------- stomach + agni ----------
  const stomachBase = [V(0.055, 1.17, 0), V(0.066, 1.13, 0.01), V(0.05, 1.09, 0.02), V(0.015, 1.075, 0.022), V(-0.015, 1.09, 0.018)];
  let stomachCurve = new THREE.CatmullRomCurve3(stomachBase);
  const stomachMat = std(0xffb3a7, { opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, emissive: 0xff5a2a, emissiveIntensity: 0 });
  const stomach = new THREE.Group();
  const stomachStandIn = new THREE.Mesh(new THREE.TubeGeometry(stomachCurve, 40, 0.026, 14), stomachMat);
  stomach.add(stomachStandIn);
  const heatGlow = glowSprite(0xff6a2b, 0.25, 0.8);
  heatGlow.position.set(0.035, 1.11, 0.02);
  stomach.add(heatGlow);
  let agniSpread = 0.036;
  addLayer("stomach", stomach, { order: 3 });
  const AN = 220;
  const agniP = makePoints(AN, 0.012);
  const ap = Array.from({ length: AN }, (_, i) => ({ s: rand(), off: V(rand() - 0.5, rand() - 0.5, rand() - 0.5), seed: rand(), heat: i < 70 }));
  addLayer("agni", agniP.pts, { order: 7 });

  // ---------- endocrine glands + hormone flows (Hormone Control Simulator) ----------
  // random points on the skin surface (for sweat droplets), from the real skin when it is loaded
  function skinSampler(n) {
    const ms = (realSkin.length ? realSkin : [skin]).filter((m) => m.geometry?.attributes?.position);
    const out = [], p = V(0, 0, 0);
    for (let tries = 0; out.length < n && tries < n * 30 && ms.length; tries++) {
      const m = ms[(rand() * ms.length) | 0], pos = m.geometry.attributes.position;
      m.updateMatrixWorld();
      p.fromBufferAttribute(pos, (rand() * pos.count) | 0).applyMatrix4(m.matrixWorld);
      if (p.y < 0.85 || p.y > 1.72) continue;
      const out1 = V(p.x, 0, p.z + 0.005).normalize().multiplyScalar(0.004); // just outside the surface
      out.push(p.clone().add(out1));
    }
    return out;
  }
  const endo = createEndocrine({ addLayer, makePoints, glowSprite, std, A, skinSampler });

  // ---------- five vayus ----------
  const VN = 220;
  const vayuP = makePoints(VN * 5, 0.05);
  const vayuCol = VAYUS.map((v) => col(v.color));
  const vp = Array.from({ length: VN * 5 }, (_, i) => ({
    kind: Math.floor(i / VN), seed: rand(), dir: V(rand() - 0.5, rand() - 0.5, rand() * 0.8 + 0.1).normalize(),
    j: V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.02), side: rand() < 0.5 ? "L" : "R", endPick: rand(), down: null, end: null,
  }));
  function buildVayus() {
    const ends = [A.handL, A.handR, A.footL, A.footR, A.crown];
    for (const q of vp) {
      if (q.kind === 1) {
        const s = q.side === "L" ? 1 : -1;
        q.down = new THREE.CatmullRomCurve3([A.navel, V(0, A.chakras[0].y + 0.03, 0.01), V(s * 0.05, A.chakras[0].y - 0.07, 0), V(s * 0.075, 0.45, 0.01), q.side === "L" ? A.footL : A.footR]);
      }
      if (q.kind === 4) q.end = q.endPick < 0.6 ? ends[Math.floor(q.endPick / 0.12)] : A.heart.clone().add(q.dir.clone().multiplyScalar(0.25));
    }
  }
  addLayer("vayus", vayuP.pts, { order: 7 });

  // ---------- nervous system + senses ----------
  const nerves = new THREE.Group();
  const brainStandIn = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), std(0xf2a7c3, { opacity: 0.55, depthWrite: false, emissive: 0xc04a80, emissiveIntensity: 0.25 }));
  brainStandIn.scale.set(0.082, 0.068, 0.092);
  brainStandIn.position.set(0, 1.668, -0.005);
  const limbicGlow = glowSprite(0xff4fa3, 0.09);
  nerves.add(brainStandIn, limbicGlow);
  const cordStandIn = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.96, -0.062), V(0, 1.2, -0.058), V(0, 1.42, -0.06), V(0, 1.57, -0.025)]), 40, 0.005, 6),
    std(0xfff3c4, { emissive: 0xffe08a, emissiveIntensity: 0.4, opacity: 0.8 }),
  );
  nerves.add(cordStandIn);
  const senseCol = Object.fromEntries(SENSES.map((s) => [s.key, col(s.color)]));
  const organStandIns = { sight: [], hearing: [], smell: [], taste: [], touch: [] };
  const senseG = new THREE.Group(); // sense points + pathways: Manomaya (Kosha) only
  nerves.add(senseG);
  const organ = (keyName, r, sc = [1, 1, 1]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color: senseCol[keyName], transparent: true }));
    m.scale.set(...sc);
    senseG.add(m);
    organStandIns[keyName].push(m);
    return m;
  };
  const organAt = {
    eyeL: organ("sight", 0.009), eyeR: organ("sight", 0.009),
    earL: organ("hearing", 0.012, [0.5, 1.2, 0.8]), earR: organ("hearing", 0.012, [0.5, 1.2, 0.8]),
    handL: organ("touch", 0.018), handR: organ("touch", 0.018),
    nose: organ("smell", 0.008), tongue: organ("taste", 0.012, [1.2, 0.35, 1.4]),
  };
  const pathG = new THREE.Group();
  senseG.add(pathG);
  let paths = [];
  function buildPathways() {
    pathG.children.slice().forEach((c) => {
      c.geometry.dispose();
      pathG.remove(c);
    });
    paths = [];
    const way = (k, pts) => {
      const c = new THREE.CatmullRomCurve3(pts);
      pathG.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.003, 6), new THREE.MeshBasicMaterial({ color: senseCol[k], transparent: true, opacity: 0.4 })));
      paths.push({ key: k, c });
    };
    // Each path follows the real route: sense organ -> its nerve -> brainstem / thalamus -> limbic system.
    const th = A.thalamus, lim = A.limbic, bs = A.brainstem;
    const mid = (a, b, t = 0.5) => a.clone().lerp(b, t);
    const eyeMid = mid(A.eyeL, A.eyeR);
    const chiasm = V(0, eyeMid.y - 0.012, mid(eyeMid, th, 0.55).z); // optic chiasm, behind the eyes
    for (const k of ["L", "R"]) {
      const sg = k === "L" ? 1 : -1;
      const eye = A["eye" + k], ear = A["ear" + k], earIn = A["earIn" + k] || mid(ear, V(0, ear.y, ear.z), 0.35);
      // sight: optic nerve -> chiasm -> optic tract -> thalamus (LGN)
      way("sight", [eye, mid(eye, chiasm).setY(eye.y - 0.004), chiasm, V(sg * 0.012, mid(chiasm, th).y, mid(chiasm, th).z), th, lim]);
      // hearing: outer ear -> ear canal -> cochlea -> cochlear nerve -> brainstem -> thalamus (MGN)
      const bsEar = V(0, earIn.y - 0.004, mid(th, bs, 0.6).z);
      way("hearing", [ear, mid(ear, earIn), earIn, mid(earIn, bsEar), bsEar, th, lim]);
      // touch: hand -> nerves of the arm (wrist, elbow, armpit) -> spinal cord at the neck -> up the cord -> thalamus
      const hand = A["hand" + k], wrist = A["wrist" + k], elbow = A["elbow" + k], sh = A["shoulder" + k], cn = A.cordNeck;
      const pit = V(sh.x * 0.82, sh.y - 0.05, sh.z);
      way("touch", [hand, wrist, elbow, pit, V(sg * 0.035, cn.y + 0.01, cn.z + 0.01), cn, mid(cn, A.cordTop), A.cordTop, bs, th, lim]);
    }
    // smell: nose -> roof of the nasal cavity -> olfactory bulb -> olfactory tract -> limbic system (skips the thalamus)
    const olf = A.olfactory;
    way("smell", [A.nose, V(A.nose.x, mid(A.nose, olf, 0.55).y, mid(A.nose, olf, 0.45).z), V(olf.x, olf.y - 0.006, mid(A.nose, olf, 0.85).z), olf, V(0, mid(olf, lim).y, mid(olf, lim).z), lim]);
    // taste: tongue -> cranial nerves (VII, IX) -> brainstem -> thalamus
    way("taste", [A.tongue, V(A.tongue.x, A.tongue.y - 0.004, mid(A.tongue, bs, 0.5).z), mid(bs, A.tongue, 0.2), bs, th, lim]);
    for (const [k, m] of Object.entries(organAt)) m.position.copy(A[k]);
    limbicGlow.position.copy(lim);
    if (layers.nerves) registerMats("nerves", pathG);
  }
  addLayer("nerves", nerves, { order: 4 });
  const PPN = 18;
  const pulseP = makePoints(16 * PPN, 0.045);
  const pulseCol = Object.fromEntries(SENSES.map((x) => [x.key, col(x.color).lerp(col("#ffffff"), 0.45)]));
  addLayer("pulses", pulseP.pts, { order: 9 });

  // ---------- Vijnanamaya: forebrain glow + halo ----------
  const intellect = new THREE.Group();
  const fore = glowSprite(0xffe9a8, 0.18, 0.6);
  const HN = 72;
  const haloP = makePoints(HN, 0.045);
  intellect.add(fore, haloP.pts);
  addLayer("intellect", intellect, { order: 9 });

  // ---------- Anandamaya: aura ----------
  const aura = new THREE.Group();
  const auraBig = glowSprite(0xffd7a8, 1, 0.5);
  auraBig.scale.set(1.25, 2.2, 1);
  auraBig.position.set(0, 0.95, -0.05);
  const auraHeart = glowSprite(0xffc0e0, 0.45, 0.8);
  const RN = 360;
  const riseP = makePoints(RN, 0.045);
  const rp = Array.from({ length: RN }, () => ({ a: rand() * Math.PI * 2, r: 0.1 + rand() * 0.28, y: rand() * 1.9, sp: 0.04 + rand() * 0.08, tw: rand() * 6 }));
  aura.add(auraBig, auraHeart, riseP.pts);
  addLayer("aura", aura, { order: 9 });

  // floor ring + click marker
  const floor = new THREE.Mesh(
    new THREE.RingGeometry(0.25, 0.7, 64),
    new THREE.MeshBasicMaterial({ color: 0x6fa2ff, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const marker = glowSprite(0xffffff, 0.05);
  marker.renderOrder = 10;
  marker.visible = false;
  scene.add(marker);

  function placeAll() {
    placeChakras();
    buildBreathPaths();
    buildVayus();
    buildPathways();
    endo.setPoints({});
    fore.position.copy(A.brow).add(V(0, 0.005, 0.025));
    auraHeart.position.copy(A.heart);
  }
  placeAll();

  // ---------- real anatomy ----------
  const realMeshes = []; // { mesh, layer }
  const used = new Set();
  const boxOf = (ms) => ms.reduce((b, m) => b.expandByObject(m), new THREE.Box3());
  // Detailed heart with its great vessels (own model file), loaded the first time a view shows the heart
  let heartLoad = null;
  function loadHeart() {
    heartLoad ||= new GLTFLoader()
      .loadAsync(new URL("../assets/ayush/heart.glb", import.meta.url).href)
      .then(({ scene: model }) => {
        model.traverse((m) => {
          if (!m.isMesh) return;
          m.material.forceSinglePass = true;
          m.userData.ayush = { row: { name: "Heart", n: "heart", role: "heart" }, system: "Cardiovascular" };
          realMeshes.push({ mesh: m, layer: "heart" });
        });
        endo.setHeart(model);
        registerMats("heart", model);
      })
      .catch((e) => console.warn("[ayush] heart model could not be loaded", e));
  }
  function useReal(parts) {
    const take = (role) => (parts[role] || []).filter((m) => !used.has(m));
    const put = (layer, parent, ms, before) => {
      if (!ms.length) return;
      ms.forEach((m) => used.add(m));
      parent.updateMatrixWorld(true);
      const sc = parent.scale.clone();
      parent.scale.set(1, 1, 1);
      before?.();
      parent.updateMatrixWorld(true);
      ms.forEach((m) => {
        m.updateMatrixWorld(true);
        parent.attach(m);
        realMeshes.push({ mesh: m, layer });
      });
      parent.scale.copy(sc);
      registerMats(layer, parent);
    };
    let ms;
    if ((ms = take("skeleton").concat(take("vertebrae"), take("skull"))).length) {
      put("bones", bones, ms);
      endo.adopt("bone", ms);
      boneStandIn.visible = false;
    }
    if ((ms = take("ribs")).length) {
      const c = boxOf(ms).getCenter(V(0, 0, 0));
      put("ribs", ribs, ms, () => ribs.position.copy(c));
      ribStandIn.visible = false;
    }
    if ((ms = take("lungs")).length) {
      for (const k of ["L", "R"]) {
        const side = ms.filter((m) => {
          const sd = m.userData.ayush?.row?.side;
          const x = boxOf([m]).getCenter(V(0, 0, 0)).x;
          return sd ? sd === (k === "L" ? "left" : "right") : k === "L" ? x > 0 : x <= 0;
        });
        if (!side.length) continue;
        const c = boxOf(side).getCenter(V(0, 0, 0));
        put("resp", lungPivots[k], side, () => lungPivots[k].position.copy(c));
        endo.adopt("lungs", side);
      }
      lungStandIns.forEach((m) => (m.visible = false));
    }
    if ((ms = take("airway")).length) {
      put("resp", resp, ms);
      airwayStandIn.visible = false;
    }
    if ((ms = take("diaphragm")).length) {
      const b = boxOf(ms), c = b.getCenter(V(0, 0, 0));
      diaRest = b.min.y;
      put("resp", diaPivot, ms, () => diaPivot.position.set(c.x, b.min.y, c.z));
      diaStandIn.visible = false;
    }
    if ((ms = take("skin")).length) {
      // the Integumentary model replaces the mannequin; own geometry copy so it can carry dosha morphs
      ms.forEach((m) => {
        m.geometry = m.geometry.clone();
        m.material = skin.material;
      });
      put("skin", skinG, ms);
      realSkin = ms;
      skin.visible = false;
      morphRealSkin();
    }
    if ((ms = take("muscles")).length) {
      ms.forEach((m) => (m.material.opacity = 1)); // solid at the X-ray "Muscle" stop
      put("muscle", muscleG, ms);
      addPrepass("muscle", ms);
      endo.adopt("muscles", ms);
      muscleStandIn.visible = false;
    }
    if ((ms = take("stomach")).length) {
      const b = boxOf(ms);
      put("stomach", stomach, ms);
      endo.adopt("stomach", ms);
      stomachStandIn.visible = false;
      // fit the agni flow path into the real stomach
      const sb = new THREE.Box3().setFromPoints(stomachBase), ss = sb.getSize(V(0, 0, 0)), rs = b.getSize(V(0, 0, 0));
      stomachCurve = new THREE.CatmullRomCurve3(
        stomachBase.map((p) =>
          V(
            b.min.x + ((p.x - sb.min.x) / ss.x) * rs.x * 0.8 + rs.x * 0.1,
            b.min.y + ((p.y - sb.min.y) / ss.y) * rs.y * 0.8 + rs.y * 0.1,
            b.getCenter(V(0, 0, 0)).z,
          ),
        ),
      );
      agniSpread = Math.min(rs.x, rs.z) * 0.45;
      heatGlow.position.copy(b.getCenter(V(0, 0, 0)));
    }
    const brainParts = take("brain").concat(take("thalamus"), take("limbic"));
    if (brainParts.length) {
      // see-through brain so the thalamus, limbic system and sense pathways inside stay visible
      brainParts.forEach((m) => {
        m.material = m.material.clone();
        const deep = /thalamus|amygdal|hippocamp|cingulate|limbic/.test(m.userData.ayush?.row?.n || "");
        m.material.opacity = deep ? 0.95 : 0.35;
        m.material.userData.cortex = !deep;
        m.material.depthWrite = false;
        if (m.material.emissive) (m.material.emissive.set(deep ? 0xff4fa3 : 0xc04a80), (m.material.emissiveIntensity = deep ? 0.6 : 0.2));
      });
      put("nerves", nerves, brainParts);
      endo.adopt("hypothalamus", brainParts.filter((m) => /hypothalam/.test(m.userData.ayush?.row?.n || "")));
      brainStandIn.visible = false;
    }
    if ((ms = take("spinalCord")).length) {
      put("nerves", nerves, ms);
      cordStandIn.visible = false;
    }
    for (const [role, sense] of [["eye", "sight"], ["ear", "hearing"], ["nose", "smell"], ["tongue", "taste"]]) {
      if (!(ms = take(role)).length) continue;
      ms.forEach((m) => {
        if (m.material.emissive) (m.material.emissive.copy(senseCol[sense]), (m.material.emissiveIntensity = 0.5));
      });
      put("nerves", nerves, ms);
      organStandIns[sense].forEach((m) => (m.visible = false));
    }
    // endocrine glands and the organs they act on (shown by the Hormone Control Simulator)
    for (const role of ENDO_ROLES) {
      if (!(ms = take(role)).length) continue;
      put("glands", endo.group(role), ms);
      endo.real(role, ms);
    }
  }
  let diaRest = 1.155;
  function setAnchors(a) {
    for (const [k, v] of Object.entries(a || {})) {
      if (v == null) continue;
      if (k === "chakras") v.forEach((p, i) => p && A.chakras[i].copy(p));
      else if (k === "body") fitTo(v);
      else if (k === "gl") endo.setPoints(v);
      else if (v.isVector3) A[k] = v.clone();
      else A[k] = v;
    }
    // the navel is in front of Manipura (L1-L2)
    if (a?.chakras?.[2]) A.navel = V(0, A.chakras[2].y - 0.02, A.chakras[2].z + 0.1);
    placeAll();
  }

  // ---------- state written by the page ----------
  const state = {
    mode: "pranayama", breath: 0, flow: 0, holdIn: false, dosha: 50, inside: true, kosha: 0,
    vayuFocus: -1, senseFocus: "", showChakras: null, xray: 0,
    hormone: null, hormoneLayers: {}, // Hormone Control Simulator: { rates, act, fx } and extra layer targets // showChakras: Set of indices (Chakra Locator), null = normal
  };
  const doshaW = (s) => {
    const v = Math.max(0, 1 - s / 50), k = Math.max(0, (s - 50) / 50);
    return { v, p: 1 - v - k, k };
  };
  const w = (i) => Math.max(0, 1 - Math.abs(state.kosha - i));
  // X-ray slider (state.xray 0..3): 0 = the topic's own view; 1 muscle, 2 bone, 3 organs.
  const ANAT = ["skin", "muscle", "bones", "ribs", "resp", "heart", "stomach", "nerves"];
  function targets() {
    const base = modeTargets(), v = state.xray || 0;
    if (v <= 0.001) return base;
    const a = clamp01(v), x = Math.max(0, v - 1), c = clamp01;
    const bone = x < 1 ? c(x) : 1 - 0.75 * c(x - 1);
    const stack = {
      skin: 0,
      muscle: 1 - c(x), // fully opaque at the Muscle stop (no see-through flicker)
      bones: bone, ribs: x < 1 ? bone : 1 - 0.92 * c(x - 1),
      resp: 0.5 * c(x - 1), heart: c(x - 1), // see-through lungs, so the whole heart shows
       stomach: c(x - 1), nerves: c(x - 1),
    };
    const out = { ...base };
    for (const n of ANAT) out[n] = (base[n] || 0) * (1 - a) + stack[n] * a;
    return out;
  }
  function modeTargets() {
    if (state.mode === "pranayama") return { skin: 0.1, bones: 0.3, ribs: 0.95, resp: 1, breath: 1, chakras: 1 };
    if (state.mode === "hormone") return { skin: 0.1, bones: 0.12, ribs: 0.05, glands: 1, heart: 1, nerves: 0.2, ...state.hormoneLayers };
    if (state.mode === "locator") return { skin: 0.1, bones: 0.28, ribs: 0.28, chakras: 1 };
    if (state.mode === "dosha") return state.inside ? { skin: 0.45, stomach: 1, agni: 1 } : { skin: 1 };
    return {
      skin: 0.3 * w(0) + 0.06 * w(1) + 0.05 * w(2) + 0.05 * w(3) + 0.04 * w(4), // faint, so the particles stand out
      muscle: 0.55 * w(0),
      bones: w(0) + 0.1 * w(1) + 0.06 * w(2),
      ribs: w(0) + 0.45 * w(1),
      resp: w(1) + 0.15 * w(0),
      breath: w(1),
      vayus: w(1),
      nerves: w(2) + 0.55 * w(3),
      pulses: w(2),
      intellect: w(3),
      aura: w(4) + 0.25 * w(3),
    };
  }
  function applyLayers(dt) {
    const tg = targets(), k = 1 - Math.exp(-dt * 5);
    const cortexOpen = clamp01((state.xray || 0) - 2); // X-ray "Organs": the whole brain, not see-through
    for (const [name, L] of Object.entries(layers)) {
      L.target = tg[name] || 0;
      if (name === "heart" && L.target) loadHeart();
      L.cur += (L.target - L.cur) * k;
      if (Math.abs(L.target - L.cur) < 0.002) L.cur = L.target;
      L.obj.visible = L.cur > 0.004;
      for (const x of L.mats) {
        const base = x.m.userData.cortex ? x.base + (0.95 - x.base) * cortexOpen : x.base;
        x.m.opacity = base * L.cur;
        if (!x.add) x.m.depthWrite = (L.depthSwitch || x.dw) && x.m.opacity > 0.97;
      }
      const see = L.cur <= 0.97; // the depth pass is only needed while the layer is see-through
      for (const d of L.prepass) d.visible = see;
    }
  }

  // ---------- per-frame animation ----------
  const tmp = V(0, 0, 0), inCol = col("#9fe8ff"), outCol = col("#ffb07a");
  const cV = col("#9b8cff"), cP = col("#ff6a2b"), cK = col("#59c7b0"), agniMix = col("#ff6a2b");
  const heatCol = col("#ffb36b"), haloCol = col("#ffe9a8"), riseCol = col("#ffe3b0");
  function animate(t, dt) {
    const b = state.breath;
    const dw = state.mode === "dosha" ? doshaW(state.dosha) : { v: 0, k: 0 };
    const mk = 1 - Math.exp(-dt * 6);
    morphW[0] += (dw.v - morphW[0]) * mk;
    morphW[1] += (dw.k - morphW[1]) * mk;
    for (const m of morphMeshes) {
      m.morphTargetInfluences[0] = morphW[0];
      m.morphTargetInfluences[1] = morphW[1];
    }

    // breathing mechanics: ribs out and up, lungs fill, diaphragm flattens and descends
    ribs.scale.set(1 + 0.06 * b, 1 + 0.015 * b, 1 + 0.08 * b);
    for (const p of Object.values(lungPivots)) p.scale.set(1 + 0.22 * b, 1 + 0.1 * b, 1 + 0.22 * b);
    diaPivot.scale.set(1, 1 - 0.12 * b, 1); // subtle: flattens a little and drops a few mm
    diaPivot.position.y = diaRest - 0.004 * b;
    lungMat.emissiveIntensity = 0.15 + 0.35 * b;

    if (layers.breath.obj.visible) {
      const rate = state.flow * 0.32;
      for (let i = 0; i < BN; i++) {
        const q = bp[i];
        if (state.flow) q.s = (((q.s + rate * q.sp * dt) % 1) + 1) % 1;
        else q.s += Math.sin(t * 2 + i) * 0.0004;
        const inLung = clamp01((q.s - 0.72) / 0.28);
        breathPaths[q.side].getPoint(clamp01(q.s), tmp);
        tmp.addScaledVector(q.j, 0.006 + inLung * (0.05 + 0.04 * b));
        let a = state.flow ? 0.9 : inLung * (state.holdIn ? 0.8 : 0.15);
        if (!state.flow && !state.holdIn) a *= 0.5;
        breathP.set(i, tmp, state.flow < 0 ? outCol : inCol, a);
      }
      breathP.done();
    }

    // chakras light up from root to crown as the lungs fill
    const level = b * 7, locator = state.mode === "locator";
    for (const k of chakras) {
      const shown = !locator || (state.showChakras && state.showChakras.has(k.i));
      k.core.visible = k.glow.visible = k.petals.pts.visible = shown;
      k.lit = locator ? 1 : clamp01(level - k.i) * (state.holdIn ? 0.85 + 0.15 * Math.sin(t * 4 + k.i) : 1);
      k.core.material.color.copy(k.color).multiplyScalar(0.25 + 0.75 * k.lit);
      k.glow.scale.setScalar(0.04 + 0.1 * k.lit);
      k.glow.material.color.copy(k.color).multiplyScalar(0.2 + 0.8 * k.lit);
      const n = k.petals.n;
      for (let j = 0; j < n; j++) {
        const an = (j / n) * Math.PI * 2 + t * (0.3 + k.i * 0.05);
        tmp.set(k.p.x + Math.cos(an) * 0.03, k.p.y + Math.sin(an) * 0.03, k.p.z + 0.02);
        k.petals.set(j, tmp, k.color, k.lit * 0.9);
      }
      k.petals.done();
    }
    channelP.pts.visible = !locator;
    for (let j = 0; j < CN; j++) {
      const f = j / (CN - 1);
      channel.getPoint(f, tmp);
      const ci = Math.min(6, Math.floor(f * 6.999));
      const on = clamp01(level - f * 6.2);
      channelP.set(j, tmp, chakras[ci].color, 0.08 + 0.7 * on * (0.75 + 0.25 * Math.sin(t * 6 - f * 12)));
    }
    channelP.done();

    heatGlow.visible = state.mode !== "hormone";
    if (state.mode !== "hormone" && (layers.agni.obj.visible || layers.stomach.obj.visible)) {
      const d = doshaW(state.dosha);
      const c = agniMix.setRGB(cV.r * d.v + cP.r * d.p + cK.r * d.k, cV.g * d.v + cP.g * d.p + cK.g * d.k, cV.b * d.v + cP.b * d.p + cK.b * d.k);
      const speed = 0.06 + 0.32 * (0.55 * d.v + 0.92 * d.p + 0.28 * d.k);
      const heat = 0.35 * d.v + 0.95 * d.p + 0.25 * d.k;
      for (let i = 0; i < AN; i++) {
        const q = ap[i];
        const surge = 1 + d.v * 0.9 * Math.sin(t * 3.7 + q.seed * 10);
        if (q.heat) {
          q.s = (q.s + dt * (0.15 + 0.4 * heat)) % 1;
          tmp.copy(heatGlow.position).add(V(q.off.x * agniSpread * 2, q.s * 0.2, q.off.z * agniSpread * 2));
          agniP.set(i, tmp, heatCol, Math.max(0, heat - 0.3) * Math.sin(Math.PI * q.s) * 0.9);
        } else {
          q.s = (q.s + dt * speed * surge * 0.5) % 1;
          stomachCurve.getPoint(q.s, tmp);
          tmp.addScaledVector(q.off, agniSpread);
          if (d.v > 0.05) tmp.addScaledVector(V(rand() - 0.5, rand() - 0.5, rand() - 0.5), 0.008 * d.v);
          agniP.set(i, tmp, c, 0.55 + 0.45 * Math.sin(t * 3 + q.seed * 20));
        }
      }
      agniP.done();
      heatGlow.material.color.copy(c);
      heatGlow.scale.setScalar(0.12 + 0.2 * heat + 0.02 * Math.sin(t * 5));
      stomachMat.emissive.copy(c);
      stomachMat.emissiveIntensity = 0.15 + 0.6 * heat;
    }

    if (layers.vayus.obj.visible) {
      for (let i = 0; i < vp.length; i++) {
        const q = vp[i];
        const u = (t * (0.18 + 0.05 * q.kind) + q.seed) % 1;
        let a = Math.sin(Math.PI * u);
        if (q.kind === 0) tmp.copy(A.heart).addScaledVector(q.dir, 0.24 * (1 - ease(u)));
        else if (q.kind === 1) q.down.getPoint(u, tmp).add(q.j);
        else if (q.kind === 2) {
          const r = 0.1 * (1 - u) + 0.015, an = q.seed * 20 + t * 2.2;
          tmp.set(A.navel.x + Math.cos(an) * r, A.navel.y + 0.02 + Math.sin(an * 2) * 0.006, A.navel.z - 0.01 + Math.sin(an) * r * 0.75);
        } else if (q.kind === 3) {
          const an = q.seed * 20 + t * 3, r = 0.03 * (1 - u) + 0.008;
          tmp.set(Math.cos(an) * r, A.heart.y - 0.02 + u * (A.crown.y + 0.07 - A.heart.y), A.heart.z - 0.01 + Math.sin(an) * r);
        } else tmp.copy(A.heart).lerp(q.end, ease(u)).add(q.j);
        a *= 2.2;
        if (state.vayuFocus >= 0) a *= q.kind === state.vayuFocus ? 1.3 : 0.1;
        vayuP.set(i, tmp, vayuCol[q.kind], a);
      }
      vayuP.done();
    }

    senseG.visible = state.mode === "kosha";
    if (state.mode === "hormone") {
      endo.animate(t, dt, state.hormone);
      const fx = state.hormone?.fx || {}, fl = fx.flush || 0;
      skin.material.emissive.set(fl >= 0 ? 0xff3b2f : 0x4a6dff);
      skin.material.emissiveIntensity = Math.abs(fl) * (fl >= 0 ? 0.45 : 0.3);
    } else if (skin.material.emissiveIntensity) skin.material.emissiveIntensity = 0;
    if (layers.pulses.obj.visible) {
      for (let k = 0; k < 16; k++) {
        const p = paths[k];
        for (let j = 0; j < PPN; j++) {
          if (!p) {
            pulseP.set(k * PPN + j, tmp.set(0, -9, 0), inCol, 0);
            continue;
          }
          const focus = !state.senseFocus || state.senseFocus === p.key ? 1 : 0.1;
          const u = (t * 0.3 + j / PPN + k * 0.13) % 1;
          p.c.getPoint(u, tmp);
          pulseP.set(k * PPN + j, tmp, pulseCol[p.key], (0.9 + 1.3 * Math.sin(Math.PI * u)) * focus);
        }
      }
      pulseP.done();
      limbicGlow.scale.setScalar(0.08 + 0.025 * Math.sin(t * 3));
    }

    if (layers.intellect.obj.visible) {
      for (let j = 0; j < HN; j++) {
        const an = (j / HN) * Math.PI * 2 + t * 0.4;
        tmp.set(Math.cos(an) * 0.16, A.crown.y + 0.085 + Math.sin(an * 3 + t) * 0.008, Math.sin(an) * 0.16);
        haloP.set(j, tmp, haloCol, 0.9 + 0.7 * Math.sin(an * 6 + t * 2));
      }
      haloP.done();
      fore.scale.setScalar(0.17 + 0.025 * Math.sin(t * 1.5));
    }

    if (layers.aura.obj.visible) {
      for (let j = 0; j < RN; j++) {
        const q = rp[j];
        q.y = (q.y + q.sp * dt) % 1.95;
        tmp.set(Math.cos(q.a + q.y) * q.r, q.y, Math.sin(q.a + q.y) * q.r * 0.7);
        riseP.set(j, tmp, riseCol, 0.75 + 0.5 * Math.sin(t * 2 + q.tw));
      }
      riseP.done();
      auraHeart.scale.setScalar(0.4 + 0.08 * Math.sin(t * 1.2));
    }
  }

  // ---------- picking (Learn: real structures; Chakra Locator: the body) ----------
  const ray = new THREE.Raycaster();
  let highlighted = null;
  function pick(clientX, clientY, { body = false } = {}) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
    const objs = body ? (realSkin.length ? realSkin : [skin])
      : realMeshes.filter((x) => (layers[x.layer]?.cur || 0) > (x.layer === "skin" ? 0.6 : 0.15) && x.mesh.visible).map((x) => x.mesh);
    if (body) skinG.updateMatrixWorld();
    const hit = ray.intersectObjects(objs, false)[0];
    if (!hit) return null;
    return { point: hit.point.clone(), mesh: hit.object, info: hit.object.userData.ayush || null };
  }
  function highlight(mesh) {
    if (highlighted?.material?.emissive) highlighted.material.emissive.copy(highlighted.userData.emissive0), (highlighted.material.emissiveIntensity = highlighted.userData.ei0);
    highlighted = mesh || null;
    if (mesh?.material?.emissive) {
      mesh.userData.emissive0 = mesh.material.emissive.clone();
      mesh.userData.ei0 = mesh.material.emissiveIntensity;
      mesh.material.emissive.set(0x26bbff);
      mesh.material.emissiveIntensity = 0.6;
    }
  }

  // ---------- camera ----------
  const VIEWS = {
    pranayama: { pos: [0.75, 1.55, 1.45], target: [0, 1.42, 0] },
    locator: { pos: [0, 1.32, 2.55], target: [0, 1.32, 0] },
    dosha: { pos: [1.3, 1.2, 3.15], target: [0, 0.92, 0] },
    kosha0: { pos: [1.25, 1.25, 3.0], target: [0, 0.92, 0] },
    kosha1: { pos: [0.75, 1.42, 1.6], target: [0, 1.25, 0] },
    kosha2: { pos: [0.45, 1.66, 0.95], target: [0, 1.58, 0] },
    kosha3: { pos: [0.45, 1.75, 1.15], target: [0, 1.66, 0] },
    kosha4: { pos: [1.3, 1.25, 3.1], target: [0, 0.95, 0] },
    "h-glucose": { pos: [0.75, 1.3, 1.3], target: [0, 1.08, 0] },
    "h-thyroid": { pos: [0.85, 1.5, 1.75], target: [0, 1.32, 0] },
    "h-calcium": { pos: [1.1, 1.25, 2.3], target: [0, 1.05, 0] },
    "h-stress": { pos: [0.9, 1.45, 1.9], target: [0, 1.3, 0] },
    "h-thermo": { pos: [1.3, 1.25, 3.0], target: [0, 0.95, 0] },
    "h-digestion": { pos: [0.75, 1.38, 1.45], target: [0, 1.28, 0] },
  };
  function view(name) {
    const v = VIEWS[name];
    if (v) camGoal = { pos: V(...v.pos), target: V(...v.target) };
  }
  function moveCamera(dt) {
    if (!camGoal) return;
    const k = 1 - Math.exp(-dt * 3);
    camera.position.lerp(camGoal.pos, k);
    controls.target.lerp(camGoal.target, k);
    if (camera.position.distanceTo(camGoal.pos) < 0.002) camGoal = null;
  }

  // ---------- loop ----------
  const ro = new ResizeObserver(() => {
    const el = canvas.parentElement;
    const wpx = el.clientWidth, hpx = el.clientHeight;
    if (!wpx || !hpx) return;
    renderer.setSize(wpx, hpx, false);
    camera.aspect = wpx / hpx;
    camera.updateProjectionMatrix();
  });
  ro.observe(canvas.parentElement);
  const clock = new THREE.Clock();
  let raf = 0, t = 0;
  const api = {
    state,
    chakras,
    anchors: A,
    onFrame: null,
    setMode(m) {
      state.mode = m;
      view(m === "kosha" ? "kosha" + Math.round(state.kosha) : m);
    },
    view,
    // Hormone Control Simulator: which simulation is on (organs, flows) and extra layers to show
    setHormone(def, extraLayers = {}) {
      endo.setSim(def);
      state.hormoneLayers = extraLayers;
      if (def) view("h-" + def.key);
    },
    // screen position (CSS px inside the canvas) of an organ, or null when behind the camera
    screenOf(organ) {
      const p = endo.point(organ);
      if (!p) return null;
      const v = p.clone().project(camera);
      if (v.z > 1) return null;
      const r = canvas.getBoundingClientRect();
      return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
    },
    useReal,
    setAnchors,
    pick,
    highlight,
    setMarker(p) {
      marker.visible = !!p;
      if (p) marker.position.copy(p);
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
    },
  };
  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, clock.getDelta());
    if (api.paused) return; // stage hidden (Learn tab, games hub)
    t += dt;
    api.onFrame?.(dt, t);
    animate(t, dt);
    applyLayers(dt);
    moveCamera(dt);
    controls.update();
    renderer.render(scene, camera);
  }
  view("pranayama");
  frame();
  return api;
}
