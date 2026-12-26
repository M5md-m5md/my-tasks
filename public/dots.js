"use strict";
// The calm dots in the empty space of the open task, on phone and laptop. They show when at least 3 rows fit (ROOM), and hide when the text needs the space.
// A quick tap makes a ring. Moving at once writes in ink, which stays 3 seconds after the last line and fades. Holding still first, then moving, pushes the dots around.
// The day's score lights them from the bottom up (dayScore in score.js): the share that is lit is the score.
// One element is kept and put back after every render, so rings and ink go on when the page is drawn again. Loaded before app.js; styles are in phone.css.
const dots = (() => {
  const GAP = 22, FINE = GAP / 3, PEN = 9, STAY = 3, HOLD = .35, ROOM = 71, STILL = matchMedia("(prefers-reduced-motion: reduce)");
  const el = document.createElement("div"), g = el.appendChild(document.createElement("canvas")).getContext("2d");
  el.className = "calm"; el.setAttribute("aria-hidden", "true");
  let W = 0, H = 0, x0 = 0, col = {}, grid = [], ink = new Map(), rings = [], f = null, late = false, taskId = null;
  let now = 0, was = 0, grip = 0, lastInk = -9, fadeAt = 0, frame = 0, dirty = true, lit = null, goal = 0; // lit moves softly to goal, the share of dots that are on
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;

  // ---- size and colours ----
  function fit() {
    if (!el.isConnected) return;
    el.classList.remove("off"); const w = el.clientWidth, h = el.clientHeight, room = h >= ROOM; el.classList.toggle("off", !room);
    const css = getComputedStyle(el); col = {}; for (const k of ["dot", "ring", "ink"]) { el.style.color = `var(--${k})`; col[k] = css.color; } el.style.color = "";
    dirty = true; if (!room || (w === W && h === H)) return;
    W = w; H = h; const n = Math.floor((W - 44) / GAP), s = Math.min(3, devicePixelRatio || 1); x0 = (W - n * GAP) / 2;
    g.canvas.width = W * s; g.canvas.height = H * s; g.setTransform(s, 0, 0, s, 0, 0);
    grid = []; ink.clear(); fadeAt = 0;
    for (let y = H - 12; y > 14; y -= GAP) for (let i = 0; i <= n; i++) grid.push({ x: x0 + i * GAP, y, dx: 0, dy: 0, vx: 0, vy: 0 });
    // The order they light in: the bottom first, with a soft uneven edge
    const order = d => (H - d.y) / H + Math.abs(Math.sin(d.x * 12.9 + d.y * 78.2) * 43758.5 % 1) * .16;
    [...grid].sort((a, b) => order(a) - order(b)).forEach((d, i) => { d.at = i / grid.length; });
  }
  const seen = new ResizeObserver(fit);

  // ---- ink: fine dots between the others ----
  function mark(x, y) {
    const left = x0 % FINE, top = (H - 12) % FINE;
    for (let i = Math.ceil((x - PEN - left) / FINE); i <= (x + PEN - left) / FINE; i++) for (let j = Math.ceil((y - PEN - top) / FINE); j <= (y + PEN - top) / FINE; j++) {
      const X = left + i * FINE, Y = top + j * FINE, d = Math.hypot(X - x, Y - y) / PEN; if (d > 1 || X < 6 || X > W - 6 || Y < 6 || Y > H - 4) continue;
      const v = Math.min(1, (1 - d) * 2.6), k = i + "," + j, q = ink.get(k); if (q) q.v = Math.max(q.v, v); else ink.set(k, { x: X, y: Y, v, t: now });
    }
    lastInk = now;
  }
  const shown = q => fadeAt ? 1 - clamp((now - fadeAt - (q.t - q.first) * q.speed) / .8, 0, 1) : 1; // the first line fades first
  function stopFade() { if (!fadeAt) return; for (const [k, q] of ink) { q.v *= shown(q); if (q.v < .08) ink.delete(k); } fadeAt = 0; }
  function startFade() { const t = [...ink.values()].map(q => q.t), first = t.reduce((a, b) => Math.min(a, b)), last = t.reduce((a, b) => Math.max(a, b)); for (const q of ink.values()) { q.first = first; q.speed = .9 / Math.max(.9, last - first); } fadeAt = now; }

  // ---- the finger ----
  const spot = e => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  const pushing = () => f && (f.mode === "push" || (!f.mode && now - f.t > HOLD));
  function move(x, y) {
    if (!f.mode && Math.hypot(x - f.x, y - f.y) > 8) f.mode = now - f.t > HOLD ? "push" : "ink";
    if (f.mode === "ink") { const n = Math.max(1, Math.ceil(Math.hypot(x - f.x, y - f.y) / 3)); for (let i = 1; i <= n; i++) mark(mix(f.x, x, i / n), mix(f.y, y, i / n)); }
    if (f.mode === "push") { f.dx += x - f.x; f.dy += y - f.y; }
    if (f.mode) { f.x = x; f.y = y; }
  }
  function end() {
    if (!f) return;
    if (!f.mode && now - f.t < HOLD) { if (ink.size && now - lastInk < 1.4) mark(f.x, f.y); else rings.push({ x: f.x, y: f.y, t: now }); } // a tap while writing is the dot on a letter
    f = null; if (late) { late = false; render(); }
  }
  // The dots keep the touch: holding never selects the text above, and writing never swipes the card or scrolls it
  el.addEventListener("touchstart", e => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
  el.addEventListener("contextmenu", e => e.preventDefault());
  el.addEventListener("pointerdown", e => {
    if (f || e.button) return; const a = document.activeElement; if (e.pointerType !== "mouse" && a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return a.blur(); // first tap closes the keyboard
    stopFade(); const [x, y] = spot(e); f = { id: e.pointerId, x, y, t: now, mode: "", dx: 0, dy: 0 }; try { el.setPointerCapture(e.pointerId); } catch (x) {}
  });
  el.addEventListener("pointermove", e => { if (!f || e.pointerId !== f.id) return; const all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const p of all.length ? all : [e]) move(...spot(p)); });
  for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(k, e => { if (f && e.pointerId === f.id) end(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) end(); });
  // Writing can slip onto the buttons just under the dots: a press there within half a second of the last line does nothing
  document.addEventListener("click", e => { if (e.isTrusted && el.isConnected && now - lastInk < .5 && e.target.closest(".ofoot,.lfoot")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  // Finishing or approving a task sends a ring from the button
  document.addEventListener("click", e => {
    const b = e.target.closest('.op .ofoot [data-status="done"],.op .ofoot [data-pw="ok"]'); if (!b || !el.isConnected) return;
    const r = b.getBoundingClientRect(), [x, y] = spot({ clientX: r.left + r.width / 2, clientY: r.top }); rings.push({ x, y, t: now });
  }, true);

  // ---- drawing ----
  function dot(x, y, r, c, a = 1) { g.globalAlpha = Math.min(1, a); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  function draw() {
    g.clearRect(0, 0, W, H);
    for (const d of grid) {
      let r = STILL.matches ? 2.1 : 2.1 + Math.sin(d.x / 60 + now * .9) * Math.cos(d.y / 55 - now * .6) * 1.1, hot = clamp(Math.hypot(d.dx, d.dy) / 18, 0, 1); r += hot * 2.2;
      for (const q of rings) { const w = Math.hypot(d.x - q.x, d.y - q.y) - (now - q.t) * 260, k = Math.exp(-w * w / 900) * Math.max(0, 1 - (now - q.t) / 2); r += k * 5; hot = Math.max(hot, k); }
      const on = clamp((lit - d.at) * 14, 0, 1), glow = Math.max(on, hot > .08 ? hot * 1.6 : 0); r = Math.max(.8, r + on * 1.2);
      if (glow < 1) dot(d.x + d.dx, d.y + d.dy, r, col.dot); if (glow > 0) dot(d.x + d.dx, d.y + d.dy, r, col.ring, glow);
    }
    for (const q of ink.values()) { const a = shown(q); if (a > .01) dot(q.x, q.y, q.v * 3.5 * (.5 + a * .5), col.ink, a); }
  }
  function push(dt) {
    const on = pushing(), mx = f ? f.dx : 0, my = f ? f.dy : 0; if (f) f.dx = f.dy = 0; grip = mix(grip, on ? 1 : 0, Math.min(1, dt * 8)); let moving = on;
    for (const d of grid) {
      if (on) { const x = d.x + d.dx - f.x, y = d.y + d.dy - f.y, l = Math.hypot(x, y) || 1, k = Math.exp(-l * l / 3400) * grip; d.dx += mx * k * .8; d.dy += my * k * .8; d.vx += x / l * k * 420 * dt; d.vy += y / l * k * 420 * dt; }
      d.vx += (-d.dx * 16 - d.vx * 4.6) * dt; d.vy += (-d.dy * 16 - d.vy * 4.6) * dt; d.dx += d.vx * dt; d.dy += d.vy * dt;
      if (Math.abs(d.dx) + Math.abs(d.dy) > .3) moving = true;
    }
    return moving;
  }
  function tick(ms) {
    if (!el.isConnected || document.hidden) { frame = 0; return; }
    frame = requestAnimationFrame(tick); const t = ms / 1000; if (el.classList.contains("off")) { now = was = t; return; }
    const busy = f || rings.length || ink.size || dirty; if (!busy && t - was < .03) return; // the calm wave needs only half the frames
    const dt = Math.min(.05, t - was); now = was = t;
    rings = rings.filter(q => now - q.t < 2);
    if (ink.size && !fadeAt && !(f && f.mode === "ink") && now - lastInk > STAY) startFade();
    if (fadeAt && now - fadeAt > 1.8) { ink.clear(); fadeAt = 0; }
    const rising = Math.abs(goal - lit) > .002; lit = rising && !STILL.matches ? mix(lit, goal, Math.min(1, dt * 3)) : goal;
    const moving = push(dt); if (rising || busy || moving || !STILL.matches) draw(); dirty = moving;
  }

  return {
    // Called at the end of every render
    mount() {
      const box = document.querySelector(".op .opn:not(.sub) .obody,.lp .pleft"); seen.disconnect(); if (!box) { el.remove(); return; }
      if (taskId !== S.open) { taskId = S.open; ink.clear(); fadeAt = 0; }
      goal = dayScore().lit; if (lit == null || STILL.matches) lit = goal;
      box.append(el); fit(); seen.observe(box); if (!frame) frame = requestAnimationFrame(tick);
    },
    // True while a finger is on the dots: the page waits, and is drawn again when it lets go
    held() { if (f) late = true; return !!f; }
  };
})();
