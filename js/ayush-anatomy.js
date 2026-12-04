// Real anatomy for the AYUSH page.
// Finds the structures the AYUSH scenes need (lungs, diaphragm, ribs, spine, stomach, brain, senses...)
// by name in anatomy_structures, loads their system models from Storage (shared model cache), lines
// them up with the AYUSH figure (feet at y = 0, about 1.75 m tall, facing +z) and returns the meshes
// plus anchor points (where the chakras, airway, organs are) for js/ayush-scene.js.
// Anything that is not found keeps the built-in stand-in shape.
import * as THREE from "three";
import { loadSystems, loadAllStructures, getModelUrl, boneColor, muscleColor } from "./anatomy.js";
import { loadModelCopy } from "./three-viewer.js";
import { splitSide } from "./anatomy-content.js";

const NOT_ORGAN = /artery|arteries|vein|venous|nerve|plexus|ganglion|lymph|ligament|fascia|tendon|branch|vessel|sinus\b/;

// role -> test on the lower-case name (side words removed). Order matters: first match wins.
export const ROLES = [
  { key: "diaphragm", label: "Diaphragm", test: (n) => /diaphragm/.test(n) && !/pelvic|urogenital|sellae|oral|sell/.test(n) && !NOT_ORGAN.test(n) },
  { key: "ribs", label: "Rib cage", test: (n) => /\bribs?\b|costal cartilage|\bcosta\b|sternum|manubrium|xiphoid|body of sternum/.test(n) && !/muscle|levator|intercostal|ligament|membrane|artery|vein|nerve|groove/.test(n) },
  { key: "vertebrae", label: "Vertebral column", test: (n) => /vertebra|\batlas\b|\baxis\b|sacrum|coccyx|^[ctl]\d{1,2}\b|\b[ctl]\d{1,2} vertebra/.test(n) && !/ligament|disc|artery|vein|nerve|muscle|membrane|joint/.test(n) },
  { key: "skull", label: "Skull", test: (n) => /^skull$|cranium|calvaria|(frontal|parietal|occipital|temporal|sphenoid) bone/.test(n) },
  { key: "lungs", label: "Lungs", test: (n) => /\blungs?\b|lobe of (the )?(left |right )?lung|(upper|middle|lower|superior|inferior) lobe/.test(n) && !NOT_ORGAN.test(n) && !/pleura|brain|cerebr/.test(n) },
  { key: "airway", label: "Trachea and bronchi", test: (n) => /trachea|main bronch|principal bronch|\bbronch(us|i)\b|larynx/.test(n) && !NOT_ORGAN.test(n) && !/muscle|bronchiol/.test(n) },
  { key: "heart", label: "Heart", test: (n) => /^(human |whole |the )?heart\b/.test(n) && !NOT_ORGAN.test(n) },
  { key: "stomach", label: "Stomach", test: (n) => /stomach|\bgaster\b|fundus of stomach|pyloru|cardia of/.test(n) && !NOT_ORGAN.test(n) && !/muscle/.test(n) },
  // endocrine glands and organs for the Hormone Control Simulator (parathyroid before thyroid: "parathyroid gland" contains "thyroid gland")
  { key: "parathyroid", label: "Parathyroid glands", test: (n) => /parathyroid/.test(n) && !NOT_ORGAN.test(n) },
  { key: "thyroid", label: "Thyroid gland", test: (n) => /thyroid gland|lobe of (the )?thyroid|thyroid lobe|isthmus of (the )?thyroid|^thyroid$/.test(n) && !/cartilage/.test(n) && !NOT_ORGAN.test(n) },
  { key: "pituitary", label: "Pituitary gland", test: (n) => /pituitary|hypophysis/.test(n) && !/fossa|stalk of|infundibul/.test(n) && !NOT_ORGAN.test(n) },
  { key: "adrenal", label: "Adrenal glands", test: (n) => /adrenal|suprarenal gland|^suprarenal/.test(n) && !NOT_ORGAN.test(n) },
  { key: "kidney", label: "Kidneys", test: (n) => /\bkidneys?\b|renal (cortex|medulla|pyramid|capsule|lobe|papilla)/.test(n) && !NOT_ORGAN.test(n) && !/fascia|fat/.test(n) },
  { key: "pancreas", label: "Pancreas", test: (n) => /pancrea/.test(n) && !/duct|juice/.test(n) && !NOT_ORGAN.test(n) },
  { key: "liver", label: "Liver", test: (n) => /\bliver\b|lobe of (the )?liver|hepatic lobe/.test(n) && !/ligament|bile|duct/.test(n) && !NOT_ORGAN.test(n) },
  { key: "gallbladder", label: "Gallbladder", test: (n) => /gall ?bladder/.test(n) && !/duct/.test(n) && !NOT_ORGAN.test(n) },
  { key: "intestine", label: "Small intestine", test: (n) => /duodenum|duodenal bulb|small intestine|jejunum|\bileum\b/.test(n) && !/muscle|suspensory|papilla|fold|flexure/.test(n) && !NOT_ORGAN.test(n) },
  { key: "salivary", label: "Salivary glands", test: (n) => /parotid gland|submandibular gland|sublingual gland|salivary gland|^parotid$/.test(n) && !/duct/.test(n) && !NOT_ORGAN.test(n) },
  { key: "thalamus", label: "Thalamus", test: (n) => /\bthalamus\b/.test(n) && !/hypo|epi|sub/.test(n) },
  { key: "limbic", label: "Limbic system", test: (n) => /amygdal|hippocamp|cingulate gyrus|limbic/.test(n) },
  { key: "brain", label: "Brain", test: (n) => /\bbrain\b|cerebr(um|al hemisphere)|cerebellum|brain ?stem|\bpons\b|medulla oblongata|midbrain|hypothalamus|corpus callosum|(frontal|parietal|temporal|occipital) lobe/.test(n) && !NOT_ORGAN.test(n) },
  { key: "spinalCord", label: "Spinal cord", test: (n) => /spinal cord/.test(n) && !NOT_ORGAN.test(n) },
  { key: "eye", label: "Eyes", test: (n) => /eyeball|bulb of (the )?eye|^eye$|globe of (the )?eye/.test(n) },
  { key: "ear", label: "Ears", test: (n) => /cochlea|tympanic membrane|auricle|\bpinna\b|external ear|inner ear|^ear$/.test(n) && !NOT_ORGAN.test(n) },
  { key: "nose", label: "Nose", test: (n) => /nasal cavity|external nose|^nose$|olfactory bulb/.test(n) && !/artery|vein|nerve$/.test(n) },
  { key: "tongue", label: "Tongue", test: (n) => /tongue/.test(n) && !/artery|vein|nerve/.test(n) },
];
// Whole systems, shown as layers (Annamaya)
const isSkeleton = (s) => /skelet|bone|osteo/i.test(s);
const isMuscular = (s) => /muscul|muscle/i.test(s);
const isSkin = (s) => /integument|skin|derm/i.test(s);
// Integumentary parts left out of the AYUSH body (the node or any parent group is named like this)
const SKIN_LEFT_OUT = /pelvi|perine/i;
const leftOut = (o) => {
  for (let p = o; p; p = p.parent) if (SKIN_LEFT_OUT.test(p.userData?.name || p.name || "")) return true;
  return false;
};

