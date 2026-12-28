"use strict";
// The open task on a laptop, on the same idea as the phone: the name, 4 facts (status, due, who, priority), your part and 1 big button.
// Everything else is in the small More menu, like on the phone. The chat with Claude stays on the right.
// Shares its parts with phone.js. Loaded before app.js; styles are in laptop.css.
const L = { id: null, status: false };
const MEANS = { todo: "Not started yet", doing: "Work has started", hold: "Paused, off the open list", check: "Finished, waiting for an OK", done: "Approved and closed" };
const lFact = (label, inner, attr, open, edit, cls = "") => `<button class="lf3 ${cls}" ${attr} ${open === null ? "" : `aria-expanded="${open}"`} ${edit ? "" : "disabled"}><small>${label}</small><span>${inner}${edit ? pi("go") : ""}</span></button>`;
const lMenu = t => `<div class="lmenu" role="menu" aria-label="Status">${Object.keys(WORD).map(s => `<button class="${t.status === s ? "on" : ""}" role="menuitemradio" aria-checked="${t.status === s}" data-status="${s}"><i class="sd ${s}"></i><b>${WORD[s]}</b>${t.status === s ? pi("check") : "<i></i>"}<small>${MEANS[s]}</small></button>`).join("")}</div>`;
function lNav(t) {
  const seq = (S.seq || []).filter(id => task(id)), i = seq.indexOf(t.id); if (seq.length < 2 || i < 0) return "";
  return `<button data-act="prev" aria-label="Previous task" ${i ? "" : "disabled"}>${pi("back")}</button><button data-act="next" aria-label="Next task" ${i < seq.length - 1 ? "" : "disabled"}>${pi("go")}</button>`;
}
function laptopPanel(t) {
  if (L.id !== t.id || S.fresh === true) { Object.assign(L, { id: t.id, status: false }); mReset(t.id); }
  const edit = canEdit(t), late = t.due && t.due < addDays(0) && isOpen(t), wait = blocker(t), part = mPart(t), steps = (t.steps || []).length, adds = edit && isOpen(t) && !canApprove(t), main = mMain(t, edit);
  const seq = (S.seq || []).filter(id => task(id)), at = seq.indexOf(t.id), behind = at < 0 ? 0 : Math.min(2, seq.length - 1 - at);
  const fresh = S.fresh === true ? " fresh opening" : S.fresh === "next" ? " fresh slide-next" : S.fresh === "prev" ? " fresh slide-prev" : S.fresh ? " fresh" : "";
  return `<div class="veil lp" data-act="close"><div class="stack">${behind > 1 ? '<div class="ghost g2"></div>' : ""}${behind ? '<div class="ghost g1"></div>' : ""}<section class="panel bare${edit ? "" : " ro"}${fresh}" role="dialog" aria-label="${esc(t.title)}"><div class="psplit">
    <div class="lleft"><p class="lproj"><span>${esc(t.project)}</span>${taskNo(t)}<i></i>${runCount(t)}</p>${mTitle(t, edit)}
      <div class="lfacts">${lFact("Status", `<i class="sd ${t.status}"></i><b>${WORD[t.status]}</b>`, 'data-lp="status" aria-haspopup="menu"', L.status, edit)}
        ${lFact("Due", `<b>${prettyDue(t.due)}</b>`, 'data-act="dpick"', !!S.dpick, edit, late ? "late" : "")}
        ${lFact("Who", `<b>${!t.owner ? "Me" : esc(t.owner)}</b>`, `data-tm="give" data-id="${t.id}"`, null, edit)}
        ${lFact("Priority", `<b class="pr-${t.priority || "medium"}">${prioWord(t, "Medium")}</b>`, `data-tm="prio" data-id="${t.id}"`, null, edit)}
        ${L.status ? lMenu(t) : ""}${S.dpick ? datePick(t) : ""}</div>
      <div class="pleft"><div class="oask ${part[0]}"><small>${esc(part[1])}</small><p>${linkify(esc(part[2]))}</p></div>
        ${steps || adds ? `<div class="main1">${stepsBox(t, edit)}</div>` : ""}
        ${planBox(t)}${twinBox(t)}
        ${workRow(t, edit)}
        ${tellLine(t)}
        ${wait && t.status !== "done" ? `<button class="lwait" data-tm="after" data-id="${t.id}" ${edit ? "" : "disabled"}>${pi("clock")}<b>Waits for “${esc(wait.title)}”</b></button>` : ""}
        ${edit ? "" : `<p class="whose">Only ${esc(whoText(t))} can change this task.</p>`}</div>
      <div class="lfoot">${main}<button class="lmo${main ? "" : " wide"}" data-mo="more" aria-haspopup="menu" aria-label="More" title="More">${pi("more")}${main ? "" : "More"}</button></div>${M.sheet ? mSheet(t, edit) : ""}</div>
    <div class="pright"><div class="lchead"><div class="ltabs"><button class="${M.pg === "talk" ? "" : "on"}" data-mo="chat">Claude</button><button class="${M.pg === "talk" ? "on" : ""}" data-mo="talk">Comments${talkOf("task", t.id).length ? ` <em>${talkOf("task", t.id).length}</em>` : ""}${talkOf("task", t.id).some(c => c.note) ? '<u class="nd"></u>' : ""}</button></div>${lNav(t)}${mClose()}</div><p class="lwho">${M.pg === "talk" ? talkWho(t.project) : "Only you see this"}</p>${M.pg === "talk" ? talkPage(t) : mTalk(t)}</div>
  </div></section></div></div>`;
}

