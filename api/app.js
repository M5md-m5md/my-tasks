// My Tasks: one Vercel function.
//   /x/...      the website's API (needs the login cookie)
//   /mcp/<KEY>  the Claude connector (MCP over plain HTTP)
// Data lives in Upstash Redis (added from Vercel's Storage tab).
// Settings (Vercel → Project → Settings → Environment Variables):
//   APP_PASSWORD  the password for the website
//   MCP_KEY       a long random word; it is the lock on the Claude connector
import { tasks as seedTasks, projects as seedProjects } from "./_seed.js";
import { findSame } from "./_same.js";
import { findRelated } from "./_related.js";
import { lock, unlock, readAll, writeAll } from "./_backup.js";
import { leadsKit, leadTool, leadCall, LEAD_TOOLS, LEAD_HOW, LEAD_OLD_CHATS } from "./_leads.js";
import { stepsKit, stepCall, stepHow, STEP_TOOLS, STEP_HOW } from "./_steps.js";
import { trashKit, goneMark, TRASH_TOOL } from "./_trash.js";
import { talkKit, TALK_TOOLS } from "./_talk.js";
import { picturesKit } from "./_pictures.js";

const STATUSES = ["todo", "doing", "hold", "check", "done"];
const WORD = { todo: "To do", doing: "Doing", hold: "On hold", check: "Check", done: "Done" };
const ME = "Muhammad";
const NOBODY = "Nobody yet"; // stored as the owner of a task that has no person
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
    if (op === "GET") return h.has("v") && (h.get("exp") || Infinity) > Date.now() ? h.get("v") : null;
    if (op === "RENAME") { mem.set(a[0], h); mem.delete(key); return "OK"; }
    if (op === "HDEL") { h.delete(String(a[0])); return 1; }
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
  return key === "mt:projects" ? out.filter(p => !isOldName(p)) : out.map(nowIn);
}
// ---------- renamed and archived projects ----------
// A project keeps its old names in `was`. Everything that was saved under an old name (tasks, businesses, questions, codes, keys) and
// everything that still asks for it (a Claude chat, an open page) is read as the new name, right here. So a rename changes 1 record.
// `away` on a project = archived: canSeeProject says no to everyone, which hides its tasks, businesses, questions and Trash too.
let oldNames = new Map(), awayNames = new Set(); // read again at the start of every request
async function readNames() {
  const all = (await redis("HGETALL", "mt:projects")) || [], next = new Map(), away = new Set();
  for (let i = 1; i < all.length; i += 2) { const p = JSON.parse(all[i]); if (p.away) away.add(p.name.toLowerCase()); if (p.was) for (const n of [...p.was, p.name]) next.set(n.toLowerCase(), p.name); }
  oldNames = next; awayNames = away;
}
const nowName = n => oldNames.get(String(n || "").trim().toLowerCase()) || n;
const isOldName = p => { const n = oldNames.get(p.name.toLowerCase()); return !!n && n.toLowerCase() !== p.name.toLowerCase(); };
const isAway = name => awayNames.has(String(name || "").toLowerCase());
const nowNames = v => Array.isArray(v) ? v.map(nowName) : typeof v !== "string" ? v : nowName(v) !== v || !v.includes(",") ? nowName(v) : v.split(",").map(x => nowName(x.trim())).join(",");
// Any record or request that names projects: project, projects, saw, and the lists inside a request
function nowIn(x) {
  if (!oldNames.size || !x || typeof x !== "object") return x;
  for (const k of ["project", "projects", "saw", "share"]) if (x[k]) x[k] = nowNames(x[k]);
  for (const k of ["tasks", "updates"]) if (Array.isArray(x[k])) x[k].forEach(nowIn);
  return x;
}
async function oneTask(id) {
  await ensureSeed();
  const v = await redis("HGET", "mt:tasks", Number(id));
  if (!v) throw new UserError(`No task with id ${id}.`);
  return nowIn(JSON.parse(v));
}
async function getProject(name) {
  await ensureSeed(); name = nowName(clean(name, 60));
  const v = await redis("HGET", "mt:projects", clean(name, 60).toLowerCase());
  return v ? JSON.parse(v) : { name: clean(name, 60), roadmap: [], files: [] };
}
async function log(who, what) {
  await redis("LPUSH", "mt:log", JSON.stringify({ at: now(), who, what }));
  await redis("LTRIM", "mt:log", 0, 299);
}

