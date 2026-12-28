"use strict";
// Laptop only: the profile button at the bottom left with its small menu, and every keyboard shortcut.
// KEYS is the list people read, so a new shortcut needs a line there and a line in the code below.
// Plain letters on purpose, so they do not clash with the browser or the Mac. Only ⌘K and ⌘B (his pick) and ⌘Z use the command key. Loaded before app.js; styles are at the end of laptop.css.
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), CMD = MAC ? "⌘" : "Ctrl";
const KEYS = [
  ["Anywhere", "N adds what fits the tab you are on.", [[["?"], "Open shortcuts"], [[CMD, "K"], "Search"], [[CMD, "B"], "Go to a project"], [["N"], "New task, question or business"], [["H"], "My Work"], [["←", "→"], "The tab before or after"], [[CMD, "Z"], "Undo, while the Undo button shows"], [["Esc"], "Close or go back"]]],
  ["On a task", "Point at it with the mouse, reach it with ↑ ↓, or open it.", [[["↑", "↓"], "Move through the list"], [["Enter"], "Open"], [["D"], "Done or Approve"], [["T"], "Tomorrow"], [["C"], "Pick a date"], [["S"], "Status"], [["P"], "Priority"], [["W"], "Who does it"], [["M"], "Message Claude"], [["L"], "Copy the link"], [["⌫"], "Move to Trash, asks first"], [["←", "→"], "Task before or after, when 1 is open"], [[MAC ? "⌥" : "Alt", "↑", "↓"], "Move it up or down in your day"]]],
];

// ---------- the profile button ----------
const needsLook = () => ME_NAME === "Muhammad" && (connCount().ask || connCount().broken);
const meBtn = () => `<button class="meb" data-me aria-haspopup="menu" aria-label="${esc(ME_NAME)}, your profile">${face(ME_NAME)}<b>${esc(ME_NAME)}</b>${needsLook() ? `<u class="nd" title="Connect Claude needs you"></u>` : ""}${pi("up")}</button>`;
// Shortcuts stands right above it, marked New until this person opened the list once on this computer
let keysNew = true; try { keysNew = !localStorage.getItem("mt.keys"); } catch (e) {}
const keysBtn = () => `<button class="nv keysb" data-keys aria-label="Shortcuts">${pi("keys")}<span>Shortcuts${keysNew ? "<u>New</u>" : ""}</span><kbd>?</kbd></button>`;
function meMenu(b) {
  const r = b.getBoundingClientRect(), his = ME_NAME === "Muhammad", cc = connCount();
  popMenu({ left: r.left, top: r.top, bottom: r.bottom }, [
    ["camera", picWord(), myPicture],
    ["link", "Connect Claude", () => openMenu(), his && cc.all ? `${needsLook() ? '<u class="nd"></u>' : ""}${cc.on} of ${cc.all}` : null],
    ...(his ? [["team", "Your team", () => openMenu("team"), (S.team || []).length || null]] : []),
    ["out", "Sign out", signOut]], "Your profile", `<div class="meh">${face(ME_NAME)}<p><b>${esc(ME_NAME)}</b><small>${his ? "This is your board" : "On Muhammad's board"}</small></p></div>`);
}
document.addEventListener("click", e => { if (e.target.closest("[data-keys]")) { e.stopImmediatePropagation(); return showKeys(); } const b = e.target.closest("[data-me]"); if (b) { e.stopImmediatePropagation(); meMenu(b); } });

// ---------- the list of shortcuts ----------
function showKeys() {
  if (keysNew) { keysNew = false; try { localStorage.setItem("mt.keys", "1"); } catch (e) {} const u = $(".keysb u"); if (u) u.remove(); }
  closePop(); const v = document.createElement("div"); v.className = "popv shade";
  v.innerHTML = `<section class="keysp" role="dialog" aria-modal="true" aria-label="Shortcuts"><header><b>Shortcuts</b><button aria-label="Close">${pi("x")}</button></header><div>${KEYS.map(([name, hint, l]) => `<section><h3>${name}</h3>${hint ? `<p>${hint}</p>` : ""}<dl>${l.map(([k, what]) => `<div><dt>${what}</dt><dd>${k.map(x => `<kbd>${x}</kbd>`).join("")}</dd></div>`).join("")}</dl></section>`).join("")}</div></section>`;
  document.body.append(v); v.querySelector("button").focus({ preventScroll: true, focusVisible: false });
  v.addEventListener("click", e => { e.stopPropagation(); if (e.target === v || e.target.closest("button")) closePop(); });
}

