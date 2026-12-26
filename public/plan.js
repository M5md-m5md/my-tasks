"use strict";
// The planner: 7 days on top, 1 day below. Drag to put the day in order, drop a task on a day to move it there, tap the bars to change the priority, or sort the whole day.
// Select ticks several tasks (S.sel, shared with the project page) and shows the actions at the bottom.
// S.plan is the open planner: { day, menu }. The order is saved by saveOrder and the dragging is in phone-lists.js; styles are at the end of app.css.
const PWORD = { high: "High", medium: "Medium", low: "Low" };
const levelOf = t => PWORD[t.priority] ? t.priority : "medium";
const bars = t => `<span class="p3 ${levelOf(t)}" role="img" aria-label="${PWORD[levelOf(t)]} priority" title="${PWORD[levelOf(t)]} priority"><i></i><i></i><i></i></span>`;
// The mark at the start of a row. In the planner you tap it to change the priority.
const prioMark = t => !isOpen(t) ? "" : S.plan && canEdit(t) ? `<button class="p3b" data-pl="prio" data-k="${t.id}" aria-label="Priority: ${PWORD[levelOf(t)]}. Tap to change">${bars(t)}</button>` : bars(t);
const planDay = d => dueOn(d, S.tasks.filter(t => onList(t) && !needsDay(t)));
const dayWord = d => d === addDays(0) ? "Today" : d === addDays(1) ? "Tomorrow" : new Date(d + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
const planBtnFor = (label, n) => `<button class="moveb" data-pl="open" data-k="${n}">${label}</button>`;
// How many tasks you finish on a normal day: the middle one of your last 10 days with work
function usual() {
  const n = new Map(); for (const t of S.tasks) if (isMine(t) && t.status === "done") { const k = iso(new Date(doneAt(t))); if (k < addDays(0)) n.set(k, (n.get(k) || 0) + 1); }
  const l = [...n].sort().slice(-10).map(x => x[1]); return l.length < LEARN ? 0 : Math.round(midOf(l));
}
function closePlan() { S.plan = null; S.sel = null; if (!(S.folds || []).includes("soon")) S.folds = [...(S.folds || []), "soon"]; S.anim = "list"; window.scrollTo(0, 0); render(); }

// Sorting puts the whole day in a new order, and you can still drag after it. Tasks that match keep the order you had.
const SORTS = {
  priority: ["Priority", "High first", (a, b) => prioN(a) - prioN(b)],
  project: ["Project", "A to Z, High first in each", (a, b) => a.project.localeCompare(b.project) || prioN(a) - prioN(b)],
};
function sortDay(k) {
  const day = S.plan.day, was = planDay(day).map(t => t.id), ids = planDay(day).sort(SORTS[k][2]).map(t => t.id);
  S.plan.menu = false; saveOrder(ids);
  toast(`Sorted by ${SORTS[k][0].toLowerCase()}`, () => { const back = was.filter(id => task(id) && task(id).due === day); if (back.length) saveOrder(back); });
}

function planView() {
  const P = S.plan; if (P.day < addDays(0)) P.day = addDays(0); // the page stayed open past midnight
  const n = usual(), list = planDay(P.day), sel = S.sel && list.length ? S.sel : null, can = list.filter(canEdit).length;
  const strip = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(i), l = planDay(d).length, D = new Date(d + "T12:00"); return `<button data-pl="day" data-k="${d}" aria-pressed="${P.day === d}" aria-label="${dayWord(d)}, ${manyTasks(l)}"><small>${i ? D.toLocaleDateString("en-GB", { weekday: "short" }) : "Today"}</small><b>${D.getDate()}</b><em>${l || "–"}</em></button>`; }).join("");
  const sort = list.length > 1 ? `<button class="psort" data-pl="sort" aria-haspopup="true" aria-expanded="${!!P.menu}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M4.5 15.5L8 19l3.5-3.5M16 19V5M12.5 8.5L16 5l3.5 3.5"/></svg>Sort</button>${P.menu ? `<div class="pmenu" role="menu">${Object.entries(SORTS).map(([k, [name, how]]) => `<button role="menuitem" data-pl="sortby" data-k="${k}"><b>${name}</b><small>${how}</small></button>`).join("")}</div>` : ""}` : "";
  const info = sel ? `<p><b>${sel.length ? `${sel.length} selected` : "Tap the tasks"}</b>${dayWord(P.day)}</p><div class="pbtns">${can ? `<button class="psort" data-pl="all">${sel.length === can ? "None" : "All"}</button>` : ""}<button class="psort" data-tm="sel">Cancel</button></div>`
    : `<p><b>${dayWord(P.day)}</b>${list.length ? `${manyTasks(list.length)}.${n ? ` You usually finish ${n}.` : ""}` : "Nothing planned."}</p><div class="pbtns">${list.length ? `<button class="psort" data-tm="sel">Select</button>` : ""}${sort}</div>`;
  const acts = [["done", "check", "Done"], ["due", "cal", "Date"], ["priority", "flag", "Priority"], ["status", "status", "Status"], ["owner", "person", "Give"]];
  const foot = sel ? `<div class="pacts" role="group" aria-label="Change the selected tasks">${acts.map(([k, icon, l]) => `<button ${sel.length ? "" : "disabled"} data-tm="bulk" data-k="${k}">${icon === "status" ? '<i class="sd"></i>' : pi(icon)}${l}</button>`).join("")}</div>` : `<button class="omain" data-pl="close">Done</button>`;
  return `<div class="planp${sel ? " picks" : ""}"><header class="vh"><button class="back" data-pl="close" aria-label="Back">${ICON.back}</button><div class="vt"><h2>Plan</h2></div></header>
    <div class="pdays" role="group" aria-label="Days">${strip}</div>
    <div class="pinfo">${info}</div>
    ${list.length ? `<div class="list">${list.map(t => row(t, { showDue: false, ord: !sel })).join("")}</div>${sel ? "" : `<p class="phint">${PHONE.matches ? "Hold a task and drag it" : "Drag a task"} up or down. Drop it on a day above to move it there. Tap the bars to change the priority.</p>`}` : `<div class="empty"><b>A free day</b><span>Open another day and drag a task here.</span></div>`}
    <div class="pfoot">${foot}</div></div>`;
}

