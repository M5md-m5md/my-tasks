// Look before you add. Claude can't add a task before it has read the tasks that are already there, because only a reader can tell that
// "Support rota" is a part of "Plan the move out of Slack": the words don't match (18 real repeats, 28 Dec 2026: comparing words found 3).
// The first add_tasks call saves nothing and answers with the open tasks of the project, close ones elsewhere, and a key. With that key Claude
// sends each task again as a step of a task that is there (step_of), or as new work with the closest task and how it differs (closest, new_because).
// People who type a task on the website don't come here.
import { closest } from "./_same.js";
const MAX = 120, DAY = 864e5;
const isOpen = t => !t.archived && t.status !== "done";
// The tasks Claude must have read before `a` may be added to this project: all open ones there (the closest first), and a few close ones in other projects
export function mustRead(a, project, known, same) {
  const open = closest(a, known.filter(isOpen)), here = open.filter(x => same(x.t.project, project)).slice(0, MAX);
  const away = open.filter(x => !same(x.t.project, project) && x.n >= 2 && x.score >= .3).slice(0, 5);
  return [...here, ...away].map(x => x.t);
}
// 1 short line per task, so a long list stays cheap to read
const line = t => ({ id: t.id, title: t.title, ...(t.about ? { about: t.about } : {}), ...(t.owner ? { owner: t.owner } : {}), status: t.status, ...((t.steps || []).length ? { steps: t.steps.map(s => s.t) } : {}) });
// What goes back to Claude: the tasks to read per project, and the ones finished in the last 2 weeks (titles only)
export function toRead(tasks, projects, known, same) {
  const out = {}, names = [...new Set([...projects, ...tasks.map(t => t.project)])];
  for (const p of names) { const l = tasks.filter(t => same(t.project, p) && isOpen(t)); if (l.length) out[p] = l.map(line); }
  const since = new Date(Date.now() - 14 * DAY).toISOString();
  const done = known.filter(t => !t.archived && t.status === "done" && projects.some(p => same(p, t.project)) && String(t.doneAt || t.updated) > since).slice(-60).map(t => ({ id: t.id, title: t.title }));
  return { open_tasks: out, ...(done.length ? { finished_lately: done } : {}) };
}
export const READ_HOW = key => `Nothing under look_first is saved yet. Read open_tasks and judge each new task by its meaning, not its words. Pick 1 of 4 for each:
1. The work is already there, also in other words: don't add it. Put the news on that task with update_task.
2. It is a part of a task that is there, or something that must happen to finish it: call add_tasks with title and step_of: the id of that task.
3. It is under finished_lately and is needed again: reopen it with update_task, status todo. If it is only mentioned, do nothing.
4. It is truly separate work, with its own result: call add_tasks with the whole task again, plus look_key: "${key}", closest: the id of the nearest task in the list, and new_because: 1 sentence on why it is not that task and not a part of it.
If you are not sure between 2 and 4, pick 2. Don't ask or tell the person about possible repeats: decide yourself.`;
export const LOOK_FIELDS = {
  step_of: { type: "number", description: "Use this when the work is a part of a task that is already there: the id of that task. The title becomes a step in it, and no new task is made." },
  closest: { type: "number", description: "For a truly new task, after you read the list the site gave you: the id of the task in it that is nearest to this one." },
  new_because: { type: "string", description: "For a truly new task: 1 sentence on why it is not the closest task and not a part of it." },
};
export const LOOK_KEY = { type: "string", description: "The key the site gave you with the list of tasks to read. Leave it out on the first call." };
export const LOOK_ADD = " The first call saves nothing when the project already has open tasks: it gives you the list to read, and you then send each task as a step of one that is there (step_of) or as truly new (look_key, closest, new_because).";
