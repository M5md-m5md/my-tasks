
// ---------- actions ----------
let toastTimer;
function toast(text, undo) {
  document.querySelectorAll(".toast").forEach(t => t.remove());
  const el = document.createElement("div"); el.className = "toast"; el.textContent = text;
  if (undo) { const b = document.createElement("button"); b.textContent = "Undo"; b.onclick = () => { el.remove(); undo(); }; el.append(b); }
  document.body.append(el); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 4000);
}
function update(id, patch, msg) {
  const old = { ...task(id) };
  save(id, patch);
  if (msg) toast(msg, () => save(id, Object.fromEntries(Object.keys(patch).map(k => [k, old[k]]))));
}
function openTask(id) { S.open = id; S.draft = ""; S.voice = false; render(); if (task(id) && task(id).news) save(id, { news: false }); }
function closeTask() { stopRec(); S.open = null; S.menu = false; render(); }

function startRec() {
  const d = S.dict; if (!d) return;
  const box = $("#draft"); let base = box.value ? box.value.trim() + " " : "";
  d.onPartial(({ text }) => { const b = $("#draft"); if (b) { b.value = base + text; S.draft = b.value; } });
  d.onFinal(({ text }) => { base = base + text + " "; const b = $("#draft"); if (b) { b.value = base; S.draft = b.value; } });
  d.onState(({ state }) => { S.rec = state === "listening" ? d : null; const m = $(".mic"); if (m) m.classList.toggle("rec", !!S.rec); });
  d.start().catch(e => { if (e && e.code === "not_granted") { S.dict = null; render(); } else toast("Couldn't start the mic. Try again."); });
  S.voice = true;
}
function stopRec() { if (S.rec) { S.rec.stop().catch(() => {}); S.rec = null; } }

// Claude inside a task: answers and can change the board through these tools.
async function askClaude(id) {
  if (!SAMPLE) { save(id, { waiting: true }); return; }
  const t = task(id); S.thinking = id; render();
  const todayStr = new Date().toLocaleDateString("en-CA");
  const projects = S.projects.map(p => p.name);
  const changed = [];
  const tools = [
    { name: "update_task", description: "Change this task. Send only what changes. status: todo|doing|check|done. due: YYYY-MM-DD or empty. owner: empty means Muhammad himself.",
      inputSchema: { type: "object", properties: { title: { type: "string" }, about: { type: "string" }, project: { type: "string" }, status: { type: "string", enum: ["todo", "doing", "check", "done"] }, due: { type: "string" }, owner: { type: "string" } } },
      execute: async p => { const patch = {}; for (const k of ["title", "about", "project", "status", "due", "owner"]) if (p[k] !== undefined) patch[k] = String(p[k]).slice(0, 300); if (patch.due && !/^\d{4}-\d{2}-\d{2}$/.test(patch.due)) throw new Error("due must be YYYY-MM-DD"); await save(id, patch); changed.push("updated the task"); return "ok"; } },
    { name: "add_tasks", description: "Add new tasks (e.g. steps or follow-ups) to Muhammad's board.",
      inputSchema: { type: "object", properties: { tasks: { type: "array", items: { type: "object", properties: { title: { type: "string" }, about: { type: "string" }, project: { type: "string" }, due: { type: "string" }, owner: { type: "string" } }, required: ["title"] } } }, required: ["tasks"] },
      execute: async p => { const list = (p.tasks || []).slice(0, 15); for (const x of list) await create({ title: String(x.title).slice(0, 300), about: String(x.about || "").slice(0, 300), project: String(x.project || t.project).slice(0, 60), due: /^\d{4}-\d{2}-\d{2}$/.test(x.due || "") ? x.due : "", owner: String(x.owner || "").slice(0, 40), by: "Claude" }); changed.push(`added ${list.length} task${list.length > 1 ? "s" : ""}`); return "added " + list.length; } },
  ];
  const convo = (t.msgs || []).slice(-12).map(m => ({ role: m.from === "Claude" ? "assistant" : "user", content: m.text }));
  const brief = `You are Claude, Muhammad's personal assistant, inside his task board "My Tasks". He runs Eighty Six Media in Dubai and is building Majlis, a work messaging app with AI behind it. Today is ${todayStr}. Answer in short, plain, friendly words (he is not technical). Use the tools to change the board when he asks; tell him in one line what you changed. If something needs work you can't do from here (sending messages, files in other chats), say what you'll need and suggest he continues in his Claude chat. Never claim you sent anything.
Task: ${JSON.stringify({ title: t.title, about: t.about, project: t.project, status: t.status, due: t.due, owner: t.owner || "Muhammad" })}
Projects on the board: ${projects.join(", ")}`;
  const msgs = [{ role: "user", content: brief }, { role: "assistant", content: "Understood." }, ...convo];
  try {
    const r = await SAMPLE(msgs, { tools, cache: false, modelTier: "default" });
    const text = (r.text || "").trim() || (changed.length ? "Done: " + changed.join(", ") + "." : "");
    const cur = task(id);
    if (cur && text) await save(id, { msgs: [...(cur.msgs || []), { from: "Claude", text: text.slice(0, 6000), at: now() }], waiting: false, news: S.open !== id });
  } catch (e) {
    if (e && e.code === "not_granted") { SAMPLE = null; toast("Claude needs your OK to answer here."); }
    else if (e && e.code === "rate_limited") toast("Claude is busy. Try again in a minute.");
    else toast("Claude couldn't answer. Try again.");
    save(id, { waiting: true });
  }
  S.thinking = null; render();
}

document.addEventListener("click", e => {
  const el = e.target.closest("[data-view],[data-tick],[data-open],[data-act],[data-status]");
  if (!el) return;
  if (el.dataset.tick) { e.stopPropagation(); const t = task(el.dataset.tick); return update(t.id, { status: t.status === "done" ? "todo" : "done" }, t.status === "done" ? "Back to To do" : "Done"); }
  if (el.dataset.view) { S.view = el.dataset.view; remember(); S.showDone = false; window.scrollTo(0, 0); return render(); }
  if (el.dataset.open) { e.preventDefault(); return openTask(el.dataset.open); }
  if (el.dataset.status) return update(S.open, { status: el.dataset.status });
  const a = el.dataset.act;
  if (a === "x" || (a === "close" && e.target === el)) closeTask();
  if (a === "done") { S.showDone = !S.showDone; render(); }
  if (a === "mic") S.rec ? stopRec() : startRec();
  if (a === "menu") { S.menu = true; render(); }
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
  if (f.id === "add") {
    const v = $("#newtask").value.trim(); if (!v) return;
    $("#newtask").value = "";
    const id = await create({ title: v, project: f.dataset.project || "General", due: S.view === "work" ? addDays(0) : "" });
    openTask(id);
  }
  if (f.id === "say") {
    stopRec();
    const text = $("#draft").value.trim(); if (!text) return;
    const t = task(S.open), voice = S.voice; S.draft = ""; S.voice = false;
    await save(t.id, { msgs: [...(t.msgs || []), { from: "Muhammad", text: text.slice(0, 6000), at: now(), ...(voice ? { voice: true } : {}) }] });
    askClaude(t.id);
  }
});

render();
boot();
}
