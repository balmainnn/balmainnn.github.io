import { heat } from "./heat.js";

const TELEGRAM = "https://t.me/doubletextswhenileave";
const DISCORD_ID = "1529151977722875955";
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = id => document.getElementById(id);

document.documentElement.classList.add("js");
document.fonts.load('600 100px "Clash Display"').catch(() => {}).then(() => heat($("heat"), $("name"), still));

/* reveal */
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
}), { threshold: .1 });
document.querySelectorAll(".head, .stage, .stage-bar, .traces li, .luma, .small-work li, .order, .maps, .contact h2")
  .forEach(el => { el.classList.add("rise"); io.observe(el); });

/* clients: thermal lens over the screenshot */
const stage = $("stage"), shot = $("shot"), shotHeat = $("shot-heat");
const sweep = () => { stage.classList.remove("sweep"); void stage.offsetWidth; stage.classList.add("sweep"); };
stage.addEventListener("pointermove", e => {
  const r = stage.getBoundingClientRect();
  stage.classList.remove("sweep"); stage.classList.add("on");
  stage.style.setProperty("--x", (e.clientX - r.left) / r.width * 100 + "%");
  stage.style.setProperty("--y", (e.clientY - r.top) / r.height * 100 + "%");
});
for (const ev of ["pointerleave", "pointercancel"]) stage.addEventListener(ev, () => stage.classList.remove("on"));
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { sweep(); o.disconnect(); } }, { threshold: .5 }).observe(stage);
const tabs = document.querySelectorAll("[data-shot]");
tabs.forEach(b => b.addEventListener("click", () => {
  tabs.forEach(t => t.setAttribute("aria-pressed", t === b));
  shot.src = `work/${b.dataset.shot}.webp`; shot.alt = b.dataset.alt;
  shotHeat.src = `work/${b.dataset.shot}-heat.webp`;
  sweep();
}));

document.querySelectorAll(".traces a").forEach(a => a.addEventListener("pointermove", e => {
  const r = a.getBoundingClientRect();
  a.style.setProperty("--mx", (e.clientX - r.left) / r.width * 100 + "%");
}));

/* commissions: hand the message to telegram, the visitor sends it */
$("order").addEventListener("submit", e => {
  e.preventDefault();
  const kind = new FormData(e.target).get("kind"), details = $("details").value.trim();
  open(`${TELEGRAM}?text=${encodeURIComponent(`hey, i want ${kind}.${details ? " " + details : ""}`)}`, "_blank", "noopener");
});

/* evidence: what this visitor did, kept in memory only */
const LUT = [[0, 9, 34, 39], [.2, 8, 74, 80], [.42, 104, 26, 44], [.6, 224, 58, 24], [.8, 255, 172, 48], [1, 255, 246, 222]];
const W = 240;
const zones = [...document.querySelectorAll("[data-trace]")].map(el => {
  const fig = document.createElement("figure"), canvas = document.createElement("canvas"), cap = document.createElement("figcaption"), time = document.createElement("span");
  cap.append(el.dataset.trace, time); fig.append(canvas, cap); $("maps").append(fig);
  canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", `heatmap of your pointer on ${el.dataset.trace}`);
  return { el, canvas, time, name: el.dataset.trace, ms: 0, points: [] };
});
const clockAt = (d, tz) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz });
const span = ms => ms < 60000 ? `${Math.round(ms / 1000)}s` : `${Math.floor(ms / 60000)}m ${Math.round(ms % 60000 / 1000)}s`;
const arrived = new Date();
let here = null, since = performance.now(), moves = 0, clicks = 0, mapsSeen = false, queued = false;

function settle() { // bank the time spent in the zone being left
  const now = performance.now();
  if (here && !document.hidden) here.ms += now - since;
  since = now;
}
function locate() {
  const mid = innerHeight / 2;
  const next = zones.find(z => { const r = z.el.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; }) || null;
  if (next === here) return;
  settle(); here = next;
  document.querySelectorAll(".nav-links a").forEach(a => a.classList.toggle("on", !!here && a.hash === "#" + here.el.id));
}
const warmth = () => document.documentElement.style.setProperty("--heat", Math.min(1, scrollY / (document.body.scrollHeight - innerHeight || 1)).toFixed(3));
addEventListener("scroll", () => { locate(); warmth(); }, { passive: true });
warmth();
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (here) here.ms += performance.now() - since; } since = performance.now(); });
locate();

