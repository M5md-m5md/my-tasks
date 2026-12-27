"use strict";
// The lists: My Work (cards on top for what is late or has no date, then today in your order, the rest folded) and, on a laptop, Waiting (late first, then people).
// The phone page of My Work is here; workView() in app.js lays out the same parts on a laptop, and waitingView() is there too. A phone has no Waiting page: Search finds other people's tasks.
// Loaded before app.js; styles are in phone.css and laptop.css.
const inPf = t => !S.pf || t.project === S.pf;
// Finished work that waits for your OK sits under its day, like any other task. With no day, it goes in the yellow card on top, with every other task of yours that has no date.
// On someone else's work the old date was their deadline, so only a date set after they finished counts as your day.
function dayPicked(t) {
  const said = (t.history || []).map(h => String(h.text)), at = said.map(x => /moved to Check/.test(x)).lastIndexOf(true), day = x => (x.match(/\bdue (\d{4}-\d\d-\d\d)/) || [])[1];
  return at < 0 || (said.slice(at).some(day) && t.due !== said.slice(0, at).map(day).filter(Boolean).pop());
}
const placed = t => !!t.due && canApprove(t) && (isMine(t) || dayPicked(t));
// The date Claude suggests for a task with no date. It becomes the due date only when you tap it.
const planOf = t => !t.due && t.plan && t.plan.due >= addDays(0) && isOpen(t) && canEdit(t) ? t.plan : null;
const planBtn = t => planOf(t) ? `<button class="planb" data-pw="planok" data-k="${t.id}" aria-label="Set the due date to ${prettyDue(t.plan.due)}">Set ${prettyDue(t.plan.due)}</button>` : "";
function planBox(t) {
  const p = planOf(t); if (!p) return "";
  return `<div class="twin"><small>Claude suggests this date</small><b>${prettyDue(p.due)}</b>${p.why ? `<p>${esc(p.why)}</p>` : ""}<div class="tw2"><button class="tw1" data-pw="planok" data-k="${t.id}">OK</button><button data-act="dpick">Pick another day</button></div></div>`;
}
// From 5 PM, 1 button moves what is left of today to tomorrow. It asks first
const evening = () => new Date().getHours() >= 17;
const askMoveLeft = () => { const ids = workParts().today.map(t => t.id); if (ids.length) sure(`Move ${manyTasks(ids.length)} to tomorrow?`, "Move", () => moveLeft(ids)); };
async function moveLeft(ids) {
  const list = workParts().today.filter(t => ids.includes(t.id)), back = list.map(t => ({ id: t.id, due: t.due })), order = S.order, n = list.length; if (!n || S.moving) return;
  S.moving = true; const to = addDays(1);
  const save = async items => { for (const x of items) task(x.id).due = x.due; render(); (await api("move", "POST", { items })).forEach(merge); render(); };
  try { await save(back.map(x => ({ ...x, due: to }))); } catch (e) { for (const x of back) if (task(x.id)) task(x.id).due = x.due; render(); S.lastSig = null; S.moving = false; return toast(e.offline ? "No internet. Nothing was moved." : "Not everything moved. Try again.", () => moveLeft(ids), "Try again", 12000); }
  S.moving = false;
  toast(`${n} task${n > 1 ? "s" : ""} moved to tomorrow`, async () => { S.order = order; try { await save(back); } catch (e) { S.lastSig = null; load(); toast("Not undone. Try again.", () => save(back), "Try again", 12000); } });
}
const noDay = t => canApprove(t) && !placed(t);
const onList = t => placed(t) || (isMine(t) && isOpen(t) && t.status !== "check"); // what My Work shows by day
const needsDay = t => noDay(t) || (onList(t) && !t.due); // on hold is left out: it has no date on purpose
const undated = () => S.tasks.filter(t => needsDay(t) && inPf(t)).sort((a, b) => noDay(b) - noDay(a) || todayRank(a) - todayRank(b) || a.id - b.id);
// What is due on 1 day: today, or a later day you plan ahead. A day starts with High on top, then started work; a task that waits for another one goes last.
// Once you drag a task, your order wins until the day ends. A task that comes later takes its place after the last one that matters as much.
const level = t => blocker(t) ? 3 : prioN(t), todayRank = t => level(t) * 2 + (t.status === "doing" ? 0 : 1);
function dueOn(day, open) {
  const list = open.filter(t => t.due === day).sort((a, b) => todayRank(a) - todayRank(b) || a.id - b.id), mine = S.order.days[day] || [];
  const out = mine.map(id => list.find(t => t.id === id)).filter(Boolean);
  for (const t of list) if (!out.includes(t)) out.splice(out.map(x => level(x) <= level(t)).lastIndexOf(true) + 1, 0, t);
  return out;
}
// ids = the tasks you see, in their new order. With a project filter on, the hidden ones keep their places.
async function saveOrder(ids) {
  const day = task(ids[0]).due, old = S.order, all = dueOn(day, S.tasks.filter(t => (onList(t) || noDay(t)) && !needsDay(t))).map(t => t.id), next = [...ids];
  const mine = all.map(id => ids.includes(id) ? next.shift() : id); S.order = { days: { ...S.order.days, [day]: mine } }; S.ordering = (S.ordering || 0) + 1; render();
  try { await api("order", "POST", { day, ids: mine }); } catch (e) { S.order = old; render(); if (e.offline) toast("No internet. Your order was not saved.", () => saveOrder(ids), "Try again", 12000); }
  S.ordering--;
}

