// A view that shows each active client of the sales pipeline with the same list of steps, such as Onboarding. Used with api/_leads.js.
// The project keeps the view and its steps in `custom`; it is a tab while `views` has its key. A client (a lead at Active) keeps only what differs, in `runs`: done, who, day, on hold.
// Another project gets its own steps through Claude (set_steps). Everyone in the project ticks and changes them; only the project's lead sets the list.
const SIZE = { part: 40, t: 80, who: 120, when: 300, how: 900 };
const slug = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export function stepsKit({ UserError, clean, same, now, normDue, saveProject, getProject, leadOf, oneAtATime, leads }) {
  const line = (s, max) => clean(s, max).replace(/\s+/g, " ");
  const viewsOf = p => (p.custom || []).filter(v => (p.views || []).includes(v.key));
  // With 1 view in the project, nobody has to name it
  function pick(p, view) {
    const on = viewsOf(p), q = clean(view, 60), v = q ? on.find(x => same(x.key, q) || same(x.name, q)) : on.length === 1 ? on[0] : null;
    if (!v) throw new UserError(!on.length ? `${p.name} has no view with steps.` : `Which view? Use: ${on.map(x => x.name).join(", ")}.`);
    return v;
  }
  function stepOf(v, step) {
    const q = clean(step, 80), s = v.steps.find(x => x.id === q) || v.steps.find(x => same(x.t, q));
    if (!s) throw new UserError(`No step "${q}" in ${v.name}. Use: ${v.steps.map(x => x.t).join(", ")}.`);
    return s;
  }
  // Names as the project spells them, joined with ", "
  function names(p, who, s) {
    const know = [leadOf(p), ...(p.members || [])], out = [];
    for (const n of line(s, SIZE.who).split(/\s*,\s*/).filter(Boolean)) { const v = same(n, "me") ? who : know.find(x => same(x, n)) || n; if (!out.some(x => same(x, v))) out.push(v); }
    return out.join(", ");
  }
  const run = (l, v) => (l.runs || {})[v.key] || {};
  const merged = (l, v) => v.steps.map(s => ({ ...s, ...((run(l, v).steps || {})[s.id] || {}) }));

  // Make the view, or replace its steps. A step that keeps its id or its name keeps its ticks
  const define = (who, name, view, list) => oneAtATime(async () => {
    const seen = await leads.open(who, name), p = await getProject(seen.name);
    if (!same(leadOf(p), who)) throw new UserError(`Only ${leadOf(p)} can set the steps of a view.`);
    if (!(p.views || []).includes("pipeline")) throw new UserError(`${p.name} needs a Sales pipeline first: the clients of this view are its Active businesses.`);
    const title = line(view, 30), old = (p.custom || []).find(v => same(v.name, title) || same(v.key, title)), key = old ? old.key : slug(title);
    if (!key || (!old && (key === "pipeline" || (p.custom || []).some(v => v.key === key)))) throw new UserError("Give the view another name.");
    if (!Array.isArray(list) || !list.length || list.length > 40) throw new UserError("Send 1 to 40 steps.");
    if (!old && (p.custom || []).length >= 5) throw new UserError("A project can have up to 5 views with steps.");
    const steps = [];
    for (const a of list) {
      const s = Object.fromEntries(Object.entries(SIZE).map(([k, max]) => [k, line(a[k], max)]));
      if (!s.t) throw new UserError("Each step needs a name (t).");
      const was = ((old || {}).steps || []).find(x => x.id === slug(a.id) || (!a.id && same(x.t, s.t))), id = was ? was.id : slug(a.id || s.t) || `step-${steps.length + 1}`;
      if (steps.some(x => x.id === id)) throw new UserError(`2 steps are called "${s.t}".`);
      steps.push({ id, ...s, part: s.part || (steps.at(-1) || {}).part || "Steps", who: names(p, who, s.who) });
    }
    const v = { key, name: old ? old.name : title, steps };
    p.custom = old ? p.custom.map(x => x.key === key ? v : x) : [...(p.custom || []), v];
    p.views = [...(p.views || []).filter(x => x !== key), key];
    await saveProject(p); return { project: p.name, view: v.name, steps: steps.map(s => s.t) };
  });

  // 1 step of 1 client (done, who, due), or the client itself (hold)
  const change = (who, id, a, by = who) => oneAtATime(async () => {
    const l = await leads.one(who, id), p = await leads.open(who, l.project), v = pick(p, a.view), r = JSON.parse(JSON.stringify(run(l, v))), said = [];
    if (l.archived || l.stage !== "active") throw new UserError(`${l.name} is not in ${v.name}: only businesses at Active are.`);
    if (a.step == null && (a.done !== undefined || a.who !== undefined || a.due !== undefined)) throw new UserError("Say which step.");
    if (a.hold !== undefined && !!a.hold !== !!r.hold) { r.hold = !!a.hold; said.push(r.hold ? "on hold" : "off hold"); }
    if (a.step != null) {
      const s = stepOf(v, a.step), is = merged(l, v).find(x => x.id === s.id), to = {};
      if (a.done !== undefined && !!a.done !== !!is.done) { Object.assign(to, a.done ? { done: true, by, at: now() } : { done: false, by: "", at: "" }); said.push(`${s.t} ${a.done ? "done" : "not done yet"}`); }
      if (a.who !== undefined && names(p, who, a.who) !== is.who) { to.who = names(p, who, a.who); said.push(`${s.t}: ${to.who || "nobody"}`); }
      if (a.due !== undefined && normDue(a.due) !== (is.due || "")) { to.due = normDue(a.due); said.push(`${s.t}: ${to.due || "no date"}`); }
      r.steps = { ...r.steps, [s.id]: { ...(r.steps || {})[s.id], ...to } };
    }
    if (!said.length) return l;
    l.runs = { ...l.runs, [v.key]: r };
    await leads.keep(l, p, by, `${v.name}: ${said.join(", ")}`); return l;
  });

  // What Claude reads: per client where it is, what is next, and every step with its state
  const client = (l, v) => { const s = merged(l, v), n = s.find(x => !x.done);
    return { id: l.id, name: l.name, ...(run(l, v).hold ? { on_hold: true } : {}), done: `${s.filter(x => x.done).length} of ${s.length}`, next_step: n ? n.t : "All steps are done",
      steps: s.map(x => ({ step: x.t, done: !!x.done, who: x.who, ...(x.due ? { due: x.due } : {}), ...(x.done && x.at ? { finished: `${x.at.slice(0, 10)}, ${x.by}` } : {}) })) }; };
  async function read(who, a) {
    const p = await leads.open(who, a.project), v = pick(p, a.view), q = clean(a.search).toLowerCase();
    const l = (await leads.list(who, { project: p.name, stage: "active" })).filter(x => !q || x.name.toLowerCase().includes(q));
    return { project: p.name, view: v.name, steps: v.steps.map(({ t, when, how, ...s }) => ({ step: t, part: s.part, who: s.who, done_when: when, how })), clients: l.map(x => client(x, v)) };
  }
  async function tool(who, by, name, a) {
    if (name === "list_steps") return read(who, a);
    if (name === "set_steps") return define(who, a.project, a.view, a.steps);
    const l = await change(who, a.id, a, by); return client(l, pick(await leads.open(who, l.project), a.view));
  }
  return { change, tool, viewsOf };
}

