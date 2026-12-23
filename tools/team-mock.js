// Fake in-memory server for the team mockups. All tasks here are samples.
(function(){
const now = () => new Date().toISOString(), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const day = n => { if (n == null) return ""; const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const clone = x => JSON.parse(JSON.stringify(x));
let seq = 0;
const T = (owner, project, title, status, due, o = {}) => ({ id: ++seq, title, about: "", notes: "", project, status, due: day(due), owner, giver: owner, source: "", source_chat: "", source_text: "", now: "", ask: "", next: "", created: ago(40), updated: ago(2), by: owner, msgs: [], waiting: false, news: false, star: false, history: [{ at: ago(40), by: o.giver || owner, text: "Created" }], ...(status === "done" ? { doneAt: ago(1) } : {}), ...o });
const M = "Muhammad", SA = "Salem", AB = "Abey", HA = "Haleema";
const DB = window.__DB = {
  viewer: M,
  people: [M, SA, AB, HA],
  access: { "Majlis": [M, SA, AB], "DirectFlow": [M, SA], "NEP": [M, HA], "Management": [M], "Salem's own list": [SA], "Abey's own list": [AB], "Haleema's own list": [HA] },
  lead: { "Majlis": M, "DirectFlow": M, "NEP": M, "Management": M, "Salem's own list": SA, "Abey's own list": AB, "Haleema's own list": HA },
  projects: [
    { name: "Majlis", files: [], roadmap: [{ name: "Design", note: "Done", state: "done" }, { name: "Plan", note: "December", state: "now" }, { name: "Internal use", note: "Jan to Feb", state: "next" }, { name: "Everyone on Majlis", note: "March", state: "next" }] },
    { name: "DirectFlow", files: [], roadmap: [] }, { name: "NEP", files: [], roadmap: [] }, { name: "Management", files: [], roadmap: [] },
    { name: "Salem's own list", files: [], roadmap: [] }, { name: "Abey's own list", files: [], roadmap: [] }, { name: "Haleema's own list", files: [], roadmap: [] } ],
  tasks: [
    T(M, "Majlis", "Choose the pilot team", "doing", 0, { star: true, about: "Pick the first people to try Majlis.", now: "2 teams are on the shortlist.", ask: "Pick 1 team today.", next: "Salem sets up their accounts." }),
    T(M, "Majlis", "Approve the login screen", "check", 0, { about: "Last look before it goes into the app.", now: "The design is ready.", ask: "Say yes, or say what to change.", next: "Salem builds it." }),
    T(M, "DirectFlow", "Send the welcome pack to the new client", "todo", 1),
    T(M, "NEP", "Review the January content plan", "todo", 1),
    T(M, "Management", "Finish the 2027 budget", "todo", 0),
    T(M, "Management", "Prepare salary reviews", "todo", 4),
    T(M, "Majlis", "Write the privacy notice", "todo", 6),
    T(M, "Majlis", "Call the trademark lawyer", "done", 0),
    T(SA, "Majlis", "Build the new login screen", "doing", 0, { giver: M, about: "Email and password sign-in for the iPhone app.", now: "The screen works. The error messages are left.", ask: "Finish the error messages today.", next: "Muhammad tests it on an iPhone.", msgs: [{ from: M, text: "Can we show the error in red under the box?", at: ago(5) }, { from: SA, text: "Yes. I will add it today.", at: ago(4) }] }),
    T(SA, "Majlis", "Send the week-by-week plan", "todo", -1, { giver: M, about: "The build plan for January and February.", now: "The January part is written.", ask: "Add the February weeks.", next: "Muhammad and Abey agree the dates." }),
    T(SA, "Majlis", "Fix slow photo uploads", "todo", 0),
    T(SA, "DirectFlow", "Move the site to the new server", "todo", 2),
    T(SA, "Majlis", "Set up message search", "todo", 5),
    T(SA, "Salem's own list", "Renew my laptop warranty", "todo", 1),
    T(SA, "Majlis", "Turn on two-step sign-in", "done", 0),
    T(AB, "Majlis", "Test voice notes in Arabic", "doing", 0, { about: "Check that the AI understands Arabic voice notes.", now: "18 of 30 test notes are done.", ask: "Finish the last 12 notes.", next: "Abey shares the results with the team." }),
    T(AB, "Majlis", "Compare 3 AI prices", "todo", 1, { giver: M }),
    T(AB, "Majlis", "Write the reminder rules", "todo", 3),
    T(AB, "Abey's own list", "Book the training course", "todo", 2),
    T(HA, "NEP", "Design 6 Instagram covers", "doing", 0, { giver: M, about: "Covers for the approved highlights plan.", now: "4 of 6 covers are ready.", ask: "Finish the last 2 covers.", next: "Muhammad checks all 6." }),
    T(HA, "NEP", "Collect the mentor photos", "todo", -2, { now: "9 of 12 photos are in.", ask: "Ask the last 3 mentors.", next: "The covers can be finished." }),
    T(HA, "NEP", "Schedule next week's posts", "todo", 2),
    T(HA, "Haleema's own list", "Update my portfolio", "todo", 4) ] };
const WORD = { todo: "To do", doing: "Doing", check: "Check", done: "Done" };
const V = () => DB.viewer;
const canSee = t => t.owner === V() || t.giver === V() || (DB.access[t.project] || [V()]).includes(V());
const out = t => ({ ...t, owner: t.owner === V() ? "" : t.owner });
const ok = d => new Response(JSON.stringify(clone(d)), { status: 200, headers: { "Content-Type": "application/json" } });
const bad = e => new Response(JSON.stringify({ error: e }), { status: 400 });
const vis = () => DB.tasks.filter(t => !t.archived && canSee(t));
const projects = () => DB.projects.filter(p => (DB.access[p.name] || [V()]).includes(V())).map(p => ({ ...p, open: vis().filter(t => t.project === p.name && t.status !== "done").length }));
const log = (t, text) => { t.history.push({ at: now(), by: V(), text }); t.updated = now(); };
const real = window.fetch.bind(window);
window.fetch = async (url, opt = {}) => {
  const u = String(url); if (!u.startsWith("/x/")) return real(url, opt);
  const p = u.slice(3), m = opt.method || "GET", b = opt.body ? JSON.parse(opt.body) : {}; let x;
  const one = id => DB.tasks.find(t => t.id == id);
  if (p === "all") return ok({ tasks: vis().map(out), projects: projects(), questions: [], team: [] });
  if (p === "connector") return ok({ url: "Mockup only: the live site shows your private address here." });
  if (p === "login" || p === "logout") return ok({ ok: true });
  if (p === "tasks" && m === "POST") {
    const owner = DB.people.find(n => n.toLowerCase() === String(b.owner || "").toLowerCase()) || V();
    const t = T(owner, b.project || "Majlis", b.title, "todo", null, { giver: V(), due: b.due || "", created: now(), updated: now(), by: V(), notes: "", history: [{ at: now(), by: V(), text: "Created" }] });
    DB.tasks.unshift(t); return ok(out(t)); }
  if ((x = p.match(/^tasks\/(\d+)$/))) { const t = one(x[1]), said = [];
    if (t.owner !== V() && !("archived" in b) && !(t.giver === V())) return bad(`Only ${t.owner} can change this task.`);
    for (const k in b) { let v = b[k]; if (k === "owner") v = DB.people.find(n => n.toLowerCase() === String(v).trim().toLowerCase()) || V(); if (t[k] === v) continue; t[k] = v;
      if (k === "owner") t.giver = V();
      if (k === "status") { if (v === "done") t.doneAt = now(); else delete t.doneAt; }
      said.push(k === "status" ? "moved to " + WORD[v] : k === "due" ? (v ? "due " + v : "no due date") : k === "owner" ? "assigned to " + v : k === "star" ? (v ? "added to Top 3" : "removed from Top 3") : `${k} → ${v}`); }
    if (said.length) log(t, said.join(", ")); return ok(out(t)); }
  if ((x = p.match(/^tasks\/(\d+)\/msg$/))) { const t = one(x[1]); t.msgs.push({ from: V(), text: b.text, at: now() }); if (t.owner === V()) t.waiting = true; return ok(out(t)); }
  if ((x = p.match(/^tasks\/(\d+)\/unsend$/))) { const t = one(x[1]); const i = t.msgs.map(q => q.from).lastIndexOf(V()); if (i < 0) return bad("Nothing to cancel."); const [g] = t.msgs.splice(i, 1); t.waiting = false; return ok({ ...out(t), unsent: g.text }); }
  if ((x = p.match(/^tasks\/(\d+)\/seen$/))) { const t = one(x[1]); t.news = false; return ok(out(t)); }
  return bad("Not in this mockup.");
};
})();
