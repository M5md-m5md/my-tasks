// My Tasks: one Vercel function.
//   /x/...      the website's API (needs the login cookie)
//   /mcp/<KEY>  the Claude connector (MCP over plain HTTP)
// Data lives in Upstash Redis (added from Vercel's Storage tab).
// Settings (Vercel → Project → Settings → Environment Variables):
//   APP_PASSWORD  the password for the website
//   MCP_KEY       a long random word; it is the lock on the Claude connector
import { tasks as seedTasks, projects as seedProjects } from "./_seed.js";

const STATUSES = ["todo", "doing", "check", "done"];
const WORD = { todo: "To do", doing: "Doing", check: "Check", done: "Done" };
const ME = "Muhammad";
const now = () => new Date().toISOString();
const dubaiDay = () => new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
class UserError extends Error {}

// ---------- storage ----------
const R_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const R_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const mem = new Map();
async function redis(...cmd) {
  if (!R_URL) {
    if (process.env.VERCEL) throw new Error("No database connected. Add Upstash Redis in Vercel's Storage tab.");
    const [op, key, ...a] = cmd;
    const h = mem.get(key) || new Map(); mem.set(key, h);
    if (op === "HGETALL") return [...h.entries()].flat();
    if (op === "HGET") return h.get(String(a[0])) ?? null;
    if (op === "HSET") { for (let i = 0; i < a.length; i += 2) h.set(String(a[i]), a[i + 1]); return 1; }
    if (op === "INCR") { const v = (Number(h.get("v")) || 0) + 1; h.set("v", v); return v; }
    if (op === "SET") { const nx = a.includes("NX"); if (nx && h.has("v") && (h.get("exp") || 0) > Date.now()) return null; const ex = a.indexOf("EX"); h.set("v", a[0]); h.set("exp", ex >= 0 ? Date.now() + Number(a[ex + 1]) * 1000 : Infinity); return "OK"; }
    if (op === "DEL") { mem.delete(key); return 1; }
    if (op === "SETNX") { if (h.has("v")) return 0; h.set("v", a[0]); return 1; }
    if (op === "LPUSH") { const l = h.get("l") || []; l.unshift(a[0]); h.set("l", l); return l.length; }
    if (op === "LTRIM") { h.set("l", (h.get("l") || []).slice(0, Number(a[1]) + 1)); return "OK"; }
    if (op === "LRANGE") return (h.get("l") || []).slice(Number(a[0]), Number(a[1]) + 1);
    throw new Error("mem op " + op);
  }
  const r = await fetch(R_URL, { method: "POST", headers: { Authorization: `Bearer ${R_TOKEN}` }, body: JSON.stringify(cmd.map(String)) });
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  return d.result;
}
let seeded = false;
async function ensureSeed() {
  if (seeded) return;
  if (await redis("SETNX", "mt:seeded", now())) {
    for (const t of seedTasks) await saveTask(blankTask({ ...t, id: await redis("INCR", "mt:seq"), by: "Start" }));
    for (const p of seedProjects) await saveProject(p);
  }
  seeded = true;
}
const saveTask = t => redis("HSET", "mt:tasks", t.id, JSON.stringify(t));
const saveProject = p => redis("HSET", "mt:projects", p.name.toLowerCase(), JSON.stringify(p));
async function hall(key) {
  await ensureSeed();
  const flat = (await redis("HGETALL", key)) || [];
  const out = []; for (let i = 1; i < flat.length; i += 2) out.push(JSON.parse(flat[i]));
  return out;
}
async function oneTask(id) {
  await ensureSeed();
  const v = await redis("HGET", "mt:tasks", Number(id));
  if (!v) throw new UserError(`No task with id ${id}.`);
  return JSON.parse(v);
}
async function getProject(name) {
  await ensureSeed();
  const v = await redis("HGET", "mt:projects", clean(name, 60).toLowerCase());
  return v ? JSON.parse(v) : { name: clean(name, 60), roadmap: [], files: [] };
}
async function log(who, what) {
  await redis("LPUSH", "mt:log", JSON.stringify({ at: now(), who, what }));
  await redis("LTRIM", "mt:log", 0, 299);
}

