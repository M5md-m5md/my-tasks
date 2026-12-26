"use strict";
// The lists: My Work in 3 parts (what needs your OK, what is due today, the rest folded), and Waiting.
// The phone pages are here; laptops lay out the same parts in workView() and waitingView() in app.js.
// Loaded before app.js; styles are in phone.css and laptop.css.
const inPf = t => !S.pf || t.project === S.pf;
// Finished work that waits for your OK sits under its day, like any other task. With no day, it goes in the yellow card on top, with every other task of yours that has no date.
// On someone else's work the old date was their deadline, so only a date set after they finished counts as your day.
function dayPicked(t) {
  const said = (t.history || []).map(h => String(h.text)), at = said.map(x => /moved to Check/.test(x)).lastIndexOf(true), day = x => (x.match(/\bdue (\d{4}-\d\d-\d\d)/) || [])[1];
  return at < 0 || (said.slice(at).some(day) && t.due !== said.slice(0, at).map(day).filter(Boolean).pop());
}
const placed = t => !!t.due && canApprove(t) && (isMine(t) || dayPicked(t));
const noDay = t => canApprove(t) && !placed(t);
const onList = t => placed(t) || (isMine(t) && isOpen(t) && t.status !== "check"); // what My Work shows by day
const needsDay = t => noDay(t) || (onList(t) && !t.due); // on hold is left out: it has no date on purpose
const undated = () => S.tasks.filter(t => needsDay(t) && inPf(t)).sort((a, b) => noDay(b) - noDay(a) || todayRank(a) - todayRank(b) || a.id - b.id);
// Only what is due today: starred first, then started. A task that waits for another one goes last.
const todayRank = t => blocker(t) ? 3 : t.star ? 0 : t.status === "doing" ? 1 : 2;
const dueToday = open => open.filter(t => bucket(t.due) === "today").sort((a, b) => todayRank(a) - todayRank(b) || a.id - b.id);

// What the yellow card holds: "work" = everything of yours with no date, "waiting" = other people's work, "p:Name" = one project
const okFor = where => where.startsWith("p:") ? S.tasks.filter(t => noDay(t) && t.project === where.slice(2) && inScope(t)).sort(byDue) : undated().filter(t => where === "work" || (noDay(t) && !isMine(t)));
const okRow = (t, where) => row(t, PHONE.matches ? { by: isMine(t) ? "" : whoText(t), showDue: false, card: where } : { sub: isMine(t) ? "" : `From ${esc(whoText(t))}`, noProject: where.startsWith("p:"), work: noDay(t), showDue: false, card: where });
function okCard(list, where) {
  if (!list.length) return "";
  const open = S.okList === where, n = list.length, s = n > 1 ? "" : "s", work = where === "work";
  return `<div class="okc"><button class="okt" data-pw="oklist" data-k="${where}" aria-expanded="${open}"><b>${n} need${s} ${work ? "a date" : "your OK"}</b><small>${work ? "" : "No day picked. "}${open ? "Hide the list" : "See the list"}</small></button><button class="okgo" data-pw="start" data-k="${where}">${n > 1 ? "Start" : "Open"}</button></div>
    ${open ? `<div class="list">${list.map(t => okRow(t, where)).join("")}</div>` : ""}`;
}
const FOLDS = [["late", "Late", t => bucket(t.due) === "late"], ["soon", "Coming up", t => t.due > addDays(0)]];
function fold2(k, label, list) {
  if (!list.length) return "";
  const open = (S.folds || []).includes(k);
  return `<button class="dfold lf ${k}" data-pw="fold" data-k="${k}" aria-expanded="${open}">${label} <span class="n">${list.length}</span>${list.some(t => t.news) ? '<u class="nd" title="New reply"></u>' : ""}<i>${open ? "Hide" : "Show"}</i></button>
    ${open ? k === "soon" ? grouped(list) : `<div class="list">${list.map(t => row(t)).join("")}</div>` : ""}`;
}
function doneCounts() {
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const at = t => t.doneAt || t.updated, done = S.tasks.filter(t => isMine(t) && t.status === "done" && inPf(t)), list = done.filter(t => new Date(at(t)) >= start).sort((a, b) => String(at(b)).localeCompare(String(at(a))));
  return { today: done.filter(t => isToday(at(t))).length, week: list.length, list };
}
function doneLine(filter) {
  const d = doneCounts();
  return `<div class="pwtop"><button class="pwsum" data-pw="sum" aria-expanded="${!!S.showSum}">${d.today} done today · ${d.week} this week</button>${filter}</div>${S.showSum ? progress() : ""}`;
}
function workParts() {
  const todo = S.tasks.filter(t => onList(t) || noDay(t)), open = todo.filter(t => inPf(t) && !needsDay(t)), today = dueToday(open);
  return { todo, open, today, rest: open.filter(t => !today.includes(t)).sort(byDue) };
}
const todayList = (today, rest, ok) => today.length || rest.length || ok.length ? `<div class="sec" id="today">Today <span class="n">${today.length}</span></div>` +
    (today.length ? `<div class="list">${today.map(t => row(t, { showDue: false })).join("")}</div>` : `<div class="empty"><b>Nothing due today</b><span>${rest.length ? "Your other tasks are below." : "Pick a day for the tasks above."}</span></div>`)
  : `<div class="empty"><b>All clear</b><span>Tap + to add a task.</span></div>`;
