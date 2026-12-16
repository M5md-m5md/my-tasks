"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const WORD = { todo: "To do", doing: "Doing", check: "Check", done: "Done" };
const S = { tasks: null, projects: [], view: localStorage.mtView || "work", open: null, draft: "", voice: false, showDone: false, authed: true, menu: false, rec: null };

// ---------- data ----------
async function api(p, method = "GET", body) {
  const r = await fetch("/x/" + p, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401 && p !== "login") { S.authed = false; render(); throw new Error("signed out"); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { toast(d.error || "Something went wrong"); throw new Error(d.error); }
  return d;
}
async function load() {
  try { const d = await api("all"); S.tasks = d.tasks; S.projects = d.projects; S.authed = true; render(); } catch (e) {}
}
const task = id => S.tasks.find(t => t.id == id);
function merge(t) { const i = S.tasks.findIndex(x => x.id === t.id); if (i >= 0) S.tasks[i] = t; else S.tasks.unshift(t); }

// ---------- dates ----------
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
};
function render() {
  const app = $("#app");
  if (!S.authed) {
    app.innerHTML = `<div class="login"><form id="login"><h1>My Tasks</h1><input class="in" type="password" name="p" placeholder="Password" autocomplete="current-password" autofocus><div class="err" id="err"></div><button class="btn">Open</button></form></div>`;
    return;
  }
  if (!S.tasks) { app.innerHTML = ""; return; }
  const ae = document.activeElement, keepId = ae && ae.id, keepVal = ae && ae.value, keepPos = ae && ae.selectionStart;
  const v = S.view, mine = S.tasks.filter(t => !t.owner && t.status !== "done"), theirs = S.tasks.filter(t => t.owner && t.status !== "done");
  const nav = (id, label, icon, n) => `<button class="nv ${v === id || (id === "projects" && v.startsWith("p:")) ? "on" : ""}" data-view="${id}">${ICON[icon]}<span>${label}</span>${n ? `<em>${n}</em>` : ""}</button>`;
  let main = "";
  if (v === "work") main = workView(mine);
  else if (v === "waiting") main = waitingView(theirs);
  else if (v === "projects") main = projectsView();
  else if (v === "files") main = filesView();
  else if (v.startsWith("p:")) main = projectView(v.slice(2));
  app.innerHTML = `<div class="layout">
    <aside class="side"><div class="brand"><i></i>My Tasks</div>
      ${nav("work", "My Work", "work", mine.length)}${nav("waiting", "Waiting on others", "waiting", theirs.length)}
      <div class="lab">Projects</div>${S.projects.map(p => `<button class="pj ${v === "p:" + p.name ? "on" : ""}" data-view="p:${esc(p.name)}"><span>${esc(p.name)}</span><em>${p.open || ""}</em></button>`).join("")}
      <div class="lab"></div>${nav("files", "Files", "files")}
      <button class="connect" data-act="menu"><span class="cdot"></span>Connect Claude</button></aside>
    <main class="main">${main}</main>
    <nav class="tabs">${nav("work", "My Work", "work")}${nav("waiting", "Waiting", "waiting")}${nav("projects", "Projects", "projects")}${nav("files", "Files", "files")}</nav>
  </div>${S.open ? panel(task(S.open)) : S.menu ? menu() : ""}`;
  if (keepId) { const el = document.getElementById(keepId); if (el && el.value !== undefined) { el.value = keepVal; el.focus(); try { el.setSelectionRange(keepPos, keepPos); } catch (e) {} } }
  const th = $(".pb"); if (th && S.open) th.scrollTop = th.scrollHeight;
}

