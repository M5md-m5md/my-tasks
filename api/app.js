// My Tasks: one Vercel function.
//   /x/...      the website's API (needs the login cookie)
//   /mcp/<KEY>  the Claude connector (MCP over plain HTTP)
// Data lives in Upstash Redis (added from Vercel's Storage tab).
// Settings (Vercel → Project → Settings → Environment Variables):
//   APP_PASSWORD  the password for the website
//   MCP_KEY       a long random word; it is the lock on the Claude connector
import { tasks as seedTasks, projects as seedProjects } from "./_seed.js";

const STATUSES = ["todo", "doing", "hold", "check", "done"];
const WORD = { todo: "To do", doing: "Doing", hold: "On hold", check: "Check", done: "Done" };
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
  const map = { todo: "todo", next: "todo", open: "todo", doing: "doing", running: "doing", inprogress: "doing", now: "doing", hold: "hold", onhold: "hold", paused: "hold", pause: "hold", parked: "hold", check: "check", review: "check", needsreview: "check", done: "done", complete: "done", completed: "done", finished: "done" };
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
  return { id: a.id, title: clean(a.title), about: clean(a.about), project: clean(a.project, 60) || "General", status: a.status ? normStatus(a.status) : "todo", due: normDue(a.due), owner: normOwner(a.owner), source: clean(a.source, 500), source_chat: clean(a.source_chat, 160), source_text: clean(a.source_text, 2000), notes: clean(a.notes, 6000), now: clean(a.now, 300), ask: clean(a.ask, 300), next: clean(a.next, 300), created: now(), updated: now(), by: a.by, msgs: [], waiting: false, news: false, history: [{ at: now(), by: a.by, text: "Created" }] };
}
function addHistory(t, who, text) { t.history = [...(t.history || []), { at: now(), by: who, text: clean(text, 300) }].slice(-150); }
const ORDER = { check: 0, doing: 1, todo: 2, hold: 3, done: 4 };
async function listTasks(f = {}) {
  let t = (await hall("mt:tasks")).filter(x => f.include_archived || !x.archived);
  if (f.status) { const s = normStatus(f.status); t = t.filter(x => x.status === s); }
  if (f.open_only) t = t.filter(x => x.status !== "done");
  if (f.project) t = t.filter(x => x.project.toLowerCase() === clean(f.project).toLowerCase());
  if (f.owner) { const o = normOwner(f.owner).toLowerCase(); t = t.filter(x => x.owner.toLowerCase() === o); }
  if (f.due_by) t = t.filter(x => x.due && x.due <= f.due_by && (f.status || x.status !== "hold")); // paused work is never chased
  if (f.search) { const q = clean(f.search).toLowerCase(); t = t.filter(x => `${x.title} ${x.about} ${x.project} ${x.owner} ${x.notes || ""} ${x.source_text || ""}`.toLowerCase().includes(q)); }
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
  for (const k of ["now", "ask", "next"]) { if (a[k] == null) continue; const v = clean(a[k], 300); if (v !== (t[k] || "")) { t[k] = v; said.push({ now: "updated where it is", ask: "updated your part", next: "updated what's next" }[k]); } }
  for (const k of ["title", "about", "project", "source", "source_chat", "source_text"]) {
    if (a[k] == null) continue;
    let v = clean(a[k], k === "project" ? 60 : k === "source" ? 500 : k === "source_chat" ? 160 : k === "source_text" ? 2000 : 300);
    if (k === "title" && !v) throw new UserError("Title can't be empty.");
    if (k === "project" && !v) v = "General";
    if (v !== (t[k] || "")) { t[k] = v; if (k.startsWith("source")) { if (!said.includes("saved the source")) said.push("saved the source"); } else said.push(k === "about" ? "edited what it's for" : `${k} → ${v}`); }
  }
  if (a.due != null) { const v = normDue(a.due); if (v !== t.due) { t.due = v; said.push(v ? `due ${v}` : "no due date"); } }
  if (a.owner != null) { const v = normOwner(a.owner); if (v !== t.owner) { t.owner = v; said.push(v ? `assigned to ${v}` : "assigned to you"); } }
  if (a.status != null) { const s = normStatus(a.status); if (s !== t.status) { t.status = s; if (s === "done") t.doneAt = now(); else delete t.doneAt; if (s === "hold") t.star = false; said.push(`moved to ${WORD[s]}`); } }
  if (a.notes != null) { const v = clean(a.notes, 6000); if (v !== (t.notes || "")) { t.notes = v; said.push("updated the details"); } }
  if (a.add_note != null && clean(a.add_note)) { const d = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10); t.notes = clean(`${t.notes ? t.notes + "\n" : ""}${d}: ${clean(a.add_note, 1500)}`, 6000); said.push("added to the details"); }
  if (a.star != null && !!a.star !== !!t.star) { t.star = !!a.star; said.push(t.star ? "added to Top 3" : "removed from Top 3"); }
  if (a.archived != null && !!a.archived !== !!t.archived) { t.archived = !!a.archived; said.push(t.archived ? "removed" : "restored"); }
  if (!said.length) return t;
  t.updated = now(); t.by = who;
  if (said.length) addHistory(t, who, said.join(", "));
  await saveTask(t); if (said.length) await log(who, `${said.join(", ")} · “${t.title}”`);
  return t;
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
  return t;
}
async function projectMessage(who, name, text, extra = {}) {
  const body = clean(text, 8000);
  if (!body) throw new UserError("Message is empty.");
  const p = await getProject(name);
  p.msgs = [...(p.msgs || []), { from: who, text: body, at: now(), ...(extra.voice ? { voice: true } : {}) }].slice(-60);
  if (who === "Claude") { p.waiting = false; p.news = true; } else { p.waiting = true; }
  await saveProject(p); await log(who, `${who === "Claude" ? "replied on" : "sent an update for"} ${p.name}`);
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
  return [...names.values()].map(p => ({ ...p, open: tasks.filter(t => t.project.toLowerCase() === p.name.toLowerCase() && t.status !== "done" && t.status !== "hold").length, on_hold: tasks.filter(t => t.project.toLowerCase() === p.name.toLowerCase() && t.status === "hold").length })).sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
}

