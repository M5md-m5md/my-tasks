"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const WORD = { todo: "To do", doing: "Doing", check: "Check", done: "Done" };
const GROUPS = [["check", "Needs my check"], ["doing", "Doing"], ["todo", "To do"]];
const S = { tasks: null, filter: localStorage.mtFilter || "All", edit: null, showDone: false, authed: true, menu: false };

async function api(p, method = "GET", body) {
  const r = await fetch("/x/" + p, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401 && p !== "login") { S.authed = false; render(); throw new Error("signed out"); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { toast(d.error || "Something went wrong"); throw new Error(d.error); }
  return d;
}
let toastTimer;
function toast(text, undo) {
  document.querySelectorAll(".toast").forEach(t => t.remove());
  const el = document.createElement("div"); el.className = "toast"; el.textContent = text;
  if (undo) { const b = document.createElement("button"); b.textContent = "Undo"; b.onclick = () => { el.remove(); undo(); }; el.append(b); }
  document.body.append(el); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 4000);
}
function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 6e4);
  if (m < 1) return "just now"; if (m < 60) return m + " min ago";
  const h = Math.round(m / 60); if (h < 24) return h + " h ago";
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
async function load() { try { S.tasks = await api("tasks"); S.authed = true; render(); } catch (e) {} }

function render() {
  const app = $("#app");
  if (!S.authed) {
    app.innerHTML = `<div class="login"><form id="login"><h1>My Tasks</h1><input class="in" type="password" name="p" placeholder="Password" autocomplete="current-password" autofocus><div class="err" id="err"></div><button class="btn">Open</button></form></div>`;
    return;
  }
  if (!S.tasks) { app.innerHTML = `<div class="wrap"><h1>My Tasks</h1></div>`; return; }
  const ae = document.activeElement, keep = ae && ae.id === "new" ? ae.value : null;
  const projects = [...new Set(S.tasks.map(t => t.project))].sort();
  if (S.filter !== "All" && S.filter !== "check" && !projects.includes(S.filter)) S.filter = "All";
  const inView = S.tasks.filter(t => S.filter === "All" || (S.filter === "check" ? t.status === "check" : t.project === S.filter));
  const open = inView.filter(t => t.status !== "done").length;
  const checkN = S.tasks.filter(t => t.status === "check").length;
  const chip = (id, label, n, cls = "") => `<button class="chip ${cls} ${S.filter === id ? "on" : ""}" data-filter="${esc(id)}"><span>${esc(label)}</span><span class="cn">${n ?? ""}</span></button>`;
  const count = id => S.tasks.filter(t => t.status !== "done" && (id === "All" || t.project === id)).length;
  const viewName = S.filter === "All" ? "All tasks" : S.filter === "check" ? "Needs my check" : S.filter;
  let html = `<div class="layout"><aside class="side"><div class="head"><h1>My Tasks</h1><button class="dots" data-act="menu" aria-label="Connect Claude">⋯</button></div>
    <nav class="chips">${chip("All", "All", count("All"))}${checkN ? chip("check", "Needs my check", checkN, "warn") : ""}<span class="lab">Projects</span>${projects.map(p => chip(p, p, count(p))).join("")}</nav>
    <button class="connect" data-act="menu"><span class="cdot"></span>Connect Claude</button></aside>
    <main class="wrap"><div class="vh"><h2>${esc(viewName)}</h2><small>${open} open</small></div>`;
  for (const [s, label] of GROUPS) {
    const rows = inView.filter(t => t.status === s);
    if (!rows.length) continue;
    html += `<div class="sec">${label} <span class="n">${rows.length}</span></div><div class="list">${rows.map(row).join("")}</div>`;
  }
  const done = inView.filter(t => t.status === "done");
  if (!open && !done.length) html += `<div class="list"><div class="empty">Nothing here yet. Add a task below, or ask Claude in any chat.</div></div>`;
  else if (!open) html += `<div class="list"><div class="empty">All clear.</div></div>`;
  if (done.length) html += `<div class="sec">Done <span class="n">${done.length}</span></div><div class="list">${(S.showDone ? done : []).map(row).join("")}<button class="more" data-act="done">${S.showDone ? "Hide done" : "Show done"}</button></div>`;
  html += `</main></div><div class="add"><form id="add"><input id="new" placeholder="${S.filter !== "All" && S.filter !== "check" ? `Add to ${esc(S.filter)}…` : "Add a task…  #project"}" autocomplete="off" enterkeyhint="done"><button class="plus" aria-label="Add">+</button></form></div>`;
  html += S.edit ? sheet() : S.menu ? menu() : "";
  app.innerHTML = html;
  const on = document.querySelector(".chip.on"); if (on) on.scrollIntoView({ inline: "nearest", block: "nearest" });
  if (keep !== null && !S.edit && !S.menu) { const n = $("#new"); n.value = keep; n.focus(); }
}

function row(t) {
  const sub = [t.about, S.filter === "All" || S.filter === "check" ? t.project : ""].filter(Boolean);
  return `<div class="task ${t.status}" data-edit="${t.id}"><button class="ring ${t.status}" data-tick="${t.id}" aria-label="${t.status === "done" ? "Mark not done" : "Mark done"}"></button>
    <div class="body"><div class="t">${esc(t.title)}</div>${sub.length ? `<div class="sub">${sub.map((x, i) => i === sub.length - 1 && sub.length > 1 ? `<span class="proj">${esc(x)}</span>` : esc(x)).join(" · ")}</div>` : ""}</div></div>`;
}