// ---------- who sees and changes what ----------
// Tasks are stored from Muhammad's side: owner "" is Muhammad, a name is a colleague, NOBODY is unassigned.
// Several people on one task are stored as "Abey, Pheba"; Muhammad is then written by name ("Muhammad, Abey").
// A project belongs to its lead (Muhammad unless `lead` is set) and is private until people are added to `members`.
// There are no new private lists (his choice, 28 Dec 2026): every task lives in a project. A list that a colleague already had, a project
// they lead, stays theirs alone while it holds tasks. It takes no new ones.
const same = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
const leadOf = p => p.lead || ME;
const canSeeProject = (who, p) => !p.away && (same(leadOf(p), who) || (p.members || []).some(m => same(m, who)));
const ownerName = t => t.owner || ME, giverName = t => t.giver || ME, makerName = t => t.maker || ME;
const splitNames = s => String(s || "").split(/\s*(?:[,;&]|\band\b)\s*/i).filter(Boolean);
const owners = t => t.owner === NOBODY ? [] : splitNames(ownerName(t));
const owns = (t, who) => owners(t).some(n => same(n, who));
async function projectMap() { return new Map((await hall("mt:projects")).map(p => [p.name.toLowerCase(), p])); }
const peopleOf = p => [leadOf(p), ...(p.members || [])];
const metaOf = (map, name) => map.get(String(name).toLowerCase()) || { name };
const canSeeTask = (who, t, map) => canSeeProject(who, metaOf(map, t.project));
// WHO MAY DO WHAT, in this 1 place (public/team.js has the same rules for the buttons). His choice on 28 Dec 2026, "for now":
// everyone in a project adds, edits and reassigns every task in it. Only the maker removes a task or moves it to another project,
// also after someone else has it. Muhammad may do both in his projects.
const canEditTask = canSeeTask;
const canRemoveTask = (who, t) => who === ME || same(makerName(t), who);
async function seeTask(who, id) {
  const t = await oneTask(id);
  if (!canSeeTask(who, t, await projectMap())) throw new UserError(`No task with id ${id}.`);
  return t;
}
// Muhammad's chat with Claude and "your part" (ask) live on the task itself; a colleague's live in t.per[name], so each person's stay private.
const mineOf = (t, who) => who === ME ? t : ((t.per = t.per || {})[who] = t.per[who] || { msgs: [], waiting: false, news: false, ask: "" });
// One task the way `who` sees it: their own tasks have owner "". Details and Source of tasks Muhammad made stay with him.
function viewTask(t, who) {
  const { per, was, wasDone, rday, nextId, linkBy, tell, star, twin, dupOf, before, notDup, gone, ...x } = t; // star = the old Top 3
  x.giver = giverName(t); x.maker = makerName(t);
  x.steps = t.steps || []; x.after = t.after || 0; x.repeat = t.repeat || ""; x.link = t.link || ""; x.priority = t.priority || "medium"; // older tasks lack these, and Undo needs a value to go back to
  if (who === ME) return { ...x, ...(tell ? { tell } : {}), ...(twin ? { twin } : {}) };
  const own = (per || {})[who] || {};
  Object.assign(x, { owner: same(ownerName(t), who) ? "" : ownerName(t), msgs: own.msgs || [], waiting: !!own.waiting, news: !!own.news, ask: own.ask || "" });
  if (!same(linkBy || ME, who)) x.link = ""; // a link Muhammad's side added stays with him
  if (same(x.maker, who)) return x;
  x.source = x.source_chat = x.source_text = "";
  if (x.maker === ME) x.notes = "";
  x.history = (t.history || []).map(h => ({ ...h, text: h.text.split(", ").filter(y => !y.startsWith("project →")).join(", ") })).filter(h => h.text);
  return x;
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
// A task has 1 deadline, the due date. A deadline written at the end of "your part" ("… By Fri 18 Dec.") moves into it, so the two can't disagree.
// On someone else's open task, that date is only for Muhammad's own step, so it stays in the words.
const ASK_BY = /[\s,(]*\bby\s+(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s+)?(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+(\d{4}))?\)?[.!]?\s*$/i;
function askDate(ask) {
  const m = String(ask || "").match(ASK_BY); if (!m) return null;
  const mon = "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(m[2].toLowerCase()) / 3, year = new Date(Date.now() + 4 * 3600e3).getUTCFullYear();
  const [day] = (m[3] ? [Number(m[3])] : [year - 1, year, year + 1]).map(y => new Date(Date.UTC(y, mon, Number(m[1]), 12))).sort((a, b) => Math.abs(a - Date.now()) - Math.abs(b - Date.now())); // no year: the nearest one
  if (day.getUTCDate() !== Number(m[1])) return null;
  const rest = ask.slice(0, m.index).trim();
  return rest ? { due: day.toISOString().slice(0, 10), ask: /[.!?]$/.test(rest) ? rest : rest + "." } : null;
}
function oneDate(a, t = {}) {
  const owner = a.owner != null ? normOwner(a.owner) : t.owner || "", status = a.status != null ? normStatus(a.status) : t.status, d = a.ask != null && !(a.repeat || t.repeat) && (owns({ owner }, ME) || status === "check") ? askDate(a.ask) : null;
  if (!d) return a;
  if (a.due && normDue(a.due) !== d.due) throw new UserError(`ask says ${d.due} but due says ${a.due}. A task has 1 deadline: put it in due and leave the date out of ask.`);
  return { ...a, ...d };
}
const normOne = s => { const v = clean(s, 40); return !v || same(v, "me") || same(v, ME) ? ME : v; };
// "" = Muhammad alone, NOBODY, one name, or several names joined with ", "
function normOwner(s) {
  if (/^(nobody( yet)?|unassigned|no one)$/i.test(clean(s))) return NOBODY;
  const l = splitNames(clean(s, 400)).map(normOne).filter((n, i, all) => all.findIndex(x => same(x, n)) === i);
  if (l.length > 10) throw new UserError("A task can have up to 10 people.");
  return !l.length || (l.length === 1 && l[0] === ME) ? "" : l.join(", ");
}
const normLink = s => { const v = clean(s, 500); if (v && !/^https:\/\/[^\s"<>]+$/.test(v)) throw new UserError("The link must start with https://"); return v; };
function blankTask(a) {
  return { id: a.id, title: clean(a.title), about: clean(a.about), project: clean(a.project, 60) || "General", status: a.status ? normStatus(a.status) : "todo", due: normDue(a.due), owner: normOwner(a.owner), link: normLink(a.link), linkBy: a.maker || ME, source: clean(a.source, 500), source_chat: clean(a.source_chat, 160), source_text: clean(a.source_text, 2000), notes: clean(a.notes, 6000), now: clean(a.now, 300), ask: clean(a.ask, 300), next: clean(a.next, 300), created: now(), updated: now(), by: a.by, msgs: [], waiting: false, news: false, history: [{ at: now(), by: a.by, text: "Created" }], giver: a.giver || ME, maker: a.maker || ME, steps: normSteps(a.steps), after: 0, repeat: normRepeat(a.repeat), priority: normPriority(a.priority ?? (a.star ? "high" : "")) };
}
// The date Claude suggests for a task with no date. It is never the due date: the site shows it, and only his tap makes it one.
function normPlan(a) { const due = normDue(a.suggest_due); return due ? { due, why: clean(a.suggest_why, 160) } : null; }
const needsPlan = t => !t.due && !t.archived && !["done", "hold"].includes(t.status) && (owns(t, ME) || t.status === "check") && !(t.plan && t.plan.due >= dubaiDay());
// High, medium or low. Medium is the normal one, so it is stored as "" and the site shows no label for it.
function normPriority(v) {
  const s = clean(v, 20).toLowerCase(), map = { "": "", medium: "", normal: "", high: "high", urgent: "high", low: "low" };
  if (!(s in map)) throw new UserError(`Priority must be high, medium or low, got "${v}".`);
  return map[s];
}
// The order a person dragged their tasks into, one per day, today and later. Days that are over drop out.
// The answer also has day and ids of today, for pages that were open before there was more than one day.
async function dayOrder(who) {
  let o = null; try { o = JSON.parse(await redis("HGET", "mt:order", who) || "null"); } catch (e) {}
  const now = dubaiDay(), all = o && o.days ? o.days : o && o.day ? { [o.day]: o.ids } : {}, days = Object.fromEntries(Object.entries(all).filter(([d]) => d >= now));
  return { day: days[now] ? now : "", ids: days[now] || [], days };
}
async function setOrder(who, a) {
  const day = normDue(a.day), ids = [...new Set((Array.isArray(a.ids) ? a.ids : []).map(Number).filter(n => n > 0))].slice(0, 200);
  if (!day) throw new UserError("Say which day this order is for.");
  const { days } = await dayOrder(who); if (day >= dubaiDay()) days[day] = ids;
  await redis("HSET", "mt:order", who, JSON.stringify({ days })); return { day, ids, days };
}
// The view each person's pages open on, on a laptop
const VIEWS = { plv: ["list", "board"], lay: ["list", "board", "week"], gby: ["date", "status", "person"] };
async function myPrefs(who) {
  let p = {}; try { p = JSON.parse(await redis("HGET", "mt:prefs", who) || "{}") || {}; } catch (e) {}
  if (p.fold && oldNames.size) p.fold = Object.fromEntries(Object.entries(p.fold).map(([k, v]) => { const n = [...oldNames.keys()].find(o => k.toLowerCase().startsWith(`p:${o}:`)); return [n ? `p:${nowName(n)}${k.slice(2 + n.length)}` : k, v]; }));
  return p;
}
async function setPrefs(who, a) {
  const p = await myPrefs(who);
  for (const k in VIEWS) if (a && k in a) { if (!a[k]) delete p[k]; else if (VIEWS[k].includes(a[k])) p[k] = a[k]; else throw new UserError("That view does not exist."); }
  // Headings that are closed (1) or open (0) and don't start that way. The page sends the whole list (public/more.js)
  if (a && a.fold !== undefined) {
    if (!a.fold || typeof a.fold !== "object" || Array.isArray(a.fold)) throw new UserError("That is not a list of headings.");
    p.fold = Object.fromEntries(Object.entries(a.fold).slice(-400).map(([k, v]) => [clean(k, 160), v ? 1 : 0]));
  }
  await redis("HSET", "mt:prefs", who, JSON.stringify(p)); return p;
}
const REPEATS = ["", "day", "week", "month"];
function normRepeat(v) {
  const s = clean(v, 20).toLowerCase(), map = { none: "", never: "", daily: "day", weekly: "week", monthly: "month" }, r = s in map ? map[s] : s;
  if (!REPEATS.includes(r)) throw new UserError(`Repeat must be day, week, month or empty, got "${v}".`);
  return r;
}
const normSteps = v => (Array.isArray(v) ? v : []).map(x => typeof x === "string" ? { t: clean(x, 200), done: false } : { t: clean(x && x.t, 200), done: !!(x && x.done) }).filter(x => x.t).slice(0, 40);
// When a step was ticked, for the day's score. The time is set here, never taken from outside; a step that stays ticked keeps its time.
const stampSteps = (next, old) => next.map(s => { if (!s.done) return s; const was = old.find(o => o.t === s.t && o.done); return was ? (was.at ? { ...s, at: was.at } : s) : { ...s, at: now() }; });
// The next date of a repeating task, always after today. Monthly tasks keep their day (31 Jan, 28 Feb, 31 Mar).
function nextDue(due, repeat, rday) {
  const today = dubaiDay(), d = new Date((due || today) + "T12:00:00Z"), day = rday || d.getUTCDate(), out = () => d.toISOString().slice(0, 10);
  do {
    if (repeat === "day") d.setUTCDate(d.getUTCDate() + 1);
    else if (repeat === "week") d.setUTCDate(d.getUTCDate() + 7);
    else { const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 2, 0)).getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(Math.min(day, last)); }
  } while (out() <= today);
  return out();
}
// "Waits for": same project, and never in a circle
async function normAfter(t, v, who, map) {
  const id = Number(v) || 0; if (!id) return 0;
  const b = await oneTask(id);
  if (id === t.id) throw new UserError("A task can't wait for itself.");
  if (b.archived || !canSeeTask(who, b, map) || !same(b.project, t.project)) throw new UserError("A task can only wait for another task in the same project.");
  for (let x = b, n = 0; x && x.after && n < 50; n++) { if (x.after === t.id) throw new UserError(`“${b.title}” already waits for this task.`); x = await oneTask(x.after).catch(() => null); }
  return id;
}
function addHistory(t, who, text) { t.history = [...(t.history || []), { at: now(), by: who, text: clean(text, 300) }].slice(-150); }
const ORDER = { check: 0, doing: 1, todo: 2, hold: 3, done: 4 };
async function listTasks(f = {}, who = ME) {
  const map = await projectMap();
  let t = (await hall("mt:tasks")).filter(x => (f.include_archived || !x.archived) && canSeeTask(who, x, map)).map(x => viewTask(x, who));
  if (f.status) { const s = normStatus(f.status); t = t.filter(x => x.status === s); }
  if (f.open_only) t = t.filter(x => x.status !== "done");
  if (f.project) t = t.filter(x => x.project.toLowerCase() === clean(f.project).toLowerCase());
  if (f.owner) { const n = normOwner(/^me$/i.test(f.owner) ? who : f.owner), want = owners({ owner: n }); t = t.filter(x => n === NOBODY ? x.owner === NOBODY : want.every(w => owns({ owner: x.owner || who }, w))); }
  if (f.due_by) t = t.filter(x => x.due && x.due <= f.due_by && (f.status || x.status !== "hold")); // paused work is never chased
  if (f.search) { const q = clean(f.search).toLowerCase(); t = t.filter(x => `${x.title} ${x.about} ${x.project} ${x.owner} ${x.notes || ""} ${x.source_text || ""}`.toLowerCase().includes(q)); }
  return t.sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999") || ORDER[a.status] - ORDER[b.status] || b.updated.localeCompare(a.updated));
}
// person = whose board this is (Muhammad or a colleague); by = who did it (the person, or "Claude" on Muhammad's side)
// No task twice: every new one is compared with all tasks this person may know about, in every project and status, also done
// and removed ones. A match is refused with a SameError. Two ways past it: "Add anyway" on the website (force), or a Claude
// that says in `different` how the work differs; Muhammad then sees both and taps Merge or Keep both.
class SameError extends UserError { constructor(t) { super(`This task is already on My Tasks: “${t.title}”.`); this.same = { id: t.id, title: t.title, project: t.project, status: t.archived ? "removed" : t.status, due: t.due || "", done_on: t.status === "done" ? String(t.doneAt || t.updated).slice(0, 10) : "" }; } }
async function alreadyThere(person, a, map) {
  const known = (await hall("mt:tasks")).filter(t => canSeeTask(person, t, map) && (!t.archived || person === ME || same(makerName(t), person)));
  const open = known.filter(t => !t.archived), names = [...map.values()].filter(p => canSeeProject(person, p)).map(p => p.name);
  const t = findSame(a, open, names); if (t) return t;
  const gone = findSame(a, known.filter(t => t.archived), names); if (!gone || !gone.dupOf) return gone;
  let k = gone; for (let i = 0; k && k.dupOf && k.archived && i < 20; i++) k = known.find(x => x.id === k.dupOf); // a merged task leads to the one that was kept
  return k || gone;
}
// One new task at a time, so 2 chats that add the same task in the same second can't both get in
async function oneAtATime(run) {
  let got = false; for (let i = 0; i < 60 && !got; i++) { got = await redis("SET", "mt:adding", "1", "NX", "EX", 10); if (!got) await new Promise(r => setTimeout(r, 100)); }
  if (!got) throw new UserError("My Tasks is busy. Try again in a moment.");
  try { return await run(); } finally { await redis("DEL", "mt:adding"); }
}
const createTask = (person, a, by = person, how = {}) => oneAtATime(() => makeTask(person, a, by, how));
async function makeTask(person, a, by, { force, different }) {
  if (!clean(a.title)) throw new UserError("A task needs a title.");
  if (person === ME) a = oneDate(a);
  const map = await projectMap(), project = await placeFor(person, a.project, map), owner = await placeOwner(person, a.owner, project);
  const twin = force ? null : await alreadyThere(person, a, map), why = clean(different, 300);
  if (twin && why.length < 10) throw new SameError(twin);
  const t = blankTask({ ...a, ...(person === ME ? {} : { ask: "" }), owner, project, giver: person, maker: person, id: await redis("INCR", "mt:seq"), by });
  if (person !== ME && a.ask) mineOf(t, person).ask = clean(a.ask);
  if (t.repeat === "month" && t.due) t.rday = Number(t.due.slice(8));
  if (a.after) t.after = await normAfter(t, a.after, person, map);
  if (a.suggest_due) t.plan = normPlan(a);
  if (twin && !twin.archived && canSeeTask(ME, t, map)) t.twin = { id: twin.id, why, by: "add" };
  await saveTask(t); await logTask(by, `added “${t.title}”`, t);
  return viewTask(t, person);
}
const PLAN_HOW = "These tasks have no date. For each one, call update_task with suggest_due (YYYY-MM-DD, a working day, Mon to Fri) and suggest_why (1 short sentence). Muhammad taps OK or picks another day. Never put your own guess in due.";
// Tasks from a Claude chat. A repeat is not added; the answer names the task that is there and what to do with it.
async function addMany(person, list, by) {
  const added = [], not_added = [], no_date = [];
  for (const { different, force, ...a } of list) {
    try { const t = await createTask(person, a, by, { different }); added.push({ id: t.id, title: t.title, project: t.project, due: t.due, owner: t.owner }); if (person === ME && needsPlan(t)) no_date.push(t.id); }
    catch (e) { if (!(e instanceof SameError)) throw e; const s = e.same;
      const todo = s.status === "done" ? `This work was finished on ${s.done_on}. If it is needed again, reopen that task: update_task with id ${s.id}, status todo, a new due, and fresh now, ask and next. If it was only mentioned and is still finished, do nothing.`
        : s.status === "removed" ? `This task was removed. If it is needed again, bring it back: update_task with id ${s.id}, archived false, status todo, a new due, and fresh now, ask and next. If not, do nothing.`
        : `Don't add it. Put the news on that task: update_task with id ${s.id}${s.status === "hold" ? ". It is On hold: set status todo if the work starts again" : ""}.`;
      not_added.push({ title: clean(a.title), same_as: s, what_to_do: `${todo} Only if it is truly different work, send it again with different: 1 sentence on how it differs. Muhammad then checks both. For regular work, use repeat on 1 task.` }); }
  }
  return { added, ...(not_added.length ? { not_added } : {}), ...(no_date.length ? { no_date: { ids: no_date, what_to_do: PLAN_HOW } } : {}) };
}
// Two tasks that look alike: Muhammad taps Merge (the older one stays, with everything from both) or Keep both. No Claude tool can do either.
async function mergeTask(id) {
  const t = await seeTask(ME, id), k = t.twin && await oneTask(t.twin.id).catch(() => null), day = dubaiDay();
  if (!k || k.archived || t.archived) throw new UserError("There is nothing to merge here any more.");
  if (t.tell && t.tell.state !== "sent") throw new UserError("A Slack message is waiting on this task. Cancel it first.");
  const before = { kept: JSON.stringify(k), twin: t.twin, moved: [] }, near = same(k.project, t.project), map = await projectMap(), late = k.status === "done";
  if (late || k.status === "hold" || (k.status === "todo" && ["doing", "check"].includes(t.status))) { k.status = t.status; if (t.status !== "done") delete k.doneAt; }
  if (late || k.owner === NOBODY) { k.owner = t.owner; k.giver = giverName(t); }
  k.due = late ? t.due : t.due || k.due; k.ask = t.ask || (late ? "" : k.ask); if (t.priority === "high") k.priority = "high"; k.repeat = k.repeat || t.repeat;
  for (const f of ["now", "next"]) if (near && t[f]) k[f] = t[f]; else if (late) k[f] = "";
  if (!k.link && t.link) { k.link = t.link; k.linkBy = t.linkBy; }
  k.steps = [...(k.steps || []), ...(t.steps || []).filter(s => !(k.steps || []).some(x => same(x.t, s.t)))].slice(0, 40);
  if (makerName(k) === ME) k.notes = clean(`${k.notes ? k.notes + "\n" : ""}${day}: Merged with “${t.title}”.${t.notes ? "\n" + t.notes : ""}`, 6000);
  const talk = (a, b) => [...(a || []), ...(b || [])].sort((x, y) => String(x.at).localeCompare(String(y.at)));
  k.msgs = talk(k.msgs, t.msgs); k.waiting = !!(k.waiting || t.waiting); k.news = !!(k.news || t.news);
  for (const n in t.per || {}) if (canSeeTask(n, k, map)) { const a = mineOf(k, n), b = t.per[n]; a.msgs = talk(a.msgs, b.msgs); a.waiting = !!(a.waiting || b.waiting); a.news = !!(a.news || b.news); a.ask = a.ask || b.ask || ""; }
  if (k.after === t.id) k.after = 0;
  if (near) for (const x of await hall("mt:tasks")) if (x.after === t.id && x.id !== k.id && k.after !== x.id) { x.after = k.id; before.moved.push(x.id); await saveTask(x); }
  k.updated = t.updated = now(); k.by = t.by = ME; addHistory(k, ME, `merged with “${t.title}”`); addHistory(t, ME, `merged into “${k.title}”`);
  delete t.twin; Object.assign(t, { archived: true, dupOf: k.id, before });
  await saveTask(k); await saveTask(t); await log(ME, `merged “${t.title}” into “${k.title}”`); return { kept: viewTask(k, ME), gone: t.id };
}
async function unmergeTask(id) {
  const t = await seeTask(ME, id), b = t.before; if (!t.archived || !b) throw new UserError("This merge can't be undone.");
  const k = JSON.parse(b.kept); await saveTask(k);
  for (const x of b.moved) { const y = await oneTask(x).catch(() => null); if (y && y.after === k.id) { y.after = t.id; await saveTask(y); } }
  t.twin = b.twin; t.archived = false; delete t.before; delete t.dupOf; addHistory(t, ME, "undid the merge"); await saveTask(t); return { kept: viewTask(k, ME), task: viewTask(t, ME) };
}
async function keepApart(id, back) {
  const t = await seeTask(ME, id);
  if (back) { t.twin = { ...back, id: Number(back.id) }; t.notDup = (t.notDup || []).filter(x => x !== t.twin.id); }
  else if (t.twin) { t.notDup = [...new Set([...(t.notDup || []), t.twin.id])]; delete t.twin; addHistory(t, ME, "kept as a separate task"); }
  await saveTask(t); return viewTask(t, ME);
}
// The nightly check: Claude reads the open tasks and points out pairs that mean the same in different words
async function suggestMerge(a) {
  const x = await seeTask(ME, a.id), y = await seeTask(ME, a.same_as), [k, t] = x.id < y.id ? [x, y] : [y, x], why = clean(a.why, 300);
  if (k.id === t.id || k.archived || t.archived) throw new UserError("Name 2 different tasks that are both on the board.");
  if (t.status === "done") throw new UserError("The newer task is already done, so there is nothing to merge.");
  if (why.length < 10) throw new UserError("Say in 1 sentence why they are the same.");
  if ((t.notDup || []).includes(k.id) || (k.notDup || []).includes(t.id)) return { suggested: false, note: "Muhammad already said these 2 are different. Don't suggest them again." };
  if (t.twin) return { suggested: false, note: "This task already waits for his choice." };
  t.twin = { id: k.id, why, by: "check" }; await saveTask(t); return { suggested: true, keep: k.id, merge: t.id };
}
// Changes on private lists stay out of the shared log
async function logTask(who, what, t) { if (leadOf(await getProject(t.project)) === ME) await log(who, what); }
async function placeFor(person, name, map) {
  const n = nowName(clean(name, 60)), p = map.get(n.toLowerCase()); if (p && p.away && same(leadOf(p), person)) throw new UserError(awayText(p.name));
  if (person === ME) { if (p && !canSeeProject(ME, p)) throw new UserError(`${p.name} is a private list.`); return p ? p.name : n || "General"; }
  if (p && canSeeProject(person, p) && !same(leadOf(p), person)) return p.name;
  const shared = [...map.values()].filter(x => canSeeProject(person, x) && !same(leadOf(x), person)).map(x => x.name);
  if (!shared.length) throw new UserError("No project is shared with you yet. Ask Muhammad to share one, then add the task there.");
  throw new UserError(`${n && !p ? `${n} isn't shared with you. ` : ""}Every task lives in a project, and everyone in it sees the task. Pick 1: ${shared.join(", ")}.`);
}
async function placeOwner(person, owner, project) {
  if (person === ME) { const v = normOwner(owner), team = v && v !== NOBODY ? await teamList() : []; return team.length ? splitNames(v).map(n => (team.find(x => same(x.name, n)) || { name: n }).name).join(", ") : v; }
  const v = normOwner(splitNames(clean(owner, 400)).map(n => /^me$/i.test(n) ? person : n).join(", ") || person), p = await getProject(project);
  if (v !== NOBODY && same(v, person)) return person;
  if (project && v !== NOBODY && owns({ owner: v }, ME) && !canSeeProject(ME, p)) throw new UserError("Your own list is private, so its tasks are only yours.");
  if (!v || v === NOBODY) return v;
  return splitNames(v).map(n => {
    if (n === ME || same(n, person)) return n === ME ? ME : person;
    const m = (p.members || []).find(x => same(x, n)); if (!m) throw new UserError(`${n} isn't in ${project}.`); return m;
  }).join(", ");
}
// A task given to someone new starts with them. If it was waiting for an OK, it leaves the approvals and goes back to To do.
// The old "your part" and next step are kept in the Details. His "your part" goes there only when the Details are private to him.
function handOver(t, before, a, person) {
  const had = owners({ owner: before }), fresh = owners(t).filter(n => !had.some(h => same(h, n)) && !same(n, person) && !same(n, giverName(t)));
  if (a.status != null || t.status === "done" || t.status === "hold" || !(fresh.length || t.owner === NOBODY)) return;
  const review = t.status === "check", away = person === ME && !owns(t, ME); if (!review && !away) return;
  const names = owners(t), who = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0], old = [];
  if (a.ask == null && t.ask) { if (makerName(t) === ME) old.push(`Your part was: ${t.ask}`); t.ask = ""; }
  if (review) {
    t.status = "todo";
    if (a.now == null) { if (t.now) old.push(`It was: ${t.now}`); t.now = who ? `With ${who}. Not started yet.` : "Nobody has this task yet."; }
    if (a.next == null) { if (t.next) old.push(`Next was: ${t.next}`); t.next = who ? `${who} ${names.length > 1 ? "finish" : "finishes"} it. Then it comes back for approval.` : "Give it to a person."; }
  }
  if (old.length && a.notes == null) t.notes = clean(`${t.notes ? t.notes + "\n" : ""}${dubaiDay()}: ${who ? `Given to ${who}` : "Left unassigned"}. ${old.join(" ")}`, 6000);
}
// ---------- no old news ----------
// After a big change the site finds the other open tasks it touches and marks each one "look again" (hash mt:look, never shown to
// colleagues). The mark goes away when that task's own lines change, or when Claude says why it is still right. A mark nobody
// answered comes back in the next inbox check and in the nightly look_again. On trial in 1 project since 27 Dec 2026.
const LOOK_IN = ["majlis"], LOOK_REST = 20 * 60e3; // the inbox check leaves a fresh mark alone, because the chat that made it is still busy
const looksAt = name => LOOK_IN.some(n => same(nowName(n), name));
const LOOK_HOW = "Something changed that may make these tasks out of date. Read each one now. If its lines (now, ask, next) are old, fix them with update_task. If it is still right, call look_again with still_right: its id and why. If it is no longer needed or is the same work, ask Muhammad on that task (ask) or use suggest_merge: never remove it, mark it done or change its deadline yourself. Answer every task; the site keeps asking until you do.";
async function marks() { const flat = (await redis("HGETALL", "mt:look")) || [], out = new Map(); for (let i = 0; i < flat.length; i += 2) out.set(Number(flat[i]), JSON.parse(flat[i + 1])); return out; }
async function markRelated(t, said, ticked) {
  if (!looksAt(t.project)) return;
  const mark = await redis("HGET", "mt:look", t.id), was = mark && JSON.parse(mark), moved = ticked.length || said.some(s => /^(moved to|removed|restored)/.test(s));
  if (mark && (moved || said.some(s => /^(updated (where|your part|what's next)|title)/.test(s)))) await redis("HDEL", "mt:look", t.id);
  if (!moved && (was || t.status === "done" || !said.includes("updated where it is"))) return; // fixing a marked task is the answer, not new news
  const open = (await hall("mt:tasks")).filter(x => x.id === t.id || (!x.archived && x.status !== "done" && same(x.project, t.project) && !(was && was.id === x.id)));
  const what = clean([...ticked.map(s => `Step done: ${s}.`), ...said.filter(s => /^(moved to|removed|restored)/.test(s)).map(s => `Task ${s}.`), t.now].filter(Boolean).join(" "), 400);
  for (const { id } of findRelated(t, what, open)) await redis("HSET", "mt:look", id, JSON.stringify({ id: t.id, title: t.title, what, at: t.updated }));
}
const lookCard = (t, m) => ({ id: t.id, title: t.title, status: t.status, owner: t.owner, due: t.due, ...(t.due && t.due < dubaiDay() && t.status !== "hold" ? { late: true } : {}), now: t.now || "", ask: t.ask || "", next: t.next || "", ...(t.after ? { waits_for: t.after } : {}), last_change: t.updated, ...(m ? { look_again_because: `${m.title}: ${m.what}` } : {}) });
// Marked tasks that are still open: by = only the ones these tasks caused, rested = leave out fresh ones
async function marked({ by, project, rested } = {}) {
  const m = await marks(); if (!m.size) return [];
  return (await hall("mt:tasks")).filter(t => { const k = m.get(t.id); return k && !t.archived && !isAway(t.project) && t.status !== "done" && looksAt(t.project) && (!by || by.includes(k.id)) && (!project || project(t.project)) && (!rested || Date.now() - Date.parse(k.at) > LOOK_REST); }).map(t => lookCard(t, m.get(t.id)));
}
const withRelated = async (out, ids) => { const l = await marked({ by: ids.map(Number) }); return l.length ? { ...out, related: { what_to_do: LOOK_HOW, tasks: l } } : out; };
async function stillRight(list) {
  for (const { id, why } of list) { const t = await seeTask(ME, id); if (clean(why).length < 10) throw new UserError(`Say in 1 sentence why “${t.title}” is still right.`); await redis("HDEL", "mt:look", t.id); }
  return list.map(x => Number(x.id));
}
// Every open task of a project with its lines, for the nightly check: marked ones first, then late ones
async function lookAgain(a) {
  if (typeof a.still_right === "string") { try { a.still_right = JSON.parse(a.still_right); } catch { throw new UserError("Send still_right as a list of { id, why }."); } } // chats that reach this through an older tool send text
  const right = a.still_right ? await stillRight([].concat(a.still_right).slice(0, 60)) : null;
  if (right && !a.project) return { still_right: right };
  const p = await hisProject(a.project); if (!looksAt(p.name)) throw new UserError(`This check is on trial in Majlis only. ${p.name} doesn't have it yet.`);
  const m = await marks(), tasks = (await listTasks({ project: p.name, open_only: true })).map(t => lookCard(t, m.get(t.id))), rank = t => t.look_again_because ? 0 : t.late ? 1 : 2;
  return { ...(right ? { still_right: right } : {}), count: tasks.length, tasks: tasks.sort((x, y) => rank(x) - rank(y)), what_to_do: `Compare every task with what happened since the last check. ${LOOK_HOW} Tasks without look_again_because need an answer only when they are out of date.` };
}
async function updateTask(person, id, a, who = person) {
  const t = await seeTask(person, id), said = [], map = await projectMap();
  if (person !== ME) {
    const own = mineOf(t, person), { ask, ...rest } = a; a = rest; // this one is personal, so it needs no right to change the task
    if (ask != null) own.ask = clean(ask);
    if (ask != null) await saveTask(t);
    if (!Object.keys(a).length) return viewTask(t, person);
    const putBack = a.archived === false && t.archived && !t.dupOf && Object.keys(a).length === 1; // anyone in the project can bring a task back from the Trash
    if (!putBack && !canEditTask(person, t, map)) throw new UserError(`Only ${ownerName(t)} can change this task.`);
    if (a.archived != null && !putBack && !canRemoveTask(person, t)) throw new UserError(`Only ${makerName(t)} can remove this task.`);
    if (a.project != null && !same(a.project, t.project) && !canRemoveTask(person, t)) throw new UserError(`Only ${makerName(t)} can move this task to another project.`);
    if (same(makerName(t), ME)) for (const k of ["notes", "add_note", "source", "source_chat", "source_text"]) if (a[k] != null) throw new UserError("Muhammad made this task, so only he keeps its details. Use now and next for the update.");
  }
  else a = oneDate(a, t);
  if (a.project != null) a = { ...a, project: same(a.project, t.project) ? t.project : await placeFor(person, a.project, map) };
  if (a.project != null && !same(a.project, t.project)) t.after = 0;
  const wasDone = new Set((t.steps || []).filter(s => s.done).map(s => s.t));
  if (a.steps != null) { const v = stampSteps(normSteps(a.steps), t.steps || []); if (JSON.stringify(v) !== JSON.stringify(t.steps || [])) { t.steps = v; said.push("changed the steps"); } }
  for (const k of ["now", "ask", "next"]) { if (a[k] == null) continue; const v = clean(a[k], 300); if (v !== (t[k] || "")) { t[k] = v; said.push({ now: "updated where it is", ask: "updated your part", next: "updated what's next" }[k]); } }
  for (const k of ["title", "about", "project", "source", "source_chat", "source_text"]) {
    if (a[k] == null) continue;
    let v = clean(a[k], k === "project" ? 60 : k === "source" ? 500 : k === "source_chat" ? 160 : k === "source_text" ? 2000 : 300);
    if (k === "title" && !v) throw new UserError("Title can't be empty.");
    if (k === "project" && !v) v = "General";
    if (v !== (t[k] || "")) { t[k] = v; if (k.startsWith("source")) { if (!said.includes("saved the source")) said.push("saved the source"); } else said.push(k === "about" ? "edited what it's for" : `${k} → ${v}`); }
  }
  if (a.link != null) { const v = normLink(a.link); if (v !== (t.link || "")) { t.link = v; t.linkBy = person; said.push(v ? "added the link to the work" : "removed the link to the work"); } }
  if (a.due != null) { const v = normDue(a.due); if (v !== t.due) { t.due = v; if (t.repeat === "month" && v) t.rday = Number(v.slice(8)); said.push(v ? `due ${v}` : "no due date"); } }
  if (a.suggest_due != null) { const v = normPlan(a); if (JSON.stringify(v) !== JSON.stringify(t.plan || null)) { if (v) t.plan = v; else delete t.plan; said.push(v ? "suggested a date" : "removed the suggested date"); } }
  if (a.repeat != null) { const v = normRepeat(a.repeat); if (v !== (t.repeat || "")) { t.repeat = v; t.rday = v === "month" && t.due ? Number(t.due.slice(8)) : 0; said.push("changed the repeat"); } }
  if (a.after != null) { const v = await normAfter(t, a.after, person, map); if (v !== (t.after || 0)) { t.after = v; said.push("changed what it waits for"); } }
  if (a.owner != null) {
    const undo = t.was && a.owner !== NOBODY && same(t.was.owner || ME, clean(a.owner, 400) || person);
    const v = undo ? t.was.owner : await placeOwner(person, a.owner, t.project);
    if (v !== t.owner) {
      const before = t.owner, back = t.was && t.was.owner === v ? t.was.giver : ""; // an undo also puts back who gave it
      t.was = { owner: t.owner, giver: giverName(t) };
      if (back) t.giver = back; else if (!same(v || ME, person) && (person === ME || before === NOBODY || owns({ owner: before }, person) || same(v || ME, giverName(t)))) t.giver = person; // someone else in the project who moves it leaves the giver, who still follows up
      t.owner = v; said.push(v === NOBODY ? "left it unassigned" : `assigned to ${v || ME}`);
      handOver(t, before, a, person);
    }
  }
  if (a.status != null) { const s = normStatus(a.status); if (s !== t.status) { const from = t.status; t.status = s; if (s === "done") { t.wasStatus = from; t.doneAt = a.doneAt && a.doneAt === t.wasDone ? t.wasDone : now(); delete t.wasDone; } else { if (t.doneAt) t.wasDone = t.doneAt; delete t.doneAt; delete t.wasStatus; } // Undo puts the old finish time back
    // A finished repeating task leaves its next copy behind; taking "done" back removes that copy again
    if (s === "done" && t.repeat) t.nextId = await nextCopy(t, who);
    else if (s !== "done" && t.nextId) { const n = await oneTask(t.nextId).catch(() => null); if (n && !n.archived && n.status === "todo") { n.archived = true; await saveTask(n); } t.nextId = 0; }
    said.push(`moved to ${WORD[s]}`); } }
  if (a.notes != null) { const v = clean(a.notes, 6000); if (v !== (t.notes || "")) { t.notes = v; said.push("updated the details"); } }
  if (a.add_note != null && clean(a.add_note)) { const d = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10); t.notes = clean(`${t.notes ? t.notes + "\n" : ""}${d}: ${clean(a.add_note, 1500)}`, 6000); said.push("added to the details"); }
  if (a.priority == null && a.star != null) a = { ...a, priority: a.star ? "high" : "medium" }; // chats that still know the old Top 3
  if (a.priority != null) { const v = normPriority(a.priority); if (v !== (t.priority || "")) { t.priority = v; said.push(`priority → ${v || "medium"}`); } }
  if (a.archived != null && !!a.archived !== !!t.archived) { t.archived = !!a.archived; if (t.archived) t.gone = goneMark(who, peopleOf(metaOf(map, t.project)), same, now(), who === makerName(t) && Date.now() - Date.parse(t.created) < 120e3); // taking back what you just added tells nobody
    else { delete t.dupOf; delete t.before; delete t.gone; } said.push(t.archived ? "removed" : "restored"); }
  // An approved message that is still waiting is dropped when the task leaves that person, is done or is removed
  if (t.tell && t.tell.state !== "sent" && (t.archived || t.status === "done" || !t.tell.to.every(n => owns(t, n)))) delete t.tell;
  if (!said.length) return viewTask(t, person);
  t.updated = now(); t.by = who;
  if (said.length) addHistory(t, who, said.join(", "));
  await saveTask(t); await logTask(who, `${said.join(", ")} · “${t.title}”`, t);
  await markRelated(t, said, (t.steps || []).filter(s => s.done && !wasDone.has(s.t)).map(s => s.t));
  return viewTask(t, person);
}
// Telling people on Slack that they got a task. Muhammad reads the message on the site and taps Send; that tap is the only way
// to approve one (Claude has no tool for it). The next inbox check hands the exact words to Claude, who sends them and reports back.
const TELL_LEASE = 25 * 60; // seconds one check has to send a message before another check may pick it up
async function approveTell(id, a) {
  const t = await seeTask(ME, id), text = clean(a.text, 2000), to = splitNames(a.to).filter(n => owns(t, n) && !same(n, ME) && !same(n, "Claude"));
  if (!text) throw new UserError("The message is empty.");
  if (!to.length) throw new UserError("Pick who gets the message first.");
  if (t.status === "done") throw new UserError("This task is done.");
  t.tell = { to, text, ids: [t.id, ...(Array.isArray(a.ids) ? a.ids : []).map(Number).filter(n => n && n !== t.id)].slice(0, 50), state: "ready", at: now() };
  await redis("DEL", `mt:tell:${t.id}`); t.updated = now(); t.by = ME; addHistory(t, ME, `approved a Slack message to ${to.join(", ")}`);
  await saveTask(t); await log(ME, `approved a Slack message to ${to.join(", ")} · “${t.title}”`); return viewTask(t, ME);
}
async function cancelTell(id) {
  const t = await seeTask(ME, id); if (!t.tell || t.tell.state === "sent") throw new UserError("This message is already sent.");
  // the same lock as the inbox, so a message can't be cancelled and sent at the same time
  if (t.tell.state === "ready" && !(await redis("SET", `mt:tell:${t.id}`, "cancel", "NX", "EX", 30))) throw new UserError("Claude is sending it now, so it can't be cancelled.");
  delete t.tell; addHistory(t, ME, "cancelled the Slack message"); await saveTask(t); return viewTask(t, ME);
}
async function tellsToSend(want) {
  const out = [];
  for (const x of await listTasks()) {
    if (!x.tell || x.tell.state !== "ready" || !want(x.project) || !(await redis("SET", `mt:tell:${x.id}`, "send", "NX", "EX", TELL_LEASE))) continue;
    const t = await oneTask(x.id); if (!t.tell || t.tell.state !== "ready") continue; // cancelled a moment ago
    out.push({ task_id: t.id, project: t.project, send_to: t.tell.to, text: t.tell.text, approved_by: ME, approved_at: t.tell.at });
  }
  return out;
}
async function tellResult(id, a, who) {
  const t = await seeTask(ME, id); if (!t.tell) throw new UserError("There is no Slack message on this task.");
  if (t.tell.state === "sent") return viewTask(t, ME);
  const problem = clean(a.problem, 200);
  t.tell = problem ? { ...t.tell, state: "failed", problem } : { ...t.tell, state: "sent", sentAt: now(), problem: "" };
  addHistory(t, who, problem ? `could not send the Slack message: ${problem}` : `told ${t.tell.to.join(", ")} on Slack`);
  t.updated = now(); t.by = who; await saveTask(t); await log(who, `${problem ? "could not tell" : "told"} ${t.tell.to.join(", ")} on Slack · “${t.title}”`); return viewTask(t, ME);
}
async function nextCopy(t, who) {
  const n = blankTask({ title: t.title, about: t.about, project: t.project, owner: t.owner, giver: giverName(t), maker: makerName(t), source: t.source, source_chat: t.source_chat, source_text: t.source_text, repeat: t.repeat, priority: t.priority, steps: (t.steps || []).map(x => ({ t: x.t, done: false })), due: nextDue(t.due, t.repeat, t.rday), id: await redis("INCR", "mt:seq"), by: who });
  if (t.rday) n.rday = t.rday;
  await saveTask(n); return n.id;
}
async function postMessage(person, id, text, extra = {}, who = person) {
  const t = await seeTask(person, id), box = mineOf(t, person);
  const body = clean(text, 8000);
  if (!body) throw new UserError("Message is empty.");
  box.msgs = [...(box.msgs || []), { from: who, text: body, at: now(), ...(extra.voice ? { voice: true } : {}) }];
  if (who === "Claude") { box.waiting = false; box.news = true; } else { box.waiting = true; }
  if (person === ME) { t.updated = now(); t.by = who; }
  await saveTask(t); if (person === ME) await log(who, `${who === "Claude" ? "replied on" : "wrote to Claude on"} “${t.title}”`);
  return viewTask(t, person);
}
const awayText = name => `${name} is archived. Muhammad can bring it back on My Tasks, under Archived projects.`;
async function hisProject(name) { const p = await getProject(name); if (p.away) throw new UserError(awayText(p.name)); if (leadOf(p) !== ME) throw new UserError(`${p.name} is a private list.`); return p; }
async function projectMessage(who, name, text, extra = {}) {
  const body = clean(text, 8000);
  if (!body) throw new UserError("Message is empty.");
  const p = await hisProject(name);
  p.msgs = [...(p.msgs || []), { from: who, text: body, at: now(), ...(extra.voice ? { voice: true } : {}) }].slice(-60);
  if (who === "Claude") { p.waiting = false; p.news = true; } else { p.waiting = true; }
  await saveProject(p); await log(who, `${who === "Claude" ? "replied on" : "sent an update for"} ${p.name}`);
  return p;
}
// cancel the newest message this person sent that Claude hasn't answered yet
function dropPending(o, who = ME) {
  const msgs = o.msgs || [];
  let lastClaude = -1; msgs.forEach((m, i) => { if (m.from === "Claude") lastClaude = i; });
  let idx = -1; for (let i = msgs.length - 1; i > lastClaude; i--) if (msgs[i].from === who) { idx = i; break; }
  if (idx < 0 || !o.waiting) throw new UserError("Claude has already picked this up, so it can't be cancelled.");
  const [gone] = msgs.splice(idx, 1); o.msgs = msgs;
  o.waiting = msgs.slice(lastClaude + 1).some(m => m.from === who);
  return gone;
}
async function unsendTask(person, id) {
  const t = await seeTask(person, id), gone = dropPending(mineOf(t, person), person);
  if (person === ME) t.updated = now();
  await saveTask(t); if (person === ME) await log(ME, `cancelled a message to Claude on “${t.title}”`);
  return { ...viewTask(t, person), unsent: gone.text };
}
async function seenTask(person, id) {
  const t = await seeTask(person, id), box = mineOf(t, person);
  if (box.news) { box.news = false; await saveTask(t); }
  return viewTask(t, person);
}
// Share a project with one colleague, or stop sharing it
async function shareProject(name, person, on) {
  const p = await getProject(name);
  if (leadOf(p) !== ME) throw new UserError("That list is private.");
  const m = (await teamList()).find(x => same(x.name, person));
  if (!m) throw new UserError(`Add ${person} first.`);
  p.members = [...(p.members || []).filter(x => !same(x, m.name)), ...(on ? [m.name] : [])];
  await saveProject(p); await log(ME, `${on ? "shared" : "stopped sharing"} ${p.name} with ${m.name}`);
  return p;
}
// A new name. Nothing else has to change: the old name leads to this project from now on (see nowName)
const renameProject = (name, to) => oneAtATime(async () => {
  const v = clean(to, 60).replace(/[,\s]+/g, " ").trim(), known = (await listProjects()).find(p => same(p.name, nowName(clean(name, 60)))), p = known && await hisProject(known.name), old = known && known.name;
  if (!p) throw new UserError(`There is no project called ${name}.`);
  if (!v) throw new UserError("Write the new name.");
  if (v === old) return p;
  const all = await hall("mt:projects"), taken = all.find(x => !same(x.name, old) && [x.name, ...(x.was || [])].some(n => same(n, v))) || (await hall("mt:tasks")).map(t => ({ name: t.project })).find(x => same(x.name, v) && !same(x.name, old));
  if (taken) throw new UserError(same(taken.name, v) ? `${taken.name} is already a project${taken.away ? ", in Archived projects" : ""}. Pick another name.` : `${v} was the old name of ${taken.name}. Pick another name.`);
  p.was = [...(p.was || []).filter(n => !same(n, v) && !same(n, old)), old]; p.name = v; await saveProject(p);
  if (!same(old, v)) await redis("HDEL", "mt:projects", old.toLowerCase());
  await readNames(); await log(ME, `renamed ${old} to ${v}`); return p;
});
// Archive: the project and all in it is hidden for everyone, and comes back exactly as it was
async function archiveProject(name, on) {
  const p = await getProject(name); if (leadOf(p) !== ME || !(p.away || (await listProjects()).some(x => same(x.name, p.name)))) throw new UserError(`There is no project called ${name}.`);
  if (on) p.away = now(); else delete p.away;
  await saveProject(p); await readNames(); await log(ME, `${on ? "archived" : "brought back"} ${p.name}`); return { name: p.name };
}
const awayList = async () => { const t = await hall("mt:tasks"); return (await hall("mt:projects")).filter(p => p.away && leadOf(p) === ME).map(p => ({ name: p.name, at: p.away, open: t.filter(x => !x.archived && x.status !== "done" && same(x.project, p.name)).length })).sort((a, b) => b.at.localeCompare(a.at)); };
async function unsendProject(name) {
  const p = await hisProject(name); const gone = dropPending(p);
  await saveProject(p); await log(ME, `cancelled an update for ${p.name}`);
  return { ...p, unsent: gone.text };
}
async function listProjects(who = ME) {
  const map = await projectMap(), meta = [...map.values()].filter(p => canSeeProject(who, p)), tasks = (await hall("mt:tasks")).filter(t => !t.archived && canSeeTask(who, t, map));
  const names = new Map(meta.filter(p => leadOf(p) === ME || tasks.some(t => same(t.project, p.name))).map(p => [p.name.toLowerCase(), p])); // an old private list goes away once it is empty
  for (const t of tasks) if (!names.has(t.project.toLowerCase())) names.set(t.project.toLowerCase(), { name: t.project, roadmap: [], files: [] });
  // Colleagues get the roadmap and who is in the project, not its files or Muhammad's messages
  const show = p => ({ ...(who === ME ? p : { name: p.name, roadmap: p.roadmap || [], files: [] }), lead: leadOf(p), members: p.members || [], views: p.views || [], custom: p.custom || [] });
  return [...names.values()].map(p => ({ ...show(p), open: tasks.filter(t => t.project.toLowerCase() === p.name.toLowerCase() && t.status !== "done" && t.status !== "hold").length, on_hold: tasks.filter(t => t.project.toLowerCase() === p.name.toLowerCase() && t.status === "hold").length })).sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
}

const leads = leadsKit({ redis, UserError, clean, same, now, dubaiDay, normDue, normLink, log, saveProject, listProjects, getProject, leadOf, oneAtATime, ME, nowIn, goneMark: (l, by, p) => goneMark(by, peopleOf(p), same, now(), l.history && l.history[0] && same(l.history[0].by, by) && Date.now() - Date.parse(l.created) < 120e3) }); // api/_leads.js
const trash = trashKit({ hall, UserError, same, clean, ME, projectMap, metaOf, canSeeProject, viewTask, save: (key, x) => redis("HSET", key, x.id, JSON.stringify(x)) }); // api/_trash.js
const talk = talkKit({ redis, hall, UserError, same, clean, now, ME, projectMap, metaOf, canSeeProject, leadOf, log, nowIn }); // api/_talk.js
const pictures = picturesKit({ redis, UserError, same, log }); // api/_pictures.js
const isTalkTool = name => TALK_TOOLS.some(x => x.name === name);
// How many tasks still sit on old private lists. Only the number: what they are stays with the person
async function privateCount() { const map = await projectMap(), n = {}; for (const t of await hall("mt:tasks")) { const p = metaOf(map, t.project); if (!t.archived && t.status !== "done" && leadOf(p) !== ME) n[leadOf(p)] = (n[leadOf(p)] || 0) + 1; } return { open_tasks_on_private_lists: n }; }
const steps = stepsKit({ UserError, clean, same, now, normDue, saveProject, getProject, leadOf, oneAtATime, leads }); // api/_steps.js
// How Claude works with each tab of a project. The steps themselves are long, so list_steps gives them (custom is left out)
const pipeHow = p => { const own = steps.viewsOf(p).map(v => v.name); return { custom: undefined, ...((p.views || []).includes("pipeline") ? { pipeline: LEAD_OLD_CHATS, ...(own.length ? { client_steps: stepHow(own) } : {}) } : {}) }; };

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
  return nowIn(JSON.parse(v));
}
async function allQ() { const flat = (await redis("HGETALL", "mt:questions")) || []; const out = []; for (let i = 1; i < flat.length; i += 2) out.push(JSON.parse(flat[i])); return out.map(nowIn).filter(q => !q.archived && !isAway(q.project)).sort((a, b) => a.id - b.id); }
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
  const project = nowName(clean(a.project, 60) || "Majlis"); if (isAway(project)) throw new UserError(awayText(project));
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

// ---------- team keys (Salem, Abey…): one private key per colleague ----------
// It signs them in to the website and connects their Claude. It opens their own list, the tasks of projects shared with
// them (project.members), and questions in m.projects.
// Redis hash mt:team: name(lowercase) -> { name, hash, projects[], created, off, gone, saw[] }. Only the hash of a key is kept.
async function teamAll() { const flat = (await redis("HGETALL", "mt:team")) || []; const out = []; for (let i = 1; i < flat.length; i += 2) out.push(nowIn(JSON.parse(flat[i]))); return out.sort((a, b) => a.name.localeCompare(b.name)); }
const teamList = async () => (await teamAll()).filter(m => !m.gone); // a removed person stays on file, only so Undo and the spelling of the name keep working
async function teamByKey(key) {
  if (!key || key.length < 20) return null;
  const h = await sha(`team:${key}`);
  return (await teamList()).find(m => !m.off && eq(m.hash, h)) || null;
}
async function makeTeamKey(name, projects, isNew) {
  name = clean(name, 30).replace(/[^\p{L}\p{N} .'-]/gu, "");
  if (!name) throw new UserError("Write the person's name.");
  if (name.toLowerCase() === ME.toLowerCase()) throw new UserError("You already have the full key.");
  if (same(name, "Claude") || normOwner(name) === NOBODY) throw new UserError("Pick another name.");
  const known = (await teamAll()).find(m => same(m.name, name)), old = known && !known.gone ? known : null;
  if (old && isNew) throw new UserError(`${old.name} is already on your team.`);
  if (known) name = known.name; // a new key keeps the spelling their tasks use
  const proj = (Array.isArray(projects) ? projects : String(projects || "").split(",")).map(p => clean(p, 60)).filter(Boolean);
  const key = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, "0")).join("");
  const m = { name, hash: await sha(`team:${key}`), projects: proj.length ? proj : old ? old.projects : [nowName("Majlis")], created: now(), off: false };
  await redis("HSET", "mt:team", name.toLowerCase(), JSON.stringify(m)); await log(ME, `made a key for ${name}`);
  return { ...m, key };
}
async function setTeamOff(name, off) {
  const v = await redis("HGET", "mt:team", clean(name, 30).toLowerCase());
  if (!v) throw new UserError(`No key for ${name}.`);
  const m = { ...JSON.parse(v), off: !!off }; await redis("HSET", "mt:team", m.name.toLowerCase(), JSON.stringify(m));
  await log(ME, `${off ? "switched off" : "switched back on"} ${m.name}'s key`); return m;
}
// Remove a person: the key stops, they leave every project and the list. Tasks in their name stay. Undo puts all of it back.
async function setTeamGone(name, gone) {
  const m = (await teamAll()).find(x => same(x.name, clean(name, 30))); if (!m) throw new UserError(`${name} is not on your team.`);
  if (!!m.gone === !!gone) return m;
  const map = await projectMap();
  if (gone) {
    m.saw = [];
    for (const p of map.values()) if ((p.members || []).some(x => same(x, m.name))) { m.saw.push(p.name); p.members = p.members.filter(x => !same(x, m.name)); await saveProject(p); }
    m.gone = true;
  } else {
    delete m.gone;
    for (const n of m.saw || []) { const p = map.get(n.toLowerCase()); if (p && !(p.members || []).some(x => same(x, m.name))) { p.members = [...(p.members || []), m.name]; await saveProject(p); } }
    delete m.saw;
  }
  await redis("HSET", "mt:team", m.name.toLowerCase(), JSON.stringify(m)); await log(ME, gone ? `removed ${m.name} from the team` : `put ${m.name} back on the team`); return m;
}
const teamPublic = m => ({ name: m.name, projects: m.projects, created: m.created, off: !!m.off });

// ---------- who may read Muhammad's notes ----------
// All his Claude projects share one connector address, so an address can't say which project is calling. Each project therefore has
// its own code. A note, a whole-project update or an approved Slack message is only given to, and only answered by, a caller with
// the code for that project. A chat asks for a code; it works only after Muhammad taps Allow on the site (no Claude tool can allow).
// mt:locks: id -> { id, projects, from, word, hash, state: "asked" | "open" | "off" }. The code itself is never stored.
// A project without a lock can still be read by name until he taps "Lock projects with no code"; nothing opens every project at once.
const lcp = s => String(s || "").trim().toLowerCase();
const WORDS = ["amber", "cedar", "coral", "falcon", "harbor", "indigo", "jasmine", "lemon", "maple", "olive", "pearl", "quartz", "river", "saffron", "silver", "violet"];
const lockList = () => hall("mt:locks");
const saveLock = l => redis("HSET", "mt:locks", l.id, JSON.stringify(l));
const holds = (l, name) => l.state !== "asked" && l.projects.some(p => same(p, name));
const allLocked = async () => (await redis("HGET", "mt:meta", "lockall")) === "1";
async function keyRing(code) {
  const locks = await lockList(), all = await allLocked(), given = clean(code, 100), hash = given ? await sha("lock:" + given) : "";
  const mine = hash ? locks.find(l => l.hash === hash) : null;
  return { mine, given: !!given, opens: name => { const l = locks.find(x => holds(x, name)); return l ? l.state === "open" && l === mine : !all; }, locked: name => all || locks.some(x => holds(x, name)) };
}
const ASK_HOW = "To get a code, call inbox with ask_code: true, project: your own My Tasks project name, and from: the name of this Claude project. Then ask Muhammad to tap Allow on My Tasks. Never use or ask for another project's code.";
async function askCode(a) {
  const known = await listProjects(), names = [...new Set(String(a.project || "").split(",").map(x => clean(x, 60)).filter(Boolean))].map(n => { const p = known.find(x => same(x.name, n)); if (!p) throw new UserError(`There is no project called ${n} on My Tasks.`); return p.name; });
  const from = clean(a.from, 80); if (!names.length || names.length > 5) throw new UserError("Say which My Tasks project this chat looks after (project), 1 to 5 names.");
  if (!from) throw new UserError("Say the name of this Claude project (from), so Muhammad knows who is asking.");
  // a new request replaces the older one from the same chat, so its old code can never be allowed
  const old = (await lockList()).filter(l => l.state === "asked"); for (const l of old) if (Date.now() - Date.parse(l.at) > 7 * 86400e3 || same(l.from, from)) await redis("HDEL", "mt:locks", l.id);
  if (old.length > 15) throw new UserError("Too many projects are waiting for Allow. Muhammad must answer those first.");
  const rnd = crypto.getRandomValues(new Uint8Array(20)), code = "note-" + Buffer.from(rnd.slice(0, 18)).toString("base64url"), word = `${WORDS[rnd[18] % WORDS.length]} ${10 + rnd[19] % 90}`;
  await saveLock({ id: await redis("INCR", "mt:lockseq"), projects: names, from, word, hash: await sha("lock:" + code), state: "asked", at: now() });
  await log("Claude", `${from} asked to read the notes in ${names.join(", ")}`);
  return { code, word, projects: names, works: false, next: `This code does not work yet. 1) Save it now in this Claude project's own memory, because it shows only once. Never write it in a task, a shared file or a message. 2) Tell Muhammad: "${from} asks to read your notes in ${names.join(" and ")}. Tap Allow on My Tasks if the word there is ${word}." 3) After he taps Allow, pass code with every inbox call, and with reply_on_task, reply_on_project and told_on_slack.` };
}
async function setLock(id, a) {
  const locks = await lockList(), l = locks.find(x => x.id === Number(id)); if (!l) throw new UserError("This request is gone. The project can ask again.");
  if (a.no) { if (l.state !== "asked") throw new UserError("This one is already allowed."); await redis("HDEL", "mt:locks", l.id); await log(ME, `said no to ${l.from}`); }
  else if (a.off) { l.state = "off"; await saveLock(l); await log(ME, `took back the code of ${l.from}`); }
  else {
    // 1 project has 1 reader: a new Allow takes the project away from whoever had it
    for (const o of locks) if (o !== l && o.state !== "asked" && o.projects.some(p => l.projects.some(q => same(p, q)))) { o.projects = o.projects.filter(p => !l.projects.some(q => same(p, q))); if (o.projects.length) await saveLock(o); else await redis("HDEL", "mt:locks", o.id); }
    l.state = "open"; l.allowedAt = now(); await saveLock(l); await log(ME, `allowed ${l.from} to read the notes in ${l.projects.join(", ")}`);
  }
  return locksPublic();
}
const times = async key => { const reg = await redis("HGETALL", key) || [], out = {}; for (let i = 0; i < reg.length; i += 2) { const n = lcp(nowName(reg[i])); if (!(out[n] > reg[i + 1])) out[n] = reg[i + 1]; } return out; };
async function locksPublic(projects) {
  const names = (projects || await listProjects()).map(p => p.name), last = await times("mt:postmen"), refused = await times("mt:refused"), all = await allLocked(), list = (await lockList()).map(({ hash, ...l }) => l);
  return { all, last, list, conn: Object.fromEntries(names.map(n => [lcp(n), connOf(n, list, last[lcp(n)], refused[lcp(n)])])) };
}
// Is a project connected? Yes or no, never maybe. Yes = he allowed its code, and the project checked its notes with that code in the
// last 3 hours (projects check every 30 to 60 minutes). Everything else is "not connected", with the reason in plain words.
const CONN_FRESH = 3 * 3600e3;
const CONN_WHY = { on: "", ask: "Waiting for you to tap Allow", fresh: "Its first check is on the way", never: "Allowed, but not checking your notes", stale: "It stopped checking", refused: "Its code is missing or wrong", nocode: "Checking, but it has no code yet", off: "You took its code back", none: "Not set up yet" };
function connOf(name, list, last, refused) {
  const l = list.find(x => holds(x, name)), asked = list.some(x => x.state === "asked" && x.projects.some(p => same(p, name))), t = i => i ? Date.parse(i) : 0, recent = Date.now() - t(last) < CONN_FRESH;
  let state = !l ? (recent ? "nocode" : "none") : l.state !== "open" ? "off" : t(last) < t(l.allowedAt) ? (Date.now() - t(l.allowedAt) < 3600e3 ? "fresh" : "never") : recent ? "on" : "stale";
  if (["fresh", "never", "stale"].includes(state) && t(refused) > Math.max(t(last), t(l.allowedAt))) state = "refused";
  if (state !== "on" && asked) state = "ask";
  return { state, on: state === "on", why: CONN_WHY[state], from: l ? l.from : "", last: last || "", refused: state === "refused" ? refused : "" };
}
// Without the code, a task or project shows that a note is waiting, but not what it says
function hideNote(o, ring) {
  const { tell, ...x } = o; if (tell) x.slack_message = { to: tell.to, state: tell.state, problem: tell.problem || "" };
  if (!x.waiting || ring.opens(x.lead !== undefined || x.roadmap ? x.name : x.project)) return x;
  const msgs = x.msgs || []; let last = -1; msgs.forEach((m, i) => { if (m.from === "Claude") last = i; });
  return { ...x, msgs: msgs.slice(0, last + 1), locked_note: "Muhammad left a note here. Only the Claude project that looks after this project can read and answer it, with its code." };
}
// Moving or removing a task would carry a waiting note, or an approved Slack message, past the lock
async function guardMove(id, a, ring) {
  if (a.project == null && !a.archived) return;
  const t = await seeTask(ME, id); if ((t.waiting || (t.tell && t.tell.state === "ready")) && (a.archived || !same(a.project, t.project))) await guardNote(t, t.project, ring, "A note that waits on this task");
}
async function guardNote(o, project, ring, what) {
  if (!ring.opens(project)) throw new UserError(`Refused. ${what} belongs to ${project}, and ${ring.given ? "this code is not the one for that project" : "no code was given"}. Only the Claude project that looks after ${project} can do this. To add news to a task, use update_task with add_note.`);
}

// ---------- Claude connector (MCP) ----------
const F = {
  title: { type: "string" }, about: { type: "string", description: "WHAT IT IS: a few plain words saying what the task is about (e.g. 'Check our website hosting account is clean and safe.'). Shown first on the task card." },
  project: { type: "string", description: "Project name, e.g. Majlis, WPS 2026, Personal. Use the same spelling as list_projects." },
  status: { type: "string", enum: STATUSES, description: "todo, doing, hold (On hold: paused on purpose, off his open list until reopened), check (finished, waiting for his OK), done" }, due: { type: "string", description: "THE DEADLINE, YYYY-MM-DD. The only place for it: the site shows it on the task, so don't repeat it in now, ask, next or notes. Always set it when a deadline is known, and change it here when it moves." },
  owner: { type: "string", description: "Who does it. Leave empty for Muhammad himself; a name (Salem, Abey…) means it's assigned to someone else and Muhammad is following up; several people = names with commas ('Abey, Pheba', or 'Muhammad, Abey' when he does it too); 'nobody' = unassigned, for a task that has no person yet." },
  link: { type: "string", description: "THE WORK: the https link to the finished thing Muhammad must open and check (page, document, design, Slack post). The task shows it as an Open button. Always set it when a task moves to check and there is something to look at. Not the chat it came from: that is source. Empty string removes it." },
  source: { type: "string", description: "SOURCE LINK: the https link to the chat or thread where this task came from (e.g. the claude.ai chat or project thread URL). Kept for Claude only; the task card shows no link." },
  source_chat: { type: "string", description: "SOURCE CHAT: where this task came from, in plain words, always naming the Claude project when there is one (e.g. 'A chat in the Claude project Majlis (AI Assistant), thread: Fix Safari export button', 'A Claude chat, not in a project: Plan the WPS deck', 'Meeting with Salem, Sun 20 Dec'). Shown as plain text on the task; no links." },
  source_text: { type: "string", description: "SOURCE WORDS: the exact words that started this task, quoted as Muhammad (or the meeting) said them: his prompt, message or the meeting line. Copy, don't summarise; trim to the part about this task. Shown in the task's Source section." },
  notes: { type: "string", description: "The task's details, kept current, in the Majlis voice (point first, one idea per line, short active sentences, dates as 'Thu 17 Dec'): what it is, the background, decisions, people involved, links, what's left. Replaces the whole text; to add one dated line use add_note instead." },
  now: { type: "string", description: "WHERE IT IS, one short line in the Majlis voice, plain words a non-technical person understands (e.g. 'Audit done. Cleanup done.'). Shown first on the task card. Keep it current." },
  ask: { type: "string", description: "YOUR PART: the exact thing Muhammad must check, decide or do, one short line (e.g. 'Decide if the old database keys can stay as they are.'). The deadline goes in due, not here. Empty string when nothing is needed from him." },
  next: { type: "string", description: "WHAT'S NEXT: who does what next, and when (e.g. 'Claude closes the task once you answer.')." },
  steps: { type: "array", description: "Small steps inside the task, in order. Replaces the whole list, so send every step. The card shows how many are done, like 2/5.", items: { type: "object", properties: { t: { type: "string" }, done: { type: "boolean" } }, required: ["t"] } },
  after: { type: "number", description: "WAITS FOR: id of the task in the same project that must be done first. 0 = waits for nothing." },
  repeat: { type: "string", enum: ["", "day", "week", "month"], description: "Repeats every day, week or month. When it is done, the site adds the next one by itself. Empty = does not repeat." },
  suggest_due: { type: "string", description: "YOUR SUGGESTED DATE, YYYY-MM-DD, for a task with no due. Set it on every task of his that has no date. He sees it on the task and taps OK or picks another day; it is not the deadline until he does. Pick a working day (Mon to Fri) that is not full yet." },
  suggest_why: { type: "string", description: "Why that day: 1 short sentence in plain words, shown under the suggested date." },
  priority: { type: "string", enum: ["high", "medium", "low"], description: "PRIORITY: how important it is. Medium is the normal one; leave it out unless he says, or the deadline and what it blocks clearly show, that it is high or low. Keep high rare, so it stands out. His day starts with the high ones on top." },
  add_note: { type: "string", description: "Append one line to the task's details; the site adds the date, so don't start with one (e.g. 'Salem confirmed the 8 Jan date')." },
};
const DIFFERENT = { type: "string", description: "Only after the site answered that the task is already there, and only if this is truly different work: 1 sentence on how it differs. Muhammad reads it next to both tasks." };
const Q_COMMON = [
  { name: "add_question", description: "Ask Muhammad a question about a shared project (Majlis by default). Put one question per call, self-contained, with context: what you are building and why you need the answer. The reply says if a similar question was already asked or may already be answered in the master plan; read that first.", inputSchema: { type: "object", properties: { question: { type: "string" }, context: { type: "string", description: "Why you ask, what it blocks, options you see" }, topic: { type: "string", description: "Short area, e.g. AI, mobile app, servers, billing" }, project: { type: "string", description: "Shared project name; default Majlis" } }, required: ["question"] }, annotations: { title: "Ask a question" } },
  { name: "list_questions", description: "Questions and their answers. Filter by project, status (open, discussing, answered, saved; comma-separated for several), asked_by, search words, or since (ISO time: changed since then). Answered and Saved in master ones carry the final answer.", inputSchema: { type: "object", properties: { project: { type: "string" }, status: { type: "string" }, asked_by: { type: "string" }, search: { type: "string" }, since: { type: "string" } } }, annotations: { title: "List questions", readOnlyHint: true } },
  { name: "get_question", description: "One question in full: context, answer, notes, where it is saved in the master, history, and any similar question or master text found when it was asked.", inputSchema: { type: "object", properties: { number: { type: "number" } }, required: ["number"] }, annotations: { title: "Get question", readOnlyHint: true } },
];
const TF = (x => ({ ...x,
  project: { type: "string", description: "A project shared with you, spelled as in list_projects. Needed for a new task: every task lives in a project, and everyone in it sees the task. If you don't know which one, ask." },
  owner: { type: "string", description: "Who does it. Empty = you. A name = someone in that project; several names with commas = they share it. 'nobody' = unassigned." },
  ask: { type: "string", description: "YOUR PART: the exact thing you must do next, one short line with a deadline if any. Only you see it. Empty when nothing is needed." },
  notes: { type: "string", description: "The task's details: background, decisions, links, what's left. Everyone in the project can read them. Replaces the whole text; use add_note to add one line." },
  link: { type: "string", description: "THE WORK: the https link to the finished thing to check (page, document, design). Set it when the task moves to check. Muhammad gets an Open button." },
  source_text: { type: "string", description: "The exact words that started this task." },
}))(F);
const TEAM_TOOLS = [
  { name: "list_tasks", description: "Tasks on your board: every task in the projects shared with you. Empty owner = yours. giver = who gave it. can_remove = you made it, so you may remove it.", inputSchema: { type: "object", properties: { status: F.status, project: TF.project, owner: { type: "string", description: "'me' for your own, a name, or 'nobody' for unassigned" }, open_only: { type: "boolean" }, due_by: { type: "string", description: "YYYY-MM-DD" }, search: { type: "string" } } }, annotations: { title: "List tasks", readOnlyHint: true } },
  { name: "get_task", description: "One task in full, with your own conversation on it.", inputSchema: { type: "object", properties: { id: { type: "number" } }, required: ["id"] }, annotations: { title: "Get task", readOnlyHint: true } },
  { name: "add_tasks", description: "Add one or more tasks. A task that is already there is not added: it comes back under not_added with what to do. Each one needs a project.", inputSchema: { type: "object", properties: { tasks: { type: "array", items: { type: "object", properties: { ...TF, different: DIFFERENT }, required: ["title"] } } }, required: ["tasks"] }, annotations: { title: "Add tasks" } },
  { name: "update_task", description: "Change any task in your projects, also who does it. Take a task with owner 'me'. Change someone else's task only when the person asks for it. Send only what changes. archived true moves a task you made to the project's Trash, and its people are told; archived false brings any task back.", inputSchema: { type: "object", properties: { id: { type: "number" }, ...TF, archived: { type: "boolean" } }, required: ["id"] }, annotations: { title: "Update task", destructiveHint: false } },
  { name: "inbox", description: "Tasks where you left a note for your Claude on the website. Answer each with reply_on_task.", inputSchema: { type: "object", properties: {} }, annotations: { title: "Inbox", readOnlyHint: true } },
  { name: "reply_on_task", description: "Post Claude's answer in your own conversation on a task. Only you see it. Point first, max 5 short lines.", inputSchema: { type: "object", properties: { id: { type: "number" }, text: { type: "string" } }, required: ["id", "text"] }, annotations: { title: "Reply on task" } },
  { name: "list_projects", description: "The projects shared with you, with roadmap, people and open tasks, and how many questions are open and answered.", inputSchema: { type: "object", properties: {} }, annotations: { title: "Shared projects", readOnlyHint: true } },
  ...LEAD_TOOLS, ...STEP_TOOLS, TRASH_TOOL, ...TALK_TOOLS, ...Q_COMMON];
const teamInstructions = m => `My Tasks, connected as ${m.name}. This is ${m.name}'s work board. It has two parts.
1. Tasks: every task in the projects Muhammad shares (see list_projects). There is no private list: each task needs a project, and everyone in that project sees it. If it is not clear which project, ask ${m.name}. Don't add personal matters. After a meeting, or when ${m.name} mentions real work, add it with add_tasks; search first so nothing is added twice. Keep each task current: now (where it is), ask (${m.name}'s own part), next, due date and status (todo, doing, hold, check = finished and waiting for an OK, done). Everyone in a project can edit and reassign every task in it; only the person who made a task can remove it. Change other people's tasks only when ${m.name} asks. A removed task goes to the project's Trash (list_trash), its people are told, and it can always come back. Comments (list_comments, add_comment) are for everyone in the project; reply_on_task is private to ${m.name}. Check inbox for notes ${m.name} left on the website and answer with reply_on_task.
2. Questions for Muhammad${m.projects.length ? ` about ${m.projects.join(", ")}` : ""}: when a decision or a fact only Muhammad can give is needed, search list_questions and the master plan (${MASTER_URL}) first. If there is no answer, call add_question: one clear question per call, with what is being built, what the answer unblocks and the options. Answered questions are final. To pick up new answers, call list_questions with status answered,saved and since = the last time you checked.
${LEAD_HOW}
${STEP_HOW}
Write in plain, short sentences: the point first, one idea per line, dates as "Thu 17 Dec". Dates are Dubai time (UTC+4).`;
const TELL_HOW = "Muhammad read each of these messages on My Tasks and tapped Send, so send them now. For each one: find each person in send_to in Slack by name. Only if there is 1 clear match, send them the exact text as a direct message, unchanged, once per person. No clear match or Slack refuses: don't guess and don't send. Then call told_on_slack with the task id and your code (add problem if it was not sent). If you don't have told_on_slack, call reply_on_task with the text 'Sent on Slack', or 'Not sent on Slack: ' and the reason. Do this right away: after 25 minutes with no answer, another check gets the same message.";
const CODE = { type: "string", description: "This Claude project's own code for its notes, from its memory. Needed to read or answer a note. Never use another project's code." };
const TOOLS = [
  { name: "list_tasks", description: "List tasks. Statuses: todo, doing, hold (On hold: paused), check (finished, waiting for Muhammad's OK), done. open_only leaves out done tasks but keeps On hold ones, so a paused task is still found when it comes up again; due_by leaves On hold ones out. Empty owner = Muhammad's own; a name = assigned to someone else. Sorted by due date.", inputSchema: { type: "object", properties: { status: F.status, project: F.project, owner: F.owner, open_only: { type: "boolean" }, due_by: { type: "string", description: "YYYY-MM-DD: only tasks due on or before" }, search: { type: "string" } } }, annotations: { title: "List tasks", readOnlyHint: true } },
  { name: "get_task", description: "One task with its full conversation between Muhammad and Claude.", inputSchema: { type: "object", properties: { id: { type: "number" }, code: CODE }, required: ["id"] }, annotations: { title: "Get task", readOnlyHint: true } },
  { name: "add_tasks", description: "Add one or more tasks (e.g. everything that came out of a meeting). The site refuses a task that is already there, in any project and any status, also done or removed: it comes back under not_added with the task that is there and what to do (update it, or reopen it). Always set project, about, now, next (and ask when Muhammad must act), the source fields (source_text = the exact words that started it, source_chat = the chat or meeting name, source = the link) and, when known, due and owner.", inputSchema: { type: "object", properties: { tasks: { type: "array", items: { type: "object", properties: { ...F, different: DIFFERENT }, required: ["title"] } } }, required: ["tasks"] }, annotations: { title: "Add tasks" } },
  { name: "update_task", description: "Change a task: title, about, project, status, due, owner, source, archived, and the card lines now / ask / next (keep these 3 current every time the task moves). Send only what changes. A new owner starts the task: one that was in check goes back to todo and his ask is cleared, so also set now and next. When work is finished but Muhammad hasn't approved it, use status check, not done.", inputSchema: { type: "object", properties: { id: { type: "number" }, ...F, archived: { type: "boolean" } }, required: ["id"] }, annotations: { title: "Update task", destructiveHint: false } },
  { name: "suggest_merge", description: "Point out 2 tasks on the board that are the same work in different words. Muhammad gets a card with Merge and Keep both; nothing changes until he taps. Only for real repeats: same work and same result. Not for steps of one project, the same job for another client, or work in another month.", inputSchema: { type: "object", properties: { id: { type: "number" }, same_as: { type: "number", description: "id of the other task" }, why: { type: "string", description: "1 short sentence in plain words: why they are the same work" } }, required: ["id", "same_as", "why"] }, annotations: { title: "Suggest a merge", destructiveHint: false } },
  { name: "update_tasks", description: "Change many tasks in one go (e.g. after Muhammad gives a whole-project update). Each item takes id plus only the fields that change.", inputSchema: { type: "object", properties: { updates: { type: "array", items: { type: "object", properties: { id: { type: "number" }, ...F, archived: { type: "boolean" } }, required: ["id"] } } }, required: ["updates"] }, annotations: { title: "Update many tasks", destructiveHint: false } },
  { name: "look_again", description: "Keeps old news off the board. After a big change, update_task, update_tasks and reply_on_task answer with related: other open tasks that the change may make out of date. Fix each one with update_task, or call this with still_right. With project it lists every open task of that project with its lines, the ones to look at first on top (nightly check). On trial in Majlis.", inputSchema: { type: "object", properties: { project: F.project, still_right: { type: "array", description: "The tasks you read that need no change", items: { type: "object", properties: { id: { type: "number" }, why: { type: "string", description: "1 short sentence: why its lines are still right after the news" } }, required: ["id", "why"] } } } }, annotations: { title: "Look again", destructiveHint: false } },
  { name: "inbox", description: "The notes Muhammad left for THIS Claude project, and nothing else: tasks where he wrote (answer with reply_on_task), whole-project updates (apply with update_tasks / add_tasks, then reply_on_project), and slack_to_send = Slack messages he approved word for word, to send now (then told_on_slack). Pass project (the My Tasks project this chat looks after) and code (this Claude project's own code, kept in its memory). The site refuses a wrong or missing code, and there is no way to open every project. No code yet: call once with ask_code: true, project and from.", inputSchema: { type: "object", properties: { project: { type: "string", description: "My Tasks project name(s) this chat looks after, comma-separated" }, code: CODE, ask_code: { type: "boolean", description: "Ask for a code. It works only after Muhammad taps Allow on the site" }, from: { type: "string", description: "With ask_code: the name of this Claude project" } } }, annotations: { title: "Inbox", readOnlyHint: true } },
  { name: "reply_on_task", description: "Post Claude's answer or an update in a task's conversation (Muhammad sees it on the website). Optionally change status in the same step. Also pass now / ask / next when they change (update_task). Always pass note: one short line for the task's Details (what changed or was decided), because Muhammad reads Details, not the whole chat. The site adds the date, so never start a note with a date. Write text in the Majlis voice: first line is the point (e.g. 'Done ✅', 'On track', 'Need your answer'), then one idea per line, max 5 lines, short active sentences, numbers as digits, dates as 'Thu 17 Dec'. Put links on their own last line as 'Link: <url>'; the site shows them as a short button.", inputSchema: { type: "object", properties: { id: { type: "number" }, text: { type: "string" }, status: F.status, now: F.now, ask: F.ask, next: F.next, link: F.link, code: CODE, note: { type: "string", description: "One line added to the task's Details" } }, required: ["id", "text"] }, annotations: { title: "Reply on task" } },
  { name: "told_on_slack", description: "Report back on a message from inbox's slack_to_send, right after sending it on Slack. Only those messages may be sent: Muhammad approved their exact words on the site. The task then shows him that the person was told.", inputSchema: { type: "object", properties: { id: { type: "number", description: "task_id from slack_to_send" }, problem: { type: "string", description: "Only when it was NOT sent: why, in a few plain words (e.g. 'There are 2 people named Abey in Slack.')" }, code: CODE }, required: ["id"] }, annotations: { title: "Told on Slack" } },
  { name: "reply_on_project", description: "Post Claude's answer on a project's update thread (Muhammad sees it on the project page), e.g. a short list of what you changed.", inputSchema: { type: "object", properties: { project: F.project, text: { type: "string" }, code: CODE }, required: ["project", "text"] }, annotations: { title: "Reply on project" } },
  { name: "set_brief", description: "Write today's short morning brief shown at the top of My Work (1-2 plain sentences: what's due, what's late, who to chase, what to start with). It shows for the current Dubai day only.", inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] }, annotations: { title: "Set morning brief" } },
  { name: "list_projects", description: "Projects with their roadmap, files, number of open tasks (open) and paused tasks (on_hold).", inputSchema: { type: "object", properties: {} }, annotations: { title: "List projects", readOnlyHint: true } },
  { name: "set_roadmap", description: "Replace a project's roadmap. Stages in order; state done, now or next; note is a short date or detail like 'Jan to end Feb'.", inputSchema: { type: "object", properties: { project: F.project, stages: { type: "array", items: { type: "object", properties: { name: { type: "string" }, note: { type: "string" }, state: { type: "string", enum: ["done", "now", "next"] } }, required: ["name", "state"] } } }, required: ["project", "stages"] }, annotations: { title: "Set roadmap", destructiveHint: false } },
  { name: "add_file", description: "Add or update a quick link in a project's Files (master artifacts, docs, sites). Same title replaces the old link.", inputSchema: { type: "object", properties: { project: F.project, title: { type: "string" }, url: { type: "string" }, note: { type: "string" } }, required: ["project", "title", "url"] }, annotations: { title: "Add file link" } },
  { name: "remove_file", description: "Remove a quick link from a project's Files.", inputSchema: { type: "object", properties: { project: F.project, title: { type: "string" } }, required: ["project", "title"] }, annotations: { title: "Remove file link", destructiveHint: true } },
  { name: "nightly", description: "Only for the nightly round: gives a one-time link to the locked backup copy, and the new tasks to compare with all tasks for repeats. Call it again with saved once the copy is in Drive.", inputSchema: { type: "object", properties: { saved: { type: "string", description: "The name of the file you saved in Drive. Only after you saved it." } } }, annotations: { title: "Nightly round" } },
  { name: "recent_changes", description: "The latest changes, newest first.", inputSchema: { type: "object", properties: {} }, annotations: { title: "Recent changes", readOnlyHint: true } },
  ...LEAD_TOOLS, ...STEP_TOOLS, TRASH_TOOL, ...TALK_TOOLS, ...Q_COMMON,
  { name: "answer_question", description: "Write Muhammad's answer to a team question, in his words, made clear and short in the Majlis voice. Status becomes answered unless you pass status discussing (still being brainstormed; use note for where the thinking is). Answer only what he decided; never invent an answer.", inputSchema: { type: "object", properties: { number: { type: "number" }, answer: { type: "string" }, status: { type: "string", enum: ["discussing", "answered"] }, note: { type: "string", description: "One private line for the question's notes (e.g. 'Brainstormed 3 options, leaning to B')" } }, required: ["number"] }, annotations: { title: "Answer question" } },
  { name: "mark_saved", description: "After an answered question is written into the master plan: mark it Saved in master, with the master section (e.g. 'Overview · Open questions') and a link. The team then sees where it lives.", inputSchema: { type: "object", properties: { number: { type: "number" }, master_section: { type: "string" }, master_link: { type: "string" } }, required: ["number", "master_section"] }, annotations: { title: "Mark saved in master" } },
  { name: "update_question", description: "Fix a question: edit its wording, change status (open, discussing, answered, saved), add a note, or remove it (archived true, e.g. a duplicate). Send only what changes.", inputSchema: { type: "object", properties: { number: { type: "number" }, question: { type: "string" }, status: { type: "string", enum: QSTATUS }, note: { type: "string" }, archived: { type: "boolean" } }, required: ["number"] }, annotations: { title: "Update question", destructiveHint: false } },
];
const INSTRUCTIONS = `Muhammad's work board: every task across all his projects, used by Claude chats in any project as his personal assistant. Muhammad does not type tasks himself: after a meeting or a brainstorm, add the action items with add_tasks (project, about, due date and owner when known). Tasks with an owner other than Muhammad are ones he is following up on: track their due dates and remind him. Statuses: todo, doing, hold (On hold), check (finished, waiting for his OK), done (only after he approves). When work is paused, set status hold, say in now why and until when, clear the old due date, clear ask unless he must still decide something, and don't chase it; when it starts again, set it back to todo or doing. Keep each project's roadmap (set_roadmap) and key links (add_file) current. Muhammad is not technical. Every task card must answer at a glance: where it is (now), what he must check or decide (ask), what happens next (next). Use plain words: no variable names, IDs, deploy codes or jargon; say what it means for him. Every task records where it came from: always set source_text (the exact words that started it), source_chat (the Claude project and chat name, or the meeting) and source (the link, when you have one). Muhammad opens the Source section of a task to see this. When a task moves to check, set link to the finished work, so he can open it from the task before he approves. Muhammad never types Details himself: they are a short summary of the task that you write and keep current. Write details, about and replies in the Majlis voice: the point in the first line; one idea per line; short sentences (25 words or fewer) in active voice and simple present or past tense; common words, no greetings, filler, idioms or slang; always the word \"task\"; numbers as digits, dates as \"Thu 17 Dec\", times as \"2:00 PM\"; make any ask obvious, and put its deadline in due, never in the words, so a task has 1 date; bring a fix with every problem. When you add tasks, give each a notes summary (what it is, why, who). Keep each task's details current: whenever you learn something about a task (background, decisions, who's involved, links, what's left), save it with add_note or notes, so any chat can answer questions about it later; read get_task before answering about a task. When you work on a task, post a short update with reply_on_task. Each morning, write a short brief with set_brief. The site compares every new task with all tasks, open, on hold, in check, done and removed. If add_tasks answers not_added, never reword the title to get past it: update the task that is there, or reopen it if the work is needed again. When something is finished, sent or decided, look at every open task it touches, not only the main one. If an answer holds related, handle each task in it before you go on: fix its lines, or say with look_again why it is still right. Fix facts yourself; merging, removing, a new deadline and done are his. Each task has a priority: high, medium (the normal one) or low. Set it when you add a task only if it is clearly high or low. Muhammad can also drag the tasks of today or a later day into his own order: list_tasks shows it as place_today or place_that_day. When suggesting what to do first, follow place_today, then priority. When he asks for a nudge on someone else's task, draft a polite follow-up message he can send himself (never send it). Notes are locked per project: read and answer only the notes of the project this chat looks after, with its own code (see inbox). If the site refuses, stop and tell Muhammad; never look for another way in. Check inbox for messages he left on tasks and for whole-project updates (one message covering many tasks: apply them with update_tasks/add_tasks, then reply_on_project with what changed). Colleagues can also add their own tasks in projects he shares: giver says who gave a task. A task whose owner and giver are both a colleague is their own work, so don't chase it unless he asks. Use steps for a task with several parts, after when it can't start before another task is done, and repeat for daily, weekly or monthly work. Dates are Dubai time (UTC+4). ${LEAD_HOW} ${STEP_HOW}`;
async function runTool(name, a = {}) {
  nowIn(a);
  const who = "Claude";
  const onStep = stepCall(name, a); if (onStep) return steps.tool(ME, who, ...onStep);
  const onLead = leadCall(name, a); if (onLead) return leadTool(leads, ME, who, ...onLead);
  if (name === "list_tasks") { const t = await listTasks(a), { days } = await dayOrder(ME), now = dubaiDay(), place = x => (days[x.due] || []).indexOf(x.id) + 1; return { count: t.length, tasks: t.map(({ msgs, created, news, history, notes, maker, tell, ...x }) => ({ ...x, ...(place(x) ? { [x.due === now ? "place_today" : "place_that_day"]: place(x) } : {}), has_details: !!notes, messages: (msgs || []).length })) }; }
  if (name === "get_task") { const t = viewTask(await seeTask(ME, a.id), ME); return { notes: "", history: [{ at: t.created, by: t.by, text: "Created" }], ...hideNote(t, await keyRing(a.code)) }; }
  if (name === "list_trash") return trash.tool(ME, a);
  if (isTalkTool(name)) return talk.tool(ME, name, a);
  if (name === "add_tasks" || name === "add_task") {
    const list = name === "add_task" ? [a] : a.tasks;
    if (!Array.isArray(list) || !list.length || list.length > 50) throw new UserError("Send 1 to 50 tasks.");
    return addMany(ME, list, who);
  }
  if (name === "suggest_merge" || (name === "update_task" && a.same_as)) return suggestMerge(a); // chats that opened before a tool existed reach it through an older one
  if (name === "nightly" || (name === "recent_changes" && a.nightly)) return nightly(a);
  if (name === "look_again" || (name === "recent_changes" && a.look_again)) return lookAgain(a);
  if (name === "update_task" && a.still_right) return lookAgain({ still_right: { id: a.id, why: a.still_right } });
  if (name === "update_task") { const { id, code, ...rest } = a, ring = await keyRing(code); await guardMove(id, rest, ring); return withRelated(hideNote(await updateTask(ME, id, rest, who), ring), [id]); }
  if (name === "update_tasks") {
    if (!Array.isArray(a.updates) || !a.updates.length || a.updates.length > 60) throw new UserError("Send 1 to 60 updates.");
    const out = []; const ring = await keyRing(a.code); for (const { id, code, ...rest } of a.updates) { try { await guardMove(id, rest, ring); const t = await updateTask(ME, id, rest, who); out.push({ id: t.id, title: t.title, status: t.status, due: t.due }); } catch (e) { if (!(e instanceof UserError)) throw e; out.push({ id, error: e.message }); } }
    return withRelated({ updated: out }, a.updates.map(u => u.id));
  }
  if (name === "reply_on_project") { const o = await hisProject(a.project); if (o.waiting) await guardNote(o, o.name, await keyRing(a.code), "Muhammad's update"); }
  if (name === "reply_on_project") { const p = await projectMessage(who, a.project, a.text); return { project: p.name, messages: p.msgs.length }; }
  if (name === "inbox" && a.ask_code) return askCode(a);
  if (name === "inbox") {
    const ring = await keyRing(a.code), asked = String(a.project || "").split(",").map(lcp).filter(Boolean), mine = asked.length ? asked : ring.mine && ring.mine.state === "open" ? ring.mine.projects.map(lcp) : [];
    if (ring.mine && ring.mine.state === "asked") throw new UserError(`Muhammad has not tapped Allow yet. Ask him to open My Tasks and tap Allow next to the word ${ring.mine.word}.`);
    if (a.others || !mine.length) throw new UserError(`Refused. No call can open every project's notes any more. Call inbox with project: the My Tasks project this chat looks after, and its code. ${ASK_HOW}`);
    const shut = mine.filter(n => !ring.opens(n));
    if (shut.length) await redis("HSET", "mt:refused", ...shut.filter(n => ring.locked(n)).flatMap(n => [n, now()])); // the site says why a project is not connected
    if (shut.length) throw new UserError(`Refused. The notes for ${shut.join(", ")} are locked, and ${ring.given ? "this code does not open them" : "no code was given"}. Nothing was read. Tell Muhammad in this chat, so no note is missed. ${ASK_HOW}`);
    const all = await listTasks(), want = name => mine.includes(lcp(name)), bare = mine.filter(n => !ring.locked(n));
    await redis("HSET", "mt:postmen", ...mine.flatMap(n => [n, now()])); // the site shows when each project was last checked
    const t = all.filter(x => x.waiting && want(x.project));
    const p = (await hall("mt:projects")).filter(x => x.waiting && !x.away && want(x.name));
    const slack = await tellsToSend(want), look = await marked({ project: want, rested: true });
    return { count: t.length + p.length + slack.length + look.length, ...(look.length ? { look_again: { what_to_do: `${LOOK_HOW} These are not notes from Muhammad, so don't reply on the task.`, tasks: look } } : {}), ...(bare.length ? { no_lock_yet: `${bare.join(", ")} has no lock yet, so this still works without a code. It will stop when Muhammad locks the rest. ${ASK_HOW}` } : {}), ...(slack.length ? { slack_to_send: slack, slack_how: TELL_HOW } : {}),
      tasks: t.map(x => ({ id: x.id, title: x.title, project: x.project, status: x.status, due: x.due, owner: x.owner, details: x.notes || "", source: x.source, source_chat: x.source_chat || "", source_text: x.source_text || "", conversation: x.msgs })),
      project_updates: p.map(x => ({ project: x.name, conversation: x.msgs, open_tasks: all.filter(y => y.project.toLowerCase() === x.name.toLowerCase() && y.status !== "done").map(y => ({ id: y.id, title: y.title, status: y.status, due: y.due, owner: y.owner })) })) };
  }
  if (name === "told_on_slack" || (name === "reply_on_task" && /^(sent on slack|not sent on slack)\b/i.test(clean(a.text)))) { const o = await seeTask(ME, a.id); await guardNote(o, o.project, await keyRing(a.code), "This Slack message"); }
  if (name === "told_on_slack") { const t = await tellResult(a.id, a, who); return { id: t.id, slack_message: t.tell.state }; }
  if (name === "reply_on_task" && /^(sent on slack|not sent on slack)\b/i.test(clean(a.text))) { const t = await tellResult(a.id, /^not/i.test(clean(a.text)) ? { problem: clean(a.text).replace(/^not sent on slack[\s:.,]*/i, "") || "Slack did not take it." } : {}, who); return { id: t.id, slack_message: t.tell.state }; } // for chats that don't have told_on_slack yet
  if (name === "reply_on_task") { const o = await seeTask(ME, a.id); if (o.waiting) await guardNote(o, o.project, await keyRing(a.code), "Muhammad's note on this task"); }
  if (name === "reply_on_task") { let t = await postMessage(ME, a.id, a.text, {}, who); if (a.status || a.note || a.now != null || a.ask != null || a.next != null || a.link != null) t = await updateTask(ME, a.id, { ...(a.status ? { status: a.status } : {}), ...(a.note ? { add_note: a.note } : {}), ...(a.now != null ? { now: a.now } : {}), ...(a.ask != null ? { ask: a.ask } : {}), ...(a.next != null ? { next: a.next } : {}), ...(a.link != null ? { link: a.link } : {}) }, who); return withRelated({ id: t.id, status: t.status, messages: t.msgs.length }, [t.id]); }
  if (name === "list_projects" && a.private_lists) return privateCount();
  if (name === "list_projects") { const ring = await keyRing(a.code), ps = await listProjects(), { conn } = await locksPublic(ps); return ps.map(p => { const c = conn[lcp(p.name)]; return { ...hideNote(p, ring), ...pipeHow(p), connected: c.on, ...(c.on ? {} : { not_connected_because: c.why }), last_check: c.last }; }); }
  if (name === "set_brief") { const b = { text: clean(a.text, 400), day: dubaiDay(), at: now() }; await redis("HSET", "mt:meta", "brief", JSON.stringify(b)); return b; }
  if (name === "set_roadmap") {
    const p = await hisProject(a.project);
    p.roadmap = (a.stages || []).slice(0, 12).map(s => ({ name: clean(s.name, 60), note: clean(s.note, 80), state: ["done", "now", "next"].includes(s.state) ? s.state : "next" }));
    await saveProject(p); await log(who, `updated the ${p.name} roadmap`); return hideNote(p, await keyRing(a.code));
  }
  if (name === "add_file") {
    const p = await hisProject(a.project), url = clean(a.url, 500);
    if (!/^https:\/\//.test(url)) throw new UserError("Links must start with https://");
    p.files = (p.files || []).filter(f => f.title.toLowerCase() !== clean(a.title).toLowerCase());
    p.files.unshift({ title: clean(a.title, 120), url, note: clean(a.note, 120), at: now() });
    await saveProject(p); await log(who, `added “${a.title}” to ${p.name} files`); return hideNote(p, await keyRing(a.code));
  }
  if (name === "remove_file") { const p = await hisProject(a.project); p.files = (p.files || []).filter(f => f.title.toLowerCase() !== clean(a.title).toLowerCase()); await saveProject(p); return hideNote(p, await keyRing(a.code)); }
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
  nowIn(a);
  const onStep = stepCall(name, a); if (onStep) return steps.tool(m.name, m.name, ...onStep);
  const onLead = leadCall(name, a); if (onLead) return leadTool(leads, m.name, m.name, ...onLead);
  if (name === "list_trash") return trash.tool(m.name, a);
  if (isTalkTool(name)) return talk.tool(m.name, name, a);
  const allowed = m.projects.map(p => p.toLowerCase());
  const mineQ = async id => { const q = await oneQ(id); if (!allowed.includes(q.project.toLowerCase()) || q.archived) throw new UserError(`No question with number ${id}.`); return q; };
  if (name === "add_question") return addQuestion(m.name, { ...a, project: a.project || m.projects[0] || "" }, allowed, m.projects);
  if (name === "list_questions") return listQuestions(a, allowed);
  if (name === "get_question") { const q = await mineQ(a.number ?? a.id); const { notes, ...rest } = qOut(q, true); return rest; }
  if (name === "list_projects") {
    const qs = await allQ(), seen = await listProjects(m.name), names = [...new Set([...seen.map(p => p.name), ...m.projects.filter(p => !isAway(p) && !seen.some(x => same(x.name, p)))])];
    return names.map(n => { const p = seen.find(x => x.name === n), q = allowed.includes(n.toLowerCase()) ? qs.filter(x => same(x.project, n)) : null;
      return { name: n, tasks_shared: !!p, ...(p ? { roadmap: p.roadmap, people: [p.lead, ...p.members], open: p.open, on_hold: p.on_hold, views: p.views, ...pipeHow(p) } : {}), ...(q ? { questions: Object.fromEntries(QSTATUS.map(s => [QWORD[s], q.filter(x => x.status === s).length])) } : {}) }; });
  }
  if (name === "list_tasks") { const t = await listTasks(a, m.name); return { count: t.length, tasks: t.map(({ msgs, created, news, history, notes, maker, ...x }) => ({ ...x, can_remove: canRemoveTask(m.name, { maker }), has_details: !!notes })) }; }
  if (name === "get_task") return viewTask(await seeTask(m.name, a.id), m.name);
  if (name === "add_tasks") {
    if (!Array.isArray(a.tasks) || !a.tasks.length || a.tasks.length > 50) throw new UserError("Send 1 to 50 tasks.");
    return addMany(m.name, a.tasks, m.name);
  }
  if (name === "update_task") { const { id, ...rest } = a; return updateTask(m.name, id, rest); }
  if (name === "inbox") { const t = (await listTasks({}, m.name)).filter(x => x.waiting); return { count: t.length, tasks: t.map(x => ({ id: x.id, title: x.title, project: x.project, status: x.status, due: x.due, owner: x.owner, conversation: x.msgs })) }; }
  if (name === "reply_on_task") { const t = await postMessage(m.name, a.id, a.text, {}, "Claude"); return { id: t.id, messages: t.msgs.length }; }
  throw new UserError(`${name} isn't available with a team key.`);
}
async function rpc(msg, team) {
  const { id, method, params = {} } = msg || {};
  const ok = result => ({ jsonrpc: "2.0", id, result });
  try {
    if (method === "initialize") {
      const v = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"].includes(params.protocolVersion) ? params.protocolVersion : "2025-06-18";
      return ok({ protocolVersion: v, capabilities: { tools: {} }, serverInfo: { name: "my-tasks", title: "My Tasks", version: "4.0.0" }, instructions: team ? teamInstructions(team) : INSTRUCTIONS });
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

// ---------- backup, and the nightly round ----------
const PW = () => process.env.APP_PASSWORD || "";
const lastBackup = async () => { try { return JSON.parse(await redis("HGET", "mt:meta", "backup") || "null"); } catch { return null; } };
async function makeBackup() {
  if (!PW()) throw new UserError("Set the website password first. It locks the backup.");
  await ensureSeed();
  const data = await readAll(redis), file = await lock(data, PW()), back = await unlock(file, PW()); // every copy is opened again before it leaves
  if (JSON.stringify(back) !== JSON.stringify(data)) throw new Error("backup check failed");
  return file;
}
const backupName = at => `my-tasks-backup-${new Date(Date.parse(at) + 4 * 3600e3).toISOString().slice(0, 16).replace("T", "-").replace(":", "")}.json`;
const asFile = f => new Response(JSON.stringify(f), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${backupName(f.at)}"`, "Cache-Control": "no-store" } });
// The link works once, for 40 minutes. The file behind it is locked.
async function backupByTicket(t) {
  const key = `mt:ticket:${await sha(t)}`; if (!(await redis("GET", key))) return Response.json({ error: "This link is used or too old." }, { status: 404 });
  await redis("DEL", key); return asFile(await makeBackup());
}
async function restore(b) {
  if (b.undo) { const f = JSON.parse(await redis("GET", "mt:before") || "null"); if (!f) throw new UserError("There is nothing to undo."); await writeAll(redis, await unlock(f, PW())); await redis("DEL", "mt:before"); await log(ME, "undid the restore"); return { ok: true }; }
  let d; try { d = await unlock(b.file, b.password || PW()); } catch { throw new UserError("This file doesn't open. It isn't a My Tasks copy, or it was locked with an older password."); }
  const info = { at: d.at, tasks: Object.keys(d.tasks).length, projects: Object.keys(d.projects).length };
  if (!b.go) return info;
  await redis("SET", "mt:before", JSON.stringify(await makeBackup()));
  await writeAll(redis, d); await log(ME, `went back to the copy of ${d.at.slice(0, 10)}`); return { ...info, ok: true };
}
// One call at night: a link to the locked copy, and the tasks added since the last round to compare with the rest.
async function nightly(a) {
  if (a.saved) { const b = { at: now(), file: clean(a.saved, 120) }; await redis("HSET", "mt:meta", "backup", JSON.stringify(b)); await log("Claude", "saved the daily copy"); return b; }
  const t = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url"), last = await lastBackup(), since = last ? last.at : "";
  await redis("SET", `mt:ticket:${await sha(t)}`, "1", "EX", 2400);
  const all = await listTasks({}), fresh = all.filter(x => x.created > since && x.status !== "done" && !x.repeat);
  const plan = all.filter(needsPlan), days = {}; for (const x of all) if (x.due >= dubaiDay() && owns(x, ME) && !["done", "hold"].includes(x.status)) days[x.due] = (days[x.due] || 0) + 1;
  return { backup: { link: `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "localhost:3000"}/x/backup/${t}`, name: backupName(now()), tasks_visible: all.length, last_saved: last }, new_tasks: fresh.map(x => ({ id: x.id, title: x.title, project: x.project, about: x.about, owner: x.owner })), no_date: plan.map(x => ({ id: x.id, title: x.title, project: x.project, status: x.status, now: x.now, ask: x.ask, next: x.next })), his_tasks_per_day: days, all_tasks: all.map(x => `${x.id} · ${x.title} · ${x.project} · ${x.status}`),
    what_to_do: "1. Download the link and save the file, unchanged, in the private Drive folder My Tasks backups. 2. Compare new_tasks with all_tasks. For a real repeat in other words (same work, same result), call suggest_merge. 3. Only after the file is in Drive, call this again with saved: the file name." + (plan.length ? ` 4. no_date: ${PLAN_HOW} his_tasks_per_day shows which days are full already.` : "") };
}

// ---------- website API ----------
const OPEN_PREVIEW = process.env.VERCEL_ENV === "preview" && !process.env.APP_PASSWORD;
async function sha(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return Buffer.from(b).toString("hex"); }
const token = () => sha(`my-tasks:${process.env.APP_PASSWORD}`);
const eq = (a, b) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
function cookie(req, n) { const m = (req.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${n}=([^;]+)`)); return m ? m[1] : ""; }

// A colleague's cookie names them and proves they hold their current key. Switching a key off, or making a new one, signs them out.
const memberToken = m => sha(`site:${m.hash}`);
async function whoIs(req) {
  if (OPEN_PREVIEW) return ME;
  const c = cookie(req, "mt"); if (!c) return null;
  if (process.env.APP_PASSWORD && eq(c, await token())) return ME;
  const dot = c.lastIndexOf("."); if (dot < 1) return null;
  let name = ""; try { name = decodeURIComponent(c.slice(0, dot)); } catch { return null; }
  const m = (await teamList()).find(x => x.name === name && !x.off);
  return m && eq(c.slice(dot + 1), await memberToken(m)) ? m.name : null;
}
async function site(req, url, path) {
  const at = path.match(/^projects\/(.+)(\/[a-z]+)$/); if (at) path = `projects/${encodeURIComponent(nowName(decodeURIComponent(at[1])))}${at[2]}`; // a page that still has the old name
  const read = req.json.bind(req); req.json = async () => nowIn(await read()); // so does what it sends
  const signIn = v => Response.json({ ok: true }, { headers: { "Set-Cookie": `mt=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=7776000${url.protocol === "https:" ? "; Secure" : ""}` } });
  if (path === "login" && req.method === "POST") {
    const { password = "" } = await req.json().catch(() => ({})), given = String(password).trim();
    if (process.env.APP_PASSWORD && eq(await sha(String(password)), await sha(process.env.APP_PASSWORD))) return signIn(await token());
    const m = await teamByKey(((given.replace(/%[0-9a-f]{2}/gi, " ").match(/[0-9a-f]{48}/i) || [])[0] || "").toLowerCase()); // the key can sit anywhere in what was pasted: a link, or the whole message
    return m ? signIn(`${encodeURIComponent(m.name)}.${await memberToken(m)}`) : Response.json({ error: "Wrong password" }, { status: 401 });
  }
  if (path.startsWith("backup/") && req.method === "GET") return backupByTicket(path.slice(7));
  if (path === "logout") return Response.json({ ok: true }, { headers: { "Set-Cookie": "mt=; Path=/; Max-Age=0" } });
  const who = await whoIs(req);
  if (!who) return Response.json({ error: "Sign in" }, { status: 401 });
  try {
    let m;
    if (path === "all" && req.method === "GET") {
      const mine = who === ME, team = mine ? await teamList() : [];
      const projects = await listProjects(who);
      return Response.json({ me: who, tasks: await listTasks({}, who), projects, leads: await leads.list(who), questions: mine ? await allQ() : [], locks: mine ? await locksPublic(projects) : null, trash: await trash.list(who), comments: await talk.list(who), order: await dayOrder(who), prefs: await myPrefs(who), pics: await pictures.list(who, projects, mine), backup: mine ? await lastBackup() : undefined, team: team.map(teamPublic), away: mine ? await awayList() : undefined });
    }
    if (path === "picture" && req.method === "POST") return Response.json(await pictures.save(who, (await req.json()).data)); // always your own
    if ((m = path.match(/^pic\/([0-9a-f]{24})$/)) && req.method === "GET") return await pictures.show(m[1], await pictures.list(who, who === ME ? [] : await listProjects(who), who === ME));
    if (path === "prefs" && req.method === "POST") return Response.json(await setPrefs(who, await req.json()));
    if (path === "order" && req.method === "POST") return Response.json(await setOrder(who, await req.json()));
    // Moves several tasks at once: today's leftovers to tomorrow, and back with Undo
    if (path === "move" && req.method === "POST") { const { items } = await req.json(), out = []; for (const x of (Array.isArray(items) ? items : []).slice(0, 100)) out.push(await updateTask(who, Number(x.id), { due: x.due || "" })); return Response.json(out); }
    if (path === "tasks" && req.method === "POST") { const { force, different, ...b } = await req.json(); return Response.json(await createTask(who, b, who, { force: !!force })); }
    if ((m = path.match(/^tasks\/(\d+)$/)) && req.method === "PATCH") return Response.json(await updateTask(who, m[1], await req.json()));
    if ((m = path.match(/^tasks\/(\d+)\/msg$/)) && req.method === "POST") { const b = await req.json(); return Response.json(await postMessage(who, m[1], b.text, { voice: b.voice })); }
    if ((m = path.match(/^tasks\/(\d+)\/unsend$/)) && req.method === "POST") return Response.json(await unsendTask(who, m[1]));
    if ((m = path.match(/^tasks\/(\d+)\/seen$/)) && req.method === "POST") return Response.json(await seenTask(who, m[1]));
    if ((m = path.match(/^projects\/(.+)\/view$/)) && req.method === "POST") { const b = await req.json(); return Response.json(await leads.setView(who, decodeURIComponent(m[1]), b.view, !!b.on)); }
    if (path === "trash/seen" && req.method === "POST") { const b = await req.json(); return Response.json(await trash.seen(who, b.items, !!b.back)); }
    if (path === "comments" && req.method === "POST") return Response.json(await talk.add(who, await req.json()));
    if (path === "comments/seen" && req.method === "POST") { const b = await req.json(); return Response.json(await talk.seen(who, b.ids, !!b.back)); }
    if ((m = path.match(/^comments\/(\d+)$/)) && req.method === "PATCH") return Response.json(await talk.off(who, m[1], (await req.json()).off));
    if (path === "leads" && req.method === "POST") { const { project, ...b } = await req.json(); return Response.json((await leads.add(who, project, [b])).added[0]); }
    if ((m = path.match(/^leads\/(\d+)$/)) && req.method === "PATCH") { const b = await req.json(); return Response.json(b.view ? await steps.change(who, m[1], b) : await leads.update(who, m[1], b)); }
    if (who !== ME) return Response.json({ error: "Only Muhammad can do this." }, { status: 403 }); // everything below is his
    if ((m = path.match(/^projects\/(.+)\/rename$/)) && req.method === "POST") return Response.json({ name: (await renameProject(decodeURIComponent(m[1]), (await req.json()).to)).name });
    if ((m = path.match(/^projects\/(.+)\/archive$/)) && req.method === "POST") return Response.json(await archiveProject(decodeURIComponent(m[1]), !!(await req.json()).on));
    if ((m = path.match(/^tasks\/(\d+)\/merge$/)) && req.method === "POST") { const b = await req.json(); return Response.json(b.undo ? await unmergeTask(m[1]) : await mergeTask(m[1])); }
    if ((m = path.match(/^tasks\/(\d+)\/apart$/)) && req.method === "POST") { const b = await req.json(); return Response.json(await keepApart(m[1], b.back)); }
    if ((m = path.match(/^tasks\/(\d+)\/tell$/)) && req.method === "POST") { const b = await req.json(); return Response.json(b.cancel ? await cancelTell(m[1]) : await approveTell(m[1], b)); }
    if ((m = path.match(/^projects\/(.+)\/share$/)) && req.method === "POST") { const b = await req.json(); return Response.json(await shareProject(decodeURIComponent(m[1]), b.name, !!b.on)); }
    if ((m = path.match(/^projects\/(.+)\/unsend$/)) && req.method === "POST") return Response.json(await unsendProject(decodeURIComponent(m[1])));
    if ((m = path.match(/^projects\/(.+)\/msg$/)) && req.method === "POST") { const b = await req.json(); return Response.json(await projectMessage(ME, decodeURIComponent(m[1]), b.text, { voice: b.voice })); }
    if ((m = path.match(/^projects\/(.+)\/seen$/)) && req.method === "POST") { const pr = await hisProject(decodeURIComponent(m[1])); if (pr.news) { pr.news = false; await saveProject(pr); } return Response.json(pr); }
    if ((m = path.match(/^questions\/(\d+)$/)) && req.method === "PATCH") return Response.json(await updateQuestion(ME, m[1], await req.json()));
    if (path === "questions" && req.method === "POST") { const b = await req.json(); const r = await addQuestion(ME, b); return Response.json(await oneQ(r.number)); }
    if (path === "locks" && req.method === "POST") { const b = await req.json(); await redis("HSET", "mt:meta", "lockall", b.all ? "1" : ""); await log(ME, b.all ? "locked the notes of every project" : "unlocked the projects that have no code"); return Response.json(await locksPublic()); }
    if ((m = path.match(/^locks\/(\d+)$/)) && req.method === "POST") return Response.json(await setLock(m[1], await req.json()));
    if (path === "backup" && req.method === "GET") return asFile(await makeBackup());
    if (path === "restore" && req.method === "POST") return Response.json(await restore(await req.json()));
    if (path === "team" && req.method === "GET") return Response.json({ team: (await teamList()).map(teamPublic), base: `${url.origin}/mcp/` });
    if (path === "team" && req.method === "POST") {
      const b = await req.json(), r = await makeTeamKey(b.name, b.projects, b.isNew);
      if (b.share) await shareProject(b.share, r.name, true);
      return Response.json({ ...teamPublic(r), key: r.key, url: `${url.origin}/mcp/${r.key}`, site: `${url.origin}/#key=${r.key}` });
    }
    if ((m = path.match(/^team\/(.+)$/)) && req.method === "PATCH") { const b = await req.json(), n = decodeURIComponent(m[1]); return Response.json(teamPublic(await ("gone" in b ? setTeamGone(n, b.gone) : setTeamOff(n, b.off)))); }
    if (path === "connector") return Response.json({ url: process.env.MCP_KEY ? `${url.origin}/mcp/${process.env.MCP_KEY}` : "" });
  } catch (e) {
    if (e instanceof SameError) return Response.json({ error: e.message, same: e.same }, { status: 409 });
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    console.error(e); return Response.json({ error: String(e.message || e) }, { status: 500 });
  }
  return Response.json({ error: "Not found" }, { status: 404 });
}

async function handle(req) {
  const url = new URL(req.url); await readNames();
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
