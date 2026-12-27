"use strict";
// The ball game on the page of finished tasks (empty.js). It starts after 2 squeeze-and-bursts in a row (squeeze.js counts them).
// Your finished tasks become the targets, in rows of 9 at the top. Slide the stick left and right so the ball bounces back up and hits them. 3 balls.
// After the last ball or the last target the score shows for a moment (SCORE), then the dots go back to the circle as it was at the start. Close, or not touching it for a while, does the same.
// Loaded before empty.js. While on, a dot has a place of its own (goal) in place of the circle; hop tells empty.js to let it travel there.
const ballGame = o => {
  const BALLS = 3, ROW = 9, R = 7, HALF = 46, THICK = 12, IDLE = 15, SCORE = 2.5; // IDLE: quiet seconds before it closes while the ball waits. SCORE: seconds the score stays at the end
  const mix = (a, b, k) => a + (b - a) * k, limit = (v, a, b) => Math.max(a, Math.min(b, v));
  let mode = "", targets = [], sparks = [], old = new Set(), balls = 0, hits = 0, W = 0, H = 0, line = 0, stick = 0, ball = null, wait = 0, quiet = 0, back = 0, seen = 0; // mode: "" = off, wait = the ball lies on the stick, run, over. line = the top of the stick

  function begin(F) {
    W = F.W; H = F.H; line = H - limit(H * .11, 30, 58); stick = W / 2; back = 0;
    const tasks = F.grid.filter(d => d.task).reverse(), bits = F.grid.filter(d => d.bit), most = limit(Math.floor((H * .5 - o.top) / 30), 2, 5), all = [...tasks, ...bits];
    targets = all.slice(0, Math.min(all.length, ROW * limit(Math.ceil(tasks.length / ROW), 2, most)));
    const step = (W - 32) / ROW, size = Math.min(11, step * .27);
    for (const d of F.grid) { d.ox = d.oy = 0; d.wait = null; d.on = false; }
    targets.forEach((d, i) => { d.goal = [16 + step * (i % ROW + .5), o.top + 22 + Math.floor(i / ROW) * 30]; d.hop = d.on = true; d.size2 = size; });
    old = new Set(F.fingers); balls = BALLS; hits = 0; sparks = []; hold();
  }
  function hold() { mode = "wait"; wait = quiet = 0; ball = { x: stick, y: line - R, vx: 0, vy: 0 }; say(); }
  function over() { mode = "over"; wait = quiet = 0; ball = null; say(); }
  function say() {
    const n = targets.length, left = `${"<i></i>".repeat(balls)}${balls} ${balls === 1 ? "ball" : "balls"} left`;
    o.say(mode === "over" ? `<b>${hits === n ? `All ${n} hit` : `${hits} of ${n} hit`}</b><small>Back to your tasks</small>` : !hits && balls === BALLS ? "<b>Keep the ball up</b><small>Touch to start, then slide</small>" : `<b>${hits} of ${n} hit</b><small>${left}</small>`);
  }
  // The dots go back to the circle. No grid = it was made again, so there is nothing to send back
  function stop(grid) {
    if (!mode) return; mode = ""; ball = null; targets = [];
    if (grid) { back = 1; for (let i = grid.length - 1; i >= 0; i--) { const d = grid[i]; if (d.goal) { d.goal = null; d.hop = true; } if (!d.bit) continue; if (d.s > .05) sparks.push({ x: d.x + d.dx, y: d.y + d.dy, vx: 0, vy: 0, r: d.size * d.s * .6, t: 1 }); grid.splice(i, 1); } }
    o.end();
  }

  const speed = () => Math.min(H * .95, H * .62 + hits * 5);
  function aim(angle) { const v = speed(); ball.vx = Math.sin(angle) * v; ball.vy = -Math.cos(angle) * v; }
  function hit(d) {
    d.on = false; hits++; for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283, v = 50 + Math.random() * 150; sparks.push({ x: d.x + d.dx, y: d.y + d.dy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1.5 + Math.random() * 2.2, t: 1 }); }
    if (navigator.vibrate) navigator.vibrate(8); say();
  }
  function fly(dt) {
    const b = ball; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); } if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx); } if (b.y < o.top + R - 8) { b.y = o.top + R - 8; b.vy = Math.abs(b.vy); }
    for (const d of targets) {
      if (!d.on) continue; const x = b.x - d.x - d.dx, y = b.y - d.y - d.dy, l = Math.hypot(x, y) || 1; if (l > R + d.size2) continue;
      const into = (b.vx * x + b.vy * y) / l; if (into < 0) { b.vx -= 2 * into * x / l; b.vy -= 2 * into * y / l; }
      const v = speed(), up = b.vy < 0 ? -1 : 1, now = Math.hypot(b.vx, b.vy) || 1; b.vx *= v / now; b.vy *= v / now;
      if (Math.abs(b.vy) < v * .35) { b.vy = up * v * .35; b.vx = Math.sign(b.vx || 1) * v * .937; } // never almost flat, or it takes ages to come down
      hit(d); break;
    }
    if (b.vy > 0 && b.y > line - R && b.y < line + THICK && Math.abs(b.x - stick) < HALF + R) { b.y = line - R; aim(limit((b.x - stick) / HALF, -1, 1) * 1.05); } // the middle sends it straight up, the ends to the side
  }

  function step(F) {
    const { grid, fingers, dt } = F, clock = performance.now(), away = clock - seen > 600; seen = clock;
    for (const s of sparks) { s.t -= dt * 2; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 260 * dt; } sparks = sparks.filter(s => s.t > 0);
    if (!mode) { if (back > 0) { back -= dt; for (const d of grid) if (!d.bit) d.s = back > 0 ? mix(d.s == null ? 1 : d.s, 1, Math.min(1, dt * 6)) : 1; } return; }
    if (away && mode === "run") hold(); // the page was hidden: the ball waits on the stick
    for (const f of old) if (!fingers.includes(f)) old.delete(f);
    const mine = fingers.filter(f => !old.has(f)), f = mine[mine.length - 1]; for (const q of fingers) q.dx = q.dy = 0;
    for (const d of grid) { d.k = 60; d.drag = 13; const want = d.on ? d.size2 / (d.bit ? d.size : o.size()) : 0; d.s = mix(d.s == null ? 1 : d.s, want, Math.min(1, dt * (d.on || !d.goal ? 7 : 26))); }
    wait += dt; quiet = fingers.length ? 0 : quiet + dt;
    if (f && mode !== "over") stick = mix(stick, limit(f.x, HALF + 4, W - HALF - 4), Math.min(1, dt * 24));
    if (mode === "wait") {
      ball.x = stick; ball.y = line - R; if (quiet > IDLE) return stop(grid);
      if (f) { f.held = (f.held || 0) + dt; if (wait > .9 && f.held > .12) { aim((Math.random() < .5 ? -1 : 1) * (.2 + Math.random() * .25)); mode = "run"; } }
    } else if (mode === "run") {
      for (let i = 0; i < 4 && ball; i++) fly(dt / 4);
      if (hits === targets.length) return over();
      if (ball.y > H + 20) { balls--; if (balls) hold(); else over(); }
    } else if (wait > SCORE) stop(grid);
  }

  function draw(g, col) {
    g.globalAlpha = 1; g.fillStyle = col.ink; if (mode) { g.beginPath(); g.roundRect(stick - HALF, line, HALF * 2, THICK, THICK / 2); g.fill(); }
    if (ball) { g.beginPath(); g.arc(ball.x, ball.y, R, 0, 7); g.fill(); }
    g.fillStyle = col.ring; for (const s of sparks) { g.globalAlpha = Math.min(1, s.t * 1.6); g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill(); } g.globalAlpha = 1;
  }
  return { begin, step, stop, draw, on: () => !!mode, busy: () => mode === "run" || sparks.length > 0 };
};
