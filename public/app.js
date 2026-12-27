"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const WORD = { todo: "To do", doing: "Doing", hold: "On hold", check: "Check", done: "Done" };
const isOpen = t => t.status !== "done" && t.status !== "hold"; // On hold = paused: off the open lists and counts, kept in its own fold
let mem = {}; try { mem = JSON.parse(localStorage.getItem("mt") || "{}"); } catch (e) {}
const remember = () => { try { localStorage.setItem("mt", JSON.stringify({ ptab: S.ptab, scope: S.scope, gby: S.gby, lay: S.lay, lastDay: mem.lastDay })); } catch (e) {} };
const S = { cal: "", scope: mem.scope || "all", person: "", gby: mem.gby || "date", lay: mem.lay || "list", sel: null, ask: null, share: null, questions: [], team: [], ptab: mem.ptab || "tasks", oq: null, qdraft: null, pf: "", adding: false, tasks: null, projects: [], view: "work", open: null, day: "", order: { days: {} }, sending: 0, notSent: 0, addDue: "", addPrio: "", draft: "", voice: false, anim: true, showDone: false, showHist: false, pdraft: "", authed: true, menu: false, rec: null, err: "" };

// ---------- data ----------
async function api(p, method = "GET", body) {
  let r;
  try { r = await fetch("/x/" + p, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); }
  catch (e) { if (method !== "GET" && !p.endsWith("/seen")) toast("No internet. Nothing was saved."); throw Object.assign(new Error("offline"), { offline: true }); }
  if (r.status === 401 && p !== "login") { S.authed = false; render(); throw new Error("signed out"); }
  const d = await r.json().catch(() => ({}));
  if (d.same) throw Object.assign(new Error(d.error), { same: d.same }); // the task is already there: the add sheet shows it
  if (!r.ok) { toast(d.error || "Something went wrong"); throw new Error(d.error); }
  return d;
}
// Words you typed but did not send yet, kept on this device until they are sent: by task number, or "nt" for the add sheet
let unsent = {}; try { unsent = JSON.parse(localStorage.getItem("mt.unsent") || "{}"); } catch (e) {}
function keepWords(k, v) { if (v) unsent[k] = v; else delete unsent[k]; try { localStorage.setItem("mt.unsent", JSON.stringify(unsent)); } catch (e) {} }
async function load() {
  if (S.tasks && (S.day !== addDays(0) || S.eve !== evening())) render(); // a new day, or the evening, started while the page was open
  try { const d = await api("all"); const sig = JSON.stringify(d); if (sig === S.lastSig && S.authed) return; S.lastSig = sig; S.tasks = d.tasks; S.projects = d.projects; S.questions = d.questions || []; S.team = d.team || []; S.locks = d.locks; S.backup = d.backup; if (!S.ordering && d.order) S.order = { days: d.order.days || {} }; S.authed = true; if (d.me) ME_NAME = d.me;
    if (S.view.startsWith("p:") && !S.projects.some(p => p.name === S.view.slice(2))) S.view = "projects"; render(); openWanted(); } catch (e) {}
}
const task = id => S.tasks.find(t => String(t.id) === String(id));
function merge(t) { const i = S.tasks.findIndex(x => x.id === t.id); if (i >= 0) S.tasks[i] = t; else S.tasks.unshift(t); }

