// Hormone Control Simulator: header controls, HUD (live chart + organ labels), side panel and the
// "Predict the outcome" challenge. The models live in js/ayush-hormone.js, the 3D in js/ayush-endocrine.js.
import { esc } from "./session.js";
import { SIMS, ORGANS, createHormoneSim } from "./ayush-hormone.js";

// Extra 3D layers per simulation (on top of the faint body + glands)
// (real muscles, skeleton, lungs, stomach and skin: they light up with the organ's activity)
const LAYERS = {
  glucose: { stomach: 1, muscle: 0.16 },
  thyroid: { muscle: 0.14 },
  calcium: { bones: 0.4 },
  stress: { resp: 0.4, muscle: 0.12 },
  thermo: { skin: 0.45, muscle: 0.12 },
  digestion: { stomach: 1 },
};
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const fmt = (v, d) => (d == null ? (+v).toFixed(2) : (+v).toFixed(d));

export function createHormoneUI({ root, S, store, rerender }) {
  const $ = (id) => root.querySelector("#" + id);
  const sim = createHormoneSim();
  const H = sim.H;
  let challenge = null; // { items, i, score, picked, best }
  let lastTitle = "";

  function show() {
    S.setHormone(H.sim, LAYERS[H.sim.key]);
    S.state.hormone = sim.view();
  }
  function select(key, setup) {
    sim.select(key, setup);
    show();
    rerender();
  }

  // ---------- header bar ----------
  const bar = () => `<div class="ay-chips h-sims" role="tablist">${SIMS.map(
    (s) => `<button class="ay-chip" data-hs="${s.key}" aria-pressed="${s.key === H.sim.key}">${esc(s.name)} <small>${esc(s.short)}</small></button>`,
  ).join("")}</div>
    <div class="ay-seg h-speed" role="group" aria-label="Speed">
      <button id="hPlay">${H.playing ? "Pause" : "Play"}</button>
      ${[1, 2, 4].map((x) => `<button data-hx="${x}" aria-pressed="${H.speed === x}">${x}x</button>`).join("")}
      <button id="hReset">Restart</button>
    </div>`;

  // ---------- HUD: main value, chart, organ labels ----------
  function hud() {
    const v = H.sim.vars.find((x) => x.key === H.sim.main);
    return `<div class="ay-big h-big"><span id="hTime"></span><b id="hMain"></b><small id="hState">${esc(v.label)}</small></div>
      <div class="h-chart"><canvas id="hChart" width="560" height="220" aria-label="Chart of the simulated values over time"></canvas>
        <div class="h-keys">${H.sim.vars.map((x) => `<span><i style="--c:${x.color}"></i>${esc(x.label)}</span>`).join("")}</div></div>`;
  }
  function labels() {
    const el = $("ayLabels");
    if (!el) return;
    el.innerHTML = [...new Set(H.sim.organs)].map((o) => `<span class="h-lab" data-o="${o}">${esc(ORGANS[o] || o)}</span>`).join("");
  }
  function status(v, x) {
    if (v.lo == null) return "";
    return x < v.lo ? "low" : x > v.hi ? "high" : "normal";
  }
  function drawChart() {
    const c = $("hChart");
    if (!c) return;
    const g = c.getContext("2d"), W = c.width, Hh = c.height, pad = 8;
    g.clearRect(0, 0, W, Hh);
    const hist = H.hist, t0 = Math.max(0, H.s.t - H.sim.window); // fills from the left, then scrolls
    const X = (t) => pad + ((t - t0) / H.sim.window) * (W - 2 * pad);
    // normal band of the main value
    const mv = H.sim.vars.find((x) => x.key === H.sim.main);
    const Y = (v, x) => Hh - pad - ((x - v.min) / (v.max - v.min)) * (Hh - 2 * pad);
    if (mv.lo != null) {
      g.fillStyle = "rgba(79, 209, 139, 0.12)";
      g.fillRect(pad, Y(mv, mv.hi), W - 2 * pad, Y(mv, mv.lo) - Y(mv, mv.hi));
    }
    g.strokeStyle = "rgba(255,255,255,0.08)";
    g.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      g.beginPath();
      g.moveTo(pad, (Hh * i) / 4);
      g.lineTo(W - pad, (Hh * i) / 4);
      g.stroke();
    }
    for (const v of H.sim.vars) {
      g.strokeStyle = v.color;
      g.lineWidth = v.key === H.sim.main ? 3 : 1.6;
      g.globalAlpha = v.key === H.sim.main ? 1 : 0.8;
      g.beginPath();
      hist.forEach((p, i) => {
        const x = X(p.t), y = Math.min(Hh - pad, Math.max(pad, Y(v, p[v.key])));
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      });
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // ---------- side panel ----------
  function controls() {
    return H.sim.controls
      .filter((c) => !c.when || c.when(H.c))
      .map((c) => {
        if (c.type === "seg")
          return `<div class="h-ctl"><span class="h-l">${esc(c.label)}</span><div class="ay-seg wrap" role="group" aria-label="${esc(c.label)}">${c.options
            .map(([v, l]) => `<button data-hc="${c.id}" data-hv="${v}" aria-pressed="${H.c[c.id] === v}">${esc(l)}</button>`)
            .join("")}</div></div>`;
        if (c.type === "range")
          return `<div class="h-ctl"><span class="h-l">${esc(c.label)} <b id="hv-${c.id}">${esc(c.fmt(H.c[c.id]))}</b></span>
            <input type="range" data-hr="${c.id}" min="${c.min}" max="${c.max}" step="${c.step}" value="${H.c[c.id]}" aria-label="${esc(c.label)}"></div>`;
        if (c.type === "chips")
          return `<div class="ay-chips small">${c.options.map(([v, l]) => `<button class="ay-chip" data-hc="${c.id}" data-hv="${v}">${esc(l)}</button>`).join("")}</div>`;
        return `<button class="btn ${c.id === "trigger" ? "" : "secondary"}" data-hb="${c.id}">${esc(c.label)}</button>`;
      })
      .join("");
  }
  function legend() {
    const seen = new Set();
    return H.sim.flows
      .filter((f) => !seen.has(f.label) && seen.add(f.label))
      .map((f) => `<li><i style="--c:${f.color}"></i><div><b>${esc(f.label)}</b><small>${esc(ORGANS[f.from] || "Mouth")} &rarr; ${esc(ORGANS[f.to] || "Mouth")}</small></div><em class="h-rate"><b id="hf-${f.id}"></b></em></li>`)
      .join("");
  }
  function challengeCard() {
    const q = challenge;
    if (!q)
      return `<section class="ay-card game"><h3>Predict the outcome</h3><p class="small">One question for each simulation: predict what happens, then watch the simulation run.</p>
        <div class="row"><button class="btn" id="hqStart">Start challenge</button><span class="small muted">${esc(best())}</span></div></section>`;
    if (q.i >= q.items.length)
      return `<section class="ay-card game"><h3>Challenge complete</h3><div class="ay-result"><b>${q.score}/${q.items.length}</b><span>${q.best ? "New best!" : ""}</span></div>
        <div class="row"><button class="btn" id="hqStart">Play again</button></div></section>`;
    const it = q.items[q.i];
    return `<section class="ay-card game"><span class="small muted">Prediction ${q.i + 1} of ${q.items.length} &middot; score ${q.score}</span>
      <p class="ay-q">${esc(it.q)}</p>
      <div class="ay-opts">${it.order.map((n) => `<button class="btn secondary ${q.picked != null ? (n === it.a ? "right" : n === q.picked ? "wrong" : "") : ""}" data-hq="${n}" ${q.picked != null ? "disabled" : ""}>${esc(it.opts[n])}</button>`).join("")}</div>
      ${q.picked != null ? `<p class="small">${q.picked === it.a ? "<b>Correct.</b> " : "<b>Not quite.</b> "}${esc(it.why)} Watch the simulation.</p>
        <div class="row"><button class="btn" id="hqNext">${q.i === q.items.length - 1 ? "See score" : "Next"}</button></div>` : `<p class="small muted">The simulation is set up and paused. Pick an answer to run it.</p>`}
    </section>`;
  }
  function panel() {
    const r = sim.response();
    lastTitle = r.title;
    return `<section class="ay-card h-resp"><span class="small muted">Simulated response</span><h3 id="hRespT">${esc(r.title)}</h3><p class="small" id="hRespX">${esc(r.text)}</p></section>
      <section class="ay-card"><h3>${esc(H.sim.name)}</h3><div class="h-ctls">${controls()}</div></section>
      ${challengeCard()}
      <section class="ay-card"><h3>What is flowing</h3><ul class="ay-list h-flows">${legend()}</ul>
        <p class="small muted">Particles show each hormone travelling in the blood (through the heart), secretions along ducts and nerve signals down the spinal cord. Brighter organs are more active.</p></section>
      <p class="small muted h-note">Illustrative educational prototype, not a quantitative physiological model. These simplified simulations should be medically reviewed before clinical or assessment use.</p>`;
  }
  function wire() {
    root.querySelectorAll("[data-hs]").forEach((b) => (b.onclick = () => select(b.dataset.hs)));
    root.querySelectorAll("[data-hx]").forEach((b) => (b.onclick = () => ((H.speed = +b.dataset.hx), rerender())));
    if ($("hPlay")) $("hPlay").onclick = () => ((H.playing = !H.playing), rerender());
    if ($("hReset")) $("hReset").onclick = () => (sim.reset(), rerender());
    root.querySelectorAll("[data-hc]").forEach(
      (b) =>
        (b.onclick = () => {
          sim.set(b.dataset.hc, b.dataset.hv);
          rerender();
        }),
    );
    root.querySelectorAll("[data-hr]").forEach((inp) => {
      const id = inp.dataset.hr, ctl = H.sim.controls.find((c) => c.id === id);
      inp.oninput = () => {
        sim.set(id, inp.value);
        $("hv-" + id).textContent = ctl.fmt(+inp.value);
      };
    });
    root.querySelectorAll("[data-hb]").forEach((b) => (b.onclick = () => sim.set(b.dataset.hb)));
    const on = (id, fn) => $(id) && ($(id).onclick = fn);
    on("hqStart", () => {
      challenge = { items: shuffle(SIMS).map((s) => ({ sim: s.key, ...s.quiz, order: shuffle(s.quiz.opts.map((_, n) => n)) })), i: 0, score: 0, picked: null };
      askCurrent();
    });
    on("hqNext", () => {
      challenge.i++;
      challenge.picked = null;
      if (challenge.i >= challenge.items.length) {
        const prev = store.get("hormoneBest") || 0;
        challenge.best = challenge.score > prev;
        if (challenge.best) store.set("hormoneBest", challenge.score);
        H.playing = true;
        rerender();
      } else askCurrent();
    });
    root.querySelectorAll("[data-hq]").forEach(
      (b) =>
        (b.onclick = () => {
          const it = challenge.items[challenge.i];
          challenge.picked = +b.dataset.hq;
          if (challenge.picked === it.a) challenge.score++;
          sim.select(it.sim, it.setup); // run the scenario from the start
          H.playing = true;
          show();
          rerender();
        }),
    );
  }
  function askCurrent() {
    const it = challenge.items[challenge.i];
    const { trigger, ...setup } = it.setup;
    sim.select(it.sim, setup);
    H.playing = false;
    show();
    rerender();
  }
  const best = () => (store.get("hormoneBest") != null ? `Best ${store.get("hormoneBest")}/${SIMS.length}` : "");

  // ---------- per frame ----------
  function tick(dt) {
    sim.tick(dt);
    S.state.hormone = sim.view();
  }
  function update() {
    const v = H.sim.vars.find((x) => x.key === H.sim.main), x = H.s[v.key];
    if (!$("hMain")) return;
    const st = status(v, x);
    $("hMain").textContent = v.rel ? `${Math.round(x * 100)}%` : `${fmt(x, v.digits)} ${v.unit}`;
    $("hMain").style.color = st === "normal" ? "#4fd18b" : st ? "#ff8a65" : v.color;
    $("hState").textContent = `${v.label}${st ? ` · ${st}` : ""}`;
    $("hTime").textContent = `${H.sim.name} · t = ${Math.round(H.s.t)} ${H.sim.unit}${H.playing ? "" : " · paused"}`;
    drawChart();
    const r = sim.response();
    if (r.title !== lastTitle && $("hRespT")) {
      lastTitle = r.title;
      $("hRespT").textContent = r.title;
    }
    if ($("hRespX") && $("hRespX").textContent !== r.text) $("hRespX").textContent = r.text;
    const rates = S.state.hormone?.rates || {}, act = S.state.hormone?.act || {};
    for (const f of H.sim.flows) {
      const b = $("hf-" + f.id);
      if (b) b.style.width = Math.round(100 * (rates[f.id] || 0)) + "%";
    }
    // organ name tags follow the 3D view; tags that would overlap are stacked downwards
    const placed = [];
    [...root.querySelectorAll(".h-lab")]
      .map((el) => ({ el, p: S.screenOf(el.dataset.o) }))
      .sort((a, b) => (a.p?.y ?? 0) - (b.p?.y ?? 0))
      .forEach(({ el, p }) => {
        el.hidden = !p;
        if (!p) return;
        let y = p.y;
        for (const q of placed) if (Math.abs(q.x - p.x) < 120 && Math.abs(q.y - y) < 20) y = q.y + 20;
        placed.push({ x: p.x, y });
        el.style.transform = `translate(${p.x}px, ${y}px)`;
        el.classList.toggle("on", (act[el.dataset.o] || 0) > 0.35);
      });
  }

  return {
    enter: show,
    leave: () => S.setHormone(null),
    bar,
    hud,
    labels,
    panel,
    wire,
    tick,
    update,
    best,
  };
}