function sheet() {
  const t = S.edit;
  return `<div class="veil" data-act="close"><form class="sheet" id="edit"><div class="grab"></div><div class="sh"><span class="meta">Task</span><button type="button" class="x" data-act="x" aria-label="Close">×</button></div>
    <input class="in big" name="title" value="${esc(t.title)}" aria-label="Task">
    <label>What it's for<input class="in" name="about" value="${esc(t.about)}" placeholder="One line"></label>
    <label>Project<input class="in" name="project" value="${esc(t.project)}" list="projects"></label>
    <datalist id="projects">${[...new Set(S.tasks.map(x => x.project))].map(p => `<option value="${esc(p)}">`).join("")}</datalist>
    <div class="seg">${Object.keys(WORD).map(s => `<button type="button" class="${s} ${t.status === s ? "on" : ""}" data-status="${s}">${WORD[s]}</button>`).join("")}</div>
    <div class="row2"><button type="button" class="link" data-act="archive">Remove</button><span class="meta">${t.by === "Start" ? "From the Majlis project" : `${esc(t.by)}, ${ago(t.updated)}`}</span><button class="btn">Save</button></div>
  </form></div>`;
}
function menu() {
  return `<div class="veil" data-act="close"><div class="sheet"><div class="grab"></div><b>Connect Claude</b>
    <div class="meta" style="font-size:14px">In Claude: Settings → Connectors → Add custom connector. Name it “My Tasks” and paste this address. Keep it private.</div>
    <div class="in" id="curl" style="word-break:break-all;font:13px ui-monospace,Menlo,monospace">…</div>
    <div class="row2"><button class="link" data-act="logout">Sign out</button><button class="btn" data-act="copy">Copy address</button></div></div></div>`;
}

async function update(id, patch, msg) {
  const before = S.tasks.find(t => t.id === id);
  const old = { ...before };
  Object.assign(before, patch); render();
  try { Object.assign(before, await api("tasks/" + id, "PATCH", patch)); render(); } catch (e) { Object.assign(before, old); render(); return; }
  if (msg) toast(msg, () => update(id, Object.fromEntries(Object.keys(patch).map(k => [k, old[k]]))));
}

document.addEventListener("click", async e => {
  const el = e.target.closest("[data-filter],[data-tick],[data-edit],[data-act],[data-status]");
  if (!el) return;
  if (el.dataset.tick) { e.stopPropagation(); const t = S.tasks.find(x => x.id == el.dataset.tick); return update(t.id, { status: t.status === "done" ? "todo" : "done" }, t.status === "done" ? "Back to To do" : "Done"); }
  if (el.dataset.filter) { S.filter = localStorage.mtFilter = el.dataset.filter; S.showDone = false; return render(); }
  if (el.dataset.edit) { S.edit = { ...S.tasks.find(x => x.id == el.dataset.edit) }; return render(); }
  if (el.dataset.status) { readSheet(); S.edit.status = el.dataset.status; return render(); }
  const a = el.dataset.act;
  if (a === "x" || (a === "close" && e.target === el)) { S.edit = null; S.menu = false; render(); }
  if (a === "done") { S.showDone = !S.showDone; render(); }
  if (a === "archive") { const id = S.edit.id; S.edit = null; S.tasks = S.tasks.filter(t => t.id !== id); render(); await api("tasks/" + id, "PATCH", { archived: true }); toast("Removed", async () => { await api("tasks/" + id, "PATCH", { archived: false }); load(); }); }
  if (a === "menu") { S.menu = true; render(); const d = await api("connector"); $("#curl").textContent = d.url || "Not set up yet (add MCP_KEY in Vercel)"; }
  if (a === "copy") navigator.clipboard.writeText($("#curl").textContent).then(() => toast("Copied"));
  if (a === "logout") { document.cookie = "mt=; Max-Age=0; path=/"; await fetch("/x/logout").catch(() => {}); S.authed = false; S.menu = false; render(); }
});
function readSheet() { const f = $("#edit"); if (f) for (const k of ["title", "about", "project"]) S.edit[k] = f[k].value; }
document.addEventListener("keydown", e => { if (e.key === "Escape" && (S.edit || S.menu)) { S.edit = null; S.menu = false; render(); } });
document.addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === "login") {
    const r = await fetch("/x/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: f.p.value }) });
    if (!r.ok) { $("#err").textContent = "That password didn't work."; return; }
    S.authed = true; load();
  }
  if (f.id === "add") {
    let v = $("#new").value.trim(); if (!v) return;
    let project = S.filter !== "All" && S.filter !== "check" ? S.filter : "General";
    const i = v.search(/(?:^|\s)#\S/);
    if (i >= 0) {
      const start = v.indexOf("#", i), rest = v.slice(start + 1);
      const known = [...new Set(S.tasks.map(t => t.project))].sort((a, b) => b.length - a.length).find(p => rest.toLowerCase().startsWith(p.toLowerCase()) && /^(\s|$)/.test(rest.slice(p.length)));
      const name = known || rest.split(/\s/)[0].replace(/[-_]/g, " ");
      project = known || name;
      v = (v.slice(0, start) + " " + rest.slice(name.length)).replace(/\s+/g, " ").trim();
    }
    if (!v) return;
    $("#new").value = "";
    const t = await api("tasks", "POST", { title: v, project, status: S.filter === "check" ? "check" : "todo" });
    S.tasks.unshift(t); render(); $("#new").focus();
  }
  if (f.id === "edit") {
    readSheet(); const t = S.edit, cur = S.tasks.find(x => x.id === t.id); S.edit = null;
    const patch = {}; for (const k of ["title", "about", "project", "status"]) if (t[k] !== cur[k]) patch[k] = t[k];
    if (Object.keys(patch).length) update(t.id, patch); else render();
  }
});

load();
// Pick up changes from Claude chats without a refresh (paused while typing or editing).
setInterval(() => { if (document.hidden || S.edit || S.menu || ($("#new") && $("#new").value)) return; load(); }, 10000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