// What a card on top holds: "late" and "work" (no date) are yours, "waiting" (finished) and "nodate" are other people's, "reply" = an answer for you on their task, "p:Name" = what one project has for your OK
const isLate = t => !!t.due && t.due < addDays(0);
// A task that looks like another one waits for your choice: Merge or Keep both
const twinOf = t => t.twin && t.status !== "done" ? task(t.twin.id) : null;
const theirNoDate = t => isGiven(t) && isOpen(t) && !canApprove(t) && !t.due;
// Claude answered you on a task you gave someone, like a reminder you asked for. On a phone this card is the only place that says so.
const answered = t => newReply(t) && isGiven(t) && isOpen(t) && !canApprove(t);
const okFor = where => where === "reply" ? S.tasks.filter(t => answered(t) && inPf(t)).sort(byDue) : where === "twin" ? S.tasks.filter(t => twinOf(t) && inPf(t)) : where === "late" ? workParts().open.filter(isLate).sort(byDue) : where === "nodate" ? S.tasks.filter(t => theirNoDate(t) && inPf(t)).sort(byDue) : where.startsWith("p:") ? S.tasks.filter(t => noDay(t) && t.project === where.slice(2) && inScope(t)).sort(byDue) : undated().filter(t => where === "work" || (noDay(t) && !isMine(t)));
const CARD = { reply: ["has a new reply", "have a new reply"], twin: ["may be a repeat", "may be repeats"], late: ["is late", "are late"], work: ["needs a date", "need a date"], nodate: ["needs a date", "need a date"] };
const okRow = (t, where) => where === "late" || where === "twin" ? row(t) : where === "nodate" || where === "reply" ? row(t, { sub: esc(whoText(t)), showDue: where === "reply" }) : row(t, PHONE.matches ? { by: isMine(t) ? "" : whoText(t), showDue: false, card: where } : { sub: isMine(t) ? "" : `From ${esc(whoText(t))}`, noProject: where.startsWith("p:"), work: noDay(t), showDue: false, card: where });
function okCard(list, where) {
  if (!list.length) return "";
  const open = S.okList === where, n = list.length, say = CARD[where] || ["needs your OK", "need your OK"];
  return `<div class="okc ${where === "late" ? "latec" : ""}"><button class="okt" data-pw="oklist" data-k="${where}" aria-expanded="${open}"><b>${n} ${say[n > 1 ? 1 : 0]}</b><small>${CARD[where] ? "" : "No day picked. "}${open ? "Hide the list" : "See the list"}</small></button><button class="okgo" data-pw="start" data-k="${where}">${n > 1 ? "Start" : "Open"}</button></div>
    ${open ? `<div class="list">${list.map(t => okRow(t, where)).join("")}</div>` : ""}`;
}
function soonFold(rest) {
  const list = rest.filter(t => !isLate(t)), open = (S.folds || []).includes("soon");
  if (!list.length) return "";
  return `<button class="dfold lf soon" data-pw="fold" data-k="soon" aria-expanded="${open}">Coming up <span class="n">${list.length}</span>${list.some(t => t.news) ? '<u class="nd" title="New reply"></u>' : ""}<i>${open ? "Hide" : "Show"}</i></button>
    ${open ? grouped(list) : ""}`;
}
function doneCounts() {
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const at = t => t.doneAt || t.updated, done = S.tasks.filter(t => isMine(t) && t.status === "done" && inPf(t)), list = done.filter(t => new Date(at(t)) >= start).sort((a, b) => String(at(b)).localeCompare(String(at(a))));
  return { today: done.filter(t => isToday(at(t))).length, week: list.length, list };
}
function doneLine() {
  const d = doneCounts();
  return `<button class="pwsum" data-pw="sum" aria-expanded="${!!S.showSum}">You finished ${d.today} today, ${d.week} this week</button>${S.showSum ? progress() : ""}`;
}
// To do or Done: one tap swaps the whole page
const workSeg = (filter = "") => `<div class="pwtop"><div class="wseg" role="group" aria-label="Show">${[["", "To do"], ["1", "Done"]].map(([k, l]) => `<button data-pw="seedone" data-k="${k}" aria-pressed="${!!S.seeDone === !!k}">${l}</button>`).join("")}</div>${filter}</div>`;
// Where a finished task was before. Older ones don't have it saved, so their history tells
const wasStatus = t => t.wasStatus || (((t.history || []).map(h => (String(h.text).match(/moved to (To do|Doing|On hold|Check)/) || [])[1]).filter(Boolean).pop() || "To do").replace("To do", "todo").replace("On hold", "hold").toLowerCase());
const doneAt = t => t.doneAt || t.updated;
const allDone = () => S.tasks.filter(t => t.status === "done");
function doneView() {
  const filter = projFilter(allDone(), () => true);
  return workSeg(filter) + (PHONE.matches ? doneLine() : "") + `<div class="dfind">${ICON.search}<input id="dq" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search done tasks" aria-label="Search done tasks" value="${esc(S.dq || "")}"><button data-pw="dqx" aria-label="Clear">×</button></div><div id="dres">${doneResults()}</div>`;
}
// Every finished task you can see, newest first, by day and then by month. Other people's show their name.
function doneResults() {
  const words = queryWords(S.dq || ""), list = allDone().filter(t => inPf(t) && (!words.length || match(taskFields(t), words))).sort((a, b) => String(doneAt(b)).localeCompare(String(doneAt(a))));
  if (!list.length) return `<div class="empty"><b>${words.length ? "Nothing found" : "Nothing done yet"}</b><span>${words.length ? "Try fewer words or a different one." : "Finished tasks show here."}</span></div>`;
  const yes = new Date(); yes.setDate(yes.getDate() - 1); const mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const groups = new Map();
  for (const t of list) {
    const d = new Date(doneAt(t)), k = isToday(d) ? "Today" : d.toDateString() === yes.toDateString() ? "Yesterday" : d >= mon ? "Earlier this week" : d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    groups.set(k, [...(groups.get(k) || []), t]);
  }
  const line = (t, k) => [isMine(t) ? "" : esc(whoText(t)), /day$/.test(k) ? dayTime(doneAt(t)).split(", ")[1] : dayTime(doneAt(t))].filter(Boolean).join(" · ");
  return [...groups].map(([k, l]) => `<div class="sec">${k} <span class="n">${l.length}</span></div><div class="list donelist">${l.map(t => row(t, { showDue: false, [PHONE.matches ? "at" : "sub"]: line(t, k), ...(words.length ? { found: words } : {}) })).join("")}</div>`).join("");
}
function workParts() {
  const todo = S.tasks.filter(t => onList(t) || noDay(t)), open = todo.filter(t => inPf(t) && !needsDay(t)), today = dueOn(addDays(0), open);
  return { todo, open, today, rest: open.filter(t => !today.includes(t)).sort(byDue) };
}
const todayList = (today, rest, ok) => today.length || rest.length || ok.length ? `<div class="sec" id="today">Today <span class="n">${today.length}</span>${today.length || !PHONE.matches ? planBtnFor("Plan", evening() || !today.length ? 1 : 0) : ""}${today.length && evening() ? `<button class="moveb" data-pw="moveleft">Move ${today.length > 1 ? "all " : ""}to tomorrow</button>` : ""}</div>` +
    (today.length ? `<div class="list">${today.map(t => row(t, { showDue: false, ord: today.length > 1 })).join("")}</div>` : `<div class="empty"><b>Nothing due today</b><span>${rest.some(t => !isLate(t)) ? "Your other tasks are below." : rest.length ? "Your late tasks are above." : "Pick a day for the tasks above."}</span></div>`)
  : `<div class="empty"><b>All clear</b><span>Tap + to add a task.</span></div>`;
