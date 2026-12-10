// QUIZ MANIA (temporary event add-on).
// Guests join with a name, get a player code (AS001...), play the published quizzes and rank on
// their own leaderboard. Nothing here is used by the rest of the app: after the event run
// quiz-mania/sql/remove.sql, delete this folder and the lines marked QUIZ-MANIA elsewhere.
import { supabase } from "../js/supabase.js";
import { $, esc, toast, fmtDur, pct, titleCase, confirmBox } from "../js/session.js";
// The quiz player (and the 3D library behind it) loads only on play.html, which has the "three"
// import map. A static import here would break index.html and leaderboard.html.
const loadPlayer = () => import("../js/assessment.js");

// ---------- guest session (browser only) ----------
const KEY = "qm_player";
export const getPlayer = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
};
const setPlayer = (p) => localStorage.setItem(KEY, JSON.stringify(p));
const clearPlayer = () => localStorage.removeItem(KEY);

async function api(name, args = {}) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    const missing =
      error.code === "PGRST202" ||
      error.code === "42883" ||
      /could not find the function|schema cache/i.test(error.message || "");
    throw new Error(
      missing
        ? "Quiz Mania is not switched on yet. An admin needs to run quiz-mania/sql/install.sql in Supabase."
        : error.message || "Request failed",
    );
  }
  return data;
}

const mmss = (s) => {
  if (s == null) return "-";
  s = Math.round(s);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const initials = (n) =>
  String(n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

// ======================================================================
// Join page (index.html)
// ======================================================================
export async function initJoin() {
  const cur = getPlayer();
  if (cur?.token) {
    try {
      const me = await api("qm_me", { p_token: cur.token });
      return showCode({ ...cur, ...me }, true);
    } catch (e) {
      if (/not switched on/i.test(e.message)) return fail("joinMsg", e.message);
      clearPlayer();
    }
  }
  $("joinView").hidden = false;

  const busy = (btn, on) => (btn.disabled = on);
  $("joinForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("qmName").value.trim();
    if (name.length < 2) return fail("joinMsg", "Enter your name (at least 2 characters).");
    busy($("joinBtn"), true);
    try {
      const p = await api("qm_join", { p_name: name });
      setPlayer(p);
      showCode(p, false);
    } catch (err) {
      fail("joinMsg", err.message);
      busy($("joinBtn"), false);
    }
  });
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = $("qmCode").value.trim(),
      name = $("qmName2").value.trim();
    if (!code || !name) return fail("loginMsg", "Enter your player code and your name.");
    busy($("loginBtn"), true);
    try {
      const p = await api("qm_login", { p_code: code, p_name: name });
      setPlayer(p);
      location.href = "play.html";
    } catch (err) {
      fail("loginMsg", err.message);
      busy($("loginBtn"), false);
    }
  });
  const toggle = (showLogin) => {
    $("joinForm").hidden = showLogin;
    $("loginForm").hidden = !showLogin;
    (showLogin ? $("qmCode") : $("qmName")).focus();
  };
  $("toLogin").onclick = () => toggle(true);
  $("toJoin").onclick = () => toggle(false);
  $("qmName").focus();
}
function fail(id, t) {
  const m = $(id);
  m.textContent = t;
  m.className = "msg error";
}
function showCode(p, returning) {
  $("joinView").hidden = true;
  const v = $("codeView");
  v.hidden = false;
  v.innerHTML = `<span class="qm-eyebrow">${returning ? "Welcome back" : "You're in!"}</span>
    <h1>${esc(p.name)}</h1>
    <div class="qm-code"><span>Your player code</span><b>${esc(p.code)}</b></div>
    <p class="sub">Write this code down. With your name, it signs you back in on any device.</p>
    <div class="row"><a class="btn" href="play.html">Start playing &rarr;</a></div>
    <div class="foot">Not ${esc(p.name)}? <a href="#" id="notMe">Switch player</a></div>`;
  $("notMe").onclick = (e) => {
    e.preventDefault();
    clearPlayer();
    location.reload();
  };
}

