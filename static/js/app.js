// Sanket in the browser: webcam, MediaPipe hand tracking, and the three modes
// (Learn, Record, Play). Hand tracking runs locally; frames go to the server
// (and on to Claude) only when the learner asks the coach.

import { featurize, classify, matchTarget, MATCH_THRESHOLD } from "./features.js";
import * as Game from "./game.js";
import { SHAPES, simulatedHands } from "./simulate.js";

const VISION = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/vision_bundle.mjs";
const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const STORE = "sanket.recordings.v1";
const SETTINGS = "sanket.settings.v1";
const MASTERY = "sanket.mastery.v1";
const FRAMES_PER_RECORDING = 36;
const SIMULATE = new URLSearchParams(location.search).has("simulate");

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const state = {
  signs: [],
  byId: {},
  referenceUrl: "",
  config: { demo_mode: false },
  mode: "learn",
  category: "alphabet",
  selected: null,
  recordings: load(STORE, {}),
  settings: { leftHanded: false, lang: "en", ...load(SETTINGS, {}) },
  mastery: load(MASTERY, {}),
  landmarker: null,
  sample: null, // latest feature vector
  hands: [],
  recording: null, // { signId, frames, snapshot, until }
  game: null,
  learnHold: null,
  learnArmed: true,
};

function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    toast("Your browser's storage is full. Delete some recordings or export them first.");
  }
}

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 4000);
}

function templates() {
  const out = [];
  for (const [signId, rec] of Object.entries(state.recordings)) for (const f of rec.frames) out.push({ signId, ...f });
  return out;
}

const recordedIds = () => Object.keys(state.recordings).filter((id) => state.byId[id]);

// ---------------------------------------------------------------- camera

async function startCamera() {
  if (SIMULATE) return startSimulator();
  const video = $("#video");
  $("#cam-status").textContent = "Starting camera…";
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
    await video.play();
  } catch (e) {
    $("#cam-status").textContent = "Camera blocked. Allow camera access in your browser and reload.";
    return;
  }
  $("#cam-status").textContent = "Loading hand tracking…";
  const { FilesetResolver, HandLandmarker } = await import(VISION);
  const files = await FilesetResolver.forVisionTasks(WASM);
  const opts = (delegate) => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numHands: 2, minHandDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  try {
    state.landmarker = await HandLandmarker.createFromOptions(files, opts("GPU"));
  } catch {
    state.landmarker = await HandLandmarker.createFromOptions(files, opts("CPU"));
  }
  $("#cam-status").textContent = "";
  $("#start-camera").hidden = true;
  requestAnimationFrame(loop);
}

let lastVideoTime = -1;
function loop() {
  const video = $("#video");
  if (video.currentTime !== lastVideoTime && video.readyState >= 2) {
    lastVideoTime = video.currentTime;
    const res = state.landmarker.detectForVideo(video, performance.now());
    state.hands = res.landmarks.map((landmarks, i) => ({ landmarks, handedness: res.handedness[i]?.[0]?.categoryName }));
    state.sample = featurize(state.hands, { mirror: state.settings.leftHanded });
    draw();
    tick(performance.now());
  }
  requestAnimationFrame(loop);
}

// Simulator: no camera, keys 1 to 6 pick a synthetic hand shape, 0 hides the hands.
function startSimulator() {
  state.landmarker = "simulated";
  state.simShape = "1";
  $("#start-camera").hidden = true;
  $("#cam-status").textContent = "";
  $("#sim-help").hidden = false;
  $("#sim-help").textContent = "Simulator: press 1 to 6 to change hand shape, 0 to hide hands. " +
    Object.entries(SHAPES).map(([k, v]) => `${k} ${v.name}`).join(" · ");
  addEventListener("keydown", (e) => {
    if (e.target.matches("input, select, textarea")) return;
    if (e.key === "0" || SHAPES[e.key]) state.simShape = e.key;
  });
  const step = () => {
    const now = performance.now();
    state.hands = simulatedHands(state.simShape, now);
    state.sample = featurize(state.hands, { mirror: state.settings.leftHanded });
    draw();
    tick(now);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const CONNECTIONS = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];

function draw() {
  const c = $("#overlay");
  const video = $("#video");
  c.width = video.videoWidth || 640;
  c.height = video.videoHeight || 480;
  const g = c.getContext("2d");
  g.clearRect(0, 0, c.width, c.height);
  for (const h of state.hands) {
    g.strokeStyle = "rgba(255,255,255,0.85)";
    g.lineWidth = 3;
    for (const [a, b] of CONNECTIONS) {
      g.beginPath();
      g.moveTo(h.landmarks[a].x * c.width, h.landmarks[a].y * c.height);
      g.lineTo(h.landmarks[b].x * c.width, h.landmarks[b].y * c.height);
      g.stroke();
    }
    g.fillStyle = "#ff7a1a";
    for (const p of h.landmarks) {
      g.beginPath();
      g.arc(p.x * c.width, p.y * c.height, 4, 0, Math.PI * 2);
      g.fill();
    }
  }
  $("#hand-count").textContent = state.hands.length ? `${state.hands.length} hand${state.hands.length > 1 ? "s" : ""} seen` : "No hands seen";
}

/** The current webcam frame as a JPEG data URL, exactly as the camera sees it (not mirrored). */
function snapshot(width = 480) {
  const video = $("#video");
  const c = document.createElement("canvas");
  c.width = width;
  c.height = Math.round((video.videoHeight / video.videoWidth) * width) || 360;
  const g = c.getContext("2d");
  if (SIMULATE) {
    c.height = Math.round(width * 0.75);
    g.fillStyle = "#2a2421";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage($("#overlay"), 0, 0, c.width, c.height);
  } else g.drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.75);
}

