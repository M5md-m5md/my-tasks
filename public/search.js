"use strict";
// The Search page on a phone, his pick on 27 Dec 2026: like search in Slack. Full page, 1 flat list, 1 line per thing.
// Before you type: recent searches, recent files, then the people and projects that changed last. While you type: people, projects and tasks in the same list.
// Laptops keep the pop-up (searchSheet in app.js). Loaded before app.js; styles are at the end of phone.css.
const SVG = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const CLOCK = SVG('<path d="M4.5 12a7.8 7.8 0 1 0 2.600-5.800L4.500 8.500"/><path d="M4.500 4.500v4h4M12 8v4.300l2.800 1.700"/>'), NEXT = SVG('<path d="M9.500 5.500L16 12l-6.500 6.500"/>'), TICK = SVG('<path d="M6 12.500l4 4 8-9"/>');
// Kept on this device only, never sent
let searched = []; try { searched = JSON.parse(localStorage.getItem("mt.searched")) || []; } catch (e) {}
const keepSearches = l => { searched = l; try { localStorage.setItem("mt.searched", JSON.stringify(l)); } catch (e) {} };
function noteSearch() { const q = (S.sq || "").trim(); if (q.length > 1) keepSearches([q, ...searched.filter(x => fold(x) !== fold(q))].slice(0, 12)); }

