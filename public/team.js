"use strict";
// The team inside each project: filters, groups, board, week, unassigned tasks, sharing, and changing several tasks at once.
// Also the task extras: steps, "waits for" and repeat. Loaded before app.js and uses its helpers (S, row, api, update…).
const NOBODY = "Nobody yet"; // owner of a task that has no person
const PHONE = matchMedia("(max-width:899px)");
const REPEAT = { "": "Does not repeat", day: "Every day", week: "Every week", month: "Every month" };
const FACES = ["#9CC4DE", "#E5A48C", "#B5CFA0", "#C9B3E0", "#E8B7C8", "#A9D3CB", "#D9C39A"];
const faceColor = n => n === "Muhammad" ? "#F2D04B" : { Salem: FACES[0], Abey: FACES[1], Haleema: FACES[2] }[n] || FACES[[...n].reduce((a, c) => a + c.codePointAt(0), 0) % FACES.length];
const face = (n, c = "") => n === NOBODY ? `<span class="face un ${c}" title="${NOBODY}">?</span>` : `<span class="face ${c}" style="background:${faceColor(n)}" title="${esc(n)}">${esc([...n][0].toUpperCase())}</span>`;
const PEOPLE = '<svg class="pp" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.8-3 3.2-4.6 6-4.6s5.2 1.6 6 4.6"/><path d="M15.5 5.2a3.2 3.2 0 0 1 0 5.6M18 14.8c1.6.7 2.6 2.1 3 4.2"/></svg>';
const LOCK = '<svg class="lk" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';

// 1 task can have several people: owner is then "Abey, Pheba" (or "Muhammad, Abey" when you do it too)
const ownersOf = t => t.owner ? t.owner.split(", ") : [ME_NAME], hasOwner = (t, n) => ownersOf(t).includes(n), isMine = t => hasOwner(t, ME_NAME);
const andList = l => l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : l[0] || "", whoText = t => andList(ownersOf(t));
const others = t => ownersOf(t).filter(n => n !== ME_NAME), does = (t, one, many) => ownersOf(t).length > 1 ? many : one;
const faces = (t, c = "") => ownersOf(t).length > 1 ? `<span class="faces">${ownersOf(t).slice(0, 3).map(n => face(n, c)).join("")}${ownersOf(t).length > 3 ? `<small>+${ownersOf(t).length - 3}</small>` : ""}</span>` : face(ownersOf(t)[0], c);
const nameOf = n => n === ME_NAME ? "You" : n, poss = n => n + (n.endsWith("s") ? "'" : "'s");
const isGiven = t => !isMine(t) && t.owner !== NOBODY && (t.giver || "Muhammad") === ME_NAME; // someone else does it, and you gave it
const isMade = t => (t.maker || "Muhammad") === ME_NAME;
const proj = name => S.projects.find(p => p.name === name) || { name, roadmap: [], files: [] };
const leadOf = name => proj(name).lead || "Muhammad";
const members = name => [ME_NAME, ...[leadOf(name), ...(proj(name).members || [])].filter(n => n !== ME_NAME)];
// The same rules as in api/app.js: everyone in a project edits and reassigns every task; only the maker (or Muhammad) removes or moves it
const canEdit = t => true;
const canRemove = t => ME_NAME === "Muhammad" || isMade(t);
// Everyone in the project, plus anyone who has a task there but has not joined yet
const peopleIn = name => [...new Set([...members(name), ...S.tasks.filter(t => t.project === name && isOpen(t) && t.owner !== NOBODY).flatMap(others).sort()])];
const whoLine = t => !t.owner ? "" : t.owner === NOBODY ? "Nobody has this task yet." : isGiven(t) ? `${whoText(t)} ${does(t, "owns", "share")} this task. You follow up.` : `${whoText(t)} ${does(t, "owns", "share")} this task.`;
const PRIOS = [["high", "High"], ["medium", "Medium"], ["low", "Low"]];
const prioN = t => t.priority === "high" ? 0 : t.priority === "low" ? 2 : 1;
const byDue = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || prioN(a) - prioN(b) || a.id - b.id; // on the same day, high first
const blocker = t => { const b = t.after ? task(t.after) : null; return b && b.status !== "done" ? b : null; };
function doneNote(t) {
  const free = S.tasks.find(x => x.after === t.id && isOpen(x)); if (free) return `Done ✓ “${free.title}” can start now`;
  const next = t.repeat && S.tasks.filter(x => x.id > t.id && x.repeat && x.title === t.title && x.status === "todo").pop();
  return next ? `Done ✓ The next one is ${prettyDue(next.due)}` : "";
}

