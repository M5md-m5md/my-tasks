// Which other open tasks does a change touch? Used after a big change, so Claude looks at each of them and no old news stays on the board.
// It counts these signs: one waits for the other, one names the other, and they share rare words, and the same colleague has both.
import { words } from "./_same.js";
// Words that are on many cards and say nothing about the subject
const PLAIN = new Set(words("claude muhammad majlis task work day today tomorrow week month date time every each first last next now still yet not no more started waiting waits live done ready show see look start list make get want keep people person").w);
const flat = s => ` ${String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const people = s => String(s || "").toLowerCase().split(/\s*,\s*/).filter(n => n && n !== "nobody yet");
const card = t => [t.title, t.about, t.now, t.ask, t.next, ...(t.steps || []).filter(s => !s.done).map(s => s.t)].join(" ");
// t = the changed task, news = what was written with the change, all = the open tasks of the same project
export function findRelated(t, news, all, max = 10) {
  const read = new Map(all.map(x => [x.id, words(card(x)).w])), df = {};
  for (const l of read.values()) for (const w of l) df[w] = (df[w] || 0) + 1;
  const val = w => PLAIN.has(w) ? 0 : (w[0] === "~" ? .4 : 1) * Math.max(0, Math.log((all.length + 1) / ((df[w] || 0) + .5)));
  const head = new Set(words(`${t.title} ${t.about}`).w), fresh = new Set(words(`${news} ${t.now} ${t.next}`).w), name = flat(t.title), long = s => s.trim().split(" ").length > 1;
  const out = [];
  for (const x of all) {
    if (x.id === t.id) continue;
    let score = 0; const title = flat(x.title);
    if (x.after === t.id || t.after === x.id) score += 10;
    if (long(name) && flat(`${card(x)} ${x.notes || ""}`).includes(name)) score += 8;
    if (long(title) && flat(`${card(t)} ${news}`).includes(title)) score += 8;
    if (x.owner && people(x.owner).some(n => people(t.owner).includes(n))) score += 1;
    for (const w of read.get(x.id)) score += val(w) * (head.has(w) ? 1 : fresh.has(w) ? .7 : 0);
    if (score >= 3.5) out.push({ id: x.id, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}