// ---------- task logic (website and Claude share it) ----------
const clean = (s, n = 300) => String(s ?? "").trim().slice(0, n);
function normStatus(s) {
  const v = clean(s).toLowerCase().replace(/[\s_-]+/g, "");
  const map = { todo: "todo", next: "todo", open: "todo", doing: "doing", running: "doing", inprogress: "doing", now: "doing", check: "check", review: "check", needsreview: "check", done: "done", complete: "done", completed: "done", finished: "done" };
  if (!(v in map)) throw new UserError(`Unknown status "${s}". Use: ${STATUSES.join(", ")}.`);
  return map[v];
}
function normDue(s) {
  const v = clean(s, 20);
  if (!v) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new UserError(`Due date must be YYYY-MM-DD, got "${s}".`);
  return v;
}
const normOwner = s => { const v = clean(s, 40); return !v || v.toLowerCase() === "me" || v.toLowerCase() === ME.toLowerCase() ? "" : v; };
function blankTask(a) {
  return { id: a.id, title: clean(a.title), about: clean(a.about), project: clean(a.project, 60) || "General", status: a.status ? normStatus(a.status) : "todo", due: normDue(a.due), owner: normOwner(a.owner), source: clean(a.source, 500), notes: clean(a.notes, 6000), created: now(), updated: now(), by: a.by, msgs: [], waiting: false, news: false, history: [{ at: now(), by: a.by, text: "Created" }] };
}
function addHistory(t, who, text) { t.history = [...(t.history || []), { at: now(), by: who, text: clean(text, 300) }].slice(-150); }
const ORDER = { check: 0, doing: 1, todo: 2, done: 3 };
async function listTasks(f = {}) {
  let t = (await hall("mt:tasks")).filter(x => f.include_archived || !x.archived);
  if (f.status) { const s = normStatus(f.status); t = t.filter(x => x.status === s); }
  if (f.open_only) t = t.filter(x => x.status !== "done");
  if (f.project) t = t.filter(x => x.project.toLowerCase() === clean(f.project).toLowerCase());
  if (f.owner) { const o = normOwner(f.owner).toLowerCase(); t = t.filter(x => x.owner.toLowerCase() === o); }
  if (f.due_by) t = t.filter(x => x.due && x.due <= f.due_by);
  if (f.search) { const q = clean(f.search).toLowerCase(); t = t.filter(x => `${x.title} ${x.about} ${x.project} ${x.owner} ${x.notes || ""}`.toLowerCase().includes(q)); }
  return t.sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || ORDER[a.status] - ORDER[b.status] || b.updated.localeCompare(a.updated));
}
async function createTask(who, a) {
  if (!clean(a.title)) throw new UserError("A task needs a title.");
  const t = blankTask({ ...a, id: await redis("INCR", "mt:seq"), by: who });
  await saveTask(t); await log(who, `added “${t.title}”`);
  return t;
}
async function updateTask(who, id, a) {
  const t = await oneTask(id), said = [];
  for (const k of ["title", "about", "project", "source"]) {
    if (a[k] == null) continue;
    let v = clean(a[k], k === "project" ? 60 : k === "source" ? 500 : 300);
    if (k === "title" && !v) throw new UserError("Title can't be empty.");
    if (k === "project" && !v) v = "General";
    if (v !== t[k]) { t[k] = v; if (k !== "source") said.push(k === "about" ? "edited what it's for" : `${k} → ${v}`); }
  }
  if (a.due != null) { const v = normDue(a.due); if (v !== t.due) { t.due = v; said.push(v ? `due ${v}` : "no due date"); } }
  if (a.owner != null) { const v = normOwner(a.owner); if (v !== t.owner) { t.owner = v; said.push(v ? `assigned to ${v}` : "assigned to you"); } }
  if (a.status != null) { const s = normStatus(a.status); if (s !== t.status) { t.status = s; if (s === "done") t.doneAt = now(); else delete t.doneAt; said.push(`moved to ${WORD[s]}`); } }
  if (a.notes != null) { const v = clean(a.notes, 6000); if (v !== (t.notes || "")) { t.notes = v; said.push("updated the details"); } }
  if (a.add_note != null && clean(a.add_note)) { const d = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10); t.notes = clean(`${t.notes ? t.notes + "\n" : ""}${d}: ${clean(a.add_note, 1500)}`, 6000); said.push("added to the details"); }
  if (a.star != null && !!a.star !== !!t.star) { t.star = !!a.star; said.push(t.star ? "added to Top 3" : "removed from Top 3"); }
  if (a.archived != null && !!a.archived !== !!t.archived) { t.archived = !!a.archived; said.push(t.archived ? "removed" : "restored"); }
  if (!said.length && a.source == null) return t;
  t.updated = now(); t.by = who;
  if (said.length) addHistory(t, who, said.join(", "));
  await saveTask(t); if (said.length) await log(who, `${said.join(", ")} · “${t.title}”`);
  return t;
}
// Wake Claude right away when Muhammad writes on a task or project (like a doorbell).
// Each My Tasks project can have its own doorbell, which wakes the Claude project it belongs to:
//   CLAUDE_WAKE_<KEY>_URL + CLAUDE_WAKE_<KEY>_TOKEN, KEY = project name in capitals, other characters as "_"
//   ("Project - DirectFlow" -> CLAUDE_WAKE_PROJECT_DIRECTFLOW_URL). Projects without one use CLAUDE_WAKE_URL + CLAUDE_WAKE_TOKEN (Majlis).
// Values come from each scheduled task's API trigger and live only in Vercel env vars.
// Calm-down: at most one ring per doorbell per 60 seconds. The 30-minute checks stay as a backup.
const bellKey = name => String(name || "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
function bellFor(project) {
  const k = bellKey(project), url = process.env[`CLAUDE_WAKE_${k}_URL`], tok = process.env[`CLAUDE_WAKE_${k}_TOKEN`];
  if (k && url && tok) return { key: k, own: true, url, tok };
  return { key: "DEFAULT", own: false, url: process.env.CLAUDE_WAKE_URL, tok: process.env.CLAUDE_WAKE_TOKEN };
}
async function wakeClaude(project, what) {
  const { key, url, tok } = bellFor(project);
  if (!url || !tok) return "off";
  const lock = `mt:wake:${key}`;
  const ring = (async () => {
    try {
      if ((await redis("SET", lock, now(), "NX", "EX", "60")) !== "OK") return "skipped";
      const r = await fetch(url, { method: "POST", signal: AbortSignal.timeout(8000), headers: { Authorization: `Bearer ${tok}`, "anthropic-version": "2023-06-01", "anthropic-beta": "experimental-cc-routine-2026-04-01", "Content-Type": "application/json" }, body: JSON.stringify({ text: `New in the My Tasks inbox for project "${project}": ${what}` }) });
      const out = r.ok ? "rang" : `failed ${r.status}`;
      if (!r.ok) { console.error("wakeClaude", key, r.status, (await r.text()).slice(0, 300)); if (r.status !== 429) await redis("DEL", lock).catch(() => {}); }
      await redis("HSET", "mt:meta", `wake:${key}`, JSON.stringify({ at: now(), out }));
      return out;
    } catch (e) { console.error("wakeClaude", key, e); return "error"; }
  })();
  const ctx = globalThis[Symbol.for("@vercel/request-context")]?.get?.();
  if (ctx?.waitUntil) { ctx.waitUntil(ring); return "queued"; }
  return ring;
}
async function postMessage(who, id, text, extra = {}) {
  const t = await oneTask(id);
  const body = clean(text, 8000);
  if (!body) throw new UserError("Message is empty.");
  t.msgs = t.msgs || [];
  t.msgs.push({ from: who, text: body, at: now(), ...(extra.voice ? { voice: true } : {}) });
  if (who === "Claude") { t.waiting = false; t.news = true; } else { t.waiting = true; }
  t.updated = now(); t.by = who;
  await saveTask(t); await log(who, `${who === "Claude" ? "replied on" : "wrote to Claude on"} “${t.title}”`);
  if (who !== "Claude") await wakeClaude(t.project, `message on task ${t.id} “${t.title}”`);
  return t;
}
async function projectMessage(who, name, text, extra = {}) {
  const body = clean(text, 8000);
  if (!body) throw new UserError("Message is empty.");
  const p = await getProject(name);
  p.msgs = [...(p.msgs || []), { from: who, text: body, at: now(), ...(extra.voice ? { voice: true } : {}) }].slice(-60);
  if (who === "Claude") { p.waiting = false; p.news = true; } else { p.waiting = true; }
  await saveProject(p); await log(who, `${who === "Claude" ? "replied on" : "sent an update for"} ${p.name}`);
  if (who !== "Claude") await wakeClaude(p.name, `update on project ${p.name}`);
  return p;
}
// cancel the newest message Muhammad sent that Claude hasn't answered yet
function dropPending(o) {
  const msgs = o.msgs || [];
  let lastClaude = -1; msgs.forEach((m, i) => { if (m.from === "Claude") lastClaude = i; });
  let idx = -1; for (let i = msgs.length - 1; i > lastClaude; i--) if (msgs[i].from === ME) { idx = i; break; }
  if (idx < 0 || !o.waiting) throw new UserError("Claude has already picked this up, so it can't be cancelled.");
  const [gone] = msgs.splice(idx, 1); o.msgs = msgs;
  o.waiting = msgs.slice(lastClaude + 1).some(m => m.from === ME);
  return gone;
}
async function unsendTask(id) {
  const t = await oneTask(id); const gone = dropPending(t);
  t.updated = now(); await saveTask(t); await log(ME, `cancelled a message to Claude on “${t.title}”`);
  return { ...t, unsent: gone.text };
}
async function unsendProject(name) {
  const p = await getProject(name); const gone = dropPending(p);
  await saveProject(p); await log(ME, `cancelled an update for ${p.name}`);
  return { ...p, unsent: gone.text };
}
async function listProjects() {
  const meta = await hall("mt:projects"), tasks = (await hall("mt:tasks")).filter(t => !t.archived);
  const names = new Map(meta.map(p => [p.name.toLowerCase(), p]));
  for (const t of tasks) if (!names.has(t.project.toLowerCase())) names.set(t.project.toLowerCase(), { name: t.project, roadmap: [], files: [] });
  return [...names.values()].map(p => ({ ...p, open: tasks.filter(t => t.project.toLowerCase() === p.name.toLowerCase() && t.status !== "done").length })).sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
}

// ---------- Claude connector (MCP) ----------
const F = {
  title: { type: "string" }, about: { type: "string", description: "One line: what the task is for" },
  project: { type: "string", description: "Project name, e.g. Majlis, WPS 2026, Personal. Use the same spelling as list_projects." },
  status: { type: "string", enum: STATUSES }, due: { type: "string", description: "YYYY-MM-DD" },
  owner: { type: "string", description: "Who does it. Leave empty for Muhammad himself; a name (Salem, Abey…) means it's assigned to someone else and Muhammad is following up." },
  source: { type: "string", description: "Link to the chat or thread this came from, if you have one" },
  notes: { type: "string", description: "The task's details, kept current, in the Majlis voice (point first, one idea per line, short active sentences, dates as 'Thu 17 Dec'): what it is, the background, decisions, people involved, links, what's left. Replaces the whole text; to add one dated line use add_note instead." },
  star: { type: "boolean", description: "Top 3: Muhammad's most important tasks, pinned on top of My Work. Max 3 open starred tasks." },
  add_note: { type: "string", description: "Append one dated line to the task's details (e.g. 'Salem confirmed the 8 Jan date')." },
};
const TOOLS = [
  { name: "list_tasks", description: "List tasks. Statuses: todo, doing, check (finished, waiting for Muhammad's OK), done. Empty owner = Muhammad's own; a name = assigned to someone else. Sorted by due date.", inputSchema: { type: "object", properties: { status: F.status, project: F.project, owner: F.owner, open_only: { type: "boolean" }, due_by: { type: "string", description: "YYYY-MM-DD: only tasks due on or before" }, search: { type: "string" } } }, annotations: { title: "List tasks", readOnlyHint: true } },
  { name: "get_task", description: "One task with its full conversation between Muhammad and Claude.", inputSchema: { type: "object", properties: { id: { type: "number" } }, required: ["id"] }, annotations: { title: "Get task", readOnlyHint: true } },
  { name: "add_tasks", description: "Add one or more tasks (e.g. everything that came out of a meeting). Search first to avoid duplicates. Always set project, about and, when known, due and owner.", inputSchema: { type: "object", properties: { tasks: { type: "array", items: { type: "object", properties: F, required: ["title"] } } }, required: ["tasks"] }, annotations: { title: "Add tasks" } },
  { name: "update_task", description: "Change a task: title, about, project, status, due, owner, source, archived. Send only what changes. When work is finished but Muhammad hasn't approved it, use status check, not done.", inputSchema: { type: "object", properties: { id: { type: "number" }, ...F, archived: { type: "boolean" } }, required: ["id"] }, annotations: { title: "Update task", destructiveHint: false } },
  { name: "update_tasks", description: "Change many tasks in one go (e.g. after Muhammad gives a whole-project update). Each item takes id plus only the fields that change.", inputSchema: { type: "object", properties: { updates: { type: "array", items: { type: "object", properties: { id: { type: "number" }, ...F, archived: { type: "boolean" } }, required: ["id"] } } }, required: ["updates"] }, annotations: { title: "Update many tasks", destructiveHint: false } },
  { name: "inbox", description: "Everything waiting for Claude: tasks where Muhammad wrote on a task (answer with reply_on_task), and project updates where he wrote one message about a whole project (apply it across the project's tasks with update_tasks / add_tasks, then answer with reply_on_project). Pass project to see only that project's items, or others: true to see only items from projects that have no doorbell of their own (the Majlis doorbell handles those).", inputSchema: { type: "object", properties: { project: F.project, others: { type: "boolean", description: "Only items from projects without their own doorbell" } } }, annotations: { title: "Inbox", readOnlyHint: true } },
  { name: "reply_on_task", description: "Post Claude's answer or an update in a task's conversation (Muhammad sees it on the website). Optionally change status in the same step. Always pass note: one short dated-worthy line for the task's Details (what changed or was decided), because Muhammad reads Details, not the whole chat.", inputSchema: { type: "object", properties: { id: { type: "number" }, text: { type: "string" }, status: F.status, note: { type: "string", description: "One line added to the task's Details" } }, required: ["id", "text"] }, annotations: { title: "Reply on task" } },
  { name: "reply_on_project", description: "Post Claude's answer on a project's update thread (Muhammad sees it on the project page), e.g. a short list of what you changed.", inputSchema: { type: "object", properties: { project: F.project, text: { type: "string" } }, required: ["project", "text"] }, annotations: { title: "Reply on project" } },
  { name: "set_brief", description: "Write today's short morning brief shown at the top of My Work (1-2 plain sentences: what's due, what's late, who to chase, what to start with). It shows for the current Dubai day only.", inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] }, annotations: { title: "Set morning brief" } },
  { name: "list_projects", description: "Projects with their roadmap, files and number of open tasks.", inputSchema: { type: "object", properties: {} }, annotations: { title: "List projects", readOnlyHint: true } },
  { name: "set_roadmap", description: "Replace a project's roadmap. Stages in order; state done, now or next; note is a short date or detail like 'Jan to end Feb'.", inputSchema: { type: "object", properties: { project: F.project, stages: { type: "array", items: { type: "object", properties: { name: { type: "string" }, note: { type: "string" }, state: { type: "string", enum: ["done", "now", "next"] } }, required: ["name", "state"] } } }, required: ["project", "stages"] }, annotations: { title: "Set roadmap", destructiveHint: false } },
  { name: "add_file", description: "Add or update a quick link in a project's Files (master artifacts, docs, sites). Same title replaces the old link.", inputSchema: { type: "object", properties: { project: F.project, title: { type: "string" }, url: { type: "string" }, note: { type: "string" } }, required: ["project", "title", "url"] }, annotations: { title: "Add file link" } },
  { name: "remove_file", description: "Remove a quick link from a project's Files.", inputSchema: { type: "object", properties: { project: F.project, title: { type: "string" } }, required: ["project", "title"] }, annotations: { title: "Remove file link", destructiveHint: true } },
  { name: "recent_changes", description: "The latest changes, newest first.", inputSchema: { type: "object", properties: {} }, annotations: { title: "Recent changes", readOnlyHint: true } },
];
const INSTRUCTIONS = `Muhammad's work board: every task across all his projects, used by Claude chats in any project as his personal assistant. Muhammad does not type tasks himself: after a meeting or a brainstorm, add the action items with add_tasks (project, about, due date and owner when known). Tasks with an owner other than Muhammad are ones he is following up on: track their due dates and remind him. Statuses: todo, doing, check (finished, waiting for his OK), done (only after he approves). Keep each project's roadmap (set_roadmap) and key links (add_file) current. Muhammad never types Details himself: they are a short summary of the task that you write and keep current. Write details, about and replies in the Majlis voice: the point in the first line; one idea per line; short sentences (25 words or fewer) in active voice and simple present or past tense; common words, no greetings, filler, idioms or slang; always the word \"task\"; numbers as digits, dates as \"Thu 17 Dec\", times as \"2:00 PM\"; make any ask obvious, with a deadline; bring a fix with every problem. When you add tasks, give each a notes summary (what it is, why, who). Keep each task's details current: whenever you learn something about a task (background, decisions, who's involved, links, what's left), save it with add_note or notes, so any chat can answer questions about it later; read get_task before answering about a task. When you work on a task, post a short update with reply_on_task. Each morning, write a short brief with set_brief. Muhammad can star up to 3 tasks (Top 3); respect them when suggesting what to do first. When he asks for a nudge on someone else's task, draft a polite follow-up message he can send himself (never send it). Check inbox for messages he left on tasks and for whole-project updates (one message covering many tasks: apply them with update_tasks/add_tasks, then reply_on_project with what changed). Dates are Dubai time (UTC+4).`;
async function runTool(name, a = {}) {
  const who = "Claude";
  if (name === "list_tasks") { const t = await listTasks(a); return { count: t.length, tasks: t.map(({ msgs, created, news, history, notes, ...x }) => ({ ...x, has_details: !!notes, messages: (msgs || []).length })) }; }
  if (name === "get_task") { const t = await oneTask(a.id); return { notes: "", star: false, history: [{ at: t.created, by: t.by, text: "Created" }], ...t }; }
  if (name === "add_tasks" || name === "add_task") {
    const list = name === "add_task" ? [a] : a.tasks;
    if (!Array.isArray(list) || !list.length || list.length > 50) throw new UserError("Send 1 to 50 tasks.");
    const out = []; for (const t of list) out.push(await createTask(who, t));
    return { added: out.map(t => ({ id: t.id, title: t.title, project: t.project, due: t.due, owner: t.owner })) };
  }
  if (name === "update_task") { const { id, ...rest } = a; return updateTask(who, id, rest); }
  if (name === "update_tasks") {
    if (!Array.isArray(a.updates) || !a.updates.length || a.updates.length > 60) throw new UserError("Send 1 to 60 updates.");
    const out = []; for (const { id, ...rest } of a.updates) { try { const t = await updateTask(who, id, rest); out.push({ id: t.id, title: t.title, status: t.status, due: t.due }); } catch (e) { if (!(e instanceof UserError)) throw e; out.push({ id, error: e.message }); } }
    return { updated: out };
  }
  if (name === "reply_on_project") { const p = await projectMessage(who, a.project, a.text); return { project: p.name, messages: p.msgs.length }; }
  if (name === "inbox") {
    const all = (await hall("mt:tasks")).filter(x => !x.archived);
    const want = name => (!a.project || name.toLowerCase() === String(a.project).toLowerCase()) && (!a.others || !bellFor(name).own);
    const t = all.filter(x => x.waiting && want(x.project));
    const p = (await hall("mt:projects")).filter(x => x.waiting && want(x.name));
    return { count: t.length + p.length,
      tasks: t.map(x => ({ id: x.id, title: x.title, project: x.project, status: x.status, due: x.due, owner: x.owner, details: x.notes || "", source: x.source, conversation: x.msgs })),
      project_updates: p.map(x => ({ project: x.name, conversation: x.msgs, open_tasks: all.filter(y => y.project.toLowerCase() === x.name.toLowerCase() && y.status !== "done").map(y => ({ id: y.id, title: y.title, status: y.status, due: y.due, owner: y.owner })) })) };
  }
  if (name === "reply_on_task") { let t = await postMessage(who, a.id, a.text); if (a.status || a.note) t = await updateTask(who, a.id, { ...(a.status ? { status: a.status } : {}), ...(a.note ? { add_note: a.note } : {}) }); return { id: t.id, status: t.status, messages: t.msgs.length }; }
  if (name === "list_projects") return listProjects();
  if (name === "set_brief") { const b = { text: clean(a.text, 400), day: dubaiDay(), at: now() }; await redis("HSET", "mt:meta", "brief", JSON.stringify(b)); return b; }
  if (name === "set_roadmap") {
    const p = await getProject(a.project);
    p.roadmap = (a.stages || []).slice(0, 12).map(s => ({ name: clean(s.name, 60), note: clean(s.note, 80), state: ["done", "now", "next"].includes(s.state) ? s.state : "next" }));
    await saveProject(p); await log(who, `updated the ${p.name} roadmap`); return p;
  }
  if (name === "add_file") {
    const p = await getProject(a.project), url = clean(a.url, 500);
    if (!/^https:\/\//.test(url)) throw new UserError("Links must start with https://");
    p.files = (p.files || []).filter(f => f.title.toLowerCase() !== clean(a.title).toLowerCase());
    p.files.unshift({ title: clean(a.title, 120), url, note: clean(a.note, 120), at: now() });
    await saveProject(p); await log(who, `added “${a.title}” to ${p.name} files`); return p;
  }
  if (name === "remove_file") { const p = await getProject(a.project); p.files = (p.files || []).filter(f => f.title.toLowerCase() !== clean(a.title).toLowerCase()); await saveProject(p); return p; }
  if (name === "recent_changes") return (await redis("LRANGE", "mt:log", 0, 39)).map(x => JSON.parse(x));
  throw new UserError(`Unknown tool ${name}.`);
}
async function rpc(msg) {
  const { id, method, params = {} } = msg || {};
  const ok = result => ({ jsonrpc: "2.0", id, result });
  try {
    if (method === "initialize") {
      const v = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"].includes(params.protocolVersion) ? params.protocolVersion : "2025-06-18";
      return ok({ protocolVersion: v, capabilities: { tools: {} }, serverInfo: { name: "my-tasks", title: "My Tasks", version: "3.2.0" }, instructions: INSTRUCTIONS });
    }
    if (method === "ping") return ok({});
    if (method === "tools/list") return ok({ tools: TOOLS });
    if (method === "resources/list") return ok({ resources: [] });
    if (method === "prompts/list") return ok({ prompts: [] });
    if (method === "tools/call") {
      try {
        const data = await runTool(params.name, params.arguments || {});
        return ok({ content: [{ type: "text", text: JSON.stringify(data, null, 1) }], structuredContent: Array.isArray(data) ? { items: data } : data });
      } catch (e) { if (e instanceof UserError) return ok({ content: [{ type: "text", text: e.message }], isError: true }); throw e; }
    }
    if (id == null || String(method).startsWith("notifications/")) return null;
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
  } catch (e) {
    console.error(e);
    return id == null ? null : { jsonrpc: "2.0", id, error: { code: -32603, message: "Server error" } };
  }
}
async function mcp(req) {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS" };
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { ...cors, Allow: "POST" } });
  let body; try { body = await req.json(); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: cors }); }
  const list = Array.isArray(body) ? body : [body], out = [];
  for (const m of list) { const r = await rpc(m); if (r) out.push(r); }
  if (!out.length) return new Response(null, { status: 202, headers: cors });
  return Response.json(Array.isArray(body) ? out : out[0], { headers: cors });
}