// Systems that usually hold a role, by system name. Used when no database row names the structure,
// so the model file is searched by its own node names instead.
const SYS_HINT = {
  lungs: /respir/i, airway: /respir/i, diaphragm: /respir|muscul/i, heart: /cardio|circulat|heart/i,
  stomach: /digest|alimentary|gastro/i, liver: /digest|alimentary|gastro|hepat/i, pancreas: /digest|alimentary|endocrin/i,
  gallbladder: /digest|alimentary|biliar/i, intestine: /digest|alimentary|gastro/i, salivary: /digest|alimentary/i,
  thyroid: /endocrin|gland/i, parathyroid: /endocrin|gland/i, pituitary: /endocrin|gland|nerv/i, adrenal: /endocrin|gland/i,
  kidney: /urin|renal|excret/i, brain: /nerv|neuro/i, thalamus: /nerv|neuro/i, limbic: /nerv|neuro/i, spinalCord: /nerv|neuro/i,
  eye: /nerv|neuro|sense|sensory/i, ear: /nerv|neuro|sense|sensory/i, nose: /nerv|neuro|sense|sensory|respir/i, tongue: /digest|sense|sensory|muscul/i,
};
// "Left_Kidney.001" -> { n: "kidney", side: "left" }
function cleanNodeName(raw) {
  const { base, side } = splitSide(String(raw || "").replace(/\.\d+$/, "").replace(/[-_]+/g, " "));
  return { n: base.toLowerCase().replace(/\s+/g, " ").trim(), side };
}
// Role of a structure name. In the cardiovascular system the heart is often split into chambers and valves
// ("Left ventricle"), and "auricle" means the heart's, not the ear's.
const isCardio = (s) => /cardi|circulat|heart|vascular/i.test(s || "");
const HEART_PART = /ventricle|\batri(um|a)\b|auricle|myocardi|endocardi|epicardi|interventricular septum|interatrial septum|papillary muscle|chordae|(mitral|bicuspid|tricuspid|aortic|pulmonary|atrioventricular) valve|apex of (the )?heart/;
function roleOfName(n, system) {
  if (isCardio(system) && HEART_PART.test(n) && !NOT_ORGAN.test(n)) return "heart";
  return ROLES.find((x) => x.test(n))?.key || null;
}

// Which roles each AYUSH scene needs
export const NEEDS = {
  pranayama: ["skeleton", "ribs", "vertebrae", "skull", "lungs", "airway", "diaphragm", "eye"],
  // X-ray slider in the 3D explorers: muscle, bone and the organs (whole brain included)
  xray: ["skeleton", "muscles", "skin", "lungs", "airway", "diaphragm", "stomach", "brain", "thalamus", "limbic", "spinalCord"],
  // Hormone Control Simulator: glands, the organs they act on, and the skin (sweat)
  hormone: ["skeleton", "muscles", "skin", "vertebrae", "skull", "lungs", "liver", "stomach", "pancreas", "gallbladder", "intestine", "kidney", "adrenal", "thyroid", "parathyroid", "pituitary", "salivary", "brain", "thalamus"],
  kosha: ["skeleton", "muscles", "ribs", "vertebrae", "skull", "lungs", "airway", "diaphragm", "stomach", "brain", "thalamus", "limbic", "spinalCord", "eye", "ear", "nose", "tongue"],
};