function head(title, sub, back) {
  return `<header class="vh">${back ? `<button class="back" data-view="${back}" aria-label="Back">${ICON.back}</button>` : ""}<div class="vt"><h2>${esc(title)}</h2>${sub ? `<small>${sub}</small>` : ""}</div><button class="dots" data-act="menu" aria-label="Connect Claude">⋯</button></header>`;
}
function row(t, opts = {}) {
  const meta = [t.about, opts.noProject ? "" : t.project].filter(Boolean).map(esc).join(" · ");
  const late = t.due && t.due < addDays(0) && t.status !== "done";
  const tags = [
    t.owner ? `<span class="who">${esc(t.owner)}</span>` : "",
    t.news ? `<span class="tg news">Claude replied</span>` : t.waiting ? `<span class="tg wait">Sent to Claude</span>` : "",
  ].join("");
  return `<div class="task ${t.status}" data-open="${t.id}">
    <button class="ring ${t.status}" data-tick="${t.id}" aria-label="${t.status === "done" ? "Mark not done" : "Mark done"}"></button>
    <div class="body"><div class="t">${esc(t.title)}</div>${meta ? `<div class="sub">${meta}</div>` : ""}${tags.trim() ? `<div class="tags">${tags}</div>` : ""}</div>
    ${t.due && opts.showDue !== false ? `<span class="due ${late ? "late" : ""}">${dueLabel(t.due)}</span>` : ""}</div>`;
}
function grouped(list, opts) {
  return BUCKETS.map(([b, label]) => {
    const rows = list.filter(t => bucket(t.due) === b);
    return rows.length ? `<div class="sec ${b === "late" ? "late" : ""}">${label} <span class="n">${rows.length}</span></div><div class="list">${rows.map(t => row(t, { ...opts, showDue: !["today", "tomorrow", "nodate"].includes(b) })).join("")}</div>` : "";
  }).join("");
}
function workView(mine) {
  const check = S.tasks.filter(t => t.status === "check");
  const rest = mine.filter(t => t.status !== "check");
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  return head("My Work", `${today} · ${mine.length} open`) +
    (check.length ? `<div class="sec check">Needs your check <span class="n">${check.length}</span></div><div class="list">${check.map(t => row(t)).join("")}</div>` : "") +
    (rest.length ? grouped(rest) : `<div class="empty">Nothing on your plate. Tell Claude about your next meeting and the tasks will show up here.</div>`) + addRow();
}
function waitingView(theirs) {
  const people = [...new Set(theirs.map(t => t.owner))].sort();
  return head("Waiting on others", "Claude follows up and tells you when something slips") +
    (people.length ? people.map(p => { const rows = theirs.filter(t => t.owner === p); return `<div class="sec">${esc(p)} <span class="n">${rows.length}</span></div><div class="list">${rows.map(t => row({ ...t, owner: "" })).join("")}</div>`; }).join("") : `<div class="empty">Nobody owes you anything right now.</div>`);
}
function projectsView() {
  return head("Projects", `${S.projects.length} projects`) + `<div class="cards">${S.projects.map(p => {
    const now = (p.roadmap || []).find(r => r.state === "now");
    return `<button class="card" data-view="p:${esc(p.name)}"><b>${esc(p.name)}</b><span>${p.open} open${now ? ` · Now: ${esc(now.name)}` : ""}</span></button>`;
  }).join("")}</div>`;
}
function roadmap(p) {
  const r = p.roadmap || [];
  if (!r.length) return "";
  return `<section class="road"><div class="rl">Roadmap</div><div class="steps" style="grid-template-columns:repeat(${r.length},minmax(108px,1fr))">${r.map((s, i) => `<div class="st ${s.state}${r[i + 1] && r[i + 1].state !== "next" ? " lit" : ""}"><i></i><b>${esc(s.name)}</b><small>${esc(s.note)}</small></div>`).join("")}</div></section>`;
}
function filesBlock(p, titled = true) {
  const f = p.files || [];
  if (!f.length) return titled ? "" : `<div class="empty">No files yet. Ask Claude to add the master links here.</div>`;
  return `${titled ? `<div class="sec">Files <span class="n">${f.length}</span></div>` : ""}<div class="files">${f.map(x => `<a class="file" href="${esc(x.url)}" target="_blank" rel="noopener">${ICON.link}<span><b>${esc(x.title)}</b>${x.note ? `<small>${esc(x.note)}</small>` : ""}</span></a>`).join("")}</div>`;
}
function projectView(name) {
  const p = S.projects.find(x => x.name === name) || { name, roadmap: [], files: [] };
  const all = S.tasks.filter(t => t.project === name);
  const open = all.filter(t => t.status !== "done"), done = all.filter(t => t.status === "done");
  const check = open.filter(t => t.status === "check");
  return head(name, `${open.length} open${done.length ? ` · ${done.length} completed` : ""}`, "projects") + roadmap(p) +
    (check.length ? `<div class="sec check">Needs your check <span class="n">${check.length}</span></div><div class="list">${check.map(t => row(t, { noProject: true })).join("")}</div>` : "") +
    grouped(open.filter(t => t.status !== "check"), { noProject: true }) + addRow(name) +
    (done.length ? `<div class="sec">Completed <span class="n">${done.length}</span></div><div class="list">${S.showDone ? done.map(t => row(t, { noProject: true })).join("") : ""}<button class="more" data-act="done">${S.showDone ? "Hide completed" : "Show completed"}</button></div>` : "") +
    filesBlock(p);
}
function filesView() {
  const withFiles = S.projects.filter(p => (p.files || []).length);
  return head("Files", "Master files and key links") + (withFiles.length ? withFiles.map(p => `<div class="sec">${esc(p.name)}</div>${filesBlock(p, false)}`).join("") : `<div class="empty">No files yet.</div>`);
}
function addRow(project) {
  return `<form class="addrow" id="add" data-project="${esc(project || "")}"><span class="plus">+</span><input id="newtask" placeholder="Add a task yourself" autocomplete="off" enterkeyhint="done"></form>`;
}