document.addEventListener("click", e => {
  if (PHONE.matches || !S.open || swiped) return;
  const pick = e.target.closest(".lmenu [data-status]"), el = e.target.closest("[data-lp],[data-mo]");
  if (pick) { L.status = false; if (pick.dataset.status === task(S.open).status) render(); return; } // app.js saves a new status
  if (S.dpick && !e.target.closest(".dsheet,[data-act=dpick]")) { S.dpick = false; e.stopImmediatePropagation(); return render(); } // a click outside an open list only closes it
  if (L.status && !(el && el.dataset.lp === "status")) { L.status = false; e.stopImmediatePropagation(); return render(); }
  if (S.dpick && e.target.closest("[data-act=dpick]")) { S.dpick = false; e.stopImmediatePropagation(); return render(); }
  if (!el) return;
  if (el.dataset.mo && sheetAct(el.dataset.mo, el, e, mShow)) return;
  e.stopImmediatePropagation();
  if (el.dataset.mo === "talk") { mShow({ pg: "talk" }); return $("#talkt").focus({ preventScroll: true }); }
  if (el.dataset.mo) { if (M.pg) mShow({ pg: "" }); const d = $("#draft"); if (el.dataset.mo === "change") d.placeholder = changeHint(); return d.focus(); }
  if (el.dataset.lp === "status") { L.status = !L.status; render(); const on = $(".lmenu .on"); return on && on.focus({ focusVisible: false }); }
});
document.addEventListener("keydown", e => {
  if (PHONE.matches || !S.open || S.ask) return;
  if (M.sheet && e.key === "Escape") { e.stopImmediatePropagation(); mShow({ sheet: "" }); return $(".lmo").focus(); }
  if (!L.status) return;
  if (e.key === "Escape") { L.status = false; e.stopImmediatePropagation(); render(); return $("[data-lp=status]").focus(); }
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const l = [...document.querySelectorAll(".lmenu button")], i = l.indexOf(document.activeElement); e.preventDefault();
  l[(i + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length].focus();
}, true);

// ---------- quick actions on a row: buttons under the mouse, a right-click, and keys ----------
const rowsNow = () => [...document.querySelectorAll(".main .task[data-open]")];
const actWords = t => t.status === "done" ? ["Bring back", "Back for tomorrow"] : [canApprove(t) ? "Approve" : "Mark done", t.status === "hold" ? "Reopen" : asksDay(t) ? "Pick a date" : "Tomorrow"];
function quickBtns(t, opts) {
  if (!canEdit(t) || t.owner === NOBODY || t.status === "hold" || S.search || (opts.card && planOf(t))) return "";
  const [a, b] = actWords(t), url = t.status !== "done" && workLink(t), btn = (k, label, key) => `<button data-ra="${k}" title="${label} (${key})" tabindex="-1">${label}</button>`;
  return `<div class="rq">${url ? `<a class="rowork" data-pw="link" href="${esc(url)}" target="_blank" rel="noopener" tabindex="-1">${esc(linkName(url))}</a>` : ""}${isGiven(t) && isOpen(t) && !canApprove(t) && t.owner !== "Claude" && !t.waiting ? `<button data-nudge="${t.id}" tabindex="-1">Nudge</button>` : ""}${btn("done", a, "D")}${isGiven(t) && !canApprove(t) ? "" : btn("tmr", b, "T")}</div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-ra]"); if (!b) return;
  e.stopImmediatePropagation(); if (swiped) return; const r = b.closest(".task"), t = task(r.dataset.open); if (t) rowAct(t, b.dataset.ra, r);
});
document.addEventListener("contextmenu", e => {
  const r = e.target.closest(".main .task[data-open]"), t = r && task(r.dataset.open); if (!t || PHONE.matches || e.pointerType === "touch" || S.sel || e.target.closest("a")) return;
  e.preventDefault(); const open = f => { S.seq = rowsNow().map(x => +x.dataset.open); openTask(t.id); if (f) f(); }, [a, b] = actWords(t), edit = canEdit(t);
  popMenu({ left: e.clientX, top: e.clientY, bottom: e.clientY }, [["text", "Open", () => open()], ...(edit ? [
    ["check", a, () => rowAct(t, "done", r)], ["go", b, () => rowAct(t, "tmr", r)],
    ...(t.status === "done" ? [] : [...(asksDay(t) && t.status !== "hold" ? [] : [["cal", "Pick a date", () => open(() => { S.dpick = true; render(); })]]),
      t.priority === "high" ? ["flag", "Normal priority", () => update(t.id, { priority: "medium" }, "Priority: Medium")] : ["flag", "High priority", () => update(t.id, { priority: "high" }, "Priority: High")],
      ...(t.status === "hold" ? [] : [["clock", "Put on hold", () => update(t.id, { status: "hold" }, "On hold. It's off your open list.")]])])] : []), ...(canRemove(t) ? [["bin", "Move to Trash", () => askTrash(t.title, t.project, () => removeTasks([t.id]))]] : [])], t.title);
});
// Up and down walk through the list, Enter opens, D marks done, T moves to tomorrow
document.addEventListener("keydown", e => {
  if (PHONE.matches || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || document.querySelector(".veil,.popv,.solo") || !S.tasks) return;
  const a = document.activeElement, r = a && a.closest && a.closest(".main .task[data-open]"), l = rowsNow(), d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (d && l.length && (r || a === document.body)) { e.preventDefault(); const to = l[r ? Math.max(0, Math.min(l.length - 1, l.indexOf(r) + d)) : d > 0 ? 0 : l.length - 1]; to.focus({ preventScroll: true }); return to.scrollIntoView({ block: "nearest" }); }
  const k = e.key.toLowerCase(), t = r && task(r.dataset.open); if (!t || e.repeat || !canEdit(t) || t.owner === NOBODY || (k !== "d" && k !== "t")) return;
  e.preventDefault(); rowAct(t, k === "d" ? "done" : "tmr", r);
});
// The project filter opens as a small menu under its button
document.addEventListener("click", e => {
  const b = e.target.closest(".pwtop [data-act=pick]"), P = b && PICK[b.dataset.kind]; if (!P || PHONE.matches) return;
  e.stopImmediatePropagation(); const r = b.getBoundingClientRect();
  popMenu({ left: r.right - 260, top: r.top, bottom: r.bottom }, P.opts.map(([k, l, n]) => [k === P.cur ? "check" : "", l, () => { S.pf = k; S.anim = "list"; render(); }, n]), P.label);
});
