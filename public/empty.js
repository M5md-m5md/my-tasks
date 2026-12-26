"use strict";
// My Work on a phone when nothing is due today: every task you finished is a dot, the oldest in the middle and the newest on the outside.
// The last 7 days stand out (yellow in dark, black in light) and are counted above the circle.
// You can play with it like the dots in the open task: tap = ring, move = grab and push, with as many fingers as you like, but no writing here (dotField in dots.js). It always springs back.
// Squeeze the dots together and they become 1 big dot (squeeze.js): pull it, or keep squeezing, and it bursts into more dots.
// It hides when less than 220 px is free. Loaded after dots.js and squeeze.js, before app.js; styles are in phone.css.
const winDots = (() => {
  const TURN = 2.39996, HEAD = 62, clamp = v => Math.max(0, Math.min(1, v)), ease = k => 1 - (1 - clamp(k)) ** 3; // TURN: the angle that packs dots like a sunflower
  let days = [], cx = 0, cy = 0, c = 0, born = 0; // days = the day each task was finished, oldest first; c = the space for 1 dot
  const recent = d => d >= addDays(-6), play = squeeze();
  const field = dotField({
    name: "wdots", box: ".wslot", room: 220, least: 0, fingers: 10, colours: ["old", "new"], rest: () => !!S.open, key: () => days.join() + addDays(0),
    // From the top of the slot to the tabs
    size(el) { const tabs = document.querySelector(".tabs"); el.style.height = Math.max(0, Math.floor(tabs.getBoundingClientRect().top - el.parentNode.getBoundingClientRect().top - scrollY - 14)) + "px"; },
    layout(W, H) {
      const all = Math.max(130, Math.ceil(days.length * 1.25)); cx = W / 2; cy = HEAD + (H - HEAD - 4) / 2; c = Math.min(W / 2 - 10, (H - HEAD - 4) / 2 - 8) / Math.sqrt(all);
      const grid = Array.from({ length: all }, (_, i) => { const r = c * Math.sqrt(i + .5), a = i * TURN; return { r, a, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, x0: 0, task: i < days.length, col: i >= days.length ? "dot" : recent(days[i]) ? "new" : "old" }; });
      play.fresh(W, H, { x: cx, y: cy, r: c * Math.sqrt(days.length) + 14, top: HEAD, size: c * .4 }); return grid;
    },
    move(grid, now, still) { if (!born) born = now; if (!still) for (const d of grid) if (!d.bit) { const a = d.a + (now - born) * .02; d.x = cx + Math.cos(a) * d.r; d.y = cy + Math.sin(a) * d.r; } },
    step: F => matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : play.step(F), over: play.over,
    look(d, now, still) { if (d.bit) return d.size + Math.sin(now * 1.6 + d.x) * .4; const b = still ? 0 : Math.sin((now - born) * 1.2 - d.r / 26) * .5; return (d.task ? c * .4 + b * .6 : 1.7 + b * .4) * (still ? 1 : ease((now - born - .1 - d.r / 260) / .4)); }
  });
  const top = field.el.appendChild(document.createElement("div"));

  return {
    mount() {
      if (!document.querySelector(".wslot")) { born = 0; play.stop(); }
      else {
        days = S.tasks.filter(t => isMine(t) && t.status === "done" && inPf(t)).map(t => iso(new Date(doneAt(t)))).sort(); const n = days.filter(recent).length;
        const say = n ? `<b>${manyTasks(n)} finished</b><small><i></i>Last 7 days</small>` : days.length ? `<b>${manyTasks(days.length)} finished</b><small>So far</small>` : `<b>No finished tasks yet</b><small>Your first one lands in the middle.</small>`;
        if (top.innerHTML !== say) top.innerHTML = say;
      }
      field.mount();
    },
    held: field.held
  };
})();