function panel(t) {
  if (!t) return "";
  const projects = S.projects.map(p => p.name);
  const msgs = (t.msgs || []).map(m => `<div class="msg ${m.from === "Claude" ? "ai" : "me"}"><div class="bub">${esc(m.text).replace(/\n/g, "<br>")}</div><small>${m.from === "Claude" ? "Claude" : "You"}${m.voice ? " · voice note" : ""} · ${ago(m.at)}</small></div>`).join("");
  return `<div class="veil" data-act="close"><section class="panel" role="dialog">
    <div class="ph"><button class="back" data-act="x" aria-label="Back">${ICON.back}</button><span>${esc(t.project)}${t.owner ? ` · ${esc(t.owner)}` : ""}</span><button class="x" data-act="x" aria-label="Close">×</button></div>
    <div class="pb">
      <input class="ttl" id="f-title" data-f="title" value="${esc(t.title)}" aria-label="Task">
      <input class="about" id="f-about" data-f="about" value="${esc(t.about)}" placeholder="What it's for">
      <div class="seg">${Object.keys(WORD).map(s => `<button class="${s} ${t.status === s ? "on" : ""}" data-status="${s}">${WORD[s]}</button>`).join("")}</div>
      <div class="kv">
        <label>Project<input id="f-project" data-f="project" value="${esc(t.project)}" list="pl"></label>
        <label>Due<input id="f-due" type="date" data-f="due" value="${esc(t.due)}"></label>
        <label>Who<input id="f-owner" data-f="owner" value="${esc(t.owner)}" placeholder="You"></label>
      </div>
      <datalist id="pl">${projects.map(p => `<option value="${esc(p)}">`).join("")}</datalist>
      <div class="thl">Talk to Claude</div>
      <div class="thread">${msgs || `<div class="hint">Ask Claude about this task or tell it what to do. Type, or tap the mic and speak.</div>`}
        ${t.waiting ? `<div class="pending"><span></span>Claude picks this up within about 15 minutes and answers here.</div>` : ""}</div>
    </div>
    <form class="composer" id="say"><textarea id="draft" rows="1" placeholder="Message Claude…">${esc(S.draft)}</textarea>
      <button type="button" class="mic ${S.rec ? "rec" : ""}" data-act="mic" aria-label="Voice note">${ICON.mic}</button>
      <button class="sendb" aria-label="Send">${ICON.send}</button></form>
  </section></div>`;
}
function menu() {
  return `<div class="veil" data-act="close"><section class="panel small"><div class="ph"><span>Connect Claude</span><button class="x" data-act="x">×</button></div><div class="pb">
    <p class="meta">In Claude: Settings → Connectors → Add custom connector. Name it “My Tasks” and paste this address. Keep it private: it works like a key.</p>
    <div class="in mono" id="curl">…</div>
    <div class="row2"><button class="link" data-act="logout">Sign out</button><button class="btn" data-act="copy">Copy address</button></div></div></section></div>`;
}

