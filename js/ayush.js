// AYUSH page: two tabs.
//   Learn       - reading only: illustrations and text (js/ayush-learn.js).
//   Interactive - 3D explorers (Breath & chakras, Dosha body, Pancha Kosha) with an X-ray slider and
//                 click-to-inspect real structures, plus games: Breath Sync, Chakra Locator, Prakriti, Which sheath?
//                 and the Hormone Control Simulator (js/ayush-hormone-ui.js).
// Real anatomy (the school's own models) is loaded per topic by js/ayush-anatomy.js and handed to
// the 3D scene (js/ayush-scene.js); anything missing keeps a built-in stand-in shape.
// Best scores are kept in this browser only (localStorage).
import { esc, toast } from "./session.js";
import { createAyushScene } from "./ayush-scene.js";
import { createAnatomySource } from "./ayush-anatomy.js";
import { loadStructureById } from "./anatomy.js";
import { contentFor } from "./anatomy-content.js";
import { renderLearn, LEARN_TOPICS } from "./ayush-learn.js";
import { createHormoneUI } from "./ayush-hormone-ui.js";
import {
  CHAKRAS, PATTERNS, PHASES, DOSHAS, AGNI_METRICS, PRAKRITI_QUIZ, KOSHAS, VAYUS, SENSES, KOSHA_QUIZ, ROLE_NOTES, GAMES, EXPLORERS,
} from "./ayush-data.js";

const store = {
  get(k) {
    try {
      return JSON.parse(localStorage.getItem("ayush:" + k));
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("ayush:" + k, JSON.stringify(v));
    } catch {}
  },
};
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (p) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(p));
const doshaW = (s) => {
  const v = Math.max(0, 1 - s / 50), k = Math.max(0, (s - 50) / 50);
  return { vata: v, pitta: 1 - v - k, kapha: k };
};
const dominant = (w) => Object.entries(w).sort((a, b) => b[1] - a[1])[0][0];
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const bar = (label, val, color) =>
  `<div class="ay-meter"><span>${esc(label)}</span><i><b style="width:${Math.round(val)}%;background:${color}"></b></i><em>${Math.round(val)}</em></div>`;