// Nothing due today on a phone: 1 line, and your finished tasks as dots in the space under the folds (empty.js)
function emptyLine(rest, ok) {
  const all = !rest.length && !ok.length;
  return `<h3 class="noday withb" id="today">${all ? "All clear" : doneCounts().today && !rest.some(isLate) ? "All done for today" : "Nothing due today"}${rest.some(t => !isLate(t)) && !(S.folds || []).includes("soon") ? planBtnFor("Plan tomorrow", 1) : ""}</h3>`;
}
function phoneWork() {
  const { todo, today, rest } = workParts(), ok = undated();
  if (S.seeDone) return head("My Work", scoreLine(), "", true) + scoreWhy() + doneView();
  return head("My Work", scoreLine(), "", true) + scoreWhy() + backupCard() + askCards() + workSeg(projFilter(todo)) + okCard(okFor("late"), "late") + okCard(okFor("reply"), "reply") + okCard(okFor("twin"), "twin") + okCard(ok, "work") + (today.length ? todayList(today, rest, ok) : emptyLine(rest, ok)) + soonFold(rest) +
    holdFold(S.tasks.filter(t => isMine(t) && inPf(t))) + (today.length ? "" : `<div class="wslot"></div>`);
}
// A task 2 people share shows under each of them, with the other name on it
const withLine = (t, n) => { const l = ownersOf(t).filter(x => x !== n); return l.length ? `With ${esc(andList(l))}` : ""; };
// Waiting: the late ones first, whoever has them. The rest is folded by person, the busiest first.
function waitList(pool) {
  if (!pool.length) return `<div class="empty"><b>All clear</b><span>Nobody owes you anything.</span></div>`;
  const late = pool.filter(isLate).sort(byDue), rest = pool.filter(t => !isLate(t)).sort(byDue), open = S.folds || [];
  const people = [...new Set(rest.flatMap(ownersOf))].map(p => [p, rest.filter(t => hasOwner(t, p))]).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  return (late.length ? `<div class="sec late" id="wlate">Late <span class="n">${late.length}</span></div><div class="list">${late.map(t => row(t, { nudge: true, sub: esc(whoText(t)) })).join("")}</div>` : "") +
    (people.length ? `<div class="sec">${late.length ? "Everything else" : "By person"} <span class="n">${rest.length}</span></div><div class="list">${people.map(([p, l]) => { const on = open.includes("w:" + p); return `<button class="pfold" id="who-${esc(p)}" data-pw="fold" data-k="w:${esc(p)}" aria-expanded="${on}">${face(p, "s")}<b>${esc(p)}</b><em>${l.length}</em>${l.some(t => t.news) ? '<u class="nd" title="New reply"></u>' : ""}<i>${on ? "Hide" : "Show"}</i></button>${on ? l.map(t => row(t, { nudge: true, sub: withLine(t, p) })).join("") : ""}`; }).join("")}</div>` : "");
}