// Roughly where each organ sits on the AYUSH figure. Used only to check a model landed in the body,
// and to place a model that was exported in a different frame from the skeleton.
const EXPECT = {
  lungs: { c: [0, 1.29, 0], h: 0.27 },
  stomach: { c: [0.035, 1.12, 0.015], h: 0.13 },
  brain: { c: [0, 1.668, -0.005], h: 0.15 },
  heart: { c: [0.015, 1.28, 0.03], h: 0.12 },
  diaphragm: { c: [0, 1.17, 0], h: 0.16 },
  airway: { c: [0, 1.45, 0.015], h: 0.2 },
  liver: { c: [-0.05, 1.15, 0.02], h: 0.15 },
  pancreas: { c: [0.02, 1.09, 0], h: 0.05 },
  kidney: { c: [0, 1.06, -0.05], h: 0.11 },
  thyroid: { c: [0, 1.47, 0.035], h: 0.05 },
};
// Loose check: the organ is inside the body at about the right height and size.
// (Models of one atlas share the skeleton's frame, as on the Learn page, so this normally passes.)
const plausible = (role, box) => {
  const e = EXPECT[role];
  if (!e || box.isEmpty()) return true;
  const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).y;
  return Math.abs(c.y - e.c[1]) < 0.35 && Math.abs(c.x) < 0.3 && Math.abs(c.z) < 0.35 && h > e.h * 0.25 && h < e.h * 5;
};
// Whole system lies inside a human-sized box standing on the floor
const saneSystem = (root) => {
  const b = new THREE.Box3().setFromObject(root);
  if (b.isEmpty()) return true;
  const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
  return b.min.y > -0.25 && b.max.y < 2.15 && sz.y > 0.01 && sz.y < 2.2 && Math.abs(c.x) < 0.45 && Math.abs(c.z) < 0.45;
};

const boxOf = (meshes) => {
  const b = new THREE.Box3();
  meshes.forEach((m) => b.expandByObject(m));
  return b;
};
const center = (meshes) => boxOf(meshes).getCenter(new THREE.Vector3());

// "Thoracic vertebra 5", "T5", "5th thoracic vertebra", "Atlas" -> "T5" / "C1"
function vertebraLevel(n) {
  if (/\batlas\b/.test(n)) return "C1";
  if (/\baxis\b/.test(n)) return "C2";
  let m = n.match(/\b([ctl])\s?(\d{1,2})\b/);
  if (m) return m[1].toUpperCase() + m[2];
  m = n.match(/(cervical|thoracic|lumbar)\s+vertebra\s*(\d{1,2})/) || n.match(/(\d{1,2})(?:st|nd|rd|th)?\s+(cervical|thoracic|lumbar)/);
  if (!m) return null;
  const [kind, num] = /\d/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]];
  return { cervical: "C", thoracic: "T", lumbar: "L" }[kind] + num;
}