// ---------- shared questions (the team asks, Muhammad answers, answers go to the master) ----------
// Stored in Redis hash mt:questions (id -> JSON). Statuses: open, discussing, answered, saved (= saved in master).
const QSTATUS = ["open", "discussing", "answered", "saved"];
const QWORD = { open: "Open", discussing: "Discussing", answered: "Answered", saved: "Saved in master" };
const MASTER_URL = process.env.MASTER_URL || "https://majlis-ai-plan.vercel.app";
function normQStatus(s) {
  const v = clean(s).toLowerCase().replace(/[\s_-]+/g, "");
  const map = { open: "open", new: "open", todo: "open", discussing: "discussing", discuss: "discussing", brainstorm: "discussing", answered: "answered", answer: "answered", saved: "saved", savedinmaster: "saved", inmaster: "saved", filed: "saved" };
  if (!(v in map)) throw new UserError(`Unknown question status "${s}". Use: ${QSTATUS.join(", ")}.`);
  return map[v];
}
const saveQ = q => redis("HSET", "mt:questions", q.id, JSON.stringify(q));
async function oneQ(id) {
  const v = await redis("HGET", "mt:questions", Number(id));
  if (!v) throw new UserError(`No question with number ${id}.`);
  return JSON.parse(v);
}
async function allQ() { const flat = (await redis("HGETALL", "mt:questions")) || []; const out = []; for (let i = 1; i < flat.length; i += 2) out.push(JSON.parse(flat[i])); return out.filter(q => !q.archived).sort((a, b) => a.id - b.id); }
// rough "same question?" check: share of meaningful words in common
const STOP = new Set("the a an and or but if then than that this these those what which who whom whose when where why how is are was were be been being do does did can could should would will shall may might must have has had of in on at to for from by with about into over under as it its we our us you your they their them he she his her i me my not no yes any all each every some more most other such only own same so too very just also there here out up down off again once per via vs etc please let lets get got make made need needs want".split(" "));
const words = s => new Set(String(s || "").toLowerCase().replace(/[^a-z0-9\u0600-\u06ff\s]/g, " ").split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)).map(w => w.replace(/(ing|ed|es|s)$/, "")));
function overlap(a, b) { if (!a.size || !b.size) return 0; let n = 0; for (const w of a) if (b.has(w)) n++; return n < 3 ? 0 : n / Math.min(a.size, b.size); }
function similarQ(text, list, skipId) {
  const w = words(text);
  return list.filter(q => q.id !== skipId).map(q => [q, overlap(w, words(`${q.text} ${q.answer || ""}`))]).filter(x => x[1] >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([q, s]) => ({ number: q.id, question: q.text, status: QWORD[q.status], answer: q.answer || "", master_link: q.master_link || "", match: Math.round(s * 100) + "%" }));
}
let masterCache = { at: 0, parts: [] };
async function masterParts() {
  if (Date.now() - masterCache.at < 30 * 60e3 && masterCache.parts.length) return masterCache.parts;
  try {
    const r = await fetch(MASTER_URL, { signal: AbortSignal.timeout(4000) });
    const html = await r.text();
    const parts = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").split(/<\/(?:p|li|h[1-6]|div|tr|section|summary|details)>/i)
      .map(s => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim()).filter(s => s.length > 40);
    masterCache = { at: Date.now(), parts };
  } catch (e) { console.error("master fetch", e.message); }
  return masterCache.parts;
}
async function inMaster(text) {
  const w = words(text), parts = await masterParts();
  return parts.map(p => [p, overlap(w, words(p))]).filter(x => x[1] >= 0.6).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p, s]) => ({ text: p.slice(0, 400), match: Math.round(s * 100) + "%", where: MASTER_URL }));
}
async function addQuestion(who, a, allowed, names) {
  const text = clean(a.question || a.text, 2000);
  if (!text) throw new UserError("Write the question in `question`.");
  const project = clean(a.project, 60) || "Majlis";
  if (allowed && !allowed.includes(project.toLowerCase())) throw new UserError(`You can ask questions in: ${(names || allowed).join(", ")}.`);
  const list = await allQ();
  const same = similarQ(text, list.filter(q => q.project.toLowerCase() === project.toLowerCase()));
  const master = await inMaster(text);
  const q = { id: Number(await redis("INCR", "mt:qseq")), project, text, context: clean(a.context, 2000), topic: clean(a.topic, 60), asked_by: who, asked_at: now(), status: "open", answer: "", answered_at: "", master_section: "", master_link: "", updated: now(), history: [{ at: now(), by: who, text: "Asked" }] };
  if (same.length || master.length) q.maybe_answered = { questions: same, master };
  await saveQ(q); await log(who, `asked Q${q.id} in ${project}`);
  return { number: q.id, project, status: QWORD.open, ...(same.length ? { similar_questions: same, tip: "A similar question already exists. Read its answer first." } : {}), ...(master.length ? { maybe_in_master: master } : {}) };
}
async function updateQuestion(who, id, a) {
  const q = await oneQ(id), said = [];
  if (a.question != null && clean(a.question)) { const v = clean(a.question, 2000); if (v !== q.text) { q.text = v; said.push("edited the question"); } }
  if (a.answer != null) { const v = clean(a.answer, 6000); if (v !== q.answer) { q.answer = v; q.answered_at = v ? now() : ""; said.push(v ? "answered" : "cleared the answer"); if (v && a.status == null && q.status !== "saved") a.status = "answered"; } }
  if (a.note != null && clean(a.note)) { q.notes = clean(`${q.notes ? q.notes + "\n" : ""}${dubaiDay()}: ${clean(a.note, 1500)}`, 6000); said.push("added a note"); }
  if (a.master_section != null) { q.master_section = clean(a.master_section, 120); }
  if (a.master_link != null) { q.master_link = clean(a.master_link, 500); }
  if (a.status != null) { const s = normQStatus(a.status); if (s !== q.status) { if (s === "saved" && !q.answer) throw new UserError("Answer the question before saving it in the master."); q.status = s; said.push(`moved to ${QWORD[s]}`); } }
  if (a.archived != null && !!a.archived !== !!q.archived) { q.archived = !!a.archived; said.push(q.archived ? "removed" : "restored"); }
  if (!said.length && a.master_section == null && a.master_link == null) return q;
  q.updated = now(); q.history = [...(q.history || []), { at: now(), by: who, text: said.join(", ") || "updated the master link" }].slice(-60);
  await saveQ(q); await log(who, `${said.join(", ") || "updated"} · Q${q.id}`);
  return q;
}
const qOut = (q, full) => ({ number: q.id, project: q.project, question: q.text, ...(q.context ? { context: q.context } : {}), ...(q.topic ? { topic: q.topic } : {}), asked_by: q.asked_by, asked_on: q.asked_at.slice(0, 10), status: QWORD[q.status], answer: q.answer || "", ...(q.master_section ? { saved_in: q.master_section } : {}), ...(q.master_link ? { master_link: q.master_link } : {}), ...(full ? { notes: q.notes || "", maybe_answered: q.maybe_answered || null, history: q.history } : {}) });
async function listQuestions(a = {}, allowed) {
  let q = await allQ();
  if (allowed) q = q.filter(x => allowed.includes(x.project.toLowerCase()));
  if (a.project) q = q.filter(x => x.project.toLowerCase() === clean(a.project).toLowerCase());
  if (a.status) { const s = String(a.status).split(",").map(normQStatus); q = q.filter(x => s.includes(x.status)); }
  if (a.asked_by) q = q.filter(x => x.asked_by.toLowerCase() === clean(a.asked_by).toLowerCase());
  if (a.since) q = q.filter(x => x.updated >= clean(a.since));
  if (a.search) { const s = clean(a.search).toLowerCase(); q = q.filter(x => `${x.text} ${x.context} ${x.answer}`.toLowerCase().includes(s)); }
  const counts = Object.fromEntries(QSTATUS.map(s => [QWORD[s], q.filter(x => x.status === s).length]));
  return { count: q.length, counts, questions: q.map(x => qOut(x)) };
}