// The 2 choices on the open task. Merge keeps the older task, with everything from both.
function twinBox(t) {
  const k = twinOf(t); if (!k) return "";
  return `<div class="twin"><small>Looks like this task</small><button class="twl" data-pw="twinsee" data-k="${k.id}"><b>${esc(k.title)}</b>${pi("go")}</button><p>${esc([k.status === "done" ? `Done ${prettyDue(iso(new Date(k.doneAt || k.updated)))}` : WORD[k.status], k.project].join(" · "))}</p>
    ${t.twin.why ? `<p>${t.twin.by === "check" ? "Claude thinks they are the same" : "Claude says it is different"}: ${esc(t.twin.why)}</p>` : ""}<div class="tw2"><button class="tw1" data-pw="twinmerge">Merge</button><button data-pw="twinkeep">Keep both</button></div></div>`;
}
async function twinChoice(k) {
  const id = S.open, t = task(id), twin = t.twin, old = task(twin.id);
  if (S.sending) return; S.sending = id;
  let r; try { r = await api(`tasks/${id}/${k === "twinmerge" ? "merge" : "apart"}`, "POST", {}); } catch (e) { return; } finally { S.sending = 0; }
  const next = S.open === id && inRun() ? S.run[S.run.indexOf(id) + 1] : 0;
  if (k === "twinmerge") S.tasks = S.tasks.filter(x => x.id !== id).map(x => x.id === r.kept.id ? r.kept : x); else merge(r);
  if (S.open === id) { if (next) { S.open = next; S.draft = unsent[next] || ""; S.fresh = "next"; } else if (k === "twinmerge" && !inRun()) S.open = r.kept.id; else if (inRun()) S.open = null; }
  render();
  toast(k === "twinmerge" ? `Merged into “${old.title}”` : "Both stay", async () => {
    try { const u = await api(`tasks/${id}/${k === "twinmerge" ? "merge" : "apart"}`, "POST", k === "twinmerge" ? { undo: true } : { back: twin }); if (u.kept) { merge(u.kept); merge(u.task); } else merge(u); render(); } catch (e) {}
  });
}
// Your answer in the add sheet, when the task was already there
async function sameChoice(k, i) {
  const x = S.same[i], { it, same } = x, off = () => { S.same = S.same.filter(y => y !== x); };
  if (S.sending) return; S.sending = 1;
  try {
    if (k === "sameadd") { const t = await api("tasks", "POST", { ...it, force: true }); merge(t); S.added = [...S.added, t.id]; off(); return render(); }
    if (!["done", "removed"].includes(same.status)) { off(); closeTask(); S.seq = [same.id]; return openTask(same.id); }
    const was = task(same.id), back = was ? { status: "done", due: was.due, now: was.now, ask: was.ask, next: was.next } : { archived: true };
    const t = await api(`tasks/${same.id}`, "PATCH", { status: "todo", due: it.due || "", now: "Opened again.", ask: "", next: "", ...(was ? {} : { archived: false }) });
    merge(t); off(); closeTask(); S.seq = [t.id]; openTask(t.id);
    toast("Open again, with its history", async () => { try { const u = await api(`tasks/${t.id}`, "PATCH", back); if (was) merge(u); else S.tasks = S.tasks.filter(y => y.id !== t.id); if (S.open === t.id) closeTask(); else render(); } catch (e) {} });
  } catch (e) {} finally { S.sending = 0; }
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
const noLinkYet = (t, edit) => edit && canApprove(t) && !t.waiting && /\b(read|look|review|check|approve|see|watch|listen)\b/i.test(t.ask || "");
function workRow(t, edit) {
  if (t.status === "done") return "";
  const url = workLink(t);
  if (url) return `<a class="owork" href="${esc(url)}" target="_blank" rel="noopener">${esc(linkName(url))}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16L16.5 7.5M9.5 7h7.5v7.5"/></svg></a>`;
  return noLinkYet(t, edit) ? `<button class="owork none" data-pw="asklink">No link here yet<b>Ask Claude for it</b></button>` : "";
}

// A picked day brings the next task with no date; after the last one the pop-up closes
function setDay(id, due, msg) {
  const seq = (S.seq || []).filter(x => task(x)), next = task(seq[seq.indexOf(id) + 1]);
  const bare = t => needsDay(t) || theirNoDate(t);
  if (S.open === id && due && (inRun() || bare(task(id)))) { if (next && (inRun() || bare(next))) stepTask(1); else closeTask(); }
  return update(id, { due }, msg);
}
// ---------- going through the card one task at a time ----------
const inRun = () => !!S.run && S.run === S.seq; // opening a task from a list makes a new S.seq, which ends the run
function runCount(t) {
  if (!inRun() || S.run.length < 2) return "";
  const at = S.run.indexOf(t.id);
  return `<span class="orun">${at + 1} of ${S.run.length}${at < S.run.length - 1 ? `<button data-act="next">Skip</button>` : ""}</span>`;
}
// ---------- your order for today and tomorrow: hold a task, then drag it (with a mouse, just drag it) ----------
let held = null; // the task in your hand
let press = null; // a finger or the mouse is down on one of the day's tasks, not moving it yet
const HOLD = 380; // ms: shorter than this is a tap, a swipe or a scroll
const letGo = () => { if (press) clearTimeout(press.wait); press = null; };
document.addEventListener("pointerdown", e => {
  if (held) return; letGo();
  const r = e.target.closest(".main .task.ord"); if (!r || e.button || !e.isPrimary || e.target.closest("button,a")) return;
  press = { r, id: e.pointerId, x: e.clientX, y: e.clientY, mouse: e.pointerType === "mouse" };
  if (!press.mouse) press.wait = setTimeout(lift, HOLD);
});
function lift() {
  const P = press; letGo(); if (!P || !P.r.isConnected || (sw && sw.go)) return;
  sw = null; const r = P.r, rows = [...r.parentElement.querySelectorAll(":scope>.task")], from = rows.indexOf(r);
  const D = held = { r, rows, from, to: from, id: P.id, y: P.y, at: P.y, ax: P.x, top0: scrollY, box: rows.map(x => [x.offsetTop, x.offsetHeight]) };
  r.classList.add("lift"); r.parentElement.classList.add("moving"); if (navigator.vibrate) navigator.vibrate(8);
  // Near the top or bottom edge the page moves along
  const roll = () => { if (held !== D) return; const low = innerHeight - (PHONE.matches ? 130 : 60), top = rollTop(), dy = S.plan && dayUnder(D.ax, D.at) ? 0 : D.at < Math.min(top, D.y) ? D.at - top : D.at > Math.max(low, D.y) ? D.at - low : 0; if (dy) { scrollBy(0, dy / 8); dragTo(D); } requestAnimationFrame(roll); }; roll();
}
function dragTo(D) {
  const [t0, h] = D.box[D.from], last = D.box[D.box.length - 1], dy = Math.max(S.plan ? -9999 : D.box[0][0] - t0, Math.min(last[0] + last[1] - t0 - h, D.at - D.y + scrollY - D.top0));
  D.to = D.box.filter(([t, x], i) => i !== D.from && (i < D.from ? t + x / 2 < t0 + dy : t + x / 2 < t0 + dy + h)).length;
  D.r.style.transform = `translateY(${dy}px)`;
  D.rows.forEach((x, i) => { const go = i === D.from ? 0 : i > D.from && i <= D.to ? -h : i < D.from && i >= D.to ? h : 0; if (i !== D.from) x.style.transform = go ? `translateY(${go}px)` : ""; });
}
document.addEventListener("pointermove", e => {
  if (press && e.pointerId === press.id) { const far = Math.hypot(e.clientX - press.x, e.clientY - press.y); if (press.mouse ? far > 5 : far > 9) press.mouse ? lift() : letGo(); }
  const D = held; if (D && e.pointerId === D.id) { D.at = e.clientY; D.ax = e.clientX; dragTo(D); if (S.plan) overDay(D); }
});
// While a task is in your hand the page must not scroll under it
document.addEventListener("touchmove", e => { if (held && e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener("contextmenu", e => { if (held || press) e.preventDefault(); });
function dropRow(e, keep) {
  letGo(); const D = held; if (!D || e.pointerId !== D.id) return; held = null;
  swiped = true; setTimeout(() => { swiped = false; }, 350); // letting go does not open the task
  const over = keep && S.plan && overDay(D);
  if (over) return update(+D.r.dataset.open, { due: over.dataset.k }, `Moved to ${dayWord(over.dataset.k)}`);
  const ids = D.rows.map(x => +x.dataset.open); ids.splice(D.to, 0, ids.splice(D.from, 1)[0]);
  if (keep && D.to !== D.from) saveOrder(ids); else render();
}
document.addEventListener("pointerup", e => dropRow(e, true));
document.addEventListener("pointercancel", e => dropRow(e, false));
// Keyboard: Alt and an arrow moves the task
document.addEventListener("keydown", e => {
  const r = e.altKey && e.target.closest && e.target.closest(".main .task.ord"), d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (!r || !d) return;
  e.preventDefault(); const id = +r.dataset.open, ids = [...r.parentElement.querySelectorAll(":scope>.task")].map(x => +x.dataset.open), i = ids.indexOf(id);
  if (i + d < 0 || i + d >= ids.length) return;
  ids.splice(i + d, 0, ids.splice(i, 1)[0]); saveOrder(ids); const b = document.querySelector(`.ord[data-open="${id}"]`); if (b) b.focus();
});
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-pw]"); if (!el || swiped) return;
  e.stopImmediatePropagation();
  const k = el.dataset.pw, v = el.dataset.k;
  if (k === "link") return; // the browser opens it; the row stays closed
  if (k === "change") { const d = $("#draft"); d.placeholder = "What should change?"; return d.focus(); }
  if (k === "goto") {
    if (v === "late") { S.okList = "late"; render(); }
    else if (v !== "today" && !(S.folds || []).includes(v)) { S.folds = [...(S.folds || []), v]; render(); }
    const to = v === "today" ? $("#today") : v === "late" ? $(".latec") : document.querySelector(`.lf[data-k="${v}"]`);
    return to && to.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  }
  if (k === "planok") { const t = task(v), p = t && planOf(t); return p && setDay(t.id, p.due, `Due ${prettyDue(p.due)}`); }
  if (k === "moveleft") return askMoveLeft();
  if (k === "twinsee") return openTask(v);
  if (k === "twinmerge" || k === "twinkeep") return twinChoice(k);
  if (k === "sameuse" || k === "sameadd") return sameChoice(k, +v);
  if (k === "jump") { // a person in the side column: open their part, or go to the late list if that is all they have
    if (!(S.folds || []).includes("w:" + v)) { S.folds = [...(S.folds || []), "w:" + v]; render(); }
    const to = document.getElementById("who-" + v) || $("#wlate"); return to && to.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  }
  if (k === "road") { S.road = S.road === v ? "" : v; return render(); }
  if (k === "addday") { S.addDue = S.addDue === v ? "" : v; S.cal = ""; return drawAddOpts(); }
  if (k === "addprio") { S.addPrio = v === "medium" ? "" : v; return drawAddOpts(); }
  if (k === "oklist") { S.okList = S.okList === v ? "" : v; return render(); }
  if (k === "seedone") { S.seeDone = !!v; S.dq = ""; S.anim = "list"; window.scrollTo(0, 0); return render(); }
  if (k === "dqx") { S.dq = $("#dq").value = ""; $("#dres").innerHTML = doneResults(); return $("#dq").focus(); }
  if (k === "sqx") { S.sq = $("#sq").value = ""; $("#sres").innerHTML = searchResults(); window.scrollTo(0, 0); return $("#sq").focus(); }
  if (k === "who") { S.sq = v; $("#sq").value = v; $(".main").classList.remove("enter"); $("#sres").innerHTML = searchResults(); return window.scrollTo(0, 0); }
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