// ---------- the project page ----------
const SCOPES = [["mine", "My tasks"], ["all", "Everyone"], ["none", "Unassigned"]];
const LAYS = [["list", "List"], ["board", "Board"], ["week", "Week"]], GROUPS = [["date", "Date"], ["status", "Status"], ["person", "Person"]];
const inScope = t => S.scope === "mine" ? isMine(t) : S.scope === "none" ? t.owner === NOBODY : !S.person || hasOwner(t, S.person);
const layOf = () => S.lay === "board" && PHONE.matches ? "list" : S.lay;
// The tab you see: "tasks", "q" (questions), "pipe" (sales pipeline) or "v:…" (a view with steps, such as Onboarding)
const tabOf = name => viewsOn(name).some(v => "v:" + v.key === S.ptab) || (S.ptab === "pipe" && hasPipe(name)) || (S.ptab === "q" && (projQs(name).length || isShared(name))) ? S.ptab : "tasks";
function projectView(name) {
  const p = proj(name), ppl = peopleIn(name), joined = members(name), team = ppl.length > 1;
  const every = S.tasks.filter(t => t.project === name), count = f => every.filter(t => isOpen(t) && f(t)).length;
  const qs = projQs(name), qopen = qs.filter(q => q.status === "open" || q.status === "discussing").length;
  const pipe = hasPipe(name), asks = qs.length || isShared(name), own = viewsOn(name), cur = tabOf(name), mine = own.find(v => "v:" + v.key === cur);
  const tab = (k, label, n) => `<button class="${cur === k ? "on" : ""}" data-ptab="${k}">${label}${n ? ` <em>${n}</em>` : ""}</button>`;
  const tabs = asks || pipe || own.length ? `<div class="dtabs ptabs">${tab("tasks", "Tasks", count(() => true))}${asks ? tab("q", "Questions", qopen) : ""}${pipe ? tab("pipe", "Sales pipeline", leadsIn(name).filter(l => l.stage !== "rejected").length) : ""}${own.map(v => tab("v:" + v.key, esc(v.name), openClients(name, v).length)).join("")}</div>` : "";
  const share = `<button class="shareb" data-tm="share" data-p="${esc(name)}" aria-label="Who sees this project">${PEOPLE}${joined.length > 1 ? `<span class="faces">${joined.slice(0, 4).map(n => face(n, "s")).join("")}</span>` : LOCK}<span>${joined.length > 1 ? "Shared" : leadOf(name) === "Muhammad" ? "Share" : "Only you"}</span></button>`;
  const nf = (p.files || []).length, files = !PHONE.matches && nf ? `<button class="shareb filesb" data-tm="files" aria-haspopup="menu">Files <em>${nf}</em></button>` : "";
  const hd = head(name, "", "projects", "project", files + share) + tabs;
  if (cur === "q") return hd + questionsView(p, qs) + trashFold(name);
  if (mine) return hd + stepView(name, mine); // steps.js
  if (cur === "pipe") return hd + pipeView(name) + trashFold(name); // pipeline.js

  if (S.person && !ppl.includes(S.person)) S.person = "";
  const all = every.filter(inScope), open = all.filter(isOpen), done = all.filter(t => t.status === "done").sort(newest), lay = layOf();
  const gby = GROUPS.find(g => g[0] === S.gby && (g[0] !== "person" || team)) || GROUPS[0];
  const n = { mine: count(isMine), all: count(() => true), none: count(t => t.owner === NOBODY) };
  // A laptop has 1 row: the view on the left, whose tasks and how they are grouped on the right. A phone has its own rows
  const whose = PHONE.matches || !(team || n.none || S.scope !== "all") ? "" : `<button class="gbtn" data-tm="whose" aria-haspopup="menu"><b>${S.person ? esc(nameOf(S.person)) : SCOPES.find(x => x[0] === S.scope)[1]}</b><i></i></button>`;
  const scope = !PHONE.matches ? "" : `<div class="scope">${SCOPES.map(([k, l]) => `<button class="${S.scope === k ? "on" : ""}" data-tm="scope" data-k="${k}">${l}<em>${n[k]}</em></button>`).join("")}</div>` +
    (S.scope === "all" && team ? `<div class="ppl">${ppl.map(x => `<button class="${S.person === x ? "on" : ""}" data-tm="person" data-n="${esc(x)}">${face(x, "s")}${x === ME_NAME ? "Me" : esc(x)}<em>${count(t => hasOwner(t, x))}</em></button>`).join("")}</div>` : "");
  const tools = `<div class="ptools"><div class="lays">${LAYS.filter(l => l[0] !== "board" || !PHONE.matches).map(([k, l]) => `<button class="${lay === k ? "on" : ""}" data-tm="lay" data-k="${k}">${l}</button>`).join("")}</div>${viewBtn("lay", "gby")}
    ${whose}${lay === "list" ? `<button class="gbtn" data-tm="gby">${PHONE.matches ? "Group by" : "By"} <b>${gby[1]}</b><i></i></button><button class="gbtn" data-tm="sel">${S.sel ? "Cancel" : "Select"}</button>` : ""}</div>`;
  const top = roadmap(p) + scope + tools;
  if (lay === "board") return hd + top + board(all) + trashFold(name);
  if (lay === "week") return hd + top + week(open, ppl) + trashFold(name);

  const o = { noProject: true, face: team && S.scope === "all" && !S.person };
  const sec = (label, l, x = {}, cls = "") => l.length ? `<div class="sec ${cls}">${label} <span class="n">${l.length}</span></div><div class="list">${l.map(t => row(t, { ...o, ...x })).join("")}</div>` : "";
  const st = s => open.filter(t => t.status === s).sort(byDue), oks = PHONE.matches || S.sel ? [] : okFor("p:" + name).filter(t => open.includes(t)), byDay = gby[0] === "date", check = okCard(oks, "p:" + name) + sec("Check", st("check").filter(t => !oks.includes(t) && !(byDay && placed(t))), { noCheck: true }, "check");
  const main = gby[0] === "person" ? [...ppl, NOBODY].map(x => sec(`${face(x, "s")}${esc(nameOf(x))}`, open.filter(t => hasOwner(t, x)).sort(byDue), { face: false }, "whos")).join("")
    : gby[0] === "status" ? check + sec("Doing", st("doing")) + sec("To do", st("todo"))
    : check + grouped(open.filter(t => t.status !== "check" || placed(t)), o);
  const empty = S.scope === "none" ? `<div class="empty"><b>Every task has a person</b><span>Tasks with no person show here.</span></div>` : `<div class="empty"><b>Nothing here</b><span>Tap + to add a task.</span></div>`;
  return hd + wide(top + (main || empty) + holdFold(all, o) +
    (done.length ? `<div class="sec">Completed <span class="n">${done.length}</span></div><div class="list">${S.showDone ? done.map(t => row(t, o)).join("") : ""}<button class="more" data-act="done">${S.showDone ? "Hide completed" : "Show completed"}</button></div>` : "") + trashFold(name) +
    (PHONE.matches ? filesBlock(p) : "")) + selBar();
}
function mini(t, showFace) {
  const b = blocker(t), n = (t.steps || []).length, late = isOpen(t) && t.due && t.due < addDays(0);
  return `<button class="mini ${t.status}" ${canEdit(t) ? `draggable="true" data-drag="${t.id}"` : ""} data-open="${t.id}"><b>${esc(t.title)}</b>${b && isOpen(t) ? `<small>Waits for “${esc(b.title)}”</small>` : ""}<span>${showFace ? faces(t, "s") : ""}${n ? `<em>${t.steps.filter(s => s.done).length}/${n}</em>` : ""}${t.repeat ? "<em>↻</em>" : ""}<i class="${late ? "late" : ""}">${t.status === "done" ? "" : dueLabel(t.due)}</i></span></button>`;
}
// Board: one column per status; drag a card to change its status
function board(all) {
  return `<div class="board">${Object.keys(WORD).filter(s => s !== "hold" && s !== "done").concat("hold", "done").map(s => {
    const l = all.filter(t => t.status === s).sort(s === "done" ? newest : byDue), shown = s === "done" && !S.showDone ? l.slice(0, 8) : l;
    return `<section data-drop="status" data-k="${s}"><h3>${WORD[s]} <span>${l.length}</span></h3>${shown.map(t => mini(t, true)).join("")}${s === "done" && l.length > 8 ? `<button class="more" data-act="done">${S.showDone ? "Show less" : `Show all ${l.length}`}</button>` : ""}</section>`; }).join("")}</div>`;
}
// Week: who has what on which day. The phone shows only the counts.
function week(open, ppl) {
  const days = [...Array(7)].map((_, i) => addDays(i)), who = [...ppl, NOBODY].filter(inWeek);
  const at = (n, d, i) => open.filter(t => hasOwner(t, n) && t.due && (t.due === d || (!i && t.due < d))).sort(byDue), nodate = open.filter(t => !t.due).length;
  if (PHONE.matches) return `<div class="wkp"><div class="wr"><span></span>${days.map((d, i) => `<small>${i ? prettyDue(d).slice(0, 2) : "Now"}</small>`).join("")}</div>${who.map(n => `<button class="wr" data-tm="wkone" data-n="${esc(n)}" aria-label="${esc(nameOf(n))}"><span>${face(n)}</span>${days.map((d, i) => { const c = at(n, d, i).length; return `<i class="h${Math.min(3, c)}">${c || ""}</i>`; }).join("")}</button>`).join("")}</div>
    <p class="dhint">Darker means more tasks that day. Late tasks count under Now. Tap a person to see their list.</p>`;
  return `<div class="wk" style="grid-template-columns:112px repeat(7,minmax(118px,1fr))"><div></div>${days.map((d, i) => `<h3>${i ? prettyDue(d).split(" ").slice(0, 2).join(" ").replace(",", "") : "Today"}</h3>`).join("")}${who.map(n => `<div class="wn">${face(n)}<b>${esc(nameOf(n))}</b></div>${days.map((d, i) => { const l = at(n, d, i); return `<div class="wc ${l.length > 2 ? "full" : ""}" data-drop="cell" data-n="${esc(n)}" data-d="${d}">${l.map(t => mini(t, false)).join("")}</div>`; }).join("")}`).join("")}</div>
    <p class="dhint">Late tasks show under Today. Yellow days have 3 tasks or more. Drag a task to another day or person.${nodate ? ` ${nodate} with no date ${nodate > 1 ? "are" : "is"} not shown.` : ""}</p>`;
}
const inWeek = n => S.scope === "mine" ? n === ME_NAME : S.scope === "none" ? n === NOBODY : !S.person || n === S.person;
function selBar() {
  if (!S.sel) return "";
  const n = S.sel.length;
  return `<div class="selbar"><b>${n ? `${n} selected` : "Tap the tasks"}</b>${[["status", "Status"], ["due", "Date"], ["owner", "Person"]].map(([k, l]) => `<button ${n ? "" : "disabled"} data-tm="bulk" data-k="${k}">${l}</button>`).join("")}<button class="x" data-tm="sel" aria-label="Cancel">×</button></div>`;
}

// ---------- inside a task ----------
// New steps are saved one after the other, so typing fast never loses one
const stepq = []; let stepBusy = false;
async function addStep(id, text) {
  stepq.push({ id, t: text }); render(); if (stepBusy) return;
  stepBusy = true;
  try {
    while (stepq.length) {
      const id = stepq[0].id, now = stepq.filter(q => q.id === id); for (const q of now) stepq.splice(stepq.indexOf(q), 1);
      const t = task(id); if (t) await update(id, { steps: [...(t.steps || []), ...now.map(q => ({ t: q.t, done: false }))] }, now.length > 1 ? "Steps added" : "Step added");
    }
  } finally { stepBusy = false; }
}
// ---------- a small menu at a spot on the page: items are [icon, label, what it does, a number] ----------
let popFresh = false; // the finger that opened it is still down, so its click does not count
// top = a line above the choices, such as who is signed in
function popMenu(box, items, name, top = "") {
  closePop(); const v = document.createElement("div"); v.className = "popv";
  v.innerHTML = `<div class="pop" role="menu" aria-label="${esc(name)}">${top}${items.map(([icon, label, , n], i) => `<button role="menuitem" class="${/^(Delete|Remove|Move to Trash)$/.test(label) ? "del" : ""}" data-i="${i}">${icon ? pi(icon) : "<svg></svg>"}${esc(label)}${n == null ? "" : `<em>${n}</em>`}</button>`).join("")}</div>`;
  document.body.append(v); const m = v.firstChild, w = m.offsetWidth, h = m.offsetHeight, up = box.bottom + h + 12 > innerHeight && box.top - h > 12;
  m.style.left = Math.max(10, Math.min(innerWidth - w - 10, box.left)) + "px"; m.style.top = Math.max(10, Math.min(innerHeight - h - 10, up ? box.top - h - 4 : box.bottom + 4)) + "px"; m.style.transformOrigin = up ? "20% 100%" : "20% 0";
  v.addEventListener("click", e => { e.stopPropagation(); if (popFresh) return; const b = e.target.closest("[data-i]"); closePop(); if (b) items[+b.dataset.i][2](); });
  v.addEventListener("contextmenu", e => { e.preventDefault(); e.stopPropagation(); if (!popFresh) closePop(); });
}
function closePop() { document.querySelectorAll(".popv").forEach(x => x.remove()); document.querySelectorAll(".stp.held").forEach(x => x.classList.remove("held")); keysBack(); }
document.addEventListener("pointerdown", () => { popFresh = false; }, true);
document.addEventListener("click", e => { if (popFresh) { popFresh = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
document.addEventListener("keydown", e => {
  const v = document.querySelector(".popv"); if (!v) return; const l = [...v.querySelectorAll("button")], i = l.indexOf(document.activeElement);
  if (e.key === "Tab" && v.matches(".shade")) { e.preventDefault(); e.stopImmediatePropagation(); return l[(i + 1) % l.length].focus(); }
  if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopImmediatePropagation(); closePop(); }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); e.stopImmediatePropagation(); l[(i + (e.key === "ArrowDown" ? 1 : i < 0 ? 0 : -1) + l.length) % l.length].focus(); }
}, true);