// ---------- dates ----------
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
let ME_NAME = "Muhammad"; // the person signed in; their own tasks have an empty owner
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
function weekEnd() { const d = new Date(); return Math.max((6 - d.getDay() + 7) % 7, 2); } // UAE week ends Saturday
function bucket(due) {
  if (!due) return "nodate";
  if (due < addDays(0)) return "late";
  if (due === addDays(0)) return "today";
  if (due === addDays(1)) return "tomorrow";
  if (due <= addDays(weekEnd())) return "week";
  if (due <= addDays(weekEnd() + 7)) return "nextweek";
  return "later";
}
const BUCKETS = [["late", "Overdue"], ["today", "Today"], ["tomorrow", "Tomorrow"], ["week", "This week"], ["nextweek", "Next week"], ["later", "Later"], ["nodate", "No date yet"]];
function dueLabel(due) {
  if (!due) return "";
  const b = bucket(due);
  if (b === "today") return "Today"; if (b === "tomorrow") return "Tomorrow";
  const d = new Date(due + "T00:00");
  const s = d.toLocaleDateString(undefined, b === "week" ? { weekday: "short" } : { day: "numeric", month: "short" });
  return b === "late" ? "Due " + s : s;
}
function ago(i) {
  const m = Math.round((Date.now() - new Date(i)) / 6e4);
  if (m < 1) return "just now"; if (m < 60) return m + " min ago";
  const h = Math.round(m / 60); if (h < 24) return h + " h ago";
  return new Date(i).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

// ---------- render ----------
const ICON = {
  work: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h10M4 17h7"/></svg>',
  waiting: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.8-3 3-4.6 5.5-4.6S13.7 16 14.5 19"/><path d="M17 7v5l3 2"/></svg>',
  projects: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>',
  files: '<svg viewBox="0 0 24 24"><path d="M7 3.5h6.5L18 8v12.5H7z"/><path d="M13.5 3.5V8H18"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20.5 20.5"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
};
// Size the title to its text and each chip input to its words
function fitTitle(el) { if (PHONE.matches && el.closest(".op .opn:not(.sub)")) return fitTask(); el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; }
function fitChip(el) { const v = el.value; if (!v) el.value = el.placeholder || ""; el.style.width = "1px"; const w = el.scrollWidth; el.value = v; el.style.width = (w + 6) + "px"; }
function fitDraft(e) { e.style.height = "auto"; e.style.height = Math.min(e.scrollHeight + 2, 160) + "px"; }
function fitPanel() { const t = $("#f-title"); if (t) fitTitle(t); document.querySelectorAll("#draft,#pdraft").forEach(fitDraft); document.querySelectorAll(".pchip input:not([type=date])").forEach(fitChip); }

function render() {
  if (held || dots.held() || winDots.held() || typingStep()) return; // a task is in your hand, or you play with the dots; the page is drawn again when you let go
  document.body.classList.toggle("planning", !!S.plan && S.view === "work");
  if (!S.dpick && !S.dayFor && !S.adding) S.cal = "";
  const app = $("#app"); S.day = addDays(0); S.eve = evening();
  document.documentElement.classList.toggle("lock", !!(S.oq || S.open || S.adding || S.menu || S.pick || S.search || S.ask || S.share || S.tell || S.dayFor || S.noTask));
  const keepX = [...document.querySelectorAll(".dtabs,.chips")].map(e => e.scrollLeft), keepY = window.scrollY;
  // Keep the pop-up where you scrolled it when the page refreshes in the background
  const keepIn = S.open && S.open === S.keptOpen ? [...document.querySelectorAll(".psplit,.pleft,.pchat,.shb,.slist")].map(e => [e.classList.contains("slist") ? "slist" : e.className.split(" ")[0], e.scrollTop]) : [];
  if ($("#sres")) S.sTop = $("#sres").scrollTop;
  if (!S.authed) {
    app.innerHTML = `<div class="login"><form id="login"><h1>My Tasks</h1>${S.want ? `<p class="meta">Sign in to open task ${S.want}. No key? Ask Muhammad for access.</p>` : ""}<input class="in" type="password" name="p" placeholder="Password or key" autocomplete="current-password" autofocus><div class="err" id="err"></div><button class="btn">Open</button></form></div>`;
    return;
  }
  if (!S.tasks) { app.innerHTML = `<div class="login"><div class="meta">${S.err || "Loading your board…"}</div></div>`; return; }
  const ae = document.activeElement, keepId = ae && ae.id, keepVal = ae && ae.value, keepPos = ae && ae.selectionStart;
  const onRow = ae && ae.matches && ae.matches(".main .task[data-open]") ? [ae.dataset.open, rowsNow().indexOf(ae)] : null;
  if (PHONE.matches && S.view === "waiting") S.view = "work"; // laptop only: a phone finds other people's tasks with Search
  if (!PHONE.matches && S.view === "search") S.view = "work"; // a phone has a Search page, a laptop the pop-up
  const v = S.view, mine = S.tasks.filter(t => isMine(t) && isOpen(t)), theirs = S.tasks.filter(t => isGiven(t) && isOpen(t));
  const nav = (id, label, icon, n) => `<button class="nv ${v === id || (id === "projects" && v.startsWith("p:")) ? "on" : ""}" data-view="${id}">${ICON[icon]}<span>${label}</span>${n ? `<em>${n}</em>` : ""}</button>`;
  let main = "";
  if (v === "work") main = workView(mine);
  else if (v === "waiting") main = waitingView(theirs);
  else if (v === "projects") main = projectsView();
  else if (v === "search") main = searchView();
  else if (v.startsWith("p:")) main = projectView(v.slice(2));
  app.innerHTML = `<div class="layout">
    <aside class="side"><div class="brand"><i></i>My Tasks</div>
      <button class="nv sfind" data-act="search">${ICON.search}<span>Search</span><kbd>/</kbd></button>
      ${nav("work", "My Work", "work", S.tasks.filter(t => onList(t) || noDay(t)).length)}${nav("waiting", "Waiting on others", "waiting", theirs.filter(t => !canApprove(t)).length)}
      <div class="lab">Projects</div>${S.projects.map(p => `<button class="pj ${v === "p:" + p.name ? "on" : ""}" data-view="p:${esc(p.name)}"><span>${p.news ? `<span class="dot news"></span>` : ""}${esc(p.name)}</span><em>${p.open || ""}</em></button>`).join("")}
      <button class="connect" data-act="menu"><span class="cdot${ME_NAME === "Muhammad" && (connCount().ask || connCount().broken) ? " warn" : ""}"></span>Connect Claude${ME_NAME === "Muhammad" && connCount().all ? `<em>${connCount().on} of ${connCount().all}</em>` : ""}</button></aside>
    <main class="main${S.anim === true ? " enter" : S.anim === "list" ? " swap" : ""}">${main}</main>
    <nav class="tabs">${nav("work", "My Work", "work")}${nav("projects", "Projects", "projects")}${nav("search", "Search", "search")}</nav>
  </div>${S.oq ? qPanel(qById(S.oq)) : S.open ? panel(task(S.open)) : S.adding ? addSheet() : S.menu ? menu() : S.pick ? pickSheet() : S.search ? searchSheet() : ""}${teamSheets()}${S.dayFor && task(S.dayFor) ? datePick(task(S.dayFor), true) : ""}`;
  S.dayNew = false;
  if (keepId) { const el = document.getElementById(keepId); if (el && el.value !== undefined) { el.value = keepVal; el.focus(); try { el.setSelectionRange(keepPos, keepPos); } catch (e) {} } }
  if (onRow && !S.open) { const l = rowsNow(), to = l.find(r => r.dataset.open === onRow[0]) || l[Math.min(onRow[1], l.length - 1)]; if (to) to.focus({ preventScroll: true }); }
  document.querySelectorAll(".dtabs,.chips").forEach((e, i) => { if (keepX[i]) e.scrollLeft = keepX[i]; });
  if (!S.anim || S.anim === "list") window.scrollTo(0, keepY);
  const restore = !S.fresh, sent = S.fresh === "msg";
  S.keptOpen = S.open;
  S.anim = false; S.fresh = false;
  const bar = $(".pbar i"); if (bar) requestAnimationFrame(() => { bar.style.width = bar.dataset.w + "%"; });
  fitPanel();
  if (restore) keepIn.forEach(([c, y]) => { const e = document.querySelector("." + c); if (e) e.scrollTop = y; });
  if ($("#sres")) $("#sres").scrollTop = S.sTop || 0;
  // A newly opened task, or one you just wrote on, shows the latest part of its story first
  if (sent || !keepIn.some(([c]) => c === "pchat")) { const c = $(".pchat"); if (c) c.scrollTop = c.scrollHeight; }
  dots.mount(); winDots.mount();
}

function head(title, sub, back, plus, extra = "") {
  return `<header class="vh">${back ? `<button class="back" data-view="${back}" aria-label="Back">${ICON.back}</button>` : ""}<div class="vt"><h2>${esc(title)}</h2>${sub ? `<small>${sub}</small>` : ""}</div>${extra}${plus ? `<button class="addbtn" data-act="add" aria-label="Add a task">+</button>` : ""}</header>`;
}
function row(t, opts = {}) {
  const late = t.due && t.due < addDays(0) && isOpen(t), proj = !opts.noProject && (!S.pf || opts.found || S.plan);
  const tag = t.news ? `<span class="mtag new">New reply</span>` : t.waiting ? `<span class="mtag wait">Waiting for reply</span>` : "";
  const edit = canEdit(t), b = blocker(t), n = (t.steps || []).length, picking = !!S.sel && (!!S.plan || S.view.startsWith("p:")) && !S.search;
  const chk = placed(t) && !opts.noCheck, from = chk && !isMine(t) && !opts.face ? whoText(t) : "";
  const sub = opts.sub || (from && !PHONE.matches ? `From ${esc(from)}` : "") || (b && t.status !== "done" ? `Waits for “${esc(b.title)}”` : twinOf(t) ? `Looks like “${esc(twinOf(t).title)}”` : "");
  const by = opts.by || (from && PHONE.matches) ? `<span class="by">From ${esc(opts.by || from)}</span>` : "";
  const work = !(opts.card && planOf(t)) && (opts.work || (chk && !PHONE.matches)) && workLink(t) ? `<a class="rowork" data-pw="link" href="${esc(workLink(t))}" target="_blank" rel="noopener">${esc(linkName(workLink(t)))}</a>` : "";
  const label = chk || (opts.card === "work" && noDay(t)) ? `<span class="chk">Check</span>` : "";
  const right = (opts.at ? `<span class="by">${opts.at}</span>` : "") + label + work + by + (picking ? (opts.face ? faces(t, "s") : "") + (t.due && opts.showDue !== false ? `<span class="due ${late ? "late" : ""}">${dueLabel(t.due)}</span>` : "") : [
    t.repeat && t.status !== "done" ? `<span class="rmark" title="${REPEAT[t.repeat]}">↻</span>` : "",
    n && t.status !== "done" ? `<span class="rmark" title="Steps done">${t.steps.filter(x => x.done).length}/${n}</span>` : "",
    t.owner === NOBODY && isOpen(t) ? `<button class="tg take" data-tm="take" data-id="${t.id}">Take it</button><button class="tg" data-tm="give" data-id="${t.id}">Give</button>` : opts.face ? faces(t, "s") : "",
    t.status === "hold" && !opts.found && edit ? `<button class="nudge reopen" data-reopen="${t.id}">Reopen</button>` : "",
    opts.card ? planBtn(t) : "",
    opts.nudge && t.waiting ? `<button class="nudge busy" data-nudge="${t.id}">Drafting…</button>` : "",
    proj && S.search ? `<span class="pill">${esc(t.project)}</span>` : "",
    t.due && opts.showDue !== false ? `<span class="due ${late ? "late" : ""}">${dueLabel(t.due)}</span>` : opts.nudge && !t.due ? `<span class="due nod">No date</span>` : "",
  ].join(""));
  const place = proj && !S.search ? `<span class="pn">${esc(t.project)}</span>` : ""; // the project sits on the right, across from the name
  const box = picking ? `<span class="cbx ${S.sel.includes(t.id) ? "on" : ""}"></span>` : "";
  return `<div class="task ${t.status}${edit && !picking ? "" : " fixed"}${picking && !edit ? " nosel" : ""}${opts.ord ? " ord" : ""}" ${picking ? `data-tm="pick" data-id="${t.id}"` : `data-open="${t.id}" tabindex="0"`}>
    ${box}${picking ? (S.plan ? bars(t) : "") : prioMark(t)}
    <div class="body"><div class="t"><span class="tt">${opts.found ? mark(t.title, opts.found) : esc(t.title)}</span></div>${sub ? `<div class="fsub">${sub}</div>` : ""}${tag ? `<div class="mline">${tag}</div>` : ""}</div>${place}
    ${right ? `<div class="rt">${right}</div>` : ""}${picking || PHONE.matches ? "" : quickBtns(t, opts)}</div>`;
}
const short = s => new Date(s + "T00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
function bucketLabel(b) {
  const we = weekEnd();
  if (b === "today") return `Today (${short(addDays(0))})`;
  if (b === "tomorrow") return `Tomorrow (${short(addDays(1))})`;
  if (b === "week") return `This week (${short(addDays(2))} to ${short(addDays(we))})`;
  if (b === "nextweek") return `Next week (${short(addDays(we + 1))} to ${short(addDays(we + 7))})`;
  return Object.fromEntries(BUCKETS)[b];
}
function grouped(list, opts) {
  return BUCKETS.map(([b]) => {
    const own = b === "tomorrow" && list.every(t => isMine(t) || canApprove(t)), rows = own ? dueOn(addDays(1), list) : list.filter(t => bucket(t.due) === b); // tomorrow can be put in your own order, like today
    return rows.length ? `<div class="sec ${b === "late" ? "late" : ""}">${bucketLabel(b)} <span class="n">${rows.length}</span>${own && S.view === "work" ? planBtnFor("Plan", 1) : ""}</div><div class="list">${rows.map(t => row(t, { ...opts, showDue: !["today", "tomorrow", "nodate"].includes(b), ord: own && rows.length > 1 })).join("")}</div>` : "";
  }).join("");
}
const PICK = {};
function mselBtn(kind, label, opts, cur, sub) {
  PICK[kind] = { label, opts, cur, sub };
  const o = opts.find(x => x[0] === cur) || opts[0];
  return `<button class="msel ${o[0] === "" || o[0] === "all" ? "isall" : ""}" data-act="pick" data-kind="${kind}"><span>${label}</span><b>${esc(o[1])}</b>${o[2] != null ? `<em>${o[2]}</em>` : ""}<i></i></button>`;
}
function pickSheet() {
  const P = PICK[S.pick]; if (!P) return "";
  return `<div class="veil" data-act="close"><section class="panel small pick${S.fresh === true ? " opening" : ""}" role="dialog"><div class="ph"><span>${P.label === "Show" ? "Show tasks for" : "Project"}${P.sub ? ` · <small>${esc(P.sub)}</small>` : ""}</span><button class="x" data-act="x" aria-label="Close">×</button></div>
    <div class="pb picklist">${P.opts.map(([k, l, n]) => `<button class="pko ${P.cur === k ? "on" : ""} ${k === "" || k === "all" ? "all" : ""}" data-pickv="${esc(k)}"><span>${esc(l)}</span>${n != null ? `<em>${n}</em>` : ""}<i>${P.cur === k ? "✓" : ""}</i></button>`).join("")}</div></section></div>`;
}
function projFilter(list, count = isOpen) {
  const names = [...new Set(list.map(t => t.project))].sort();
  if (!names.length && !S.pf) return "";
  return mselBtn("pf", "Project", [["", "All projects", list.filter(count).length], ...names.map(n => [n, n, list.filter(t => t.project === n && count(t)).length])], S.pf);
}
const isToday = i => i && new Date(i).toDateString() === new Date().toDateString();
function wins() {
  const wd = new Date().getDay();
  if (!(wd === 5 || wd === 6 || window.__showWins)) return "";
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const done = S.tasks.filter(t => isMine(t) && t.status === "done" && new Date(t.doneAt || t.updated) >= start);
  if (!done.length) return "";
  const projs = [...new Set(done.map(t => t.project))];
  return `<div class="wins2"><button class="wline" data-act="wins">🏆 <b>${done.length}</b> done this week<i>${S.showWins ? "Hide" : "See"}</i></button>${S.showWins ? `<ul>${done.slice(0, 8).map(t => `<li>✓ ${esc(t.title)}</li>`).join("")}</ul>${done.length > 8 ? `<small>and ${done.length - 8} more</small>` : ""}` : ""}</div>`;
}
function weekBars(mine) {
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const days = [...Array(7)].map((_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
  const counts = days.map(d => mine.filter(t => t.status === "done" && new Date(t.doneAt || t.updated).toDateString() === d.toDateString()).length);
  const max = Math.max(3, ...counts), today = new Date().toDateString();
  return `<div class="wbars">${days.map((d, i) => `<div class="wb ${d.toDateString() === today ? "on" : ""}"><div class="wtrack"><i style="height:${Math.round(counts[i] / max * 100)}%"></i>${counts[i] ? `<em>${counts[i]}</em>` : ""}</div><small>${"MTWTFSS"[i]}</small></div>`).join("")}</div>`;
}
function progress() {
  const mine = S.tasks.filter(t => isMine(t) && (!S.pf || t.project === S.pf));
  const done = mine.filter(t => t.status === "done" && isToday(t.doneAt || t.updated)).length;
  const left = S.tasks.filter(t => onList(t) && inPf(t) && ["late", "today"].includes(bucket(t.due))).length;
  const total = done + left, pct = total ? Math.round(done / total * 100) : 0;
  const msg = !total ? "Nothing due today." : !left ? "All clear today ✅" : !done ? `${left} left today.` : `${done} done. ${left} left.`;
  return `<div class="prog glass ${!left && total ? "win" : ""}"><div class="pnum"><b>${done}</b><small>done today</small></div><div class="pmid"><div class="pmsg">${msg}</div><div class="pbar"><i data-w="${pct}" style="width:${S.anim === true ? 0 : pct}%"></i></div></div>${weekBars(mine)}${wins()}</div>`;
}
function workView() {
  if (S.plan) return planView();
  if (PHONE.matches) return phoneWork();
  const { todo, open, today, rest } = workParts(), ok = undated(), d = doneCounts();
  return head("My Work", scoreLine(), "", true) + scoreWhy() + wide(S.seeDone ? doneView() : backupCard() + askCards() + workSeg(projFilter(todo)) + okCard(okFor("late"), "late") + okCard(okFor("twin"), "twin") + okCard(ok, "work") + todayList(today, rest, ok) + soonFold(rest) +
    holdFold(S.tasks.filter(t => isMine(t) && inPf(t))), weekCard(open, true) + waitCard(S.tasks.filter(t => isGiven(t) && isOpen(t) && !canApprove(t) && inPf(t))) + doneCard(d));
}
// Right-hand column on wide laptop screens (1180px and wider)
const wide = (main, side) => `<div class="wgrid"><div class="wcol">${main}</div><aside class="wside">${side}</aside></div>`;
// Today and tomorrow always show; the other days only when something is due. A click opens that part of My Work.
function weekCard(list, clickable) {
  const open = list.filter(t => isOpen(t) && (t.status !== "check" || placed(t))), n = f => open.filter(f).length;
  const late = n(t => t.due && t.due < addDays(0)), days = [...Array(7)].map((_, k) => [addDays(k), n(t => t.due === addDays(k)), k]);
  const max = Math.max(1, late, ...days.map(x => x[1])), free = days.filter(([, c, k]) => k > 1 && !c).length;
  const dayRow = (label, c, key, cls = "") => { const go = clickable && c; return `<${go ? `button data-pw="goto" data-k="${key}"` : "div"} class="srow ${cls} ${c ? "" : "free"}"><span class="sl">${label}</span>${c ? `<span class="sbar"><i style="width:${Math.max(10, c / max * 100)}%"></i></span><em>${c}</em>` : `<span class="sfree">Free</span>`}</${go ? "button" : "div"}>`; };
  return `<section class="scard"><div class="sh">Next 7 days</div><div class="slist">${(late ? dayRow("Late", late, "late", "late") : "") + days.filter(([, c, k]) => k < 2 || c).map(([d, c, k]) => dayRow(k === 0 ? "Today" : k === 1 ? "Tomorrow" : prettyDue(d), c, k ? "soon" : "today")).join("")}${free ? `<p class="srest">${free === 5 ? "The 5 days after are free." : `The other ${free > 1 ? `${free} days are` : "day is"} free.`}</p>` : ""}</div></section>`;
}
function doneCard(d) {
  return `<section class="scard"><div class="sh">Done this week${d.list.length ? `<button class="smore" data-act="wins" aria-expanded="${!!S.showWins}">${S.showWins ? "Hide" : `See ${d.week}`}</button>` : ""}</div>${weekBars(S.tasks.filter(t => isMine(t) && inPf(t)))}${S.showWins && d.list.length ? `<div class="slist dlist">${d.list.map(t => `<button class="sitem" data-open="${t.id}"><b>${esc(t.title)}</b></button>`).join("")}</div>` : ""}</section>`;
}
function waitCard(theirs) {
  if (!theirs.length) return "";
  const list = [...theirs].sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")));
  return `<section class="scard"><div class="sh">Waiting on others <button class="smore" data-view="waiting">See all ${list.length}</button></div><div class="slist">${list.slice(0, 4).map(t => { const lt = t.due && t.due < addDays(0); return `<button class="sitem" data-open="${t.id}"><b>${esc(t.title)}</b><small class="${lt ? "late" : ""}">${esc(t.owner)}${t.due ? ` · ${lt ? "late, " : ""}${prettyDue(t.due)}` : ""}</small></button>`; }).join("")}</div></section>`;
}
function peopleCard(list, jump) {
  const ppl = [...new Set(list.flatMap(others))].map(o => { const r = list.filter(t => hasOwner(t, o)); return [o, r.length, r.filter(t => t.due && t.due < addDays(0)).length]; }).sort((a, b) => b[2] - a[2] || b[1] - a[1]);
  if (!ppl.length) return "";
  return `<section class="scard"><div class="sh">People</div><div class="slist">${ppl.map(([o, n, l]) => `<${jump ? `button data-pw="jump" data-k="${esc(o)}"` : "div"} class="sperson"><span class="av">${esc(o.slice(0, 1).toUpperCase())}</span><b>${esc(o)}</b><small>${n} open${l ? ` · <span class="late">${l} late</span>` : ""}</small></${jump ? "button" : "div"}>`).join("")}</div></section>`;
}
function progressCard(all) {
  const done = all.filter(t => t.status === "done").length, check = all.filter(t => t.status === "check").length, open = all.filter(isOpen).length, held = all.length - done - open;
  const pct = done + open ? Math.round(done / (done + open) * 100) : 0;
  return `<section class="scard"><div class="sh">Progress</div><div class="spro"><b>${pct}%</b><small>${done} done · ${open} open${check ? ` · ${check} to check` : ""}${held ? ` · ${held} on hold` : ""}</small><div class="sbar big"><i style="width:${pct}%"></i></div></div></section>`;
}
function filesCard(p) {
  const f = p.files || [];
  if (!f.length) return "";
  return `<section class="scard"><div class="sh">Files</div><div class="slist">${f.map(x => `<a class="sitem" href="${esc(x.url)}" target="_blank" rel="noopener"><b>${esc(x.title)}</b>${x.note ? `<small>${esc(x.note)}</small>` : ""}</a>`).join("")}</div></section>`;
}
// Paused tasks: one folded line under the open list, with Reopen on each row
function holdFold(list, opts = {}) {
  const held = list.filter(t => t.status === "hold").sort(newest);
  if (!held.length) return "";
  return `<button class="dfold hfold" data-act="hold"><span class="dck"></span>On hold <span class="n">${held.length}</span><i>${S.showHold ? "Hide" : "Show"}</i></button>
    ${S.showHold ? `<div class="list">${held.map(t => row(t, { showDue: false, ...opts, sub: esc(t.owner) })).join("")}</div>` : ""}`;
}
function waitingView(theirs) {
  const pool = theirs.filter(t => !canApprove(t) && inPf(t)); // what they finished waits for your OK in the card on top
  const main = okCard(okFor("waiting"), "waiting") + okCard(okFor("nodate"), "nodate") + waitList(pool) + holdFold(S.tasks.filter(t => isGiven(t) && inPf(t))), top = head("Waiting on others", "", "", true);
  const filter = `<div class="pwtop end">${projFilter(theirs)}</div>`;
  return top + wide(filter + main, weekCard(pool, false) + peopleCard(pool, true));
}
function projectsView() {
  const cc = connCount(), top = cc.ask || cc.broken, notes = ME_NAME === "Muhammad" ? `<button class="notesb" data-act="menu">${cc.on} of ${cc.all} connected to Claude${cc.ask ? ` <em>${cc.ask} waiting for you</em>` : ""}</button>` : "";
  const card = p => {
    const open = S.tasks.filter(t => t.project === p.name && isOpen(t));
    const qo = projQs(p.name).filter(q => q.status === "open").length;
    const need = open.filter(t => t.status === "check" && (isMine(t) || isGiven(t))).length + qo;
    const late = open.filter(t => t.due && bucket(t.due) === "late").length;
    const wait = open.filter(t => !isMine(t) && t.owner !== NOBODY).length;
    // One line per project; the stage and the rest are inside it. A laptop has room for what others have
    const say = (need ? `<span class="need">${need} need${need > 1 ? "" : "s"} you</span>` : "") + (late ? `<span class="late">${late} late</span>` : "") + (wait && !PHONE.matches ? `<span>${wait} with others</span>` : "");
    return `<button class="prow" data-view="p:${esc(p.name)}"><b>${esc(p.name)}${p.news ? '<u class="nd" title="New reply"></u>' : ""}</b><em>${open.length || ""}</em>${say ? `<small>${say}</small>` : ""}</button>`;
  };
  // Projects with nothing open are folded at the end. A question from a chat that waits for you stays on top.
  const busy = p => p.news || S.tasks.some(t => t.project === p.name && isOpen(t)) || projQs(p.name).some(q => q.status === "open");
  const live = S.projects.filter(busy), idle = S.projects.filter(p => !busy(p)), open = (S.folds || []).includes("idle") || !live.length;
  return head("Projects") + (top ? notes : "") + (live.length ? `<div class="list projs">${live.map(card).join("")}</div>` : "") +
    (idle.length ? (live.length ? `<button class="dfold lf" data-pw="fold" data-k="idle" aria-expanded="${open}">Nothing open <span class="n">${idle.length}</span><i>${open ? "Hide" : "Show"}</i></button>` : "") + (open ? `<div class="list projs">${idle.map(card).join("")}</div>` : "") : "") + (top ? "" : notes);
}
function roadmap(p) {
  const r = p.roadmap || [];
  if (!r.length) return "";
  const ni = r.findIndex(s => s.state === "now"), open = S.road === p.name;
  const line = PHONE.matches ? `<button class="roadl" data-pw="road" data-k="${esc(p.name)}" aria-expanded="${open}"><b>${ni >= 0 ? esc(r[ni].name) : "Roadmap"}</b><span>${ni >= 0 ? `Stage ${ni + 1} of ${r.length}` : `${r.length} stages`}</span><i>${open ? "Hide" : "Show"}</i></button>` : "";
  if (line && !open) return line;
  return line + `<section class="road"><div class="rl">Roadmap</div><div class="steps" style="grid-template-columns:repeat(${r.length},minmax(108px,1fr))">${r.map((s, i) => `<div class="st ${s.state}${r[i + 1] && r[i + 1].state !== "next" ? " lit" : ""}"><i></i><b>${esc(s.name)}</b><small>${esc(s.note)}</small></div>`).join("")}</div></section>`;
}
function filesBlock(p, titled = true) {
  const f = p.files || [];
  if (!f.length) return titled ? "" : `<div class="empty"><b>No files yet</b><span>Claude adds key links here.</span></div>`;
  return `${titled ? `<div class="sec">Files <span class="n">${f.length}</span></div>` : ""}<div class="files">${f.map(x => `<a class="file" href="${esc(x.url)}" target="_blank" rel="noopener">${ICON.link}<span><b>${esc(x.title)}</b>${x.note ? `<small>${esc(x.note)}</small>` : ""}</span></a>`).join("")}</div>`;
}
function projectTalk(p) {
  const msgs = (p.msgs || []).slice(-6).map(m => `<div class="msg ${m.from === "Claude" ? "ai" : "me"}"><div class="bub">${esc(m.text).replace(/\n/g, "<br>")}</div><small>${m.from === "Claude" ? "Claude" : "You"}${m.voice ? " · voice" : ""} · ${ago(m.at)}</small></div>`).join("");
  return `<section class="ptalk glass${S.pfresh ? " fresh" : ""}"><div class="rl">What's new in ${esc(p.name)}?</div>
    ${msgs ? `<div class="thread">${msgs}</div>` : `<p class="hint2">One message for many tasks, like “Finished the master review, Salem's timeline moved to Monday, add a call with Abey on Sunday”. Claude updates each task for you.</p>`}
    ${p.waiting ? `<div class="pending"><span></span>${esc(noteLine(p.name))}<button class="cancel" data-act="punsend" data-project="${esc(p.name)}">Cancel</button></div>` : ""}
    <form class="composer inl" id="psay" data-project="${esc(p.name)}"><textarea id="pdraft" rows="1" placeholder="What happened in ${esc(p.name)}?">${esc(S.pdraft)}</textarea>
      <button type="button" class="mic ${S.rec && S.recFor === "pdraft" ? "rec" : ""}" data-act="pmic" aria-label="Voice">${ICON.mic}</button>
      <button class="sendb" aria-label="Send">${ICON.send}</button></form></section>`;
}
// ---------- shared questions ----------
const QWORD = { open: "Open", discussing: "Discussing", answered: "Answered", saved: "Saved in master" };
const projQs = name => (S.questions || []).filter(q => !q.archived && q.project.toLowerCase() === String(name).toLowerCase());
const isShared = name => (S.team || []).some(m => !m.off && m.projects.some(x => x.toLowerCase() === String(name).toLowerCase()));
const qById = id => (S.questions || []).find(q => String(q.id) === String(id));
function qRow(q) {
  return `<div class="task qrow ${q.status}" data-q="${q.id}"><span class="qn">Q${q.id}</span>
    <div class="body"><div class="t"><span class="tt">${esc(q.text)}</span></div><div class="qby">${esc(q.asked_by)} · ${prettyDue(q.asked_at.slice(0, 10))}${q.answer && q.status !== "open" ? ` · <span class="qa">${esc(q.answer.split("\n")[0].slice(0, 90))}</span>` : ""}</div></div></div>`;
}
function questionsView(p, qs) {
  const by = s => qs.filter(q => q.status === s);
  const sec = (s, label, hint) => { const l = by(s); return l.length ? `<div class="sec ${s === "open" ? "check" : ""}">${label} <span class="n">${l.length}</span></div>${hint ? `<p class="dhint qh">${hint}</p>` : ""}<div class="list">${l.map(qRow).join("")}</div>` : ""; };
  const saved = by("saved");
  const main = (qs.length ? "" : `<div class="empty"><b>No questions yet</b><span>Questions from the team land here.</span></div>`) +
    sec("open", "Open", "Say “check Majlis questions” to Claude. Answer by number, like “3 yes, 5 let's brainstorm”.") + sec("discussing", "Discussing") + sec("answered", "Answered", "Claude writes these into the master plan next.") +
    (saved.length ? `<div class="sec">Saved in master <span class="n">${saved.length}</span></div><div class="list">${S.showSaved ? saved.map(qRow).join("") : ""}<button class="more" data-act="saved">${S.showSaved ? "Hide" : "Show"} saved</button></div>` : "");
  return wide(main, qCountCard(qs) + qPeopleCard(qs) + qHowCard(p));
}
function qCountCard(qs) {
  const n = s => qs.filter(q => q.status === s).length;
  return `<section class="scard"><div class="sh">Questions</div><div class="slist">${["open", "discussing", "answered", "saved"].map(s => `<div class="srow ${n(s) ? "" : "free"}"><span class="sl">${QWORD[s]}</span><em>${n(s)}</em></div>`).join("")}</div></section>`;
}
function qPeopleCard(qs) {
  const ppl = [...new Set(qs.map(q => q.asked_by))].map(o => [o, qs.filter(q => q.asked_by === o && (q.status === "open" || q.status === "discussing")).length, qs.filter(q => q.asked_by === o).length]);
  if (!ppl.length) return "";
  return `<section class="scard"><div class="sh">Who asked</div><div class="slist">${ppl.map(([o, w, n]) => `<div class="sperson"><span class="av">${esc(o.slice(0, 1).toUpperCase())}</span><b>${esc(o)}</b><small>${n} asked${w ? ` · <span class="late">${w} waiting</span>` : ""}</small></div>`).join("")}</div></section>`;
}
function qHowCard(p) {
  const team = (S.team || []).filter(m => m.projects.some(x => x.toLowerCase() === p.name.toLowerCase()));
  return `<section class="scard"><div class="sh">How it works</div><div class="qhow"><p>1. The team asks through their own Claude.</p><p>2. You answer with Claude, by number.</p><p>3. Answers go into the master plan.</p>
    <p class="dim">${team.length ? `Shared with ${team.map(m => esc(m.name) + (m.off ? " (off)" : "")).join(", ")}.` : "Not shared with anyone yet."} <button class="lnk" data-act="menu" data-cp="team">Team keys</button></p></div></section>`;
}
function qPanel(q) {
  if (!q) return "";
  const draft = S.qdraft ?? q.answer;
  return `<div class="veil" data-act="close"><section class="panel small qpanel${S.fresh === true ? " fresh opening" : ""}" role="dialog"><div class="ph"><span>Q${q.id} · ${esc(q.project)}</span><button class="x" data-act="x" aria-label="Close">×</button></div><div class="pb">
    <p class="qtext">${esc(q.text).replace(/\n/g, "<br>")}</p>
    <p class="meta">${esc(q.asked_by)} asked on ${prettyDue(q.asked_at.slice(0, 10))}${q.topic ? ` · ${esc(q.topic)}` : ""}</p>
    ${q.context ? `<p class="qctx">${esc(q.context).replace(/\n/g, "<br>")}</p>` : ""}
    ${q.maybe_answered && ((q.maybe_answered.questions || []).length || (q.maybe_answered.master || []).length) ? `<p class="qwarn">Maybe answered already: ${(q.maybe_answered.questions || []).map(x => `Q${x.number}`).join(", ")}${(q.maybe_answered.master || []).length ? `${(q.maybe_answered.questions || []).length ? ", " : ""}the master plan (“${esc(q.maybe_answered.master[0].text.slice(0, 120))}…”)` : ""}</p>` : ""}
    <div class="pdots qdots">${["open", "discussing", "answered", "saved"].map(s => `<button class="${s} ${q.status === s ? "on" : ""}" data-qstatus="${s}">${QWORD[s]}</button>`).join("")}</div>
    <label class="qlab" for="qans">Answer</label>
    <textarea class="in qans" id="qans" rows="3" placeholder="Tell Claude the answer, or type it here.">${esc(draft)}</textarea>
    ${S.qdraft != null && S.qdraft !== q.answer ? `<div class="row2"><button class="link" data-act="qcancel">Cancel</button><button class="btn" data-act="qsave">Save answer</button></div>` : ""}
    ${q.status === "saved" ? `<p class="meta">Saved in the master: ${q.master_link ? `<a href="${esc(q.master_link)}" target="_blank" rel="noopener">${esc(q.master_section || "open")}</a>` : esc(q.master_section)}</p>` : ""}
    ${q.notes ? `<p class="qctx dim">${esc(q.notes).replace(/\n/g, "<br>")}</p>` : ""}
    <div class="row2"><button class="link" data-act="qremove">Remove question</button></div>
  </div></section></div>`;
}
async function qUpdate(id, patch, msg) {
  const before = qById(id), undo = { status: before.status }; for (const k in patch) undo[k] = k === "archived" ? false : before[k === "question" ? "text" : k];
  const q = await api(`questions/${id}`, "PATCH", patch);
  const i = S.questions.findIndex(x => x.id === q.id); if (i >= 0) S.questions[i] = q; else S.questions.push(q);
  render(); if (msg) toast(msg, async () => { const r = await api(`questions/${id}`, "PATCH", undo); const j = S.questions.findIndex(x => x.id === r.id); S.questions[j] = r; render(); });
}
const quickDays = () => [["Today", addDays(0)], ["Tomorrow", addDays(1)], ["Next week", nextDow(1, 1)]];
// Tasks you typed that are already on the board, also done or removed ones: use that one, or add yours anyway
const sameState = s => s.status === "done" ? `Done ${prettyDue(s.done_on)}` : s.status === "removed" ? "Removed earlier" : `${WORD[s.status]}${s.due ? `, due ${prettyDue(s.due)}` : ""}`;
const sameBox = () => (S.same || []).map(({ it, same }, i) => `<div class="twin"><small>Already on My Tasks</small><b>${esc(same.title)}</b><p>${esc([sameState(same), same.project].join(" · "))}</p>
    <div class="tw2"><button class="tw1" data-pw="sameuse" data-k="${i}">${["done", "removed"].includes(same.status) ? "Open it again" : "Use this one"}</button><button data-pw="sameadd" data-k="${i}">Add mine too</button></div>${it.title !== same.title ? `<small>You wrote: ${esc(it.title)}</small>` : ""}</div>`).join("");
// When and how important, tapped before you save
function addOpts() {
  const days = quickDays(), own = S.addDue && !days.some(d => d[1] === S.addDue), pr = S.addPrio || "medium";
  return `<div class="addo" id="addo"><small>When</small><div class="addw">${days.map(([l, d]) => `<button type="button" class="${S.addDue === d ? "on" : ""}" aria-pressed="${S.addDue === d}" data-pw="addday" data-k="${d}">${l}</button>`).join("")}<button type="button" class="${own ? "on" : ""}" aria-expanded="${!!S.cal}" data-cal="${S.cal ? "" : calMonth(S.addDue)}">${own ? prettyDue(S.addDue) : "Date"}</button></div>${S.cal ? calendar(S.addDue, d => `data-pw="addday" data-k="${d}"`) : ""}
    <small>Priority</small><div class="addp">${PRIOS.map(([k, l]) => `<button type="button" class="${pr === k ? "on" : ""}" aria-pressed="${pr === k}" data-pw="addprio" data-k="${k}">${l}</button>`).join("")}</div></div>`;
}
const drawAddOpts = () => { const o = $("#addo"); if (o) o.outerHTML = addOpts(); if (S.cal && $(".addo .cal")) $(".addo .cal").scrollIntoView({ block: "nearest" }); };
function addSheet() {
  const head = `<div class="veil" data-act="close"><section class="panel small${S.fresh === true ? " fresh opening" : S.fresh ? " fresh" : ""}" role="dialog"><div class="ph"><span>${S.added ? S.added.length ? "Added" : "Not added" : "New tasks"}</span><button class="x" data-act="x" aria-label="Close">×</button></div>`;
  if (S.added) {
    const list = S.added.map(task).filter(Boolean);
    return head + `<div class="pb newf">${sameBox()}${!list.length ? "" : `<p class="addok">✓ Added ${list.length} task${list.length > 1 ? "s" : ""}. Tap one to change it.</p>
      <div class="list">${list.map(t => `<div class="task" data-open="${t.id}"><div class="body"><div class="t"><span class="tt">${esc(t.title)}</span></div>
        <div class="meta2">${[t.project, t.due ? dueLabel(t.due) : "No date", isMine(t) ? "" : t.owner === NOBODY ? NOBODY : "Waiting on " + whoText(t), t.priority === "high" ? "High" : t.priority === "low" ? "Low" : ""].filter(Boolean).map(esc).join(" · ")}</div></div></div>`).join("")}</div>`}
      <div class="row2">${list.length ? `<button class="link" data-act="undoadd">Undo</button>` : "<span></span>"}<button class="btn" data-act="x">Done</button></div></div></section></div>`;
  }
  return head + `<form class="pb newf" id="add">
      <div class="promptbox"><textarea id="nt" rows="3" placeholder="Type or say what needs doing…" enterkeyhint="send">${esc(S.nt || "")}</textarea>
      <button type="button" class="mic ${S.rec && S.recFor === "nt" ? "rec" : ""}" data-act="ntmic" aria-label="Speak">${ICON.mic}</button></div>
      <p class="hint2">Each line becomes a task. Dates, people and projects in your words are picked up for you.</p>
      ${addOpts()}
      <button class="btn">Add</button>
    </form></section></div>`;
}

// ---------- search ----------
// Fold case and accents so "resume" finds "Résumé"
const fold = s => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const queryWords = q => [...new Set(fold(q).split(/\s+/).filter(Boolean))];
// Where the words sit in the original text, as merged [from, to] pairs
function spans(text, words) {
  let flat = ""; const at = [];
  let i = 0; for (const ch of String(text ?? "")) { const f = fold(ch); for (let k = 0; k < f.length; k++) at.push([i, i + ch.length]); flat += f; i += ch.length; }
  const out = [];
  words.forEach(w => { for (let p = flat.indexOf(w); p >= 0; p = flat.indexOf(w, p + w.length)) out.push([at[p][0], at[p + w.length - 1][1]]); });
  out.sort((a, b) => a[0] - b[0]);
  return out.reduce((m, x) => { const l = m[m.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else m.push([...x]); return m; }, []);
}
function mark(text, words) {
  text = String(text ?? ""); let html = "", from = 0;
  spans(text, words).forEach(([a, b]) => { html += esc(text.slice(from, a)) + `<mark>${esc(text.slice(a, b))}</mark>`; from = b; });
  return html + esc(text.slice(from));
}
// A short piece of the text around the first match
function snippet(text, words) {
  text = String(text ?? "").replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
  const hit = spans(text, words)[0]; if (!hit) return "";
  let a = Math.max(0, hit[0] - 30); if (a) { const sp = text.indexOf(" ", a); if (sp >= 0 && sp < hit[0]) a = sp + 1; }
  return (a ? "…" : "") + mark(text.slice(a, a + 140), words) + (a + 140 < text.length ? "…" : "");
}
// Every word must appear somewhere in the item. Matches in the first fields rank higher.
function match(fields, words) {
  const folded = fields.map(([, text]) => fold(text)); let score = 0, where = 0;
  for (const w of words) {
    const i = folded.findIndex(f => f.includes(w)); if (i < 0) return null;
    score += 100 - i * 10 + ((" " + folded[i]).includes(" " + w) ? 5 : 0);
    if (fields[i][0] && !where) where = i; // a labelled field that explains why this item matched
  }
  return { score, where };
}
const taskFields = t => [["", t.title], ["", t.project], ["", t.owner], ["", t.about], ["Your part", t.ask], ["Where it is", t.now], ["Next", t.next], ["Details", t.notes], ["Source", srcInfo(t).words], ["Chat", (t.msgs || []).map(m => m.text).join("\n")]];
// On a phone, a person's name shows what that person has first, the late ones on top (this is where a phone finds what others owe you)
const personIn = q => { const w = fold(q).trim(); return PHONE.matches && w.length > 1 ? [...new Set(S.tasks.filter(t => t.owner !== NOBODY).flatMap(others))].filter(n => fold(n).startsWith(w)).sort((a, b) => a.length - b.length)[0] || "" : ""; };
const newest = (a, b) => String(b.updated || "").localeCompare(String(a.updated || ""));
const MAXHITS = 40;
function searchResults() {
  const words = queryWords(S.sq || "");
  const list = (label, rows, cls = "") => rows.length ? `<div class="sec">${label} <span class="n">${rows.length}</span></div><div class="list ${cls}">${rows.slice(0, MAXHITS).join("")}</div>${rows.length > MAXHITS ? `<p class="dhint">Showing the first ${MAXHITS}. Add a word to narrow it down.</p>` : ""}` : "";
  if (!words.length && S.view === "search") return searchStart();
  if (!words.length) {
    const recent = S.tasks.filter(isOpen).sort(newest).slice(0, 6);
    return recent.length ? `<div class="sec">Recently updated</div><div class="list">${recent.map(t => row(t, { found: [], sub: esc(t.owner) })).join("")}</div>` : "";
  }
  const hits = S.tasks.map(t => { const f = taskFields(t), m = String(t.id) === S.sq.trim().replace(/^#/, "") ? { score: 1e6, where: 0 } : match(f, words); return m && { t, f, ...m }; }).filter(Boolean).sort((a, b) => b.score - a.score || newest(a.t, b.t));
  // On the phone page: the same row as everywhere else, with the person on the line of the date
  const why = ({ t, f, where }) => where > 0 ? `${f[where][0]}: ${snippet(f[where][1], words)}` : !match([["", t.title]], words) && spans(t.about, words).length ? snippet(t.about, words) : "";
  const hitRow = h => S.view === "search" ? row(h.t, { found: words, sub: why(h), at: theirs.includes(h) ? withLine(h.t, who) : nameOn(h.t, words) }) : popRow(h), popRow = ({ t, f, where }) => row(t, { found: words, sub: [t.owner ? mark(t.owner, words) : "", where > 0 ? `${f[where][0]}: ${snippet(f[where][1], words)}` : !match([["", t.title]], words) && spans(t.about, words).length ? snippet(t.about, words) : ""].filter(Boolean).join(" · ") });
  const who = personIn(S.sq), theirs = who ? hits.filter(h => isOpen(h.t) && hasOwner(h.t, who)).sort((a, b) => byDue(a.t, b.t)) : [];
  const projects = S.projects.filter(p => match([["", p.name]], words));
  const questions = (S.questions || []).filter(q => !q.archived && match([["", q.text], ["", `Q${q.id}`], ["", q.asked_by], ["", q.answer], ["", q.context]], words));
  const files = S.projects.flatMap(p => (p.files || []).filter(x => match([["", x.title], ["", x.note]], words)).map(x => ({ ...x, project: p.name })));
  const html = list(`${esc(poss(who))} open tasks`, theirs.map(hitRow)) + list("Projects", projects.map(p => `<button class="task fhit" data-view="p:${esc(p.name)}">${ICON.projects}<span class="body t">${mark(p.name, words)}</span><span class="due">${p.open || 0} open</span></button>`)) +
    list(theirs.length ? "Other open tasks" : "Open tasks", hits.filter(h => isOpen(h.t) && !theirs.includes(h)).map(hitRow)) +
    list("On hold", hits.filter(h => h.t.status === "hold").map(hitRow)) +
    list("Questions", questions.map(qRow)) +
    list("Files", files.map(x => `<a class="task fhit" href="${esc(x.url)}" target="_blank" rel="noopener">${ICON.files}<span class="body t">${mark(x.title, words)}</span><span class="pill">${esc(x.project)}</span></a>`)) +
    list("Done", hits.filter(h => h.t.status === "done").map(hitRow), "donelist");
  return html || `<div class="empty"><b>Nothing found</b><span>Try fewer words or a different one.</span></div>`;
}
// The Search page on a phone. Before you type: who has open tasks, the most late first, then what changed last
const nameOn = (t, words = []) => t.owner && !(placed(t) && !isMine(t)) ? mark(whoText(t), words) : "";
function searchStart() {
  const open = S.tasks.filter(t => isOpen(t) && t.owner !== NOBODY), all = (S.folds || []).includes("ppl"), SHOW = 5;
  const ppl = [...new Set(open.flatMap(others))].map(n => { const l = open.filter(t => hasOwner(t, n)); return [n, l.length, l.filter(t => isLate(t) && !canApprove(t)).length]; }).sort((a, b) => b[2] - a[2] || b[1] - a[1] || a[0].localeCompare(b[0]));
  const recent = S.tasks.filter(isOpen).sort(newest).slice(0, 6);
  return (ppl.length ? `<div class="sec">People</div><div class="list projs">${(all || ppl.length <= SHOW + 1 ? ppl : ppl.slice(0, SHOW)).map(([n, c, l]) => `<button class="prow" data-pw="who" data-k="${esc(n)}"><b>${esc(n)}</b><em>${c}</em>${l ? `<small><span class="late">${l} late</span></small>` : ""}</button>`).join("")}${ppl.length > SHOW + 1 ? `<button class="more" data-pw="fold" data-k="ppl" aria-expanded="${all}">${all ? "Show fewer" : `Show all ${ppl.length}`}</button>` : ""}</div>` : "") +
    (recent.length ? `<div class="sec">Recently updated</div><div class="list">${recent.map(t => row(t, { found: [], at: nameOn(t) })).join("")}</div>` : "");
}
function searchView() {
  return head("Search", "", "", true) + `<div class="sstick"><div class="dfind">${ICON.search}<input id="sq" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Tasks, people, projects" aria-label="Search" value="${esc(S.sq || "")}"><button data-pw="sqx" aria-label="Clear">×</button></div></div><div id="sres">${searchResults()}</div>`;
}
function searchSheet() {
  return `<div class="veil sveil" data-act="close"><section class="panel spanel${S.fresh === true ? " opening" : ""}" role="dialog" aria-label="Search">
    <div class="sbox">${ICON.search}<input id="sq" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search tasks, people, projects…" aria-label="Search" value="${esc(S.sq || "")}"><button class="x" data-act="x" aria-label="Close search">×</button></div>
    <div class="sres" id="sres">${searchResults()}</div></section></div>`;
}
function openSearch() {
  if (PHONE.matches) { S.view = "search"; S.sq = ""; render(); return $("#sq").focus(); }
  S.search = true; S.sq = ""; S.fresh = true; render();
  $("#sq").focus(); // same tap, so the phone keyboard opens too
}
const searchHits = () => [...document.querySelectorAll("#sres .task")];
function pickHit(d) {
  const all = searchHits(); if (!all.length) return;
  const i = all.findIndex(x => x.classList.contains("sel")), n = Math.max(0, Math.min(all.length - 1, i + d));
  all.forEach((x, k) => x.classList.toggle("sel", k === n)); all[n].scrollIntoView({ block: "nearest" });
}

// ---------- turn a prompt into tasks ----------
const WD = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
function nextWd(i, skip) { const d = new Date(); let n = (i - d.getDay() + 7) % 7; if (skip) n += 7; return addDays(n); }
function pickDate(s) {
  const rx = [
    [/\b(today|tonight|this evening|this afternoon|asap)\b/i, () => addDays(0)],
    [/\b(tomorrow|tmrw|tmr)\b/i, () => addDays(1)],
    [/\b(day after tomorrow)\b/i, () => addDays(2)],
    [/\bin (\d{1,2}) days?\b/i, m => addDays(+m[1])],
    [/\bnext week\b/i, () => nextWd(1) === addDays(0) ? addDays(7) : nextWd(1)],
    [/\b(this week|end of (the )?week|eow)\b/i, () => addDays(weekEnd())],
    [/\bnext (sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/i, m => nextWd(WD.findIndex(w => w.startsWith(m[1].toLowerCase())), true)],
    [/\b(?:on |by |this |before )?(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday)?\b/i, m => nextWd(WD.findIndex(w => w.startsWith(m[1].toLowerCase())))],
    [/\b(\d{1,2})(?:st|nd|rd|th)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i, m => md(+m[1], MON.indexOf(m[2].toLowerCase()))],
    [/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?:st|nd|rd|th)?\b/i, m => md(+m[2], MON.indexOf(m[1].toLowerCase()))],
    [/\b(\d{1,2})\/(\d{1,2})\b/, m => md(+m[1], +m[2] - 1)],
  ];
  for (const [r, f] of rx) { const m = s.match(r); if (m) { const v = f(m); if (v) return { due: v, rest: s.replace(m[0], " ").replace(/\b(by|on|before|due|for)\s*$/i, "") }; } }
  return { due: "", rest: s };
}
function md(day, mon) {
  if (!(day >= 1 && day <= 31 && mon >= 0 && mon <= 11)) return "";
  const d = new Date(); let y = d.getFullYear();
  if (new Date(y, mon, day) < new Date(d.getFullYear(), d.getMonth(), d.getDate())) y++;
  return iso(new Date(y, mon, day));
}
function parsePrompt(text) {
  const known = [...new Set([...S.tasks.flatMap(ownersOf), ...S.projects.flatMap(p => p.members || [])].filter(n => n && n !== NOBODY))];
  const projects = S.projects.map(p => p.name);
  const defProj = S.view.startsWith("p:") ? S.view.slice(2) : S.pf || (ME_NAME !== "Muhammad" ? "" : projects[0] || "General");
  const notName = new Set([...WD, ...MON, "i", "we", "me", "my", "the", "also", "then", "please", "call", "send", "email", "review", "check", "finish", "book", "ask"]);
  const parts = text.split(/\n+|;|\.\s+|,\s*(?:and\s+)?(?:also\s+)?(?=[A-Z])|\s+and also\s+|\s+and then\s+|,?\s+and\s+(?=[A-Z][a-z]+\s+(?:owes|will|to|needs|should|has|must|is)\b)/).map(s => s.trim()).filter(s => s.replace(/[^a-z]/gi, "").length > 2);
  return parts.map(part => {
    let s = part, project = defProj, owner = "";
    const tag = s.match(/#([\w-]+)/); if (tag) { project = projects.find(p => p.toLowerCase().replace(/\s+/g, "-") === tag[1].toLowerCase()) || tag[1].replace(/-/g, " "); s = s.replace(tag[0], " "); }
    else { const hit = projects.find(p => new RegExp(`\\b(for|in|on)?\\s*${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(s)); if (hit) project = hit; }
    const d = pickDate(s); s = d.rest;
    const pr = s.match(/,?\s*\b(?:(high|low)[- ]priority|priority:? (high|low))\b/i), priority = pr ? (pr[1] || pr[2]).toLowerCase() : ""; if (pr) s = s.replace(pr[0], " ");
    let m;
    if ((m = s.match(/^\s*(?:ask|remind|tell|get)\s+([A-Z][a-z]+)\s+to\s+(.*)$/i)) && !notName.has(m[1].toLowerCase())) { owner = m[1]; s = m[2]; }
    else if ((m = s.match(/^\s*(?:waiting (?:on|for))\s+([A-Z][a-z]+)\s*(?:to|for)?\s*(.*)$/i))) { owner = m[1]; s = m[2] ? `${m[2]} from ${m[1]}` : s; }
    else if ((m = s.match(/^\s*([A-Z][a-z]+)\s+(owes(?: me)?|will|needs to|should|has to|must|is going to|to)\s+(.*)$/)) && !notName.has(m[1].toLowerCase())) { owner = m[1]; s = m[2].startsWith("owes") ? `${m[3]} from ${m[1]}` : m[3]; }
    if (owner) { const k = known.find(n => n.toLowerCase() === owner.toLowerCase()); if (k) owner = k; }
    s = s.replace(/\s{2,}/g, " ").replace(/^[\s,.-]+|[\s,.-]+$/g, "").replace(/^(i need to|i have to|need to|i must|remember to|todo:?|to)\s+/i, "");
    if (!s) s = part;
    const day = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    return { words: part, title: s.charAt(0).toUpperCase() + s.slice(1), project, due: d.due, owner, priority, source: "From your prompt: " + text.slice(0, 400), notes: `${day}: added from what you said: “${part.trim()}”.${owner ? ` ${owner} owes this; you're following up.` : ""}` };
  });
}

function details(t) {
  const lines = [];
  if (t.notes) lines.push(`<div class="dtext">${esc(t.notes).replace(/\n/g, "<br>")}</div>`);
  else {
    const bits = [t.about, `Part of ${t.project}.`, !isMine(t) ? `${whoText(t)} ${does(t, "is", "are")} on it; you're following up.` : "", t.due ? `Due ${dueLabel(t.due).replace(/^Due /, "")}.` : ""].filter(Boolean);
    lines.push(`<div class="dtext">${bits.map(esc).join(" ")}</div>`);
    const src = String(t.source || "").replace(/^From your prompt: /, "");
    if (src && !/^https?:/.test(src)) lines.push(`<div class="dsrc">From what you said: “${esc(src)}”</div>`);
  }
  lines.push(`<div class="dfoot">Claude adds updates here as things move.</div>`);
  return lines.join("");
}
// The task card answers 3 questions first: where it is, what Muhammad must do, what's next (Majlis voice)
// What the card says: your part, where it is, what comes next, and what it is
function briefOf(t) {
  const lastAi = [...(t.msgs || [])].reverse().find(m => m.from === "Claude"), due = t.due ? prettyDue(t.due) : "", lateD = t.due && t.due < addDays(0);
  const own = isMine(t), free = t.owner === NOBODY, given = isGiven(t), written = !!(t.now && t.now.trim());
  const now = written ? t.now : t.status === "done" ? "Done ✅" : t.status === "hold" ? "On hold." : t.status === "check" ? (lastAi ? String(lastAi.text).split("\n")[0] : "The work is finished.") : t.status === "doing" ? (own ? "In progress." : `${whoText(t)} ${does(t, "is", "are")} working on it.`) : own || free ? "Not started yet." : `With ${whoText(t)}. Not started yet.`;
  const ask = written ? (t.ask || (own && t.giver && t.giver !== ME_NAME && isOpen(t) && due ? `Finish it by ${due}.` : "")) : t.status === "hold" ? "" : t.status === "check" && (own || given) ? "Check the work. Tap Approve if it's good, or tell Claude what to change." : own && t.status !== "done" && due ? `Finish it by ${due}.` : "";
  const next = written ? (t.next || "") : t.status === "done" ? "" : t.status === "hold" ? "Reopen it when the work starts again." : t.status === "check" ? own || given ? staysOpen(t) ? "After your OK, the task stays open for the steps that are left." : "The task closes when you tap Approve." : "" : free ? "Someone takes it, or you give it to a person." : !own ? `${whoText(t)} ${does(t, "delivers", "deliver")}${due ? ` by ${due}` : ""}.${given ? " You follow up." : ""}` : due ? `Due ${due}${lateD ? ", now late" : ""}.` : "";
  const what = (t.about && t.about.trim()) || String(t.notes || "").split("\n").map(x => x.trim()).find(x => x && !/^\d{4}-\d{2}-\d{2}:/.test(x) && !/^(updates:?|links?:.*)$/i.test(x)) || "";
  return { ask, now, next, what };
}
// Source: where the task came from: the words that started it, the chat it came from, and a link back
// Source, as plain words: which Claude project or chat the task came from, and the prompt that started it. No links.
const CLAUDE_PROJECTS = { chan_0175WM5Exhr2U3q3MtkfYpae: "Majlis (AI Assistant)" };
function srcInfo(t) {
  const raw = String(t.source || "").trim(), isUrl = /^https?:\/\//.test(raw), typed = /^From your prompt: /.test(raw);
  const words = String(t.source_text || "").trim() || (!isUrl ? raw.replace(/^From your prompt: /, "") : "");
  let chat = String(t.source_chat || "").trim();
  if (!chat && typed) chat = "You typed it on My Tasks.";
  if (!chat && isUrl) { try { const u = new URL(raw);
    if (/claude\.ai$/.test(u.hostname)) { const m = u.pathname.match(/\/project\/(chan_[A-Za-z0-9]+)/) || u.pathname.match(/\/project\/([A-Za-z0-9_-]+)/), name = m && CLAUDE_PROJECTS[m[1]];
      chat = /\/project\//.test(u.pathname) ? (name ? `A chat in the Claude project ${name}.` : "A chat in a Claude project.") : "A Claude chat."; }
    else if (/slack\.com$/.test(u.hostname)) chat = "A Slack message.";
    else if (/mail\.google\.com$/.test(u.hostname)) chat = "An email.";
    else if (/fireflies\.ai$/.test(u.hostname)) chat = "A recorded meeting (Fireflies).";
    else chat = u.hostname.replace(/^www\./, "");
  } catch (e) {} }
  const first = (t.history || [])[0] || { at: t.created, by: t.by };
  return { words, chat, first, has: !!(words || chat) };
}
function srcBody(t) {
  const s = srcInfo(t); if (!isMade(t) && !s.has) return "";
  const by = s.first.by === "Start" ? "Added at the start" : `Added by ${s.first.by === ME_NAME ? "you" : s.first.by || "Claude"}`;
  const when = s.first.at ? ` · ${prettyDue(String(s.first.at).slice(0, 10))}` : "";
  return `<div class="srcbox">
      <div class="sr"><small>Came from</small><p>${s.chat ? esc(s.chat) : `<span class="snone">Not saved for this task.</span>`}</p></div>
      <div class="sr"><small>${isMade(t) ? "Your prompt" : `${esc(poss(t.maker))} words`}</small>${s.words ? `<blockquote class="sq">${esc(s.words).replace(/\n/g, "<br>")}</blockquote>` : `<p><span class="snone">Not saved for this task.</span></p>`}</div>
      <small class="sby">${esc(by)}${when}</small></div>`;
}
// The chat side tells the task's story like a real chat: what started it, what changed, every update, and the real messages
function noteUps(notes) {
  const out = []; let inUps = false, last = ""; // a line with no date of its own belongs to the line before it, so an old line never shows as news
  String(notes || "").split("\n").map(x => x.trim()).filter(Boolean).forEach(l => {
    if (/^updates:?$/i.test(l)) { inUps = true; return; }
    const m = l.match(/^(\d{4}-\d{2}-\d{2}):\s*(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*\s+\d{1,2}\s+\w{3}\w*:\s*)?(.*)$/);
    if (m) out.push([last = m[1], m[2]]); else if (inUps && !/^links?:/i.test(l)) out.push([last, l.replace(/^[-•]\s*/, "")]);
  });
  return out;
}
function eventLine(h) {
  if (!h || h.by === "Start") return "";
  const who = h.by === ME_NAME ? "You" : h.by || "Claude";
  const parts = String(h.text || "").split(", ").map(x => { let m;
    if (x === "Created") return "";
    if ((m = x.match(/^moved to (.+)$/))) return `moved it to ${m[1]}`;
    if ((m = x.match(/^due (\d{4}-\d{2}-\d{2})$/))) return `set the due date to ${prettyDue(m[1])}`;
    if (x === "no due date") return "removed the due date";
    if (x === "assigned to you") return ME_NAME === "Muhammad" ? "gave it back to you" : "gave it to Muhammad";
    if ((m = x.match(/^assigned to (.+)$/))) return m[1] === h.by ? "took the task" : `gave it to ${m[1] === ME_NAME ? "you" : m[1]}`;
    if (x === "left it unassigned") return "left it with no person";
    if ((m = x.match(/^project → (.+)$/))) return `moved it to the ${m[1]} project`;
    if (/^title → /.test(x)) return "renamed it";
    if (/Top 3$/.test(x)) return x;
    if (x === "removed") return "removed the task"; if (x === "restored") return "brought the task back";
    if (x === "changed the repeat") return "changed how often it repeats"; if (x === "changed what it waits for") return x;
    return ""; }).filter(Boolean);
  return parts.length ? `${who} ${parts.join(", ")}.` : "";
}
function story(t) {
  const items = [], tm = at => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const s = srcInfo(t), hs = t.history && t.history.length ? t.history : [{ at: t.created, by: t.by, text: "Created" }], start = hs[0].at || t.created;
  if (s.words) items.push({ at: start, html: `<div class="msg ${isMade(t) ? "me" : "ai"} story"><div class="bub">${linkify(esc(s.words)).replace(/\n/g, "<br>")}</div><small>${isMade(t) ? "You" : esc(t.maker)}${s.chat && !/^You typed/.test(s.chat) ? ` · ${esc(s.chat.replace(/\.$/, ""))}` : ""}</small></div>` });
  const first = [`New task: ${t.title}.`, t.about && t.about !== t.title ? (/[.!?]$/.test(t.about) ? t.about : t.about + ".") : "", whoLine(t)].filter(Boolean);
  items.push({ at: start, html: `<div class="msg ai story"><div class="bub">${first.map(esc).join("<br>")}</div><small>${hs[0].by === "Start" ? "Added at the start" : hs[0].by === ME_NAME ? "You added it" : `${esc(hs[0].by || "Claude")} added it`} · ${tm(start)}</small></div>` });
  let lastEv = null;
  hs.slice(1).forEach(h => { const l = eventLine(h); if (!l) return;
    const ev = { at: h.at, by: h.by, move: /^\w+ moved it to \w[\w ]*\.$/.test(l), html: `<div class="evt">${esc(l)} <small>${tm(h.at)}</small></div>` };
    if (lastEv && lastEv.move && ev.move && lastEv.by === ev.by && iso(new Date(lastEv.at)) === iso(new Date(ev.at)) && items[items.length - 1] === lastEv) items[items.length - 1] = ev; else items.push(ev);
    lastEv = ev; });
  noteUps(t.notes).forEach(([d, x]) => items.push({ at: d ? d + "T08:00:00Z" : start, html: `<div class="msg ai story"><div class="bub">${linkify(esc(x))}</div><small>Claude · update</small></div>` }));
  (t.msgs || []).forEach(m => items.push({ at: m.at, html: `<div class="msg ${m.from === "Claude" ? "ai" : "me"}"><div class="bub">${linkify(esc(m.text)).replace(/\n/g, "<br>")}</div><small>${m.from === "Claude" ? "Claude" : "You"}${m.voice ? " · voice note" : ""} · ${tm(m.at)}</small></div>` }));
  items.forEach((x, i) => x.i = i);
  items.sort((a, b) => String(a.at).localeCompare(String(b.at)) || a.i - b.i);
  let day = "";
  return items.map(x => { const d = iso(new Date(x.at)); const sep = d !== day ? `<div class="dsep"><span>${d === addDays(0) ? "Today" : d === addDays(-1) ? "Yesterday" : prettyDue(d)}</span></div>` : ""; day = d; return sep + x.html; }).join("");
}
const histOf = t => (t.history && t.history.length ? t.history : [{ at: t.created, by: t.by, text: "Created" }]).slice().reverse();
const histBody = t => `<ol class="hist">${histOf(t).map(x => `<li><b>${esc(x.text)}</b><small>${esc(x.by === "Start" ? "Added at the start" : x.by || "")} · ${ago(x.at)}</small></li>`).join("")}</ol>`;
function prettyDue(d) { if (!d) return "No date"; return new Date(d + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }); }
// Turn raw links into short tappable chips, so long URLs never spill out
function linkify(html) {
  return html.replace(/https?:\/\/[^\s<]+/g, u => { const m = u.match(/^(.*?)([.,;:)]*)$/), url = m[1], tail = m[2];
    let label = "Open link"; try { const h = new URL(url.replace(/&amp;/g, "&")).hostname.replace(/^www\./, ""); label = /claude\.ai$/.test(h) && /artifact/.test(url) ? "Open page" : h; } catch (e) {}
    return `<a class="lnk" href="${url}" target="_blank" rel="noopener">${label} ↗</a>${tail}`; });
}
// Details: the summary lines first, then dated updates as a short timeline (newest first, older ones folded)
function notesView(notes, id) {
  const lines = String(notes).split("\n").map(x => x.trim()).filter(Boolean), sum = [], ups = [];
  const dated = (task(id) || {}).due; let inUps = false;
  lines.forEach(l => { if (dated && /^(?:\d{4}-\d{2}-\d{2}:\s*)?due (?:by |on )?(?:[a-z]{3,9},? )?\d{1,2} [a-z]{3,9}(?: \d{4})?\.?$/i.test(l)) return; if (/^updates:?$/i.test(l)) { inUps = true; return; } if (/^links?:/i.test(l)) { sum.push(l); return; } const m = l.match(/^(\d{4}-\d{2}-\d{2}):\s*(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*\s+\d{1,2}\s+\w{3}\w*:\s*)?(.*)$/); if (m) ups.push([m[1], m[2]]); else if (inUps) ups.push(["", l.replace(/^[-•]\s*/, "")]); else sum.push(l); });
  ups.reverse();
  const open = S.allUps === id, shown = open ? ups : ups.slice(0, 1);
  return (sum.length ? `<div class="nsum">${sum.map(l => `<p>${linkify(esc(l))}</p>`).join("")}</div>` : "") +
    (ups.length ? `<div class="nups"><div class="nuh">Updates <span class="n">${ups.length}</span>${ups.length > 1 ? `<button data-act="allups">${open ? "Show less" : "Show all"}</button>` : ""}</div>${shown.map(([d, x]) => `<div class="nup">${d ? `<small>${prettyDue(d)}</small>` : ""}<p>${linkify(esc(x))}</p></div>`).join("")}</div>` : "");
}
// Auto summary in the Majlis voice: the point first, one idea per line, short active sentences, dates as "Thu 17 Dec"
function summary(t) {
  if (t.notes) return notesView(t.notes, t.id);
  const about = t.about && !/[.!?]$/.test(t.about) ? t.about + "." : t.about;
  const b = t.due ? bucket(t.due) : "", day = t.due ? prettyDue(t.due) : "";
  const due = !t.due ? "" : !isOpen(t) ? "" : b === "late" ? `Late. It was due ${day}.` : b === "today" ? `Due today, ${day}.` : b === "tomorrow" ? `Due tomorrow, ${day}.` : `Due ${day}.`;
  const who = whoLine(t);
  const next = t.status === "check" ? "Ready for your check." : "";
  const lines = [about, who, due, next].filter(Boolean);
  return lines.map(esc).join("<br>") || "Claude adds a summary here as the task moves.";
}
function panel(t) {
  if (!t) return "";
  return PHONE.matches ? phonePanel(t) : laptopPanel(t);
}
function nextDow(dow, minAdd = 0) { const d = new Date(); d.setDate(d.getDate() + minAdd); while (d.getDay() !== dow) d.setDate(d.getDate() + 1); return iso(d); }
// The last day picked on the calendar, for any task. It leaves the list once that day has passed.
const recentDay = () => mem.lastDay >= addDays(0) ? [["Most recent", mem.lastDay]] : [];
// Our own calendar. The iPhone's date field reports today as soon as it opens, so it saved a date nobody picked.
// Here only a tap on a day counts. pick(day) gives the attributes of a day's button.
function calendar(due, pick) {
  const [y, m] = S.cal.split("-").map(Number), first = new Date(y, m - 1, 1), today = addDays(0), to = n => iso(new Date(y, m - 1 + n, 1)).slice(0, 7);
  const days = Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => iso(new Date(y, m - 1, i + 1)));
  return `<div class="cal"><div class="calh"><button type="button" class="calb" data-cal="">‹ Back</button><b aria-live="polite">${first.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</b><button type="button" data-cal="${to(-1)}" aria-label="Month before">‹</button><button type="button" data-cal="${to(1)}" aria-label="Next month">›</button></div>
    <div class="calg">${["M", "T", "W", "T", "F", "S", "S"].map(d => `<small aria-hidden="true">${d}</small>`).join("")}${days.map((d, i) => `<button type="button" class="${[d === due && "on", d === today && "now", d < today && "old"].filter(Boolean).join(" ")}" aria-label="${prettyDue(d)}" aria-pressed="${d === due}" ${d === today ? 'aria-current="date"' : ""} ${i ? "" : `style="grid-column:${(first.getDay() + 6) % 7 + 1}"`} data-calday ${pick(d)}>${i + 1}</button>`).join("")}</div></div>`;
}
const calMonth = due => (due > addDays(0) ? due : addDays(0)).slice(0, 7); // the month the calendar opens on
// solo = opened from a row, with no open task behind it
function datePick(t, solo) {
  if (S.cal) return `<div class="dpick calp${solo ? " solo" : ""}" data-act="dpclose"><div class="dsheet" role="dialog" aria-label="Pick a date">${solo ? `<div class="dh">${esc(t.title)}</div>` : ""}${calendar(t.due, d => `data-due="${d}"`)}</div></div>`;
  const opts = [["Today", addDays(0)], ["Tomorrow", addDays(1)], ["This weekend", nextDow(6)], ["Next week", nextDow(1, 1)], ...recentDay()];
  return `<div class="dpick${solo ? ` solo${S.dayNew ? "" : " still"}` : ""}" data-act="dpclose"><div class="dsheet" role="dialog" aria-label="Pick a date"><div class="dh">${solo ? esc(t.title) : "Due date"}</div>
    ${opts.map(([l, d]) => `<button class="pko ${t.due === d ? "on" : ""}" data-due="${d}"><span>${l}</span><em>${prettyDue(d)}</em><i>${t.due === d ? "✓" : ""}</i></button>`).join("")}
    <button class="pko" data-cal="${calMonth(t.due)}"><span>Custom…</span><em>Pick on the calendar</em><i>›</i></button>
    ${t.due ? `<button class="pko" data-due=""><span>No date</span><em></em><i></i></button>` : ""}</div></div>`;
}
function menu() {
  if (ME_NAME !== "Muhammad") return `<div class="veil" data-act="close"><section class="panel small${S.fresh === true ? " fresh opening" : ""}"><div class="ph"><span>Signed in as ${esc(ME_NAME)}</span><button class="x" data-act="x" aria-label="Close">×</button></div><div class="pb">
    <p class="meta">To connect your Claude, use the address in the message Muhammad sent you. In Claude: Settings → Connectors → Add custom connector.</p>
    <div class="row2"><button class="link" data-act="logout">Sign out</button><button class="btn" data-act="x">Done</button></div></div></section></div>`;
  const pg = CP[S.cp];
  return `<div class="veil" data-act="close"><section class="panel small${S.fresh === true ? " fresh opening" : S.fresh ? " fresh" : ""}" role="dialog"><div class="ph${pg ? " cphead" : ""}">${pg ? `<button class="cpb" data-tm="cp" data-p="" aria-label="Back to Connect Claude"><i aria-hidden="true">‹</i>${pg[0]}</button>` : "<span>Connect Claude</span>"}<button class="x" data-act="x" aria-label="Close">×</button></div><div class="pb conn">${pg ? pg[1]() : connHome()}</div></section></div>`;
}

// ---------- delight ----------
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
function celebrate(el) {
  if (calm) return;
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const colors = ["#2FA864", "#74D29A", "#F2C06E", "#6FB3E8", "#E98C7A", "#B9A3F0"];
  for (let i = 0; i < 22; i++) {
    const s = document.createElement("i"); s.className = "spark";
    s.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]};${i % 3 ? "" : "border-radius:2px;width:6px;height:9px;"}`;
    document.body.append(s);
    const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 70;
    s.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d - 20}px)) rotate(${Math.random() * 360}deg) scale(.6)`, opacity: 0 }], { duration: 650 + Math.random() * 300, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => s.remove();
  }
}
let AC;
function ding() {
  return; // sounds off (his ask, 16 Dec)
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = AC.currentTime + 0.01, out = AC.createGain(); out.gain.value = 0.16; out.connect(AC.destination);
    [[660, 0], [990, 0.07], [1320, 0.13]].forEach(([f, d]) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(f, t0 + d);
      g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(1, t0 + d + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.32);
      o.connect(g); g.connect(out); o.start(t0 + d); o.stop(t0 + d + 0.35);
    });
  } catch (e) {}
}
function satisfy(btn, rowEl) {
  ding();
  if (navigator.vibrate) navigator.vibrate([10, 30, 16]);
  if (calm) return;
  btn.classList.add("popdone");
  celebrate(btn);
  if (rowEl) {
    rowEl.classList.add("completing");
    setTimeout(() => {
      const hgt = rowEl.offsetHeight;
      rowEl.animate([{ height: hgt + "px", opacity: 1, paddingTop: "", paddingBottom: "" }, { height: "0px", opacity: 0, paddingTop: "0px", paddingBottom: "0px" }], { duration: 320, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" });
    }, 600);
  }
}
function cheer() {
  const n = S.tasks.filter(t => isMine(t) && t.status === "done" && isToday(t.doneAt || t.updated)).length + 1;
  const lines = ["Done ✓"];
  return n > 1 ? `${lines[n % lines.length]} · ${n} today` : lines[0];
}

// ---------- swipe the open task card: left = next, right = previous; on the last (or only) card, either way closes it ----------
let ps = null;
document.addEventListener("touchstart", e => {
  const p = e.target.closest(".panel.bare"); if (!p || e.touches.length > 1 || (PHONE.matches && M.pg) || e.target.closest("input,textarea,select,.dpick")) { ps = null; return; }
  ps = { p, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, go: false };
}, { passive: true });
document.addEventListener("touchmove", e => {
  if (!ps) return;
  const dx = e.touches[0].clientX - ps.x, dy = e.touches[0].clientY - ps.y;
  if (!ps.go) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { ps = null; return; } if (Math.abs(dx) < 14) return; ps.go = true; }
  ps.dx = dx; const g = ps.p.parentElement.querySelector(".g1"); if (g && dx < 0) { const k = Math.min(Math.abs(dx) / 200, 1); g.style.transition = "none"; g.style.transform = `translateY(${14 - 14 * k}px) scale(${0.95 + 0.05 * k})`; g.style.opacity = String(0.7 + 0.3 * k); }
  ps.p.style.transition = "none"; ps.p.style.transform = `translateX(${dx * 0.6}px) rotate(${dx * 0.012}deg)`; ps.p.style.opacity = String(1 - Math.min(Math.abs(dx) / 600, .35));
}, { passive: true });
document.addEventListener("touchend", () => {
  if (!ps) return; const { p, dx, go } = ps; ps = null; if (!go) return;
  const g = p.parentElement.querySelector(".g1"); if (g) { g.style.transition = "transform .2s ease, opacity .2s ease"; g.style.transform = ""; g.style.opacity = ""; }
  if (Math.abs(dx) > 70) { const seq = (S.seq || []).filter(id => task(id)), at = seq.indexOf(S.open), last = at < 0 || at === seq.length - 1; if (last || dx < 0 || at > 0) { p.style.transition = "transform .22s ease-in, opacity .22s ease-in"; p.style.transform = `translateX(${dx < 0 ? -120 : 120}%) rotate(${dx < 0 ? -8 : 8}deg)`; p.style.opacity = "0"; if (navigator.vibrate) navigator.vibrate(8); const id = S.open; if (last) { const v = p.closest(".veil"); v.style.transition = "opacity .2s ease-in"; v.style.opacity = "0"; } setTimeout(() => { if (S.open !== id) return; last ? closeTask() : stepTask(dx < 0 ? 1 : -1); }, 180); return; } }
  p.style.transition = "transform .2s ease, opacity .2s ease"; p.style.transform = ""; p.style.opacity = "";
  if (Math.abs(dx) > 70) { if (navigator.vibrate) navigator.vibrate(8); stepTask(dx < 0 ? 1 : -1); }
});

// ---------- swipe (phone): right = done, left = tomorrow; on a done task: right = back to its place, left = back for tomorrow ----------
let sw = null, swiped = false;
// One action on a row, from a swipe, a button, a key or a right-click. "done" on a finished task brings it back to its place, "tmr" brings it back for tomorrow
// In the planner, and on a task that is already due tomorrow, moving it asks for the day
const asksDay = t => !!S.plan || t.due === addDays(1);
function pickDay(due) { const t = task(S.dayFor); S.dayFor = 0; if (!t || t.due === due) return render(); update(t.id, { due }, due ? `Moved to ${prettyDue(due)}` : "Date removed"); }
function rowAct(t, kind, r) {
  if (navigator.vibrate) navigator.vibrate(12);
  if (t.status === "done") {
    const who = isMine(t) ? "" : ` with ${whoText(t)}`, back = kind === "done";
    setTimeout(() => update(t.id, back ? { status: wasStatus(t), doneAt: "" } : { status: "todo", due: addDays(1), doneAt: "" }, back ? `Back in its place${who}, ${t.due ? `due ${prettyDue(t.due)}` : "no date"}` : `Back${who} for tomorrow`), calm ? 0 : 200);
  } else if (kind === "done") {
    if (r && r.classList.contains("completing")) return;
    if (staysOpen(t)) return update(t.id, { status: "done" }, "Approved ✓"); // the row stays, so it doesn't fold away
    const ok = canApprove(t); if (r) satisfy(r, r); setTimeout(() => update(t.id, { status: "done" }, ok ? "Approved ✓" : cheer()), calm || !r ? 0 : 950);
  } else if (t.status === "hold") reopen(t.id);
  else if (asksDay(t)) { S.dayFor = t.id; S.dayNew = true; render(); }
  else update(t.id, { due: addDays(1) }, "Moved to tomorrow →");
}
document.addEventListener("touchstart", e => {
  const r = e.target.closest(".task"); if (!r || r.classList.contains("qrow") || r.classList.contains("fixed") || e.target.closest("[data-tm]") || e.touches.length > 1) return;
  sw = { r, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, go: false };
}, { passive: true });
document.addEventListener("touchmove", e => {
  if (!sw || held) return;
  const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
  if (!sw.go) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } if (Math.abs(dx) < 12) return; sw.go = true; }
  sw.dx = dx;
  if (!sw.bg) {
    const r = sw.r, list = r.parentElement, bg = document.createElement("div");
    bg.className = "swbg"; bg.style.top = r.offsetTop + "px"; bg.style.height = r.offsetHeight + "px"; list.insertBefore(bg, r); sw.bg = bg;
    let col = getComputedStyle(list).backgroundColor; if (!col || /rgba\(.*,\s*0(\.\d+)?\)$/.test(col) || col === "transparent") col = getComputedStyle(document.body).backgroundColor;
    r.style.background = col; r.classList.add("swiping");
  }
  const kind = dx > 0 ? "done" : "tmr";
  sw.bg.className = "swbg " + kind + (Math.abs(dx) > 80 ? " armed" : ""); sw.bg.textContent = (task(sw.r.dataset.open) || {}).status === "done" ? (kind === "done" ? "↩ Bring back" : "Tomorrow →") : kind === "done" ? (canApprove(task(sw.r.dataset.open) || {}) ? "✓ Approve" : "✓ Done") : (task(sw.r.dataset.open) || {}).status === "hold" ? "Reopen ↩" : asksDay(task(sw.r.dataset.open) || {}) ? "Pick a date" : "Tomorrow →";
  sw.r.style.setProperty("--sx", Math.max(-140, Math.min(140, dx)) + "px");
}, { passive: true });
document.addEventListener("touchend", () => {
  if (!sw) return; const { r, dx, go, bg } = sw; sw = null;
  if (!go) return;
  swiped = true; setTimeout(() => { swiped = false; }, 350);
  r.style.setProperty("--sx", "0px"); setTimeout(() => { r.classList.remove("swiping"); r.style.background = ""; if (bg) bg.remove(); }, 260);
  const t = task(r.dataset.open); if (!t) return;
  if (Math.abs(dx) > 80) rowAct(t, dx > 0 ? "done" : "tmr", r);
});

// Scrolling the search results hides the phone keyboard
document.addEventListener("touchmove", e => { const q = $("#sq"); if (q && e.target.closest("#sres") && document.activeElement === q) q.blur(); if (e.target.closest("#dres") && document.activeElement.id === "dq") document.activeElement.blur(); }, { passive: true });

// ---------- actions ----------
let toastTimer;
const clearToast = () => document.querySelectorAll(".toast").forEach(t => t.remove());
// fn is what the button does: Undo, or another word such as Try again
function toast(text, fn, word = "Undo", ms = fn ? 7000 : 4000) {
  clearToast();
  const el = document.createElement("div"); el.className = "toast"; el.textContent = text;
  if (fn) { const b = document.createElement("button"); b.textContent = word; b.onclick = () => { el.remove(); fn(); }; el.append(b); }
  document.body.append(el); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), ms);
}
// Sends the kept words again, whether or not the task is still open
async function resend(id) {
  const text = unsent[id]; if (!text || !task(id)) return;
  if (S.open === id && $("#say")) return $("#say").requestSubmit();
  try { merge(await api(`tasks/${id}/msg`, "POST", { text })); } catch (e) { if (S.authed) toast("Still not sent. Your words are saved on the task.", () => resend(id), "Send again", 12000); return; }
  S.notSent = 0; keepWords(id, ""); render(); toast("Sent to Claude", () => unsendTask(id, true));
}
async function unsendTask(id, quiet) {
  try { const t = await api(`tasks/${id}/unsend`, "POST"); const text = t.unsent; delete t.unsent; merge(t); render(); if (!quiet) toast("Message cancelled", async () => { merge(await api(`tasks/${id}/msg`, "POST", { text })); render(); }); } catch (e) {}
}
async function unsendProject(name) {
  try { const pr = await api(`projects/${encodeURIComponent(name)}/unsend`, "POST"); const text = pr.unsent; delete pr.unsent; S.projects = S.projects.map(x => x.name === pr.name ? { ...x, ...pr } : x); render(); toast("Update cancelled", () => sendProject(name, text)); } catch (e) {}
}
async function sendProject(name, text, voice) {
  const pr = await api(`projects/${encodeURIComponent(name)}/msg`, "POST", { text, voice });
  S.projects = S.projects.map(x => x.name === pr.name ? { ...x, ...pr } : x); S.pfresh = true; render(); S.pfresh = false;
  toast("Sent to Claude", () => unsendProject(name));
}
function removeTasks(ids) {
  S.tasks = S.tasks.filter(t => !ids.includes(t.id)); render();
  Promise.all(ids.map(id => api("tasks/" + id, "PATCH", { archived: true }).catch(() => {})));
  toast(`Removed ${ids.length} task${ids.length > 1 ? "s" : ""}`, async () => { for (const id of ids) merge(await api("tasks/" + id, "PATCH", { archived: false })); render(); });
}
// A task with a new priority finds its new place in the day's order. Gives back the orders it changed, so Undo can restore them
function newPlace(ids) {
  const was = Object.entries(S.order.days).filter(([, l]) => l.some(x => ids.includes(x)));
  was.forEach(([day, l]) => putOrder(day, l.filter(x => !ids.includes(x)))); if (was.length) render(); return was;
}
function putOrder(day, ids) {
  S.order = { days: { ...S.order.days, [day]: ids } }; S.ordering = (S.ordering || 0) + 1;
  return api("order", "POST", { day, ids }).catch(() => {}).finally(() => { S.ordering--; });
}
async function update(id, patch, msg) {
  const t = task(id), old = { ...t }; if (patch.owner != null) S.tell = null;
  const part = patch.status === "done" && msg && approvePart(t); // no msg = an Undo, which puts things back as they were
  if (part) { patch = { ...patch, ...part }; if (part.status !== "done") { const s = part.steps.find(x => !x.done).t; msg = `Approved ✓ Next: ${s.length > 70 ? s.slice(0, 68).trim() + "…" : s}`; }; }
  Object.assign(t, patch); render();
  try { merge(await api("tasks/" + t.id, "PATCH", patch)); render(); } catch (e) { Object.assign(t, old); render(); if (e.offline) toast("No internet. This was not saved.", () => update(id, patch, msg), "Try again", 12000); return; }
  if (patch.priority) newPlace([t.id]);
  if (patch.status && t.repeat) await load(); // the next copy of a repeating task comes or goes
  if (patch.status === "done" && msg) msg = doneNote(t) || msg;
  const back = Object.fromEntries(Object.keys(patch).map(k => [k, old[k]]));
  if (msg) toast(msg, () => update(id, patch.owner != null ? undoOwner(old, task(id), back) : back));
}
const reopen = id => update(id, { status: "todo" }, "Back on your list ↩");
function stepTask(d) {
  const seq = (S.seq || []).filter(id => task(id)), i = seq.indexOf(S.open);
  if (i < 0 || !seq[i + d]) { const p = $(".panel"); if (p) p.animate([{ transform: "translateX(0)" }, { transform: `translateX(${-d * 14}px)` }, { transform: "translateX(0)" }], { duration: 260, easing: "ease-out" }); return; }
  stopRec(); S.dpick = false; S.open = seq[i + d]; S.draft = unsent[S.open] || ""; S.fresh = d > 0 ? "next" : "prev"; render();
  const t = task(S.open); if (t.news && !(PHONE.matches && newReply(t))) markSeen(t);
}
async function openTask(id) {
  const t = task(id); if (!t) return;
  S.open = t.id; S.draft = unsent[t.id] || ""; S.voice = false; S.fresh = true; render();
  if (t.news && !(PHONE.matches && newReply(t))) { try { merge(await api(`tasks/${t.id}/seen`, "POST")); render(); } catch (e) {} }
}
function closeTask() {
  // A task opened from search closes back to the results
  const back = S.search && (S.open || S.oq); if (!back) { S.search = false; S.sTop = 0; }
  S.ask = null; S.share = null; S.tell = null; S.back = null; S.offAsk = 0; S.oq = null; S.qdraft = null; S.newKey = null; stopRec(); S.pick = null; S.dpick = false; S.open = null; S.menu = false; S.adding = false; S.added = null; S.same = null; render();
  if (back && matchMedia("(hover:hover)").matches && $("#sq")) $("#sq").focus();
}

