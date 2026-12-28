"use strict";
// The Trash of a project, and the cards on top of My Work: someone tagged you, or something was removed.
// Nothing is deleted for good. The rules live in api/_trash.js and api/_talk.js. Loaded before app.js; styles are at the end of app.css.
const trashIn = name => (S.trash || []).filter(x => x.project === name);
const KIND = { task: ["task", "tasks"], lead: ["business", "businesses"], question: ["question", "questions"] };
const byName = n => n === ME_NAME ? "you" : n === "Claude" ? "your Claude" : n;
const trashRow = (x, where) => `<div class="task fixed trow"><div class="body"><div class="t"><span class="tt">${esc(x.title)}</span></div><div class="fsub">${where ? esc(x.project) + ". " : x.kind === "task" ? "" : KIND[x.kind][0][0].toUpperCase() + KIND[x.kind][0].slice(1) + ". "}Removed by ${esc(byName(x.by))}, ${ago(x.at)}</div></div><button class="tg" data-tr="back" data-kind="${x.kind}" data-id="${x.id}" aria-label="Restore ${esc(x.title)}">Restore</button></div>`;
// At the end of the project page. Closed until you tap it
function trashFold(name) {
  const l = trashIn(name), k = "trash:" + name, open = (S.folds || []).includes(k); if (!l.length) return "";
  const all = S.allTrash === name, shown = all ? l : l.slice(0, 30);
  return `<button class="dfold lf trashf" data-pw="fold" data-k="${esc(k)}" aria-expanded="${open}">Trash <span class="n">${l.length}</span><i>${open ? "Hide" : "Show"}</i></button>
    ${open ? `<div class="list">${shown.map(x => trashRow(x)).join("")}${shown.length < l.length ? `<button class="more" data-tr="all" data-id="${esc(name)}">Show all ${l.length}</button>` : ""}</div>` : ""}`;
}

// ---------- on top of My Work ----------
const goneNews = () => (S.trash || []).filter(x => x.note && inPf(x));
const tagNews = () => (S.comments || []).filter(c => c.note && talkThing(c.on, c.of) && inPf(talkThing(c.on, c.of))).reverse();
const tagRow = c => { const x = talkThing(c.on, c.of); return `<button class="task trow" data-tk="open" data-on="${c.on}" data-id="${c.of}"><div class="body"><div class="t"><span class="tt">${esc(x.title || x.name)}</span></div><div class="fsub"><b>${esc(c.by)}:</b> ${talkText(c)}</div></div><span class="pn">${esc(x.project)}</span></button>`; };
function newsCards() {
  const tags = tagNews(), gone = goneNews(), card = (k, title, small, btns, n, rows) => { const open = n > 1 && S.okList === k, tag = n > 1 ? "button" : "div";
    return `<div class="okc newsc"><${tag} class="okt" ${n > 1 ? `data-pw="oklist" data-k="${k}" aria-expanded="${open}"` : ""}><b>${title}</b><small>${n > 1 ? (open ? "Hide the list" : "See the list") : small}</small></${tag}><div class="newsb">${btns}</div></div>${open ? `<div class="list">${rows()}</div>` : ""}`; };
  const c = tags[0], x = gone[0], kinds = new Set(gone.map(g => g.kind)), word = KIND[kinds.size === 1 ? x.kind : ""] || ["item", "items"];
  return (c ? card("tags", tags.length > 1 ? `You are tagged in ${tags.length} comments` : `${esc(c.by)} tagged you`, `“${esc(talkThing(c.on, c.of).title || talkThing(c.on, c.of).name)}”: ${talkText(c)}`, `<button class="okgo" data-tk="open" data-on="${c.on}" data-id="${c.of}">Open</button>`, tags.length, () => tags.map(tagRow).join("")) : "") +
    (x ? card("gone", gone.length > 1 ? `${gone.length} ${word[1]} were removed` : `1 ${word[0]} was removed`, `“${esc(x.title)}” in ${esc(x.project)}, by ${esc(byName(x.by))}, ${ago(x.at)}`, `${gone.length > 1 ? "" : `<button class="okno" data-tr="back" data-kind="${x.kind}" data-id="${x.id}">Restore</button>`}<button class="okgo" data-tr="ok">OK</button>`, gone.length, () => gone.map(g => trashRow(g, true)).join("")) : "");
}
async function putAway(items, back) {
  S.trash = S.trash.map(x => items.some(i => i.kind === x.kind && i.id === x.id) ? { ...x, note: !!back } : x); render();
  try { S.trash = await api("trash/seen", "POST", { items, back }); } catch (e) { await load(); } render();
}
async function restoreItem(kind, id) {
  const x = S.trash.find(y => y.kind === kind && y.id === id); if (!x) return;
  let r; try { r = await api(kind === "task" ? `tasks/${id}` : kind === "lead" ? `leads/${id}` : `questions/${id}`, "PATCH", { archived: false }); } catch (e) { return; }
  S.trash = S.trash.filter(y => y !== x); if (kind === "task") merge(r); else if (kind === "lead") putLead(r);
  S.lastSig = null; render(); load();
  const undo = kind === "task" ? canRemove(r) : true; // only the maker can put a task back in the Trash
  toast(`“${x.title.length > 40 ? x.title.slice(0, 38) + "…" : x.title}” is back in ${x.project}`, undo ? async () => { if (kind === "task") return removeTasks([id]); try { await api(`${kind}s/${id}`, "PATCH", { archived: true }); } catch (e) {} S.lastSig = null; load(); } : null);
}
document.addEventListener("click", e => {
  const el = e.target.closest("[data-tr]"); if (!el || swiped) return; e.stopImmediatePropagation();
  const k = el.dataset.tr;
  if (k === "all") { S.allTrash = el.dataset.id; return render(); }
  if (k === "back") { el.disabled = true; return restoreItem(el.dataset.kind, +el.dataset.id).finally(() => { el.disabled = false; }); }
  if (k === "ok") { const l = goneNews().map(({ kind, id }) => ({ kind, id })); putAway(l); return toast("Still in the Trash of the project", () => putAway(l, true)); }
  if (k === "del") { const t = task(S.open); return askTrash(t.title, t.project, () => { closeTask(); removeTasks([t.id]); }); }
});