function mark(e, weight) {
  const z = zones.find(z => z.el.contains(e.target));
  if (!z) return;
  const r = z.el.getBoundingClientRect();
  z.points.push([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, weight]);
  if (z.points.length > 1500) z.points.shift();
}
addEventListener("pointermove", e => { moves++; mark(e, .16); }, { passive: true });
addEventListener("pointerdown", e => { clicks++; mark(e, .8); if (mapsSeen) queue(); }, { passive: true });

function draw(z) {
  const r = z.el.getBoundingClientRect(), k = W / r.width, H = Math.round(W * 1.15), ky = H / r.height;
  z.canvas.width = W; z.canvas.height = H;
  const g = z.canvas.getContext("2d", { willReadFrequently: true });
  // the section's own layout, as faint blocks
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,255,255,.13)";
  z.el.querySelectorAll("h1, h2, p, .btn, .stage, .seg, b, em, img:not(.stage img), textarea").forEach(n => {
    const range = document.createRange(); range.selectNodeContents(n);
    const b = (n.tagName === "H1" ? range : n).getBoundingClientRect();
    if (b.width) g.fillRect((b.left - r.left) * k, (b.top - r.top) * ky, b.width * k, Math.max(2, b.height * ky));
  });
  g.globalCompositeOperation = "lighter";
  for (const [x, y, a] of z.points) {
    const R = a > .5 ? 26 : 17, s = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, R);
    s.addColorStop(0, `rgba(255,255,255,${a})`); s.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = s; g.fillRect(x * W - R, y * H - R, R * 2, R * 2);
  }
  const im = g.getImageData(0, 0, W, H), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const t = d[i] / 255, j = Math.max(1, LUT.findIndex(s => s[0] >= t)), a = LUT[j - 1], b = LUT[j], m = (t - a[0]) / (b[0] - a[0]);
    for (let c = 0; c < 3; c++) d[i + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * m;
  }
  g.putImageData(im, 0, 0);
  z.time.textContent = span(z.ms);
}
function report() {
  queued = false; settle(); zones.forEach(draw);
  const most = zones.reduce((a, b) => b.ms > a.ms ? b : a);
  const did = moves > 1 ? `, moved your cursor ${moves.toLocaleString("en")} times` : "";
  $("report").textContent = `you got here at ${clockAt(arrived)}${did}, clicked ${clicks} ${clicks === 1 ? "time" : "times"} and stayed longest on ${most.name}. it's only in your browser, and it's gone when you refresh.`;
}
function queue() { if (!queued) { queued = true; requestAnimationFrame(report); } }
new IntersectionObserver(([e]) => { mapsSeen = e.isIntersecting; if (mapsSeen) queue(); }).observe($("evidence"));
$("wipe").addEventListener("click", () => {
  zones.forEach(z => { z.points = []; z.ms = 0; });
  queue();
  $("wiped").textContent = `wiped. the wipe was logged at ${clockAt(new Date())}.`;
});

/* contact */
const tick = () => { $("clock").textContent = clockAt(new Date(), "Asia/Kuwait"); setTimeout(tick, 60000 - Date.now() % 60000); };
tick();
$("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("handle").textContent); $("copy").textContent = "copied"; }
  catch { $("copy").textContent = "couldn't copy"; }
  setTimeout(() => $("copy").textContent = "copy", 1600);
});

/* discord presence, pushed live by lanyard */
const STATUS = { online: "online on discord", idle: "idle on discord", dnd: "on do not disturb", offline: "offline on discord" };
function presence(d) {
  const u = d.discord_user, game = d.activities.find(a => a.type === 0);
  $("handle").textContent = u.username;
  $("doing").textContent = d.spotify ? `listening to ${d.spotify.song} by ${d.spotify.artist}` : game ? `playing ${game.name}` : STATUS[d.discord_status];
  $("avatar").src = u.avatar ? `https://cdn.discordapp.com/avatars/${DISCORD_ID}/${u.avatar}.webp?size=128` : "https://cdn.discordapp.com/embed/avatars/0.png";
  $("who").hidden = false;
}
(function connect() {
  const ws = new WebSocket("wss://api.lanyard.rest/socket");
  let beat;
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.op === 1) {
      ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: DISCORD_ID } }));
      beat = setInterval(() => ws.send(JSON.stringify({ op: 3 })), m.d.heartbeat_interval);
    } else if (m.op === 0 && m.d.discord_user) presence(m.d);
  };
  ws.onclose = () => { clearInterval(beat); setTimeout(connect, 15000); };
})();