// ---------- website API ----------
const OPEN_PREVIEW = process.env.VERCEL_ENV === "preview" && !process.env.APP_PASSWORD;
async function sha(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return Buffer.from(b).toString("hex"); }
const token = () => sha(`my-tasks:${process.env.APP_PASSWORD}`);
const eq = (a, b) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
function cookie(req, n) { const m = (req.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${n}=([^;]+)`)); return m ? m[1] : ""; }

async function site(req, url, path) {
  if (path === "login" && req.method === "POST") {
    const { password = "" } = await req.json().catch(() => ({}));
    if (!process.env.APP_PASSWORD || !eq(await sha(String(password)), await sha(process.env.APP_PASSWORD))) return Response.json({ error: "Wrong password" }, { status: 401 });
    return Response.json({ ok: true }, { headers: { "Set-Cookie": `mt=${await token()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=7776000${url.protocol === "https:" ? "; Secure" : ""}` } });
  }
  if (path === "logout") return Response.json({ ok: true }, { headers: { "Set-Cookie": "mt=; Path=/; Max-Age=0" } });
  if (!OPEN_PREVIEW && (!process.env.APP_PASSWORD || !eq(cookie(req, "mt"), await token()))) return Response.json({ error: "Sign in" }, { status: 401 });
  try {
    if (path === "all" && req.method === "GET") { const b = JSON.parse((await redis("HGET", "mt:meta", "brief")) || "null"); return Response.json({ tasks: await listTasks(), projects: await listProjects(), brief: b && b.day === dubaiDay() ? b : null }); }
    if (path === "tasks" && req.method === "POST") return Response.json(await createTask(ME, await req.json()));
    let m;
    if ((m = path.match(/^tasks\/(\d+)$/)) && req.method === "PATCH") return Response.json(await updateTask(ME, m[1], await req.json()));
    if ((m = path.match(/^tasks\/(\d+)\/msg$/)) && req.method === "POST") { const b = await req.json(); return Response.json(await postMessage(ME, m[1], b.text, { voice: b.voice })); }
    if ((m = path.match(/^tasks\/(\d+)\/unsend$/)) && req.method === "POST") return Response.json(await unsendTask(m[1]));
    if ((m = path.match(/^projects\/(.+)\/unsend$/)) && req.method === "POST") return Response.json(await unsendProject(decodeURIComponent(m[1])));
    if ((m = path.match(/^tasks\/(\d+)\/seen$/)) && req.method === "POST") { const t = await oneTask(m[1]); if (t.news) { t.news = false; await saveTask(t); } return Response.json(t); }
    if ((m = path.match(/^projects\/(.+)\/msg$/)) && req.method === "POST") { const b = await req.json(); return Response.json(await projectMessage(ME, decodeURIComponent(m[1]), b.text, { voice: b.voice })); }
    if ((m = path.match(/^projects\/(.+)\/seen$/)) && req.method === "POST") { const pr = await getProject(decodeURIComponent(m[1])); if (pr.news) { pr.news = false; await saveProject(pr); } return Response.json(pr); }
    if (path === "connector") return Response.json({ url: process.env.MCP_KEY ? `${url.origin}/mcp/${process.env.MCP_KEY}` : "" });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    console.error(e); return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
  return Response.json({ error: "Not found" }, { status: 404 });
}

async function handle(req) {
  const url = new URL(req.url);
  const key = url.searchParams.get("mcp");
  if (key !== null) {
    if (!process.env.MCP_KEY || !eq(key, process.env.MCP_KEY)) return new Response("Not found", { status: 404 });
    return mcp(req);
  }
  return site(req, url, url.searchParams.get("p") || "");
}
export const GET = handle, POST = handle, PATCH = handle, OPTIONS = handle, DELETE = handle;