// ---------- team keys (Salem, Abey…): a key that only reaches questions in shared projects ----------
// Redis hash mt:team: name(lowercase) -> { name, hash, projects[], created, off }. Only the hash of a key is kept.
async function teamList() { const flat = (await redis("HGETALL", "mt:team")) || []; const out = []; for (let i = 1; i < flat.length; i += 2) out.push(JSON.parse(flat[i])); return out.sort((a, b) => a.name.localeCompare(b.name)); }
async function teamByKey(key) {
  if (!key || key.length < 20) return null;
  const h = await sha(`team:${key}`);
  return (await teamList()).find(m => !m.off && eq(m.hash, h)) || null;
}
async function makeTeamKey(name, projects) {
  name = clean(name, 30).replace(/[^\p{L}\p{N} .'-]/gu, "");
  if (!name) throw new UserError("Write the person's name.");
  if (name.toLowerCase() === ME.toLowerCase()) throw new UserError("You already have the full key.");
  const proj = (Array.isArray(projects) ? projects : String(projects || "Majlis").split(",")).map(p => clean(p, 60)).filter(Boolean);
  const key = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, "0")).join("");
  const m = { name, hash: await sha(`team:${key}`), projects: proj.length ? proj : ["Majlis"], created: now(), off: false };
  await redis("HSET", "mt:team", name.toLowerCase(), JSON.stringify(m)); await log(ME, `made a question key for ${name}`);
  return { ...m, key };
}
async function setTeamOff(name, off) {
  const v = await redis("HGET", "mt:team", clean(name, 30).toLowerCase());
  if (!v) throw new UserError(`No key for ${name}.`);
  const m = { ...JSON.parse(v), off: !!off }; await redis("HSET", "mt:team", m.name.toLowerCase(), JSON.stringify(m));
  await log(ME, `${off ? "switched off" : "switched back on"} ${m.name}'s question key`); return m;
}
const teamPublic = m => ({ name: m.name, projects: m.projects, created: m.created, off: !!m.off });

