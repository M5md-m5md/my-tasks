// The Trash of a project. Nothing is ever deleted for good: a removed task, lead or question stays here until someone puts it back.
// `gone` on a task or lead says who removed it, when, who gets the notice on My Work (`to`) and who tapped OK (`seen`).
// Merged tasks and the copies that a repeating task takes back are not in the Trash, because nobody removed them.
const REMOVED = /(^|, )removed(,|$)/i;

// The people who get the notice: everyone in the project, except the one who removed it
export function goneMark(by, people, same, at, quiet) { return { by, at, to: quiet ? [] : people.filter(n => !same(n, by)), seen: [] }; }

export function trashKit({ hall, UserError, same, clean, ME, projectMap, metaOf, canSeeProject, viewTask, save }) {
  const has = (list, who) => (list || []).some(n => same(n, who));
  const removal = x => x.gone || [...(x.history || [])].reverse().find(h => REMOVED.test(h.text)); // older ones have only their history
  async function list(who, project) {
    const map = await projectMap(), out = [];
    const put = (kind, x, title, more) => {
      const r = x.archived && !x.dupOf && canSeeProject(who, metaOf(map, x.project)) && (!project || same(x.project, project)) && removal(x); if (!r) return;
      out.push({ kind, id: x.id, title, project: x.project, by: r.by, at: r.at, ...more, note: has(r.to, who) && !has(r.seen, who) });
    };
    for (const t of await hall("mt:tasks")) if (t.archived) put("task", t, t.title, { owner: viewTask(t, who).owner, due: t.due || "" });
    for (const l of await hall("mt:leads")) if (l.archived) put("lead", l, l.name, { stage: l.stage });
    if (who === ME) for (const q of await hall("mt:questions")) if (q.archived) put("question", q, q.text, {});
    return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  // OK on the notice puts it away for this person only; back = Undo
  async function seen(who, items, back) {
    if (!Array.isArray(items) || !items.length || items.length > 500) throw new UserError("Nothing to put away.");
    const mine = await list(who), hash = { task: "mt:tasks", lead: "mt:leads" };
    for (const { kind, id } of items) {
      if (!hash[kind] || !mine.some(x => x.kind === kind && x.id === Number(id))) continue;
      const x = (await hall(hash[kind])).find(y => y.id === Number(id)); if (!x || !x.gone) continue;
      x.gone.seen = [...(x.gone.seen || []).filter(n => !same(n, who)), ...(back ? [] : [who])]; await save(hash[kind], x);
    }
    return list(who);
  }
  async function tool(who, a = {}) {
    const all = (await list(who, clean(a.project, 60))).map(({ note, ...x }) => x);
    return { count: all.length, trash: all.slice(0, 200), how: "Nothing here is deleted for good, and there is no way to do that. To bring one back: update_task or update_lead with its id and archived false, or update_question with its number. Only when the person asks for it." };
  }
  return { list, seen, tool };
}
export const TRASH_TOOL = { name: "list_trash", description: "The Trash: removed tasks and leads, with who removed each one and when. They stay there and anyone in the project can bring them back. Nothing can be deleted for good.", inputSchema: { type: "object", properties: { project: { type: "string", description: "Only this project" } } }, annotations: { title: "Trash", readOnlyHint: true } };