export const STEP_TOOLS = [
  { name: "list_steps", description: "The clients of a view with steps, such as Onboarding: for each active client which steps are done, what is next, who does it and when. Also what each step means. list_projects shows which projects have such a view.", inputSchema: { type: "object", properties: { project: { type: "string" }, view: { type: "string", description: "e.g. Onboarding. Not needed when the project has 1" }, search: { type: "string", description: "Part of a client's name" } }, required: ["project"] }, annotations: { title: "List client steps", readOnlyHint: true } },
  { name: "update_step", description: "Change 1 step of 1 client: done, who does it, or its date. Or put the client on hold. Do this as soon as someone says a step is finished or moved. Send only what changes. Mark a step done only when its done_when is true.", inputSchema: { type: "object", properties: { id: { type: "number", description: "The client's id from list_steps (the same id as in the sales pipeline)" }, step: { type: "string", description: "The name of the step" }, done: { type: "boolean" }, who: { type: "string", description: "1 name, or several with commas" }, due: { type: "string", description: "YYYY-MM-DD. Empty = no date" }, hold: { type: "boolean", description: "true puts the client on hold, false takes it off. No step needed" }, view: { type: "string" } }, required: ["id"] }, annotations: { title: "Update client step", destructiveHint: false } },
  { name: "set_steps", description: "Make a view with steps for a project's active clients (a new tab), or replace its steps. Only when the project's lead asks for it. Send the whole list. A step that keeps its name keeps its ticks.", inputSchema: { type: "object", properties: { project: { type: "string" }, view: { type: "string", description: "The name of the tab, e.g. Onboarding" }, steps: { type: "array", items: { type: "object", properties: { t: { type: "string", description: "Name of the step, 2 to 4 words" }, part: { type: "string", description: "The part it belongs to, e.g. Set up" }, who: { type: "string" }, when: { type: "string", description: "Done when..." }, how: { type: "string", description: "What to do" }, id: { type: "string", description: "Only to rename a step and keep its ticks" } }, required: ["t"] } } }, required: ["project", "view", "steps"] }, annotations: { title: "Set the steps of a view" } },
];
export const STEP_HOW = "Some projects have a tab with steps for each active client, such as Onboarding (list_projects shows it under client_steps). Read it with list_steps and change it with update_step, not with tasks. A business that moves to Active in the pipeline shows up there by itself.";
// What list_projects says on a project that has such a view, also for chats that connected before these tools existed
export const stepHow = names => `Tabs with steps for each active client: ${names.join(", ")}. A business that moves to Active in the pipeline shows up there by itself. Use list_steps and update_step. If your chat does not have them: read with list_projects and steps: true, project (plus search or view); change with update_task and id: 0, lead: the number of the client, plus step: the name of the step and done: true or false, who or due. To put a client on hold: hold: true or false, with no step.`;
// Such a chat may send these fields as text
const yes = v => v === true || v === "true", asList = v => { if (typeof v !== "string") return v; try { return JSON.parse(v); } catch (e) { return v; } };
const bools = a => ({ ...a, ...(a.done === undefined ? {} : { done: yes(a.done) }), ...(a.hold === undefined ? {} : { hold: yes(a.hold) }) });
export function stepCall(name, a) {
  if (name === "update_step") return [name, bools(a)];
  if (STEP_TOOLS.some(x => x.name === name)) return [name, { ...a, steps: asList(a.steps) }];
  if (name === "list_projects" && a.steps && a.steps !== "false") return ["list_steps", a];
  if (name === "add_tasks" && a.view_steps && !(asList(a.tasks) || []).length) return ["set_steps", { ...a, steps: asList(a.view_steps) }];
  if (name === "update_task" && a.lead && (a.step !== undefined || a.hold !== undefined)) return ["update_step", bools({ ...a, id: a.lead })];
  return null;
}
