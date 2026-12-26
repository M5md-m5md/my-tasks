"use strict";
// The small animation when My Tasks opens on a phone: a tick made of dots waits in the middle until the tasks are there, then its dots fly out to all sides and the page opens behind them.
// Only on a fresh open, never when you switch back to the app. Off when the phone asks for less motion. Loaded before app.js, which starts it.
const opening = (() => {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), part = (t, a, b) => clamp((t - a) / (b - a));
  const out3 = k => 1 - (1 - k) ** 3, soft = k => k * k * (3 - 2 * k), back = k => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
  const GAP = 22, YELLOW = "#F2D04B", IN = .42, OUT = .68, LONGEST = 5; // LONGEST: with slow internet the page opens after 5 seconds anyway, and shows "Loading your board…"
  const TICK = [[-4, 0], [-3, 1], [-2, 2], [-1, 3], [0, 2], [1, 1], [2, 0], [3, -1], [4, -2]]; // in steps of 1 dot, from the middle
  const EACH = 9, FLY = TICK.flatMap(([i, j], n) => Array.from({ length: EACH }, (_, q) => { const u = n * EACH + q; return { x: i * GAP, y: j * GAP, a: u * 2.39996, far: 1.2 + (u * 37 % 50) / 100, yellow: u % 3 === 0 }; }));

  function play(ready, done = () => {}, speed = 1) {
    const el = document.createElement("canvas"), g = el.getContext("2d"), W = innerWidth, H = innerHeight, s = Math.min(3, devicePixelRatio || 1), cx = W / 2, cy = H * .46;
    el.setAttribute("aria-hidden", "true"); el.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;z-index:99;pointer-events:none"; el.width = W * s; el.height = H * s; g.setTransform(s, 0, 0, s, 0, 0);
    el.style.color = "light-dark(#B9C1C5,#525A60)"; document.body.append(el); const grey = getComputedStyle(el).color; el.style.color = "light-dark(#1B1E21,#F2D04B)"; const ink = getComputedStyle(el).color, ground = getComputedStyle(document.body).backgroundColor;
    const edge = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 20, grid = [];
    for (let y = cy % GAP; y < H + 4; y += GAP) for (let x = cx % GAP; x < W + 4; x += GAP) grid.push([x, y, Math.hypot(x - cx, y - cy)]);
    const dot = (x, y, r, c) => { if (r <= 0) return; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };

    // t = seconds since the start, o = seconds since the dots let go (below 0 = not yet)
    function draw(t, o) {
      g.clearRect(0, 0, W, H); g.fillStyle = ground; g.fillRect(0, 0, W, H);
      const go = soft(part(o, .04, OUT)), hole = go * edge;
      for (const [x, y, r] of grid) if (r > hole) dot(x, y, 2.1 * part(t, r / 2600, r / 2600 + .18) + (o > 0 ? Math.exp(-(((r - hole) / 40) ** 2)) * 2 * part(o, .04, .2) : 0), grey);
      if (hole > 0) { g.globalCompositeOperation = "destination-out"; dot(cx, cy, hole, "#000"); g.globalCompositeOperation = "source-over"; }
      if (o < 0) TICK.forEach(([i, j], n) => dot(cx + i * GAP, cy + j * GAP, 8.2 * back(part(t, .06 + n * .02, .22 + n * .02)) * (1 + Math.sin(Math.max(0, t - IN) * 5 - n * .5) * .07 * part(t, IN, IN + .3)), ink));
      else for (const f of FLY) { const l = go * edge * f.far, c = 1 - part(l, 0, 70); dot(cx + f.x * (1 + go) + Math.cos(f.a) * l, cy + f.y * (1 + go) + Math.sin(f.a) * l, 3.2 + c * 5 + go * 3.5, f.yellow ? YELLOW : ink); }
      // The page comes a little closer while it opens
      const m = document.querySelector(".main"), k = out3(part(o, .04, OUT)); if (m) { m.style.transformOrigin = `50% ${cy}px`; m.style.transform = o < OUT ? `scale(${.93 + k * .07})` : ""; }
    }
    let t = 0, was = 0, from = -1;
    const step = ms => {
      if (was) t += Math.min(.05, (ms - was) / 1000) * speed; was = ms;
      if (from < 0 && t >= IN && (ready() || t > LONGEST)) from = t;
      const o = from < 0 ? -1 : t - from; draw(t, o); if (o < OUT) return requestAnimationFrame(step);
      const m = document.querySelector(".main"); if (m) m.style.transform = m.style.transformOrigin = ""; el.remove(); done();
    };
    step(0); return draw;
  }
  return { play, wanted: () => matchMedia("(max-width:899px)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches && !document.hidden };
})();
