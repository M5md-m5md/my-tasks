// Fake in-memory server for the team proposal. Every task here is a sample.
(function(){
const now = () => new Date().toISOString(), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const isoD = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const day = n => { if (n == null) return ""; const d = new Date(); d.setDate(d.getDate() + n); return isoD(d); };
const clone = x => JSON.parse(JSON.stringify(x));
let seq = 0;
const T = (owner, project, title, status, due, o = {}) => ({ id: ++seq, title, about: "", notes: "", project, status, due: day(due), owner, giver: owner, source: "", source_chat: "", source_text: "", now: "", ask: "", next: "", steps: [], after: 0, repeat: "", created: ago(70), updated: ago(30), by: owner, msgs: [], waiting: false, news: false, star: false, history: [{ at: ago(70), by: o.giver || owner, text: "Created" }], ...(status === "done" ? { doneAt: ago(3) } : {}), ...o });
const M = "Muhammad", SA = "Salem", AB = "Abey", HA = "Haleema", UN = "Nobody yet";
const ev = (h, by, text) => ({ at: ago(h), by, text });
const st = (...a) => a.map(x => ({ t: x.replace(/^\*/, ""), done: x[0] === "*" }));
const DB = window.__DB = {
  viewer: M, people: [M, SA, AB, HA], UN,
  access: { "Majlis": [M, SA, AB], "DirectFlow": [M, SA], "NEP": [M, HA], "Management": [M], "Salem's own list": [SA], "Abey's own list": [AB], "Haleema's own list": [HA] },
  lead: { "Majlis": M, "DirectFlow": M, "NEP": M, "Management": M, "Salem's own list": SA, "Abey's own list": AB, "Haleema's own list": HA },
  projects: [
    { name: "Majlis", files: [], roadmap: [{ name: "Design", note: "Done", state: "done" }, { name: "Plan", note: "December", state: "now" }, { name: "Internal use", note: "Jan to Feb", state: "next" }, { name: "Everyone on Majlis", note: "March", state: "next" }] },
    ...["DirectFlow", "NEP", "Management", "Salem's own list", "Abey's own list", "Haleema's own list"].map(name => ({ name, files: [], roadmap: [] }))],
  tasks: [
    T(M, "Majlis", "Choose the pilot team", "doing", 0, { star: true, about: "Pick the first people to try Majlis.", now: "2 teams are on the shortlist.", ask: "Pick 1 team today.", next: "Salem sets up their accounts." }),
    T(M, "Majlis", "Approve the login screen", "check", 0, { giver: SA, about: "Last look before it goes into the app.", now: "The design is ready.", ask: "Say yes, or say what to change.", next: "Salem builds it.", history: [ev(20, SA, "Created")] }),
    T(M, "Majlis", "Send the weekly update to the team", "todo", 2, { repeat: "week", about: "A short message on what moved this week.", now: "Claude has a draft ready.", ask: "Read it and send it.", next: "The next one appears when you finish this one." }),
    T(M, "Majlis", "Write the privacy notice", "todo", 6),
    T(M, "Majlis", "Call the trademark lawyer", "done", 0),
    T(M, "DirectFlow", "Send the welcome pack to the new client", "todo", 1),
    T(M, "NEP", "Review the January content plan", "todo", 1),
    T(M, "Management", "Finish the 2027 budget", "todo", 0, { steps: st("*Collect the 2026 numbers", "Agree the salary budget", "Send it to finance") }),
    T(M, "Management", "Prepare salary reviews", "todo", 4),
  ] };
const login = T(SA, "Majlis", "Build the new login screen", "doing", 0, { giver: M, about: "Email and password sign-in for the iPhone app.", now: "The screen works. The error messages are left.", ask: "Finish the error messages today.", next: "Muhammad tests it on an iPhone.", steps: st("*Draw the screen", "*Connect it to the server", "Write the error messages", "Test on 2 phones"), msgs: [{ from: M, to: SA, text: "Can we show the error in red under the box?", at: ago(5) }, { from: SA, to: M, text: "Yes. I will add it today.", at: ago(4) }], history: [ev(70, M, "Created"), ev(28, SA, "moved to Doing")] });
DB.tasks.push(login,
    T(SA, "Majlis", "Put the app on test phones", "todo", 1, { after: login.id, about: "The pilot team gets the app on their phones.", now: "It cannot start yet.", ask: "Start when the login screen is done.", next: "The pilot team tries it." }),
    T(SA, "Majlis", "Send the week-by-week plan", "todo", -1, { giver: M, about: "The build plan for January and February.", now: "The January part is written.", ask: "Add the February weeks.", next: "Muhammad and Abey agree the dates." }),
    T(SA, "Majlis", "Fix slow photo uploads", "todo", 0, { history: [ev(6, SA, "Created")] }),
    T(SA, "Majlis", "Set up message search", "todo", 5),
    T(SA, "Majlis", "Turn on two-step sign-in", "done", 0, { history: [ev(60, SA, "Created"), ev(3, SA, "moved to Done")] }),
    T(SA, "DirectFlow", "Move the site to the new server", "todo", 2),
    T(SA, "Salem's own list", "Renew my laptop warranty", "todo", 1),
    T(AB, "Majlis", "Test voice notes in Arabic", "doing", 0, { about: "Check that the AI understands Arabic voice notes.", now: "18 of 30 test notes are done.", ask: "Finish the last 12 notes.", next: "Abey shares the results with the team." }),
    T(AB, "Majlis", "Compare 3 AI prices", "check", 1, { giver: M, about: "Find the best price for the AI.", now: "The comparison is ready.", ask: "Wait for the answer.", next: "Muhammad picks 1.", history: [ev(70, M, "Created"), ev(5, AB, "moved to Check")] }),
    T(AB, "Majlis", "Write the reminder rules", "todo", 3),
    T(AB, "Majlis", "Connect the calendar", "hold", null, { now: "Paused until the login screen is live." }),
    T(AB, "Abey's own list", "Book the training course", "todo", 2),
    T(UN, "Majlis", "Write the help page", "todo", 4, { giver: M, about: "A short page for new users.", now: "Nobody has started." , history: [ev(8, M, "Created")] }),
    T(UN, "Majlis", "Take photos for the app store", "todo", null, { giver: M, about: "5 clean pictures of the app.", now: "Nobody has started." }),
    T(UN, "NEP", "Find a photographer", "todo", 3, { giver: M }),
    T(HA, "NEP", "Design 6 Instagram covers", "doing", 0, { giver: M, about: "Covers for the approved highlights plan.", now: "4 of 6 covers are ready.", ask: "Finish the last 2 covers.", next: "Muhammad checks all 6." }),
    T(HA, "NEP", "Collect the mentor photos", "todo", -2, { now: "9 of 12 photos are in.", ask: "Ask the last 3 mentors.", next: "The covers can be finished." }),
    T(HA, "NEP", "Schedule next week's posts", "todo", 2, { repeat: "week" }),
    T(HA, "Haleema's own list", "Update my portfolio", "todo", 4));
const WORD = { todo: "To do", doing: "Doing", hold: "On hold", check: "Check", done: "Done" };
const V = () => DB.viewer;
const canSee = t => t.owner === V() || (DB.access[t.project] || [V()]).includes(V()) || (t.giver === V() && t.owner !== UN);
const out = t => ({ ...t, owner: t.owner === V() ? "" : t.owner, msgs: t.msgs.filter(m => m.to !== "Claude" || m.from === V()) }); // notes to Claude stay private
const ok = d => new Response(JSON.stringify(clone(d)), { status: 200, headers: { "Content-Type": "application/json" } });
const bad = e => new Response(JSON.stringify({ error: e }), { status: 400 });
const vis = () => DB.tasks.filter(t => !t.archived && canSee(t));
const projects = () => DB.projects.filter(p => (DB.access[p.name] || [V()]).includes(V())).map(p => ({ ...p, open: vis().filter(t => t.project === p.name && t.status !== "done" && t.status !== "hold").length }));
const who = v => { const s = String(v || "").trim().toLowerCase(); return s === UN.toLowerCase() ? UN : DB.people.find(n => n.toLowerCase() === s) || V(); };
const canEdit = t => t.owner === V() || t.giver === V() || t.owner === UN || DB.lead[t.project] === V();
const nextDue = (d, r) => { const x = new Date((d || day(0)) + "T12:00"); if (r === "day") x.setDate(x.getDate() + 1); if (r === "week") x.setDate(x.getDate() + 7); if (r === "month") x.setMonth(x.getMonth() + 1); return isoD(x); };
DB.nextDue = nextDue;
const real = window.fetch.bind(window);
window.fetch = async (url, opt = {}) => {
  const u = String(url); if (!u.startsWith("/x/")) return real(url, opt);
  const p = u.slice(3), m = opt.method || "GET", b = opt.body ? JSON.parse(opt.body) : {}; let x;
  const one = id => DB.tasks.find(t => t.id == id);
  if (p === "all") return ok({ tasks: vis().map(out), projects: projects(), questions: [], team: [] });
  if (p === "connector") return ok({ url: "Sample only: the live site shows your private address here." });
  if (p === "login" || p === "logout") return ok({ ok: true });
  if (p === "tasks" && m === "POST") {
    const t = T(who(b.owner), b.project || "Majlis", b.title, b.status || "todo", null, { giver: V(), due: b.due || "", created: now(), updated: now(), by: V(), history: [{ at: now(), by: V(), text: "Created" }] });
    DB.tasks.unshift(t); return ok(out(t)); }
  if ((x = p.match(/^tasks\/(\d+)$/))) { const t = one(x[1]), said = [];
    if (!canEdit(t)) return bad(`Only ${t.owner} can change this task.`);
    for (const k in b) { let v = k === "owner" ? who(b[k]) : b[k]; if (JSON.stringify(t[k]) === JSON.stringify(v)) continue;
      if (k === "status") {
        if (v === "done") { t.doneAt = now(); if (t.repeat && !t.nextId) { const n = T(t.owner, t.project, t.title, "todo", null, { ...clone({ giver: t.giver, about: t.about, next: t.next, repeat: t.repeat, steps: t.steps.map(s => ({ ...s, done: false })) }), due: nextDue(t.due, t.repeat), created: now(), updated: now(), history: [{ at: now(), by: V(), text: "Created" }] }); DB.tasks.push(n); t.nextId = n.id; } }
        else { delete t.doneAt; if (t.nextId) { DB.tasks = DB.tasks.filter(q => q.id !== t.nextId); delete t.nextId; } }
        if (v === "hold") t.star = false; }
      if (k === "owner") { const back = t.was && t.was[0] === v ? t.was[1] : 0; t.was = [t.owner, t.giver]; if (back) t.giver = back; else if (v !== V()) t.giver = V(); }
      t[k] = v;
      said.push(k === "status" ? "moved to " + WORD[v] : k === "due" ? (v ? "due " + v : "no due date") : k === "owner" ? "assigned to " + v : k === "star" ? (v ? "added to Top 3" : "removed from Top 3") : k === "steps" ? "changed the steps" : k === "archived" ? (v ? "removed" : "restored") : k === "title" ? "title → " + v : k === "project" ? "project → " + v : "edited the task"); }
    if (said.length) { t.history.push({ at: now(), by: V(), text: said.join(", ") }); t.updated = now(); } return ok(out(t)); }
  if ((x = p.match(/^tasks\/(\d+)\/msg$/))) { const t = one(x[1]), to = b.to || "Claude"; t.msgs.push({ from: V(), to, text: b.text, at: now() }); if (to === "Claude") t.waiting = true; return ok(out(t)); }
  if ((x = p.match(/^tasks\/(\d+)\/unsend$/))) { const t = one(x[1]), i = t.msgs.map(q => q.from).lastIndexOf(V()); if (i < 0) return bad("Nothing to cancel."); const [g] = t.msgs.splice(i, 1); t.waiting = false; return ok({ ...out(t), unsent: g.text }); }
  if ((x = p.match(/^tasks\/(\d+)\/seen$/))) { const t = one(x[1]); t.news = false; return ok(out(t)); }
  return bad("Not in this sample.");
};
})();
