// My Tasks: one Vercel function.
//   /x/...      the website's API (needs the login cookie)
//   /mcp/<KEY>  the Claude connector (MCP over plain HTTP)
// Tasks live in Upstash Redis (added from Vercel's Storage tab).
// Settings (Vercel → Project → Settings → Environment Variables):
//   APP_PASSWORD  the password for the website
//   MCP_KEY       a long random word; it is the lock on the Claude connector
import seed from "./_seed.js";

const STATUSES = ["todo", "doing", "check", "done"];
const WORD = { todo: "To do", doing: "Doing", check: "Check", done: "Done" };
const now = () => new Date().toISOString();
class UserError extends Error {}

// ---------- storage ----------
// Upstash REST API; falls back to memory when no database is set (local testing only).
const R_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const R_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const mem = new Map();
async function redis(...cmd) {
  if (!R_URL) {
    if (process.env.VERCEL) throw new Error("No database connected. Add Upstash Redis in Vercel's Storage tab.");
    const [op, key, ...a] = cmd;
    const h = mem.get(key) || new Map(); mem.set(key, h);
    if (op === "HGETALL") return [...h.entries()].flat();
    if (op === "HGET") return h.get(a[0]) ?? null;
    if (op === "HSET") { for (let i = 0; i < a.length; i += 2) h.set(a[i], a[i + 1]); return 1; }
    if (op === "INCR") { const v = (Number(h.get("v")) || 0) + 1; h.set("v", v); return v; }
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
    for (const t of seed) await save({ ...t, id: await redis("INCR", "mt:seq"), created: now(), updated: now(), by: "Start" });
  }
  seeded = true;
}
const save = t => redis("HSET", "mt:tasks", String(t.id), JSON.stringify(t));
async function all() {
  await ensureSeed();
  const flat = (await redis("HGETALL", "mt:tasks")) || [];
  const out = [];
  for (let i = 1; i < flat.length; i += 2) out.push(JSON.parse(flat[i]));
  return out;
}
async function one(id) {
  await ensureSeed();
  const v = await redis("HGET", "mt:tasks", String(Number(id)));
  if (!v) throw new UserError(`No task with id ${id}.`);
  return JSON.parse(v);
}
async function log(who, what) {
  await redis("LPUSH", "mt:log", JSON.stringify({ at: now(), who, what }));
  await redis("LTRIM", "mt:log", 0, 199);
}

// ---------- task logic (website and Claude use the same functions) ----------
const clean = (s, n = 300) => String(s ?? "").trim().slice(0, n);
function normStatus(s) {
  const v = clean(s).toLowerCase().replace(/[\s_-]+/g, "");
  const map = { todo: "todo", next: "todo", open: "todo", doing: "doing", running: "doing", inprogress: "doing", now: "doing", check: "check", review: "check", needsreview: "check", done: "done", complete: "done", completed: "done", finished: "done" };
  if (!(v in map)) throw new UserError(`Unknown status "${s}". Use: ${STATUSES.join(", ")}.`);
  return map[v];
}
const ORDER = { check: 0, doing: 1, todo: 2, done: 3 };
async function listTasks(f = {}) {
  let t = (await all()).filter(x => f.include_archived || !x.archived);
  if (f.status) { const s = normStatus(f.status); t = t.filter(x => x.status === s); }
  if (f.project) t = t.filter(x => x.project.toLowerCase() === clean(f.project).toLowerCase());
  if (f.search) { const q = clean(f.search).toLowerCase(); t = t.filter(x => `${x.title} ${x.about} ${x.project}`.toLowerCase().includes(q)); }
  return t.sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.updated.localeCompare(a.updated));
}
async function createTask(who, a) {
  const title = clean(a.title);
  if (!title) throw new UserError("A task needs a title.");
  const t = { id: await redis("INCR", "mt:seq"), title, about: clean(a.about), project: clean(a.project, 60) || "General", status: a.status ? normStatus(a.status) : "todo", created: now(), updated: now(), by: who };
  await save(t); await log(who, `added “${t.title}”`);
  return t;
}
async function updateTask(who, id, a) {
  const t = await one(id), said = [];
  for (const k of ["title", "about", "project"]) {
    if (a[k] == null) continue;
    let v = clean(a[k], k === "project" ? 60 : 300);
    if (k === "title" && !v) throw new UserError("Title can't be empty.");
    if (k === "project" && !v) v = "General";
    if (v !== t[k]) { t[k] = v; said.push(k === "about" ? "edited what it's for" : `${k} → ${v}`); }
  }
  if (a.status != null) { const s = normStatus(a.status); if (s !== t.status) { t.status = s; said.push(`moved to ${WORD[s]}`); } }
  if (a.archived != null && !!a.archived !== !!t.archived) { t.archived = !!a.archived; said.push(t.archived ? "archived" : "restored"); }
  if (!said.length) return t;
  t.updated = now(); t.by = who;
  await save(t); await log(who, `${said.join(", ")} · “${t.title}”`);
  return t;
}

