"use strict";
// Comments on a task or a lead: everyone in the project reads them, and @Name puts them on top of that person's My Work.
// The chat with Claude is something else and stays private to each person. Rules: api/_talk.js.
// Other pages use: talkBox(on, id) = the whole block for a sheet, talkCount(on, id) = how many.
PI.at = '<path d="M20 12a8 8 0 1 0-3.2 6.4M20 12v1.500a2.500 2.500 0 0 1-5 0V8.500"/><circle cx="12" cy="12" r="3.400"/>';
PI.talk = '<path d="M5 5.500h14a1.500 1.500 0 0 1 1.500 1.500v8.500a1.500 1.500 0 0 1-1.500 1.500h-7L7.500 20.500V17H5a1.500 1.500 0 0 1-1.500-1.500V7A1.500 1.500 0 0 1 5 5.500z"/>';
PI.swap = '<path d="M8 9.500L12 5.500l4 4M8 14.500l4 4 4-4"/>';
const talkThing = (on, id) => on === "lead" ? (S.leads || []).find(l => l.id === +id) : task(id);
const talkOf = (on, id) => (S.comments || []).filter(c => c.on === on && c.of === +id);
const talkCount = (on, id) => talkOf(on, id).length;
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
// Inside a task there is 1 list, by time: your chat with Claude, the comments and the small history lines (story() in app.js),
// and 1 box. The 2 kinds stay stored apart: Claude's words are on the task (only you get them), comments are in mt:talk.
// The line above the box always says who will see the message. It goes to Claude, unless you tag a person or tap that line.
const TO = {}; // per task: { to: "claude" | "team" | "" = by itself, tag: there is a tag in the box, hint: a question in the empty box }
const alone = p => !members(p).some(n => n !== ME_NAME);
const hasTag = (p, text) => members(p).some(n => n !== ME_NAME && new RegExp(`(^|[^\\p{L}\\p{N}])@${reEsc(n)}(?![\\p{L}\\p{N}])`, "iu").test(text));
function sayTo(t) {
  if (alone(t.project)) return "claude";
  const c = TO[t.id] = TO[t.id] || { to: "" }, tag = hasTag(t.project, S.draft || "");
  if (tag !== !!c.tag) { c.tag = tag; if (S.notSent !== t.id) c.to = ""; } // the last thing you did decides: a tag, or a tap on the line
  return c.to || (tag || (ME_NAME !== "Muhammad" && !(t.msgs || []).length) ? "team" : "claude");
}
const setTo = (id, to, hint = "") => { TO[id] = { to, hint, tag: hasTag(task(id).project, S.draft || "") }; };
const sayHint = t => (TO[t.id] || {}).hint || (sayTo(t) === "team" ? "Write to the team…" : "Message Claude…");
const sayWho = t => { const team = sayTo(t) === "team"; return `<button type="button" class="${team ? "team" : ""}" data-tk="to" aria-label="${team ? `Everyone in ${esc(t.project)} sees this message` : "Only you and Claude see this message"}. Tap to change">${team ? pi("team") : LOCK}<span>${team ? `Everyone in ${esc(t.project)}` : "Only you and Claude"}</span>${pi("swap")}</button>`; };
const sayLine = t => alone(t.project) ? "" : `<div class="sayto"><span id="sayto" aria-live="polite">${sayWho(t)}</span><button type="button" data-tk="at" aria-label="Tag someone" title="Tag someone">${pi("at")}</button></div>`;
const drawTo = () => { const e = $("#sayto"), t = task(S.open); if (!e || !t) return; const h = sayWho(t); if (e.dataset.to !== sayTo(t)) { e.dataset.to = sayTo(t); e.innerHTML = h; } $("#draft").placeholder = sayHint(t); };
// 1 comment inside that list
const talkItem = (c, tm) => { const own = c.by === ME_NAME; return `<div class="msg ${own ? "me" : "ai"} cm"><div class="bub">${own ? "" : `<b class="cmby">${face(c.by, "s")}${esc(c.by)}</b>`}${talkText(c)}</div><small>${own ? "You, to the team" : "To the team"}${c.via ? ", through Claude" : ""} · ${tm(c.at)}${own ? ` · <button data-tk="off" data-id="${c.id}">Remove</button>` : ""}</small></div>`; };
const onlyYou = t => alone(t.project) ? "" : `<i class="oy" role="img" aria-label="Only you see this" title="Only you see this">${LOCK}</i>`;
const talkBox = (on, id) => { const x = talkThing(on, id); return x ? `<div class="tkb"><p class="tkw">${talkWho(x.project)}</p>${talkList(on, id) || talkNone}${talkForm(on, id)}</div>` : ""; };
const talkBtn = t => { const l = talkOf("task", t.id); return `<button class="tno tko" data-tk="show" aria-label="Comments, ${l.length}">${pi("talk")}${l.length || "Comment"}${l.some(c => c.note) ? '<u class="nd"></u>' : ""}</button>`; };

// What you look at now counts as read. Called after every render
function talkWatch() {
  if (document.hidden) return; // nobody is looking
  const on = S.open && (!PHONE.matches || M.pg === "chat") && !S.search ? "task" : S.lead && leadOpen() && $("#talkf") ? "lead" : "", l = on ? talkOf(on, on === "task" ? S.open : S.lead).filter(c => c.note) : []; if (!l.length) return;
  l.forEach(c => { c.note = false; }); api("comments/seen", "POST", { ids: l.map(c => c.id) }).catch(() => {});
}
document.addEventListener("visibilitychange", () => S.tasks && talkWatch());
function openTalk(on, id) {
  const x = talkThing(on, id); if (!x) return;
  if (on === "task") { S.seq = [x.id]; openTask(x.id); setTo(x.id, "team"); if (x.news) markSeen(x); return mShow({ pg: "chat" }); }
  S.view = "p:" + x.project; S.ptab = "pipe"; openLead(x.id); if (PHONE.matches) leadShow("talk"); // pipeline.js; a laptop always shows them
}
async function talkOff(id, off) { try { await api(`comments/${id}`, "PATCH", { off }); } catch (e) { return; } S.lastSig = null; await load(); }

