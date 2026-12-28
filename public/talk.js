"use strict";
// Comments on a task or a lead: everyone in the project reads them, and @Name puts them on top of that person's My Work.
// The chat with Claude is something else and stays private; the two never share a page. Rules: api/_talk.js.
// Other pages use: talkBox(on, id) = the whole block for a sheet, talkCount(on, id) = a small number for a row.
PI.at = '<path d="M20 12a8 8 0 1 0-3.2 6.4M20 12v1.500a2.500 2.500 0 0 1-5 0V8.500"/><circle cx="12" cy="12" r="3.400"/>';
PI.talk = '<path d="M5 5.500h14a1.500 1.500 0 0 1 1.500 1.500v8.500a1.500 1.500 0 0 1-1.500 1.500h-7L7.500 20.500V17H5a1.500 1.500 0 0 1-1.500-1.500V7A1.500 1.500 0 0 1 5 5.500z"/>';
const talkThing = (on, id) => on === "lead" ? (S.leads || []).find(l => l.id === +id) : task(id);
const talkOf = (on, id) => (S.comments || []).filter(c => c.on === on && c.of === +id);
const talkCount = (on, id) => { const n = talkOf(on, id).length; return n ? `<span class="tkc" title="${n} comment${n > 1 ? "s" : ""}">${pi("talk")}${n}</span>` : ""; };
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// The names that were tagged stand out
const talkText = c => { const l = [...c.tags].sort((a, b) => b.length - a.length).map(n => reEsc(esc(n))); const h = linkify(esc(c.text)).replace(/\n/g, "<br>"); return l.length ? h.replace(new RegExp(`@(${l.join("|")})`, "gi"), "<b class=\"tkn\">@$1</b>") : h; };
const talkWho = p => { const l = members(p).filter(n => n !== ME_NAME); return l.length ? `Everyone in ${esc(p)} sees this` : `Only you see ${esc(p)} so far`; };
function talkList(on, id) {
  return talkOf(on, id).map(c => { const own = c.by === ME_NAME;
    return `<div class="msg ${own ? "me" : "ai"}"><div class="bub">${talkText(c)}</div><small>${own ? "You" : esc(c.by)}${c.via ? ", through Claude" : ""} · ${ago(c.at)}${own ? ` · <button data-tk="off" data-id="${c.id}">Remove</button>` : ""}</small></div>`; }).join("");
}
const talkForm = (on, id) => `<form class="composer tkf" id="talkf" data-on="${on}" data-id="${id}"><div class="tkp" id="talkp"></div><button type="button" class="mic" data-tk="at" aria-label="Tag someone">${pi("at")}</button><textarea id="talkt" rows="1" placeholder="Write a comment" aria-label="Write a comment" maxlength="4000">${esc(unsent[`${on}:${id}`] || "")}</textarea><button class="sendb" aria-label="Send">${ICON.send}</button></form>`;
const talkNone = `<p class="tk0">No comments yet. Type @ to tag someone.</p>`;
// Inside a task: a page on the phone, the right side on a laptop
const talkPage = t => `<div class="pchat"><div class="thread">${talkList("task", t.id) || talkNone}</div></div>${talkForm("task", t.id)}`;
const talkBox = (on, id) => { const x = talkThing(on, id); return x ? `<small class="ldl">Comments</small><div class="tkb"><p class="tkw">${talkWho(x.project)}</p>${talkList(on, id)}${talkForm(on, id)}</div>` : ""; };
const talkBtn = t => { const l = talkOf("task", t.id); return `<button class="tno tko" data-tk="show" aria-label="Comments, ${l.length}">${pi("talk")}${l.length || "Comment"}${l.some(c => c.note) ? '<u class="nd"></u>' : ""}</button>`; };

// What you look at now counts as read. Called after every render
function talkWatch() {
  const on = S.open && M.pg === "talk" && !S.search ? "task" : S.lead && leadOpen() && $("#talkf") ? "lead" : "", l = on ? talkOf(on, on === "task" ? S.open : S.lead).filter(c => c.note) : []; if (!l.length) return;
  l.forEach(c => { c.note = false; }); api("comments/seen", "POST", { ids: l.map(c => c.id) }).catch(() => {});
}
function openTalk(on, id) {
  const x = talkThing(on, id); if (!x) return;
  if (on === "task") { S.seq = [x.id]; openTask(x.id); return mShow({ pg: "talk" }); }
  S.view = "p:" + x.project; S.ptab = "pipe"; S.lead = x.id; S.leadCal = ""; render(); if (typeof fitLead === "function") fitLead(); const b = $(".tkb"); if (b) b.scrollIntoView({ block: "center" });
}
async function talkOff(id, off) { try { await api(`comments/${id}`, "PATCH", { off }); } catch (e) { return; } S.lastSig = null; await load(); }