// ---------- which task a key is for ----------
// The open one, else the row you reached with the keys, else the row under the mouse. The one you used last wins.
let byMouse = false, mouseAt = "";
const typing = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
document.addEventListener("mousemove", e => {
  const at = e.screenX + "," + e.screenY; if (at === mouseAt || PHONE.matches) return; mouseAt = at; byMouse = true; // the browser also sends this when only the page moved
  const a = document.activeElement, r = a && a.matches && a.matches(".main .task[data-open]") && e.target.closest && e.target.closest(".main .task[data-open]"); if (r && r !== a) a.blur();
}, { passive: true });
function keyRow() {
  if (typing()) return null; const a = document.activeElement, on = a && a.closest && a.closest(".main .task[data-open]");
  return on || (byMouse && document.querySelector(".main .task[data-open]:hover,.main .mini[data-open]:hover")) || null;
}
// After a menu, a pop-up or an open task closes, the row you were on is reached again, or the one that took its place
let backTo = null;
const noteRow = r => { if (!S.open) backTo = r && r === document.activeElement ? { id: r.dataset.open, at: rowsNow().indexOf(r) } : null; };
function keysBack() {
  if (!backTo) return; if (S.open) backTo.id = String(S.open);
  if (document.querySelector(".veil,.popv,.solo")) return;
  const l = rowsNow(), { id, at } = backTo, a = document.activeElement; backTo = null;
  if (a && a !== document.body && !a.matches(".task")) return;
  const to = l.find(r => r.dataset.open === id) || l[Math.min(at, l.length - 1)]; if (to) to.focus({ preventScroll: true });
}

// ---------- what each key does to a task. r = its row, or null when it is open ----------
function keyMenu(t, r, items, name) {
  const b = (r || $("[data-lp=status]")).getBoundingClientRect();
  popMenu({ left: r ? b.left + 40 : b.left, top: b.top, bottom: b.bottom }, items, name); noteRow(r); focusMenu();
}
const focusMenu = () => { const l = [...document.querySelectorAll(".pop button")], on = l.find(b => b.querySelector("svg path")) || l[0]; if (on) on.focus({ preventScroll: true }); }; // the one that is set now has the tick
const openRow = r => { noteRow(r); r.click(); };
const TASKKEYS = {
  d(t, r) {
    if (t.owner === NOBODY) return;
    const b = !r && $(".lfoot [data-status=done],.lfoot [data-pw=ok]"); if (b) return b.click();
    rowAct(t, "done", r && r.matches(".task") ? r : null);
  },
  t(t, r) { if (t.owner === NOBODY) return; noteRow(r); if (!r && t.due === addDays(1)) return TASKKEYS.c(t, r); rowAct(t, "tmr", r); focusSheet(); },
  c(t, r) { if (r) { noteRow(r); S.dayFor = t.id; S.dayNew = true; } else S.dpick = true; render(); focusSheet(); },
  s(t, r) { keyMenu(t, r, Object.keys(WORD).map(s => [t.status === s ? "check" : "", WORD[s], () => t.status !== s && (s === "done" ? TASKKEYS.d(t, r && document.contains(r) ? r : r && rowsNow().find(x => x.dataset.open == t.id) || r) : update(t.id, { status: s }, s === "hold" ? "On hold. It's off your open list." : `Moved to ${WORD[s]}`))]), "Status"); },
  p(t, r) { const cur = t.priority || "medium"; keyMenu(t, r, PRIOS.map(([k, l]) => [k === cur ? "check" : "", l, () => k !== cur && update(t.id, { priority: k }, `Priority: ${l}`)]), "Priority"); },
  w(t, r) { noteRow(r); askWho("Who does it?", t.project, ownersOf(t), n => giveTask(t.id, n)); focusSheet(); },
  m(t, r) { if (r) openRow(r); const b = $("[data-mo=chat]"); if (b) b.click(); },
  l(t) { copyLink(t); },
  del(t, r) { if (!canRemove(t)) return toast("Only the person who made this task can remove it."); noteRow(r); askTrash(t.title, t.project, () => { if (S.open === t.id) closeTask(); removeTasks([t.id]); }); },
};
const PAGEKEYS = {
  n: () => newHere(),
  h: () => $(".side [data-view=work]").click(),
};
function sideTab(d) {
  const l = [...(document.querySelector(".pdays,.ptabs,.pwtop .wseg") || { children: [] }).children].filter(b => b.matches("button")), i = l.findIndex(b => b.matches(".on,[aria-pressed=true]"));
  if (l[i + d]) l[i + d].click(); return l.length > 0;
}
const undoKey = () => { const b = [...document.querySelectorAll(".toast button")].find(x => x.textContent === "Undo"); if (b) b.click(); return !!b; };

