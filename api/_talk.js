// Comments on a task or a lead. Everyone in the project reads them, and @Name tells that person on top of their My Work.
// They are not the chat with Claude: that chat stays private to each person and is stored on the task itself.
// Stored in Redis hash mt:talk (id -> JSON), numbered by mt:talkseq. `on` is "task" or "lead", `of` is its id.
const MAX = 4000;
export function talkKit({ redis, hall, UserError, same, clean, now, ME, projectMap, metaOf, canSeeProject, leadOf, log, nowIn }) {
  const save = c => redis("HSET", "mt:talk", c.id, JSON.stringify(c));
  const HASH = { task: "mt:tasks", lead: "mt:leads" };
  const people = p => [leadOf(p), ...(p.members || [])];
  const has = (list, who) => (list || []).some(n => same(n, who));
  async function thing(who, on, id) {
    const v = HASH[on] && await redis("HGET", HASH[on], Number(id)), x = v && nowIn(JSON.parse(v)), p = x && metaOf(await projectMap(), x.project);
    if (!x || !canSeeProject(who, p)) throw new UserError(`No ${on === "lead" ? "lead" : "task"} with id ${Number(id) || ""}.`);
    return { x, p };
  }
  // Longest names first, so "@Muhammad Molla" never also tags Muhammad
  function tagsIn(text, p) {
    let rest = text; const out = [];
    for (const n of [...people(p)].sort((a, b) => b.length - a.length)) {
      const re = new RegExp(`(^|[^\\p{L}\\p{N}])@${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu");
      if (re.test(rest)) { out.push(n); rest = rest.replace(re, "$1 "); }
    }
    return out;
  }
  const show = (c, who) => ({ id: c.id, on: c.on, of: c.of, by: c.by, ...(c.via ? { via: c.via } : {}), text: c.text, at: c.at, tags: c.tags, ...(has(c.tags, who) && !same(c.by, who) && !has(c.seen, who) ? { note: true } : {}) });
  async function list(who) {
    const map = await projectMap(), open = {};
    for (const on in HASH) open[on] = new Set((await hall(HASH[on])).filter(x => !x.archived && canSeeProject(who, metaOf(map, x.project))).map(x => x.id));
    return (await hall("mt:talk")).filter(c => !c.off && open[c.on] && open[c.on].has(c.of)).map(c => show(c, who)).sort((a, b) => a.id - b.id);
  }
  async function add(who, a, via) {
    const { x, p } = await thing(who, a.on, a.of); let text = clean(a.text, MAX);
    for (const n of [].concat(a.tag || [])) {
      const m = people(p).find(y => same(y, /^me$/i.test(clean(n)) ? who : clean(n, 60))); if (!m) throw new UserError(`${clean(n, 60)} is not in ${x.project}, so they can't be tagged. In it: ${people(p).join(", ")}.`);
      if (text && !tagsIn(text, p).includes(m)) text = `@${m} ${text}`;
    }
    if (!text) throw new UserError("The comment is empty.");
    if (x.archived) throw new UserError("This is in the Trash. Bring it back first.");
    const c = { id: Number(await redis("INCR", "mt:talkseq")), on: a.on, of: x.id, by: who, ...(via ? { via } : {}), text, at: now(), tags: tagsIn(text, p), seen: [] };
    await save(c); if (leadOf(p) === ME) await log(who, `commented on “${x.title || x.name}”`);
    return show(c, who);
  }
  const one = async (who, id) => { const v = await redis("HGET", "mt:talk", Number(id)), c = v && JSON.parse(v); if (!c) throw new UserError("This comment is not there."); await thing(who, c.on, c.of); return c; };
  // Only the person who wrote a comment takes it away; it is kept, so Undo brings it back
  async function off(who, id, on) { const c = await one(who, id); if (!same(c.by, who)) throw new UserError(`Only ${c.by} can remove this comment.`); c.off = !!on; await save(c); return show(c, who); }
  // Opening the comments, or OK on My Work, puts the tag away for this person; back = Undo
  async function seen(who, ids, back) {
    if (!Array.isArray(ids) || ids.length > 500) throw new UserError("Nothing to put away.");
    for (const id of ids) { const c = await one(who, id).catch(e => { if (e instanceof UserError) return null; throw e; }); if (c) { c.seen = [...(c.seen || []).filter(n => !same(n, who)), ...(back ? [] : [who])]; await save(c); } }
    return { ok: true };
  }
  async function tool(who, name, a) {
    const on = a.lead_id != null ? "lead" : "task", of = Number(a.lead_id ?? a.task_id);
    if (name === "add_comment") { const c = await add(who, { on, of, text: a.text, tag: a.tag }, "Claude"); return { id: c.id, tagged: c.tags, text: c.text }; }
    if (of) await thing(who, on, of);
    const all = (await list(who)).filter(c => (!of || (c.on === on && c.of === of)) && (!a.tagged_me || c.note)).slice(-100);
    return { count: all.length, comments: all.map(({ on, of, note, ...c }) => ({ ...c, [`${on}_id`]: of, ...(note ? { new_for_you: true } : {}) })) };
  }
  return { list, add, off, seen, tool };
}
export const TALK_TOOLS = [
  { name: "list_comments", description: "Comments that people wrote on a task or a lead. Everyone in the project reads them. Give task_id or lead_id for 1 item, or tagged_me true for the ones where you are tagged and that you have not opened yet.", inputSchema: { type: "object", properties: { task_id: { type: "number" }, lead_id: { type: "number" }, tagged_me: { type: "boolean" } } }, annotations: { title: "Comments", readOnlyHint: true } },
  { name: "add_comment", description: "Write a comment on a task or a lead in this person's name. Everyone in the project reads it, and each tagged person gets it on top of their My Work. Only when the person asks for it, in the words they agreed. It is not the private chat with Claude: that is reply_on_task.", inputSchema: { type: "object", properties: { task_id: { type: "number" }, lead_id: { type: "number" }, text: { type: "string" }, tag: { type: "array", items: { type: "string" }, description: "Names to tag. Only people in the project" } }, required: ["text"] }, annotations: { title: "Add a comment" } },
];