// One question before a button that changes many tasks at once. Enter says yes, Escape or a click outside says no.
// text = 1 or 2 short lines on what will happen
function sure(title, yes, run, text) {
  closePop(); const from = document.activeElement, v = document.createElement("div"); v.className = "popv shade";
  v.innerHTML = `<div class="sure" role="alertdialog" aria-modal="true" aria-labelledby="sureq"${text ? ' aria-describedby="suret"' : ""}><b id="sureq">${esc(title)}</b>${text ? `<p id="suret">${esc(text)}</p>` : ""}<div><button data-no>Cancel</button><button class="yes">${esc(yes)}</button></div></div>`;
  document.body.append(v); v.querySelector(".yes").focus({ preventScroll: true });
  v.addEventListener("click", e => { e.stopPropagation(); const y = e.target.closest(".yes"); if (!y && e.target !== v && !e.target.closest("[data-no]")) return; closePop(); if (from && from.isConnected) from.focus({ preventScroll: true }); if (y) run(); });
}
// The same question before 1 major action, on laptops only: a phone keeps its taps and swipes instant.
// Major = it changes what other people see or can open, removes something, or can't be undone. Small actions stay instant, with Undo
const major = (title, yes, run, text) => PHONE.matches ? run() : sure(title, yes, run, text);
const colleagues = name => members(name).filter(n => n !== ME_NAME);
const quoted = s => `“${s.length > 60 ? s.slice(0, 58).trim() + "…" : s}”`;
// Moving 1 thing to the Trash
const askTrash = (title, project, run) => major(`Move ${quoted(title)} to the Trash?`, "Move to Trash", run, `${project && colleagues(project).length ? `It goes away for everyone in ${project}, and they get a notice. ` : ""}You can bring it back from the Trash.`);
// A task in another project is seen by the people of that project
function askProject(t, to, msg) {
  const run = () => update(t.id, { project: to }, msg), was = colleagues(t.project), now = colleagues(to), lose = was.filter(n => !now.includes(n)), get = now.filter(n => !was.includes(n));
  if (!lose.length && !get.length) return run();
  major(`Move this task to ${to}?`, "Move", run, [get.length ? `${andList(get)} will see it.` : "", lose.length ? `${andList(lose)} will no longer see it.` : ""].filter(Boolean).join(" "));
}
const manyTasks = n => `${n} task${n > 1 ? "s" : ""}`;

// ---------- a step: a tap ticks it; press and hold (or a right-click) opens Edit, Move and Delete ----------
let stepEd = null; // the step you are changing: { id, i, t }
const stepAt2 = (t, x) => { const l = t.steps || []; return l[x.i] && l[x.i].t === x.t ? x.i : l.findIndex(s => s.t === x.t); }; // the list can change while the menu is open
function stepMenu(el, spot) {
  const row = el.closest(".stp"), b = row && row.querySelector("[data-tm=step]"), t = task(S.open); if (!b || !t || !t.steps[+b.dataset.i]) return;
  const i = +b.dataset.i, x = { id: t.id, i, t: t.steps[i].t };
  const change = (f, msg) => { const now = task(x.id), at = now ? stepAt2(now, x) : -1; if (at < 0) return; const l = [...now.steps]; f(l, at); update(x.id, { steps: l }, msg); };
  const move = d => change((l, at) => { if (l[at + d]) l.splice(at + d, 0, l.splice(at, 1)[0]); }, "Step moved");
  const r = row.getBoundingClientRect();
  popMenu(spot ? { left: spot[0], top: spot[1], bottom: spot[1] } : el.classList.contains("smo") ? { left: r.right - 190, top: r.top, bottom: r.bottom } : { left: r.left + 24, top: r.top, bottom: r.bottom }, [
    ["pen", "Edit", () => { stepEd = x; render(); const e = $("#stepe"); if (e) { e.focus(); e.setSelectionRange(e.value.length, e.value.length); } }],
    ...(i ? [["up", "Move up", () => move(-1)]] : []), ...(i < t.steps.length - 1 ? [["down", "Move down", () => move(1)]] : []),
    ["bin", "Delete", () => change((l, at) => l.splice(at, 1), "Step deleted")]], "Step");
  row.classList.add("held");
}
function endStepEdit(save) {
  const e = $("#stepe"), x = stepEd; if (!x) return; stepEd = null; const v = e ? e.value.trim() : "", t = task(x.id), at = t ? stepAt2(t, x) : -1;
  if (save && v && v !== x.t && at >= 0) update(x.id, { steps: t.steps.map((s, i) => i === at ? { ...s, t: v } : s) }, "Step changed"); else render();
}
document.addEventListener("focusout", e => { if (e.target.id === "stepe") setTimeout(() => { if (stepEd && (document.activeElement || {}).id !== "stepe" && !document.hidden && document.hasFocus()) endStepEdit(true); }, 0); });
document.addEventListener("keydown", e => { if (e.target.id === "stepe" && e.key === "Escape") { e.stopImmediatePropagation(); endStepEdit(false); } }, true);
let holding = null; const noHold = () => { if (holding) clearTimeout(holding.wait); holding = null; };
document.addEventListener("pointerdown", e => {
  noHold(); const b = e.pointerType !== "mouse" && e.isPrimary && e.target.closest(".stp [data-tm=step]"); if (!b) return;
  holding = { x: e.clientX, y: e.clientY, wait: setTimeout(() => { holding = null; if (!b.isConnected) return; ps = null; if (navigator.vibrate) navigator.vibrate(8); stepMenu(b); popFresh = true; }, 420) };
});
document.addEventListener("pointermove", e => { if (holding && Math.hypot(e.clientX - holding.x, e.clientY - holding.y) > 9) noHold(); });
for (const k of ["pointerup", "pointercancel"]) document.addEventListener(k, noHold);
document.addEventListener("contextmenu", e => { const b = e.target.closest(".stp"); if (!b || !b.querySelector("[data-tm=step]")) return; e.preventDefault(); if (e.pointerType !== "touch" && !document.querySelector(".popv")) stepMenu(b, [e.clientX, e.clientY]); });
function stepsBox(t, edit) {
  const st = t.steps || []; if (!st.length && !edit) return "";
  return `<div class="steps2">${st.length ? `<small>Steps, ${st.filter(s => s.done).length} of ${st.length} done</small>` : ""}${st.map((s, i) => edit && stepEd && stepEd.id === t.id && stepAt2(t, stepEd) === i ? `<form class="stp" id="stepef"><input id="stepe" value="${esc(s.t)}" aria-label="Change this step" autocomplete="off" enterkeyhint="done" maxlength="200"></form>` : `<div class="stp ${s.done ? "on" : ""}"><button ${edit ? `data-tm="step" data-i="${i}"` : "disabled"}><span class="cbx ${s.done ? "on" : ""}"></span>${esc(s.t)}</button>${edit ? `<button class="smo" data-tm="stepm" data-i="${i}" aria-label="Change this step" aria-haspopup="menu">${pi("more")}</button>` : ""}</div>`).join("")}${stepq.filter(q => q.id === t.id).map(q => `<div class="stp"><button disabled><span class="cbx"></span>${esc(q.t)}</button></div>`).join("")}${edit ? `<form id="stepf"><input id="stepi" data-id="${t.id}" value="${esc(M.words[t.id] || "")}" placeholder="+ Add a step" aria-label="Add a step" autocomplete="off" enterkeyhint="next" maxlength="200"></form>` : ""}</div>`;
}

