"use strict";
// The open task on a laptop, on the same idea as the phone: the name, 4 facts (status, due, who, priority), your part and 1 big button.
// Everything else is under "More about this task". The chat with Claude stays on the right.
// Shares its parts with phone.js. Loaded before app.js; styles are in laptop.css.
const L = { id: null, more: false, status: false };
const MEANS = { todo: "Not started yet", doing: "Work has started", hold: "Paused, off the open list", check: "Finished, waiting for an OK", done: "Approved and closed" };
const lFact = (label, inner, attr, open, edit, cls = "") => `<button class="lf3 ${cls}" ${attr} ${open === null ? "" : `aria-expanded="${open}"`} ${edit ? "" : "disabled"}><small>${label}</small><span>${inner}${edit ? pi("go") : ""}</span></button>`;
const lMenu = t => `<div class="lmenu" role="menu" aria-label="Status">${Object.keys(WORD).map(s => `<button class="${t.status === s ? "on" : ""}" role="menuitemradio" aria-checked="${t.status === s}" data-status="${s}"><i class="sd ${s}"></i><b>${WORD[s]}</b>${t.status === s ? pi("check") : "<i></i>"}<small>${MEANS[s]}</small></button>`).join("")}</div>`;
function lNav(t) {
  const seq = (S.seq || []).filter(id => task(id)), i = seq.indexOf(t.id); if (seq.length < 2 || i < 0) return "";
  return `<button data-act="prev" aria-label="Previous task" ${i ? "" : "disabled"}>${pi("back")}</button><button data-act="next" aria-label="Next task" ${i < seq.length - 1 ? "" : "disabled"}>${pi("go")}</button>`;
}
function laptopPanel(t) {
  if (L.id !== t.id || S.fresh === true) Object.assign(L, { id: t.id, more: false, status: false });
  const edit = canEdit(t), late = t.due && t.due < addDays(0) && isOpen(t), wait = blocker(t), part = mPart(t), next = briefOf(t).next.replace(/^Due .*$/, ""), steps = (t.steps || []).length, main = mMain(t, edit);
  const seq = (S.seq || []).filter(id => task(id)), at = seq.indexOf(t.id), behind = at < 0 ? 0 : Math.min(2, seq.length - 1 - at);
  const fresh = S.fresh === true ? " fresh opening" : S.fresh === "next" ? " fresh slide-next" : S.fresh === "prev" ? " fresh slide-prev" : S.fresh ? " fresh" : "";
  return `<div class="veil lp" data-act="close"><div class="stack">${behind > 1 ? '<div class="ghost g2"></div>' : ""}${behind ? '<div class="ghost g1"></div>' : ""}<section class="panel bare${edit ? "" : " ro"}${fresh}" role="dialog" aria-label="${esc(t.title)}"><div class="psplit">
    <div class="lleft"><p class="lproj"><span>${esc(t.project)}</span>${runCount(t)}</p>${mTitle(t, edit)}
      <div class="lfacts">${lFact("Status", `<i class="sd ${t.status}"></i><b>${WORD[t.status]}</b>`, 'data-lp="status" aria-haspopup="menu"', L.status, edit)}
        ${lFact("Due", `<b>${prettyDue(t.due)}</b>`, 'data-act="dpick"', !!S.dpick, edit, late ? "late" : "")}
        ${lFact("Who", `<b>${!t.owner ? "Me" : esc(t.owner)}</b>`, `data-tm="give" data-id="${t.id}"`, null, edit)}
        ${lFact("Priority", `<b class="pr-${t.priority || "medium"}">${prioWord(t, "Medium")}</b>`, `data-tm="prio" data-id="${t.id}"`, null, edit)}
        ${L.status ? lMenu(t) : ""}${S.dpick ? datePick(t) : ""}</div>
      <div class="pleft"><div class="oask ${part[0]}"><small>${esc(part[1])}</small><p>${linkify(esc(part[2]))}</p></div>
        ${next && isOpen(t) ? `<p class="lnext"><small>Next</small>${linkify(esc(next))}</p>` : ""}
        ${planBox(t)}${twinBox(t)}
        ${workRow(t, edit)}
        ${tellLine(t)}
        ${wait && t.status !== "done" ? `<button class="lwait" data-tm="after" data-id="${t.id}" ${edit ? "" : "disabled"}>${pi("clock")}<b>Waits for “${esc(wait.title)}”</b></button>` : ""}
        ${steps ? stepsBox(t, edit) : ""}
        ${edit ? "" : `<p class="whose">Only ${esc(whoText(t))} can change this task.</p>`}
        <button class="lmore" data-lp="more" aria-expanded="${L.more}">${L.more ? "Show less" : "More about this task"}${pi("go")}</button>
        ${L.more ? `<div class="ogrp otext">${mText(t, [part[2], next])}</div>${steps ? "" : stepsBox(t, edit)}
        <div class="ogrp">${mRest(t, edit)}${mFolds(t)}` : ""}</div>
      ${main ? `<div class="lfoot">${main}</div>` : ""}</div>
    <div class="pright"><div class="lchead"><b>Claude</b>${lNav(t)}${mClose()}</div>${mTalk(t)}</div>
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
  e.stopImmediatePropagation();
  if (el.dataset.mo) { const d = $("#draft"); if (el.dataset.mo === "change") d.placeholder = changeHint(); return d.focus(); }
  if (el.dataset.lp === "status") { L.status = !L.status; render(); const on = $(".lmenu .on"); return on && on.focus({ focusVisible: false }); }
  L.more = !L.more; render();
  if (L.more) $(".lmore").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
});
document.addEventListener("keydown", e => {
  if (!L.status || PHONE.matches || !S.open || S.ask) return;
  if (e.key === "Escape") { L.status = false; e.stopImmediatePropagation(); render(); return $("[data-lp=status]").focus(); }
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const l = [...document.querySelectorAll(".lmenu button")], i = l.indexOf(document.activeElement); e.preventDefault();
  l[(i + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length].focus();
}, true);