function startRec(target = "draft") {
  S.recFor = target;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast("Voice works in Safari and Chrome. On iPhone you can also tap the mic on your keyboard."); return; }
  const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = navigator.language || "en-US";
  const box = $("#" + target), base = (box.value ? box.value + " " : "");
  r.onresult = e => { let s = ""; for (const res of e.results) s += res[0].transcript; const b = $("#" + target); if (b) { b.value = base + s; S[target] = b.value; if (target !== "pdraft") keepWords(target === "nt" ? "nt" : S.open, b.value); } };
  r.onend = () => { S.rec = null; document.querySelectorAll(".mic").forEach(m => m.classList.remove("rec")); };
  r.onerror = e => { if (e.error !== "aborted" && e.error !== "no-speech") toast("Couldn't use the mic. Check the browser's mic permission."); };
  r.start(); S.rec = r; S.voice = true; const m = $(target === "pdraft" ? "[data-act=pmic]" : "[data-act=mic]"); if (m) m.classList.add("rec");
}
function stopRec() { if (S.rec) { S.rec.stop(); S.rec = null; } }

document.addEventListener("click", async e => {
  if (swiped) { swiped = false; return; }
  const el = e.target.closest("[data-reopen],[data-q],[data-qstatus],[data-ptab],[data-nudge],[data-view],[data-open],[data-act],[data-status],[data-day],[data-pf],[data-pickv],[data-due],[data-cal]");
  if (!el) return; const a0 = el.dataset.act;
  if (!el) return;
  if (el.dataset.ptab) { S.ptab = el.dataset.ptab; remember(); S.anim = "list"; return render(); }
  if (el.dataset.q) { S.oq = +el.dataset.q; S.qdraft = null; S.fresh = true; return render(); }
  if (el.dataset.qstatus) { const q = qById(S.oq), s = el.dataset.qstatus; if (q.status === s) return; if (s === "saved" && !q.answer) return toast("Answer it first. Claude saves it in the master."); return qUpdate(q.id, { status: s }, `Moved to ${QWORD[s]}`); }
  if (el.dataset.reopen) return reopen(el.dataset.reopen);
  if (el.dataset.nudge) {
    e.stopPropagation(); const t = task(el.dataset.nudge); if (t.waiting) return toast("Claude is already drafting this one.");
    merge(await api(`tasks/${t.id}/msg`, "POST", { text: `Nudge: please draft a short, polite follow-up message to ${whoText(t)} about “${t.title}”${t.due ? ` (due ${t.due})` : ""} for me to send. Don't send it.` }));
    render(); return toast(`Claude will draft a follow-up to ${whoText(t)} for you`, () => unsendTask(t.id, true));
  }
  if (el.dataset.pf !== undefined) { S.pf = S.pf === el.dataset.pf ? "" : el.dataset.pf; S.anim = "list"; return render(); }
  if (el.dataset.view) {
    if (el.dataset.view === "search") { if (S.view === "search") { window.scrollTo(0, 0); return $("#sq").focus(); } S.sq = ""; } // a second tap on Search opens the keyboard
    S.search = false; S.sel = null; S.person = ""; S.view = el.dataset.view; S.seeDone = false; S.plan = null; remember(); S.showDone = false; S.anim = true; window.scrollTo(0, 0); render();
    const pr = S.view.startsWith("p:") && S.projects.find(x => x.name === S.view.slice(2));
    if (pr && pr.news) { pr.news = false; api(`projects/${encodeURIComponent(pr.name)}/seen`, "POST").catch(() => {}); }
    return;
  }
  if (a0 === "dpick") { S.dpick = true; render(); return; }
  if (a0 === "dpclose" && e.target === el) { S.dpick = false; S.dayFor = 0; render(); return; }
  if (el.dataset.cal !== undefined) { S.cal = el.dataset.cal; return S.adding ? drawAddOpts() : render(); }
  if (el.dataset.calday !== undefined) { mem.lastDay = el.dataset.due; remember(); }
  if (el.dataset.due !== undefined && S.dayFor) return pickDay(el.dataset.due);
  if (el.dataset.due !== undefined && S.open) { S.dpick = false; return setDay(S.open, el.dataset.due, el.dataset.due ? `Due ${prettyDue(el.dataset.due)}` : "Date removed"); }
  if (a0 === "pick") { S.pick = el.dataset.kind; S.fresh = true; render(); S.fresh = false; return; }
  if (el.dataset.pickv !== undefined) { const v = el.dataset.pickv; S.pick = null; S.pf = v; S.anim = "list"; return render(); }
  if (el.dataset.open) { e.preventDefault(); const box = el.closest(".list") || el.parentElement; S.seq = [...new Set([...box.querySelectorAll("[data-open]")].map(x => +x.dataset.open))]; return openTask(el.dataset.open); }
  if (a0 === "prev" || a0 === "next") return stepTask(a0 === "next" ? 1 : -1);
  if (el.dataset.status) {
    if (el.dataset.status === "done" && task(S.open).status !== "done") { satisfy(el); setTimeout(() => update(S.open, { status: "done" }, cheer()), calm ? 0 : 420); return; }
    if (el.dataset.status === task(S.open).status) return;
    if (el.dataset.status === "hold") return update(S.open, { status: "hold" }, "On hold. It's off your open list.");
    return update(S.open, { status: el.dataset.status }, `Moved to ${WORD[el.dataset.status]}`);
  }
  const a = el.dataset.act;
  if (a === "x" || (a === "close" && e.target === el)) { const ids = S.added; closeTask(); if (ids && ids.length) toast(`Added ${ids.length} task${ids.length > 1 ? "s" : ""}`, () => removeTasks(ids)); }
  if (a === "unsend") return unsendTask(S.open);
  if (a === "punsend") return unsendProject(el.dataset.project);
  if (a === "done") { S.showDone = !S.showDone; render(); }
  if (a === "mic") S.rec ? stopRec() : startRec("draft");
  if (a === "pmic") S.rec ? stopRec() : startRec("pdraft");
  if (a === "ntmic") S.rec ? stopRec() : startRec("nt");
  if (a === "undoadd") { const ids = S.added || []; S.added = null; S.adding = false; removeTasks(ids); }
  if (a === "wins") { S.showWins = !S.showWins; return render(); }
  if (a === "allups") { S.allUps = S.allUps === S.open ? null : S.open; return render(); }
  if (a === "hold") { S.showHold = !S.showHold; return render(); }
  if (a === "search") return openSearch();
  if (a === "add") { S.nt = unsent.nt || ""; S.addDue = S.addPrio = ""; S.adding = true; S.fresh = true; render(); S.added = null; setTimeout(() => { const i = $("#nt"); if (i) i.focus(); }, 30); }
  if (a === "menu") { S.oq = null; S.menu = true; S.cp = el.dataset.cp || ""; S.fresh = true; render(); if (ME_NAME !== "Muhammad") return; const d = await api("connector"); S.curl = d.url || "Not set up yet (add MCP_KEY in Vercel)"; const c = $("#curl"); if (c) c.textContent = S.curl; }
  if (a === "copy") navigator.clipboard.writeText($("#curl").textContent).then(() => toast("Copied"));
  if (a === "saved") { S.showSaved = !S.showSaved; render(); }
  if (a === "qsave") { const v = S.qdraft; S.qdraft = null; return qUpdate(S.oq, { answer: v }, v ? "Answer saved" : "Answer cleared"); }
  if (a === "qcancel") { S.qdraft = null; render(); }
  if (a === "qremove") { const id = S.oq; S.oq = null; S.qdraft = null; return qUpdate(id, { archived: true }, `Q${id} removed`); }
  if (a === "toff") { const m = await api(`team/${encodeURIComponent(el.dataset.name)}`, "PATCH", { off: !(S.team.find(x => x.name === el.dataset.name) || {}).off }); S.team = S.team.map(x => x.name === m.name ? m : x); render(); toast(m.off ? `${m.name} can't sign in now` : `${m.name} can sign in again`, async () => { const r = await api(`team/${encodeURIComponent(m.name)}`, "PATCH", { off: !m.off }); S.team = S.team.map(x => x.name === r.name ? r : x); render(); }); }
  if (a === "copysetup") navigator.clipboard.writeText($("#setupmsg").value).then(() => toast("Copied. Send it privately."));
  if (a === "keydone") { S.newKey = null; render(); }
  if (a === "logout") { await fetch("/x/logout"); S.authed = false; unsent = {}; keepWords("nt", ""); S.menu = false; S.share = null; S.lastSig = null; render(); }
});
document.addEventListener("change", e => {
  const sel = e.target.dataset.sel;
  if (sel === "pf") { S.pf = e.target.value; S.anim = "list"; return render(); }
  const f = e.target.dataset.f; if (f && S.open) update(S.open, { [f]: e.target.value }, { title: "Title changed", project: "Project changed", owner: "Person changed" }[f] || "Saved"); });