const OUT = `<div class="row2"><button class="link" data-act="logout">Sign out</button></div>`;
// ---------- small sheets: a list to pick from, and who sees a project ----------
// ---------- the number of a task and its link ----------
// The link is the site address and the number, such as /117. It gives no new access: it opens only what this person already sees.
const taskNo = t => `<button class="tno" data-tm="copylink" data-id="${t.id}" title="Copy the link" aria-label="Task ${t.id}. Copy the link">${t.id}${ICON.link}</button>`;
function copyLink(t) {
  const url = `${location.origin}/${t.id}`, his = ME_NAME === "Muhammad", alone = leadOf(t.project) === ME_NAME && members(t.project).length < 2;
  navigator.clipboard.writeText(url).then(() => !alone ? toast("Link copied") : !his ? toast("Link copied. Only you can open it.")
    : toast(`Link copied. Only you see ${t.project} so far.`, () => { S.share = t.project; render(); }, "Share"), () => toast(`Could not copy. The link is ${url}`, null, "", 12000));
}
// Opened from a link: S.want is the number, kept until the person is signed in and the tasks are there.
// The same answer for a task that does not exist and one this person may not see, so a link never tells anything about a task.
function openWanted() {
  const id = S.want; if (!id) return;
  S.want = 0; history.replaceState(null, "", "/");
  if (task(id)) { S.seq = [id]; openTask(id); } else { S.noTask = id; render(); }
}
function teamSheets() {
  const wrap = (title, body, foot = "") => `<div class="veil" data-tm="shut"><section class="panel small pick" role="dialog"><div class="ph"><span>${title}</span><button class="x" data-tm="shutx" aria-label="Close">×</button></div><div class="pb">${body}</div>${foot}</section></div>`;
  if (S.noTask) return wrap(`Task ${S.noTask}`, `<p class="suret">${ME_NAME === "Muhammad" ? "This task is not on your board." : "You can't open this task. Ask Muhammad for access."}</p>`, `<div class="whogo"><button class="btn" data-tm="shutx">OK</button></div>`);
  if (S.back) return wrap(...backSheet(S.back));
  const off = S.offAsk && locks().find(l => l.id === S.offAsk);
  if (off) return wrap(`Disconnect ${esc(andList(off.projects))}?`, `<p class="suret">Claude stops reading and answering your notes there. You can allow it again later.</p>`, `<div class="whogo two"><button class="btn soft" data-tm="shutx">Cancel</button><button class="btn" data-tm="lockoffgo" data-id="${off.id}">Take back</button></div>`);
  if (S.tell) return wrap(`Tell ${esc(andList(S.tell.to))}?`, `<p class="meta">Claude sends this on Slack from your account, within 30 minutes. Nothing goes out unless you tap Send.</p><textarea class="in tellt" id="tellt" aria-label="Message" maxlength="2000">${esc(S.tell.text)}</textarea>`, `<div class="whogo two"><button class="btn soft" data-tm="shutx">Skip</button><button class="btn" data-tm="tellgo">Send</button></div>`);
  if (S.ask && S.ask.q) return wrap("New question", `<form class="newq" id="newq"><textarea class="in" id="nqt" rows="3" aria-label="Question" placeholder="What do you want to ask?" maxlength="1500">${esc(S.ask.q.text)}</textarea><textarea class="in" id="nqc" rows="2" aria-label="Background" placeholder="Background, if it helps (optional)" maxlength="2000">${esc(S.ask.q.context)}</textarea></form>`, `<div class="whogo"><button class="btn" form="newq">Add question</button></div>`);
  if (S.ask && S.ask.who) return wrap(esc(S.ask.title), ...whoSheet(S.ask));
  if (S.ask) return wrap(esc(S.ask.title), `${S.ask.note ? `<p class="meta asknote">${esc(S.ask.note)}</p>` : ""}<div class="picklist">${S.ask.opts.map((o, i) => `<button class="pko ${o.on ? "on" : ""}" data-tm="ans" data-i="${i}">${o.face ? face(o.face) : ""}<span>${esc(o.label)}</span>${o.sub ? `<em>${esc(o.sub)}</em>` : ""}<i>${o.on ? "✓" : ""}</i></button>`).join("")}${S.ask.newProj ? `<form class="otherf" id="newpf"><input class="in" id="newpn" placeholder="New project" aria-label="Name of a new project" autocomplete="off" maxlength="60"><button class="btn soft">Add</button></form>` : ""}</div>`, S.ask.foot ? `<div class="whogo"><button class="btn" data-tm="askfoot">${esc(S.ask.foot[0])}</button></div>` : "");
  if (leadOpen()) return leadSheet(wrap);
  if (!S.share) return "";
  const p = S.share, lead = leadOf(p), mine = lead === ME_NAME, joined = members(p);
  if (lead !== "Muhammad") return wrap("Your own list", `<p class="meta">Only you see it. New tasks go in a project now. You can move these there too.</p>${OUT}`);
  if (S.newKey) return wrap(S.newKey.again ? `New link for ${esc(S.newKey.name)}` : `${esc(S.newKey.name)} is added`, keyBox());
  const list = mine ? (S.team || []).filter(m => !m.off).map(m => m.name) : joined.filter(n => n !== lead);
  if (!mine) return wrap(`Who sees ${esc(p)}`, `<div class="tmlist">${[lead, ...list].map(n => personRow(n)).join("")}</div><p class="meta">Muhammad decides who sees ${esc(p)}.</p>${OUT}`);
  return wrap(`Who sees ${esc(p)}`, `<div class="tmlist">${list.map(n => { const on = joined.includes(n); return personRow(n, "", `${dotsBtn(n)}<button class="swb" data-tm="tog" data-n="${esc(n)}" role="switch" aria-checked="${on}" aria-label="${esc(n)} sees ${esc(p)}"><span class="sw ${on ? "on" : ""}"></span></button>`); }).join("")}</div>
    ${addPerson(p)}<button class="tmwhy" data-tm="why" aria-expanded="${!!S.shareWhy}">What can they see?</button>${S.shareWhy ? `<ul class="tmwhyl"><li>They see the roadmap and every task here.</li><li>They can add, edit and reassign any task.</li><li>They can remove only tasks they made.</li><li>Your Details, Source and Claude chat stay private.</li></ul>` : ""}`);
}
const ask = (title, opts) => { S.ask = { title, opts }; render(); };
// A new question for a project. Words you did not send are kept, like a new task
function newQuestion(project) { S.ask = { q: { project, text: unsent.nq || "", context: "" } }; render(); const t = $("#nqt"); if (t) t.focus(); }
document.addEventListener("input", e => { const q = S.ask && S.ask.q; if (!q) return; if (e.target.id === "nqt") keepWords("nq", q.text = e.target.value); if (e.target.id === "nqc") q.context = e.target.value; });
document.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && /^nq[tc]$/.test(e.target.id)) { e.preventDefault(); $("#newq").requestSubmit(); } });
document.addEventListener("submit", async e => {
  if (e.target.id !== "newq") return; e.preventDefault(); e.stopImmediatePropagation();
  const { project, text, context } = S.ask.q, b = $(".whogo .btn"); if (!text.trim()) return $("#nqt").focus(); if (b.disabled) return; b.disabled = true;
  let q; try { q = await api("questions", "POST", { project, question: text.trim(), context: context.trim() }); } catch (x) { b.disabled = false; return; } // your words stay in the box
  keepWords("nq", ""); S.questions = [...S.questions.filter(x => x.id !== q.id), q]; S.ask = null; render(); toast(`Question ${q.id} added`, () => qUpdate(q.id, { archived: true }));
});
// Who does it: tick 1 person or several, then the button. "Nobody yet" stands alone.
const inOrder = l => [...l].sort((a, b) => (b === ME_NAME) - (a === ME_NAME)); // your own name comes first
// p = a project, or several when the tasks come from more than one
function askWho(title, p, cur, run) {
  const ps = [].concat(p), list = [...new Set([...ps.flatMap(peopleIn), ...cur])].filter(n => n !== NOBODY && (ps.every(x => leadOf(x) === "Muhammad") || n === ME_NAME));
  S.ask = { title, who: true, list, cur, sel: [...cur], moved: false, run }; render();
}
const ownerFor = sel => sel.length === 1 && sel[0] === ME_NAME ? "" : inOrder(sel).join(", ");
function whoSheet(a) {
  const n = a.sel.length, same = n && a.cur.length && ownerFor(a.sel) === ownerFor(a.cur), to = inOrder(a.sel).map(x => x === ME_NAME ? "me" : x);
  const label = !n ? "Pick a person" : same ? "Keep as it is" : a.sel[0] === NOBODY ? "Leave it unassigned" : ownerFor(a.sel) === "" ? "Make it my task" : n > 2 ? `Give to ${n} people` : `Give to ${esc(andList(to))}`;
  const wk = x => S.tasks.filter(t => hasOwner(t, x) && isOpen(t) && t.due && t.due <= addDays(6)).length;
  return [`<div class="picklist whos">${[...a.list, NOBODY].map(x => `<button class="pko ${a.sel.includes(x) ? "on" : ""}" role="checkbox" aria-checked="${a.sel.includes(x)}" data-tm="who" data-n="${esc(x)}">${face(x)}<span>${x === ME_NAME ? "Me" : esc(x)}</span>${x === NOBODY ? "" : `<em>${wk(x)} this week</em>`}<span class="cbx ${a.sel.includes(x) ? "on" : ""}"></span></button>`).join("")}
    ${ME_NAME === "Muhammad" ? `<form class="otherf" id="otherf"><input class="in" id="othern" placeholder="Someone else" aria-label="Another name" autocomplete="off" maxlength="40"><button class="btn soft">Add</button></form>` : ""}</div>`, `<div class="whogo"><button class="btn" data-tm="whogo" ${n ? "" : "disabled"}>${label}</button></div>`];
}
function tickWho(n) {
  const a = S.ask, on = a.sel.includes(n);
  // Giving away your own task: the first name you tap takes your place. Tick Me again to share it.
  const swap = !on && !a.moved && a.sel.length === 1 && a.sel[0] === ME_NAME && n !== NOBODY;
  a.sel = on ? a.sel.filter(x => x !== n) : n === NOBODY ? [NOBODY] : [...(swap ? [] : a.sel.filter(x => x !== NOBODY)), n]; a.moved = true;
}
function drawWho() { const box = $(".pick .pb"), y = box ? box.scrollTop : 0; render(); const b = $(".pick .pb"); if (b) b.scrollTop = y; }
// A finished task you give to someone else leaves your approvals, so its card closes, or the next approval opens
async function giveTask(id, owner) {
  const t = task(id), asked = canApprove(t); if (owner === t.owner) return;
  const had = ownersOf(t), saving = update(id, { owner }, gaveTo(owner, asked)).then(() => offerTell([id], had));
  if (asked && !hasOwner(t, ME_NAME) && S.open === id) { if (inRun() && S.run.indexOf(id) < S.run.length - 1) stepTask(1); else closeTask(); }
  return saving;
}
// ---------- telling them on Slack: Claude's message, sent only after you tap Send ----------
const canTell = n => n !== ME_NAME && n !== NOBODY && n !== "Claude";
const tellOf = t => t.tell || (S.tasks.find(x => x.tell && x.tell.ids.includes(t.id) && x.tell.to.every(n => hasOwner(t, n))) || {}).tell;
function tellText(list, to) {
  const about = t => t.about && t.about.trim() ? `\n${t.about.trim()}` : "", date = t => !t.due ? "No date yet" : `${t.due < addDays(0) ? "Was due" : "Due"} ${prettyDue(t.due)}`;
  const hi = `Hi ${andList(to)},\n\nMuhammad has given you `, end = "Please reply here if anything is unclear. Thank you.";
  if (list.length > 1) return `${hi}these ${list.length} tasks:\n\n${list.map(t => `• ${t.title}. ${date(t)}`).join("\n")}\n\n${end}`;
  const t = list[0]; return `${hi}this task:\n\n“${t.title}”${about(t)}\n\n${t.due && t.due < addDays(0) ? `It was due ${prettyDue(t.due)}. Please say when you can finish it.` : t.due ? `It is due ${prettyDue(t.due)}.` : "It has no date yet. Please say when you can finish it."}\n\n${end}`;
}
// had = who had it before; only new people get a message
function offerTell(ids, had = []) {
  const list = ids.map(task).filter(t => t && isOpen(t)); if (ME_NAME !== "Muhammad" || !list.length || S.ask) return;
  const to = ownersOf(list[0]).filter(n => canTell(n) && !had.includes(n)); if (!to.length) return;
  S.tell = { id: list[0].id, ids: list.map(t => t.id), to, text: tellText(list, to) }; render();
}
async function sendTell(x) {
  try { merge(await api(`tasks/${x.id}/tell`, "POST", { to: x.to.join(", "), text: x.text, ids: x.ids })); } catch (e) { return false; }
  render(); toast(`${andList(x.to)} will get it on Slack`, () => stopTell(x.id)); return true;
}
async function stopTell(id) {
  const x = task(id).tell; if (!x) return;
  try { merge(await api(`tasks/${id}/tell`, "POST", { cancel: true })); } catch (e) { return; }
  render(); toast("Message cancelled", () => sendTell({ ...x, id }));
}
// One line on the open task: is the message waiting, sent or stuck. quiet = also offer to write one.
function tellLine(t, quiet) {
  if (ME_NAME !== "Muhammad" || !isOpen(t)) return "";
  const x = tellOf(t), to = others(t).filter(canTell), id = x ? x.ids[0] : t.id; if (!to.length) return "";
  if (!x) return quiet && t.status !== "check" ? `<div class="tell"><button data-tm="tellnew" data-id="${t.id}">Tell ${esc(andList(to))} on Slack</button></div>` : "";
  const who = esc(andList(x.to));
  return x.state === "sent" ? `<div class="tell"><span>✓ ${who} told on Slack, ${esc(prettyDue(iso(new Date(x.sentAt))))}</span></div>`
    : x.state === "failed" ? `<div class="tell bad"><span>${who} not told yet. ${esc(x.problem)}</span><button data-tm="tellagain" data-id="${id}">Try again</button></div>`
    : `<div class="tell"><span>Slack message to ${who} ${isShut(t.project) ? `waits. No Claude project reads notes for ${esc(t.project)} yet` : "goes out within 30 minutes"}</span><button data-tm="tellstop" data-id="${id}">Cancel</button></div>`;
}
const dayOpts = run => [["Today", addDays(0)], ["Tomorrow", addDays(1)], ["This weekend", nextDow(6)], ["Next week", nextDow(1, 1)], ...recentDay(), ["No date", ""]].map(([l, d]) => ({ label: l, sub: d ? prettyDue(d) : "", run: () => run(d) }));
const gaveTo = (o, asked) => o === NOBODY ? "Moved to Unassigned" : o ? `Given to ${andList(o.split(", ").map(n => n === ME_NAME ? "you" : n))}${asked && !o.split(", ").includes(ME_NAME) ? ". It is off your list" : ""}` : "It is your task now";