// ---------- typing, and the list of names after @ ----------
const talkAt = t => t.value.slice(0, t.selectionStart).match(/(^|\s)@([\p{L}\p{N}' -]{0,30})$/u);
const talkIn = () => $("#talkt") || ($("#talkp") && $("#draft")); // the box on a business, or the one on a task
function talkNames() {
  const t = talkIn(), box = $("#talkp"); if (!t || !box) return []; const f = t.form, m = talkAt(t), x = m && talkThing(f.dataset.on, f.dataset.id);
  const all = x ? members(x.project).filter(n => n !== ME_NAME) : [], l = m ? all.filter(n => n.toLowerCase().startsWith(m[2].toLowerCase()) || n.toLowerCase().split(" ").some(w => m[2] && w.startsWith(m[2].toLowerCase()))) : [];
  box.innerHTML = l.map(n => `<button type="button" data-tk="name" data-n="${esc(n)}">${face(n, "s")}${esc(n)}</button>`).join("") || (m && !all.length ? `<p>${ME_NAME === "Muhammad" ? `Share ${esc(x.project)} first, then you can tag people.` : "Nobody else is in this project."}</p>` : "");
  return l;
}
function talkPick(n) { const t = talkIn(), m = talkAt(t), at = t.selectionStart, from = m ? at - m[2].length - 1 : at; t.value = `${t.value.slice(0, from)}@${n} ${t.value.slice(at)}`; const c = from + n.length + 2; t.focus(); t.setSelectionRange(c, c); talkKeep(); talkNames(); }
const talkKeep = () => { const t = talkIn(); if (!t) return; if (t.id === "talkt") return keepWords(`${t.form.dataset.on}:${t.form.dataset.id}`, t.value); S.draft = t.value; keepWords(S.open, t.value); drawTo(); };
document.addEventListener("input", e => { if (e.target === talkIn()) { talkKeep(); talkNames(); } });
document.addEventListener("keydown", e => {
  if (e.target !== talkIn() || !e.target) return; const names = $("#talkp").children.length ? talkNames() : [];
  if (e.key === "Escape" && names.length) { e.stopImmediatePropagation(); $("#talkp").innerHTML = ""; return; }
  if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey && names.length) { e.preventDefault(); e.stopImmediatePropagation(); return talkPick(names[0]); }
  if (e.target.id === "talkt" && e.key === "Enter" && !e.shiftKey && !PHONE.matches) { e.preventDefault(); $("#talkf").requestSubmit(); }
}, true);
document.addEventListener("submit", async e => {
  const f = e.target, say = f.id === "say"; if (!say && f.id !== "talkf" || say && sayTo(task(S.open)) !== "team") return; // to Claude: app.js
  e.preventDefault(); e.stopImmediatePropagation(); if (say) stopRec();
  const { on, id } = f.dataset, t = talkIn() || $("#draft"), key = say ? +id : `${on}:${id}`, text = t.value.trim(); if (!text || f.classList.contains("sending")) return;
  f.classList.add("sending"); let c; try { c = await api("comments", "POST", { on, of: +id, text }); } catch (x) { f.classList.remove("sending"); return; } // your words stay in the box
  keepWords(key, ""); S.comments.push(c); if (say) { S.voice = false; if (TO[id]) TO[id].tag = false, TO[id].hint = ""; }
  if (!say || S.open === +id) { const now = say ? $("#draft") : $("#talkt"); if (say) S.draft = ""; if (now) now.value = ""; } if (on === "task") S.fresh = "msg"; render();
  const missed = !c.tags.length && /(^|\s)@\p{L}/u.test(text);
  toast(missed ? "Sent to the team, but nobody is tagged. Pick a name after @." : c.tags.length ? `Sent. ${andList(c.tags)} will see it on My Work` : say ? "Sent to the team" : "Comment added", () => talkOff(c.id, true));
}, true);
document.addEventListener("click", e => {
  const el = e.target.closest("[data-tk]"); if (!el || swiped) return; e.preventDefault(); e.stopImmediatePropagation();
  const k = el.dataset.tk, id = +el.dataset.id;
  if (k === "open") return openTalk(el.dataset.on, id);
  if (k === "show") { const x = task(S.open); if (x.news) markSeen(x); if (!S.draft) setTo(S.open, "team"); return mShow({ pg: "chat", sheet: "" }, " inr"); }
  if (k === "to") { const x = task(S.open), keep = document.activeElement === $("#draft"); setTo(x.id, sayTo(x) === "team" ? "claude" : "team"); drawTo(); if (keep || !PHONE.matches) $("#draft").focus({ preventScroll: true }); return; }
  if (k === "name") return talkPick(el.dataset.n);
  if (k === "at") { const t = talkIn(), v = t.value, at = t.selectionStart; t.value = `${v.slice(0, at)}${at && !/\s$/.test(v.slice(0, at)) ? " " : ""}@${v.slice(at)}`; t.focus(); const c = t.value.length - (v.length - at); t.setSelectionRange(c, c); return talkNames(); }
  if (k === "off") { const c = S.comments.find(x => x.id === id); S.comments = S.comments.filter(x => x !== c); render(); talkOff(id, true); return toast("Comment removed", () => talkOff(id, false)); }
}, true);