// ---------- lists that open over the page: the dates, the people, any choice ----------
const sheetNow = () => document.querySelector(".dsheet:not(.abt)") || document.querySelector(".panel.pick");
const sheetBtns = s => [...s.querySelectorAll(".pko,.whogo .btn,.cal button")].filter(b => !b.disabled);
function focusSheet() { const s = sheetNow(); if (!s) return; const b = s.querySelector(".cal .on,.cal .now,.pko.on") || sheetBtns(s)[0]; if (b) b.focus({ preventScroll: true }); }
function sheetKey(e, s) {
  const step = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[e.key], a = document.activeElement, days = [...s.querySelectorAll("[data-calday]")], day = days.indexOf(a), side = /Left|Right/.test(e.key);
  if (step) {
    if (days.length && day >= 0) { const to = days[day + step * (side ? 1 : 7)]; if (to) to.focus(); else if (step < 0) sheetBtns(s)[0].focus(); return true; }
    const l = sheetBtns(s), i = l.indexOf(a); if (side && !days.length) return true; // the open task behind the list stays where it is
    l[i < 0 ? (step > 0 ? 0 : l.length - 1) : (i + step + l.length) % l.length].focus(); return true;
  }
  if ((e.key === "Enter" || e.key === " ") && a && s.contains(a) && a.dataset.n && a.matches(".whos .pko")) { // Enter ticks a person and goes to the button; Space only ticks
    const n = a.dataset.n; a.click(); const to = e.key === " " ? [...document.querySelectorAll(".whos .pko")].find(b => b.dataset.n === n) : $(".whogo .btn:not(:disabled)"); if (to) to.focus({ preventScroll: true }); return true;
  }
  if (e.key === "Enter" && a && a.dataset.cal !== undefined && s.contains(a)) { a.click(); focusSheet(); return true; }
  return false;
}

// Letters on an Arabic (or any other) keyboard work by the place of the key
const keyOf = e => { const k = e.key || ""; if (k === "؟") return "?"; if (k.length !== 1 || k.charCodeAt(0) < 128) return k.length === 1 ? k.toLowerCase() : k;
  const c = (e.code || "").match(/^Key([A-Z])$/); return c ? c[1].toLowerCase() : e.code === "Slash" && e.shiftKey ? "?" : k; };
document.addEventListener("keydown", e => {
  if (PHONE.matches || !S.tasks || !S.authed || e.isComposing || e.defaultPrevented) return;
  const k = keyOf(e), stop = () => { e.preventDefault(); e.stopImmediatePropagation(); }, pop = document.querySelector(".popv");
  if ((MAC ? e.metaKey : e.ctrlKey) && (k === "k" || k === "b") && !e.shiftKey && !e.altKey) { // the search pop-up, and the same one with only projects
    const over = document.querySelector(".veil,.solo"); if (pop || (over && !over.matches(".sveil"))) return;
    stop(); return e.repeat || (over && !!S.onlyProj === (k === "b")) ? undefined : openSearch(k === "b");
  }
  if (typing()) return;
  if ((MAC ? e.metaKey : e.ctrlKey) && k === "z" && !e.shiftKey && !e.altKey) { if (!pop && undoKey()) stop(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (pop) { // a letter goes to the next choice that starts with it
    if (k === "?" && pop.querySelector(".keysp")) { stop(); return closePop(); }
    if (k.length !== 1 || k === " " || !pop.querySelector(".pop")) return;
    const l = [...pop.querySelectorAll(".pop button")], i = l.indexOf(document.activeElement), to = [...l.slice(i + 1), ...l.slice(0, i + 1)].find(b => keyWord(b).startsWith(k)); stop(); if (to) to.focus(); return;
  }
  const over = sheetNow(); if (over && sheetKey(e, over)) return stop();
  if (k === "?" && !e.repeat) { stop(); return showKeys(); }
  if (e.shiftKey) return;
  const veil = document.querySelector(".veil,.solo"), open = S.open && task(S.open); if (veil && !(open && !over && !S.search && !S.ask && !S.share && !S.tell && !S.back && !L.status && !M.sheet)) return;
  const row = veil ? null : keyRow(), arrow = k === "ArrowDown" ? 1 : k === "ArrowUp" ? -1 : 0;
  if (!veil) {
    if (arrow) { // up and down walk through the list
      const l = rowsNow(), a = document.activeElement; if (!l.length || !(row || a === document.body || a.matches("button"))) return;
      stop(); byMouse = false; const at = l.indexOf(row), to = l[at >= 0 ? Math.max(0, Math.min(l.length - 1, at + arrow)) : arrow > 0 ? 0 : l.length - 1];
      to.focus({ preventScroll: true }); return to.scrollIntoView({ block: "nearest" });
    }
    if ((k === "ArrowLeft" || k === "ArrowRight") && !e.repeat) { if (sideTab(k === "ArrowRight" ? 1 : -1)) stop(); return; }
    if (k === "Enter" && row && (row === document.activeElement || document.activeElement === document.body)) { stop(); return openRow(row); }
    if (PAGEKEYS[k]) { stop(); return e.repeat ? undefined : PAGEKEYS[k](); }
  }
  const act = TASKKEYS[k === "Backspace" || k === "Delete" ? "del" : k], t = open || (row && task(row.dataset.open));
  if (!act || !t || e.repeat || !canEdit(t)) return;
  stop(); act(t, veil ? null : row);
}, true);
const keyWord = b => b.textContent.trim().toLowerCase();