document.addEventListener("input", e => { if (e.target.id === "sq") { S.sq = e.target.value; $(".main").classList.remove("enter"); $("#sres").innerHTML = searchResults(); $("#sres").scrollTop = 0; if (S.view === "search") window.scrollTo(0, 0); return; }
  if (e.target.id === "dq") { S.dq = e.target.value; $("#dres").innerHTML = doneResults(); return; }
  if (e.target.id === "qans") { const was = S.qdraft; S.qdraft = e.target.value; if (was == null || (was === qById(S.oq).answer) !== (S.qdraft === qById(S.oq).answer)) render(); return; } if (e.target.id === "draft" || e.target.id === "pdraft" || e.target.id === "nt") { S[e.target.id] = e.target.value; if (e.target.id !== "pdraft") keepWords(e.target.id === "nt" ? "nt" : S.open, e.target.value); e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px"; }
  if (e.target.id === "f-title") fitTitle(e.target); else if (e.target.closest && e.target.closest(".pchip") && e.target.type !== "date") fitChip(e.target); });
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && S.dayFor) { S.dayFor = 0; render(); } else if (e.key === "Escape" && S.dpick) { S.dpick = false; render(); } else if (e.key === "Escape" && (S.oq || S.open || S.menu || S.adding || S.pick || S.search)) closeTask();
  const typing = ["INPUT", "TEXTAREA", "SELECT"].includes((document.activeElement || {}).tagName), busy = S.open || S.oq || S.menu || S.adding || S.pick || S.search || S.ask || S.share || S.tell || S.back;
  if (S.authed && S.tasks && !busy && ((e.key === "/" && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"))) { e.preventDefault(); return openSearch(); }
  if (e.target.id === "sq" && !e.isComposing) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); return pickHit(e.key === "ArrowDown" ? 1 : -1); }
    if (e.key === "Enter") { e.preventDefault(); const sel = $("#sres .task.sel"); if (sel) sel.click(); else if (matchMedia("(hover:hover)").matches && S.sq.trim() && searchHits()[0]) searchHits()[0].click(); else e.target.blur(); return; }
  }
  if (e.key === "Enter" && e.target.classList && e.target.classList.contains("task") && e.target.dataset.open) { e.preventDefault(); return e.target.click(); }
  if (S.open && (e.key === "ArrowRight" || e.key === "ArrowLeft") && !["INPUT", "TEXTAREA", "SELECT"].includes((document.activeElement || {}).tagName)) { e.preventDefault(); stepTask(e.key === "ArrowRight" ? 1 : -1); }
  if (e.key === "Enter" && !e.shiftKey && e.target.id === "draft") { e.preventDefault(); $("#say").requestSubmit(); }
  if (e.key === "Enter" && !e.shiftKey && e.target.id === "nt") { e.preventDefault(); $("#add").requestSubmit(); }
  if (e.key === "Enter" && !e.shiftKey && e.target.id === "pdraft") { e.preventDefault(); $("#psay").requestSubmit(); }
  if (e.key === "Enter" && e.target.dataset && e.target.dataset.f && (e.target.tagName !== "TEXTAREA" || e.target.id === "f-title")) { e.preventDefault(); e.target.blur(); }
});
document.addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === "login") {
    const r = await fetch("/x/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: f.p.value }) });
    if (!r.ok) { $("#err").textContent = "That password didn't work."; return; }
    S.authed = true; load();
  }
  if (f.id === "tadd") {
    const name = f.n.value.trim(), share = f.dataset.share || ""; if (!name) return f.n.focus();
    const r = await api("team", "POST", { name, ...(share ? { projects: [share], share, isNew: true } : {}) });
    S.team = [...S.team.filter(x => x.name.toLowerCase() !== r.name.toLowerCase()), { name: r.name, projects: r.projects, created: r.created, off: false }];
    S.newKey = r; if (share) await load(); render(); return;
  }
  if (f.id === "add") {
    stopRec();
    const v = $("#nt").value.trim(); if (!v) return $("#nt").focus();
    const items = parsePrompt(v); if (!items.length) return toast("I couldn't find a task in that. Try a short sentence.");
    // What you tapped fills the tasks whose words say nothing about it. With 1 task, your tap always wins.
    const one = items.length === 1; for (const it of items) { if (S.addDue && (one || !it.due)) it.due = S.addDue; if (S.addPrio && (one || !it.priority)) it.priority = S.addPrio; }
    const btn = f.querySelector(".btn"); btn.disabled = true; btn.textContent = "Adding…"; clearToast();
    const ids = [], twins = []; let n = 0;
    try { for (const { words, ...it } of items) { try { const t = await api("tasks", "POST", it); merge(t); ids.push(t.id); } catch (err) { if (!err.same) throw err; twins.push({ it, same: err.same }); } n++; } }
    catch (err) {
      if (!S.authed) return;
      const left = items.slice(n).map(x => x.words).join("\n"); S.nt = left; keepWords("nt", left);
      if (!n) { btn.disabled = false; btn.textContent = "Add"; return toast(err.offline ? "No internet. Your words are still here." : `${err.message || "Not added"}. Your words are still here.`, () => { const x = $("#add"); if (x) x.requestSubmit(); else { const b = $(".addbtn"); if (b) b.click(); } }, "Try again", 12000); }
      S.added = ids; S.same = twins; S.fresh = "msg"; render(); return toast(`${items.length - n} not added. Tap + to find the words again.`, null, "", 12000);
    }
    S.nt = S.addDue = S.addPrio = ""; keepWords("nt", ""); S.added = ids; S.same = twins; S.fresh = "msg"; if (ids.length) ding(); render();
  }
  if (f.id === "psay") {
    stopRec();
    const text = $("#pdraft").value.trim(); if (!text) return;
    const voice = S.voice; S.pdraft = ""; S.voice = false; $("#pdraft").value = ""; $("#pdraft").blur();
    await sendProject(f.dataset.project, text, voice);
  }
  if (f.id === "say") {
    stopRec();
    const id = S.open, text = $("#draft").value.trim(); if (!text || S.sending) return;
    // The words stay in the box, and on this device, until the site has them
    S.sending = id; S.notSent = 0; S.draft = text; keepWords(id, text); $("#draft").blur(); f.classList.add("sending");
    let sent = false, err; try { merge(await api(`tasks/${id}/msg`, "POST", { text, voice: S.voice })); sent = true; } catch (e) { err = e; }
    S.sending = 0; if (!S.authed) return;
    if (!sent) { S.notSent = id; render(); return toast(err.offline ? "No internet. Your words are saved here." : `${err.message || "Not sent"}. Your words are saved here.`, () => resend(id), "Send again", 12000); }
    S.voice = false; keepWords(id, ""); if (S.open === id) { S.draft = ""; if ($("#draft")) $("#draft").value = ""; S.fresh = "msg"; }
    render(); toast("Sent to Claude", () => unsendTask(id, true));
  }
});

