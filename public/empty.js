"use strict";
// My Work on a phone when nothing is due today: every task you finished is a dot, the oldest in the middle and the newest on the outside.
// The last 7 days stand out (yellow in dark, black in light). Tap a dot to see which task it was; tap its name to open it.
// One element is kept and put back after every render, so the picture goes on. It hides when less than ROOM is free. Loaded before app.js; styles are in phone.css.
const winDots = (() => {
  const ROOM = 220, TURN = 2.39996, STILL = matchMedia("(prefers-reduced-motion: reduce)");
  const el = document.createElement("div"), cv = el.appendChild(document.createElement("canvas")), top = el.appendChild(document.createElement("div")), g = cv.getContext("2d");
  el.className = "wdots"; cv.setAttribute("aria-hidden", "true"); top.setAttribute("aria-live", "polite");
  let W = 0, H = 0, col = {}, list = [], spots = [], sel = 0, wave = -9, now = 0, born = 0, was = 0, frame = 0, key = ""; // sel = id of the dot you tapped
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = k => 1 - (1 - clamp(k)) ** 3;
  const dot = (x, y, r, c, a = 1) => { if (r <= 0 || a <= 0) return; g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };

  function words() {
    const t = list.find(t => t.id === sel), n = list.length;
    top.innerHTML = t ? `<button data-open="${t.id}">${esc(t.title)}</button><small>Finished ${prettyDue(iso(new Date(doneAt(t))))}</small>`
      : `<b>${n ? `${manyTasks(n)} finished` : "No finished tasks yet"}</b><small>${n ? "Each dot is one. Tap it to see which." : "Your first one lands in the middle."}</small>`;
  }
  function fit() {
    const tabs = document.querySelector(".tabs"), h = Math.floor(tabs.getBoundingClientRect().top - el.parentNode.getBoundingClientRect().top - scrollY - 14), w = el.parentNode.clientWidth + 32;
    el.hidden = h < ROOM; if (el.hidden) return false;
    if (w !== W || h !== H) { const s = Math.min(3, devicePixelRatio || 1); W = w; H = h; el.style.height = h + "px"; cv.width = W * s; cv.height = H * s; g.setTransform(s, 0, 0, s, 0, 0); }
    const css = getComputedStyle(el); for (const k of ["dot", "old", "new", "ink"]) { el.style.color = `var(--${k})`; col[k] = css.color; } el.style.color = "";
    return true;
  }
  function draw(t) {
    const all = Math.max(130, Math.ceil(list.length * 1.25)), cx = W / 2, cy = 62 + (H - 66) / 2, R = Math.min(W / 2 - 10, (H - 66) / 2 - 8), c = R / Math.sqrt(all), turn = STILL.matches ? 0 : t * .02, week = addDays(-6);
    g.clearRect(0, 0, W, H); spots = [];
    for (let i = 0; i < all; i++) {
      const r = c * Math.sqrt(i + .5), a = i * TURN + turn, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, k = STILL.matches ? 1 : ease((t - .1 - r / 260) / .4), b = STILL.matches ? 0 : Math.sin(t * 1.2 - r / 26) * .5, q = list[i];
      if (!q) { dot(x, y, 1.7 + b * .4, col.dot, k); continue; }
      const on = q.id === sel, w = STILL.matches ? 0 : Math.exp(-(((r - (now - wave) * 260) / 26) ** 2)) * clamp(1.2 - (now - wave)); spots.push([x, y, q.id]); // w: a soft wave runs out from the middle after a tap
      dot(x, y, (c * .4 + b * .6 + w * 1.6 + (on ? 4 : 0)) * k, q.day >= week ? col.new : col.old);
      if (on) { g.strokeStyle = col.ink; g.lineWidth = 2; g.beginPath(); g.arc(x, y, c * .4 + 7.5, 0, 7); g.stroke(); }
    }
  }
  function tick(ms) {
    if (!el.isConnected || el.hidden || document.hidden || S.open) { frame = 0; return; }
    frame = STILL.matches ? 0 : requestAnimationFrame(tick); const t = ms / 1000; if (!born) born = t;
    if (t - was < .03 && !STILL.matches) return; // the calm movement needs only half the frames
    was = now = t; draw(now - born);
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
  cv.addEventListener("click", e => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, old = sel; let d = 26; sel = 0;
    for (const p of spots) { const l = Math.hypot(p[0] - x, p[1] - y); if (l < d) { d = l; sel = p[2]; } }
    if (sel === old) sel = 0; wave = now; words(); wake();
  });
  const again = () => { if (el.isConnected && fit()) wake(); };
  addEventListener("resize", again); document.addEventListener("visibilitychange", again); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", again);

  return {
    // Called at the end of every render
    mount() {
      const box = document.querySelector(".wslot"); if (!box) { el.remove(); born = 0; sel = 0; return; }
      box.append(el); if (!fit()) return;
      list = S.tasks.filter(t => isMine(t) && t.status === "done" && inPf(t)).sort((a, b) => String(doneAt(a)).localeCompare(String(doneAt(b)))).map(t => ({ id: t.id, title: t.title, doneAt: t.doneAt, updated: t.updated, day: iso(new Date(doneAt(t))) }));
      const is = sel + "|" + list.map(t => t.id + t.title + t.day).join("|"); if (is !== key || !top.innerHTML) { key = is; words(); }
      wake();
    }
  };
})();