function setMeter(score, correct) {
  $("#meter-fill").style.width = `${Math.round(score * 100)}%`;
  $("#meter-fill").classList.toggle("good", !!correct);
  $("#meter-label").textContent = `${Math.round(score * 100)}% match`;
}

// ---------------------------------------------------------------- per frame

function tick(now) {
  if (state.recording) return tickRecording(now);
  const t = templates();
  if (state.mode === "learn" && state.selected) {
    if (!state.recordings[state.selected]) return setMeter(0, false);
    const m = matchTarget(state.sample, t, state.selected);
    setMeter(m.score, m.correct);
    // A green hold counts once; drop the sign (or change it) before it can count again.
    if (m.correct && state.learnArmed) {
      state.learnHold ??= now;
      if (now - state.learnHold > 800) {
        state.learnHold = null;
        state.learnArmed = false;
        state.mastery[state.selected] = (state.mastery[state.selected] || 0) + 1;
        save(MASTERY, state.mastery);
        celebrate(`${state.byId[state.selected].label} ✓`);
        renderGrid();
        renderStars();
      }
    } else if (!m.correct) {
      state.learnHold = null;
      state.learnArmed = true;
    }
  } else if (state.mode === "play" && state.game) {
    const g = state.game;
    if (Game.isOver(g, now)) return endGame();
    const m = matchTarget(state.sample, t, g.target);
    setMeter(m.score, m.correct);
    const ev = Game.update(g, now, m.correct);
    if (ev) celebrate(`+${ev.points}`);
    renderGame(now);
  } else if (state.mode === "record") {
    const r = classify(state.sample, t);
    $("#record-guess").textContent = r ? `Sanket thinks this is: ${state.byId[r.signId]?.label} (${Math.round(r.score * 100)}%)` : "";
  }
}

function celebrate(text) {
  const el = $("#burst");
  el.textContent = text;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
}

// ---------------------------------------------------------------- record

function startRecording() {
  const id = $("#record-sign").value;
  if (!state.landmarker) return toast("Start the camera first.");
  let n = 3;
  $("#record-btn").disabled = true;
  $("#record-status").textContent = `Get ready… ${n--}`;
  const countdown = setInterval(() => {
    $("#record-status").textContent = n > 0 ? `Get ready… ${n}` : "Recording: hold the sign steady";
    if (n-- <= 0) {
      clearInterval(countdown);
      state.recording = { signId: id, frames: [], snapshot: null, until: performance.now() + 6000 };
    }
  }, 700);
}

function tickRecording(now) {
  const r = state.recording;
  if (state.sample) {
    if (r.frames.length % 3 === 0 && !r.snapshot && r.frames.length >= 6) r.snapshot = snapshot();
    r.frames.push({ handCount: state.sample.handCount, vec: state.sample.vec.map((v) => Math.round(v * 1000) / 1000) });
  }
  setMeter(r.frames.length / FRAMES_PER_RECORDING, false);
  if (r.frames.length >= FRAMES_PER_RECORDING || now > r.until) finishRecording();
}