const restFolds = rest => FOLDS.map(([k, label, f]) => fold2(k, label, rest.filter(f))).join("");
function phoneWork() {
  const { todo, today, rest } = workParts(), ok = undated();
  return head("My Work", "", "", true) + askCards() + doneLine(projFilter(todo)) + okCard(ok, "work") + todayList(today, rest, ok) + restFolds(rest) +
    holdFold(S.tasks.filter(t => isMine(t) && inPf(t))) + doneFold();
}
// A task 2 people share shows under each of them, with the other name on it
const withLine = (t, n) => { const l = ownersOf(t).filter(x => x !== n); return l.length ? `With ${esc(andList(l))}` : ""; };
// Waiting: only what others still have to do. What they finished waits for your OK in the card on top.
const waitParts = theirs => ({ pool: theirs.filter(t => !canApprove(t) && inPf(t)), ok: okFor("waiting") });
function phoneWaiting(theirs) {
  const { pool, ok } = waitParts(theirs), people = [...new Set(pool.flatMap(ownersOf))].sort();
  return head("Waiting on others", "", "", true) + `<div class="pwtop end">${projFilter(theirs)}</div>` + okCard(ok, "waiting") +
    (people.length ? people.map(p => { const rows = pool.filter(t => hasOwner(t, p)); return `<div class="sec" id="who-${esc(p)}">${esc(p)} <span class="n">${rows.length}</span></div><div class="list">${rows.map(t => row(t, { nudge: true, sub: withLine(t, p) })).join("")}</div>`; }).join("")
      : `<div class="empty"><b>All clear</b><span>Nobody owes you anything.</span></div>`) + holdFold(S.tasks.filter(t => isGiven(t) && inPf(t)));
}

// ---------- the work behind an approval: 1 tap to open it ----------
const webLinks = s => (String(s || "").match(/https?:\/\/[^\s<>"”]+/g) || []).map(u => u.replace(/[.,;:)\]]+$/, "")).filter(u => !/claude\.ai\/(code|chat|project)\//.test(u)); // a chat is where the task came from, not the work
function workLink(t) {
  if (/^https?:\/\//.test(t.link || "")) return t.link;
  if (!canApprove(t) && !(t.ask && isOpen(t) && isMine(t))) return "";
  for (const m of [...(t.msgs || [])].reverse()) if (m.from === "Claude") { const l = webLinks(m.text); if (l.length) return l[l.length - 1]; }
  return webLinks(`${t.ask || ""}\n${t.now || ""}\n${t.notes || ""}`)[0] || "";
}
function linkName(url) {
  let h = ""; try { h = new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return "Open the work"; }
  if (h === "claude.ai") return "Open the page";
  if (/slack\.com$/.test(h)) return "Open in Slack";
  if (h === "docs.google.com" || h === "drive.google.com") return "Open the file";
  return `Open ${h}`;
}
function workRow(t, edit) {
  if (t.status === "done") return "";
  const url = workLink(t);
  if (url) return `<a class="owork" href="${esc(url)}" target="_blank" rel="noopener">${esc(linkName(url))}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16L16.5 7.5M9.5 7h7.5v7.5"/></svg></a>`;
  return edit && canApprove(t) && !t.waiting && /\b(read|look|review|check|approve|see|watch|listen)\b/i.test(t.ask || "") ? `<button class="owork none" data-pw="asklink">No link here yet<b>Ask Claude for it</b></button>` : "";
}

// A picked day brings the next task with no date; after the last one the pop-up closes
function setDay(id, due, msg) {
  const seq = (S.seq || []).filter(x => task(x)), next = task(seq[seq.indexOf(id) + 1]);
  if (S.open === id && due && (inRun() || needsDay(task(id)))) { if (next && (inRun() || needsDay(next))) stepTask(1); else closeTask(); }
  return update(id, { due }, msg);
}
// ---------- going through the card one task at a time ----------
const inRun = () => !!S.run && S.run === S.seq; // opening a task from a list makes a new S.seq, which ends the run
function runCount(t) {
  if (!inRun() || S.run.length < 2) return "";
  const at = S.run.indexOf(t.id);
  return `<span class="orun">${at + 1} of ${S.run.length}${at < S.run.length - 1 ? `<button data-act="next">Skip</button>` : ""}</span>`;
}
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-pw]"); if (!el || swiped) return;
  e.stopImmediatePropagation();
  const k = el.dataset.pw, v = el.dataset.k;
  if (k === "link") return; // the browser opens it; the row stays closed
  if (k === "change") { const d = $("#draft"); d.placeholder = "What should change?"; return d.focus(); }
  if (k === "goto") {
    if (v !== "today" && !(S.folds || []).includes(v)) { S.folds = [...(S.folds || []), v]; render(); }
    const to = v === "today" ? $("#today") : document.querySelector(`.lf[data-k="${v}"]`);
    return to && to.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  }
  if (k === "oklist") { S.okList = S.okList === v ? "" : v; return render(); }
  if (k === "sum") { S.showSum = !S.showSum; return render(); }
  if (k === "fold") { const f = S.folds || []; S.folds = f.includes(v) ? f.filter(x => x !== v) : [...f, v]; return render(); }
  if (k === "start") { S.run = S.seq = okFor(v).map(t => t.id); return openTask(S.seq[0]); }
  if (k === "asklink") {
    const t = task(S.open); el.disabled = true;
    try { merge(await api(`tasks/${t.id}/msg`, "POST", { text: "Please add the link to the finished work on this task, so I can open it before I approve it." })); } catch (err) { el.disabled = false; return; }
    render(); return toast("Asked Claude for the link", () => unsendTask(t.id, true));
  }
  if (k === "ok") {
    const id = S.open; if (S.approving === id) return; S.approving = id; satisfy(el);
    setTimeout(() => {
      S.approving = 0;
      if (S.open === id && inRun()) { if (S.run.indexOf(id) < S.run.length - 1) stepTask(1); else closeTask(); }
      update(id, { status: "done" }, canApprove(task(id)) ? "Approved ✓" : cheer());
    }, calm ? 0 : 420);
  }
});
