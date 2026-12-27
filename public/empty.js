"use strict";
// My Work on a phone when nothing is due today: every task you finished is a dot, the oldest in the middle and the newest on the outside.
// The last 7 days stand out (yellow in dark, black in light) and are counted above the circle.
// Tap a dot to see the name of its task, in the circle or after a burst.
// You can play with it like the dots in the open task: tap next to them = ring, move = grab and push, with as many fingers as you like, but no writing here (dotField in dots.js). It always springs back.
// Squeeze the dots together and they become 1 big dot (squeeze.js): pull it, or keep squeezing, and it bursts into more dots.
// Squeeze and burst 2 times in a row and it becomes a ball game with your tasks as the targets (game.js).
// It hides when less than 220 px is free. Loaded after dots.js, squeeze.js and game.js, before app.js; styles are in phone.css.
const winDots = (() => {
  const TURN = 2.39996, HEAD = 62, clamp = v => Math.max(0, Math.min(1, v)), ease = k => 1 - (1 - clamp(k)) ** 3; // TURN: the angle that packs dots like a sunflower
  let list = [], grid = [], cx = 0, cy = 0, c = 0, born = 0; // list = your finished tasks with the day of each one, oldest first; c = the space for 1 dot
  const recent = d => d >= addDays(-6), play = squeeze();
  const game = ballGame({ top: HEAD, size: () => c * .4, say: t => { top.innerHTML = t; }, end() { shut.hidden = true; play.stop(); title(); } });
  const field = dotField({
    name: "wdots", box: ".wslot", room: 220, least: 0, fingers: 10, colours: ["old", "new"], rest: () => !!S.open, key: () => list.map(t => t.id + t.day).join() + addDays(0),
    // From the top of the slot to the tabs
    // A few px of difference (the page still fading in) changes nothing, so a redraw never stops the play
    size(el) { const tabs = document.querySelector(".tabs"), h = Math.max(0, Math.floor(tabs.getBoundingClientRect().top - el.parentNode.getBoundingClientRect().top - scrollY - 14)); if (Math.abs(h - parseFloat(el.style.height || 0)) > 8) el.style.height = h + "px"; },
    layout(W, H) {
      const all = Math.max(130, Math.ceil(list.length * 1.25)); cx = W / 2; cy = HEAD + (H - HEAD - 4) / 2; c = Math.min(W / 2 - 10, (H - HEAD - 4) / 2 - 8) / Math.sqrt(all);
      const grid = Array.from({ length: all }, (_, i) => { const r = c * Math.sqrt(i + .5), a = i * TURN; return { r, a, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, x0: 0, task: list[i] && list[i].id, col: !list[i] ? "dot" : recent(list[i].day) ? "new" : "old" }; });
      hide(); game.stop(); play.fresh(W, H, { x: cx, y: cy, r: c * Math.sqrt(list.length) + 14, top: HEAD, size: c * .4 }); return grid;
    },
    move(grid, now, still) { if (!born) born = now; if (!still) for (const d of grid) if (!d.bit || d.goal) { const a = d.a + (now - born) * .02, [x, y] = d.goal || [cx + Math.cos(a) * d.r, cy + Math.sin(a) * d.r]; if (d.hop) { d.dx += d.x - x; d.dy += d.y - y; d.hop = false; } d.x = x; d.y = y; } }, // hop: to a new place, but it travels there
    step, busy: () => game.on() && game.busy(), over(g, col, now) { play.over(g, col, now); game.draw(g, col); follow(g, col, now); }, tap,
    look(d, now, still) { if (d.bit) return d.size + Math.sin(now * 1.6 + d.x) * .4; const b = still ? 0 : Math.sin((now - born) * 1.2 - d.r / 26) * .5; return (d.task ? c * .4 + b * .6 : 1.7 + b * .4) * (still ? 1 : ease((now - born - .1 - d.r / 260) / .4)); }
  });
  function step(F) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return 1;
    grid = F.grid; if (!game.on() && play.ready()) { hide(); shut.hidden = false; game.begin(F); }
    game.step(F); return game.on() ? 0 : play.step(F);
  }
  // ---- the name of 1 task, next to its dot ----
  const name = document.createElement("p"); name.className = "wname"; name.hidden = true; let picked = null, since = 0;
  function hide() { picked = null; name.hidden = true; }
  const seen = d => d.s == null || d.s > .5; // inside the big dot they are hidden
  function tap(x, y, grid, now) {
    if (game.on()) return true;
    let best = null, near = 24; for (const d of grid) { const l = Math.hypot(d.x + d.dx - x, d.y + d.dy - y); if (d.task && seen(d) && l < near) { near = l; best = d; } }
    const t = best && best !== picked && list.find(t => t.id === best.task), was = picked; hide(); if (!t) return !!best && best === was; // the same dot again closes the name
    picked = best; since = now; name.textContent = t.title; name.hidden = false; place(); return true;
  }
  function place() {
    const W = field.el.clientWidth, x = picked.x + picked.dx, y = picked.y + picked.dy, w = name.offsetWidth, h = name.offsetHeight, up = y - h - 20 > HEAD - 8;
    name.style.transform = `translate(${Math.round(Math.max(12, Math.min(W - w - 12, x - w / 2)))}px,${Math.round(up ? y - h - 20 : y + 20)}px)`;
  }
  function follow(g, col, now) {
    if (!picked) return; if (now - since > 6 || !seen(picked)) return hide();
    place(); g.globalAlpha = 1; g.strokeStyle = col.ink; g.lineWidth = 2; g.beginPath(); g.arc(picked.x + picked.dx, picked.y + picked.dy, c * .4 + 6, 0, 7); g.stroke();
  }
  field.el.append(name);
  const top = field.el.appendChild(document.createElement("div"));
  const shut = field.el.appendChild(document.createElement("button")); shut.type = "button"; shut.className = "wshut"; shut.textContent = "Close"; shut.hidden = true; shut.setAttribute("aria-label", "Close the game");
  for (const k of ["pointerdown", "touchstart"]) shut.addEventListener(k, e => e.stopPropagation()); // or the dots take the touch
  shut.addEventListener("click", () => game.stop(grid));
  function title() {
    if (game.on()) return; const n = list.filter(t => recent(t.day)).length;
    const say = n ? `<b>${manyTasks(n)} finished</b><small><i></i>Last 7 days</small>` : list.length ? `<b>${manyTasks(list.length)} finished</b><small>So far</small>` : `<b>No finished tasks yet</b><small>Your first one lands in the middle.</small>`;
    if (top.innerHTML !== say) top.innerHTML = say;
  }

  return {
    mount() {
      if (!document.querySelector(".wslot")) { born = 0; game.stop(grid); play.stop(); hide(); }
      else {
        list = S.tasks.filter(t => isMine(t) && t.status === "done" && inPf(t)).sort((a, b) => String(doneAt(a)).localeCompare(String(doneAt(b)))).map(t => ({ id: t.id, title: t.title, day: iso(new Date(doneAt(t))) })); title();
      }
      field.mount();
    },
    held: field.held
  };
})();
