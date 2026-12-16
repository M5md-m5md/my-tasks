{
"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const WORD = { todo: "To do", doing: "Doing", check: "Check", done: "Done" };
let mem = {}; try { mem = JSON.parse(localStorage.getItem("mt") || "{}"); } catch (e) {}
const remember = () => { try { localStorage.setItem("mt", JSON.stringify({ view: S.view })); } catch (e) {} };
const S = { tasks: null, projects: [], meta: [], view: mem.view || "work", open: null, draft: "", voice: false, showDone: false, menu: false, rec: null, dict: null, thinking: null, err: "" };
let DB = null, SAMPLE = null;

// ---------- data (artifact database) ----------
const now = () => new Date().toISOString();
const task = id => S.tasks.find(t => t.id === id);
function projectsFrom() {
  const tasks = S.tasks.filter(t => !t.archived);
  const m = new Map(S.meta.map(p => [p.name.toLowerCase(), { ...p }]));
  for (const t of tasks) if (!m.has(t.project.toLowerCase())) m.set(t.project.toLowerCase(), { name: t.project, roadmap: [], files: [] });
  return [...m.values()].map(p => ({ ...p, open: tasks.filter(t => t.project.toLowerCase() === p.name.toLowerCase() && t.status !== "done").length })).sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
}
const ORDER = { check: 0, doing: 1, todo: 2, done: 3 };
function setTasks(list) {
  S.tasks = list.filter(t => !t.archived).map(t => ({ about: "", project: "General", status: "todo", due: "", owner: "", msgs: [], ...t }))
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || ORDER[a.status] - ORDER[b.status] || String(b.updated).localeCompare(String(a.updated)));
  S.projects = projectsFrom();
}
async function save(id, patch) {
  const t = task(id); Object.assign(t, patch, { updated: now(), by: "Muhammad" }); S.projects = projectsFrom(); render();
  if (DB) try { await DB.doc("tasks/" + id).update({ ...patch, updated: t.updated, by: "Muhammad" }); } catch (e) { toast("Couldn't save. Check your connection."); }
}
async function create(fields) {
  const id = "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const t = { title: "", about: "", project: "General", status: "todo", due: "", owner: "", msgs: [], created: now(), updated: now(), by: "Muhammad", ...fields };
  S.tasks.unshift({ id, ...t }); S.projects = projectsFrom(); render();
  if (DB) try { await DB.doc("tasks/" + id).set(t); } catch (e) { toast("Couldn't save. Check your connection."); }
  return id;
}
async function boot() {
  const timer = setTimeout(() => { if (!S.tasks) { S.err = "Still loading. Open this page inside Claude to see your board."; render(); } }, 10000);
  DB = await claude.use("db");
  if (!DB) { clearTimeout(timer); S.err = "Open this page inside Claude to see your board."; render(); return; }
  DB.collection("tasks").onSnapshot(snap => {
    clearTimeout(timer);
    setTasks(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    render();
  }, () => { S.err = "Couldn't load the board."; render(); });
  DB.collection("projects").onSnapshot(snap => { S.meta = snap.docs.map(d => ({ ...d.data() })); if (S.tasks) { S.projects = projectsFrom(); render(); } });
  claude.use("dictation").then(d => { if (d) { S.dict = d; render(); } });
  claude.use("sample").then(s => { SAMPLE = s; });
}