document.addEventListener("click", e => {
  const el = e.target.closest("[data-pl]"), P = S.plan;
  if (P && P.menu && !(el && ["sort", "sortby"].includes(el.dataset.pl))) { P.menu = false; e.stopImmediatePropagation(); e.preventDefault(); return render(); } // a tap next to the menu only closes it
  if (!el || swiped) return; e.stopImmediatePropagation();
  const k = el.dataset.pl, v = el.dataset.k;
  if (k === "open") { S.plan = { day: addDays(+v) }; S.sel = null; S.anim = "list"; window.scrollTo(0, 0); return render(); }
  if (k === "close") return closePlan();
  if (k === "day") { P.day = v; if (S.sel) S.sel = []; S.anim = "list"; return render(); }
  if (k === "all") { const l = planDay(P.day).filter(canEdit).map(t => t.id); S.sel = S.sel.length === l.length ? [] : l; return render(); }
  if (k === "sort") { P.menu = !P.menu; return render(); }
  if (k === "sortby") return sortDay(v);
  if (k === "prio") { const t = task(v), p = { high: "low", medium: "high", low: "medium" }[levelOf(t)]; return update(t.id, { priority: p }, `${PWORD[p]} priority`); }
}, true);
document.addEventListener("keydown", e => { if (e.key !== "Escape" || !S.plan || S.dayFor || S.open || S.search || S.adding || S.sel || S.ask) return; if (S.plan.menu) { S.plan.menu = false; render(); } else closePlan(); });

// ---------- dropping a task on a day ----------
const dayUnder = (x, y) => S.plan ? [...document.querySelectorAll(".pdays button")].find(b => { const r = b.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top - 6 && y <= r.bottom + 6; }) : null;
function overDay(D) {
  const b = dayUnder(D.ax, D.at), ok = b && b.dataset.k !== S.plan.day ? b : null;
  document.querySelectorAll(".pdays .over").forEach(x => x !== ok && x.classList.remove("over")); if (ok) ok.classList.add("over");
  D.r.classList.toggle("todrop", !!ok); return ok;
}
// Above this line the page moves along while you drag; in the planner the days are on top
const rollTop = () => { const s = S.plan && document.querySelector(".pdays"); return s ? s.getBoundingClientRect().bottom + 34 : 90; };
