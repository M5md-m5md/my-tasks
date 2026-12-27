"use strict";
// The big play on the circle of finished tasks (empty.js) and on the dots in the open task (dots.js):
// - 2 or more fingers that close squeeze the dots together, until they are 1 big dot. It stays when you let go, and opens by itself after a while.
// - Pull the big dot with 1 finger, or pull it apart with 2: it stretches and bursts. Keep squeezing it and it bursts too. Pulling the circle itself far apart also bursts it.
// - Each burst adds small dots that fill the space from the bottom up, never more than limit. They leave when nobody touches them. tidy = they never land: they shrink away while they fly, and only the first dots are left.
// Loaded before dots.js and empty.js. dotField (dots.js) calls step before each frame and over after the dots are drawn.
const squeeze = ({ limit = 220, add = 110, tidy = false } = {}) => {
  const STAY = 6, OPEN = 8, TIGHT = .9; // STAY, OPEN: quiet seconds before the small dots leave and the big dot opens. TIGHT: seconds of squeezing the big dot before it bursts
  const clamp = v => Math.max(0, Math.min(1, v)), mix = (a, b, k) => a + (b - a) * k, rnd = (a, b) => a + Math.random() * (b - a);
  let ball = null, spots = [], size = 5, roof = 5, touch = { n: 0 }, quiet = 0, loose = 0, bursts = 0; // touch = how the fingers stood when the last one came or went; loose = 1 right after a burst, then back to 0

  // Places for the small dots: all over the space around the circle, the lowest first
  function fresh(W, H, circle) {
    ball = null; loose = bursts = 0; size = circle.size; roof = circle.top; spots = []; const gap = 21;
    for (let y = H - 10; y > circle.top; y -= gap) for (let x = 12; x < W - 6; x += gap) { const s = { x: x + rnd(-9, 9), y: y + rnd(-11, 5) }; if (Math.hypot(s.x - circle.x, s.y - circle.y) > circle.r) spots.push({ ...s, at: H - s.y + rnd(0, 90) }); }
    spots.sort((a, b) => a.at - b.at); spots.length = Math.min(limit, spots.length);
  }
  const stop = () => { ball = null; loose = bursts = 0; quiet = STAY; };

  function burst(F, all, x, y, R) {
    const have = all.filter(d => d.bit).length, reach = Math.hypot(F.W, F.H), from = ball ? ball.r * .6 : 0;
    const fly = d => { const px = d.x + d.dx - x, py = d.y + d.dy - y, a = ball || Math.hypot(px, py) < 4 ? rnd(0, 6.283) : Math.atan2(py, px) + rnd(-.3, .3), v = reach * rnd(.7, 2.6); if (ball) { const r = rnd(0, from); d.dx = x + Math.cos(a) * r - d.x; d.dy = y + Math.sin(a) * r - d.y; } d.vx = Math.cos(a) * v; d.vy = Math.sin(a) * v; d.s = 1; };
    all.forEach(fly);
    for (const s of spots.slice(have, have + add)) { const d = { x: s.x, y: s.y, bit: true, size: rnd(1.9, 4.2), col: ["ring", "ring", "new", "old"][Math.floor(Math.random() * 4)], dx: x - s.x, dy: y - s.y, vx: 0, vy: 0 }; fly(d); F.grid.push(d); }
    ball = null; loose = 1; bursts++; Object.assign(touch, { R0: R, least: R, grab: null }); F.ring(x, y); if (navigator.vibrate) navigator.vibrate(18);
  }

  // Returns how hard the fingers push the dots away: 1 = as always, 0 = not at all
  function step(F) {
    const { grid, fingers, dt, W, H } = F, n = fingers.length, tasks = grid.some(d => d.task), all = grid.filter(d => d.bit || !tasks || d.task);
    const x = n ? fingers.reduce((s, f) => s + f.x, 0) / n : 0, y = n ? fingers.reduce((s, f) => s + f.y, 0) / n : 0, R = n ? fingers.reduce((s, f) => s + Math.hypot(f.x - x, f.y - y), 0) / n : 0, shut = 34 + Math.max(0, n - 2) * 5; // R = how far apart the fingers are, shut = as close as they get
    if (n !== touch.n) touch = { n, R0: R, least: R, grab: n === 1 && ball && Math.hypot(x - ball.x, y - ball.y) < ball.r + 34 ? { x, y } : null };
    quiet = n ? 0 : quiet + dt; loose = Math.max(0, loose - dt / 1.3);

    if (tidy && !ball) for (let i = grid.length - 1; i >= 0; i--) { const d = grid[i]; if (d.bit) { d.s = Math.min(1, loose * 1.5); if (d.s <= 0) grid.splice(i, 1); } }
    // the small dots leave one by one, or stay when you touch again
    if (quiet > STAY && !ball) bursts = 0;
    if (quiet > STAY && !ball) for (let i = grid.length - 1; i >= 0; i--) { const d = grid[i]; if (!d.bit) continue; if (d.wait == null) d.wait = rnd(0, 1.6); if ((d.wait -= dt) < 0 && (d.s = (d.s == null ? 1 : d.s) - dt * 2) <= 0) grid.splice(i, 1); }
    else if (n) for (const d of all) if (d.bit && d.wait != null) { d.wait = null; d.s = 1; }

    // after a burst the dots bounce off the edges
    if (loose) for (const d of all) { const px = d.x + d.dx, py = d.y + d.dy; if (px < 5) { d.dx = 5 - d.x; d.vx = Math.abs(d.vx) * .6; } if (px > W - 5) { d.dx = W - 5 - d.x; d.vx = -Math.abs(d.vx) * .6; } if (py < roof) { d.dy = roof - d.y; d.vy = Math.abs(d.vy) * .6; } if (py > H - 5) { d.dy = H - 5 - d.y; d.vy = -Math.abs(d.vy) * .6; } }

    if (!ball) {
      const close = n > 1 ? clamp((touch.R0 - R) / Math.max(45, touch.R0 - shut)) : 0, apart = n > 1 ? clamp((R - touch.R0) / 105) : 0;
      if (apart >= 1) { burst(F, all, x, y, R); return 1; }
      const lean = close || -apart * .5;
      for (const d of all) { d.ox = lean ? (x - d.x) * lean : 0; d.oy = lean ? (y - d.y) * lean : 0; d.k = mix(16 + 90 * close + 30 * apart, 2.2, loose); d.drag = mix(4.6 + 9 * close, 1.7, loose); if (!(tidy && d.bit) && !d.wait && d.s < 1) d.s = Math.min(1, d.s + dt * 5); }
      if (close > .9) ball = { x, y, r: Math.max(26, Math.min(64, Math.sqrt(all.reduce((s, d) => s + (d.bit ? d.size : size) ** 2, 0)))), s: .35, v: 0, e: 0, ux: 1, uy: 0, tight: 0, one: false };
      return 1 - close;
    }

    // ---- the big dot ----
    let e = 0; const b = ball; b.age = (b.age || 0) + dt;
    if (n > 1) {
      touch.least = Math.min(touch.least, R); e = clamp((R - touch.least) / 90); b.one = false; b.x = mix(b.x, x, Math.min(1, dt * 14)); b.y = mix(b.y, y, Math.min(1, dt * 14));
      const far = fingers.reduce((a, f) => Math.hypot(f.x - x, f.y - y) > Math.hypot(a.x - x, a.y - y) ? f : a), l = Math.hypot(far.x - x, far.y - y) || 1; b.ux = (far.x - x) / l; b.uy = (far.y - y) / l;
      b.tight = R < shut + 14 ? b.tight + dt : Math.max(0, b.tight - dt * 2);
    } else {
      b.tight = Math.max(0, b.tight - dt * 2);
      if (n && touch.grab) { const px = x - touch.grab.x, py = y - touch.grab.y, l = Math.hypot(px, py); e = clamp(l / 120); if (l > 4) { b.ux = px / l; b.uy = py / l; b.one = true; } if (!touch.felt) { touch.felt = true; b.v -= 4; } }
    }
    b.e = mix(b.e, e, Math.min(1, dt * 20)); b.v += ((1 - b.s) * 170 - b.v * 9) * dt; b.s += b.v * dt; b.shake = Math.max(b.tight / TIGHT, (b.e - .45) * 1.6, 0);
    for (const d of all) { d.ox = b.x - d.x; d.oy = b.y - d.y; d.k = 150; d.drag = 19; d.s = clamp((Math.hypot(d.dx - d.ox, d.dy - d.oy) - b.r * .5) / 26); }
    if (e >= 1 || b.tight > TIGHT) { const at = b.one ? b.r * 1.1 : 0; burst(F, all, b.x + b.ux * at, b.y + b.uy * at, R); return 0; }
    if (quiet > OPEN) { ball = null; for (const d of all) d.s = .2; } // it opens softly, back to the circle
    return 0;
  }

  // The big dot. When it stretches it becomes 2 round ends with a neck that gets thinner
  function over(g, col, now) {
    const b = ball; if (!b) return; const e = b.e, r = b.r * Math.max(.1, b.s) * (1 + Math.sin(now * 2.2) * .025 + b.tight * .12), j = b.shake * 3.2, sx = Math.sin(now * 71) * j, sy = Math.cos(now * 83) * j;
    const L = b.r * 1.45 * e, back = b.one ? L * .25 : L, front = b.one ? L * 1.75 : L, ra = r * (1 - .22 * e), rb = r * (1 - (b.one ? .42 : .22) * e), ax = b.x - b.ux * back + sx, ay = b.y - b.uy * back + sy, bx = b.x + b.ux * front + sx, by = b.y + b.uy * front + sy, nx = -b.uy, ny = b.ux;
    g.globalAlpha = 1; g.fillStyle = col.ring; for (const [x, y, q] of [[ax, ay, ra], [bx, by, rb]]) { g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
    if (e < .02) return;
    // The neck leaves each round end along its edge, so there is no corner. t = where it starts: at the side when they are close, near the front when they are far
    const D = back + front, t = mix(1.571, .7, clamp(D / (b.r * 2.9))), c = Math.cos(t), q = Math.sin(t), h = D * .23;
    const at = (x, y, r, dir, side, out) => [x + b.ux * dir * (r * c + out * q) + nx * side * (r * q - out * c), y + b.uy * dir * (r * c + out * q) + ny * side * (r * q - out * c)];
    const A = (side, out) => at(ax, ay, ra, 1, side, out), B = (side, out) => at(bx, by, rb, -1, side, out);
    g.beginPath(); g.moveTo(...A(1, 0)); g.bezierCurveTo(...A(1, h), ...B(1, h), ...B(1, 0)); g.lineTo(...B(-1, 0)); g.bezierCurveTo(...B(-1, h), ...A(-1, h), ...A(-1, 0)); g.fill();
  }
  // The 2nd burst in a row, once its dots have flown out: time for the game (game.js)
  const ready = () => bursts > 1 && !ball && loose < .45;
  return { fresh, stop, step, over, ready };
};