// opts.anatomyApi: test hook to replace the database/model loaders
export function mountAyush(root, opts = {}) {
  root.innerHTML = `
    <div class="ay-head">
      <div>
        <span class="ay-eyebrow">AYUSH &middot; Yoga &amp; Ayurveda</span>
        <h1>AYUSH lab</h1>
        <p class="muted">Yoga and Ayurveda concepts on real human anatomy.</p>
      </div>
      <div class="tabs ay-main" id="ayView" role="tablist">
        <button role="tab" data-v="learn" aria-selected="true">Learn</button>
        <button role="tab" data-v="play" aria-selected="false">Interactive</button>
      </div>
    </div>
    <div class="ay-bar" id="ayBar"></div>
    <div id="ayPage"></div>
    <div class="ay-grid" id="ayGrid">
      <section class="ay-stage" id="ayStage">
        <canvas id="ayCanvas" role="img" aria-label="Interactive 3D body"></canvas>
        <div class="ay-labels" id="ayLabels" aria-hidden="true"></div>
        <div class="ay-hud" id="ayHud"></div>
        <div class="ay-xray" id="ayXray" hidden>
          <span class="ay-xray-t">X-ray</span>
          <input type="range" id="xraySl" min="0" max="3" step="0.01" value="0" aria-label="X-ray depth: off, muscle, bone, organs">
          <ol class="ay-xray-s"><li data-x="3">Organs</li><li data-x="2">Bone</li><li data-x="1">Muscle</li><li data-x="0">Off</li></ol>
        </div>
        <div class="ay-status" id="ayStatus" hidden></div>
        <div class="ay-tip" id="ayTip">Drag to rotate &middot; scroll to zoom</div>
      </section>
      <aside class="ay-panel" id="ayPanel"></aside>
    </div>
    <p class="ay-note">For learning only, not medical advice. Chakras, vayus, doshas and koshas are traditional
      Yoga and Ayurveda models, not anatomical structures; they are shown alongside real anatomy for comparison.
      Stop any breathing exercise if you feel dizzy.
      3D heart: adapted from the <a href="https://humanatlas.io" target="_blank" rel="noopener">HuBMAP Human Reference Atlas</a>,
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>`;

  const $ = (id) => root.querySelector("#" + id);
  const S = createAyushScene($("ayCanvas"));
  const setStatus = (t) => {
    $("ayStatus").hidden = !t;
    $("ayStatus").textContent = t || "";
  };
  const anatomy = createAnatomySource({ onStatus: setStatus, api: opts.anatomyApi });
  const HU = createHormoneUI({
    root, S, store,
    rerender: () => {
      renderBar();
      renderPanel();
      renderHud();
    },
  });

  // ======================= page state =======================
  let view = "learn", ltopic = "pranayama", game = null; // game: null (hub), an explorer key or a game key
  const explorer = () => (view === "play" && EXPLORERS.find((x) => x.key === game)) || null;
  const xt = () => explorer()?.topic || "pranayama"; // topic of the open 3D explorer
  // null = no 3D on screen (Learn tab, games hub)
  const sceneMode = () => (view !== "play" || !game ? null : explorer() ? explorer().topic : GAMES.find((g) => g.key === game).topic);
  const usesBreath = () => sceneMode() === "pranayama";

  // ======================= real anatomy =======================
  const loadedFor = new Set();
  async function ensureReal(mode) {
    const key = mode === "locator" ? "pranayama" : mode;
    if (loadedFor.has(key)) return;
    loadedFor.add(key);
    try {
      const r = await anatomy.load(key);
      S.useReal(r.parts);
      S.setAnchors(r.anchors);
    } catch (e) {
      console.warn("[ayush] real anatomy unavailable", e);
      loadedFor.delete(key);
      setStatus("");
    }
  }

  // ======================= breathing engine =======================
  const B = { pattern: PATTERNS.find((p) => p.key === store.get("pattern")) || PATTERNS[0], t: 0, playing: true, phase: 0, left: 0, b: 0, cycle: 0 };
  function stepBreath(dt) {
    if (B.playing) B.t += dt;
    const ph = B.pattern.phases, T = ph.reduce((a, x) => a + x, 0);
    let x = B.t % T, i = 0;
    while (i < 3 && x >= ph[i]) x -= ph[i++];
    const p = ph[i] ? x / ph[i] : 1;
    B.phase = i;
    B.left = Math.max(0, ph[i] - x);
    B.cycle = Math.floor(B.t / T);
    B.b = i === 0 ? ease(p) : i === 1 ? 1 : i === 2 ? 1 - ease(p) : 0;
    S.state.breath = B.b;
    S.state.flow = !B.playing ? 0 : i === 0 ? 1 : i === 2 ? -1 : 0;
    S.state.holdIn = i === 1;
  }

  // ======================= Game: Breath Sync =======================
  const CYCLES = 4;
  const G = { on: false, count: 0, pressed: false, sync: 0, total: 0, since: 0, lastPhase: -1, result: null };
  function startSync() {
    Object.assign(G, { on: true, count: 3, sync: 0, total: 0, since: 0, lastPhase: -1, result: null, pressed: false });
    B.t = 0;
    B.playing = false;
    renderPanel();
    renderHud();
  }
  function stopSync(finished) {
    if (!G.on) return;
    G.on = false;
    B.playing = true;
    if (finished) {
      const score = G.total ? Math.round((100 * G.sync) / G.total) : 0;
      const k = "sync:" + B.pattern.key, best = store.get(k) || 0;
      G.result = { score, best: Math.max(best, score), isBest: score > best };
      if (score > best) store.set(k, score);
      toast(`Breath Sync: ${score}%${score > best ? " (new best)" : ""}`);
    }
    renderPanel();
    renderHud();
  }
  function stepSync(dt) {
    if (!G.on) return;
    if (G.count > 0) {
      G.count -= dt;
      if (G.count <= 0) B.playing = true;
      return;
    }
    if (B.phase !== G.lastPhase) (G.lastPhase = B.phase), (G.since = 0);
    G.since += dt;
    if (G.since > 0.4) {
      G.total += dt;
      if (G.pressed === PHASES[B.phase].hold) G.sync += dt;
    }
    if (B.cycle >= CYCLES) stopSync(true);
  }
  const press = (on) => {
    if (G.pressed === on) return;
    G.pressed = on;
    $("holdBtn")?.classList.toggle("down", on);
  };
  const onKey = (e) => {
    if (e.code !== "Space" || game !== "sync" || !G.on) return;
    e.preventDefault();
    if (!e.repeat) press(e.type === "keydown");
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);
  window.addEventListener("blur", () => press(false));

  // ======================= Game: Chakra Locator =======================
  const LOC = { order: [], i: 0, score: 0, last: null, best: false };
  function startLocator() {
    Object.assign(LOC, { order: shuffle(CHAKRAS.map((_, i) => i)), i: 0, score: 0, last: null, best: false });
    S.state.showChakras = new Set();
    S.setMarker(null);
    renderPanel();
    renderHud();
  }
  function locatorClick(hit) {
    if (LOC.last || LOC.i >= LOC.order.length) return;
    const idx = LOC.order[LOC.i], target = S.chakras[idx].p;
    const cm = Math.abs(hit.point.y - target.y) * 100;
    const pts = Math.max(0, Math.round(100 - 8 * cm));
    LOC.score += pts;
    LOC.last = { idx, cm, pts };
    S.state.showChakras.add(idx);
    S.setMarker(hit.point);
    renderPanel();
    renderHud();
  }
  function nextLocator() {
    LOC.last = null;
    LOC.i++;
    S.setMarker(null);
    if (LOC.i >= LOC.order.length) {
      const best = store.get("locatorBest") || 0;
      LOC.best = LOC.score > best;
      if (LOC.best) store.set("locatorBest", LOC.score);
      toast(`Chakra Locator: ${LOC.score} / ${CHAKRAS.length * 100}`);
    }
    renderPanel();
    renderHud();
  }

  // ======================= Dosha + Kosha tweens, quizzes =======================
  let doshaGoal = null, koshaGoal = null;
  const Q = { prakriti: null, kosha: null };
  function goKosha(i) {
    koshaGoal = i;
    S.view("kosha" + i);
  }

  // ======================= switching =======================
  function apply() {
    if (G.on && game !== "sync") stopSync(false);
    root.querySelectorAll("#ayView button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.v === view)));
    const mode = sceneMode();
    $("ayPage").hidden = !!mode;
    $("ayGrid").hidden = !mode;
    S.paused = !mode;
    $("ayXray").hidden = !explorer();
    if (!explorer()) setXray(0);
    S.state.showChakras = null;
    S.setMarker(null);
    S.highlight(null);
    picked = null;
    if (mode === "locator") S.state.showChakras = new Set(LOC.order.slice(0, LOC.i + (LOC.last ? 1 : 0)));
    if (mode === "kosha" && game === "sheath") S.state.kosha = Math.round(S.state.kosha);
    if (mode) {
      S.setMode(mode);
      ensureReal(mode);
    }
    if (mode === "hormone") HU.enter();
    else HU.leave();
    $("ayTip").textContent =
      mode === "locator" ? "Click the body where the chakra sits" : explorer() ? "Drag to rotate · scroll to zoom · click a structure" : "Drag to rotate · scroll to zoom";
    try {
      history.replaceState(null, "", `#${view}/${view === "learn" ? ltopic : game || ""}`);
    } catch {}
    renderBar();
    renderPanel();
    renderHud();
  }
  root.querySelectorAll("#ayView button").forEach(
    (b) =>
      (b.onclick = () => {
        if (G.on) stopSync(false);
        view = b.dataset.v;
        game = null;
        apply();
      }),
  );
  function openGame(key) {
    game = key;
    if (key === "locator") startLocator();
    if (key === "sheath") Q.kosha = null;
    if (key === "prakriti") Q.prakriti = null;
    if (key === "sync") G.result = null;
    apply();
  }

  // ======================= X-ray slider =======================
  function setXray(v) {
    S.state.xray = v;
    if (v > 0) ensureReal("xray"); // real muscles, bones and organs to look through
    if ($("xraySl")) $("xraySl").value = v;
    root.querySelectorAll(".ay-xray-s li").forEach((li) => li.classList.toggle("on", Math.round(v) === +li.dataset.x));
  }
  $("xraySl").oninput = (e) => setXray(+e.target.value);
  root.querySelectorAll(".ay-xray-s li").forEach((li) => (li.onclick = () => setXray(+li.dataset.x)));
  // scroll over the slider to move through the layers (instead of zooming)
  $("ayXray").addEventListener("wheel", (e) => {
    e.preventDefault();
    e.stopPropagation();
    setXray(Math.min(3, Math.max(0, S.state.xray - Math.sign(e.deltaY) * 0.25)));
  }, { passive: false });

  // ======================= header bar =======================
  const patternChips = () =>
    `<div class="ay-chips">${PATTERNS.map(
      (p) => `<button class="ay-chip" data-p="${p.key}" aria-pressed="${p.key === B.pattern.key}">${esc(p.name)} <small>${p.phases.filter(Boolean).join("-")}</small></button>`,
    ).join("")}</div>`;
  const doshaSlider = () => `<div class="ay-slider dosha">
      <div class="ay-sl-lab"><span style="color:${DOSHAS.vata.color}">Vata</span><span style="color:${DOSHAS.pitta.color}">Pitta</span><span style="color:${DOSHAS.kapha.color}">Kapha</span></div>
      <input type="range" id="doshaSl" min="0" max="100" step="0.5" value="${S.state.dosha}" aria-label="Body type from Vata through Pitta to Kapha">
      <div class="ay-sl-lab sub"><span>Ectomorph</span><span>Mesomorph</span><span>Endomorph</span></div>
    </div>
    <div class="ay-seg" role="group" aria-label="View"><button data-in="1" aria-pressed="${S.state.inside}">See inside</button><button data-in="0" aria-pressed="${!S.state.inside}">Solid body</button></div>`;
  const koshaSlider = () => `<div class="ay-slider kosha">
      <input type="range" id="koshaSl" min="0" max="4" step="0.01" value="${S.state.kosha}" aria-label="Pancha Kosha layer, from physical to bliss">
      <div class="ay-steps">${KOSHAS.map((k, i) => `<button data-k="${i}"><b>${i + 1}</b>${esc(k.name)}</button>`).join("")}</div>
    </div>`;
  function renderBar() {
    const el = $("ayBar");
    let html = "";
    if (view === "learn") {
      html = `<div class="ay-topics" role="tablist">${LEARN_TOPICS.map(([k, n]) => `<button role="tab" data-t="${k}" aria-selected="${k === ltopic}">${n}</button>`).join("")}</div>`;
    } else if (!game) {
      html = `<div class="ay-controls"><b>Interactive</b><span class="muted small">Explore the 3D body or play a game. Best scores are saved on this device.</span></div>`;
    } else if (explorer()) {
      const t = xt();
      html = `<div class="ay-controls"><button class="btn secondary small" id="backGames">&larr; All</button><b class="ay-gname">${esc(explorer().name)}</b></div>
        <div class="ay-controls">${
          t === "pranayama" ? patternChips() + `<button class="btn secondary small" id="playBtn">${B.playing ? "Pause" : "Play"}</button>`
          : t === "dosha" ? doshaSlider()
          : koshaSlider()
        }</div>`;
    } else {
      const g = GAMES.find((x) => x.key === game);
      html = `<div class="ay-controls"><button class="btn secondary small" id="backGames">&larr; All games</button><b class="ay-gname">${esc(g.name)}</b>${
        game === "sync" ? patternChips() : game === "prakriti" ? doshaSlider() : ""
      }</div>${game === "hormone" ? `<div class="ay-controls h-bar">${HU.bar()}</div>` : ""}`;
    }
    el.innerHTML = html;
    el.querySelectorAll("[data-t]").forEach(
      (b) =>
        (b.onclick = () => {
          ltopic = b.dataset.t;
          apply();
        }),
    );
    el.querySelectorAll("[data-p]").forEach(
      (b) =>
        (b.onclick = () => {
          if (G.on) stopSync(false);
          B.pattern = PATTERNS.find((p) => p.key === b.dataset.p);
          B.t = 0;
          store.set("pattern", B.pattern.key);
          renderBar();
          renderPanel();
        }),
    );
    const on = (id, fn) => $(id) && ($(id).onclick = fn);
    on("playBtn", () => {
      B.playing = !B.playing;
      renderBar();
    });
    on("backGames", () => {
      if (G.on) stopSync(false);
      game = null;
      apply();
    });
    if ($("doshaSl"))
      $("doshaSl").oninput = (e) => {
        doshaGoal = null;
        S.state.dosha = +e.target.value;
      };
    el.querySelectorAll("[data-in]").forEach(
      (b) =>
        (b.onclick = () => {
          S.state.inside = b.dataset.in === "1";
          renderBar();
        }),
    );
    if ($("koshaSl")) {
      $("koshaSl").oninput = (e) => {
        koshaGoal = null;
        S.state.kosha = +e.target.value;
      };
      $("koshaSl").onchange = (e) => goKosha(Math.round(+e.target.value));
    }
    el.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => goKosha(+b.dataset.k)));
  }

  // ======================= HUD =======================
  function renderHud() {
    const el = $("ayHud"), mode = sceneMode();
    $("ayLabels").innerHTML = "";
    if (mode === "hormone") {
      el.innerHTML = HU.hud();
      HU.labels();
    } else if (mode === "pranayama") {
      el.innerHTML = `
        <div class="ay-breath">
          <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="trk"/><circle cx="60" cy="60" r="52" class="val" id="ring"/></svg>
          <div class="ay-ph"><b id="phName">Inhale</b><span id="phSk">Puraka</span><em id="phSec">0</em></div>
        </div>
        <div class="ay-stats"><div><span>Lungs</span><b id="lungPct">0%</b></div><div><span>Chakras lit</span><b id="litN">0/7</b></div></div>
        <div class="ay-dots">${CHAKRAS.map((c, i) => `<i id="dot${i}" style="--c:${c.color}" title="${esc(c.name)}"></i>`).join("")}</div>
        ${
          G.on
            ? `<div class="ay-game"><div class="ay-sync"><span>Sync</span><b id="syncPct">-</b><small id="syncCyc"></small></div>
               <button class="ay-hold" id="holdBtn" type="button">Hold while breathing in</button>
               <p>Hold <kbd>Space</kbd> or the button while you <b>inhale and hold</b>. Let go to <b>exhale</b>.</p></div>`
            : ""
        }`;
      const hb = $("holdBtn");
      if (hb) {
        hb.onpointerdown = (e) => {
          hb.setPointerCapture?.(e.pointerId);
          press(true);
        };
        hb.onpointerup = hb.onpointercancel = () => press(false);
      }
    } else if (mode === "locator") {
      const done = LOC.i >= LOC.order.length;
      const c = !done && CHAKRAS[LOC.order[LOC.i]];
      el.innerHTML = done
        ? `<div class="ay-big"><span>Chakra Locator</span><b>${LOC.score} / ${CHAKRAS.length * 100}</b><small>${LOC.best ? "New best!" : "Final score"}</small></div>`
        : `<div class="ay-big"><span>Chakra ${LOC.i + 1} of ${CHAKRAS.length} &middot; score ${LOC.score}</span><b style="color:${c.color}">${esc(c.name)}</b><small>${esc(c.en)} chakra: click where it sits</small></div>`;
    } else if (mode === "dosha") {
      el.innerHTML = `<div class="ay-big"><span id="dType"></span><b id="dName"></b><small id="dBody"></small></div>`;
    } else {
      el.innerHTML = `<div class="ay-big"><span id="kNum"></span><b id="kName"></b><small id="kEn"></small></div>`;
    }
    lastHud = 0;
  }
  let lastHud = 0, lastKoshaStep = -1, lastDom = "";
  function updateHud(t) {
    if (t - lastHud < 0.08) return;
    lastHud = t;
    const mode = sceneMode();
    if (mode === "hormone") HU.update();
    else if (mode === "pranayama") {
      const ph = PHASES[B.phase], ring = $("ring");
      if (!ring) return;
      const counting = G.on && G.count > 0;
      ring.style.strokeDashoffset = String(327 * (1 - B.b));
      ring.style.stroke = B.phase < 2 ? "#26bbff" : "#ffb07a";
      $("phName").textContent = counting ? "Get ready" : B.playing ? ph.name : "Paused";
      $("phSk").textContent = counting ? "" : ph.sk;
      $("phSec").textContent = counting ? Math.ceil(G.count) : Math.ceil(B.left);
      $("lungPct").textContent = Math.round(B.b * 100) + "%";
      let lit = 0;
      S.chakras.forEach((k, i) => {
        const onNow = k.lit > 0.5;
        lit += onNow;
        $("dot" + i).classList.toggle("on", onNow);
        root.querySelector(`[data-ck="${i}"]`)?.classList.toggle("on", onNow);
      });
      $("litN").textContent = `${lit}/7`;
      if (G.on && $("syncPct")) {
        $("syncPct").textContent = G.total > 0.5 ? Math.round((100 * G.sync) / G.total) + "%" : "-";
        $("syncCyc").textContent = `breath ${Math.min(CYCLES, B.cycle + 1)} of ${CYCLES}`;
        const want = PHASES[B.phase].hold, hb = $("holdBtn");
        hb.classList.toggle("ok", G.count <= 0 && G.pressed === want);
        hb.classList.toggle("bad", G.count <= 0 && G.since > 0.4 && G.pressed !== want);
        hb.textContent = want ? "Hold while breathing in" : "Release to breathe out";
      }
    } else if (mode === "dosha") {
      const w = doshaW(S.state.dosha), d = dominant(w);
      if (!$("dName")) return;
      $("dType").textContent = `${Math.round(w.vata * 100)}% V · ${Math.round(w.pitta * 100)}% P · ${Math.round(w.kapha * 100)}% K`;
      $("dName").textContent = DOSHAS[d].name;
      $("dName").style.color = DOSHAS[d].color;
      $("dBody").textContent = DOSHAS[d].body;
      if ($("doshaSl") && doshaGoal != null) $("doshaSl").value = S.state.dosha;
      updateDoshaPanel(w);
      if (d !== lastDom && explorer()) (lastDom = d), renderPanel();
    } else if (mode === "kosha") {
      const i = Math.round(S.state.kosha), k = KOSHAS[i];
      if (!$("kName")) return;
      $("kNum").textContent = `Kosha ${i + 1} of 5`;
      $("kName").textContent = k.name + " kosha";
      $("kEn").textContent = k.en;
      if ($("koshaSl") && koshaGoal != null) $("koshaSl").value = S.state.kosha;
      root.querySelectorAll(".ay-steps [data-k]").forEach((b) => b.setAttribute("aria-current", String(+b.dataset.k === i)));
      if (i !== lastKoshaStep && explorer()) (lastKoshaStep = i), renderPanel();
    }
  }

  // ======================= side panel =======================
  function renderPanel() {
    const el = $("ayPanel");
    if (view === "learn") {
      $("ayPage").innerHTML = renderLearn(ltopic);
      root.querySelectorAll("[data-open]").forEach(
        (b) =>
          (b.onclick = () => {
            view = "play";
            openGame(b.dataset.open);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }),
      );
      return;
    }
    if (!game) {
      $("ayPage").innerHTML = gamesHub();
      $("ayPage").querySelectorAll("[data-game]").forEach((b) => (b.onclick = () => openGame(b.dataset.game)));
      return;
    }
    if (explorer()) {
      const t = xt();
      const main = t === "pranayama" ? learnPranayama() : t === "dosha" ? learnDosha() : learnKosha();
      el.innerHTML = picked ? pickCard() + main : main + pickCard(); // a clicked structure goes on top
    } else el.innerHTML = { sync: syncPanel, locator: locatorPanel, prakriti: prakritiPanel, sheath: sheathPanel, hormone: HU.panel }[game]();
    wirePanel();
    if (game === "hormone") HU.wire();
    if (xt() === "dosha" && explorer()) updateDoshaPanel(doshaW(S.state.dosha));
  }

  // ---------- Learn panels ----------
  const chakraList = () => `<section class="ay-card">
      <h3>The chakras on the spine</h3>
      <ul class="ay-list">${CHAKRAS.map(
        (c, i) => `<li data-ck="${i}"><i style="--c:${c.color}"></i><div><b>${esc(c.name)}</b> <span class="muted">${esc(c.en)}</span>
          <small><b>${esc(c.level)}</b> &middot; ${esc(c.element)} &middot; bija ${esc(c.bija)} &middot; ${c.petals} petals</small></div></li>`,
      ).join("")}</ul>
    </section>`;
  const learnPranayama = () => `
    <section class="ay-card">
      <h3>Breath and the seven chakras</h3>
      <p class="small">Breathing in, the diaphragm contracts and flattens, the ribs swing up and out, and the lungs fill.
        The breath runs from the nose down the trachea into both main bronchi. The chakras along the spine light up from root to crown as the lungs reach full capacity.</p>
      <p class="small muted">${esc(B.pattern.name)}: ${esc(B.pattern.note)}</p>
    </section>${chakraList()}`;
  function learnDosha() {
    const w = doshaW(S.state.dosha), d = DOSHAS[dominant(w)];
    return `
      <section class="ay-card"><h3>Composition</h3><div id="dComp"></div></section>
      <section class="ay-card">
        <h3>Agni: digestive fire</h3>
        <p class="small muted">Particles in the stomach show digestion speed; the glow and rising heat show metabolic heat.</p>
        <div id="dAgni"></div>
      </section>
      <section class="ay-card">
        <h3 style="color:${d.color}">${esc(d.name)}: ${esc(d.elements)}</h3>
        <p class="small">${esc(d.body)}. ${esc(d.digestion)}</p>
        <p class="small"><b>${esc(d.agni)}</b></p>
        <div class="ay-tags">${d.gunas.map((g) => `<span>${esc(g)}</span>`).join("")}</div>
      </section>`;
  }
  function updateDoshaPanel(w) {
    const comp = $("dComp"), agni = $("dAgni");
    if (comp) comp.innerHTML = ["vata", "pitta", "kapha"].map((k) => bar(DOSHAS[k].name, w[k] * 100, DOSHAS[k].color)).join("");
    if (agni) agni.innerHTML = AGNI_METRICS.map((m) => bar(m.label, m.v * w.vata + m.p * w.pitta + m.k * w.kapha, "linear-gradient(90deg,#6fa2ff,#ff6a2b)")).join("");
  }
  function learnKosha() {
    const i = Math.round(S.state.kosha), k = KOSHAS[i];
    let extra = "";
    if (i === 1)
      extra = `<section class="ay-card"><h3>The five vayus</h3><p class="small muted">Tap one to follow its flow.</p><ul class="ay-list pick">${VAYUS.map(
        (v, n) => `<li data-vy="${n}" class="${S.state.vayuFocus === n ? "sel" : ""}"><i style="--c:${v.color}"></i><div><b>${esc(v.name)}</b> <span class="muted">${esc(v.dir)}</span><small>${esc(v.seat)} &middot; ${esc(v.role)}</small></div></li>`,
      ).join("")}</ul></section>`;
    if (i === 2)
      extra = `<section class="ay-card"><h3>Senses to emotion</h3><p class="small muted">Each sense travels to the limbic system (amygdala, hippocampus), which tags input with emotion. Tap one to follow it.</p><ul class="ay-list pick">${SENSES.map(
        (s) => `<li data-sn="${s.key}" class="${S.state.senseFocus === s.key ? "sel" : ""}"><i style="--c:${s.color}"></i><div><b>${esc(s.name)}</b><small>${esc(s.path)}</small></div></li>`,
      ).join("")}</ul></section>`;
    return `<section class="ay-card">
        <h3>${esc(k.name)} kosha</h3>
        <p class="small muted">${esc(k.en)}</p>
        <p class="small">${esc(k.text)}</p>
        <p class="small"><b>On the body:</b> ${esc(k.shows)}</p>
      </section>${extra}`;
  }

  // ---------- clicked structure ----------
  let picked = null; // { name, system, role, notes, db }
  const pickCard = () => {
    if (!picked) return `<section class="ay-card ay-pick"><h3>Explore the anatomy</h3><p class="small muted">Click a real structure on the body (lungs, ribs, spine, stomach, brain...) to read about it and how it links to Yoga and Ayurveda.</p></section>`;
    const p = picked;
    const row = (label, v) => (v ? `<p class="small"><b>${label}:</b> ${esc(v)}</p>` : "");
    return `<section class="ay-card ay-pick sel">
      <span class="small muted">${esc(p.system || "")}</span>
      <h3>${esc(p.name)}</h3>
      ${p.ayush ? `<p class="small ay-link">${esc(p.ayush)}</p>` : ""}
      ${row("Overview", p.overview)}${row("Location", p.location)}${row("Function", p.function)}
      <button class="btn link small" id="pickClear">Clear</button>
    </section>`;
  };
  async function showPick(hit) {
    if (!hit?.info) {
      picked = null;
      S.highlight(null);
      renderPanel();
      return;
    }
    S.highlight(hit.mesh);
    const r = hit.info.row || {}, sys = hit.info.system || "";
    const role = r.role || (/skelet|bone/i.test(sys) ? "skeleton" : /muscul/i.test(sys) ? "muscles" : null);
    const gen = contentFor({ name: r.name || "Structure" }, { system: sys });
    picked = { name: r.name || "Structure", system: sys, ayush: ROLE_NOTES[role] || "", overview: gen.overview, location: gen.location, function: gen.function };
    renderPanel();
    if (r.id) {
      try {
        const db = await loadStructureById(r.id);
        if (picked?.name !== r.name) return;
        Object.assign(picked, {
          overview: db.description || picked.overview,
          location: db.location || picked.location,
          function: db.function || picked.function,
        });
        renderPanel();
      } catch {}
    }
  }

  // ---------- Interactive: hub + games ----------
  function bestText(key) {
    if (key === "sync") {
      const vals = PATTERNS.map((p) => store.get("sync:" + p.key)).filter((x) => x != null);
      return vals.length ? `Best ${Math.max(...vals)}%` : "";
    }
    if (key === "hormone") return HU.best();
    if (key === "locator") return store.get("locatorBest") != null ? `Best ${store.get("locatorBest")} / ${CHAKRAS.length * 100}` : "";
    if (key === "prakriti") {
      const p = store.get("prakriti");
      return p ? `Last: ${Math.round(p.vata)}% V, ${Math.round(p.pitta)}% P, ${Math.round(p.kapha)}% K` : "";
    }
    return store.get("koshaBest") != null ? `Best ${store.get("koshaBest")}/5` : "";
  }
  const gamesHub = () => `
    <h2 class="ay-hub-h">3D explorers</h2>
    <p class="muted small">Rotate the body, click real structures and use the X-ray slider to look through skin, muscle and bone.</p>
    <div class="ay-games">${EXPLORERS.map(
      (g) => `<section class="ay-card game explore"><span class="ay-badge">3D</span><h3>${esc(g.name)}</h3><p class="small">${esc(g.text)}</p>
        <div class="row"><button class="btn" data-game="${g.key}">Explore</button></div></section>`,
    ).join("")}</div>
    <h2 class="ay-hub-h">Games</h2>
    <div class="ay-games">${GAMES.map(
      (g) => `<section class="ay-card game"><h3>${esc(g.name)}</h3><p class="small">${esc(g.text)}</p>
        <div class="row"><button class="btn" data-game="${g.key}">Play</button><span class="small muted">${esc(bestText(g.key))}</span></div></section>`,
    ).join("")}</div>`;

  function syncPanel() {
    const best = store.get("sync:" + B.pattern.key);
    return `<section class="ay-card game">
        <h3>Breath Sync</h3>
        ${
          G.result
            ? `<div class="ay-result"><b>${G.result.score}%</b><span>${G.result.isBest ? "New best!" : `Best: ${G.result.best}%`}</span></div>`
            : `<p class="small">Follow ${CYCLES} breaths of <b>${esc(B.pattern.name)}</b>. Hold <kbd>Space</kbd> (or the button on the left) while breathing in and holding, and let go to breathe out. Pick a pattern above.</p>`
        }
        <div class="row">${G.on ? `<button class="btn secondary" id="gStop">Stop</button>` : `<button class="btn" id="gStart">${G.result ? "Play again" : "Start"}</button>`}${
          best != null && !G.result ? `<span class="small muted">Best for this pattern: ${best}%</span>` : ""
        }</div>
      </section>${chakraList()}`;
  }
  function locatorPanel() {
    const done = LOC.i >= LOC.order.length;
    let body;
    if (done)
      body = `<div class="ay-result"><b>${LOC.score}</b><span>${LOC.best ? "New best!" : `out of ${CHAKRAS.length * 100}`}</span></div>
        <div class="row"><button class="btn" id="locStart">Play again</button></div>`;
    else if (LOC.last) {
      const c = CHAKRAS[LOC.last.idx];
      body = `<p class="ay-q">${LOC.last.cm < 1 ? "Spot on!" : `Off by ${LOC.last.cm.toFixed(1)} cm`} &middot; <b>+${LOC.last.pts}</b></p>
        <p class="small"><b style="color:${c.color}">${esc(c.name)}</b> sits at <b>${esc(c.level)}</b>. ${esc(c.loc)}.</p>
        <div class="row"><button class="btn" id="locNext">${LOC.i === LOC.order.length - 1 ? "See score" : "Next chakra"}</button></div>`;
    } else {
      const c = CHAKRAS[LOC.order[LOC.i]];
      body = `<p class="small">Click on the body at the height where <b style="color:${c.color}">${esc(c.name)}</b> (${esc(c.en)}) sits. Rotate the body if you like.</p>
        <p class="small muted">Scoring: 100 points minus 8 for every centimetre off.</p>`;
    }
    return `<section class="ay-card game"><h3>Chakra Locator</h3>${body}</section>`;
  }
  function prakritiPanel() {
    const q = Q.prakriti;
    if (!q)
      return `<section class="ay-card game"><h3>Prakriti self-check</h3><p class="small">Answer ${PRAKRITI_QUIZ.length} quick questions and the body morphs to your result.</p>
        <div class="row"><button class="btn" id="pqStart">Start</button><span class="small muted">${esc(bestText("prakriti"))}</span></div></section>`;
    if (q.i >= PRAKRITI_QUIZ.length) {
      const tot = q.score.reduce((a, b) => a + b, 0) || 1;
      const r = { vata: (100 * q.score[0]) / tot, pitta: (100 * q.score[1]) / tot, kapha: (100 * q.score[2]) / tot };
      const top = Object.entries(r).sort((a, b) => b[1] - a[1]);
      const label = top[1][1] >= 30 ? `${DOSHAS[top[0][0]].name}-${DOSHAS[top[1][0]].name}` : DOSHAS[top[0][0]].name;
      return `<section class="ay-card game"><h3>Your result: ${esc(label)}</h3>
        ${["vata", "pitta", "kapha"].map((k) => bar(DOSHAS[k].name, r[k], DOSHAS[k].color)).join("")}
        <p class="small muted">A self-check for learning only. An Ayurveda practitioner assesses prakriti in person.</p>
        <div class="row"><button class="btn" id="pqStart">Retake</button></div></section>`;
    }
    const item = PRAKRITI_QUIZ[q.i];
    return `<section class="ay-card game"><span class="small muted">Question ${q.i + 1} of ${PRAKRITI_QUIZ.length}</span>
      <h3>${esc(item.q)}</h3>
      <div class="ay-opts">${q.order.map((d) => `<button class="btn secondary" data-a="${d}">${esc(item.a[d])}</button>`).join("")}</div></section>`;
  }
  function sheathPanel() {
    const q = Q.kosha;
    let quiz;
    if (!q) quiz = `<p class="small">Five statements: pick the sheath each one describes.</p><div class="row"><button class="btn" id="kqStart">Start</button><span class="small muted">${esc(bestText("sheath"))}</span></div>`;
    else if (q.i >= q.items.length) quiz = `<div class="ay-result"><b>${q.score}/5</b><span>${q.best ? "New best!" : ""}</span></div><div class="row"><button class="btn" id="kqStart">Play again</button></div>`;
    else {
      const it = q.items[q.i];
      quiz = `<span class="small muted">Statement ${q.i + 1} of 5 &middot; score ${q.score}</span><p class="ay-q">&ldquo;${esc(it.s)}&rdquo;</p>
        <div class="ay-opts five">${KOSHAS.map((k2, n) => `<button class="btn secondary ${q.picked != null ? (n === it.a ? "right" : n === q.picked ? "wrong" : "") : ""}" data-ka="${n}" ${q.picked != null ? "disabled" : ""}>${esc(k2.name)}</button>`).join("")}</div>
        ${q.picked != null ? `<div class="row"><button class="btn" id="kqNext">${q.i === 4 ? "See score" : "Next"}</button></div>` : ""}`;
    }
    return `<section class="ay-card game"><h3>Which sheath?</h3>${quiz}</section>`;
  }

  function wirePanel() {
    const on = (id, fn) => $(id) && ($(id).onclick = fn);
    root.querySelectorAll("[data-game]").forEach((b) => (b.onclick = () => openGame(b.dataset.game)));
    on("gStart", startSync);
    on("gStop", () => stopSync(false));
    on("locStart", () => {
      startLocator();
      apply();
    });
    on("locNext", nextLocator);
    on("pickClear", () => showPick(null));
    on("pqStart", () => {
      Q.prakriti = { i: 0, score: [0, 0, 0], order: shuffle([0, 1, 2]) };
      renderPanel();
    });
    root.querySelectorAll("[data-a]").forEach(
      (b) =>
        (b.onclick = () => {
          const q = Q.prakriti;
          q.score[+b.dataset.a]++;
          q.i++;
          q.order = shuffle([0, 1, 2]);
          if (q.i >= PRAKRITI_QUIZ.length) {
            const tot = q.score.reduce((a, x) => a + x, 0) || 1;
            const [v, p, k] = q.score.map((x) => (100 * x) / tot);
            store.set("prakriti", { vata: v, pitta: p, kapha: k });
            doshaGoal = Math.max(0, Math.min(100, (50 * p + 100 * k) / 100)); // 0 = Vata, 50 = Pitta, 100 = Kapha
          }
          renderPanel();
        }),
    );
    root.querySelectorAll("[data-vy]").forEach(
      (li) =>
        (li.onclick = () => {
          S.state.vayuFocus = S.state.vayuFocus === +li.dataset.vy ? -1 : +li.dataset.vy;
          renderPanel();
        }),
    );
    root.querySelectorAll("[data-sn]").forEach(
      (li) =>
        (li.onclick = () => {
          S.state.senseFocus = S.state.senseFocus === li.dataset.sn ? "" : li.dataset.sn;
          renderPanel();
        }),
    );
    on("kqStart", () => {
      Q.kosha = { i: 0, score: 0, picked: null, items: shuffle(KOSHA_QUIZ).slice(0, 5) };
      renderPanel();
    });
    root.querySelectorAll("[data-ka]").forEach(
      (b) =>
        (b.onclick = () => {
          const q = Q.kosha, it = q.items[q.i];
          q.picked = +b.dataset.ka;
          if (q.picked === it.a) q.score++;
          goKosha(it.a); // the body moves to the right answer
          renderPanel();
        }),
    );
    on("kqNext", () => {
      const q = Q.kosha;
      q.i++;
      q.picked = null;
      if (q.i >= q.items.length) {
        const best = store.get("koshaBest") || 0;
        q.best = q.score > best;
        if (q.best) store.set("koshaBest", q.score);
      }
      renderPanel();
    });
  }

  // ======================= clicks on the 3D view =======================
  let down = null;
  const stage = $("ayCanvas");
  stage.addEventListener("pointerdown", (e) => (down = { x: e.clientX, y: e.clientY }));
  stage.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
    down = null;
    const mode = sceneMode();
    if (mode === "locator") {
      const hit = S.pick(e.clientX, e.clientY, { body: true });
      if (hit) locatorClick(hit);
      else toast("Click on the body");
    } else if (explorer()) showPick(S.pick(e.clientX, e.clientY));
  });

  // ======================= frame loop hook =======================
  S.onFrame = (dt, t) => {
    if (sceneMode() === "hormone") HU.tick(dt);
    if (usesBreath() || sceneMode() === "kosha") {
      stepSync(dt);
      stepBreath(dt);
    }
    if (doshaGoal != null) {
      S.state.dosha += (doshaGoal - S.state.dosha) * (1 - Math.exp(-dt * 3));
      if (Math.abs(doshaGoal - S.state.dosha) < 0.2) (S.state.dosha = doshaGoal), (doshaGoal = null);
    }
    if (koshaGoal != null) {
      S.state.kosha += (koshaGoal - S.state.kosha) * (1 - Math.exp(-dt * 3));
      if (Math.abs(koshaGoal - S.state.kosha) < 0.003) (S.state.kosha = koshaGoal), (koshaGoal = null);
    }
    updateHud(t);
  };

  // #learn/dosha, #play/locator ...
  const [v0, t0] = (location.hash || "").slice(1).split("/");
  if (v0 === "play") {
    view = "play";
    if (GAMES.some((g) => g.key === t0) || EXPLORERS.some((g) => g.key === t0)) openGame(t0);
    else apply();
  } else {
    if (LEARN_TOPICS.some(([k]) => k === t0)) ltopic = t0;
    apply();
  }
}