// api: optional overrides of the data/model functions (used by tests)
export function createAnatomySource({ onStatus = () => {}, api = {} } = {}) {
  const L = { loadSystems, loadAllStructures, getModelUrl, loadModelCopy, ...api };
  let rowsP = null;
  const systems = new Map(); // system id -> { name, path, root, map, loaded: Promise }
  const claimed = new Set(); // meshes already given to a role
  const parts = {}; // role -> meshes
  let frame = null; // Matrix4: model space -> figure space (from the skeleton)

  async function rows() {
    if (!rowsP)
      rowsP = Promise.all([L.loadSystems(), L.loadAllStructures()]).then(([sys, all]) => {
        const sysName = new Map(sys.map((s) => [s.id, s.name]));
        const pathOf = new Map();
        for (const r of all) if (r.model_file_path && !pathOf.has(r.system_id)) pathOf.set(r.system_id, r.model_file_path);
        for (const s of sys) if (pathOf.has(s.id)) systems.set(s.id, { id: s.id, name: s.name, path: pathOf.get(s.id), root: null, loaded: null });
        const list = all
          .filter((r) => r.model_object_id && systems.has(r.system_id))
          .map((r) => {
            const { base, side } = splitSide(r.name);
            const n = base.toLowerCase();
            const role = roleOfName(n, sysName.get(r.system_id));
            return { ...r, n, side, role, system: sysName.get(r.system_id) || "" };
          });
        return list;
      });
    return rowsP;
  }

  function loadSystem(id) {
    const s = systems.get(id);
    if (!s.loaded)
      s.loaded = L.loadModelCopy(L.getModelUrl(s.path)).then((root) => {
        s.root = root;
        s.map = new Map();
        root.traverse((o) => {
          const n = o.userData.name || o.name;
          if (n && !s.map.has(n)) s.map.set(n, o);
        });
        // same tissue colours as the Learn page
        const colorFor = isSkeleton(s.name) ? boneColor : isMuscular(s.name) ? muscleColor : null;
        if (colorFor)
          root.traverse((o) => {
            if (o.isMesh) {
              const c = colorFor(o.userData.name || o.name || "");
              if (c) o.material.color.set(c);
              if ("metalness" in o.material) o.material.metalness = 0;
            }
          });
        return s;
      });
    return s.loaded;
  }

  const meshesOf = (s, r) => {
    const node = s.map.get(r.model_object_id);
    const out = [];
    node?.traverse((o) => {
      if (o.isMesh && !claimed.has(o)) {
        o.userData.ayush = { row: r, system: s.name };
        out.push(o);
      }
    });
    return out;
  };

  // Rotation (up axis + facing) and scale/offset that put the skeleton on the figure.
  function skeletonFrame(s, list) {
    const root = s.root;
    root.updateMatrixWorld(true);
    const rot = new THREE.Matrix4();
    let box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    if (size.z > size.y * 1.2 && size.z >= size.x) rot.makeRotationX(-Math.PI / 2); // exported Z-up
    const apply = (m) => {
      root.matrixAutoUpdate = false;
      root.matrix.copy(m);
      root.updateMatrixWorld(true);
    };
    apply(rot);
    // facing: the sternum is in front of the spine
    const pick = (role) => list.filter((r) => r.system_id === s.id && r.role === role).flatMap((r) => meshesOf(s, r));
    const sternum = pick("ribs").filter((m) => /stern|manubri|xiphoid/.test(m.userData.ayush.row.n));
    const spine = pick("vertebrae");
    if (sternum.length && spine.length && center(sternum).z < center(spine).z)
      rot.premultiply(new THREE.Matrix4().makeRotationY(Math.PI)), apply(rot);
    box = new THREE.Box3().setFromObject(root);
    const h = box.getSize(new THREE.Vector3()).y || 1;
    const sc = 1.74 / h;
    const c = box.getCenter(new THREE.Vector3());
    const spineZ = spine.length ? center(spine).z : c.z;
    const m = new THREE.Matrix4()
      .makeTranslation(-c.x * sc, -box.min.y * sc, -0.06 - spineZ * sc)
      .multiply(new THREE.Matrix4().makeScale(sc, sc, sc))
      .multiply(rot);
    return m;
  }
  // Fallback 1: same units and rotation as the skeleton, only the origin differs -> move the anchor organ into place.
  function shiftFrame(s, meshes, role) {
    place(s, frame);
    const c = boxOf(meshes).getCenter(new THREE.Vector3()), e = EXPECT[role];
    return new THREE.Matrix4().makeTranslation(e.c[0] - c.x, e.c[1] - c.y, e.c[2] - c.z).multiply(frame);
  }
  // Fallback 2: different units too -> fit the anchor organ's size and position.
  function fitFrame(s, meshes, role) {
    const root = s.root;
    const base = frame ? new THREE.Matrix4().extractRotation(frame) : new THREE.Matrix4();
    root.matrixAutoUpdate = false;
    root.matrix.copy(base);
    root.updateMatrixWorld(true);
    const b = boxOf(meshes), e = EXPECT[role];
    const sc = e.h / (b.getSize(new THREE.Vector3()).y || 1);
    const c = b.getCenter(new THREE.Vector3());
    return new THREE.Matrix4()
      .makeTranslation(e.c[0] - c.x * sc, e.c[1] - c.y * sc, e.c[2] - c.z * sc)
      .multiply(new THREE.Matrix4().makeScale(sc, sc, sc))
      .multiply(base);
  }
  const place = (s, m) => {
    s.root.matrixAutoUpdate = false;
    s.root.matrix.copy(m);
    s.root.updateMatrixWorld(true);
    s.placed = true;
  };

  // Loads and lines up what a scene needs. Resolves { parts, anchors, report }.
  async function load(scene) {
    const want = new Set(NEEDS[scene] || []);
    const list = await rows();
    const sysFor = (role) =>
      role === "skeleton" ? [...systems].filter(([, s]) => isSkeleton(s.name)).map(([id]) => id)
      : role === "muscles" ? [...systems].filter(([, s]) => isMuscular(s.name)).map(([id]) => id)
      : role === "skin" ? [...systems].filter(([, s]) => isSkin(s.name)).map(([id]) => id)
      : (() => {
          const byRow = [...new Set(list.filter((r) => r.role === role && !isSkin(r.system)).map((r) => r.system_id))];
          // no row names it: try the systems that usually hold it (their files are searched by node name)
          return byRow.length || !SYS_HINT[role] ? byRow : [...systems].filter(([, s]) => SYS_HINT[role].test(s.name) && !isSkin(s.name)).map(([id]) => id);
        })();
    const ids = new Set([...want].flatMap(sysFor));
    // the skeleton gives the shared frame, so it always comes first
    const skelId = [...systems].find(([, s]) => isSkeleton(s.name))?.[0];
    if (skelId) ids.add(skelId);
    if (!ids.size) return { parts, anchors: {}, report: report(list) };
    onStatus(`Loading real anatomy: ${[...ids].map((id) => systems.get(id).name).join(", ")}...`);
    const loaded = await Promise.allSettled([...ids].map(loadSystem));
    const failed = loaded.filter((x) => x.status === "rejected");
    if (failed.length) console.warn("[ayush] some anatomy models failed to load", failed.map((f) => f.reason));

    const skel = skelId && systems.get(skelId);
    if (skel?.root && !skel.placed) place(skel, (frame = skeletonFrame(skel, list)));

    for (const id of ids) {
      const s = systems.get(id);
      if (!s.root) continue;
      if (!s.placed) {
        // 1) the skeleton's frame (the normal case: all systems of one atlas share it)
        place(s, frame || new THREE.Matrix4());
        const roles = [...new Set(list.filter((r) => r.system_id === id && EXPECT[r.role]).map((r) => r.role))];
        const anchorRole = roles.find((r) => want.has(r)) || roles[0];
        const ms = anchorRole ? list.filter((r) => r.system_id === id && r.role === anchorRole).flatMap((r) => meshesOf(s, r)) : [];
        const ok = () => saneSystem(s.root) && (!ms.length || plausible(anchorRole, boxOf(ms)));
        if (ms.length && (!frame || !ok())) {
          // 2) same scale, different origin; 3) different units as well
          if (frame) place(s, shiftFrame(s, ms, anchorRole));
          if (!frame || !ok()) place(s, fitFrame(s, ms, anchorRole));
          console.info(`[ayush] ${s.name}: model is not in the skeleton's frame; fitted by its ${anchorRole}`);
        } else if (!ms.length && frame && !saneSystem(s.root)) {
          // a whole-body system (e.g. skin) in another frame: stand it on the floor at the skeleton's height
          const b = new THREE.Box3().setFromObject(s.root), sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
          const k = 1.76 / (sz.y || 1);
          place(s, new THREE.Matrix4().makeTranslation(-c.x * k, -b.min.y * k, -c.z * k).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(s.root.matrix.clone()));
          console.info(`[ayush] ${s.name}: model is not in the skeleton's frame; fitted to the body height`);
        }
      }
      // hand out meshes to every role in this system (once), then the rest of the skeleton / muscles
      if (s.sorted) continue;
      s.sorted = true;
      // the skin stays whole (no ear/nose pieces taken out of it)
      for (const r of list.filter((x) => x.system_id === id && x.role && !isSkin(s.name))) {
        const ms = meshesOf(s, r);
        ms.forEach((m) => claimed.add(m));
        (parts[r.role] ||= []).push(...ms);
      }
      // then the model file itself: meshes whose own node name (or the nearest named group above them)
      // is a known structure, e.g. a "Pancreas" node that has no database row
      if (!isSkin(s.name)) {
        let found = 0;
        s.root.traverse((o) => {
          if (!o.isMesh || claimed.has(o)) return;
          const own = cleanNodeName(o.userData.name || o.name);
          if (NOT_ORGAN.test(own.n)) return;
          for (let p = o, depth = 0; p && p !== s.root && depth < 4; p = p.parent, depth++) {
            const c = cleanNodeName(p.userData.name || p.name);
            const role = c.n && roleOfName(c.n, s.name);
            if (!role) continue;
            o.userData.ayush = { row: { name: p.userData.name || p.name, n: c.n, side: own.side || c.side, role }, system: s.name };
            claimed.add(o);
            (parts[role] ||= []).push(o);
            found++;
            break;
          }
        });
        if (found) console.info(`[ayush] ${s.name}: ${found} parts recognised by their names in the model file`);
      }
      const rest = (key) => {
        const ms = [];
        s.root.traverse((o) => {
          if (o.isMesh && !claimed.has(o) && key === "skin" && leftOut(o)) {
            claimed.add(o);
            o.visible = false;
            return;
          }
          if (o.isMesh && !claimed.has(o)) {
            const n = o.userData.name || o.name;
            o.userData.ayush ||= { row: list.find((r) => r.system_id === id && r.model_object_id === n) || { name: n, n: String(n).toLowerCase() }, system: s.name };
            ms.push(o);
          }
        });
        ms.forEach((m) => claimed.add(m));
        (parts[key] ||= []).push(...ms);
      };
      if (isSkeleton(s.name)) rest("skeleton");
      if (isMuscular(s.name)) rest("muscles");
      if (isSkin(s.name)) rest("skin");
    }
    if (want.has("brain")) sweepBrain();
    const missing = [...want].filter((r) => !["skeleton", "muscles", "skin", "vertebrae", "skull"].includes(r) && !parts[r]?.length);
    if (missing.length) console.info(`[ayush] ${scene}: no real model found for ${missing.join(", ")} (a simple shape is shown instead)`);
    onStatus("");
    return { parts, anchors: anchors(), report: report(list) };
  }

  // Brain models list many parts under names the roles miss (gyri, nuclei, ventricles...). Take every
  // unclaimed mesh of the brain's own system that sits inside the skull, so the whole brain shows.
  const NOT_BRAIN = /nerve|ganglion|mater|mening|arachnoid|falx|tentorium|sinus|vessel|arter|vein|retina|optic|eye|ear|nose|nasal|tongue|olfactory|cord|spinal|plexus/;
  function sweepBrain() {
    const seed = [...(parts.brain || []), ...(parts.thalamus || []), ...(parts.limbic || [])];
    const skull = parts.skull?.length ? parts.skull : null;
    if (!seed.length || !skull) return;
    const hb = boxOf(skull);
    const cut = hb.min.y + (hb.max.y - hb.min.y) * 0.3; // above the jaw
    for (const name of new Set(seed.map((m) => m.userData.ayush?.system))) {
      const s = [...systems.values()].find((x) => x.name === name);
      if (!s?.root || s.brainSwept) continue;
      s.brainSwept = true;
      const extra = [];
      s.root.traverse((o) => {
        if (!o.isMesh || claimed.has(o)) return;
        const n = String(o.userData.name || o.name || "").toLowerCase();
        if (NOT_BRAIN.test(n)) return;
        const c = boxOf([o]).getCenter(new THREE.Vector3());
        if (!hb.containsPoint(c) || c.y < cut) return;
        o.userData.ayush ||= { row: { name: o.userData.name || o.name, n }, system: s.name };
        extra.push(o);
      });
      extra.forEach((m) => claimed.add(m));
      (parts.brain ||= []).push(...extra);
      if (extra.length) console.info(`[ayush] brain: ${extra.length} more parts of ${s.name} inside the skull`);
    }
  }

  function report(list) {
    const out = {};
    for (const r of ROLES) out[r.key] = { label: r.label, inDb: list.some((x) => x.role === r.key), count: parts[r.key]?.length || 0 };
    out.skeleton = { label: "Whole skeleton", inDb: [...systems.values()].some((s) => isSkeleton(s.name)), count: parts.skeleton?.length || 0 };
    out.skin = { label: "Skin (Integumentary)", inDb: [...systems.values()].some((s) => isSkin(s.name)), count: parts.skin?.length || 0 };
    out.muscles = { label: "Muscles", inDb: [...systems.values()].some((s) => isMuscular(s.name)), count: parts.muscles?.length || 0 };
    return out;
  }

  // Anchor points in figure space, from whatever real parts are loaded.
  function anchors() {
    const a = {};
    const P = parts;
    const body = bodyLandmarks();
    const nameOf = (m) => m.userData.ayush?.row?.n || "";
    const bySide = (ms, side) =>
      ms.filter((m) => {
        const sd = m.userData.ayush?.row?.side;
        const x = center([m]).x;
        return sd ? sd === side : side === "left" ? x > 0 : x <= 0;
      });
    // glands and organs of the Hormone Control Simulator: centre of each (one point per side when paired)
    const gl = {};
    for (const role of ["pituitary", "thyroid", "pancreas", "liver", "gallbladder", "stomach"]) if (P[role]?.length) gl[role] = [center(P[role])];
    if (P.intestine?.length) {
      const duo = P.intestine.filter((m) => /duoden/.test(nameOf(m)));
      gl.intestine = [center(duo.length ? duo : P.intestine)];
    }
    for (const role of ["adrenal", "kidney", "parathyroid", "salivary"]) {
      if (!P[role]?.length) continue;
      const pts = ["left", "right"].map((sd) => bySide(P[role], sd)).filter((x) => x.length).map((x) => center(x));
      if (pts.length) gl[role] = pts;
    }
    const hyp = (P.brain || []).filter((m) => /hypothalam/.test(nameOf(m)));
    if (P.lungs?.length) {
      for (const [side, k] of [["left", "L"], ["right", "R"]]) {
        const ms = bySide(P.lungs, side);
        if (!ms.length) continue;
        const b = boxOf(ms), c = b.getCenter(new THREE.Vector3());
        a["lung" + k] = c;
        a["lungLow" + k] = new THREE.Vector3(c.x, b.min.y + (b.max.y - b.min.y) * 0.25, c.z);
      }
    }
    if (P.airway?.length) {
      const b = boxOf(P.airway.filter((m) => /trachea/.test(m.userData.ayush.row.n)).length ? P.airway.filter((m) => /trachea/.test(m.userData.ayush.row.n)) : P.airway);
      const c = b.getCenter(new THREE.Vector3());
      a.pharynx = new THREE.Vector3(c.x, b.max.y, c.z);
      a.carina = new THREE.Vector3(c.x, b.min.y, c.z);
    }
    if (P.stomach?.length) a.stomachBox = boxOf(P.stomach);
    // spine levels -> chakras
    const verts = (P.vertebrae || []).map((m) => ({ m, lvl: vertebraLevel(m.userData.ayush.row.n), n: m.userData.ayush.row.n }));
    const at = (pred) => {
      const ms = verts.filter(pred).map((v) => v.m);
      return ms.length ? center(ms) : null;
    };
    const lv = (...l) => at((v) => l.includes(v.lvl));
    const chakra = [
      at((v) => /coccyx/.test(v.n)),
      at((v) => /sacrum|sacral/.test(v.n)),
      lv("L1", "L2") || at((v) => /^L/.test(v.lvl || "")),
      lv("T4", "T5", "T6") || at((v) => /^T/.test(v.lvl || "")),
      lv("C3", "C4", "C5") || at((v) => /^C/.test(v.lvl || "")),
      null,
      null,
    ];
    if (P.skull?.length) {
      const b = boxOf(P.skull);
      const c = b.getCenter(new THREE.Vector3());
      chakra[6] = new THREE.Vector3(c.x, b.max.y - 0.005, c.z);
      a.crown = chakra[6].clone();
      a.headCenter = c;
    }
    if (P.eye?.length) {
      const L = bySide(P.eye, "left"), R = bySide(P.eye, "right");
      if (L.length) a.eyeL = center(L);
      if (R.length) a.eyeR = center(R);
      const mid = center(P.eye);
      chakra[5] = mid.clone().add(new THREE.Vector3(0, 0.015, -0.03)); // brow centre, just behind the forehead
      a.brow = chakra[5].clone();
    } else if (a.headCenter) {
      chakra[5] = a.headCenter.clone().add(new THREE.Vector3(0, 0.02, 0.04));
      a.brow = chakra[5].clone();
    }
    if (chakra.some(Boolean)) a.chakras = chakra;
    // smell: the tip of the nose (front of the external nose / nasal cavity), and the olfactory bulb above it
    const eyeMid = a.eyeL && a.eyeR ? a.eyeL.clone().add(a.eyeR).multiplyScalar(0.5) : a.eyeL || a.eyeR || null;
    const noseOut = (P.nose || []).filter((m) => !/olfactory/.test(nameOf(m)));
    const olf = (P.nose || []).filter((m) => /olfactory/.test(nameOf(m)));
    if (noseOut.length) {
      const b = boxOf(noseOut), c = b.getCenter(new THREE.Vector3());
      a.nose = new THREE.Vector3(c.x, c.y - (b.max.y - b.min.y) * 0.15, b.max.z - 0.002);
    } else if (eyeMid) a.nose = new THREE.Vector3(eyeMid.x, eyeMid.y - 0.04, eyeMid.z + 0.03);
    if (a.nose && eyeMid && a.nose.z < eyeMid.z + 0.012) a.nose.z = eyeMid.z + 0.025; // the tip is in front of the eyes
    if (olf.length) a.olfactory = center(olf);
    else if (eyeMid) a.olfactory = new THREE.Vector3(eyeMid.x, eyeMid.y + 0.008, eyeMid.z - 0.035);
    // hearing: the outer ear on the side of the head, and the cochlea inside
    const head = body?.head || (P.skull?.length ? boxOf(P.skull) : null);
    if (head || P.ear?.length) {
      for (const [side, k, sg] of [["left", "L", 1], ["right", "R", -1]]) {
        const ms = bySide(P.ear || [], side);
        const outer = ms.filter((m) => /auricle|pinna|external ear|^ear$/.test(nameOf(m)));
        const inner = ms.filter((m) => !outer.includes(m));
        let o = outer.length ? center(outer) : null, i = inner.length ? center(inner) : null;
        if (!o && !i && head && eyeMid) i = new THREE.Vector3(sg * (head.max.x - head.min.x) * 0.27, eyeMid.y - 0.025, head.getCenter(new THREE.Vector3()).z - 0.005);
        if (!o && i && head) o = new THREE.Vector3(sg > 0 ? head.max.x + 0.004 : head.min.x - 0.004, i.y, i.z);
        if (!i && o) i = new THREE.Vector3(o.x * 0.6, o.y, o.z);
        if (o) a["ear" + k] = o;
        if (i) a["earIn" + k] = i;
      }
    }
    if (P.tongue?.length) a.tongue = center(P.tongue);
    if (P.thalamus?.length) a.thalamus = center(P.thalamus);
    if (P.limbic?.length) a.limbic = center(P.limbic);
    if (P.brain?.length && !a.thalamus) a.thalamus = center(P.brain);
    if (hyp.length) gl.hypothalamus = [center(hyp)];
    else if (a.thalamus) gl.hypothalamus = [a.thalamus.clone().add(new THREE.Vector3(0, -0.018, 0.01))];
    if (!gl.pituitary && gl.hypothalamus) gl.pituitary = [gl.hypothalamus[0].clone().add(new THREE.Vector3(0, -0.015, 0.008))];
    if (P.lungs?.length) gl.lungs = ["left", "right"].map((sd) => bySide(P.lungs, sd)).filter((x) => x.length).map((x) => center(x));
    // only one side in the model: mirror it for the other
    for (const k of ["eye", "ear", "earIn"]) {
      if (a[k + "L"] && !a[k + "R"]) a[k + "R"] = a[k + "L"].clone().setX(-a[k + "L"].x);
      if (a[k + "R"] && !a[k + "L"]) a[k + "L"] = a[k + "R"].clone().setX(-a[k + "R"].x);
    }
    if (body) {
      // thigh: muscle (front) and bone (femur) targets; forearm skin
      const thigh = (k) => body["hip" + k] && body["ankle" + k] && body["hip" + k].clone().lerp(body["ankle" + k], 0.22);
      const th = ["L", "R"].map(thigh).filter(Boolean);
      if (th.length) {
        gl.bone = th;
        gl.muscles = th.map((p) => p.clone().add(new THREE.Vector3(0, 0, 0.05)));
      }
      if (body.thorax) {
        const t = body.thorax;
        gl.skin = [new THREE.Vector3(0.06, t.getCenter(new THREE.Vector3()).y, t.max.z + 0.03), new THREE.Vector3(-0.06, t.getCenter(new THREE.Vector3()).y, t.max.z + 0.03)];
      }
      a.body = body;
      for (const k of ["L", "R"]) {
        for (const j of ["hand", "wrist", "elbow", "shoulder"]) if (body[j + k]) a[j + k] = body[j + k].clone();
        if (body["ankle" + k]) a["foot" + k] = body["ankle" + k].clone().setY(0.06).setZ(body["ankle" + k].z + 0.04);
      }
    }
    // spinal cord in the neck (where the arm nerves join) and at the skull base
    const neck = lv("C6", "C7") || lv("C5", "C6", "C7", "T1");
    if (neck) a.cordNeck = neck;
    const top = lv("C1", "C2");
    if (top) a.cordTop = top;
    if (P.spinalCord?.length) {
      const b = boxOf(P.spinalCord);
      // the cord ends at the skull base; the brainstem (medulla, pons) sits just above it
      a.brainstem = b.getCenter(new THREE.Vector3()).setY(b.max.y + 0.02);
      if (a.thalamus && a.brainstem.y > a.thalamus.y - 0.03) a.brainstem.y = a.thalamus.y - 0.03;
    } else if (a.thalamus) a.brainstem = a.thalamus.clone().add(new THREE.Vector3(0, -0.045, -0.015));
    if (a.brainstem && a.cordTop && a.brainstem.y < a.cordTop.y + 0.01) a.cordTop = a.brainstem.clone().add(new THREE.Vector3(0, -0.02, -0.005));
    if (Object.keys(gl).length) a.gl = gl;
    return a;
  }

  // Joints and head box of the real skeleton, so the outer body (skin) can be fitted around it.
  function bodyLandmarks() {
    const bones = [...(parts.skeleton || []), ...(parts.skull || []), ...(parts.vertebrae || []), ...(parts.ribs || [])];
    if (bones.length < 20) return null;
    const info = bones.map((m) => {
      const b = boxOf([m]);
      return { m, b, c: b.getCenter(new THREE.Vector3()), n: m.userData.ayush?.row?.n || String(m.userData.name || m.name || "").toLowerCase() };
    });
    const all = boxOf(bones);
    const H = all.max.y - all.min.y;
    const named = (re) => info.filter((x) => re.test(x.n));
    const side = (xs, k) => xs.filter((x) => (k === "L" ? x.c.x > 0 : x.c.x <= 0)); // figure faces +z: +x is its left
    const union = (xs) => xs.reduce((b, x) => b.union(x.b), new THREE.Box3());
    const out = {};
    // head: skull + face bones; fall back to everything in the top 13% near the midline
    let head = named(/skull|cran|calvari|frontal|parietal|occipital|temporal bone|sphenoid|ethmoid|mandible|maxilla|zygomatic|nasal bone|teeth|tooth|\bmolar|incisor|canine|premolar/);
    if (head.length < 2) head = info.filter((x) => x.c.y > all.min.y + H * 0.87 && Math.abs(x.c.x) < 0.12 && !/vertebra|atlas|axis|hyoid/.test(x.n));
    if (head.length) out.head = union(head);
    for (const k of ["L", "R"]) {
      const hum = side(named(/humer/), k);
      if (hum.length) {
        const b = union(hum);
        out["shoulder" + k] = new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y - 0.025, (b.min.z + b.max.z) / 2);
        out["elbow" + k] = new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y + 0.015, (b.min.z + b.max.z) / 2);
      }
      const fore = side(named(/\bradius\b|\bulna\b/), k);
      if (fore.length) {
        const b = union(fore);
        out["wrist" + k] = new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y + 0.01, (b.min.z + b.max.z) / 2);
        const hand = side(named(/carp|metacarp|phalan.*(hand|finger|thumb)|(finger|thumb|hand).*phalan|scaphoid|lunate|triquetr|pisiform|trapezi|capitate|hamate/), k)
          .filter((x) => !/foot|\btoe|hallu/.test(x.n) && x.c.distanceTo(out["wrist" + k]) < 0.3); // toes are often named "finger of foot"
        // the palm: middle of the 2nd-4th metacarpals (a box around the whole hand is pulled forward by the thumb)
        const palm = hand.filter((x) => /metacarp/.test(x.n) && /second|third|fourth|2|3|4|ii|iv/.test(x.n));
        const hb = palm.length ? union(palm) : hand.length ? union(hand) : null;
        out["hand" + k] = hb ? hb.getCenter(new THREE.Vector3()) : out["wrist" + k].clone().add(new THREE.Vector3(0, -0.07, 0));
      }
      const fem = side(named(/femur|femoral head|thigh bone/), k);
      if (fem.length) {
        const b = union(fem);
        out["hip" + k] = new THREE.Vector3(b.max.x * (k === "L" ? 0.55 : 0.45) + b.min.x * (k === "L" ? 0.45 : 0.55), b.max.y - 0.04, (b.min.z + b.max.z) / 2);
      }
      const tib = side(named(/tibia|fibula/), k);
      if (tib.length) {
        const b = union(tib);
        out["ankle" + k] = new THREE.Vector3((b.min.x + b.max.x) / 2, Math.max(0.05, b.min.y), (b.min.z + b.max.z) / 2);
      }
    }
    const pelvis = named(/hip bone|coxal|innominate|pelvi|ilium|iliac/);
    if (pelvis.length) out.pelvis = union(pelvis);
    const thorax = named(/\bribs?\b|costa|stern|manubri/);
    if (thorax.length) out.thorax = union(thorax);
    return out;
  }

  return { load, rows };
}
