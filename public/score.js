"use strict";
// The day's score: how much you did today against your own normal day. A normal day is 70, double is 91, and 100 is almost never reached.
// Only you see it. It is worked out here in your browser from finish times, never saved and never sent, so no one else can read or rank it.
// No score on a day with nothing finished, no streaks, and nothing is taken away for late tasks.
const LEARN = 5; // days with work before the first score
const midOf = a => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const fillOf = (points, goal) => 1 - .3 ** (points / goal); // fills fast at first, slower near the top
const scoreWord = n => n >= 90 ? "Big day" : n >= 70 ? "Good day" : n >= 40 ? "Moving" : "Started";
// Your points for each day: a finished task is 1 (High 2, Low half), a ticked step is half, your OK on work you gave someone is half.
// A quick clear-out is tidying more than work: when old tasks are closed within minutes of each other, the first 2 count in full and the rest a quarter.
// Old = its day has passed, or it has no day and was not added that day. Tasks due that day always count in full, so someone with 30 small ones can tick them all in the evening.
const RUN = 10 * 60e3; // the longest gap between 2 taps of the same clear-out
function dayPoints() {
  const days = new Map(), closed = [], add = (at, p) => { const k = iso(new Date(at)); days.set(k, (days.get(k) || 0) + p); };
  for (const t of S.tasks) {
    const mine = isMine(t), at = t.status === "done" && (t.doneAt || t.updated);
    if (at && (mine || (isGiven(t) && t.wasStatus === "check"))) { const day = iso(new Date(at)); closed.push({ at, p: !mine ? .5 : t.priority === "high" ? 2 : t.priority === "low" ? .5 : 1, old: t.due ? t.due < day : !t.created || iso(new Date(t.created)) < day }); }
    if (mine) for (const s of t.steps || []) if (s.done && s.at) add(s.at, .5);
  }
  let n = 0, last = 0;
  for (const c of closed.sort((a, b) => new Date(a.at) - new Date(b.at))) {
    if (!c.old) { add(c.at, c.p); continue; }
    const time = +new Date(c.at); n = time - last <= RUN ? n + 1 : 1; last = time;
    add(c.at, n > 2 ? c.p / 4 : c.p);
  }
  return days;
}
// Your normal is the middle one of your last 10 days with work. A huge day counts as double your normal at most, so 1 clear-out can't make tomorrow impossible.
function dayScore() {
  const days = dayPoints(), today = addDays(0), yesterday = addDays(-1), past = []; let big = false;
  const goalFor = light => midOf(past.slice(-10)) * (light ? .8 : 1);
  let last = "", lastFill = 0;
  for (const k of [...days.keys()].filter(k => k < today).sort()) {
    const p = days.get(k), before = new Date(k + "T12:00:00"); before.setDate(before.getDate() - 1);
    const normal = past.length ? midOf(past.slice(-10)) : 0;
    lastFill = normal ? fillOf(p, goalFor(last === iso(before) && lastFill >= .895)) : 0; last = k;
    past.push(normal ? Math.min(p, 2 * normal) : p);
  }
  big = past.length >= LEARN && last === yesterday && lastFill >= .895; // .895 shows as 90
  const points = days.get(today) || 0, ready = past.length >= LEARN, goal = past.length ? goalFor(big) : 5, lit = points ? fillOf(points, goal) : 0;
  const n = ready && points ? Math.min(99, Math.round(lit * 100)) : null;
  return { lit, n, word: n == null ? "" : scoreWord(n), points, goal, big, ready, left: LEARN - past.length };
}
const pts = n => { const v = Math.round(n * 10) / 10; return `${v} ${v === 1 ? "point" : "points"}`; };
// The line under "My Work". It stays away until there is something good to say
function scoreLine() {
  const d = dayScore(); if (d.n == null) return "";
  return `<button class="dsc" data-sc="why" aria-expanded="${!!S.showScore}"><b>${d.n}</b>${d.word}</button>`;
}
function scoreWhy() {
  const d = dayScore(); if (!S.showScore || d.n == null) return "";
  return `<div class="dscw"><p><b>${pts(d.points)} today.</b> Your goal is ${pts(d.goal)}${d.big ? ", lighter because yesterday was a very big day" : ", your normal day"}.</p><p>Reaching your goal gives 70. A finished task is 1 point, High is 2 and Low is half. A step, or your OK on someone's work, is half. Old tasks closed in one quick go count less.</p><small>Only you see this.</small></div>`;
}
document.addEventListener("click", e => { if (!e.target.closest("[data-sc]") || swiped) return; e.stopImmediatePropagation(); S.showScore = !S.showScore; render(); });
