"use strict";
// The lists on the phone: My Work in 3 parts (what needs your OK, 5 tasks to do next, the rest folded), and Waiting.
// Laptops use workView() and waitingView() in app.js. Loaded before app.js; styles are in phone.css.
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

const okRow = t => row(t, { by: t.owner });
function okCard(list, where) {
  if (!list.length) return "";
  const open = S.okList === where, n = list.length;
  return `<div class="okc"><button class="okt" data-pw="oklist" data-k="${where}" aria-expanded="${open}"><b>${n} need${n > 1 ? "" : "s"} your OK</b><small>${open ? "Hide the list" : "See the list"}</small></button><button class="okgo" data-pw="start" data-k="${where}">${n > 1 ? "Start" : "Open"}</button></div>
    ${open ? `<div class="list">${list.map(okRow).join("")}</div>` : ""}`;
}
const FOLDS = [["today", "Due today", t => bucket(t.due) === "today"], ["late", "Late", t => bucket(t.due) === "late"], ["soon", "Coming up", t => t.due > addDays(0)], ["nodate", "No date yet", t => !t.due]];
function fold2(k, label, list, more) {
  if (!list.length) return "";
  const open = (S.folds || []).includes(k);
  return `<button class="dfold lf" data-pw="fold" data-k="${k}" aria-expanded="${open}">${label} <span class="n">${list.length}${more ? " more" : ""}</span>${list.some(t => t.news) ? '<u class="nd" title="New reply"></u>' : ""}<i>${open ? "Hide" : "Show"}</i></button>
    ${open ? k === "soon" ? grouped(list) : `<div class="list">${list.map(t => row(t)).join("")}</div>` : ""}`;
}
function doneLine(mine, filter) {
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const done = S.tasks.filter(t => !t.owner && t.status === "done" && inPf(t)), at = t => t.doneAt || t.updated;
  return `<div class="pwtop"><button class="pwsum" data-pw="sum" aria-expanded="${!!S.showSum}">${done.filter(t => isToday(at(t))).length} done today · ${done.filter(t => new Date(at(t)) >= start).length} this week</button>${filter}</div>${S.showSum ? progress() : ""}`;
}
function phoneWork(mine) {
  const todo = mine.filter(t => t.status !== "check"), open = todo.filter(inPf), next = doNext(open), rest = open.filter(t => !next.includes(t)).sort(byDue);
  const ok = approvals();
  return head("My Work", "", "", true) + doneLine(mine, projFilter([...todo, ...S.tasks.filter(canApprove)])) + okCard(ok, "work") +
    (next.length ? `<div class="sec">Do next <span class="n">${next.length}</span></div><div class="list">${next.map(t => row(t)).join("")}</div>`
      : !open.length ? `<div class="empty"><b>${ok.length ? "Nothing else to do" : "All clear"}</b><span>Tap + to add a task.</span></div>` : "") +
    FOLDS.map(([k, label, f]) => fold2(k, label, rest.filter(f), next.some(f))).join("") +
    holdFold(S.tasks.filter(t => !t.owner && inPf(t))) + doneFold("today");
}
// Waiting: only what others still have to do. What they finished waits for your OK in the card on top.
function phoneWaiting(theirs) {
  const wait = theirs.filter(t => !canApprove(t)), pool = wait.filter(inPf), people = [...new Set(pool.map(t => t.owner))].sort();
  const ok = approvals().filter(t => t.owner);
  return head("Waiting on others", "", "", true) + `<div class="pwtop end">${projFilter(theirs)}</div>` + okCard(ok, "waiting") +
    (people.length ? people.map(p => { const rows = pool.filter(t => t.owner === p); return `<div class="sec" id="who-${esc(p)}">${esc(p)} <span class="n">${rows.length}</span></div><div class="list">${rows.map(t => row(t, { nudge: true })).join("")}</div>`; }).join("")
      : `<div class="empty"><b>All clear</b><span>Nobody owes you anything.</span></div>`) + holdFold(S.tasks.filter(t => isGiven(t) && inPf(t)));
}

// ---------- the work behind an approval: 1 tap to open it ----------
const webLinks = s => (String(s || "").match(/https?:\/\/[^\s<>"”]+/g) || []).map(u => u.replace(/[.,;:)\]]+$/, "")).filter(u => !/claude\.ai\/(code|chat|project)\//.test(u)); // a chat is where the task came from, not the work
function workLink(t) {
  if (/^https?:\/\//.test(t.link || "")) return t.link;
  if (!canApprove(t) && !(t.ask && isOpen(t) && !t.owner)) return "";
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
  if (k === "oklist") { S.okList = S.okList === v ? "" : v; return render(); }
  if (k === "sum") { S.showSum = !S.showSum; return render(); }
  if (k === "fold") { const f = S.folds || []; S.folds = f.includes(v) ? f.filter(x => x !== v) : [...f, v]; return render(); }
  if (k === "start") { S.run = S.seq = approvals().filter(t => v === "work" || t.owner).map(t => t.id); return openTask(S.seq[0]); }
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