// A link to 1 task: /117
S.want = +(location.pathname.match(/^\/(\d+)$/) || [])[1] || 0;
// The opening animation covers the page until the tasks are there. On the password page it leaves at once.
if (!S.want && opening.wanted()) { S.anim = false; render(); opening.play(() => !!S.tasks || !S.authed); }
// A colleague's private link signs them in: /#key=…
(async () => {
  const k = location.hash.match(/^#key=(\w+)$/);
  if (k) { history.replaceState(null, "", "/"); await fetch("/x/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: k[1] }) }).catch(() => {}); }
  load();
})();
setInterval(() => { if (document.hidden || held || S.back || S.sending || S.rec || S.adding || (document.activeElement && ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName) && document.activeElement.value)) return; load(); }, 10000);
// The app always opens on My Work. A phone keeps the app in memory, so coming back after a while counts as opening it too:
// 1 minute on any page, 10 minutes when a task or sheet is open, so you can check a link and return to it. Words you did not send are kept.
let leftAt = 0;
function backHome() {
  const away = leftAt ? Date.now() - leftAt : 0; leftAt = 0;
  const typing = document.activeElement && ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName) && document.activeElement.value;
  const busy = S.open || S.oq || S.menu || S.adding || S.pick || S.search || S.ask || S.share || S.tell || S.offAsk;
  if (!PHONE.matches || !S.tasks || held || S.back || S.sending || S.rec || typing || away < (busy ? 10 : 1) * 60e3 || (S.view === "work" && !busy)) return;
  closePop(); S.search = false; S.sel = null; S.person = ""; S.pf = ""; S.plan = null; S.seeDone = false; S.showDone = false; S.view = "work"; S.anim = false;
  window.scrollTo(0, 0); if (busy) closeTask(); else render();
}
document.addEventListener("visibilitychange", () => { if (document.hidden) { leftAt = Date.now(); return; } backHome(); load(); });