// ---------- who reads your notes: each project's lock ----------
const locks = () => (S.locks && S.locks.list) || [];
const lockFor = name => locks().find(l => l.state !== "asked" && l.projects.some(p => p.toLowerCase() === name.toLowerCase()));
const lastRead = name => ((S.locks && S.locks.last) || {})[name.toLowerCase()];
const isShut = name => { const l = lockFor(name); return l ? l.state === "off" : !!(S.locks && S.locks.all); };
// What a waiting note says: honest when no Claude project collects it, or when the last check was long ago
function noteLine(name) {
  if (isShut(name)) return `Saved, but no Claude project reads notes for ${name} yet.`;
  const last = lastRead(name); return !last || Date.now() - new Date(last) > 3 * 3600e3 ? `Saved. ${last ? `Notes for ${name} were last read ${ago(last)}.` : `Notes for ${name} have not been read yet.`}` : "Sent. Claude answers within the hour.";
}
// A Claude project asks for its code: nothing opens until you tap Allow
// ---------- backup: a locked copy goes to his Google Drive every night ----------
const backupOld = () => ME_NAME === "Muhammad" && S.backup !== undefined && !(S.backup && Date.now() - Date.parse(S.backup.at) < 50 * 3600e3);
const dayTime = i => new Date(i).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).replace(/,/g, "").replace(/ (\d+:\d+) (am|pm)/i, (_, t, m) => `, ${t} ${m.toUpperCase()}`);
const backupCard = () => backupOld() ? `<div class="askc"><p><b>${S.backup ? `The last backup was ${dayTime(S.backup.at)}` : "There is no backup yet"}</b></p><small>The nightly copy did not arrive. Save one yourself, or ask Claude to run it.</small><div><a class="btn" href="/x/backup" download>Save a copy</a></div></div>` : "";
function backupBlock() {
  return `<div class="tblock">
    <p class="meta">${S.backup ? `Last copy: ${dayTime(S.backup.at)}, in your Google Drive. ` : ""}Every night a locked copy goes to the folder “My Tasks backups”. Only your My Tasks password opens it.</p>
    <div class="row2"><label class="btn soft">Restore a copy<input type="file" id="bfile" accept=".json,application/json" hidden></label><a class="btn" href="/x/backup" download>Save a copy</a></div></div>`;
}
const backSheet = b => [b.info ? `Go back to ${esc(dayTime(b.info.at))}?` : "Which password locked it?", b.info ? `<p class="suret">This copy has ${b.info.tasks} tasks. Everything you changed after that goes away. You can undo it.</p>` : `<p class="suret">It was locked with an older My Tasks password.</p><input class="in" id="bpass" type="password" aria-label="Old password" autocomplete="off">`,
  `<div class="whogo two"><button class="btn soft" data-tm="shutx">Cancel</button><button class="btn" data-tm="${b.info ? "backgo" : "backcheck"}">${b.info ? "Go back" : "Open"}</button></div>`];