// 1 line: a face or an icon, the name, and at most 1 short word on the right
const sIcon = (svg, cls = "") => `<span class="sico ${cls}">${svg}</span>`;
const sLine = (attr, icon, name, end = "", cls = "", sub = "") => `<button class="sln ${cls}" ${attr}>${icon}<span class="snm"><b>${name}</b>${sub ? `<small>${sub}</small>` : ""}</span>${end}</button>`;
const sPerson = (n, words = []) => sLine(`data-sx="say" data-k="${esc(n)}"`, face(n), mark(n, words));
const sProject = (p, words = []) => sLine(`data-sx="go" data-view="p:${esc(p.name)}"`, sIcon(ICON.projects), mark(p.name, words));
const sFile = (x, words = []) => `<a class="sln" data-sx="file" href="${esc(x.url)}" target="_blank" rel="noopener">${sIcon(ICON.files)}<span class="snm"><b>${mark(x.title, words)}</b></span></a>`;
function sTask(t, words = [], sub = "") {
  const done = t.status === "done", late = isOpen(t) && isLate(t);
  const end = done ? "Done" : t.status === "hold" ? "On hold" : canApprove(t) ? "Check" : t.due ? (t.due === addDays(0) ? "Today" : t.due === addDays(1) ? "Tomorrow" : short(t.due)) : "";
  return sLine(`data-open="${t.id}"`, done ? sIcon(TICK) : ownersOf(t)[0] === NOBODY ? face(NOBODY) : face(ownersOf(t)[0]), mark(t.title, words), end ? `<em class="${late && !canApprove(t) ? "late" : ""}">${end}</em>` : "", done ? "past" : "", sub);
}
const sGroup = l => l.length ? `<div class="sgr">${l.join("")}</div>` : "";
const allFiles = () => S.projects.flatMap(p => (p.files || []).map(x => ({ ...x, project: p.name }))).sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
// People and projects in 1 list, the one that changed last on top
function sRecent() {
  const seen = new Map(), open = S.tasks.filter(isOpen).sort(newest);
  for (const t of open) { for (const n of others(t)) if (n !== NOBODY && !seen.has("n" + n)) seen.set("n" + n, sPerson(n)); if (!seen.has("p" + t.project)) seen.set("p" + t.project, sProject(proj(t.project))); }
  return [...seen.values()];
}
function phoneResults() {
  const q = (S.sq || "").trim(), words = queryWords(q), back = l => sLine('data-sx="list" data-k=""', sIcon(ICON.back, "bare"), l, "", "shd");
  if (!words.length && S.sIn === "searches") return sGroup([back("Recent searches")]) + sGroup(searched.map(x => sLine(`data-sx="say" data-k="${esc(x)}"`, sIcon(CLOCK, "bare"), esc(x)))) + (searched.length ? sGroup([sLine('data-sx="forget"', sIcon("", "bare"), "Clear the list", "", "quiet")]) : "");
  if (!words.length && S.sIn === "files") return sGroup([back("Recent files")]) + sGroup(allFiles().slice(0, 30).map(x => sFile(x)));
  if (!words.length) return sGroup([searched.length ? sLine('data-sx="list" data-k="searches"', sIcon(CLOCK, "bare"), "Recent searches", NEXT) : "", allFiles().length ? sLine('data-sx="list" data-k="files"', sIcon(ICON.files, "bare"), "Recent files", NEXT) : ""].filter(Boolean)) + sGroup(sRecent());
  const num = q.replace(/^#/, ""), hits = S.tasks.map(t => { const f = taskFields(t), m = String(t.id) === num ? { score: 1e6, where: 0 } : match(f, words); return m && { t, f, ...m }; }).filter(Boolean).sort((a, b) => b.score - a.score || newest(a.t, b.t));
  const names = [...new Set(S.tasks.flatMap(others))].filter(n => n !== NOBODY && match([["", n]], words)), who = names.filter(n => fold(n).startsWith(fold(q))).sort((a, b) => a.length - b.length)[0];
  // A person's name: what that person has comes first, the late ones on top
  const theirs = who ? hits.filter(h => isOpen(h.t) && hasOwner(h.t, who)).sort((a, b) => byDue(a.t, b.t)) : [];
  // A second small line only when the words are not in the name, the person or the project
  const line = ({ t, f, where }) => sTask(t, words, where > 0 ? `${f[where][0]}: ${snippet(f[where][1], words)}` : "");
  const rest = hits.filter(h => !theirs.includes(h)), is = s => rest.filter(h => s.includes(h.t.status)).slice(0, MAXHITS).map(line);
  const questions = (S.questions || []).filter(x => !x.archived && match([["", x.text], ["", `Q${x.id}`], ["", x.asked_by], ["", x.answer], ["", x.context]], words));
  const html = sGroup([...names.filter(n => fold(n) !== fold(q)).map(n => sPerson(n, words)), ...S.projects.filter(p => match([["", p.name]], words)).map(p => sProject(p, words))]) +
    sGroup(theirs.map(line)) + sGroup(is(["todo", "doing", "check"])) + sGroup(is(["hold"])) +
    sGroup(questions.map(x => sLine(`data-q="${x.id}"`, sIcon("?"), mark(x.text, words)))) + sGroup(allFiles().filter(x => match([["", x.title], ["", x.note]], words)).map(x => sFile(x, words))) + sGroup(is(["done"]));
  return html || `<p class="snone">Nothing found. Try fewer words.</p>`;
}
function searchPage() {
  return `<div class="stop"><div class="sfld">${ICON.search}<input id="sq" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search" aria-label="Search" value="${esc(S.sq || "")}"><button data-sx="clear" aria-label="Clear the words">×</button></div><button class="sout" data-sx="out" aria-label="Close search">${SVG('<path d="M6 6l12 12M18 6L6 18"/>')}</button></div><div class="spage" id="sres">${phoneResults()}</div>`;
}
// Opens in the same tap, so the keyboard comes up at once
function goSearch() {
  if (S.view !== "search") { S.sFrom = S.view; S.sq = ""; S.sIn = ""; S.sel = null; S.plan = null; S.view = "search"; S.anim = false; render(); }
  window.scrollTo(0, 0); $("#sq").focus({ preventScroll: true });
}
const drawSearch = () => { $("#sres").innerHTML = phoneResults(); window.scrollTo(0, 0); };
document.addEventListener("click", e => {
  if (S.view !== "search" || !PHONE.matches) return;
  const box = $("#sq"), el = e.target.closest("[data-sx]"), k = el && el.dataset.sx;
  if (e.target.closest("#sres [data-open],#sres [data-q]") || k === "go" || k === "file") { noteSearch(); if (box) box.blur(); return; } // app.js opens it, without the keyboard over it
  if (!el) return;
  e.stopImmediatePropagation();
  if (k === "out") { noteSearch(); if (box) box.blur(); S.view = S.sFrom || "work"; S.sq = ""; window.scrollTo(0, 0); return render(); }
  if (k === "clear") { noteSearch(); S.sq = box.value = ""; drawSearch(); return box.focus(); }
  if (k === "list") { S.sIn = el.dataset.k; if (S.sIn) box.blur(); return drawSearch(); }
  if (k === "forget") { keepSearches([]); S.sIn = ""; return drawSearch(); }
  if (k === "say") { S.sq = box.value = el.dataset.k; S.sIn = ""; noteSearch(); box.blur(); return drawSearch(); }
}, true);