function finishRecording() {
  const r = state.recording;
  state.recording = null;
  $("#record-btn").disabled = false;
  if (r.frames.length < 8) {
    $("#record-status").textContent = "I couldn't see your hands clearly. Move back a little, light your hands well and try again.";
    return;
  }
  // Keep the most common hand count, so a frame where one hand dropped out doesn't pollute the examples.
  const counts = {};
  r.frames.forEach((f) => (counts[f.handCount] = (counts[f.handCount] || 0) + 1));
  const hc = Number(Object.keys(counts).reduce((a, b) => (counts[a] >= counts[b] ? a : b)));
  state.recordings[r.signId] = { frames: r.frames.filter((f) => f.handCount === hc), snapshot: r.snapshot || snapshot(), recordedAt: new Date().toISOString() };
  save(STORE, state.recordings);
  $("#record-status").textContent = `Saved ${state.byId[r.signId].label} (${hc} hand${hc > 1 ? "s" : ""}).`;
  setMeter(0, false);
  renderGrid();
  renderRecordList();
  // Move on to the next sign in the list that isn't recorded yet.
  const sel = $("#record-sign");
  const next = [...sel.options].find((o) => !state.recordings[o.value] && o.index > sel.selectedIndex);
  if (next) sel.value = next.value;
  renderRecordPreview();
}

function renderRecordList() {
  const ids = recordedIds();
  $("#record-count").textContent = `${ids.length} of ${state.signs.length} signs recorded`;
  $("#record-list").innerHTML = ids
    .map((id) => `<li><img src="${state.recordings[id].snapshot}" alt=""><span>${esc(state.byId[id].label)}</span><button data-del="${id}" title="Delete">✕</button></li>`)
    .join("");
}

function renderRecordPreview() {
  const id = $("#record-sign").value;
  const rec = state.recordings[id];
  $("#record-preview").innerHTML = rec ? `<img src="${rec.snapshot}" alt="Your recording"><small>Recorded. Recording again replaces it.</small>` : "<small>Not recorded yet.</small>";
}

function exportPack() {
  const includePictures = $("#export-pictures").checked;
  const pack = { app: "sanket", version: 1, exportedAt: new Date().toISOString(), recordings: {} };
  for (const [id, rec] of Object.entries(state.recordings)) pack.recordings[id] = { frames: rec.frames, ...(includePictures ? { snapshot: rec.snapshot } : {}) };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(pack)], { type: "application/json" }));
  a.download = "sanket-signs.json";
  a.click();
}

async function importPack(file) {
  try {
    const pack = JSON.parse(await file.text());
    if (pack.app !== "sanket" || typeof pack.recordings !== "object") throw new Error();
    let n = 0;
    for (const [id, rec] of Object.entries(pack.recordings)) {
      if (!state.byId[id] || !Array.isArray(rec.frames)) continue;
      const frames = rec.frames.filter((f) => (f.handCount === 1 || f.handCount === 2) && Array.isArray(f.vec)).slice(0, 200);
      if (!frames.length) continue;
      const snap = typeof rec.snapshot === "string" && rec.snapshot.startsWith("data:image/") ? rec.snapshot : state.recordings[id]?.snapshot || null;
      state.recordings[id] = { frames, snapshot: snap, recordedAt: pack.exportedAt || null };
      n++;
    }
    save(STORE, state.recordings);
    renderGrid();
    renderRecordList();
    toast(`Imported ${n} signs.`);
  } catch {
    toast("That file isn't a Sanket sign pack.");
  }
}

// ---------------------------------------------------------------- learn

function renderGrid() {
  const list = state.signs.filter((s) => s.category === state.category);
  $("#sign-grid").innerHTML = list
    .map((s) => {
      const rec = state.recordings[s.id] ? " recorded" : "";
      const stars = Math.min(3, state.mastery[s.id] || 0);
      return `<button class="sign${rec}${state.selected === s.id ? " active" : ""}" data-sign="${s.id}" title="${esc(s.hindi || s.label)}">
        <span class="lbl">${esc(s.label)}</span><span class="stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</span></button>`;
    })
    .join("");
}

function renderLearnCard() {
  const s = state.byId[state.selected];
  const card = $("#learn-card");
  if (!s) {
    card.innerHTML = `<p class="muted">Pick a sign to practise.</p>`;
    return;
  }
  const rec = state.recordings[s.id];
  card.innerHTML = `
    <div class="card-head"><h2>${esc(s.label)}</h2>${s.hindi ? `<span class="hindi">${esc(s.hindi)}</span>` : ""}</div>
    ${rec?.snapshot ? `<figure><img src="${rec.snapshot}" alt="Reference for ${esc(s.label)}"><figcaption>Your reference recording (as the camera sees it)</figcaption></figure>`
      : `<p class="notice">No reference recorded for this sign yet. Watch the official ISLRTC video, then record it in <b>Record signs</b> so Sanket can score you.</p>`}
    <p class="muted">Hold the sign until the meter turns green, then relax your hands. Three green holds earn three stars.</p>
    <p id="learn-stars" class="stars-big"></p>
    <p><a href="${esc(state.referenceUrl)}" target="_blank" rel="noopener">Official ISL reference (ISLRTC) ↗</a></p>
    <button id="ask-coach" class="primary">Ask the coach (Claude)</button>
    <div id="coach-out"></div>`;
  $("#ask-coach").onclick = askCoach;
  renderStars();
}

