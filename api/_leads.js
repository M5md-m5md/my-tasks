// The sales pipeline of a project: a list of leads, each in 1 stage. It is a view that anyone in the project can add, and it shows as a tab next to Tasks.
// Stored in Redis hash mt:leads (id -> JSON), numbered by mt:leadseq. The project keeps which views it has in `views`.
// Everyone who sees the project reads and changes its leads. The history says who did what.
export const STAGES = { contact: "To contact", contacted: "Contacted", agreement: "Agreement sent", active: "Active", rejected: "Rejected" };
export const VIEWS = { pipeline: "Sales pipeline" };
const SIZES = { name: 120, contact: 80, phone: 40, email: 120, kind: 60, area: 60, source: 80 }; // short lines, cut to size
const TEXT = { name: "name", contact: "contact person", phone: "phone", email: "email", kind: "type", area: "area", source: "source", link: "link", agreement: "agreement link", value: "value", received: "came in", follow: "follow-up date", last: "last contact", notes: "notes" };

export function leadsKit({ redis, UserError, clean, same, now, dubaiDay, normDue, normLink, log, saveProject, listProjects, getProject, leadOf, oneAtATime, ME, nowIn, goneMark }) {
  const save = l => redis("HSET", "mt:leads", l.id, JSON.stringify(l));
  const all = async () => { const flat = (await redis("HGETALL", "mt:leads")) || [], out = []; for (let i = 1; i < flat.length; i += 2) out.push(nowIn(JSON.parse(flat[i]))); return out; };
  const hasPipe = p => (p.views || []).includes("pipeline");
  // The project as this person may see it; a private list of someone else is not found
  async function open(who, name) {
    const p = (await listProjects(who)).find(x => same(x.name, clean(name, 60)));
    if (!p) throw new UserError(`No project called "${clean(name, 60)}". Use a name from list_projects.`);
    return p;
  }
  async function one(who, id) {
    const v = await redis("HGET", "mt:leads", Number(id)), l = v && nowIn(JSON.parse(v));
    if (!l || !(await listProjects(who)).some(p => same(p.name, l.project))) throw new UserError(`No lead with id ${id}.`);
    return l;
  }
  function stage(s) {
    const v = clean(s).toLowerCase().replace(/[\s_-]+/g, ""), hit = Object.entries(STAGES).find(([k, w]) => k === v || w.toLowerCase().replace(/\s/g, "") === v);
    if (!hit) throw new UserError(`Unknown stage "${clean(s, 40)}". Use: ${Object.values(STAGES).join(", ")}.`);
    return hit[0];
  }
  // What the deal is worth, in whole dirhams. "AED 1,500" and 1500 are the same
  function money(v) {
    const n = clean(String(v ?? ""), 30).replace(/^aed\s*|\s*aed$/i, "").replace(/[,\s]/g, "");
    if (!n) return "";
    if (!/^\d{1,10}(\.\d+)?$/.test(n)) throw new UserError(`Value must be a number in AED, got "${clean(String(v), 40)}".`);
    return Math.round(Number(n));
  }
  function fields(a) {
    const out = {};
    for (const [k, max] of Object.entries(SIZES)) if (a[k] !== undefined) out[k] = clean(a[k], max).replace(/\s+/g, " ");
    if (a.stage !== undefined) out.stage = stage(a.stage);
    for (const k of ["link", "agreement"]) if (a[k] !== undefined) out[k] = normLink(a[k]);
    if (a.value !== undefined) out.value = money(a.value);
    for (const k of ["follow", "last", "received"]) if (a[k] !== undefined) out[k] = normDue(a[k]);
    if (a.notes !== undefined) out.notes = clean(a.notes, 6000);
    if (out.name === "") throw new UserError("A lead needs a name.");
    return out;
  }
  const told = async (p, by, what) => { if (leadOf(p) === ME) await log(by, what); }; // private lists stay out of his log
  const says = (k, v) => !v ? "" : k === "value" ? `AED ${v.toLocaleString("en-US")}` : ["follow", "last", "received"].includes(k) ? new Date(v + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : v; // for the history
  const live = (list, p, name, but) => list.find(l => !l.archived && l.id !== but && same(l.project, p.name) && same(l.name, name));

  async function setView(who, name, view, on) {
    const seen = await open(who, name), p = await getProject(seen.name), own = (p.custom || []).find(v => v.key === view), word = own ? own.name : Object.hasOwn(VIEWS, view) && VIEWS[view]; // own = a view with steps, api/_steps.js
    if (!word) throw new UserError(`Unknown view "${clean(view, 40)}".`);
    if (own && on && !hasPipe(p)) throw new UserError(`${word} shows the Active businesses, so add the Sales pipeline first.`);
    if (!on && !same(leadOf(p), who)) throw new UserError(`Only ${leadOf(p)} can remove this tab.`);
    p.views = [...(p.views || []).filter(v => v !== view), ...(on ? [view] : [])];
    await saveProject(p); await told(p, who, `${on ? "added" : "removed"} the view ${word} ${on ? "to" : "from"} ${p.name}`);
    return { project: p.name, views: p.views };
  }
  async function list(who, a = {}) {
    const ps = (await listProjects(who)).filter(hasPipe), q = clean(a.search).toLowerCase(), st = a.stage ? stage(a.stage) : "", by = a.follow_up_by ? normDue(a.follow_up_by) : "";
    if (a.project) { const p = await open(who, a.project); if (!hasPipe(p)) throw new UserError(`${p.name} has no sales pipeline yet.`); }
    return (await all()).filter(l => !l.archived && ps.some(p => same(p.name, l.project)) && (!a.project || same(l.project, a.project)) && (!st || l.stage === st) &&
      (!by || (l.follow && l.follow <= by && l.stage !== "rejected")) && (!q || [l.name, l.contact, l.kind, l.area, l.notes].join(" ").toLowerCase().includes(q)))
      .sort((x, y) => (x.follow || "9999").localeCompare(y.follow || "9999") || x.name.localeCompare(y.name));
  }
  // A name that is already in the pipeline is not added twice
  const add = (who, name, items, { by = who, addView } = {}) => oneAtATime(async () => {
    if (!Array.isArray(items) || !items.length || items.length > 100) throw new UserError("Send 1 to 100 leads.");
    const p = await open(who, name); if (leadOf(p) !== ME) throw new UserError("Leads live in a project that is shared. Pick one from list_projects.");
    if (!hasPipe(p)) { if (!addView) throw new UserError(`${p.name} has no sales pipeline yet. If it should have one, call again with add_view: true. It then shows as a tab in the project.`); await setView(who, p.name, "pipeline", true); }
    const have = await all(), added = [], not_added = [];
    for (const a of items) {
      let f; try { f = fields({ ...a, name: a.name || "" }); } catch (e) { if (!(e instanceof UserError) || items.length === 1) throw e; not_added.push({ name: clean(a.name, 120), why: e.message }); continue; }
      const twin = live(have, p, f.name);
      if (twin) { if (items.length === 1) throw new UserError(`${twin.name} is already in the pipeline (${STAGES[twin.stage]}, id ${twin.id}).`); not_added.push({ name: f.name, why: `Already there, id ${twin.id}. Use update_lead.` }); continue; }
      const l = { contact: "", phone: "", email: "", kind: "", area: "", source: "", value: "", stage: "contact", link: "", agreement: "", received: dubaiDay(), follow: "", last: "", notes: "", ...f, id: await redis("INCR", "mt:leadseq"), project: p.name, created: now(), updated: now(), history: [{ at: now(), by, text: "Added" }], archived: false };
      await save(l); have.push(l); added.push(l);
    }
    if (added.length) await told(p, by, added.length === 1 ? `added the lead “${added[0].name}”` : `added ${added.length} leads to ${p.name}`);
    return { added, not_added };
  });
  async function update(who, id, a, by = who) {
    const l = await one(who, id), p = await open(who, l.project), f = fields(a), said = [];
    if (f.name && !same(f.name, l.name) && live(await all(), p, f.name, l.id)) throw new UserError(`${f.name} is already in the pipeline.`);
    if (f.stage && f.stage !== l.stage) said.push(`Moved to ${STAGES[f.stage]}`);
    for (const k of Object.keys(TEXT)) if (f[k] !== undefined && f[k] !== (l[k] || "")) said.push(k === "notes" ? "Notes changed" : `${TEXT[k][0].toUpperCase()}${TEXT[k].slice(1)}: ${says(k, f[k]) || "empty"}`);
    if (a.add_note) { const n = clean(a.add_note, 600); f.notes = `${f.notes ?? l.notes ?? ""}\n${dubaiDay()}: ${n}`.trim().slice(-6000); said.push("Note added"); }
    if (a.archived !== undefined && !!a.archived !== !!l.archived) {
      if (!a.archived && live(await all(), p, f.name || l.name, l.id)) throw new UserError(`${f.name || l.name} is already in the pipeline.`);
      l.archived = !!a.archived; if (l.archived) l.gone = goneMark(l, by, p); else delete l.gone; // api/_trash.js
      said.push(l.archived ? "Removed" : "Put back"); }
    if (!said.length) return l;
    Object.assign(l, f, { updated: now(), history: [...(l.history || []), { at: now(), by, text: said.join(", ").slice(0, 300) }].slice(-80) });
    await save(l); await told(p, by, `${said[0].toLowerCase()} on the lead “${l.name}”`);
    return l;
  }
  // Saves a lead that api/_steps.js changed
  async function keep(l, p, by, text) {
    Object.assign(l, { updated: now(), history: [...(l.history || []), { at: now(), by, text: text.slice(0, 300) }].slice(-80) });
    await save(l); await told(p, by, `${text} for “${l.name}”`);
  }
  return { setView, list, add, update, one, open, keep, UserError };
}

// ---------- the same tools for Muhammad's Claude and for every colleague's Claude ----------
const L = {
  name: { type: "string", description: "The business or client" }, stage: { type: "string", enum: Object.keys(STAGES), description: "contact = To contact, contacted = Contacted, agreement = Agreement sent, active = Active client, rejected = Rejected" },
  contact: { type: "string", description: "Contact person" }, phone: { type: "string", description: "With country code, e.g. +971 50 000 0000" }, email: { type: "string" }, kind: { type: "string", description: "Type of business, e.g. Cafe" }, area: { type: "string", description: "City or emirate" },
  link: { type: "string", description: "Website, map or Instagram link, https" }, source: { type: "string", description: "Where the lead came from" },
  value: { type: "string", description: "What the deal is worth in AED, whole number, e.g. 1500" }, agreement: { type: "string", description: "Link to the proposal or agreement, https" }, received: { type: "string", description: "The day the business came in, YYYY-MM-DD. Today when left out" },
  follow: { type: "string", description: "Next follow-up date, YYYY-MM-DD. Empty = none" }, last: { type: "string", description: "Last contact, YYYY-MM-DD" }, notes: { type: "string", description: "Replaces the notes. Use add_note to add 1 line" },
};
export const LEAD_TOOLS = [
  { name: "list_leads", description: "The sales pipeline of a project: its leads (clients to win) with stage, contact, value and next follow-up. This is where the pipeline lives, not in tasks.", inputSchema: { type: "object", properties: { project: { type: "string" }, stage: L.stage, follow_up_by: { type: "string", description: "YYYY-MM-DD: only leads to follow up on or before this day" }, search: { type: "string" } } }, annotations: { title: "List leads", readOnlyHint: true } },
  { name: "add_leads", description: "Add 1 to 100 leads to a project's sales pipeline. A name that is already there is not added twice. A project with no pipeline yet refuses, unless add_view is true.", inputSchema: { type: "object", properties: { project: { type: "string" }, leads: { type: "array", items: { type: "object", properties: L, required: ["name"] } }, add_view: { type: "boolean", description: "Add the Sales pipeline tab to the project if it has none. Only when asked for." } }, required: ["project", "leads"] }, annotations: { title: "Add leads" } },
  { name: "update_lead", description: "Change 1 lead: its stage, follow-up date, contact, value or notes. Do this right after a call, a message or a decision. Send only what changes. archived true moves it to the project's Trash and its people are told; archived false brings it back.", inputSchema: { type: "object", properties: { id: { type: "number" }, ...L, add_note: { type: "string", description: "Adds 1 line to the notes; the site adds the date" }, archived: { type: "boolean" } }, required: ["id"] }, annotations: { title: "Update lead", destructiveHint: false } },
];
export const LEAD_HOW = "Some projects have a sales pipeline (list_projects shows it under views). Keep clients to win there with list_leads, add_leads and update_lead, not as tasks. After a call or message with a lead, update its stage, last contact and next follow-up date.";
export async function leadTool(kit, who, by, name, a) {
  const short = ({ history, archived, created, owner, gone, runs, ...l }) => ({ ...l, stage_name: STAGES[l.stage] });
  if (name === "list_leads") { const l = await kit.list(who, a); return { count: l.length, leads: l.map(short) }; }
  if (name === "add_leads" && (a.tasks || []).length) throw new kit.UserError("Send the tasks and the leads in 2 calls. Nothing was added.");
  if (name === "add_leads") { const r = await kit.add(who, a.project, a.leads, { by, addView: !!a.add_view }); return { added: r.added.map(l => ({ id: l.id, name: l.name, stage: l.stage })), not_added: r.not_added }; }
  const { id, ...rest } = a; return short(await kit.update(who, id, rest, by));
}
// A Claude chat keeps the list of tools it had when it connected. A chat without the 3 tools above reaches them through 3 it does have.
// list_projects tells it how, on every project that has a pipeline.
export const LEAD_OLD_CHATS = "Use list_leads, add_leads and update_lead. If your chat does not have them: read with list_projects and leads: true (plus project, stage, search or follow_up_by); add with add_tasks and tasks: [], project and leads: [{name, stage, contact, phone, notes…}]; change with update_task and id: 0, lead: the number of the business, plus only what changes.";
// Such a chat does not know these fields, so it may send them as text: "true", or the list as JSON.
const asList = v => { if (typeof v !== "string") return v; try { return JSON.parse(v); } catch (e) { return v; } };
export function leadCall(name, a) {
  if (LEAD_TOOLS.some(x => x.name === name)) return [name, a];
  if (name === "list_projects" && a.leads && a.leads !== "false") { const { leads, ...rest } = a; return ["list_leads", rest]; }
  if (name === "add_tasks" && a.leads) return ["add_leads", { ...a, tasks: asList(a.tasks), leads: asList(a.leads), add_view: a.add_view === true || a.add_view === "true" }];
  if (name === "update_task" && a.lead) { const { lead, ...rest } = a; return ["update_lead", { ...rest, id: lead, ...(a.archived === undefined ? {} : { archived: a.archived === true || a.archived === "true" }) }]; }
  return null;
}
