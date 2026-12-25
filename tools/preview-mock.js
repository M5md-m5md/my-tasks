(function(){
window.__showWins = true;
const DATA = __DATA__;
const now = () => new Date().toISOString();
const clone = x => JSON.parse(JSON.stringify(x));
let seq = DATA.tasks.length;
const WORD = { todo: "To do", doing: "Doing", hold: "On hold", check: "Check", done: "Done" };
const proj = name => { let p = DATA.projects.find(x => x.name.toLowerCase() === name.toLowerCase()); if (!p) { p = { name, roadmap: [], files: [] }; DATA.projects.push(p); } return p; };
const listProjects = () => { const live = DATA.tasks.filter(t => !t.archived); const names = new Set(DATA.projects.map(p => p.name.toLowerCase())); live.forEach(t => { if (!names.has(t.project.toLowerCase())) { proj(t.project); names.add(t.project.toLowerCase()); } }); return DATA.projects.map(p => ({ ...p, open: live.filter(t => t.project.toLowerCase() === p.name.toLowerCase() && t.status !== "done" && t.status !== "hold").length })).sort((a, b) => b.open - a.open); };
const ok = d => new Response(JSON.stringify(clone(d)), { status: 200, headers: { "Content-Type": "application/json" } });
const hist = (t, text) => { t.history = [...(t.history || []), { at: now(), by: "Muhammad", text }]; };
const real = window.fetch.bind(window);
window.fetch = async (url, opt = {}) => {
  const u = String(url); if (!u.startsWith("/x/")) return real(url, opt);
  const p = u.slice(3), m = opt.method || "GET", b = opt.body ? JSON.parse(opt.body) : {};
  let x;
  if (p === "all") return ok({ tasks: DATA.tasks.filter(t => !t.archived), projects: listProjects(), questions: DATA.questions || [], team: DATA.team || [] });
  if ((x = p.match(/^questions\/(\d+)$/))) { const q = DATA.questions.find(q => q.id == x[1]); for (const k in b) { if (k === "answer") { q.answer = b.answer; if (b.answer && b.status == null && q.status !== "saved") q.status = "answered"; } else q[k] = b[k]; } q.history = [...(q.history || []), { at: now(), by: "Muhammad", text: "updated" }]; return ok(q); }
  if (p === "team" && m === "POST") { const key = "preview-key-not-real"; const r = { name: b.name, projects: String(b.projects || "Majlis").split(",").map(s => s.trim()).filter(Boolean), created: now(), off: false }; DATA.team = [...DATA.team.filter(t => t.name.toLowerCase() !== r.name.toLowerCase()), r]; return ok({ ...r, key, url: "https://my-tasks-sandy-delta.vercel.app/mcp/(the real key shows here)" }); }
  if ((x = p.match(/^team\/(.+)$/))) { const t = DATA.team.find(t => t.name === decodeURIComponent(x[1])); t.off = !!b.off; return ok(t); }
  if (p === "connector") return ok({ url: "Preview only: the live site shows your real connector address here." });
  if (p === "logout" || p === "login") return ok({ ok: true });
  if (p === "tasks" && m === "POST") { const t = { id: ++seq, title: b.title, about: "", project: b.project || "General", status: "todo", due: b.due || "", owner: b.owner || "", notes: "", source: "", created: now(), updated: now(), by: "Muhammad", msgs: [], waiting: false, news: false, history: [{ at: now(), by: "Muhammad", text: "Created" }] }; DATA.tasks.unshift(t); return ok(t); }
  if ((x = p.match(/^tasks\/(\d+)$/))) { const t = DATA.tasks.find(t => t.id == x[1]); const said = []; for (const k in b) { if (t[k] !== b[k]) { t[k] = b[k]; if (k === "status") { if (b[k] === "done") t.doneAt = now(); else delete t.doneAt; } said.push(k === "status" ? "moved to " + WORD[b[k]] : k === "notes" ? "updated the details" : k === "due" ? (b[k] ? "due " + b[k] : "no due date") : k === "owner" ? (b[k] ? "assigned to " + b[k] : "assigned to you") : k === "star" ? (b[k] ? "added to Top 3" : "removed from Top 3") : k === "about" ? "edited what it's for" : k + " → " + b[k]); } } if (said.length) { hist(t, said.join(", ")); t.updated = now(); } return ok(t); }
  if ((x = p.match(/^tasks\/(\d+)\/msg$/))) { const t = DATA.tasks.find(t => t.id == x[1]); t.msgs.push({ from: "Muhammad", text: b.text, at: now(), ...(b.voice ? { voice: true } : {}) }); t.waiting = true; return ok(t); }
  const drop = o => { const ms = o.msgs || []; let lc = -1; ms.forEach((m, i) => { if (m.from === "Claude") lc = i; }); let ix = -1; for (let i = ms.length - 1; i > lc; i--) if (ms[i].from === "Muhammad") { ix = i; break; } if (ix < 0 || !o.waiting) return null; const [g] = ms.splice(ix, 1); o.waiting = ms.slice(lc + 1).some(m => m.from === "Muhammad"); return g; };
  if ((x = p.match(/^tasks\/(\d+)\/unsend$/))) { const t = DATA.tasks.find(t => t.id == x[1]); const g = drop(t); if (!g) return new Response('{"error":"Claude has already picked this up, so it can\'t be cancelled."}', { status: 400 }); return ok({ ...t, unsent: g.text }); }
  if ((x = p.match(/^projects\/(.+)\/unsend$/))) { const pr = proj(decodeURIComponent(x[1])); const g = drop(pr); if (!g) return new Response('{"error":"Already picked up."}', { status: 400 }); return ok({ ...pr, unsent: g.text }); }
  if ((x = p.match(/^tasks\/(\d+)\/seen$/))) { const t = DATA.tasks.find(t => t.id == x[1]); t.news = false; return ok(t); }
  if ((x = p.match(/^projects\/(.+)\/msg$/))) { const pr = proj(decodeURIComponent(x[1])); pr.msgs = [...(pr.msgs || []), { from: "Muhammad", text: b.text, at: now() }]; pr.waiting = true; return ok(pr); }
  if ((x = p.match(/^projects\/(.+)\/seen$/))) { const pr = proj(decodeURIComponent(x[1])); pr.news = false; return ok(pr); }
  return new Response('{"error":"Not found"}', { status: 404 });
};
try { const k = "mt"; const s = JSON.parse(localStorage.getItem(k) || "{}"); } catch (e) {}
})();