// ======================================================================
// Game page (play.html): quiz list, leaderboard tab, player, result
// ======================================================================
let P = null; // { code, name, token }

export async function initPlay() {
  const cur = getPlayer();
  if (!cur?.token) return location.replace("index.html");
  try {
    P = { ...cur, ...(await api("qm_me", { p_token: cur.token })) };
  } catch (e) {
    if (!/not switched on/i.test(e.message)) {
      clearPlayer();
      return location.replace("index.html");
    }
    return showError(e);
  }
  const q = new URLSearchParams(location.search);
  mountTopBar(q.get("tab") === "board" ? "board" : "quizzes");
  try {
    if (q.get("attempt")) return await runPlayer(q.get("attempt"));
    if (q.get("result")) return await showResult(q.get("result"));
    return await showHub(q.get("tab") === "board" ? "board" : "quizzes", q.get("quiz") || "");
  } catch (e) {
    console.error(e);
    showError(e);
  }
}
function showError(e) {
  const v = $("listView");
  v.hidden = false;
  v.innerHTML = `<div class="card"><p class="msg error">${esc(e.message)}</p><a class="btn secondary" href="play.html">Back to Quiz Mania</a></div>`;
}

function mountTopBar(active) {
  const nav = $("nav");
  nav.className = "top";
  nav.innerHTML = `<a class="brand" href="play.html" title="Quiz Mania">
      <img class="brand-logo" src="../assets/brand/sobo-pal-ayush-white.svg" alt="SOBO Pal Ayush" width="114" height="44" />
      <img class="brand-mark" src="../assets/brand/sobo-mark-white.svg" alt="" width="44" height="38" aria-hidden="true" /></a>
    <div class="links">
      <a href="play.html" ${active === "quizzes" ? 'aria-current="page"' : ""}>Quiz Mania</a>
      <a href="play.html?tab=board" ${active === "board" ? 'aria-current="page"' : ""}>Leaderboard</a>
    </div>
    <span class="sp"></span>
    <span class="who" title="Your player code"><span class="avatar">${esc(initials(P.name))}</span>
      <span class="who-txt"><span class="nm">${esc(P.name)}</span><span class="sub">Code ${esc(P.code)}</span></span></span>
    <button class="btn secondary small" id="qmLeave" type="button">Leave</button>`;
  $("qmLeave").onclick = async () => {
    const ok = await confirmBox(
      `<h3 style="margin-top:0">Leave Quiz Mania?</h3><p class="muted">To come back later, sign in with your code <b>${esc(P.code)}</b> and your name.</p>`,
      { ok: "Leave", cancel: "Stay" },
    );
    if (!ok) return;
    clearPlayer();
    location.replace("index.html");
  };
}