function renderStars() {
  const el = $("#learn-stars");
  if (!el || !state.selected) return;
  const n = Math.min(3, state.mastery[state.selected] || 0);
  el.textContent = "★".repeat(n) + "☆".repeat(3 - n);
}

const VERDICT = { looks_right: ["✅", "Looks right"], close: ["🟡", "Close"], not_yet: ["🔁", "Not yet"], cant_see_hands: ["👀", "I can't see your hands"] };

async function askCoach() {
  if (!state.landmarker) return toast("Start the camera first.");
  const id = state.selected;
  const out = $("#coach-out");
  const btn = $("#ask-coach");
  btn.disabled = true;
  out.innerHTML = `<p class="muted">Hold your sign… taking a picture in 1 second.</p>`;
  await new Promise((r) => setTimeout(r, 1000));
  const m = matchTarget(state.sample, templates(), id);
  const body = { sign_id: id, frame: snapshot(), reference: state.recordings[id]?.snapshot || null, match_score: state.recordings[id] ? m.score : null, lang: state.settings.lang };
  out.innerHTML = `<p class="muted">The coach is looking…</p>`;
  try {
    const r = await fetch("/api/coach", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.detail || "Something went wrong.");
    const [icon, word] = VERDICT[data.verdict];
    out.innerHTML = `<div class="coach ${data.verdict}">
      <div class="verdict">${icon} ${word} <small>(${esc(data.confidence)} confidence)</small></div>
      <p>${esc(data.what_i_see)}</p>
      ${data.fixes.length ? `<ol>${data.fixes.map((f) => `<li>${esc(f)}</li>`).join("")}</ol>` : ""}
      <p class="cheer">${esc(data.encouragement)}</p></div>`;
  } catch (e) {
    out.innerHTML = `<p class="error">${esc(e.message)}</p>`;
  } finally {
    btn.disabled = false;
  }
}

// ---------------------------------------------------------------- play

function startGame() {
  const ids = recordedIds();
  if (ids.length < 3) return toast("Record at least 3 signs first (in Record signs), then play.");
  if (!state.landmarker) return toast("Start the camera first.");
  state.game = Game.createGame(ids, performance.now());
  $("#play-intro").hidden = true;
  $("#play-results").hidden = true;
  $("#play-live").hidden = false;
}

function renderGame(now) {
  const g = state.game;
  const s = state.byId[g.target];
  $("#target").textContent = s.label;
  $("#target-hindi").textContent = s.hindi || "";
  const ref = state.recordings[g.target]?.snapshot;
  $("#target-ref").src = ref || "";
  $("#target-ref").hidden = !ref || !$("#show-hints").checked;
  $("#score").textContent = g.score;
  $("#streak").textContent = g.streak ? `🔥 ${g.streak}` : "0";
  $("#timer").textContent = Math.ceil(Game.timeLeft(g, now) / 1000);
  $("#hold-ring").style.setProperty("--p", Game.holdProgress(g, now));
}

function endGame() {
  const g = state.game;
  state.game = null;
  setMeter(0, false);
  const rows = Game.summary(g);
  state.lastResults = rows;
  const best = Number(localStorage.getItem("sanket.best") || 0);
  if (g.score > best) localStorage.setItem("sanket.best", String(g.score));
  $("#play-live").hidden = true;
  $("#play-results").hidden = false;
  $("#final-score").textContent = g.score;
  $("#final-streak").textContent = g.bestStreak;
  $("#final-best").textContent = Math.max(best, g.score);
  $("#results-table").innerHTML = rows
    .sort((a, b) => a.successes / a.attempts - b.successes / b.attempts)
    .map((r) => `<tr><td>${esc(state.byId[r.sign_id].label)}</td><td>${r.successes}/${r.attempts}</td><td>${(r.avg_ms / 1000).toFixed(1)} s</td></tr>`)
    .join("");
  $("#plan-out").innerHTML = "";
}