// ---------- typing, and the list of names after @ ----------
const talkAt = t => t.value.slice(0, t.selectionStart).match(/(^|\s)@([\p{L}\p{N}' -]{0,30})$/u);
function talkNames() {
  const t = $("#talkt"), box = $("#talkp"), f = $("#talkf"); if (!t || !box) return []; const m = talkAt(t), x = m && talkThing(f.dataset.on, f.dataset.id);
  const all = x ? members(x.project).filter(n => n !== ME_NAME) : [], l = m ? all.filter(n => n.toLowerCase().startsWith(m[2].toLowerCase()) || n.toLowerCase().split(" ").some(w => m[2] && w.startsWith(m[2].toLowerCase()))) : [];
  box.innerHTML = l.map(n => `<button type="button" data-tk="name" data-n="${esc(n)}">${face(n, "s")}${esc(n)}</button>`).join("") || (m && !all.length ? `<p>${ME_NAME === "Muhammad" ? `Share ${esc(x.project)} first, then you can tag people.` : "Nobody else is in this project."}</p>` : "");
  return l;
}
function talkPick(n) { const t = $("#talkt"), m = talkAt(t), at = t.selectionStart, from = m ? at - m[2].length - 1 : at; t.value = `${t.value.slice(0, from)}@${n} ${t.value.slice(at)}`; const c = from + n.length + 2; t.focus(); t.setSelectionRange(c, c); talkKeep(); talkNames(); }
const talkKeep = () => { const f = $("#talkf"); if (f) keepWords(`${f.dataset.on}:${f.dataset.id}`, $("#talkt").value); };
document.addEventListener("input", e => { if (e.target.id === "talkt") { talkKeep(); talkNames(); } });
document.addEventListener("keydown", e => {
  if (e.target.id !== "talkt") return; const names = $("#talkp").children.length ? talkNames() : [];
  if (e.key === "Escape" && names.length) { e.stopImmediatePropagation(); $("#talkp").innerHTML = ""; return; }
  if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey && names.length) { e.preventDefault(); e.stopImmediatePropagation(); return talkPick(names[0]); }
  if (e.key === "Enter" && !e.shiftKey && !PHONE.matches) { e.preventDefault(); $("#talkf").requestSubmit(); }
}, true);
document.addEventListener("submit", async e => {
  if (e.target.id !== "talkf") return; e.preventDefault(); e.stopImmediatePropagation();
  const f = e.target, { on, id } = f.dataset, text = $("#talkt").value.trim(); if (!text || f.classList.contains("sending")) return;
  f.classList.add("sending"); let c; try { c = await api("comments", "POST", { on, of: +id, text }); } catch (x) { f.classList.remove("sending"); return; } // your words stay in the box
  keepWords(`${on}:${id}`, ""); S.comments.push(c); const t = $("#talkt"); if (t) t.value = ""; if (on === "task") S.fresh = "msg"; render();
  const missed = !c.tags.length && /(^|\s)@\p{L}/u.test(text);
  toast(missed ? "Added, but nobody is tagged. Pick a name after @." : c.tags.length ? `Added. ${andList(c.tags)} will see it on My Work` : "Comment added", () => talkOff(c.id, true));
}, true);
document.addEventListener("click", e => {
  const el = e.target.closest("[data-tk]"); if (!el || swiped) return; e.preventDefault(); e.stopImmediatePropagation();
  const k = el.dataset.tk, id = +el.dataset.id;
  if (k === "open") return openTalk(el.dataset.on, id);
  if (k === "show") return mShow({ pg: "talk", sheet: "" }, PHONE.matches ? " inr" : "");
  if (k === "name") return talkPick(el.dataset.n);
  if (k === "at") { const t = $("#talkt"), v = t.value, at = t.selectionStart; t.value = `${v.slice(0, at)}${at && !/\s$/.test(v.slice(0, at)) ? " " : ""}@${v.slice(at)}`; t.focus(); const c = t.value.length - (v.length - at); t.setSelectionRange(c, c); return talkNames(); }
  if (k === "off") { const c = S.comments.find(x => x.id === id); S.comments = S.comments.filter(x => x !== c); render(); talkOff(id, true); return toast("Comment removed", () => talkOff(id, false)); }
}, true);