// ---------- Claude connector (MCP) ----------
const F = { title: { type: "string" }, about: { type: "string", description: "One line: what the task is for" }, project: { type: "string", description: "Which project, e.g. Majlis, WPS 2026, Personal" }, status: { type: "string", enum: STATUSES } };
const TOOLS = [
  { name: "list_tasks", description: "List Muhammad's tasks. Statuses: todo, doing, check (finished, waiting for his OK), done. Sorted check, doing, todo, done. All filters optional.", inputSchema: { type: "object", properties: { status: F.status, project: F.project, search: { type: "string" }, include_archived: { type: "boolean" } } }, annotations: { title: "List tasks", readOnlyHint: true } },
  { name: "add_task", description: "Add a task to Muhammad's list. Only title is needed; add about (what it's for) and project when known. Search first so you don't add a duplicate.", inputSchema: { type: "object", properties: F, required: ["title"] }, annotations: { title: "Add task" } },
  { name: "add_tasks", description: "Add several tasks at once.", inputSchema: { type: "object", properties: { tasks: { type: "array", items: { type: "object", properties: F, required: ["title"] } } }, required: ["tasks"] }, annotations: { title: "Add tasks" } },
  { name: "update_task", description: "Change a task: title, about, project, status or archived. Send only what changes. When work is finished but Muhammad hasn't approved it, use status check, not done.", inputSchema: { type: "object", properties: { id: { type: "number" }, ...F, archived: { type: "boolean" } }, required: ["id"] }, annotations: { title: "Update task", destructiveHint: false } },
  { name: "recent_changes", description: "The latest changes to the list, newest first.", inputSchema: { type: "object", properties: {} }, annotations: { title: "Recent changes", readOnlyHint: true } },
];
const INSTRUCTIONS = "Muhammad's personal task list (temporary, until Majlis is ready). Chats in any of his projects use it to keep his tasks current. Statuses: todo, doing, check (finished, waiting for his OK), done (only after he approves). Always set project, and a short 'about' line saying what the task is for. Search before adding to avoid duplicates. Tell him in one line what you changed.";
async function runTool(name, a = {}) {
  const who = "Claude";
  if (name === "list_tasks") { const t = await listTasks(a); return { count: t.length, tasks: t.map(({ created, ...x }) => x) }; }
  if (name === "add_task") return createTask(who, a);
  if (name === "add_tasks") {
    if (!Array.isArray(a.tasks) || !a.tasks.length || a.tasks.length > 50) throw new UserError("Send 1 to 50 tasks.");
    const out = []; for (const t of a.tasks) out.push(await createTask(who, t)); return { added: out.map(t => ({ id: t.id, title: t.title })) };
  }
  if (name === "update_task") { const { id, ...rest } = a; return updateTask(who, id, rest); }
  if (name === "recent_changes") return (await redis("LRANGE", "mt:log", 0, 29)).map(x => JSON.parse(x));
  throw new UserError(`Unknown tool ${name}.`);
}
async function rpc(msg) {
  const { id, method, params = {} } = msg || {};
  const ok = result => ({ jsonrpc: "2.0", id, result });
  try {
    if (method === "initialize") {
      const v = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"].includes(params.protocolVersion) ? params.protocolVersion : "2025-06-18";
      return ok({ protocolVersion: v, capabilities: { tools: {} }, serverInfo: { name: "my-tasks", title: "My Tasks", version: "1.0.0" }, instructions: INSTRUCTIONS });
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
  if (!process.env.APP_PASSWORD || !eq(cookie(req, "mt"), await token())) return Response.json({ error: "Sign in" }, { status: 401 });
  const who = "Muhammad";
  try {
    if (path === "tasks" && req.method === "GET") return Response.json(await listTasks({ include_archived: false }));
    if (path === "tasks" && req.method === "POST") return Response.json(await createTask(who, await req.json()));
    const m = path.match(/^tasks\/(\d+)$/);
    if (m && req.method === "PATCH") return Response.json(await updateTask(who, m[1], await req.json()));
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