async function getPlan() {
  const out = $("#plan-out");
  out.innerHTML = `<p class="muted">The coach is reading your results…</p>`;
  try {
    const r = await fetch("/api/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ results: state.lastResults || [], lang: state.settings.lang }) });
    const p = await r.json();
    if (!r.ok) throw new Error(p.detail || "Something went wrong.");
    out.innerHTML = `<div class="plan"><h3>${esc(p.headline)}</h3>
      ${p.strengths.length ? `<h4>What went well</h4><ul>${p.strengths.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
      <h4>Practise next</h4><ul>${p.focus.map((f) => `<li><b>${esc(state.byId[f.sign_id]?.label || f.sign_id)}</b>: ${esc(f.why)}<br><span class="drill">${esc(f.drill)}</span></li>`).join("")}</ul>
      <h4>Warm-up</h4><ol>${p.warmup.map((w) => `<li>${esc(w)}</li>`).join("")}</ol>
      <p class="cheer">🎯 ${esc(p.challenge)}</p></div>`;
  } catch (e) {
    out.innerHTML = `<p class="error">${esc(e.message)}</p>`;
  }
}

// ---------------------------------------------------------------- wiring

function setMode(mode) {
  state.mode = mode;
  if (mode !== "play") state.game = null;
  $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.mode === mode));
  $$(".panel").forEach((p) => (p.hidden = p.id !== `panel-${mode}`));
  setMeter(0, false);
  if (mode === "play") {
    $("#play-intro").hidden = false;
    $("#play-live").hidden = true;
    $("#play-results").hidden = true;
    $("#play-ready").textContent = `${recordedIds().length} signs recorded. Sign Sprint uses every sign you've recorded.`;
  }
}

async function init() {
  const [signsData, config] = await Promise.all([fetch("/static/signs.json").then((r) => r.json()), fetch("/api/config").then((r) => r.json()).catch(() => ({}))]);
  state.signs = signsData.signs;
  state.referenceUrl = signsData.reference_url;
  state.byId = Object.fromEntries(state.signs.map((s) => [s.id, s]));
  state.config = config;
  $("#demo-banner").hidden = !config.demo_mode;
  if (SIMULATE) $("#start-camera").textContent = "Start simulator";

  $("#record-sign").innerHTML = ["alphabet", "number", "word"]
    .map((cat) => `<optgroup label="${{ alphabet: "Alphabet", number: "Numbers", word: "Words" }[cat]}">${state.signs.filter((s) => s.category === cat).map((s) => `<option value="${s.id}">${esc(s.label)}${s.hindi ? ` (${esc(s.hindi)})` : ""}</option>`).join("")}</optgroup>`)
    .join("");

  $("#lang").value = state.settings.lang;
  $("#left-handed").checked = state.settings.leftHanded;
  $("#lang").onchange = (e) => { state.settings.lang = e.target.value; save(SETTINGS, state.settings); };
  $("#left-handed").onchange = (e) => { state.settings.leftHanded = e.target.checked; save(SETTINGS, state.settings); };

  $$(".tab").forEach((t) => (t.onclick = () => setMode(t.dataset.mode)));
  $$(".chip").forEach((c) => (c.onclick = () => {
    state.category = c.dataset.cat;
    $$(".chip").forEach((x) => x.classList.toggle("active", x === c));
    renderGrid();
  }));
  $("#sign-grid").onclick = (e) => {
    const b = e.target.closest("[data-sign]");
    if (!b) return;
    state.selected = b.dataset.sign;
    state.learnHold = null;
    renderGrid();
    renderLearnCard();
  };
  $("#record-list").onclick = (e) => {
    const id = e.target.dataset.del;
    if (!id) return;
    delete state.recordings[id];
    save(STORE, state.recordings);
    renderGrid();
    renderRecordList();
    renderRecordPreview();
  };
  $("#record-sign").onchange = renderRecordPreview;
  $("#record-btn").onclick = startRecording;
  $("#export-btn").onclick = exportPack;
  $("#import-file").onchange = (e) => e.target.files[0] && importPack(e.target.files[0]);
  $("#start-camera").onclick = startCamera;
  $("#play-btn").onclick = startGame;
  $("#again-btn").onclick = startGame;
  $("#skip-btn").onclick = () => state.game && Game.skip(state.game, performance.now());
  $("#plan-btn").onclick = getPlan;
  $("#threshold").textContent = Math.round(MATCH_THRESHOLD * 100);

  renderGrid();
  renderLearnCard();
  renderRecordList();
  renderRecordPreview();
  setMode(recordedIds().length ? "learn" : "record");
}

init();