async function openCopy() {
  const first = !S.back.password;
  try { S.back.info = await api("restore", "POST", { file: S.back.file, password: S.back.password }); } catch (e) { if (e.offline) S.back = null; else if (first) clearToast(); } // the first miss only asks for the older password
  render(); if ($("#bpass")) $("#bpass").focus();
}
document.addEventListener("change", async e => {
  if (e.target.id !== "bfile" || !e.target.files[0]) return;
  let file; try { file = JSON.parse(await e.target.files[0].text()); } catch (x) {}
  if (!file || file.app !== "my-tasks") return toast("This isn't a My Tasks copy.");
  S.menu = false; S.back = { file, password: "" }; await openCopy();
});
function askCards() {
  const l = ME_NAME === "Muhammad" ? locks().filter(x => x.state === "asked") : [];
  return l.map(x => { const now = x.projects.map(lockFor).filter(o => o && o.state === "open" && o.from !== x.from)[0];
    return `<div class="askc"><p><b>${esc(x.from)}</b> asks to read and answer your notes in <b>${esc(andList(x.projects))}</b>.</p><small>Its word is <b>${esc(x.word)}</b>. Allow it only if that chat shows the same word.${now ? ` ${esc(now.from)} reads them today and will stop.` : ""}</small><div><button class="btn soft" data-tm="lockno" data-id="${x.id}">No</button><button class="btn" data-tm="lockyes" data-id="${x.id}">Allow</button></div></div>`; }).join("");
}
// ---------- connected projects: 1 list, in Connect Claude. The server says yes or no, and why (connOf in api/app.js) ----------
const connFor = name => ((S.locks && S.locks.conn) || {})[name.toLowerCase()] || { state: "none", on: false, why: "Not set up yet", from: "", last: "" };
const connNames = () => S.projects.map(p => p.name).filter(n => leadOf(n) === "Muhammad");
function connCount() {
  const names = connNames(), c = names.map(connFor);
  return { on: c.filter(x => x.on).length, all: names.length, ask: locks().filter(l => l.state === "asked").length, broken: c.some(x => ["never", "stale", "refused"].includes(x.state)) };
}
// What he pastes in the chat of a project that is not connected. It holds no code.
const fixText = name => `Connect this Claude project to My Tasks. It looks after the My Tasks project "${name}" and no other. Do every step, then tell me in 1 line if it works.
1. Look in this project's private memory for its My Tasks code. If there is one, call the My Tasks inbox tool with project: "${name}" and that code.
2. If there is no code, or the site refuses it, call inbox with ask_code: true, project: "${name}" and from: the name of this Claude project. Save the code in this project's private memory. Then tell me the word, so I can tap Allow on My Tasks. Never write the code in a chat, a task or a file.
3. Make sure 2 scheduled tasks check the notes, at minute 17 and minute 47 of every hour, in this project's main chat. Each one reads the code from private memory and passes it to inbox. If they exist, correct them. Do not add more.
4. After I tap Allow, do 1 check with the code right away.
If this Claude project cannot run scheduled tasks, tell me.`;
// Connect Claude is 1 short page: what needs him, then 1 line for each other part. A line opens its own page (S.cp), with a way back.
const connSoon = c => c.state === "fresh" || c.state === "ask"; // nothing is wrong, it only has to start
const cpLine = (page, label, side = "", dot = "") => `<button class="cpl" data-tm="cp" data-p="${page}">${dot}<b>${label}</b><em>${side}</em><i aria-hidden="true">›</i></button>`;
function connHome() {
  const cc = connCount(), no = connNames().filter(n => !connFor(n).on).sort((a, b) => connSoon(connFor(a)) - connSoon(connFor(b)));
  const row = n => { const c = connFor(n), l = lockFor(n), soon = connSoon(c);
    return `<div><span class="nd2 ${soon ? "" : "shut"}"></span><p><b>${esc(n)}</b><small>${esc(c.why)}</small></p>${soon ? "" : c.state === "off" ? `<button data-tm="lockyes" data-id="${l.id}">Allow again</button>` : `<button data-tm="connfix" data-p="${esc(n)}" aria-label="Copy the fix for ${esc(n)}">Copy fix</button>`}</div>`; };
  return `${askCards()}${no.length ? `<div class="nlist">${no.map(row).join("")}</div>` : ""}${no.some(n => !connSoon(connFor(n)) && connFor(n).state !== "off") ? `<p class="meta cph">Copy fix, then paste it in that project's Claude chat.</p>` : ""}
    <div class="cpls">${cpLine("on", `${cc.on} connected`, "", `<span class="nd2 ${cc.on ? "ok" : ""}"></span>`)}${cpLine("backup", "Backup", S.backup ? dayTime(S.backup.at) : "None yet", backupOld() ? `<span class="nd2 shut"></span>` : "")}${cpLine("team", "Your team", (S.team || []).length || "")}${cpLine("address", "Connector address")}</div>${PHONE.matches ? OUT : ""}`;
}
function connPage() {
  const yes = connNames().filter(n => connFor(n).on), free = connNames().filter(n => !lockFor(n)), all = S.locks && S.locks.all;
  return `<p class="meta">These projects checked your notes in the last 3 hours.</p><div class="nlist">${yes.map(n => { const c = connFor(n); return `<div><span class="nd2 ok"></span><p><b>${esc(n)}</b><small>${ago(c.last)}${c.from && c.from.toLowerCase() !== n.toLowerCase() ? ` · ${esc(c.from)}` : ""}</small></p><button class="quiet" data-tm="lockoff" data-id="${lockFor(n).id}" aria-label="Take back the code of ${esc(n)}">Take back</button></div>`; }).join("")}</div>
    ${free.length ? `<button class="btn soft wide1" data-tm="lockall" data-k="${all ? "" : "1"}">${all ? "Unlock" : "Lock"} projects with no code</button>` : ""}`;
}
const addressPage = () => `<p class="meta">You need this once per Claude account. In Claude: Settings → Connectors → Add custom connector. Name it “My Tasks” and paste this address. Keep it private: it works like a key.</p><div class="in mono" id="curl">${esc(S.curl || "…")}</div><button class="btn wide1" data-act="copy">Copy address</button>`;
const CP = { on: ["Connected projects", connPage], backup: ["Backup", () => backupBlock()], team: ["Your team", () => teamBlock()], address: ["Connector address", addressPage] };
async function setLocks(path, body, msg, undo) {
  try { S.locks = await api(path, "POST", body); } catch (e) { return; }
  render(); if (msg) toast(msg, undo);
}

// ---------- team keys ----------
function teamBlock() {
  const t = S.team || [], sees = n => S.projects.filter(p => (p.members || []).includes(n)).map(p => p.name).join(", ");
  return `<div class="tblock">
    <div class="tmlist">${t.map(m => personRow(m.name, m.off ? "Can't sign in" : sees(m.name) ? `Sees ${sees(m.name)}` : "No shared projects yet", dotsBtn(m.name), m.off)).join("")}</div>
    ${S.newKey ? keyBox() : addPerson("")}</div>`;
}
// 1 person in Share and in Your team: a face, a name and what you can do with it. New link and Remove sit behind the 3 dots (or a right-click)
const personRow = (n, sub = "", end = "", off = false) => `<div class="tmrow ${off ? "off" : ""}" data-n="${esc(n)}">${face(n)}<span><b>${esc(nameOf(n))}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>${end}</div>`;
const dotsBtn = n => `<button class="tmdots" data-tm="pmenu" data-n="${esc(n)}" aria-haspopup="menu" aria-label="More for ${esc(n)}">${pi("more")}</button>`;
const addPerson = p => `<form class="tadd one tmadd" id="tadd" ${p ? `data-share="${esc(p)}"` : ""}><input class="in" id="tname" name="n" placeholder="Add a person" aria-label="Name" autocomplete="off" maxlength="30"><button class="btn">Add</button></form>`;
function personMenu(n, box) {
  const m = (S.team || []).find(x => x.name === n); if (!m) return;
  popMenu(box, [["link", "New link", () => newLink(n)], ...(S.share ? [] : [["out", m.off ? "Switch on" : "Switch off", () => switchPerson(n)]]), ["bin", "Remove", () => removePerson(n)]], n);
}
document.addEventListener("contextmenu", e => { const b = e.target.closest(".tmrow"), d = b && b.querySelector(".tmdots"); if (!d || document.querySelector(".popv")) return; e.preventDefault(); if (e.pointerType !== "touch") personMenu(b.dataset.n, { left: e.clientX, top: e.clientY, bottom: e.clientY }); });
const newLink = n => sure(`New link for ${n}?`, "New link", async () => { S.newKey = { ...await api("team", "POST", { name: n }), again: true }; await load(); render(); }, "The old link stops working.");
const removePerson = n => sure(`Remove ${n}?`, "Remove", async () => { await setGone(n, true); toast(`${n} is removed`, () => setGone(n, false)); }, "Their link stops working. Their tasks stay.");
function switchPerson(n) {
  const off = !(S.team.find(x => x.name === n) || {}).off, set = async v => { const m = await api(`team/${encodeURIComponent(n)}`, "PATCH", { off: v }); S.team = S.team.map(x => x.name === m.name ? m : x); render(); };
  return major(off ? `Switch off ${n}?` : `Switch on ${n}?`, off ? "Switch off" : "Switch on", async () => { await set(off); toast(off ? `${n} can't sign in now` : `${n} can sign in again`, () => set(!off)); },
    off ? `${n} and their Claude can't open My Tasks until you switch them on again. Their tasks stay.` : `${n} and their Claude can open the shared projects again, with the same link.`);
}
async function setGone(n, gone) { await api(`team/${encodeURIComponent(n)}`, "PATCH", { gone }); await load(); }
const keyBox = () => `<div class="newkey"><p class="meta"><b>The private link for ${esc(S.newKey.name)} is ready.</b> Copy this message and send it to ${esc(S.newKey.name)} privately. It shows only once.</p><textarea class="in mono" id="setupmsg" rows="6" readonly>${esc(setupMessage(S.newKey))}</textarea><div class="row2"><button class="link" data-act="keydone">Done</button><button class="btn" data-act="copysetup">Copy message</button></div></div>`;
// What a colleague's Claude is told, with the names of the projects this person sees
function claudePrompt(name) {
  const ps = S.projects.filter(p => leadOf(p.name) === "Muhammad" && (p.members || []).includes(name)), q = ps.map(p => `"${p.name}"`), many = q.length > 1, own = [...new Set(ps.filter(p => hasPipe(p.name)).flatMap(p => viewsOn(p.name).map(v => v.name)))], tabs = ps.some(p => hasPipe(p.name)) ? ["Sales pipeline", ...own] : [], all = many ? andList(q) : q[0] || "the projects I can see";
  const rules = [
    `When I mention real work or finish a meeting, add the tasks to ${many ? "the project they belong to. If that isn't clear, ask me" : q[0] || "the right project"}. Give each one a clear title, an owner and a date. If you don't know the date, ask me.`,
    "Before you add a task, check if it's already there. If it is, update it. Small parts of a task go in as steps, not as new tasks.",
    "When I say something moved, update the task: where it is now and what happens next.",
    "When work is finished, move it to Check, so Muhammad Albaloshi can approve it. Don't mark it done yourself.",
    "You can create, edit and reassign any task in the project. Tell me before you change someone else's task, and only remove tasks I made.",
    "If I need a decision from Muhammad Albaloshi, look in the questions list first. If it isn't there, add the question.",
    ...(tabs.length ? [`${many ? "Some projects have" : "The project has"} more tabs next to Tasks: ${andList(tabs)}. Keep them up to date too. list_projects says how to read and change each tab, so look there first, also when a new tab shows up.`] : []),
    ...(tabs.length ? ["Businesses go in the Sales pipeline, not in the task list. After a call or a message with one, update its stage and its next follow-up date."] : []),
    ...(own.length ? [`When a step for a client is finished, or its person or date changes, update it in ${andList(own)}. Mark a step done only when it is really finished.`] : []),
    "Never add personal things. Keep everything short and in plain words."];
  return `Use the My Tasks connector as my work board for ${all}, instead of monday.com.
First, check that My Tasks is connected. If it isn't, stop and tell me. Then show me my open tasks, with late ones on top.
From now on, in this project:
${rules.map((r, i) => `${i + 1}. ${r}`).join("\n")}
Please save these rules in this project, so every new chat follows them.`;
}
function setupMessage(m) {
  return `Hi ${m.name}, here is your access to My Tasks. Keep these links private. They work like a password.

1. Open your board:
${m.site}
If it asks for a password or key, paste this whole message there.

2. Connect your Claude (optional):
In Claude: Settings > Connectors > Add custom connector.
Name: My Tasks
URL: ${m.url}

3. Then paste everything below this line into your Claude project:

${claudePrompt(m.name)}`;
}

