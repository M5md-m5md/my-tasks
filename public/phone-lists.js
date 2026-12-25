"use strict";
// The lists: My Work in 3 parts (what needs your OK, 5 tasks to do next, the rest folded), and Waiting.
// The phone pages are here; laptops lay out the same parts in workView() and waitingView() in app.js.
// Loaded before app.js; styles are in phone.css and laptop.css.
const NEXT_MAX = 5;
const inPf = t => !S.pf || t.project === S.pf;
// Everything finished that waits for your OK, whoever did it
const approvals = () => S.tasks.filter(t => canApprove(t) && inPf(t)).sort(byDue);
const byStart = t => t.status === "doing" ? 0 : 1;
function nextRank(t) {
  if (t.star) return 0;
  const b = bucket(t.due);
  if (b === "today") return 1;
  if (b === "late") return 2;
  if (t.due && t.due <= addDays(7)) return 3;
  if (t.status === "doing") return 4;
  return t.due ? 5 : 6;
}
// The tasks to do next: starred first, then due today, late (oldest first), this week, started, the rest. A task that waits for another one can't be next.
const doNext = open => open.filter(t => !blocker(t)).sort((a, b) => nextRank(a) - nextRank(b) || (a.due || "").localeCompare(b.due || "") || byStart(a) - byStart(b) || a.id - b.id).slice(0, NEXT_MAX);

// Approvals shown by one card: "work" = all, "waiting" = other people's work, "p:Name" = one project
const okFor = where => where.startsWith("p:") ? S.tasks.filter(t => canApprove(t) && t.project === where.slice(2) && inScope(t)).sort(byDue) : approvals().filter(t => where === "work" || !isMine(t));
const okRow = (t, where) => row(t, PHONE.matches ? { by: isMine(t) ? "" : whoText(t) } : { sub: isMine(t) ? "" : `From ${esc(whoText(t))}`, noProject: where.startsWith("p:"), work: true });
function okCard(list, where) {
  if (!list.length) return "";
  const open = S.okList === where, n = list.length;
  return `<div class="okc"><button class="okt" data-pw="oklist" data-k="${where}" aria-expanded="${open}"><b>${n} need${n > 1 ? "" : "s"} your OK</b><small>${open ? "Hide the list" : "See the list"}</small></button><button class="okgo" data-pw="start" data-k="${where}">${n > 1 ? "Start" : "Open"}</button></div>
    ${open ? `<div class="list">${list.map(t => okRow(t, where)).join("")}</div>` : ""}`;
}
const FOLDS = [["today", "Due today", t => bucket(t.due) === "today"], ["late", "Late", t => bucket(t.due) === "late"], ["soon", "Coming up", t => t.due > addDays(0)], ["nodate", "No date yet", t => !t.due]];
function fold2(k, label, list, more) {
  if (!list.length) return "";
  const open = (S.folds || []).includes(k);
  return `<button class="dfold lf" data-pw="fold" data-k="${k}" aria-expanded="${open}">${label} <span class="n">${list.length}${more ? " more" : ""}</span>${list.some(t => t.news) ? '<u class="nd" title="New reply"></u>' : ""}<i>${open ? "Hide" : "Show"}</i></button>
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
function workParts(mine) {
  const todo = mine.filter(t => t.status !== "check"), open = todo.filter(inPf), next = doNext(open);
  return { todo, open, next, rest: open.filter(t => !next.includes(t)).sort(byDue) };
}
const nextList = (next, open, ok) => next.length ? `<div class="sec">Do next <span class="n">${next.length}</span></div><div class="list">${next.map(t => row(t)).join("")}</div>`
  : !open.length ? `<div class="empty"><b>${ok.length ? "Nothing else to do" : "All clear"}</b><span>Tap + to add a task.</span></div>` : "";
const restFolds = (rest, next) => FOLDS.map(([k, label, f]) => fold2(k, label, rest.filter(f), next.some(f))).join("");
function phoneWork(mine) {
  const { todo, open, next, rest } = workParts(mine), ok = approvals();
  return head("My Work", "", "", true) + doneLine(projFilter([...todo, ...S.tasks.filter(canApprove)])) + okCard(ok, "work") + nextList(next, open, ok) + restFolds(rest, next) +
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

// On the laptop: open the work, approve it or ask for a change, right under "Your part"
const okBar = (t, edit) => !canApprove(t) ? "" : `<div class="okbar">${workRow(t, edit)}<button class="okyes" ${inRun() ? 'data-pw="ok"' : 'data-status="done"'}>Approve</button><button class="okno" data-pw="change">Ask for a change</button></div>`;

// ---------- going through the approvals one at a time ----------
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
    if (!(S.folds || []).includes(v)) { S.folds = [...(S.folds || []), v]; render(); }
    const to = document.querySelector(`.lf[data-k="${v}"]`) || $(".main .list"); // no fold: those tasks are all in Do next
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
      update(id, { status: "done" }, "Approved ✓");
    }, calm ? 0 : 420);
  }
});
