"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const WORD = { todo: "To do", doing: "Doing", hold: "On hold", check: "Check", done: "Done" };
const isOpen = t => t.status !== "done" && t.status !== "hold"; // On hold = paused: off the open lists and counts, kept in its own fold
let mem = {}; try { mem = JSON.parse(localStorage.getItem("mt") || "{}"); } catch (e) {}
const remember = () => { try { localStorage.setItem("mt", JSON.stringify({ view: S.view, day: S.day, ptab: S.ptab })); } catch (e) {} };
const S = { questions: [], team: [], ptab: mem.ptab || "tasks", oq: null, qdraft: null, day: mem.day || "today", pf: "", adding: false, tasks: null, projects: [], view: mem.view || "work", open: null, draft: "", voice: false, anim: true, dayDone: false, showDone: false, showHist: false, pdraft: "", authed: true, menu: false, rec: null, err: "" };

// ---------- data ----------
async function api(p, method = "GET", body) {
  const r = await fetch("/x/" + p, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401 && p !== "login") { S.authed = false; render(); throw new Error("signed out"); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { toast(d.error || "Something went wrong"); throw new Error(d.error); }
  return d;
}
async function load() {
  try { const d = await api("all"); const sig = JSON.stringify(d); if (sig === S.lastSig && S.authed) return; S.lastSig = sig; S.tasks = d.tasks; S.projects = d.projects; S.questions = d.questions || []; S.team = d.team || []; S.brief = d.brief || null; S.authed = true; render(); } catch (e) {}
}
const task = id => S.tasks.find(t => String(t.id) === String(id));
function merge(t) { const i = S.tasks.findIndex(x => x.id === t.id); if (i >= 0) S.tasks[i] = t; else S.tasks.unshift(t); }

// ---------- dates ----------
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ME_NAME = "Muhammad";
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
function fitTitle(el) { el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; }
function fitChip(el) { const v = el.value; if (!v) el.value = el.placeholder || ""; el.style.width = "1px"; const w = el.scrollWidth; el.value = v; el.style.width = (w + 6) + "px"; }
function fitDraft(e) { e.style.height = "auto"; e.style.height = Math.min(e.scrollHeight + 2, 160) + "px"; }
function fitPanel() { const t = $("#f-title"); if (t) fitTitle(t); document.querySelectorAll("#draft,#pdraft").forEach(fitDraft); document.querySelectorAll(".pchip input:not([type=date])").forEach(fitChip); }

function render() {
  const app = $("#app");
  document.documentElement.classList.toggle("lock", !!(S.oq || S.open || S.adding || S.menu || S.pick || S.search));
  const keepX = [...document.querySelectorAll(".dtabs,.chips")].map(e => e.scrollLeft), keepY = window.scrollY;
  // Keep the pop-up where you scrolled it when the page refreshes in the background
  const keepIn = S.open && S.open === S.keptOpen ? [...document.querySelectorAll(".psplit,.pleft,.pchat")].map(e => [e.className.split(" ")[0], e.scrollTop]) : [];
  if ($("#sres")) S.sTop = $("#sres").scrollTop;
  if (!S.authed) {
    app.innerHTML = `<div class="login"><form id="login"><h1>My Tasks</h1><input class="in" type="password" name="p" placeholder="Password" autocomplete="current-password" autofocus><div class="err" id="err"></div><button class="btn">Open</button></form></div>`;
    return;
  }
  if (!S.tasks) { app.innerHTML = `<div class="login"><div class="meta">${S.err || "Loading your board…"}</div></div>`; return; }
  const ae = document.activeElement, keepId = ae && ae.id, keepVal = ae && ae.value, keepPos = ae && ae.selectionStart;
  const v = S.view, mine = S.tasks.filter(t => !t.owner && isOpen(t)), theirs = S.tasks.filter(t => t.owner && isOpen(t));
  const nav = (id, label, icon, n) => `<button class="nv ${v === id || (id === "projects" && v.startsWith("p:")) ? "on" : ""}" data-view="${id}">${ICON[icon]}<span>${label}</span>${n ? `<em>${n}</em>` : ""}</button>`;
  let main = "";
  if (v === "work") main = workView(mine);
  else if (v === "waiting") main = waitingView(theirs);
  else if (v === "projects") main = projectsView();
  else if (v.startsWith("p:")) main = projectView(v.slice(2));
  app.innerHTML = `<div class="layout">
    <aside class="side"><div class="brand"><i></i>My Tasks</div>
      <button class="nv sfind" data-act="search">${ICON.search}<span>Search</span><kbd>/</kbd></button>
      ${nav("work", "My Work", "work", mine.length)}${nav("waiting", "Waiting on others", "waiting", theirs.length)}
      <div class="lab">Projects</div>${S.projects.map(p => `<button class="pj ${v === "p:" + p.name ? "on" : ""}" data-view="p:${esc(p.name)}"><span>${p.news ? `<span class="dot news"></span>` : ""}${esc(p.name)}</span><em>${p.open || ""}</em></button>`).join("")}
      <button class="connect" data-act="menu"><span class="cdot"></span>Connect Claude</button></aside>
    <main class="main${S.anim === true ? " enter" : S.anim === "list" ? " swap" : ""}">${main}</main>
    <nav class="tabs">${nav("work", "My Work", "work")}${nav("waiting", "Waiting", "waiting")}${nav("projects", "Projects", "projects")}</nav>
  </div>${S.oq ? qPanel(qById(S.oq)) : S.open ? panel(task(S.open)) : S.adding ? addSheet() : S.menu ? menu() : S.pick ? pickSheet() : S.search ? searchSheet() : ""}`;
  if (keepId) { const el = document.getElementById(keepId); if (el && el.value !== undefined) { el.value = keepVal; el.focus(); try { el.setSelectionRange(keepPos, keepPos); } catch (e) {} } }
  document.querySelectorAll(".dtabs,.chips").forEach((e, i) => { if (keepX[i]) e.scrollLeft = keepX[i]; });
  if (!S.anim || S.anim === "list") window.scrollTo(0, keepY);
  const restore = !S.fresh;
  S.keptOpen = S.open;
  S.anim = false; S.fresh = false;
  const bar = $(".pbar i"); if (bar) requestAnimationFrame(() => { bar.style.width = bar.dataset.w + "%"; });
  fitPanel();
  if (restore) keepIn.forEach(([c, y]) => { const e = document.querySelector("." + c); if (e) e.scrollTop = y; });
  if ($("#sres")) $("#sres").scrollTop = S.sTop || 0;
  // A newly opened task shows the latest part of its story first
  if (!keepIn.some(([c]) => c === "pchat")) { const c = $(".pchat"); if (c) c.scrollTop = c.scrollHeight; }

}

function head(title, sub, back, plus) {
  return `<header class="vh">${back ? `<button class="back" data-view="${back}" aria-label="Back">${ICON.back}</button>` : ""}<div class="vt"><h2>${esc(title)}</h2>${sub ? `<small>${sub}</small>` : ""}</div><button class="findbtn" data-act="search" aria-label="Search">${ICON.search}</button>${plus ? `<button class="addbtn" data-act="add" aria-label="Add a task">+</button>` : ""}</header>`;
}
function row(t, opts = {}) {
  const late = t.due && t.due < addDays(0) && isOpen(t);
  const flag = "";
  const tag = t.news ? `<span class="mtag new">New reply</span>` : t.waiting ? `<span class="mtag wait">Waiting for reply</span>` : "";
  const right = [
    t.status === "hold" && !opts.found ? `<button class="nudge reopen" data-reopen="${t.id}">Reopen</button>` : "",
    opts.nudge ? `<button class="nudge ${t.waiting ? "busy" : ""}" data-nudge="${t.id}">${t.waiting ? "Drafting…" : "Nudge"}</button>` : "",
    !opts.noProject && (!S.pf || opts.found) ? `<span class="pill">${esc(t.project)}</span>` : "",
    t.due && opts.showDue !== false ? `<span class="due ${late ? "late" : ""}">${dueLabel(t.due)}</span>` : opts.nudge && !t.due ? `<span class="due nod">No date</span>` : "",
  ].join("");
  return `<div class="task ${t.status}" data-open="${t.id}">
    <button class="ring ${t.status}" data-tick="${t.id}" aria-label="${t.status === "done" ? "Mark not done" : "Mark done"}"></button>
    <div class="body"><div class="t">${flag}${t.star && t.status !== "done" ? `<span class="star">★</span>` : ""}<span class="tt">${opts.found ? mark(t.title, opts.found) : esc(t.title)}</span></div>${opts.sub ? `<div class="fsub">${opts.sub}</div>` : ""}${tag ? `<div class="mline">${tag}</div>` : ""}</div>
    ${right ? `<div class="rt">${right}</div>` : ""}</div>`;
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
    const rows = list.filter(t => bucket(t.due) === b);
    return rows.length ? `<div class="sec ${b === "late" ? "late" : ""}">${bucketLabel(b)} <span class="n">${rows.length}</span></div><div class="list">${rows.map(t => row(t, { ...opts, showDue: !["today", "tomorrow", "nodate"].includes(b) })).join("")}</div>` : "";
  }).join("");
}
const DAYTABS = [["today", "Today", ["late", "today"]], ["tomorrow", "Tomorrow", ["tomorrow"]], ["week", "This week", ["week"]], ["nextweek", "Next week", ["nextweek"]], ["later", "Later", ["later", "nodate"]], ["all", "All", null]];
const inDay = (t, d) => { const x = DAYTABS.find(z => z[0] === d); return !x[2] || x[2].includes(bucket(t.due)); };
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
function projFilter(list, day) {
  const open = t => isOpen(t) && (!day || t.status === "check" || (t.star && !t.owner) || inDay(t, day));
  const names = [...new Set(list.map(t => t.project))].sort();
  if (!names.length && !S.pf) return "";
  return `<div class="chips">${[["", "All projects"], ...names.map(n => [n, n])].map(([k, l]) => `<button class="chip ${S.pf === k ? "on" : ""} ${k === "" ? "allc" : ""}" data-pf="${esc(k)}">${esc(l)}</button>`).join("")}</div>` +
    mselBtn("pf", "Project", [["", "All projects", list.filter(open).length], ...names.map(n => [n, n, list.filter(t => t.project === n && open(t)).length])], S.pf, day ? (day === "all" ? "All dates" : (DAYTABS.find(z => z[0] === day) || [])[1]) : "");
}
const isToday = i => i && new Date(i).toDateString() === new Date().toDateString();
function brief(mine) {
  const h = new Date().getHours(), hi = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  if (S.brief && S.brief.text) return `<div class="brief"><span class="bav">✦</span><p><b>${hi}, Muhammad.</b> ${esc(S.brief.text)}</p></div>`;
  const open = mine.filter(t => t.status !== "done" && t.status !== "check");
  const today = open.filter(t => bucket(t.due) === "today").length, late = open.filter(t => bucket(t.due) === "late").length;
  const theirsLate = S.tasks.filter(t => t.owner && isOpen(t) && bucket(t.due) === "late");
  const check = mine.filter(t => t.status === "check").length;
  const first = open.find(t => t.star) || open.find(t => bucket(t.due) === "late") || open.find(t => bucket(t.due) === "today");
  const bits = [];
  if (today || late) bits.push(`${today ? `${today} due today` : ""}${today && late ? ", " : ""}${late ? `${late} overdue` : ""}.`);
  if (check) bits.push(`${check} waiting for your check.`);
  if (theirsLate.length) bits.push(`${esc(theirsLate[0].owner)} is late on “${esc(theirsLate[0].title)}”.`);
  if (first) bits.push(`Start with <b>${esc(first.title)}</b>.`);
  if (!bits.length) bits.push("Your day is clear.");
  return `<div class="brief"><span class="bav">✦</span><p><b>${hi}, Muhammad.</b> ${bits.join(" ")}</p></div>`;
}
function doneDays() { return new Set(S.tasks.filter(t => t.status === "done" && (t.doneAt || t.updated)).map(t => new Date(t.doneAt || t.updated).toDateString())); }
function streak() {
  const days = doneDays(); let n = 0; const d = new Date();
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function wins() {
  const wd = new Date().getDay();
  if (!(wd === 5 || wd === 6 || window.__showWins)) return "";
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const done = S.tasks.filter(t => !t.owner && t.status === "done" && new Date(t.doneAt || t.updated) >= start);
  if (!done.length) return "";
  const projs = [...new Set(done.map(t => t.project))];
  return `<div class="wins2"><button class="wline" data-act="wins">🏆 <b>${done.length}</b> done this week${streak() > 1 ? ` · 🔥 ${streak()} days` : ""}<i>${S.showWins ? "Hide" : "See"}</i></button>${S.showWins ? `<ul>${done.slice(0, 8).map(t => `<li>✓ ${esc(t.title)}</li>`).join("")}</ul>${done.length > 8 ? `<small>and ${done.length - 8} more</small>` : ""}` : ""}</div>`;
}
function weekBars(mine) {
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const days = [...Array(7)].map((_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
  const counts = days.map(d => mine.filter(t => t.status === "done" && new Date(t.doneAt || t.updated).toDateString() === d.toDateString()).length);
  const max = Math.max(3, ...counts), today = new Date().toDateString();
  return `<div class="wbars">${days.map((d, i) => `<div class="wb ${d.toDateString() === today ? "on" : ""}"><div class="wtrack"><i style="height:${Math.round(counts[i] / max * 100)}%"></i>${counts[i] ? `<em>${counts[i]}</em>` : ""}</div><small>${"MTWTFSS"[i]}</small></div>`).join("")}</div>`;
}
function progress() {
  const mine = S.tasks.filter(t => !t.owner && (!S.pf || t.project === S.pf));
  const done = mine.filter(t => t.status === "done" && isToday(t.doneAt || t.updated)).length;
  const left = mine.filter(t => isOpen(t) && t.status !== "check" && ["late", "today"].includes(bucket(t.due))).length;
  const total = done + left, pct = total ? Math.round(done / total * 100) : 0;
  const msg = !total ? "Nothing due today." : !left ? "All clear today ✅" : !done ? `${left} left today.` : `${done} done. ${left} left.`;
  const st = streak();
  return `<div class="prog glass ${!left && total ? "win" : ""}"><div class="pnum"><b>${done}</b><small>done today</small></div><div class="pmid"><div class="pmsg">${msg}${st > 1 ? `<span class="streak">🔥 ${st} days</span>` : ""}</div><div class="pbar"><i data-w="${pct}" style="width:${S.anim === true ? 0 : pct}%"></i></div></div>${weekBars(mine)}${wins()}</div>`;
}
function workView(mine) {
  const pool = mine.filter(t => !S.pf || t.project === S.pf);
  const check = pool.filter(t => t.status === "check");
  const rest = pool.filter(t => t.status !== "check");
  const tabs = `<div class="dtabs">${DAYTABS.map(([k, l]) => { const n = check.length + pool.filter(t => t.star && t.status !== "check").length + rest.filter(t => !t.star && inDay(t, k)).length; return `<button class="${S.day === k ? "on" : ""}" data-day="${k}">${l}${k !== "all" && n ? ` <em>${n}</em>` : ""}</button>`; }).join("")}</div>` +
    mselBtn("day", "Show", DAYTABS.map(([k, l]) => [k, l, k === "all" ? null : check.length + pool.filter(t => t.star && t.status !== "check").length + rest.filter(t => !t.star && inDay(t, k)).length]), S.day);
  const shown = rest.filter(t => inDay(t, S.day));
  const fp = S.pf && S.projects.find(x => x.name === S.pf);
  const top = pool.filter(t => t.star && t.status !== "check");
  const rest2 = rest.filter(t => !t.star);
  const shown2 = rest2.filter(t => inDay(t, S.day));
  return head("My Work", "", "", true) + wide( `<button class="askbar" data-act="add"><span>Tell me what needs doing…</span><i class="am">${ICON.mic}</i><i class="as">${ICON.send}</i></button>` + progress() + projFilter(mine, S.day) +
    (top.length ? `<div class="sec top">★ Top 3 <span class="n">${top.length}/3</span></div><div class="list toplist">${top.map(t => row(t)).join("")}</div>` : "") + tabs +
    (check.length ? `<div class="sec check">Needs your check <span class="n">${check.length}</span></div><div class="list">${check.map(t => row(t)).join("")}</div>` : "") +
    (shown2.length ? grouped(shown2) : `<div class="empty"><b>Nothing here</b><span>Tap + to add a task.</span></div>`) + holdFold(S.tasks.filter(t => !t.owner && (!S.pf || t.project === S.pf))) + doneFold(), weekCard(S.tasks.filter(t => !t.owner && (!S.pf || t.project === S.pf)), true) + waitCard(S.tasks.filter(t => t.owner && isOpen(t) && (!S.pf || t.project === S.pf))));
}
// Right-hand column on wide laptop screens (1180px and wider)
const wide = (main, side) => `<div class="wgrid"><div class="wcol">${main}</div><aside class="wside">${side}</aside></div>`;
function weekCard(list, clickable) {
  const open = list.filter(t => isOpen(t) && t.status !== "check");
  const late = open.filter(t => t.due && t.due < addDays(0)).length;
  const days = [...Array(7)].map((_, n) => { const d = addDays(n); return [d, open.filter(t => t.due === d).length]; });
  const max = Math.max(1, late, ...days.map(x => x[1]));
  const tab = d => { const b = bucket(d); return b === "late" || b === "today" ? "today" : b; };
  const dayRow = (label, n, key, cls = "", on = clickable && S.day === key) => `<${clickable ? `button data-day="${key}"` : "div"} class="srow ${cls} ${n ? "" : "free"} ${on ? "on" : ""}"><span class="sl">${label}</span>${n ? `<span class="sbar"><i style="width:${Math.max(10, n / max * 100)}%"></i></span><em>${n}</em>` : `<span class="sfree">Free</span>`}</${clickable ? "button" : "div"}>`;
  return `<section class="scard"><div class="sh">Next 7 days</div><div class="slist">${(late ? dayRow("Late", late, "today", "late", false) : "") + days.map(([d, n], k) => dayRow(k === 0 ? "Today" : k === 1 ? "Tomorrow" : prettyDue(d), n, tab(d))).join("")}</div></section>`;
}
function waitCard(theirs) {
  if (!theirs.length) return "";
  const list = [...theirs].sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")));
  return `<section class="scard"><div class="sh">Waiting on others <button class="smore" data-view="waiting">See all ${list.length}</button></div><div class="slist">${list.slice(0, 5).map(t => { const lt = t.due && t.due < addDays(0); return `<button class="sitem" data-open="${t.id}"><b>${esc(t.title)}</b><small class="${lt ? "late" : ""}">${esc(t.owner)}${t.due ? ` · ${lt ? "late, " : ""}${prettyDue(t.due)}` : ""}</small></button>`; }).join("")}</div></section>`;
}
function peopleCard(list, jump) {
  const ppl = [...new Set(list.filter(t => t.owner).map(t => t.owner))].map(o => { const r = list.filter(t => t.owner === o); return [o, r.length, r.filter(t => t.due && t.due < addDays(0)).length]; }).sort((a, b) => b[1] - a[1]);
  if (!ppl.length) return "";
  return `<section class="scard"><div class="sh">People</div><div class="slist">${ppl.map(([o, n, l]) => `<${jump ? `button data-act="jump" data-to="who-${esc(o)}"` : "div"} class="sperson"><span class="av">${esc(o.slice(0, 1).toUpperCase())}</span><b>${esc(o)}</b><small>${n} open${l ? ` · <span class="late">${l} late</span>` : ""}</small></${jump ? "button" : "div"}>`).join("")}</div></section>`;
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
function doneFor(day) {
  const wk = addDays(-7);
  return S.tasks.filter(t => !t.owner && t.status === "done" && (!S.pf || t.project === S.pf) && (() => {
    const at = t.doneAt || t.updated;
    if (day === "today") return isToday(at);
    if (day === "all") return String(at) >= wk;
    return !!t.due && inDay(t, day) && bucket(t.due) !== "late";
  })()).sort((a, b) => String(b.doneAt || b.updated).localeCompare(String(a.doneAt || a.updated)));
}
function doneFold() {
  const list = doneFor(S.day);
  if (!list.length) return "";
  const label = S.day === "today" ? "Done today" : S.day === "all" ? "Done this week" : "Done";
  return `<button class="dfold ${S.bump ? "bump" : ""}" data-act="daydone"><span class="dck">✓</span>${label} <span class="n">${list.length}</span><i>${S.dayDone ? "Hide" : "Show"}</i></button>
    ${S.dayDone ? `<div class="list donelist">${list.map(t => row(t, { showDue: false })).join("")}</div><p class="dhint">Tap a circle to undo.</p>` : ""}`;
}
// Paused tasks: one folded line under the open list, with Reopen on each row
function holdFold(list, opts = {}) {
  const held = list.filter(t => t.status === "hold").sort(newest);
  if (!held.length) return "";
  return `<button class="dfold hfold" data-act="hold"><span class="dck"></span>On hold <span class="n">${held.length}</span><i>${S.showHold ? "Hide" : "Show"}</i></button>
    ${S.showHold ? `<div class="list">${held.map(t => row(t, { showDue: false, ...opts, sub: esc(t.owner) })).join("")}</div>` : ""}`;
}
function waitingView(theirs) {
  const pool = theirs.filter(t => !S.pf || t.project === S.pf);
  const people = [...new Set(pool.map(t => t.owner))].sort();
  return head("Waiting on others", "", "", true) + wide(projFilter(theirs) +
    (people.length ? people.map(p => { const rows = pool.filter(t => t.owner === p); return `<div class="sec" id="who-${esc(p)}">${esc(p)} <span class="n">${rows.length}</span></div><div class="list">${rows.map(t => row(t, { nudge: true })).join("")}</div>`; }).join("") : `<div class="empty"><b>All clear</b><span>Nobody owes you anything.</span></div>`) + holdFold(S.tasks.filter(t => t.owner && (!S.pf || t.project === S.pf))), weekCard(pool, false) + peopleCard(pool, true));
}
function projectsView() {
  return head("Projects") + `<div class="pgrid">${S.projects.map(p => {
    const r = p.roadmap || [], ni = r.findIndex(x => x.state === "now"), now = r[ni];
    const ts = S.tasks.filter(t => t.project === p.name), open = ts.filter(isOpen), held = ts.filter(t => t.status === "hold").length;
    const qo = projQs(p.name).filter(q => q.status === "open").length;
    const need = open.filter(t => t.status === "check").length + qo;
    const late = open.filter(t => t.due && bucket(t.due) === "late").length;
    const wait = open.filter(t => t.owner).length;
    const doneN = ts.length - open.length - held, live = ts.length - held, pct = live ? Math.round(doneN / live * 100) : 0;
    const bar = r.length ? `<div class="psegs">${r.map(x => `<i class="${x.state}"></i>`).join("")}</div><div class="pstage"><span>${now ? `Stage ${ni + 1} of ${r.length}` : "Roadmap"}</span><b>${now ? esc(now.name) : ""}</b></div>`
      : `<div class="pline"><i style="width:${pct}%"></i></div><div class="pstage"><span>${doneN} of ${live} done</span><b></b></div>`;
    const tags = [need ? `<em class="need">${need} need${need > 1 ? "" : "s"} you</em>` : "", late ? `<em class="late">${late} late</em>` : "", wait ? `<em>${wait} with others</em>` : "", held ? `<em>${held} on hold</em>` : ""].join("");
    return `<button class="pcard${need ? " hot" : ""}" data-view="p:${esc(p.name)}"><div class="ptop"><b>${esc(p.name)}</b><span class="pcount"><strong>${open.length}</strong>open</span></div>${bar}${tags ? `<div class="ptags">${tags}</div>` : ""}</button>`;
  }).join("")}</div>`;
}
function roadmap(p) {
  const r = p.roadmap || [];
  if (!r.length) return "";
  return `<section class="road"><div class="rl">Roadmap</div><div class="steps" style="grid-template-columns:repeat(${r.length},minmax(108px,1fr))">${r.map((s, i) => `<div class="st ${s.state}${r[i + 1] && r[i + 1].state !== "next" ? " lit" : ""}"><i></i><b>${esc(s.name)}</b><small>${esc(s.note)}</small></div>`).join("")}</div></section>`;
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
    ${p.waiting ? `<div class="pending"><span></span>Sent. Claude updates the tasks within the hour and answers here.<button class="cancel" data-act="punsend" data-project="${esc(p.name)}">Cancel</button></div>` : ""}
    <form class="composer inl" id="psay" data-project="${esc(p.name)}"><textarea id="pdraft" rows="1" placeholder="What happened in ${esc(p.name)}?">${esc(S.pdraft)}</textarea>
      <button type="button" class="mic ${S.rec && S.recFor === "pdraft" ? "rec" : ""}" data-act="pmic" aria-label="Voice">${ICON.mic}</button>
      <button class="sendb" aria-label="Send">${ICON.send}</button></form></section>`;
}
function projectView(name) {
  const p = S.projects.find(x => x.name === name) || { name, roadmap: [], files: [] };
  const all = S.tasks.filter(t => t.project === name);
  const open = all.filter(isOpen), done = all.filter(t => t.status === "done");
  const check = open.filter(t => t.status === "check");
  const qs = projQs(name), shared = isShared(name);
  const qopen = qs.filter(q => q.status === "open" || q.status === "discussing").length;
  const tabs = qs.length || shared ? `<div class="dtabs ptabs"><button class="${S.ptab !== "q" ? "on" : ""}" data-ptab="tasks">Tasks <em>${open.length || ""}</em></button><button class="${S.ptab === "q" ? "on" : ""}" data-ptab="q">Questions${qopen ? ` <em>${qopen}</em>` : ""}</button></div>` : "";
  if (tabs && S.ptab === "q") return head(name, "", "projects", false) + tabs + questionsView(p, qs);
  return head(name, "", "projects", true) + tabs + wide(roadmap(p) +
    (check.length ? `<div class="sec check">Needs your check <span class="n">${check.length}</span></div><div class="list">${check.map(t => row(t, { noProject: true })).join("")}</div>` : "") +
    grouped(open.filter(t => t.status !== "check"), { noProject: true }) +
    holdFold(all, { noProject: true }) +
    (done.length ? `<div class="sec">Completed <span class="n">${done.length}</span></div><div class="list">${S.showDone ? done.map(t => row(t, { noProject: true })).join("") : ""}<button class="more" data-act="done">${S.showDone ? "Hide completed" : "Show completed"}</button></div>` : "") +
    `<div class="nowide">${filesBlock(p)}</div>`, progressCard(all) + weekCard(open, false) + peopleCard(open, false) + filesCard(p));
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
    <p class="dim">${team.length ? `Shared with ${team.map(m => esc(m.name) + (m.off ? " (off)" : "")).join(", ")}.` : "Not shared with anyone yet."} <button class="lnk" data-act="menu">Team keys</button></p></div></section>`;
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
function teamBlock() {
  const t = S.team || [];
  const made = S.newKey;
  return `<div class="tblock"><div class="sec">Team keys <span class="n">${t.length || ""}</span></div>
    <p class="meta">A team key lets Salem or Abey ask you questions from their own Claude. It only opens the Questions tab of shared projects. It never shows your tasks.</p>
    ${t.map(m => `<div class="tmem ${m.off ? "off" : ""}"><span class="av">${esc(m.name.slice(0, 1).toUpperCase())}</span><span><b>${esc(m.name)}</b><small>${m.off ? "Switched off" : esc(m.projects.join(", "))}</small></span><button class="link" data-act="toff" data-name="${esc(m.name)}">${m.off ? "Switch on" : "Switch off"}</button></div>`).join("")}
    ${made ? `<div class="newkey"><p class="meta"><b>Key for ${esc(made.name)} is ready.</b> Copy the message and send it to ${esc(made.name)} privately. It shows only once.</p><textarea class="in mono" id="setupmsg" rows="5" readonly>${esc(setupMessage(made))}</textarea><div class="row2"><button class="link" data-act="keydone">Done</button><button class="btn" data-act="copysetup">Copy message</button></div></div>`
      : `<form class="tadd" id="tadd"><input class="in" name="n" placeholder="Name, e.g. Salem" autocomplete="off"><input class="in" name="p" value="Majlis" aria-label="Shared projects"><button class="btn">Make key</button></form>`}</div>`;
}
function setupMessage(m) {
  return `Hi ${m.name}, here is your access to the shared Majlis questions box.

1. In Claude: Settings > Connectors > Add custom connector.
2. Name: My Tasks questions. URL: ${m.url}
3. Keep this link private. It works like a key.

Then paste this into a Claude chat:
"Use the My Tasks questions connector as my line to Muhammad for ${m.projects.join(", ")}. When I need a decision or a fact only Muhammad can give, first search list_questions and the master plan for an answer. If there is none, ask it with add_question: one clear question per call, with context (what I'm building, what the answer unblocks, the options I see). When I say "any new answers?", call list_questions with status answered,saved and show me what changed since I last checked. Answered questions are final. The master plan stays the single source of truth."`;
}
function addSheet() {
  const head = `<div class="veil" data-act="close"><section class="panel small${S.fresh === true ? " fresh opening" : S.fresh ? " fresh" : ""}" role="dialog"><div class="ph"><span>${S.added ? "Added" : "New tasks"}</span><button class="x" data-act="x" aria-label="Close">×</button></div>`;
  if (S.added) {
    const list = S.added.map(task).filter(Boolean);
    return head + `<div class="pb newf"><p class="addok">✓ Added ${list.length} task${list.length > 1 ? "s" : ""}. Tap one to change it.</p>
      <div class="list">${list.map(t => `<div class="task" data-open="${t.id}"><span class="ring"></span><div class="body"><div class="t"><span class="tt">${esc(t.title)}</span></div>
        <div class="meta2">${[t.project, t.due ? dueLabel(t.due) : "No date", t.owner ? "Waiting on " + t.owner : ""].filter(Boolean).map(esc).join(" · ")}</div></div></div>`).join("")}</div>
      <div class="row2"><button class="link" data-act="undoadd">Undo</button><button class="btn" data-act="x">Done</button></div></div></section></div>`;
  }
  return head + `<form class="pb newf" id="add">
      <div class="promptbox"><textarea id="nt" rows="3" placeholder="Type or say what needs doing…" enterkeyhint="send">${esc(S.nt || "")}</textarea>
      <button type="button" class="mic ${S.rec && S.recFor === "nt" ? "rec" : ""}" data-act="ntmic" aria-label="Speak">${ICON.mic}</button></div>
      <p class="hint2">e.g. “Call Salem about the timeline tomorrow, and Abey owes the direction by Sunday.” Each line or sentence becomes a task. Dates, people and the project are picked up for you.</p>
      <button class="btn">Add tasks</button>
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
const newest = (a, b) => String(b.updated || "").localeCompare(String(a.updated || ""));
const MAXHITS = 40;
function searchResults() {
  const words = queryWords(S.sq || "");
  const list = (label, rows, cls = "") => rows.length ? `<div class="sec">${label} <span class="n">${rows.length}</span></div><div class="list ${cls}">${rows.slice(0, MAXHITS).join("")}</div>${rows.length > MAXHITS ? `<p class="dhint">Showing the first ${MAXHITS}. Add a word to narrow it down.</p>` : ""}` : "";
  if (!words.length) {
    const recent = S.tasks.filter(isOpen).sort(newest).slice(0, 6);
    return recent.length ? `<div class="sec">Recently updated</div><div class="list">${recent.map(t => row(t, { found: [], sub: esc(t.owner) })).join("")}</div>` : "";
  }
  const hits = S.tasks.map(t => { const f = taskFields(t), m = match(f, words); return m && { t, f, ...m }; }).filter(Boolean).sort((a, b) => b.score - a.score || newest(a.t, b.t));
  const hitRow = ({ t, f, where }) => row(t, { found: words, sub: [t.owner ? mark(t.owner, words) : "", where > 0 ? `${f[where][0]}: ${snippet(f[where][1], words)}` : !match([["", t.title]], words) && spans(t.about, words).length ? snippet(t.about, words) : ""].filter(Boolean).join(" · ") });
  const projects = S.projects.filter(p => match([["", p.name]], words));
  const questions = (S.questions || []).filter(q => !q.archived && match([["", q.text], ["", `Q${q.id}`], ["", q.asked_by], ["", q.answer], ["", q.context]], words));
  const files = S.projects.flatMap(p => (p.files || []).filter(x => match([["", x.title], ["", x.note]], words)).map(x => ({ ...x, project: p.name })));
  const html = list("Projects", projects.map(p => `<button class="task fhit" data-view="p:${esc(p.name)}">${ICON.projects}<span class="body t">${mark(p.name, words)}</span><span class="due">${p.open || 0} open</span></button>`)) +
    list("Open tasks", hits.filter(h => isOpen(h.t)).map(hitRow)) +
    list("On hold", hits.filter(h => h.t.status === "hold").map(hitRow)) +
    list("Questions", questions.map(qRow)) +
    list("Files", files.map(x => `<a class="task fhit" href="${esc(x.url)}" target="_blank" rel="noopener">${ICON.files}<span class="body t">${mark(x.title, words)}</span><span class="pill">${esc(x.project)}</span></a>`)) +
    list("Done", hits.filter(h => h.t.status === "done").map(hitRow), "donelist");
  return html || `<div class="empty"><b>Nothing found</b><span>Try fewer words or a different one.</span></div>`;
}
function searchSheet() {
  return `<div class="veil sveil" data-act="close"><section class="panel spanel${S.fresh === true ? " opening" : ""}" role="dialog" aria-label="Search">
    <div class="sbox">${ICON.search}<input id="sq" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search tasks, people, projects…" aria-label="Search" value="${esc(S.sq || "")}"><button class="x" data-act="x" aria-label="Close search">×</button></div>
    <div class="sres" id="sres">${searchResults()}</div></section></div>`;
}
function openSearch() {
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
  const known = [...new Set(S.tasks.map(t => t.owner).filter(Boolean))];
  const projects = S.projects.map(p => p.name);
  const defProj = S.view.startsWith("p:") ? S.view.slice(2) : S.pf || (projects[0] || "General");
  const notName = new Set([...WD, ...MON, "i", "we", "me", "my", "the", "also", "then", "please", "call", "send", "email", "review", "check", "finish", "book", "ask"]);
  const parts = text.split(/\n+|;|\.\s+|,\s*(?:and\s+)?(?:also\s+)?(?=[A-Z])|\s+and also\s+|\s+and then\s+|,?\s+and\s+(?=[A-Z][a-z]+\s+(?:owes|will|to|needs|should|has|must|is)\b)/).map(s => s.trim()).filter(s => s.replace(/[^a-z]/gi, "").length > 2);
  return parts.map(part => {
    let s = part, project = defProj, owner = "";
    const tag = s.match(/#([\w-]+)/); if (tag) { project = projects.find(p => p.toLowerCase().replace(/\s+/g, "-") === tag[1].toLowerCase()) || tag[1].replace(/-/g, " "); s = s.replace(tag[0], " "); }
    else { const hit = projects.find(p => new RegExp(`\\b(for|in|on)?\\s*${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(s)); if (hit) project = hit; }
    const d = pickDate(s); s = d.rest;
    let m;
    if ((m = s.match(/^\s*(?:ask|remind|tell|get)\s+([A-Z][a-z]+)\s+to\s+(.*)$/i)) && !notName.has(m[1].toLowerCase())) { owner = m[1]; s = m[2]; }
    else if ((m = s.match(/^\s*(?:waiting (?:on|for))\s+([A-Z][a-z]+)\s*(?:to|for)?\s*(.*)$/i))) { owner = m[1]; s = m[2] ? `${m[2]} from ${m[1]}` : s; }
    else if ((m = s.match(/^\s*([A-Z][a-z]+)\s+(owes(?: me)?|will|needs to|should|has to|must|is going to|to)\s+(.*)$/)) && !notName.has(m[1].toLowerCase())) { owner = m[1]; s = m[2].startsWith("owes") ? `${m[3]} from ${m[1]}` : m[3]; }
    if (owner) { const k = known.find(n => n.toLowerCase() === owner.toLowerCase()); if (k) owner = k; }
    s = s.replace(/\s{2,}/g, " ").replace(/^[\s,.-]+|[\s,.-]+$/g, "").replace(/^(i need to|i have to|need to|i must|remember to|todo:?|to)\s+/i, "");
    if (!s) s = part;
    const day = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    return { title: s.charAt(0).toUpperCase() + s.slice(1), project, due: d.due, owner, source: "From your prompt: " + text.slice(0, 400), notes: `${day}: added from what you said: “${part.trim()}”.${owner ? ` ${owner} owes this; you're following up.` : ""}` };
  });
}

function details(t) {
  const lines = [];
  if (t.notes) lines.push(`<div class="dtext">${esc(t.notes).replace(/\n/g, "<br>")}</div>`);
  else {
    const bits = [t.about, `Part of ${t.project}.`, t.owner ? `${t.owner} is on it; you're following up.` : "", t.due ? `Due ${dueLabel(t.due).replace(/^Due /, "")}.` : ""].filter(Boolean);
    lines.push(`<div class="dtext">${bits.map(esc).join(" ")}</div>`);
    const src = String(t.source || "").replace(/^From your prompt: /, "");
    if (src && !/^https?:/.test(src)) lines.push(`<div class="dsrc">From what you said: “${esc(src)}”</div>`);
  }
  lines.push(`<div class="dfoot">Claude adds updates here as things move.</div>`);
  return lines.join("");
}
// The task card answers 3 questions first: where it is, what Muhammad must do, what's next (Majlis voice)
function cardBrief(t) {
  const lastAi = [...(t.msgs || [])].reverse().find(m => m.from === "Claude"), due = t.due ? prettyDue(t.due) : "", lateD = t.due && t.due < addDays(0);
  const own = !t.owner, written = !!(t.now && t.now.trim());
  const now = written ? t.now : t.status === "done" ? "Done ✅" : t.status === "hold" ? "On hold." : t.status === "check" ? (lastAi ? String(lastAi.text).split("\n")[0] : "The work is finished.") : t.status === "doing" ? (own ? "In progress." : `${t.owner} is working on it.`) : own ? "Not started yet." : `With ${t.owner}. Not started yet.`;
  const ask = written ? (t.ask || "") : t.status === "hold" ? "" : t.status === "check" ? "Check the work. Tap Done if it's good, or tell Claude what to change." : own && t.status !== "done" && due ? `Finish it by ${due}.` : "";
  const next = written ? (t.next || "") : t.status === "done" ? "" : t.status === "hold" ? "Reopen it when the work starts again." : t.status === "check" ? "The task closes when you tap Done." : !own ? `${t.owner} delivers${due ? ` by ${due}` : ""}. You follow up.` : due ? `Due ${due}${lateD ? ", now late" : ""}.` : "";
  const row = (cls, label, text) => `<div class="bk ${cls}"><small>${label}</small><p>${linkify(esc(text))}</p></div>`;
  const what = (t.about && t.about.trim()) || String(t.notes || "").split("\n").map(x => x.trim()).find(x => x && !/^\d{4}-\d{2}-\d{2}:/.test(x) && !/^(updates:?|links?:.*)$/i.test(x)) || "";
  return `${ask ? `<div class="tbrief lead">${row("ask", "Your part", ask)}</div>` : ""}<div class="tbrief">${what ? row("what", "What it is", what) : ""}${row("now", "Where it is", now)}${next ? row("next", "Next", next) : ""}${!ask && t.status !== "done" ? row("none", "Your part", t.status === "hold" ? "Nothing while it's on hold." : "Nothing for now.") : ""}</div>`;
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
function sourceBox(t) {
  const s = srcInfo(t);
  const by = s.first.by === "Start" ? "Added at the start" : `Added by ${s.first.by === "Muhammad" ? "you" : s.first.by || "Claude"}`;
  const when = s.first.at ? ` · ${prettyDue(String(s.first.at).slice(0, 10))}` : "";
  return `<button class="histbtn" data-act="src">Source<i>${S.showSrc ? "Hide" : "Show"}</i></button>
    ${S.showSrc ? `<div class="srcbox">
      <div class="sr"><small>Came from</small><p>${s.chat ? esc(s.chat) : `<span class="snone">Not saved for this task.</span>`}</p></div>
      <div class="sr"><small>Your prompt</small>${s.words ? `<blockquote class="sq">${esc(s.words).replace(/\n/g, "<br>")}</blockquote>` : `<p><span class="snone">Not saved for this task.</span></p>`}</div>
      <small class="sby">${esc(by)}${when}</small></div>` : ""}`;
}
// The chat side tells the task's story like a real chat: what started it, what changed, every update, and the real messages
function noteUps(notes) {
  const out = []; let inUps = false;
  String(notes || "").split("\n").map(x => x.trim()).filter(Boolean).forEach(l => {
    if (/^updates:?$/i.test(l)) { inUps = true; return; }
    const m = l.match(/^(\d{4}-\d{2}-\d{2}):\s*(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*\s+\d{1,2}\s+\w{3}\w*:\s*)?(.*)$/);
    if (m) out.push([m[1], m[2]]); else if (inUps && !/^links?:/i.test(l)) out.push(["", l.replace(/^[-•]\s*/, "")]);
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
    if (x === "assigned to you") return "gave it back to you";
    if ((m = x.match(/^assigned to (.+)$/))) return `gave it to ${m[1]}`;
    if ((m = x.match(/^project → (.+)$/))) return `moved it to the ${m[1]} project`;
    if (/^title → /.test(x)) return "renamed it";
    if (/Top 3$/.test(x)) return x;
    if (x === "removed") return "removed the task"; if (x === "restored") return "brought the task back";
    return ""; }).filter(Boolean);
  return parts.length ? `${who} ${parts.join(", ")}.` : "";
}
function story(t) {
  const items = [], tm = at => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const s = srcInfo(t), hs = t.history && t.history.length ? t.history : [{ at: t.created, by: t.by, text: "Created" }], start = hs[0].at || t.created;
  if (s.words) items.push({ at: start, html: `<div class="msg me story"><div class="bub">${linkify(esc(s.words)).replace(/\n/g, "<br>")}</div><small>You${s.chat && !/^You typed/.test(s.chat) ? ` · ${esc(s.chat.replace(/\.$/, ""))}` : ""}</small></div>` });
  const first = [`New task: ${t.title}.`, t.about && t.about !== t.title ? (/[.!?]$/.test(t.about) ? t.about : t.about + ".") : "", t.owner ? `${t.owner} owns this task. You follow up.` : ""].filter(Boolean);
  items.push({ at: start, html: `<div class="msg ai story"><div class="bub">${first.map(esc).join("<br>")}</div><small>${hs[0].by === "Start" ? "Added at the start" : hs[0].by === ME_NAME || hs[0].by === "You" ? "You added it" : `${esc(hs[0].by || "Claude")} added it`} · ${tm(start)}</small></div>` });
  let lastEv = null;
  hs.slice(1).forEach(h => { const l = eventLine(h); if (!l) return;
    const ev = { at: h.at, by: h.by, move: /^\w+ moved it to \w[\w ]*\.$/.test(l), html: `<div class="evt">${esc(l)} <small>${tm(h.at)}</small></div>` };
    if (lastEv && lastEv.move && ev.move && lastEv.by === ev.by && iso(new Date(lastEv.at)) === iso(new Date(ev.at)) && items[items.length - 1] === lastEv) items[items.length - 1] = ev; else items.push(ev);
    lastEv = ev; });
  noteUps(t.notes).forEach(([d, x]) => items.push({ at: d ? d + "T08:00:00Z" : t.updated || start, html: `<div class="msg ai story"><div class="bub">${linkify(esc(x))}</div><small>Claude · update</small></div>` }));
  (t.msgs || []).forEach(m => items.push({ at: m.at, html: `<div class="msg ${m.from === "Claude" ? "ai" : "me"}"><div class="bub">${linkify(esc(m.text)).replace(/\n/g, "<br>")}</div><small>${m.from === "Claude" ? "Claude" : "You"}${m.voice ? " · voice note" : ""} · ${tm(m.at)}</small></div>` }));
  items.forEach((x, i) => x.i = i);
  items.sort((a, b) => String(a.at).localeCompare(String(b.at)) || a.i - b.i);
  let day = "";
  return items.map(x => { const d = iso(new Date(x.at)); const sep = d !== day ? `<div class="dsep"><span>${d === addDays(0) ? "Today" : d === addDays(-1) ? "Yesterday" : prettyDue(d)}</span></div>` : ""; day = d; return sep + x.html; }).join("");
}
function hist(t) {
  const h = (t.history && t.history.length ? t.history : [{ at: t.created, by: t.by, text: "Created" }]).slice().reverse();
  return `<button class="histbtn" data-act="hist">History <span class="n">${h.length}</span><i>${S.showHist ? "Hide" : "Show"}</i></button>
    ${S.showHist ? `<ol class="hist">${h.map(x => `<li><b>${esc(x.text)}</b><small>${esc(x.by === "Start" ? "Added at the start" : x.by || "")} · ${ago(x.at)}</small></li>`).join("")}</ol>` : ""}`;
}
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
  let inUps = false;
  lines.forEach(l => { if (/^updates:?$/i.test(l)) { inUps = true; return; } if (/^links?:/i.test(l)) { sum.push(l); return; } const m = l.match(/^(\d{4}-\d{2}-\d{2}):\s*(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*\s+\d{1,2}\s+\w{3}\w*:\s*)?(.*)$/); if (m) ups.push([m[1], m[2]]); else if (inUps) ups.push(["", l.replace(/^[-•]\s*/, "")]); else sum.push(l); });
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
  const who = t.owner ? `${t.owner} owns this task. You follow up.` : "";
  const next = t.status === "check" ? "Ready for your check." : "";
  const lines = [about, who, due, next].filter(Boolean);
  return lines.map(esc).join("<br>") || "Claude adds a summary here as the task moves.";
}
function panel(t) {
  if (!t) return "";
  const msgs = story(t);
  const seqS = (S.seq || []).filter(id => task(id)), at = seqS.indexOf(t.id), behind = at < 0 ? 0 : Math.min(2, seqS.length - 1 - at);
  return `<div class="veil" data-act="close"><div class="stack">${behind > 1 ? `<div class="ghost g2"></div>` : ""}${behind > 0 ? `<div class="ghost g1"></div>` : ""}<section class="panel bare${S.fresh === true ? " fresh opening" : S.fresh === "next" ? " fresh slide-next" : S.fresh === "prev" ? " fresh slide-prev" : S.fresh ? " fresh" : ""}" role="dialog"><div class="psplit">
    <div class="pleft">
      <div class="ptop"><span class="pcrumb"></span>${(() => { const seq = (S.seq || []).filter(id => task(id)), i = seq.indexOf(t.id); return seq.length > 1 && i >= 0 ? `<span class="pnav"><button data-act="prev" aria-label="Previous task" ${i ? "" : "disabled"}>‹</button><button data-act="next" aria-label="Next task" ${i < seq.length - 1 ? "" : "disabled"}>›</button></span>` : ""; })()}<button class="starbtn ${t.star ? "on" : ""}" data-act="star" aria-label="Top 3">${t.star ? "★" : "☆"} Top 3</button><button class="x" data-act="x" aria-label="Close">×</button></div>
      <textarea class="ttl" id="f-title" data-f="title" rows="1" aria-label="Task">${esc(t.title)}</textarea>
      <div class="pchips">
        <label class="pchip"><i>▦</i><input id="f-project" data-f="project" value="${esc(t.project)}" list="pl" aria-label="Project"></label>
        <button class="pchip" data-act="dpick" aria-label="Change due date"><i>◷</i><span>${prettyDue(t.due)}</span></button>
        <label class="pchip ${t.owner ? "" : "unset"}"><i>${t.owner ? "◉" : "+"}</i><input id="f-owner" data-f="owner" value="${esc(t.owner)}" placeholder="Assign" aria-label="Assign to someone else"></label>
      </div>
      <datalist id="pl">${S.projects.map(p => `<option value="${esc(p.name)}">`).join("")}</datalist>
      <div class="pdots">${Object.keys(WORD).map(s => `<button class="${s} ${t.status === s ? "on" : ""}" data-status="${s}">${WORD[s]}</button>`).join("")}</div>
      ${cardBrief(t)}
      <button class="histbtn" data-act="det">Details<i>${S.showDet ? "Hide" : "Show"}</i></button>
      ${S.showDet ? `<div class="psum">${summary(t)}</div>` : ""}
      ${sourceBox(t)}
      ${hist(t)}
    </div>
    <div class="pright"><div class="pchat"><div class="thread">${msgs}
      ${t.waiting ? `<div class="pending"><span></span>Sent. Claude answers within the hour.<button class="cancel" data-act="unsend">Cancel</button></div>` : ""}</div></div>
      <form class="composer" id="say"><textarea id="draft" rows="1" placeholder="Message Claude…">${esc(S.draft)}</textarea>
        <button type="button" class="mic ${S.rec ? "rec" : ""}" data-act="mic" aria-label="Voice note">${ICON.mic}</button>
        <button class="sendb" aria-label="Send">${ICON.send}</button></form></div>
  </div>${S.dpick ? datePick(t) : ""}</section></div></div>`;
}
function nextDow(dow, minAdd = 0) { const d = new Date(); d.setDate(d.getDate() + minAdd); while (d.getDay() !== dow) d.setDate(d.getDate() + 1); return iso(d); }
function datePick(t) {
  const opts = [["Today", addDays(0)], ["Tomorrow", addDays(1)], ["This weekend", nextDow(6)], ["Next week", nextDow(1, 1)]];
  return `<div class="dpick" data-act="dpclose"><div class="dsheet"><div class="dh">Due date</div>
    ${opts.map(([l, d]) => `<button class="pko ${t.due === d ? "on" : ""}" data-due="${d}"><span>${l}</span><em>${prettyDue(d)}</em><i>${t.due === d ? "✓" : ""}</i></button>`).join("")}
    <label class="pko custom"><span>Custom…</span><em>Pick on the calendar</em><i>›</i><input type="date" id="f-due" data-f="due" value="${esc(t.due)}" aria-label="Pick a date"></label>
    ${t.due ? `<button class="pko" data-due=""><span>No date</span><em></em><i></i></button>` : ""}</div></div>`;
}
function menu() {
  return `<div class="veil" data-act="close"><section class="panel small${S.fresh === true ? " fresh opening" : S.fresh ? " fresh" : ""}"><div class="ph"><span>Connect Claude</span><button class="x" data-act="x">×</button></div><div class="pb">
    <p class="meta">In Claude: Settings → Connectors → Add custom connector. Name it “My Tasks” and paste this address. Keep it private: it works like a key.</p>
    <div class="in mono" id="curl">${esc(S.curl || "…")}</div>
    <div class="row2"><button class="link" data-act="logout">Sign out</button><button class="btn" data-act="copy">Copy address</button></div>${teamBlock()}</div></section></div>`;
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
const CHECK = '<svg class="ck" viewBox="0 0 24 24"><path d="M6.5 12.5l3.6 3.6 7.4-8.2"/></svg>';
function satisfy(btn, rowEl) {
  ding();
  if (navigator.vibrate) navigator.vibrate([10, 30, 16]);
  if (calm) return;
  if (btn.classList.contains("ring")) btn.innerHTML = CHECK;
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
  const n = S.tasks.filter(t => !t.owner && t.status === "done" && isToday(t.doneAt || t.updated)).length + 1;
  const lines = ["Done ✓"];
  return n > 1 ? `${lines[n % lines.length]} · ${n} today` : lines[0];
}

// ---------- swipe the open task card: left = next, right = previous; on the last (or only) card, either way closes it ----------
let ps = null;
document.addEventListener("touchstart", e => {
  const p = e.target.closest(".panel.bare"); if (!p || e.touches.length > 1 || e.target.closest("input,textarea,select,.dpick")) { ps = null; return; }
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

// ---------- swipe (phone): right = done, left = tomorrow ----------
let sw = null, swiped = false; const swUndo = new Map(); // task id -> due before a swipe to tomorrow
document.addEventListener("touchstart", e => {
  const r = e.target.closest(".task"); if (!r || r.classList.contains("qrow") || r.closest(".donelist") || e.touches.length > 1) return;
  sw = { r, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, go: false };
}, { passive: true });
document.addEventListener("touchmove", e => {
  if (!sw) return;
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
  sw.bg.className = "swbg " + kind + (Math.abs(dx) > 80 ? " armed" : ""); sw.bg.textContent = kind === "done" ? "✓ Done" : (task(sw.r.dataset.open) || {}).status === "hold" ? "Reopen ↩" : swUndo.has(+sw.r.dataset.open) ? "↩ Undo" : "Tomorrow →";
  sw.r.style.setProperty("--sx", Math.max(-140, Math.min(140, dx)) + "px");
}, { passive: true });
document.addEventListener("touchend", () => {
  if (!sw) return; const { r, dx, go, bg } = sw; sw = null;
  if (!go) return;
  swiped = true; setTimeout(() => { swiped = false; }, 350);
  r.style.setProperty("--sx", "0px"); setTimeout(() => { r.classList.remove("swiping"); r.style.background = ""; if (bg) bg.remove(); }, 260);
  const t = task(r.dataset.open); if (!t) return;
  if (dx > 80) { r.style.setProperty("--sx", "0px"); satisfy(r.querySelector(".ring"), r); setTimeout(() => update(t.id, { status: "done" }, cheer()), calm ? 0 : 950); }
  else if (dx < -80) {
    if (navigator.vibrate) navigator.vibrate(12);
    if (t.status === "hold") reopen(t.id);
    else if (swUndo.has(t.id)) { const old = swUndo.get(t.id); swUndo.delete(t.id); update(t.id, { due: old }, `Undone, back to ${old ? prettyDue(old) : "no date"}`); }
    else { swUndo.set(t.id, t.due || ""); update(t.id, { due: addDays(1) }, "Moved to tomorrow →"); }
  }
});

// Scrolling the search results hides the phone keyboard
document.addEventListener("touchmove", e => { const q = $("#sq"); if (q && e.target.closest("#sres") && document.activeElement === q) q.blur(); }, { passive: true });

// ---------- actions ----------
let toastTimer;
function toast(text, undo) {
  document.querySelectorAll(".toast").forEach(t => t.remove());
  const el = document.createElement("div"); el.className = "toast"; el.textContent = text;
  if (undo) { const b = document.createElement("button"); b.textContent = "Undo"; b.onclick = () => { el.remove(); undo(); }; el.append(b); }
  document.body.append(el); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), undo ? 7000 : 4000);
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
async function update(id, patch, msg) {
  const t = task(id), old = { ...t };
  Object.assign(t, patch); render();
  try { merge(await api("tasks/" + t.id, "PATCH", patch)); render(); } catch (e) { Object.assign(t, old); render(); return; }
  if (msg) toast(msg, () => update(id, Object.fromEntries(Object.keys(patch).map(k => [k, old[k]]))));
}
const reopen = id => update(id, { status: "todo" }, "Back on your list ↩");
function stepTask(d) {
  const seq = (S.seq || []).filter(id => task(id)), i = seq.indexOf(S.open);
  if (i < 0 || !seq[i + d]) { const p = $(".panel"); if (p) p.animate([{ transform: "translateX(0)" }, { transform: `translateX(${-d * 14}px)` }, { transform: "translateX(0)" }], { duration: 260, easing: "ease-out" }); return; }
  stopRec(); S.dpick = false; S.open = seq[i + d]; S.draft = ""; S.showHist = false; S.fresh = d > 0 ? "next" : "prev"; render();
  const t = task(S.open); if (t.news) api(`tasks/${t.id}/seen`, "POST").then(x => { merge(x); }).catch(() => {});
}
async function openTask(id) {
  const t = task(id); if (!t) return;
  S.open = t.id; S.draft = ""; S.voice = false; S.fresh = true; render();
  if (t.news) { merge(await api(`tasks/${t.id}/seen`, "POST")); render(); }
}
function closeTask() {
  // A task opened from search closes back to the results
  const back = S.search && (S.open || S.oq); if (!back) { S.search = false; S.sTop = 0; }
  S.oq = null; S.qdraft = null; S.newKey = null; stopRec(); S.pick = null; S.dpick = false; S.open = null; S.menu = false; S.adding = false; S.added = null; render();
  if (back && matchMedia("(hover:hover)").matches && $("#sq")) $("#sq").focus();
}

function startRec(target = "draft") {
  S.recFor = target;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast("Voice works in Safari and Chrome. On iPhone you can also tap the mic on your keyboard."); return; }
  const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = navigator.language || "en-US";
  const box = $("#" + target), base = (box.value ? box.value + " " : "");
  r.onresult = e => { let s = ""; for (const res of e.results) s += res[0].transcript; const b = $("#" + target); if (b) { b.value = base + s; S[target] = b.value; } };
  r.onend = () => { S.rec = null; document.querySelectorAll(".mic").forEach(m => m.classList.remove("rec")); };
  r.onerror = e => { if (e.error !== "aborted" && e.error !== "no-speech") toast("Couldn't use the mic. Check the browser's mic permission."); };
  r.start(); S.rec = r; S.voice = true; const m = $(target === "pdraft" ? "[data-act=pmic]" : "[data-act=mic]"); if (m) m.classList.add("rec");
}
function stopRec() { if (S.rec) { S.rec.stop(); S.rec = null; } }

document.addEventListener("click", async e => {
  if (swiped) { swiped = false; return; }
  const el = e.target.closest("[data-reopen],[data-q],[data-qstatus],[data-ptab],[data-nudge],[data-view],[data-tick],[data-open],[data-act],[data-status],[data-day],[data-pf],[data-pickv],[data-due]");
  if (!el) return; const a0 = el.dataset.act;
  if (!el) return;
  if (el.dataset.ptab) { S.ptab = el.dataset.ptab; remember(); S.anim = "list"; return render(); }
  if (el.dataset.q) { S.oq = +el.dataset.q; S.qdraft = null; S.fresh = true; return render(); }
  if (el.dataset.qstatus) { const q = qById(S.oq), s = el.dataset.qstatus; if (q.status === s) return; if (s === "saved" && !q.answer) return toast("Answer it first. Claude saves it in the master."); return qUpdate(q.id, { status: s }, `Moved to ${QWORD[s]}`); }
  if (el.dataset.reopen) return reopen(el.dataset.reopen);
  if (el.dataset.nudge) {
    e.stopPropagation(); const t = task(el.dataset.nudge); if (t.waiting) return toast("Claude is already drafting this one.");
    merge(await api(`tasks/${t.id}/msg`, "POST", { text: `Nudge: please draft a short, polite follow-up message to ${t.owner} about “${t.title}”${t.due ? ` (due ${t.due})` : ""} for me to send. Don't send it.` }));
    render(); return toast(`Claude will draft a follow-up to ${t.owner} for you`, () => unsendTask(t.id, true));
  }
  if (el.dataset.tick) {
    e.stopPropagation(); const t = task(el.dataset.tick);
    if (t.status === "done") { const r = el.closest(".task"); if (r && !calm) { r.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px)" }], { duration: 220, easing: "ease-in", fill: "forwards" }); } return setTimeout(() => update(t.id, { status: "todo" }, "Back on your list ↩"), calm ? 0 : 200); }
    const rowEl = el.closest(".task");
    satisfy(el, rowEl);
    return setTimeout(() => { S.bump = true; update(t.id, { status: "done" }, cheer()); setTimeout(() => { S.bump = false; }, 50); }, calm ? 0 : 950);
  }
  if (el.dataset.day) { if (S.day === el.dataset.day) return; S.day = el.dataset.day; remember(); S.anim = "list"; return render(); }
  if (el.dataset.pf !== undefined) { S.pf = S.pf === el.dataset.pf ? "" : el.dataset.pf; S.anim = "list"; return render(); }
  if (el.dataset.view) {
    S.search = false; S.view = el.dataset.view; remember(); S.showDone = false; S.anim = true; window.scrollTo(0, 0); render();
    const pr = S.view.startsWith("p:") && S.projects.find(x => x.name === S.view.slice(2));
    if (pr && pr.news) { pr.news = false; api(`projects/${encodeURIComponent(pr.name)}/seen`, "POST").catch(() => {}); }
    return;
  }
  if (a0 === "dpick") { S.dpick = true; render(); return; }
  if (a0 === "dpclose" && e.target === el) { S.dpick = false; render(); return; }
  if (el.dataset.due !== undefined && S.open) { S.dpick = false; return update(S.open, { due: el.dataset.due }, el.dataset.due ? `Due ${prettyDue(el.dataset.due)}` : "Date removed"); }
  if (a0 === "pick") { S.pick = el.dataset.kind; S.fresh = true; render(); S.fresh = false; return; }
  if (el.dataset.pickv !== undefined) { const v = el.dataset.pickv, k = S.pick; S.pick = null; if (k === "day") { S.day = v; remember(); } else S.pf = v; S.anim = "list"; return render(); }
  if (el.dataset.open) { e.preventDefault(); const box = el.closest(".list") || el.parentElement; S.seq = [...box.querySelectorAll("[data-open]")].map(x => +x.dataset.open); return openTask(el.dataset.open); }
  if (a0 === "prev" || a0 === "next") return stepTask(a0 === "next" ? 1 : -1);
  if (el.dataset.status) {
    if (el.dataset.status === "done" && task(S.open).status !== "done") { satisfy(el); setTimeout(() => update(S.open, { status: "done" }, cheer()), calm ? 0 : 420); return; }
    if (el.dataset.status === task(S.open).status) return;
    if (el.dataset.status === "hold") return update(S.open, { status: "hold", ...(task(S.open).star ? { star: false } : {}) }, "On hold. It's off your open list.");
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
  if (a === "star") {
    const t = task(S.open);
    if (!t.star && S.tasks.filter(x => x.star && isOpen(x) && x.id !== t.id).length >= 3) { toast("Top 3 is full. Unstar one first."); return; }
    if (!t.star) { ding(); }
    return update(t.id, { star: !t.star }, t.star ? "Removed from Top 3" : "★ Added to Top 3");
  }
  if (a === "jump") { const to = document.getElementById(el.dataset.to); if (to) to.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (a === "wins") { S.showWins = !S.showWins; return render(); }
  if (a === "det") { S.showDet = !S.showDet; return render(); }
  if (a === "src") { S.showSrc = !S.showSrc; return render(); }
  if (a === "allups") { S.allUps = S.allUps === S.open ? null : S.open; return render(); }
  if (a === "hold") { S.showHold = !S.showHold; return render(); }
  if (a === "daydone") { S.dayDone = !S.dayDone; render(); }
  if (a === "hist") { S.showHist = !S.showHist; render(); }
  if (a === "search") return openSearch();
  if (a === "add") { S.adding = true; S.fresh = true; render(); S.added = null; setTimeout(() => { const i = $("#nt"); if (i) i.focus(); }, 30); }
  if (a === "menu") { S.oq = null; S.menu = true; S.fresh = true; render(); const d = await api("connector"); S.curl = d.url || "Not set up yet (add MCP_KEY in Vercel)"; const c = $("#curl"); if (c) c.textContent = S.curl; }
  if (a === "copy") navigator.clipboard.writeText($("#curl").textContent).then(() => toast("Copied"));
  if (a === "saved") { S.showSaved = !S.showSaved; render(); }
  if (a === "qsave") { const v = S.qdraft; S.qdraft = null; return qUpdate(S.oq, { answer: v }, v ? "Answer saved" : "Answer cleared"); }
  if (a === "qcancel") { S.qdraft = null; render(); }
  if (a === "qremove") { const id = S.oq; S.oq = null; S.qdraft = null; return qUpdate(id, { archived: true }, `Q${id} removed`); }
  if (a === "toff") { const m = await api(`team/${encodeURIComponent(el.dataset.name)}`, "PATCH", { off: !(S.team.find(x => x.name === el.dataset.name) || {}).off }); S.team = S.team.map(x => x.name === m.name ? m : x); render(); toast(m.off ? `${m.name}'s key is off` : `${m.name}'s key is on`, async () => { const r = await api(`team/${encodeURIComponent(m.name)}`, "PATCH", { off: !m.off }); S.team = S.team.map(x => x.name === r.name ? r : x); render(); }); }
  if (a === "copysetup") navigator.clipboard.writeText($("#setupmsg").value).then(() => toast("Copied. Send it privately."));
  if (a === "keydone") { S.newKey = null; render(); }
  if (a === "logout") { await fetch("/x/logout"); S.authed = false; S.menu = false; render(); }
});
document.addEventListener("change", e => {
  const sel = e.target.dataset.sel;
  if (sel === "day") { S.day = e.target.value; remember(); S.anim = "list"; return render(); }
  if (sel === "pf") { S.pf = e.target.value; S.anim = "list"; return render(); }
  if (e.target.id === "f-due") S.dpick = false; const f = e.target.dataset.f; if (f && S.open) update(S.open, { [f]: e.target.value }, { title: "Title changed", project: "Project changed", due: "Due date changed", owner: "Person changed" }[f] || "Saved"); });
document.addEventListener("input", e => { if (e.target.id === "sq") { S.sq = e.target.value; $("#sres").innerHTML = searchResults(); $("#sres").scrollTop = 0; return; }
  if (e.target.id === "qans") { const was = S.qdraft; S.qdraft = e.target.value; if (was == null || (was === qById(S.oq).answer) !== (S.qdraft === qById(S.oq).answer)) render(); return; } if (e.target.id === "draft" || e.target.id === "pdraft" || e.target.id === "nt") { S[e.target.id] = e.target.value; e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px"; }
  if (e.target.id === "f-title") fitTitle(e.target); else if (e.target.closest && e.target.closest(".pchip") && e.target.type !== "date") fitChip(e.target); });
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && S.dpick) { S.dpick = false; render(); } else if (e.key === "Escape" && (S.oq || S.open || S.menu || S.adding || S.pick || S.search)) closeTask();
  const typing = ["INPUT", "TEXTAREA", "SELECT"].includes((document.activeElement || {}).tagName), busy = S.open || S.oq || S.menu || S.adding || S.pick || S.search;
  if (S.authed && S.tasks && !busy && ((e.key === "/" && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"))) { e.preventDefault(); return openSearch(); }
  if (e.target.id === "sq" && !e.isComposing) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); return pickHit(e.key === "ArrowDown" ? 1 : -1); }
    if (e.key === "Enter") { e.preventDefault(); const sel = $("#sres .task.sel"); if (sel) sel.click(); else if (matchMedia("(hover:hover)").matches && S.sq.trim() && searchHits()[0]) searchHits()[0].click(); else e.target.blur(); return; }
  }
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
    const name = f.n.value.trim(); if (!name) return f.n.focus();
    const r = await api("team", "POST", { name, projects: f.p.value });
    S.team = [...S.team.filter(x => x.name.toLowerCase() !== r.name.toLowerCase()), { name: r.name, projects: r.projects, created: r.created, off: false }];
    S.newKey = r; render(); return;
  }
  if (f.id === "add") {
    stopRec();
    const v = $("#nt").value.trim(); if (!v) return $("#nt").focus();
    const items = parsePrompt(v); if (!items.length) return toast("I couldn't find a task in that. Try a short sentence.");
    const btn = f.querySelector(".btn"); btn.disabled = true; btn.textContent = "Adding…";
    const ids = [];
    try { for (const it of items) { const t = await api("tasks", "POST", it); merge(t); ids.push(t.id); } } catch (err) {}
    S.nt = ""; S.added = ids; S.fresh = "msg"; ding(); render();
  }
  if (f.id === "psay") {
    stopRec();
    const text = $("#pdraft").value.trim(); if (!text) return;
    const voice = S.voice; S.pdraft = ""; S.voice = false; $("#pdraft").value = ""; $("#pdraft").blur();
    await sendProject(f.dataset.project, text, voice);
  }
  if (f.id === "say") {
    stopRec();
    const text = $("#draft").value.trim(); if (!text) return;
    const voice = S.voice; S.draft = ""; S.voice = false; $("#draft").value = ""; $("#draft").blur();
    const id = S.open; merge(await api(`tasks/${id}/msg`, "POST", { text, voice })); S.fresh = "msg"; render(); toast("Sent to Claude", () => unsendTask(id, true));
  }
});

load();
setInterval(() => { if (document.hidden || S.rec || S.adding || (document.activeElement && ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName) && document.activeElement.value)) return; load(); }, 10000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