// ---------- actions ----------
let toastTimer;
function toast(text, undo) {
  document.querySelectorAll(".toast").forEach(t => t.remove());
  const el = document.createElement("div"); el.className = "toast"; el.textContent = text;
  if (undo) { const b = document.createElement("button"); b.textContent = "Undo"; b.onclick = () => { el.remove(); undo(); }; el.append(b); }
  document.body.append(el); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 4000);
}
async function update(id, patch, msg) {
  const t = task(id), old = { ...t };
  Object.assign(t, patch); render();
  try { merge(await api("tasks/" + id, "PATCH", patch)); render(); } catch (e) { Object.assign(t, old); render(); return; }
  if (msg) toast(msg, () => update(id, Object.fromEntries(Object.keys(patch).map(k => [k, old[k]]))));
}
async function openTask(id) {
  S.open = id; S.draft = ""; S.voice = false; render();
  if (task(id).news) { merge(await api(`tasks/${id}/seen`, "POST")); render(); }
}
function closeTask() { stopRec(); S.open = null; S.menu = false; render(); }

function startRec() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast("Voice works in Safari and Chrome"); return; }
  const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = navigator.language || "en-US";
  const base = ($("#draft").value ? $("#draft").value + " " : "");
  r.onresult = e => { let s = ""; for (const res of e.results) s += res[0].transcript; $("#draft").value = base + s; S.draft = $("#draft").value; };
  r.onend = () => { S.rec = null; render(); };
  r.onerror = () => toast("Couldn't hear that. Try again.");
  r.start(); S.rec = r; S.voice = true; render();
}
function stopRec() { if (S.rec) { S.rec.stop(); S.rec = null; } }

document.addEventListener("click", async e => {
  const el = e.target.closest("[data-view],[data-tick],[data-open],[data-act],[data-status]");
  if (!el) return;
  if (el.dataset.tick) { e.stopPropagation(); const t = task(el.dataset.tick); return update(t.id, { status: t.status === "done" ? "todo" : "done" }, t.status === "done" ? "Back to To do" : "Done"); }
  if (el.dataset.view) { S.view = localStorage.mtView = el.dataset.view; S.showDone = false; window.scrollTo(0, 0); return render(); }
  if (el.dataset.open) return openTask(Number(el.dataset.open));
  if (el.dataset.status) return update(S.open, { status: el.dataset.status });
  const a = el.dataset.act;
  if (a === "x" || (a === "close" && e.target === el)) closeTask();
  if (a === "done") { S.showDone = !S.showDone; render(); }
  if (a === "mic") S.rec ? stopRec() : startRec();
  if (a === "menu") { S.menu = true; render(); const d = await api("connector"); $("#curl").textContent = d.url || "Not set up yet (add MCP_KEY in Vercel)"; }
  if (a === "copy") navigator.clipboard.writeText($("#curl").textContent).then(() => toast("Copied"));
  if (a === "logout") { await fetch("/x/logout"); S.authed = false; S.menu = false; render(); }
});
document.addEventListener("change", e => { const f = e.target.dataset.f; if (f && S.open) update(S.open, { [f]: e.target.value }); });
document.addEventListener("input", e => { if (e.target.id === "draft") { S.draft = e.target.value; e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px"; } });
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && (S.open || S.menu)) closeTask();
  if (e.key === "Enter" && !e.shiftKey && e.target.id === "draft") { e.preventDefault(); $("#say").requestSubmit(); }
  if (e.key === "Enter" && e.target.dataset && e.target.dataset.f) e.target.blur();
});
document.addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === "login") {
    const r = await fetch("/x/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: f.p.value }) });
    if (!r.ok) { $("#err").textContent = "That password didn't work."; return; }
    S.authed = true; load();
  }
  if (f.id === "add") {
    const v = $("#newtask").value.trim(); if (!v) return;
    $("#newtask").value = "";
    const t = await api("tasks", "POST", { title: v, project: f.dataset.project || "General", due: S.view === "work" ? addDays(0) : "" });
    merge(t); load(); openTask(t.id);
  }
  if (f.id === "say") {
    stopRec();
    const text = $("#draft").value.trim(); if (!text) return;
    const voice = S.voice; S.draft = ""; S.voice = false;
    merge(await api(`tasks/${S.open}/msg`, "POST", { text, voice })); render();
  }
});

load();
setInterval(() => { if (document.hidden || S.rec || (document.activeElement && ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName) && document.activeElement.value)) return; load(); }, 10000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