// ---------- hub ----------
async function showHub(tab, boardQuiz) {
  const view = $("listView");
  view.hidden = false;
  view.innerHTML = '<p class="muted">Loading quizzes...</p>';
  const quizzes = await api("qm_quizzes", { p_token: P.token });
  const played = quizzes.filter((z) => z.best != null);
  const avg = played.length ? played.reduce((s, z) => s + Number(z.best), 0) / played.length : null;
  const open = quizzes.find((z) => z.in_progress_id);

  view.innerHTML = `
    <div class="assess-head"><div>
      <span class="qm-eyebrow">Live event</span><h1>Quiz Mania</h1>
      <p class="muted">Play the quizzes, climb the board. Playing as <b>${esc(P.name)}</b> &middot; code <span class="qm-codechip">${esc(P.code)}</span></p>
    </div></div>
    <section class="grid assess-stats">
      <div class="stat"><b>${quizzes.length}</b><span>Quizzes</span></div>
      <div class="stat ok"><b>${played.length}</b><span>Played</span></div>
      <div class="stat"><b>${avg == null ? "&mdash;" : pct(avg.toFixed(1))}</b><span>Your average</span></div>
    </section>
    ${open ? `<div class="resume-banner"><span class="pulse-dot"></span><div><b>${esc(open.title)}</b> is in progress<span class="muted small"> &middot; the timer keeps running</span></div><a class="btn small" href="play.html?attempt=${open.in_progress_id}">Resume &rarr;</a></div>` : ""}
    <div class="tabs qm-tabs" role="tablist" id="qmTabs">
      <button role="tab" data-v="quizzes" aria-selected="${tab === "quizzes"}">Quizzes <span class="tab-n">${quizzes.length}</span></button>
      <button role="tab" data-v="board" aria-selected="${tab === "board"}">Leaderboard</button>
    </div>
    <div id="tabQuizzes" ${tab === "quizzes" ? "" : "hidden"}>
      <div class="grid cards">${quizzes.length ? quizzes.map(card).join("") : '<div class="empty card">No quizzes are live yet. Check back in a moment.</div>'}</div>
    </div>
    <div id="tabBoard" ${tab === "board" ? "" : "hidden"}><section class="card" id="qmBoard"></section>
      <p class="small muted" style="margin-top:10px">Big-screen view: <a href="leaderboard.html" target="_blank" rel="noopener">open the projector leaderboard</a></p></div>`;

  let board = null;
  const showTab = (t) => {
    $("qmTabs").querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", b.dataset.v === t));
    $("tabQuizzes").hidden = t !== "quizzes";
    $("tabBoard").hidden = t !== "board";
    $("nav").querySelectorAll(".links a").forEach((a, i) =>
      i === (t === "board" ? 1 : 0) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"),
    );
    history.replaceState(null, "", t === "board" ? "play.html?tab=board" : "play.html");
    if (t === "board" && !board) board = mountBoard($("qmBoard"), { token: P.token, quiz: boardQuiz, auto: 20000 });
  };
  $("qmTabs").onclick = (e) => {
    const b = e.target.closest("button[data-v]");
    if (b) showTab(b.dataset.v);
  };
  // the top-bar links switch tabs without reloading
  $("nav").querySelectorAll(".links a").forEach((a, i) =>
    (a.onclick = (e) => {
      e.preventDefault();
      showTab(i ? "board" : "quizzes");
    }),
  );
  if (tab === "board") showTab("board");
  view.querySelectorAll("[data-start]").forEach(
    (b) => (b.onclick = () => startFlow(quizzes.find((z) => z.id === b.dataset.start))),
  );
}

const DIFF_CHIP = { EASY: "ok", MEDIUM: "mid", HARD: "bad" };
function card(z) {
  const used = z.attempts_used >= z.max_attempts && !z.in_progress_id;
  let action;
  if (z.in_progress_id) action = `<a class="btn" href="play.html?attempt=${z.in_progress_id}">Resume</a>`;
  else if (!z.question_count) action = '<button class="btn" disabled>No questions yet</button>';
  else if (used) action = '<button class="btn" disabled>Played</button>';
  else action = `<button class="btn" data-start="${z.id}">${z.attempts_used ? "Play again" : "Play"}</button>`;
  const last = z.last_attempt_id
    ? `<a class="btn secondary" href="play.html?result=${z.last_attempt_id}">Your result</a>`
    : "";
  const best = z.best != null ? Number(z.best) : null;
  return `<div class="card quiz-card">
    <div class="row sp"><span class="chip ${best != null ? "ok" : ""}">${best != null ? `Best ${pct(best)}` : "Not played"}</span>${
      z.difficulty ? `<span class="diff ${DIFF_CHIP[z.difficulty] || ""}"><i></i><i></i><i></i>${titleCase(z.difficulty)}</span>` : ""
    }</div>
    <div>${z.category ? `<span class="qcat">${esc(z.category)}</span>` : ""}<h3>${esc(z.title)}</h3>${z.description ? `<p class="muted small qdesc">${esc(z.description)}</p>` : ""}</div>
    <div class="qmeta">
      <div><b>${z.question_count}</b><span>questions</span></div>
      <div><b>${fmtDur(z.duration_seconds)}</b><span>time limit</span></div>
      <div><b>${z.max_attempts}</b><span>attempt${z.max_attempts > 1 ? "s" : ""}</span></div>
    </div>
    <div class="foot">${action}${last}</div></div>`;
}