// ---------- clicks, drag and keys ----------
// Giving a task away can also change its status and card; Undo puts those back too
const undoOwner = (old, t, patch) => ({ ...patch, ...Object.fromEntries(["status", "now", "ask", "next", "notes"].filter(k => t && (old[k] || "") !== (t[k] || "")).map(k => [k, old[k] || ""])) });
function changeSelected(patch, msg) {
  const n = S.sel.length, go = () => applySelected(patch, msg); // 1 task moves at once, like a swipe
  const q = patch.status ? `Move ${manyTasks(n)} to ${WORD[patch.status]}?` : patch.due ? `Move ${manyTasks(n)} to ${prettyDue(patch.due)}?` : patch.due === "" ? `Take the date off ${manyTasks(n)}?` : patch.owner === NOBODY ? `Move ${manyTasks(n)} to Unassigned?` : `Give ${manyTasks(n)} to ${patch.owner ? andList(patch.owner.split(", ").map(x => x === ME_NAME ? "you" : x)) : "you"}?`;
  if (n > 1 && !(S.plan && patch.owner == null)) sure(q, patch.owner != null && patch.owner !== NOBODY ? "Give" : patch.due === "" ? "Take off" : "Move", go); else go();
}
async function applySelected(patch, msg) {
  const ids = S.sel.slice(), to = ids.map(id => [id, (patch.status === "done" && approvePart(task(id))) || patch]), stay = patch.status === "done" ? to.filter(x => x[1].status !== "done").length : 0;
  const old = to.map(([id, p]) => { const t = task(id); return [id, Object.fromEntries(Object.keys(p).map(k => [k, t[k] || ""]))]; });
  S.sel = null; render();
  const before = new Map(ids.map(id => [id, { ...task(id) }]));
  const run = l => Promise.all(l.map(([id, p]) => api("tasks/" + id, "PATCH", p).then(() => 1, () => 0))).then(async r => { await load(); return r.filter(Boolean).length; });
  const n = await run(to); if (!n) return;
  const places = patch.priority ? newPlace(ids) : [];
  if (patch.owner != null) old.forEach(o => { o[1] = undoOwner(before.get(o[0]), task(o[0]), o[1]); });
  if (patch.owner) offerTell(ids.filter(id => !task(id) || (task(id).owner === patch.owner && before.get(id).owner !== patch.owner)));
  toast(`${stay ? `${n > stay ? `${n - stay} done. ` : ""}${stay} approved, still open for the next step` : `${n} task${n > 1 ? "s" : ""} ${msg}`}${n < ids.length ? `. ${ids.length - n} did not change` : ""}`, async () => { await run(old); if (places.length) { await Promise.all(places.map(x => putOrder(...x))); render(); } });
}
async function setShare(p, n, on) { await api(`projects/${encodeURIComponent(p)}/share`, "POST", { name: n, on }); await load(); }
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-tm]"); if (!el || swiped) return;
  const d = el.dataset, k = d.tm, id = +d.id, t = id ? task(id) : null, redraw = () => { remember(); S.anim = "list"; render(); };
  if (k === "shut" && e.target !== el) return;
  e.stopImmediatePropagation(); // these buttons sit inside rows that open a task
  if (k === "shut" || k === "shutx") { const was = S.ask; S.share = null; S.ask = null; S.newKey = null; S.tell = null; S.back = null; S.offAsk = 0; S.noTask = 0; if (!was) closeLead(); return render(); }
  if (k === "copylink") return copyLink(t);
  if (k === "backcheck") { S.back.password = $("#bpass").value; return openCopy(); }
  if (k === "backgo") { const b = S.back; el.disabled = true; try { await api("restore", "POST", { file: b.file, password: b.password, go: true }); } catch (x) { el.disabled = false; return; } S.back = null; render(); await load(); return toast(`You are back at ${dayTime(b.info.at)}`, async () => { await api("restore", "POST", { undo: true }); await load(); }, "Undo", 20000); }
  if (k === "scope") { S.scope = d.k; S.person = ""; S.sel = null; return redraw(); }
  if (k === "person") { S.person = S.person === d.n ? "" : d.n; S.sel = null; return redraw(); }
  if (k === "wkone") { S.scope = d.n === NOBODY ? "none" : d.n === ME_NAME ? "mine" : "all"; S.person = S.scope === "all" ? d.n : ""; S.lay = "list"; return redraw(); }
  if (k === "lay") { S.lay = d.k; S.sel = null; return redraw(); }
  if (k === "files") { const r = el.getBoundingClientRect(); return popMenu({ left: r.left, top: r.top, bottom: r.bottom + 4 }, proj(S.view.slice(2)).files.map(f => ["text", f.title, () => window.open(f.url, "_blank", "noopener")]), "Files"); }
  if (k === "whose") {
    const p = S.view.slice(2), r = el.getBoundingClientRect(), set = (s, x = "") => () => { S.scope = s; S.person = x; S.sel = null; redraw(); }, n = f => S.tasks.filter(t => t.project === p && isOpen(t) && f(t)).length;
    return popMenu({ left: r.left, top: r.top, bottom: r.bottom }, [["all", "Everyone", () => true], ["mine", "My tasks", isMine], ["none", "Unassigned", t => t.owner === NOBODY]].map(([s, l, f]) => [S.scope === s && !S.person ? "check" : "", l, set(s), n(f)])
      .concat(peopleIn(p).filter(x => x !== ME_NAME).map(x => [S.person === x ? "check" : "", x, set("all", x), n(t => hasOwner(t, x))])), "Whose tasks");
  }
  if (k === "gby" && !PHONE.matches) { const r = el.getBoundingClientRect(); return popMenu({ left: r.left, top: r.top, bottom: r.bottom }, GROUPS.filter(g => g[0] !== "person" || peopleIn(S.view.slice(2)).length > 1).map(([x, l]) => [S.gby === x ? "check" : "", l, () => { S.gby = x; redraw(); }]), "Group by"); }
  if (k === "gby") return ask("Group by", GROUPS.filter(g => g[0] !== "person" || peopleIn(S.view.slice(2)).length > 1).map(([x, l]) => ({ label: l, on: S.gby === x, run: () => { S.gby = x; redraw(); } })));
  if (k === "sel") { S.sel = S.sel ? null : []; return render(); }
  if (k === "pick") { if (!canEdit(t)) return toast(`Only ${whoText(t)} can change this task.`); S.sel = S.sel.includes(id) ? S.sel.filter(x => x !== id) : [...S.sel, id]; return render(); }
  if (k === "bulk") {
    if (d.k === "done") return changeSelected({ status: "done" }, "done");
    if (d.k === "priority") return ask("Priority", PRIOS.map(([x, l]) => ({ label: l, run: () => changeSelected({ priority: x }, `set to ${l}`) })));
    if (d.k === "status") return ask("Move to", Object.keys(WORD).map(s => ({ label: WORD[s], run: () => changeSelected({ status: s }, `moved to ${WORD[s]}`) })));
    if (d.k === "due") return ask("Due date", dayOpts(x => changeSelected({ due: x }, x ? `due ${prettyDue(x)}` : "with no date")));
    return askWho("Give to", S.plan ? [...new Set(S.sel.map(x => task(x).project))] : S.view.slice(2), [], n => changeSelected({ owner: n }, n === NOBODY ? "moved to Unassigned" : n ? `given to ${andList(n.split(", ").map(x => x === ME_NAME ? "you" : x))}` : "given to you"));
  }
  if (k === "take") return update(id, { owner: "" }, "It is your task now");
  if (k === "give") return askWho("Who does it?", t.project, ownersOf(t), n => giveTask(id, n));
  if (k === "cp") { S.cp = d.p || ""; render(); const f = $(".cphead button, .cpls button"); if (f) f.focus({ preventScroll: true }); return; }
  if (k === "connfix") return navigator.clipboard.writeText(fixText(d.p)).then(() => toast(`Copied. Paste it in the chat of ${connFor(d.p).from || d.p}`), () => toast("Could not copy. Try again."));
  if (k === "lockyes") { const l = locks().find(x => x.id === id); return setLocks(`locks/${id}`, {}, `${l.from} can now read notes in ${andList(l.projects)}`, () => setLocks(`locks/${id}`, { off: true }, "Taken back. Its code no longer works")); }
  if (k === "lockno") return major(`Say no to ${locks().find(x => x.id === id).from}?`, "Say no", () => setLocks(`locks/${id}`, { no: true }, "Not allowed. Its code will never work"), "Its code will never work. It has to ask again with a new one.");
  if (k === "lockoff") { S.offAsk = id; render(); const c = $(".pick .btn.soft"); if (c) c.focus({ preventScroll: true }); return; }
  if (k === "lockoffgo") { S.offAsk = 0; const l = locks().find(x => x.id === id); return setLocks(`locks/${id}`, { off: true }, `${l.from} can no longer read these notes`, () => setLocks(`locks/${id}`, {}, "Allowed again")); }
  if (k === "lockall") { const on = !!d.k; return major(on ? "Lock every project with no code?" : "Unlock the projects with no code?", on ? "Lock" : "Unlock", () => setLocks("locks", { all: on }, on ? "Every project is locked" : "Projects with no code are unlocked", () => setLocks("locks", { all: !on })), on ? "Claude stops reading your notes there until you allow each one." : "Any of your Claude projects can read the notes there."); }
  if (k === "tellgo") { const x = S.tell; x.text = $("#tellt").value.trim(); if (!x.text) return $("#tellt").focus(); S.tell = null; render(); if (!await sendTell(x)) { S.tell = x; render(); } return; }
  if (k === "tellnew") return offerTell([id]);
  if (k === "tellagain") { S.tell = { ...t.tell, id }; return render(); }
  if (k === "tellstop") return stopTell(id);
  if (k === "who") { tickWho(d.n); return drawWho(); }
  if (k === "whogo") { const a = S.ask, o = ownerFor(a.sel); S.ask = null; render(); return a.cur.length && o === ownerFor(a.cur) ? undefined : a.run(o); }
  if (k === "prio") return ask("Priority", PRIOS.map(([p, l]) => ({ label: l, sub: p === "medium" ? "The normal one, no label" : "", on: (t.priority || "medium") === p, run: () => (t.priority || "medium") !== p && update(id, { priority: p }, `Priority: ${l}`) })));
  if (k === "proj") { const names = [...new Set([...addTo(), t.project])].filter(Boolean);
    ask("Project", names.map(n => ({ label: n, on: n === t.project, run: () => n !== t.project && askProject(t, n, "Project changed") }))); if (ME_NAME === "Muhammad") { S.ask.newProj = id; render(); } return; }
  if (k === "rep") return ask("Repeat", Object.keys(REPEAT).map(r => ({ label: REPEAT[r], on: (t.repeat || "") === r, run: () => update(id, { repeat: r }, REPEAT[r]) })));
  if (k === "after") return ask("This task waits for", [{ label: "Nothing", on: !t.after, run: () => update(id, { after: 0 }, "It can start now") }, ...S.tasks.filter(x => x.project === t.project && x.id !== t.id && x.after !== t.id && (x.status !== "done" || x.id === t.after)).map(x => ({ label: x.title, face: ownersOf(x)[0], on: t.after === x.id, run: () => update(id, { after: x.id }, `Waits for “${x.title}”`) }))]);
  if (k === "askfoot") { const go = S.ask.foot[1]; S.ask = null; render(); return go(); }
  if (k === "ans") { const o = S.ask.opts[+d.i]; S.ask = null; render(); return o.run(); }
  if (k === "step") { const x = task(S.open), s = x.steps.map((y, i) => i === +d.i ? { ...y, done: !y.done } : y); return update(x.id, { steps: s }, s.every(y => y.done) ? "All steps done" : s[+d.i].done ? "Step done" : "Step open again"); }
  if (k === "stepm") return stepMenu(el);
  if (k === "share") { S.share = d.p; S.shareWhy = false; return render(); }
  if (k === "pmenu") { const r = el.getBoundingClientRect(); return personMenu(d.n, { left: r.right - 190, top: r.top, bottom: r.bottom }); }
  if (k === "why") { S.shareWhy = !S.shareWhy; return render(); }
  if (k === "tog") {
    const p = S.share, n = d.n, was = members(p).includes(n);
    return major(was ? `Stop sharing ${p} with ${n}?` : `Share ${p} with ${n}?`, was ? "Stop sharing" : "Share", async () => { await setShare(p, n, !was); toast(was ? `${n} no longer sees ${p}` : `${n} now sees ${p}`, () => setShare(p, n, was)); },
      was ? `${n} can no longer open it. Their tasks stay in the project.` : `${n} sees every task in it, and can add, edit and reassign them.`);
  }
});
document.addEventListener("input", e => { if (e.target.id === "tellt" && S.tell) S.tell.text = e.target.value; });
document.addEventListener("submit", e => {
  if (e.target.id === "stepef") return endStepEdit(true);
  if (e.target.id === "stepf") { const v = $("#stepi").value.trim(); if (!v) return PHONE.matches && $("#stepi").blur(); $("#stepi").value = ""; delete M.words[S.open]; addStep(S.open, v); const i = $("#stepi"); if (i) i.focus(); }
  if (e.target.id === "newpf") {
    e.preventDefault(); const v = $("#newpn").value.trim(), id = S.ask.newProj, o = S.ask.opts.find(x => x.label.toLowerCase() === v.toLowerCase()); if (!v) return;
    S.ask = null; render(); return o ? o.run() : askProject(task(id), v, "Project changed");
  }
  if (e.target.id === "otherf") {
    const v = $("#othern").value.replace(/\s*[,;&]\s*/g, " ").trim(), a = S.ask; if (!v) return;
    const n = [...a.list, ...S.tasks.flatMap(ownersOf)].find(x => x.toLowerCase() === v.toLowerCase()) || v; $("#othern").value = "";
    if (n === NOBODY) return; if (!a.list.includes(n)) a.list.push(n);
    if (!a.sel.includes(n)) tickWho(n); drawWho();
  }
});
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || !(S.noTask || S.back || S.offAsk || S.tell || S.ask || S.share || (S.sel && !S.open && !S.search))) return;
  if (S.noTask) S.noTask = 0; else if (S.back) S.back = null; else if (S.offAsk) S.offAsk = 0; else if (S.tell) S.tell = null; else if (S.ask) S.ask = null; else if (S.share) { S.share = null; S.newKey = null; } else S.sel = null;
  e.stopImmediatePropagation(); render();
}, true);
let dragId = 0, dragFrom = "";
const clearOver = () => document.querySelectorAll(".over").forEach(x => x.classList.remove("over"));
document.addEventListener("dragstart", e => { const m = e.target.closest && e.target.closest("[data-drag]"); if (!m) return; dragId = +m.dataset.drag; dragFrom = (m.closest("[data-n]") || { dataset: {} }).dataset.n || ""; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(dragId)); m.classList.add("drag"); });
document.addEventListener("dragend", () => { dragId = 0; clearOver(); document.querySelectorAll(".mini.drag").forEach(x => x.classList.remove("drag")); });
document.addEventListener("dragover", e => { const z = dragId && e.target.closest("[data-drop]"); if (!z) return; e.preventDefault(); if (!z.classList.contains("over")) { clearOver(); z.classList.add("over"); } });
document.addEventListener("drop", e => {
  const z = dragId && e.target.closest("[data-drop]"); if (!z) return;
  e.preventDefault(); const t = task(dragId), d = z.dataset, patch = {}; dragId = 0; clearOver(); if (!t) return;
  if (d.drop === "status") { if (t.status !== d.k) update(t.id, { status: d.k }, `Moved to ${WORD[d.k]}`); return; }
  const n = d.n === NOBODY || t.owner === NOBODY ? ownerFor([d.n]) : ownerFor([...new Set(ownersOf(t).map(x => x === dragFrom ? d.n : x))]); if (n !== t.owner) patch.owner = n; if (d.d !== t.due) patch.due = d.d;
  const had = ownersOf(t);
  if (Object.keys(patch).length) update(t.id, patch, `${nameOf(d.n)}, ${prettyDue(d.d)}`).then(() => patch.owner && offerTell([t.id], had));
});
PHONE.addEventListener("change", () => { if (S.tasks) render(); });