// ---------- Claude connector (MCP) ----------
const F = {
  title: { type: "string" }, about: { type: "string", description: "WHAT IT IS: a few plain words saying what the task is about (e.g. 'Check our website hosting account is clean and safe.'). Shown first on the task card." },
  project: { type: "string", description: "Project name, e.g. Majlis, WPS 2026, Personal. Use the same spelling as list_projects." },
  status: { type: "string", enum: STATUSES, description: "todo, doing, hold (On hold: paused on purpose, off his open list until reopened), check (finished, waiting for his OK), done" }, due: { type: "string", description: "YYYY-MM-DD" },
  owner: { type: "string", description: "Who does it. Leave empty for Muhammad himself; a name (Salem, Abey…) means it's assigned to someone else and Muhammad is following up." },
  source: { type: "string", description: "SOURCE LINK: the https link to the chat or thread where this task came from (e.g. the claude.ai chat or project thread URL). Kept for Claude only; the task card shows no link." },
  source_chat: { type: "string", description: "SOURCE CHAT: where this task came from, in plain words, always naming the Claude project when there is one (e.g. 'A chat in the Claude project Majlis (AI Assistant), thread: Fix Safari export button', 'A Claude chat, not in a project: Plan the WPS deck', 'Meeting with Salem, Sun 20 Dec'). Shown as plain text on the task; no links." },
  source_text: { type: "string", description: "SOURCE WORDS: the exact words that started this task, quoted as Muhammad (or the meeting) said them: his prompt, message or the meeting line. Copy, don't summarise; trim to the part about this task. Shown in the task's Source section." },
  notes: { type: "string", description: "The task's details, kept current, in the Majlis voice (point first, one idea per line, short active sentences, dates as 'Thu 17 Dec'): what it is, the background, decisions, people involved, links, what's left. Replaces the whole text; to add one dated line use add_note instead." },
  now: { type: "string", description: "WHERE IT IS, one short line in the Majlis voice, plain words a non-technical person understands (e.g. 'Audit done. Cleanup done.'). Shown first on the task card. Keep it current." },
  ask: { type: "string", description: "YOUR PART: the exact thing Muhammad must check, decide or do, one short line with a deadline if any (e.g. 'Decide if the old database keys can stay as they are.'). Empty string when nothing is needed from him." },
  next: { type: "string", description: "WHAT'S NEXT: who does what next, and when (e.g. 'Claude closes the task once you answer.')." },
  star: { type: "boolean", description: "Top 3: Muhammad's most important tasks, pinned on top of My Work. Max 3 open starred tasks." },
  add_note: { type: "string", description: "Append one line to the task's details; the site adds the date, so don't start with one (e.g. 'Salem confirmed the 8 Jan date')." },
};
const Q_COMMON = [
  { name: "add_question", description: "Ask Muhammad a question about a shared project (Majlis by default). Put one question per call, self-contained, with context: what you are building and why you need the answer. The reply says if a similar question was already asked or may already be answered in the master plan; read that first.", inputSchema: { type: "object", properties: { question: { type: "string" }, context: { type: "string", description: "Why you ask, what it blocks, options you see" }, topic: { type: "string", description: "Short area, e.g. AI, mobile app, servers, billing" }, project: { type: "string", description: "Shared project name; default Majlis" } }, required: ["question"] }, annotations: { title: "Ask a question" } },
  { name: "list_questions", description: "Questions and their answers. Filter by project, status (open, discussing, answered, saved; comma-separated for several), asked_by, search words, or since (ISO time: changed since then). Answered and Saved in master ones carry the final answer.", inputSchema: { type: "object", properties: { project: { type: "string" }, status: { type: "string" }, asked_by: { type: "string" }, search: { type: "string" }, since: { type: "string" } } }, annotations: { title: "List questions", readOnlyHint: true } },
  { name: "get_question", description: "One question in full: context, answer, notes, where it is saved in the master, history, and any similar question or master text found when it was asked.", inputSchema: { type: "object", properties: { number: { type: "number" } }, required: ["number"] }, annotations: { title: "Get question", readOnlyHint: true } },
];
const TEAM_TOOLS = [...Q_COMMON, { name: "list_projects", description: "The projects shared with you, with how many questions are open and answered.", inputSchema: { type: "object", properties: {} }, annotations: { title: "Shared projects", readOnlyHint: true } }];
const teamInstructions = m => `My Tasks · shared questions. You are connected as ${m.name}. You can ask Muhammad questions about these shared projects: ${m.projects.join(", ")}, and read every answer. Use it whenever ${m.name} needs a decision or a fact only Muhammad can give. Before asking, search list_questions for an existing answer, and check the master plan (${MASTER_URL}). Ask one clear question per add_question call, with context: what is being built, what the answer unblocks, and the options you see. Write in plain, short sentences. Answered questions are final; questions marked Saved in master are also written into the master plan, which stays the single source of truth. To pick up new answers, call list_questions with status answered,saved and since = the last time you checked.`;
const TOOLS = [
  { name: "list_tasks", description: "List tasks. Statuses: todo, doing, hold (On hold: paused), check (finished, waiting for Muhammad's OK), done. open_only leaves out done tasks but keeps On hold ones, so a paused task is still found when it comes up again; due_by leaves On hold ones out. Empty owner = Muhammad's own; a name = assigned to someone else. Sorted by due date.", inputSchema: { type: "object", properties: { status: F.status, project: F.project, owner: F.owner, open_only: { type: "boolean" }, due_by: { type: "string", description: "YYYY-MM-DD: only tasks due on or before" }, search: { type: "string" } } }, annotations: { title: "List tasks", readOnlyHint: true } },
  { name: "get_task", description: "One task with its full conversation between Muhammad and Claude.", inputSchema: { type: "object", properties: { id: { type: "number" } }, required: ["id"] }, annotations: { title: "Get task", readOnlyHint: true } },
  { name: "add_tasks", description: "Add one or more tasks (e.g. everything that came out of a meeting). Search first to avoid duplicates. Always set project, about, now, next (and ask when Muhammad must act), the source fields (source_text = the exact words that started it, source_chat = the chat or meeting name, source = the link) and, when known, due and owner.", inputSchema: { type: "object", properties: { tasks: { type: "array", items: { type: "object", properties: F, required: ["title"] } } }, required: ["tasks"] }, annotations: { title: "Add tasks" } },
  { name: "update_task", description: "Change a task: title, about, project, status, due, owner, source, archived, and the card lines now / ask / next (keep these 3 current every time the task moves). Send only what changes. When work is finished but Muhammad hasn't approved it, use status check, not done.", inputSchema: { type: "object", properties: { id: { type: "number" }, ...F, archived: { type: "boolean" } }, required: ["id"] }, annotations: { title: "Update task", destructiveHint: false } },
  { name: "update_tasks", description: "Change many tasks in one go (e.g. after Muhammad gives a whole-project update). Each item takes id plus only the fields that change.", inputSchema: { type: "object", properties: { updates: { type: "array", items: { type: "object", properties: { id: { type: "number" }, ...F, archived: { type: "boolean" } }, required: ["id"] } } }, required: ["updates"] }, annotations: { title: "Update many tasks", destructiveHint: false } },
  { name: "inbox", description: "Everything waiting for Claude: tasks where Muhammad wrote on a task (answer with reply_on_task), and project updates where he wrote one message about a whole project (apply it across the project's tasks with update_tasks / add_tasks, then answer with reply_on_project). Each Claude project checks its own notes: pass project (one My Tasks project name, or several separated by commas) to see only those, which also marks them as having their own postman. Pass others: true to see only notes from projects with no postman of their own (one that hasn't checked in for 3 hours counts as none).", inputSchema: { type: "object", properties: { project: { type: "string", description: "My Tasks project name(s) this chat looks after, comma-separated" }, others: { type: "boolean", description: "Only notes from projects without their own postman" } } }, annotations: { title: "Inbox", readOnlyHint: true } },
  { name: "reply_on_task", description: "Post Claude's answer or an update in a task's conversation (Muhammad sees it on the website). Optionally change status in the same step. Also pass now / ask / next when they change (update_task). Always pass note: one short line for the task's Details (what changed or was decided), because Muhammad reads Details, not the whole chat. The site adds the date, so never start a note with a date. Write text in the Majlis voice: first line is the point (e.g. 'Done ✅', 'On track', 'Need your answer'), then one idea per line, max 5 lines, short active sentences, numbers as digits, dates as 'Thu 17 Dec'. Put links on their own last line as 'Link: <url>'; the site shows them as a short button.", inputSchema: { type: "object", properties: { id: { type: "number" }, text: { type: "string" }, status: F.status, now: F.now, ask: F.ask, next: F.next, note: { type: "string", description: "One line added to the task's Details" } }, required: ["id", "text"] }, annotations: { title: "Reply on task" } },
  { name: "reply_on_project", description: "Post Claude's answer on a project's update thread (Muhammad sees it on the project page), e.g. a short list of what you changed.", inputSchema: { type: "object", properties: { project: F.project, text: { type: "string" } }, required: ["project", "text"] }, annotations: { title: "Reply on project" } },
  { name: "set_brief", description: "Write today's short morning brief shown at the top of My Work (1-2 plain sentences: what's due, what's late, who to chase, what to start with). It shows for the current Dubai day only.", inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] }, annotations: { title: "Set morning brief" } },
  { name: "list_projects", description: "Projects with their roadmap, files, number of open tasks (open) and paused tasks (on_hold).", inputSchema: { type: "object", properties: {} }, annotations: { title: "List projects", readOnlyHint: true } },
  { name: "set_roadmap", description: "Replace a project's roadmap. Stages in order; state done, now or next; note is a short date or detail like 'Jan to end Feb'.", inputSchema: { type: "object", properties: { project: F.project, stages: { type: "array", items: { type: "object", properties: { name: { type: "string" }, note: { type: "string" }, state: { type: "string", enum: ["done", "now", "next"] } }, required: ["name", "state"] } } }, required: ["project", "stages"] }, annotations: { title: "Set roadmap", destructiveHint: false } },
  { name: "add_file", description: "Add or update a quick link in a project's Files (master artifacts, docs, sites). Same title replaces the old link.", inputSchema: { type: "object", properties: { project: F.project, title: { type: "string" }, url: { type: "string" }, note: { type: "string" } }, required: ["project", "title", "url"] }, annotations: { title: "Add file link" } },
  { name: "remove_file", description: "Remove a quick link from a project's Files.", inputSchema: { type: "object", properties: { project: F.project, title: { type: "string" } }, required: ["project", "title"] }, annotations: { title: "Remove file link", destructiveHint: true } },
  { name: "recent_changes", description: "The latest changes, newest first.", inputSchema: { type: "object", properties: {} }, annotations: { title: "Recent changes", readOnlyHint: true } },
  ...Q_COMMON,
  { name: "answer_question", description: "Write Muhammad's answer to a team question, in his words, made clear and short in the Majlis voice. Status becomes answered unless you pass status discussing (still being brainstormed; use note for where the thinking is). Answer only what he decided; never invent an answer.", inputSchema: { type: "object", properties: { number: { type: "number" }, answer: { type: "string" }, status: { type: "string", enum: ["discussing", "answered"] }, note: { type: "string", description: "One private line for the question's notes (e.g. 'Brainstormed 3 options, leaning to B')" } }, required: ["number"] }, annotations: { title: "Answer question" } },
  { name: "mark_saved", description: "After an answered question is written into the master plan: mark it Saved in master, with the master section (e.g. 'Overview · Open questions') and a link. The team then sees where it lives.", inputSchema: { type: "object", properties: { number: { type: "number" }, master_section: { type: "string" }, master_link: { type: "string" } }, required: ["number", "master_section"] }, annotations: { title: "Mark saved in master" } },
  { name: "update_question", description: "Fix a question: edit its wording, change status (open, discussing, answered, saved), add a note, or remove it (archived true, e.g. a duplicate). Send only what changes.", inputSchema: { type: "object", properties: { number: { type: "number" }, question: { type: "string" }, status: { type: "string", enum: QSTATUS }, note: { type: "string" }, archived: { type: "boolean" } }, required: ["number"] }, annotations: { title: "Update question", destructiveHint: false } },
];
const INSTRUCTIONS = `Muhammad's work board: every task across all his projects, used by Claude chats in any project as his personal assistant. Muhammad does not type tasks himself: after a meeting or a brainstorm, add the action items with add_tasks (project, about, due date and owner when known). Tasks with an owner other than Muhammad are ones he is following up on: track their due dates and remind him. Statuses: todo, doing, hold (On hold), check (finished, waiting for his OK), done (only after he approves). When work is paused, set status hold, say in now why and until when, clear the old due date, clear ask unless he must still decide something, and don't chase it; when it starts again, set it back to todo or doing. Keep each project's roadmap (set_roadmap) and key links (add_file) current. Muhammad is not technical. Every task card must answer at a glance: where it is (now), what he must check or decide (ask), what happens next (next). Use plain words: no variable names, IDs, deploy codes or jargon; say what it means for him. Every task records where it came from: always set source_text (the exact words that started it), source_chat (the Claude project and chat name, or the meeting) and source (the link, when you have one). Muhammad opens the Source section of a task to see this. Muhammad never types Details himself: they are a short summary of the task that you write and keep current. Write details, about and replies in the Majlis voice: the point in the first line; one idea per line; short sentences (25 words or fewer) in active voice and simple present or past tense; common words, no greetings, filler, idioms or slang; always the word \"task\"; numbers as digits, dates as \"Thu 17 Dec\", times as \"2:00 PM\"; make any ask obvious, with a deadline; bring a fix with every problem. When you add tasks, give each a notes summary (what it is, why, who). Keep each task's details current: whenever you learn something about a task (background, decisions, who's involved, links, what's left), save it with add_note or notes, so any chat can answer questions about it later; read get_task before answering about a task. When you work on a task, post a short update with reply_on_task. Each morning, write a short brief with set_brief. Muhammad can star up to 3 tasks (Top 3); respect them when suggesting what to do first. When he asks for a nudge on someone else's task, draft a polite follow-up message he can send himself (never send it). Check inbox for messages he left on tasks and for whole-project updates (one message covering many tasks: apply them with update_tasks/add_tasks, then reply_on_project with what changed). Dates are Dubai time (UTC+4).`;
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
    const lc = x => String(x || "").trim().toLowerCase();
    const mine = String(a.project || "").split(",").map(lc).filter(Boolean);
    // postman register: a project counts as "covered" when its own chat checked the inbox in the last 3 hours
    if (mine.length) await redis("HSET", "mt:postmen", ...mine.flatMap(n => [n, now()]));
    let covered = new Set();
    if (a.others) { const reg = await redis("HGETALL", "mt:postmen") || []; for (let i = 0; i < reg.length; i += 2) if (Date.now() - Date.parse(reg[i + 1]) < 3 * 3600e3) covered.add(reg[i]); }
    const want = name => (!mine.length || mine.includes(lc(name))) && !(a.others && covered.has(lc(name)));
    const t = all.filter(x => x.waiting && want(x.project));
    const p = (await hall("mt:projects")).filter(x => x.waiting && want(x.name));
    return { count: t.length + p.length,
      tasks: t.map(x => ({ id: x.id, title: x.title, project: x.project, status: x.status, due: x.due, owner: x.owner, details: x.notes || "", source: x.source, source_chat: x.source_chat || "", source_text: x.source_text || "", conversation: x.msgs })),
      project_updates: p.map(x => ({ project: x.name, conversation: x.msgs, open_tasks: all.filter(y => y.project.toLowerCase() === x.name.toLowerCase() && y.status !== "done").map(y => ({ id: y.id, title: y.title, status: y.status, due: y.due, owner: y.owner })) })) };
  }
  if (name === "reply_on_task") { let t = await postMessage(who, a.id, a.text); if (a.status || a.note || a.now != null || a.ask != null || a.next != null) t = await updateTask(who, a.id, { ...(a.status ? { status: a.status } : {}), ...(a.note ? { add_note: a.note } : {}), ...(a.now != null ? { now: a.now } : {}), ...(a.ask != null ? { ask: a.ask } : {}), ...(a.next != null ? { next: a.next } : {}) }); return { id: t.id, status: t.status, messages: t.msgs.length }; }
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
  if (name === "add_question") return addQuestion(ME, a);
  if (name === "list_questions") return listQuestions(a);
  if (name === "get_question") return qOut(await oneQ(a.number ?? a.id), true);
  if (name === "answer_question") { const q = await updateQuestion(who, a.number, { ...(a.answer != null ? { answer: a.answer } : {}), ...(a.status ? { status: a.status } : {}), ...(a.note ? { note: a.note } : {}) }); return qOut(q); }
  if (name === "mark_saved") { const q = await updateQuestion(who, a.number, { status: "saved", master_section: a.master_section, master_link: a.master_link || "" }); return qOut(q); }
  if (name === "update_question") { const { number, ...rest } = a; return qOut(await updateQuestion(who, number, rest)); }
  if (name === "recent_changes") return (await redis("LRANGE", "mt:log", 0, 39)).map(x => JSON.parse(x));
  throw new UserError(`Unknown tool ${name}.`);
}
async function runTeamTool(m, name, a = {}) {
  const allowed = m.projects.map(p => p.toLowerCase());
  const mineQ = async id => { const q = await oneQ(id); if (!allowed.includes(q.project.toLowerCase()) || q.archived) throw new UserError(`No question with number ${id}.`); return q; };
  if (name === "add_question") return addQuestion(m.name, { ...a, project: a.project || m.projects[0] }, allowed, m.projects);
  if (name === "list_questions") return listQuestions(a, allowed);
  if (name === "get_question") { const q = await mineQ(a.number ?? a.id); const { notes, ...rest } = qOut(q, true); return rest; }
  if (name === "list_projects") { const all = await allQ(); return m.projects.map(p => { const q = all.filter(x => x.project.toLowerCase() === p.toLowerCase()); return { name: p, ...Object.fromEntries(QSTATUS.map(s => [QWORD[s], q.filter(x => x.status === s).length])) }; }); }
  throw new UserError(`${name} isn't available with a team key.`);
}
async function rpc(msg, team) {
  const { id, method, params = {} } = msg || {};
  const ok = result => ({ jsonrpc: "2.0", id, result });
  try {
    if (method === "initialize") {
      const v = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"].includes(params.protocolVersion) ? params.protocolVersion : "2025-06-18";
      return ok({ protocolVersion: v, capabilities: { tools: {} }, serverInfo: { name: "my-tasks", title: team ? "My Tasks · questions" : "My Tasks", version: "3.3.0" }, instructions: team ? teamInstructions(team) : INSTRUCTIONS });
    }
    if (method === "ping") return ok({});
    if (method === "tools/list") return ok({ tools: team ? TEAM_TOOLS : TOOLS });
    if (method === "resources/list") return ok({ resources: [] });
    if (method === "prompts/list") return ok({ prompts: [] });
    if (method === "tools/call") {
      try {
        const data = team ? await runTeamTool(team, params.name, params.arguments || {}) : await runTool(params.name, params.arguments || {});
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
async function mcp(req, team) {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS" };
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { ...cors, Allow: "POST" } });
  let body; try { body = await req.json(); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: cors }); }
  const list = Array.isArray(body) ? body : [body], out = [];
  for (const m of list) { const r = await rpc(m, team); if (r) out.push(r); }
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
    if (path === "all" && req.method === "GET") { const b = JSON.parse((await redis("HGET", "mt:meta", "brief")) || "null"); return Response.json({ tasks: await listTasks(), projects: await listProjects(), questions: await allQ(), team: (await teamList()).map(teamPublic), brief: b && b.day === dubaiDay() ? b : null }); }
    if (path === "tasks" && req.method === "POST") return Response.json(await createTask(ME, await req.json()));
    let m;
    if ((m = path.match(/^tasks\/(\d+)$/)) && req.method === "PATCH") return Response.json(await updateTask(ME, m[1], await req.json()));
    if ((m = path.match(/^tasks\/(\d+)\/msg$/)) && req.method === "POST") { const b = await req.json(); return Response.json(await postMessage(ME, m[1], b.text, { voice: b.voice })); }
    if ((m = path.match(/^tasks\/(\d+)\/unsend$/)) && req.method === "POST") return Response.json(await unsendTask(m[1]));
    if ((m = path.match(/^projects\/(.+)\/unsend$/)) && req.method === "POST") return Response.json(await unsendProject(decodeURIComponent(m[1])));
    if ((m = path.match(/^tasks\/(\d+)\/seen$/)) && req.method === "POST") { const t = await oneTask(m[1]); if (t.news) { t.news = false; await saveTask(t); } return Response.json(t); }
    if ((m = path.match(/^projects\/(.+)\/msg$/)) && req.method === "POST") { const b = await req.json(); return Response.json(await projectMessage(ME, decodeURIComponent(m[1]), b.text, { voice: b.voice })); }
    if ((m = path.match(/^projects\/(.+)\/seen$/)) && req.method === "POST") { const pr = await getProject(decodeURIComponent(m[1])); if (pr.news) { pr.news = false; await saveProject(pr); } return Response.json(pr); }
    if ((m = path.match(/^questions\/(\d+)$/)) && req.method === "PATCH") return Response.json(await updateQuestion(ME, m[1], await req.json()));
    if (path === "questions" && req.method === "POST") { const b = await req.json(); const r = await addQuestion(ME, b); return Response.json(await oneQ(r.number)); }
    if (path === "team" && req.method === "GET") return Response.json({ team: (await teamList()).map(teamPublic), base: `${url.origin}/mcp/` });
    if (path === "team" && req.method === "POST") { const b = await req.json(); const r = await makeTeamKey(b.name, b.projects); return Response.json({ ...teamPublic(r), key: r.key, url: `${url.origin}/mcp/${r.key}` }); }
    if ((m = path.match(/^team\/(.+)$/)) && req.method === "PATCH") { const b = await req.json(); return Response.json(teamPublic(await setTeamOff(decodeURIComponent(m[1]), b.off))); }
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
    if (process.env.MCP_KEY && eq(key, process.env.MCP_KEY)) return mcp(req);
    const m = await teamByKey(key);
    if (!m) return new Response("Not found", { status: 404 });
    return mcp(req, m);
  }
  return site(req, url, url.searchParams.get("p") || "");
}
export const GET = handle, POST = handle, PATCH = handle, OPTIONS = handle, DELETE = handle;