async function startFlow(z) {
  const ok = await confirmBox(
    `<span class="qcat">Quiz Mania</span><h3 style="margin-top:4px;font-size:1.2rem">${esc(z.title)}</h3>
     <div class="qmeta" style="margin:14px 0"><div><b>${z.question_count}</b><span>questions</span></div><div><b>${fmtDur(z.duration_seconds)}</b><span>time limit</span></div></div>
     <ul class="brief"><li>The timer starts now and keeps running if you leave the page.</li>
     <li>Higher score wins; on a tie, the faster time wins.</li>
     ${z.max_attempts === 1 ? "<li>You get <b>one</b> attempt at this quiz.</li>" : ""}
     <li>Use <kbd>&larr;</kbd> <kbd>&rarr;</kbd> to move between questions.</li></ul>`,
    { ok: "Start quiz" },
  );
  if (!ok) return;
  try {
    const id = await api("qm_start", { p_token: P.token, p_quiz: z.id });
    location.href = "play.html?attempt=" + id;
  } catch (e) {
    toast(e.message, "error");
  }
}

// ---------- player (same question renderer as the Assessment page) ----------
async function runPlayer(attemptId) {
  const { mountScene, QuestionView, IS3D } = await loadPlayer();
  const data = await api("qm_get_attempt", { p_token: P.token, p_attempt: attemptId });
  if (data.done) return location.replace("play.html?result=" + data.attempt_id);
  const quiz = data.quiz,
    questions = data.questions;
  if (!questions.length) throw new Error("This quiz has no questions.");
  const answers = new Map(
    questions.map((qq) => [
      qq.id,
      {
        answer: data.answers?.[qq.id]?.answer || null,
        flagged: !!data.answers?.[qq.id]?.flagged,
        feedback: data.answers?.[qq.id]?.feedback || null,
      },
    ]),
  );
  const immediate = !!quiz.immediate_feedback;
  const has3D = questions.some((qq) => IS3D.has(qq.type));
  const skew = new Date(data.attempt.server_now).getTime() - Date.now();
  const deadline = new Date(data.attempt.deadline).getTime();

  $("listView").hidden = true;
  const pv = $("playerView");
  pv.hidden = false;
  pv.innerHTML = `<div class="player ${has3D ? "" : "no3d"}" id="player">
    <div class="bar-top"><h2>${esc(quiz.title)} <span class="qm-codechip">${esc(P.code)}</span></h2><span id="saveState"></span><span class="timer" id="timer">--:--</span></div>
    <aside class="card qnav"><h4>Questions</h4><div class="qgrid" id="qgrid"></div>
      <div class="legend"><i style="background:var(--ok-bg);border:1px solid #34d399"></i>Answered<br><i style="border:1px solid rgba(255,255,255,.2)"></i>Unanswered<br><span style="color:#f87171">&#9873;</span> Marked for review</div>
      <p class="small" id="counts" style="margin-top:10px"></p></aside>
    <section class="card" id="qpane"></section>
    <div id="stage"></div></div>`;

  let scene = null,
    idx = 0;
  const pane = $("qpane");
  const qv = new QuestionView(pane, null);
  qv.fallbackSystem = quiz.system_id;
  const ensureScene = async () => {
    if (!scene && has3D) scene = await mountScene($("stage"));
    return scene;
  };

  // ---- saving ----
  const dirty = new Set();
  let saving = false,
    retry = null;
  const setSave = (t, err) => {
    const e = $("saveState");
    e.textContent = t;
    e.className = err ? "err" : "";
  };
  async function flush() {
    if (saving || !dirty.size) return true;
    saving = true;
    setSave("Saving...");
    try {
      for (const qid of [...dirty]) {
        const a = answers.get(qid);
        const res = await api("qm_save_answer", {
          p_token: P.token,
          p_attempt: attemptId,
          p_question: qid,
          p_answer: a.answer,
          p_flagged: a.flagged,
        });
        dirty.delete(qid);
        if (res?.feedback) a.feedback = res.feedback;
      }
      setSave("All changes saved");
      return true;
    } catch (e) {
      console.error(e);
      if (/Time is up/i.test(e.message)) {
        setSave("Time is up", true);
        return false;
      }
      setSave("Save failed - retrying...", true);
      clearTimeout(retry);
      retry = setTimeout(flush, 4000);
      return false;
    } finally {
      saving = false;
    }
  }
  let debounce = null;
  const schedule = (ms = 500) => {
    clearTimeout(debounce);
    debounce = setTimeout(flush, ms);
  };
  function onAnswer(ans, { commit }) {
    const qq = questions[idx],
      a = answers.get(qq.id);
    a.answer = ans;
    renderNav();
    if (!commit) {
      a.draft = true;
      return;
    }
    a.draft = false;
    dirty.add(qq.id);
    if (immediate) flush().then(() => render());
    else schedule();
  }
  function commitDrafts() {
    let any = false;
    questions.forEach((qq) => {
      const a = answers.get(qq.id);
      if (a.draft && a.answer && Object.keys(a.answer).length && !a.feedback) {
        dirty.add(qq.id);
        any = true;
      }
      a.draft = false;
    });
    return any;
  }
  const hasAns = (qq) => {
    const a = answers.get(qq.id).answer;
    return a && Object.keys(a).length;
  };

  // ---- rendering ----
  function renderNav() {
    $("qgrid").innerHTML = questions
      .map((qq, i) => {
        const a = answers.get(qq.id);
        return `<button data-i="${i}" class="${hasAns(qq) ? "answered" : ""} ${a.flagged ? "flagged" : ""} ${i === idx ? "current" : ""}" aria-label="Question ${i + 1}">${i + 1}</button>`;
      })
      .join("");
    $("qgrid").querySelectorAll("button").forEach((b) => (b.onclick = () => go(+b.dataset.i)));
    const done = questions.filter(hasAns).length,
      fl = questions.filter((qq) => answers.get(qq.id).flagged).length;
    $("counts").innerHTML = `<b>${done}</b> answered &middot; <b>${questions.length - done}</b> unanswered &middot; <b>${fl}</b> flagged`;
  }
  async function render() {
    const qq = questions[idx],
      a = answers.get(qq.id);
    renderNav();
    $("player").classList.toggle("no3d", !IS3D.has(qq.type));
    if (IS3D.has(qq.type)) qv.scene = await ensureScene();
    const locked = immediate && !!a.feedback;
    await qv.render(qq, {
      answer: a.answer,
      locked,
      feedback: locked ? a.feedback : null,
      immediate,
      index: idx + 1,
      total: questions.length,
      onAnswer,
    });
    const bar = document.createElement("div");
    bar.className = "controls";
    bar.innerHTML = `<button class="btn secondary" id="prev" ${idx === 0 ? "disabled" : ""}>&larr; Previous</button>
      <button class="btn secondary flag ${a.flagged ? "on" : ""}" id="flag">&#9873; ${a.flagged ? "Marked for review" : "Mark for review"}</button><span class="sp"></span>
      ${idx < questions.length - 1 ? '<button class="btn" id="next">Next &rarr;</button>' : ""}<button class="btn ${idx < questions.length - 1 ? "secondary" : ""}" id="submit">Submit quiz</button>`;
    pane.appendChild(bar);
    $("prev").onclick = () => go(idx - 1);
    $("next") && ($("next").onclick = () => go(idx + 1));
    $("submit").onclick = () => submit(false);
    $("flag").onclick = () => {
      a.flagged = !a.flagged;
      dirty.add(qq.id);
      schedule(300);
      render();
    };
  }
  const go = (i) => {
    if (i < 0 || i >= questions.length) return;
    if (commitDrafts()) flush();
    idx = i;
    render();
  };
  document.addEventListener("keydown", (e) => {
    if (/input|select|textarea/i.test(e.target.tagName) || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight") go(idx + 1);
    if (e.key === "ArrowLeft") go(idx - 1);
  });

  // ---- timer ----
  const warned = new Set();
  let finishing = false;
  const tick = setInterval(() => {
    const left = Math.max(0, Math.round((deadline - (Date.now() + skew)) / 1000)),
      t = $("timer");
    if (!t) return;
    t.textContent = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
    t.className = "timer " + (left <= 60 ? "danger" : left <= 300 ? "warn" : "");
    [
      [300, "5 minutes left"],
      [60, "1 minute left!"],
      [30, "30 seconds left!"],
    ].forEach(([s, msg]) => {
      if (left <= s && left > 0 && !warned.has(s) && quiz.duration_seconds > s * 1.5) {
        warned.add(s);
        toast(msg, s <= 60 ? "error" : "");
      }
    });
    if (left === 0 && !finishing) {
      finishing = true;
      toast("Time is up. Submitting your answers...", "error");
      submit(true);
    }
  }, 250);

  // ---- submit ----
  async function submit(auto) {
    if (!auto) {
      const un = questions.filter((qq) => !hasAns(qq)).length;
      const ok = await confirmBox(
        `<h3>Submit quiz?</h3><p>${un ? `<b>${un}</b> question${un > 1 ? "s are" : " is"} unanswered. ` : "All questions are answered. "}You cannot change answers after submitting.</p>`,
        { ok: "Submit", cancel: "Keep working" },
      );
      if (!ok) return;
    }
    finishing = true;
    clearInterval(tick);
    $("submit") && ($("submit").disabled = true);
    commitDrafts();
    await flush();
    try {
      await api("qm_submit", { p_token: P.token, p_attempt: attemptId });
      window.onbeforeunload = null;
      location.replace("play.html?result=" + attemptId);
    } catch (e) {
      finishing = false;
      toast(e.message, "error");
      $("submit") && ($("submit").disabled = false);
    }
  }
  window.onbeforeunload = () => (dirty.size ? "Your latest answers are still saving." : undefined);
  render();
}

// ---------- result ----------
async function showResult(attemptId) {
  const { TYPE_LABEL } = await loadPlayer();
  const r =await api("qm_result", { p_token: P.token, p_attempt: attemptId });
  const view = $("listView");
  view.hidden = false;
  const right = r.questions.filter((q) => q.correct).length;
  const passed = Number(r.percentage) >= Number(r.passing_score || 0);
  view.innerHTML = `
    <div class="card qm-result">
      <span class="qm-eyebrow">Quiz Mania &middot; ${r.status === "TIMEOUT" ? "time ran out" : "finished"}</span>
      <h1>${esc(r.title)}</h1>
      <div class="qm-score ${passed ? "ok" : ""}"><b>${pct(r.percentage)}</b><span>${Number(r.score)} of ${Number(r.total)} points</span></div>
      <section class="grid assess-stats">
        <div class="stat ok"><b>${r.rank ? "#" + r.rank : "&mdash;"}</b><span>Rank of ${r.players || 0}</span></div>
        <div class="stat"><b>${right} / ${r.questions.length}</b><span>Correct</span></div>
        <div class="stat"><b>${mmss(r.time_s)}</b><span>Time taken</span></div>
      </section>
      <div class="row" style="margin-top:16px">
        <a class="btn" href="play.html?tab=board&quiz=${r.quiz_id}">See the leaderboard &rarr;</a>
        <a class="btn secondary" href="play.html">Back to quizzes</a>
      </div>
    </div>
    <section class="card" style="margin-top:16px"><h3 style="margin-top:0">Your answers</h3>
      <ol class="qm-review">${r.questions
        .map(
          (q) => `<li class="${q.correct ? "ok" : q.earned > 0 ? "mid" : "bad"}">
            <span class="qm-mark">${q.correct ? "&#10003;" : q.earned > 0 ? "&frac12;" : "&#10007;"}</span>
            <div><b>${esc(q.text)}</b>
              <div class="small muted">${esc(TYPE_LABEL[q.type] || q.type)} &middot; ${Number(q.earned)} / ${q.points} pt${q.points > 1 ? "s" : ""}${q.answered ? "" : " &middot; not answered"}</div>
              ${q.explanation ? `<p class="small qm-expl">${esc(q.explanation)}</p>` : ""}</div></li>`,
        )
        .join("")}</ol></section>`;
}

// ======================================================================
// Leaderboard (play.html tab + leaderboard.html projector view)
// ======================================================================
export async function mountBoard(el, { token = null, quiz = "", auto = 0, limit = 20 } = {}) {
  el.classList.add("lb");
  el.innerHTML = `<div class="lb-head">
      <div><span class="lb-eyebrow">Quiz Mania</span><h3>Leaderboard</h3></div>
      <svg class="lb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>
    </div>
    <div class="lb-controls"><select class="lb-select" aria-label="Leaderboard for"><option value="">Overall (total points)</option></select>
      <span class="lb-scope qm-updated"></span></div>
    <div class="lb-body" aria-live="polite"><p class="muted small">Loading...</p></div>`;
  const sel = el.querySelector(".lb-select"),
    body = el.querySelector(".lb-body"),
    stamp = el.querySelector(".qm-updated");
  try {
    const titles = await api("qm_quiz_titles");
    sel.insertAdjacentHTML(
      "beforeend",
      titles.map((t) => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join(""),
    );
  } catch (e) {
    body.innerHTML = `<p class="msg error small">${esc(e.message)}</p>`;
    return;
  }
  if (quiz && [...sel.options].some((o) => o.value === quiz)) sel.value = quiz;
  sel.onchange = () => load();

  let tok = 0;
  async function load() {
    const t = ++tok,
      q = sel.value;
    try {
      const rows = await api("qm_leaderboard", { p_quiz: q || null, p_token: token, p_limit: limit });
      if (t !== tok) return;
      stamp.textContent = "Updated " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      if (!rows.length) {
        body.innerHTML = `<div class="lb-empty"><b>No results yet</b><span>Finish a quiz to be the first name on the board.</span></div>`;
        return;
      }
      let prev = 0;
      body.innerHTML = `<ol class="lb-list">${rows
        .map((r) => {
          const rank = Number(r.rank);
          const gap = rank > limit && prev && rank > prev + 1 ? '<li class="lb-gap" aria-hidden="true">&middot;&middot;&middot;</li>' : "";
          prev = rank;
          const sub = q
            ? `Time ${mmss(r.time_s)}`
            : `${r.quizzes} quiz${r.quizzes == 1 ? "" : "zes"} &middot; avg ${pct(r.pct)} &middot; ${mmss(r.time_s)}`;
          const val = q ? `${pct(r.pct).replace("%", "")}<small>%</small>` : `${Number(r.points)}<small>pts</small>`;
          return `${gap}<li class="lb-row${r.is_me ? " me" : ""}${rank <= 3 ? " top" : ""}">
            <span class="lb-pos${rank <= 3 ? " m" + rank : ""}">${rank}</span>
            <span class="lb-av" aria-hidden="true">${esc(initials(r.name))}</span>
            <span class="lb-who"><b>${esc(r.name)} <span class="qm-codechip">${esc(r.code)}</span>${r.is_me ? ' <span class="lb-you">You</span>' : ""}</b><span>${sub}</span></span>
            <span class="lb-val">${val}</span></li>`;
        })
        .join("")}</ol>
        <p class="lb-note">${q ? "Best attempt per player; ties go to the faster time." : "Sum of each player's best points per quiz; ties go to the lower total time."}</p>`;
    } catch (e) {
      if (t === tok) body.innerHTML = `<p class="msg error small">Could not load the leaderboard: ${esc(e.message)}</p>`;
    }
  }
  await load();
  if (auto) setInterval(() => !document.hidden && load(), auto);
  return { refresh: load };
}

export function initBoardPage() {
  const p = getPlayer();
  mountBoard($("board"), { token: p?.token || null, quiz: new URLSearchParams(location.search).get("quiz") || "", auto: 15000, limit: 50 });
}
