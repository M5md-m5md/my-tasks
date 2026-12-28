"use strict";
// The open task on the phone ("the mix"): the name, your part, and 1 big button. Everything else is 1 tap away.
// The task decides what shows: an approval shows Approve, a long task shows its steps, a task someone else has shows Remind.
// Laptops use laptop.js, which shares the parts below. Loaded before app.js; styles are in phone.css.
const PI = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  chat: '<path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4.5 19.5l1.3-4A7.5 7.5 0 1 1 20 11.5z"/>',
  flag: '<path d="M6 20.5V4.5M6 5h11.5l-2.4 3.9 2.4 3.9H6"/>',
  more: '<circle cx="5.5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18.5" cy="12" r="1"/>',
  person: '<circle cx="12" cy="8.5" r="3.7"/><path d="M4.8 20c.8-3.8 3.6-5.6 7.2-5.6s6.4 1.8 7.2 5.6"/>',
  back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  go: '<path d="M9.5 6l6 6-6 6"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5h4"/>',
  pen: '<path d="M4.5 19.5l1-4L16 5l3 3L8.500 18.500zM13.500 7.500l3 3"/>',
  up: '<path d="M12 19V5.500M6 11.500l6-6 6 6"/>',
  down: '<path d="M12 5v13.500M6 12.500l6 6 6-6"/>',
  bin: '<path d="M5 7.500h14M9.500 7V4.500h5V7M7 7.500l.8 12h8.400l.8-12M10.500 11v5M13.500 11v5"/>',
  box: '<path d="M4.500 9.500h15V18a1.500 1.500 0 0 1-1.500 1.500H6A1.500 1.500 0 0 1 4.500 18zM3.500 5h17v4.500h-17zM10 13.500h4"/>',
  text: '<path d="M5 7h14M5 12h14M5 17h9"/>',
  folder: '<path d="M4 8a2 2 0 0 1 2-2h3.5l2 2.5H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>',
  rep: '<path d="M5 11a5 5 0 0 1 5-4.500h8M15.500 3.500l3 3-3 3M19 13a5 5 0 0 1-5 4.500H6M8.500 20.500l-3-3 3-3"/>',
  keys: '<rect x="3" y="6.5" width="18" height="11.5" rx="2.5"/><path d="M7 10.500h.01M10.300 10.500h.01M13.700 10.500h.01M17 10.500h.01M8.500 14.300h7"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  team: '<circle cx="9" cy="8.500" r="3.200"/><path d="M3 19c.8-3 3.200-4.600 6-4.600s5.200 1.600 6 4.600M15.500 5.700a3.200 3.200 0 0 1 0 5.600M18 14.800c1.600.7 2.600 2.100 3 4.200"/>',
  camera: '<path d="M4 9a2 2 0 0 1 2-2h1.800l1.400-2h5.600l1.400 2H18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.300"/>',
  out: '<path d="M13 4.500H7.500a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H13M10.500 12H20M16.500 8.500L20 12l-3.500 3.500"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>' };
const prioWord = (t, medium) => t.priority === "high" ? "High" : t.priority === "low" ? "Low" : medium;
const pi = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${PI[n]}</svg>`;
const M = { pg: "", sheet: "", steps: false, adding: false, status: false, id: null, anim: "", words: {} }; // pg: "" (the task) or "chat"; sheet: "" (closed), "menu", "about" or "rest"; steps: the list is open; adding: you add the first step; words: a step you typed but did not add yet
const mReset = id => { if (!S.draft) delete TO[id]; Object.assign(M, { pg: "", sheet: "", steps: false, adding: false, status: false, id }); };
const mBtn = (k, inner, cls = "", extra = "") => `<button class="${cls}" data-mo="${k}" ${extra}>${inner}</button>`;
const mClose = () => `<button class="ox" data-act="x" aria-label="Close">${pi("x")}</button>`;
const mDay = d => !d ? "No date" : d === addDays(0) ? "today" : d === addDays(1) ? "tomorrow" : prettyDue(d);
const mTitle = (t, edit) => `<textarea class="ttl" id="f-title" data-f="title" rows="1" aria-label="Task" ${edit ? "" : "readonly"}>${esc(t.title)}</textarea>`;
const mWaiting = t => t.waiting ? `<div class="pending"><span></span>${ME_NAME === "Muhammad" ? esc(noteLine(t.project)) : "Saved. Your Claude answers when it checks My Tasks."}<button class="cancel" data-act="unsend">Cancel</button></div>` : "";
const canApprove = t => t.status === "check" && canEdit(t) && (isMine(t) || isGiven(t));
// Approving a task that still has open steps accepts only what was shown. The step about checking it is ticked, and the task stays open with the next step.
// Returns what to save, or null when no step is open. The task closes only when nothing is left.
const CHECKING = /^(you |muhammad )?(read|check|review|approve|look|see|watch|listen|confirm)s?\b/i;
function approvePart(t) {
  const st = t.steps || [], at = st.findIndex(s => !s.done); if (!canApprove(t) || at < 0) return null;
  const steps = CHECKING.test(st[at].t) ? st.map((s, i) => i === at ? { ...s, done: true } : s) : st, left = steps.filter(s => !s.done);
  if (!left.length) return { status: "done", steps };
  return { status: "doing", steps, now: `Approved. Next step: ${left[0].t}`, ask: "", next: left[1] ? `After that: ${left[1].t}` : "That is the last step." };
}
const staysOpen = t => (approvePart(t) || {}).status === "doing";

function mMain(t, edit) {
  const b = (attr, inner, cls = "omain") => `<button class="${cls}" ${attr}>${inner}</button>`;
  const two = main => `<div class="oyes">${main}${mBtn("change", "Leave an update", "osec")}</div>`; // the 2 things you do with a task
  if (!edit) return "";
  if (t.status === "done") return b(`data-status="${wasStatus(t)}"`, "Done. Tap to bring it back", "omain soft");
  if (t.status === "hold") return b(`data-reopen="${t.id}"`, "Reopen");
  if (canApprove(t)) return `<div class="oyes">${b(inRun() ? 'data-pw="ok"' : 'data-status="done"', pi("check") + "Approve")}${mBtn("change", "Ask for a change", "osec")}</div>`;
  if (t.owner === NOBODY) return b(`data-tm="take" data-id="${t.id}"`, "Take it");
  if (isGiven(t) && t.owner !== "Claude") return t.waiting ? mBtn("chat", "Waiting for Claude", "omain soft") : two(b(`data-nudge="${t.id}"`, `${pi("bell")}Remind${others(t).length > 1 ? " them" : t.owner.length > 9 ? "" : " " + esc(t.owner)}`));
  if (t.owner === "Claude") return mBtn("change", pi("chat") + "Message Claude", "omain");
  if (!isMine(t)) return mBtn("talk", pi("chat") + "Comment", "omain"); // someone else's: you can change it, but Mark done is not the first thing to offer
  return two(b(inRun() ? 'data-pw="ok"' : 'data-status="done"', pi("check") + "Mark done"));
}
const changeHint = () => canApprove(task(S.open)) ? "What should change?" : task(S.open).owner === "Claude" ? "" : "What's the update?";
// Claude answered something you wrote, and you have not opened the chat since. Claude's own updates do not count.
const newReply = t => { const m = t.msgs || []; return !!(t.news && m.length && m[m.length - 1].from === "Claude" && m.some(x => x.from !== "Claude")); };
const markSeen = t => api(`tasks/${t.id}/seen`, "POST").then(merge).catch(() => {});
// The one thing to read first: your part, or where the task is. Returns [look, label, text]
function mPart(t) {
  const b = briefOf(t);
  return b.ask && t.status !== "done" ? ["", "Your part", b.ask] : ["none", t.status === "done" ? "Finished" : !isMine(t) && t.owner !== NOBODY ? `With ${whoText(t)}` : "Where it is", b.now];
}
// The link to the work sits inside your part, always in the same corner
function partLink(t, edit) {
  if (t.status === "done") return "";
  const url = workLink(t), name = url && linkName(url);
  if (url) return `<a class="plink" href="${esc(url)}" target="_blank" rel="noopener">${esc(/^Open (my|[a-z0-9-]+\.)/.test(name) ? "Open the page" : name)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16L16.5 7.5M9.5 7h7.5v7.5"/></svg></a>`;
  return noLinkYet(t, edit) ? '<button class="plink" data-pw="asklink">Ask for the link</button>' : "";
}
// The steps: 1 line that shows the next step and lets you tick it. The count opens the full list in the same place. A task with no steps shows nothing here; More has "Add a step".
const stepsOpen = t => M.adding || (M.steps && (t.steps || []).length > 0);
function mSteps(t, edit) {
  const st = t.steps || [], open = stepsOpen(t), at = st.findIndex(s => !s.done), end = `aria-expanded="${open}"`;
  if (!st.length && !M.adding) return "";
  const line = open || at < 0 ? mBtn("steps", `<b>${open ? "Steps" : "All steps done"}</b>`, "snt", end)
    : `<button class="snc" data-tm="step" data-i="${at}" aria-label="Tick this step" ${edit ? "" : "disabled"}><span class="cbx"></span></button>${mBtn("steps", `<small>Next step</small><b>${esc(st[at].t)}</b>`, "snt", end)}`;
  return `<div class="snext ${open ? "on" : ""}"><div class="snr">${line}${mBtn("steps", `${st.length ? `<span>${st.filter(s => s.done).length} of ${st.length}</span>` : ""}${pi("go")}`, "sno", `${end} aria-label="${open ? "Close" : "Open"} all steps"`)}</div>${open ? `<div class="osteps main1 slist">${stepsBox(t, edit)}</div>` : ""}</div>`;
}
// Now and then a task has a note, such as a new reply or what it waits for. Notes always sit right above the big button, so nothing else moves. The bigger ones (a suggested date, a twin, a Slack message) sit at the end of the page, so they scroll on a small phone.
function mNotes(t, edit) {
  const wait = blocker(t);
  const chat = newReply(t) ? mBtn("chat", `${pi("chat")}New reply`, "nrep") : t.waiting && !isGiven(t) ? mBtn("chat", `${pi("chat")}Waiting for Claude`, "nrep wait") : "";
  return `${wait && t.status !== "done" ? `<button class="snote" data-tm="after" data-id="${t.id}" ${edit ? "" : "disabled"}>${pi("clock")}<span>Waits for “${esc(wait.title)}”</span></button>` : ""}${edit ? "" : `<p class="whose">Only ${esc(whoText(t))} can change this task.</p>`}${chat}`;
}
// The buttons at the bottom show what is set now, so nothing has to be opened just to see it.
// The Give button shows who has the task, so you see at once that it is not yours. Your own tasks and tasks nobody has say Give.
const shortName = n => { const [first, ...rest] = n.split(" "); return rest.length && first === ME_NAME.split(" ")[0] ? `${first[0]}. ${rest.join(" ")}` : first; };
function mWho(t) {
  const o = t.owner === NOBODY ? [] : others(t), btn = (cls, label, inner) => `<button class="${cls}" data-tm="give" data-id="${t.id}" ${label}>${inner}</button>`;
  if (!o.length) return btn("", "", `${pi("person")}Give`);
  const more = o.length - 1, name = isMine(t) ? `Me +${o.length}` : shortName(o[0]) + (more ? ` +${more}` : "");
  return btn("owned", `aria-label="${esc(whoText(t))} ${does(t, "has", "have")} this task. Change who does it"`, `${face(isMine(t) ? ME_NAME : o[0], "s")}<span>${esc(name)}</span>`);
}
// The Date button shows the day itself. Only a task with no day says Date
const mDate = (t, late) => { const d = t.due, day = !d ? "Date" : d === addDays(0) ? "Today" : d === addDays(1) ? "Tomorrow" : new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `<button class="${late ? "high" : ""}" data-act="dpick" aria-label="${d ? "Due " + mDay(d) : "Pick a date"}">${pi("cal")}<span>${day}</span></button>`; };
// Every open task has the same sections, each with 1 place and 1 size
function mTask(t, edit) {
  const late = t.due && t.due < addDays(0) && isOpen(t), part = mPart(t), day = mDay(t.due), big = planBox(t) + twinBox(t) + tellLine(t);
  return `<div class="ohead"><button class="oq ${late ? "late" : ""}" data-act="dpick" aria-label="Change due date" ${edit ? "" : "disabled"}>${t.due ? (late ? "Late, " : "Due ") + day : day}</button>${runCount(t)}${mClose()}</div>
    <div class="pleft obody ${stepsOpen(t) ? "sopen" : ""}"><p class="oproj"><span>${esc(t.project)}</span>${taskNo(t)}${talkBtn(t)}</p>${mTitle(t, edit)}
      <div class="oask ${part[0]}"><small>${esc(part[1])}</small>${partLink(t, edit)}<p>${linkify(esc(part[2]))}</p></div>
      ${mSteps(t, edit)}${big ? `<div class="obig">${big}</div>` : ""}</div>
    <div class="ofoot">${mNotes(t, edit)}${mMain(t, edit)}
      <div class="o4b ${edit ? "" : "two"}">${edit ? `${mBtn("status", `<i class="sd ${t.status}"></i><span>${WORD[t.status]}</span>`, "", `aria-label="Status: ${WORD[t.status]}"`)}${mDate(t, late)}${mWho(t)}<button class="${t.priority || "medium"}" data-tm="prio" data-id="${t.id}" aria-label="Priority: ${prioWord(t, "Medium")}">${pi("flag")}<span>${prioWord(t, "Medium")}</span></button>` : ""}${edit ? "" : mBtn("chat", pi("chat") + "Claude" + (t.news ? '<u class="nd"></u>' : ""))}${mBtn("more", pi("more") + "More")}</div></div>`;
}
const mHead = (name, sub) => `<div class="ohead">${mBtn("back", pi("back"), "oback", 'aria-label="Back to the task"')}<b>${name}${sub ? `<small>${sub}</small>` : ""}</b>${mClose()}</div>`;
const mRow = (edit, label, val, attr, cls = "") => `<button class="orow ${cls}" ${attr} ${edit ? "" : "disabled"}><span>${label}</span><b>${val}</b>${edit ? pi("go") : ""}</button>`;
// The settings you rarely touch. With icons in the small menu on the phone
function mRest(t, edit, ic = () => "") {
  const w = t.after ? task(t.after) : null;
  return `${mRow(edit && canRemove(t), ic("folder") + "Project", esc(t.project), `data-tm="proj" data-id="${t.id}"`)}
      ${edit && others(t).some(canTell) && !tellOf(t) && isOpen(t) && t.status !== "check" && ME_NAME === "Muhammad" ? mRow(edit, ic("bell") + "Slack", "Tell " + esc(andList(others(t).filter(canTell))), `data-tm="tellnew" data-id="${t.id}"`) : ""}
      ${mRow(edit, ic("rep") + "Repeat", t.repeat ? REPEAT[t.repeat] : "Never", `data-tm="rep" data-id="${t.id}"`)}
      ${mRow(edit, ic("clock") + "Waits for", w ? esc(w.title) : "Nothing", `data-tm="after" data-id="${t.id}"`)}${canRemove(t) ? `<button class="orow odel" data-tr="del"><span>${ic("bin")}Move to Trash</span><b></b></button>` : ""}
      </div>`;
}
const mText = (t, skip = []) => { const b = briefOf(t); return [["What it is", b.what], ["Where it is", b.now], ["Next", b.next]].filter(x => x[1] && !skip.includes(x[1])).map(([l, x]) => `<div><small>${l}</small><p>${linkify(esc(x))}</p></div>`).join(""); };
// More: a small menu above the button. What is already on the task (status, date, who, priority, steps) is not repeated here.
function mMenu(t, edit) {
  const link = (k, icon, label) => mBtn(k, `<span>${pi(icon)}${label}</span>${k === "chat" && t.news ? '<u class="nd"></u>' : ""}<b></b>${pi("go")}`, "orow");
  return `<div class="dpick mnv${M.anim ? "" : " still"}" data-mo="shut"><div class="mnu" role="dialog" aria-label="More">${PHONE.matches ? link("chat", "chat", "Message Claude") : ""}${edit && PHONE.matches && isOpen(t) ? link("addstep", "plus", "Add a step") : ""}${link("about", "text", "About this task")}<div class="gap"></div><div>${mRest(t, edit, pi)}</div></div>`;
}
// The taps inside More, on both sizes
function sheetAct(k, el, e, show) {
  if (k === "shut") { if (e.target === el) show({ status: false, sheet: "" }); return true; }
  e.stopImmediatePropagation();
  if (k === "shutx") show({ sheet: "" });
  else if (k === "more") show({ sheet: "menu" }, M.sheet ? "" : " up");
  else if (k === "about" || k === "rest") { show({ sheet: k }, M.sheet === "menu" ? " up" : ""); $(".shb").scrollTop = 0; }
  else return false;
  return true;
}
const mShow = (patch, anim = "") => { Object.assign(M, patch, { anim }); render(); M.anim = ""; };
// About this task: a sheet over the task, opened from the menu
function mSheet(t, edit) {
  if (M.sheet === "menu") return mMenu(t, edit);
  const rest = M.sheet === "rest", name = rest ? "Details and history" : "About this task", part = (name, body) => body ? `<div class="ogrp otext"><div><small>${name}</small>${body}</div></div>` : "";
  const body = rest ? part("Details", `<div class="psum">${summary(t)}</div>`) + part("Where it came from", srcBody(t)) + part("History", histBody(t))
    : `<div class="ogrp otext">${mText(t)}${mBtn("rest", `<span>Details and history</span>${pi("go")}`, "abl")}</div>${edit ? "" : `<div class="ogrp">${mRow(false, "Status", `<i class="sd ${t.status}"></i>${WORD[t.status]}`, "")}${mRow(false, "Priority", prioWord(t, "Medium"), "")}</div>`}`;
  return `<div class="dpick${M.anim ? "" : " still"}" data-mo="shut"><div class="dsheet abt" role="dialog" aria-label="${name}"><div class="shh">${mBtn(rest ? "about" : "more", pi("back"), "oback", 'aria-label="Back"')}<b>${name}</b>${mBtn("shutx", pi("x"), "ox", 'aria-label="Close"')}</div><div class="shb">${body}</div></div></div>`;
}
const mChatName = t => alone(t.project) ? "Claude" : "Chat";
// 1 list and 1 box for Claude and the team. The line above the box says who will see the message (talk.js)
const mTalk = t => `<div class="pchat"><div class="thread">${story(t)}${mWaiting(t)}</div></div>
  ${S.notSent === t.id && S.draft ? `<p class="nosend">Not sent yet. Your words are saved here.</p>` : ""}${sayLine(t)}<form class="composer tkf" id="say" data-on="task" data-id="${t.id}">${alone(t.project) ? "" : '<div class="tkp" id="talkp"></div>'}<textarea id="draft" rows="1" placeholder="${esc(sayHint(t))}" aria-label="Message">${esc(S.draft)}</textarea><button type="button" class="mic ${S.rec ? "rec" : ""}" data-act="mic" aria-label="Voice note">${ICON.mic}</button><button class="sendb" aria-label="Send">${ICON.send}</button></form>`;
const mChat = t => mHead(mChatName(t), alone(t.project) ? "Only you see this" : "") + mTalk(t);
// What a button that opens the chat is for: "talk" = the team, "chat" = Claude, "change" = an update or a change
function mSay(k) {
  const t = task(S.open), hint = k === "change" ? changeHint() : "";
  if (S.draft) setTo(t.id, (TO[t.id] || {}).to || "", hint); // words you already typed keep their reader
  else setTo(t.id, k === "talk" ? "team" : k === "chat" || t.owner === "Claude" ? "claude" : "", hint);
  if ($("#sayto")) drawTo(); else if ($("#draft")) $("#draft").placeholder = sayHint(t);
}
const mStatus = t => `<div class="dpick" data-mo="shut"><div class="dsheet"><div class="dh">Status</div>${Object.keys(WORD).map(s => `<button class="pko ${t.status === s ? "on" : ""}" data-status="${s}"><i class="sd ${s}"></i><span>${WORD[s]}</span>${s === "check" ? "<em>Waiting for your OK</em>" : ""}<i>${t.status === s ? "✓" : ""}</i></button>`).join("")}</div></div>`;

// While you type a step on the task, only the list of steps is drawn again. The box stays where it is, so the keyboard never closes by itself.
const stepBox = () => { const i = document.activeElement; return i && /^step[ie]$/.test(i.id) && PHONE.matches && i.closest(".main1") ? i : null; };
function typingStep() {
  const i = stepBox(); if (i && i.id === "stepe" && stepEd && stepEd.id === S.open) return true; // drawn again when you finish
  if (!i || !S.authed || +i.dataset.id !== +S.open || !task(S.open) || M.pg || M.sheet || M.status || S.dpick || S.fresh) return false;
  const box = i.closest(".steps2"), next = document.createElement("div"); next.innerHTML = stepsBox(task(S.open), true);
  [...box.children].forEach(e => e.id === "stepf" || e.remove()); box.prepend(...[...next.firstChild.children].filter(e => e.id !== "stepf"));
  dots.mount(); seeStep(); return true;
}
// The keyboard: an iPhone does not make the page shorter, it slides the page up and hides the top. So every pop-up gets the space that is left (--vt = where it starts, --vh = how high), and html.kb tells phone.css that the keyboard is open.
function keyboard() {
  const v = window.visualViewport, root = document.documentElement, i = document.activeElement; if (!v) return;
  root.style.setProperty("--vt", v.offsetTop + "px"); root.style.setProperty("--vh", v.height + "px");
  const typing = i && i.matches("textarea,input:not([type=checkbox],[type=radio],[type=file],[type=date],[type=button])");
  const on = !!(PHONE.matches && typing && v.scale < 1.05 && Math.max(root.clientHeight, innerHeight) - v.height > 120), new1 = on && !root.classList.contains("kb");
  root.classList.toggle("kb", on);
  if (!on) return;
  if (new1 && i.id === "draft") { const c = $(".pchat"); if (c) c.scrollTop = c.scrollHeight; } // the newest message sits right above the box
  const box = i.closest(".pb"); if (box) { const a = i.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.bottom + 10 > b.bottom) box.scrollTop += Math.min(a.bottom + 10 - b.bottom, a.top - b.top - 6); }
}
// A step you type: the card and the list scroll to the box
function seeStep() {
  const i = stepBox(); if (!i) return;
  for (const o of [i.closest(".slist"), i.closest(".obody")]) if (o) { const d = i.getBoundingClientRect().bottom + 14 - o.getBoundingClientRect().bottom; if (d > 0) o.scrollTop += d; }
}
if (window.visualViewport) for (const k of ["resize", "scroll"]) visualViewport.addEventListener(k, () => { keyboard(); seeStep(); });
let stepAt = 0; document.addEventListener("focusin", () => { stepAt = Date.now(); keyboard(); seeStep(); });
document.addEventListener("focusout", () => setTimeout(keyboard, 60));
document.addEventListener("input", e => { if (e.target.id === "stepi") M.words[e.target.dataset.id] = e.target.value; });
document.addEventListener("focusout", e => {
  if (e.target.id !== "stepi") return;
  const id = +e.target.dataset.id;
  setTimeout(() => { // words you left in the box become a step, unless you only went to another app
    if ((document.activeElement || {}).id === "stepi" || document.hidden || !document.hasFocus()) return;
    const v = (M.words[id] || "").trim(); delete M.words[id]; M.adding = false; if (v && task(id)) { M.steps = true; addStep(id, v); } else render();
  }, 350);
});
// A tap anywhere else ends the typing first. The tap that opened the box does not count: the card moves under the finger then
const endStep = e => { const i = stepBox(); if (i && Date.now() - stepAt > 400 && !e.target.closest("#stepf,#stepef")) i.blur(); };
document.addEventListener("click", endStep, true);
document.addEventListener("pointerdown", e => { if (e.target.closest(".calm")) endStep(e); }, true);

function phonePanel(t) {
  if (!t) return "";
  if (M.id !== t.id || S.fresh === true) mReset(t.id);
  const edit = canEdit(t), seq = (S.seq || []).filter(id => task(id)), at = seq.indexOf(t.id), behind = at < 0 || M.pg ? 0 : Math.min(2, seq.length - 1 - at);
  const fresh = S.fresh === true ? " fresh opening" : S.fresh === "next" ? " fresh slide-next" : S.fresh === "prev" ? " fresh slide-prev" : S.fresh ? " fresh" : "";
  return `<div class="veil op" data-act="close"><div class="stack">${behind > 1 ? '<div class="ghost g2"></div>' : ""}${behind ? '<div class="ghost g1"></div>' : ""}<section class="panel bare opn${edit ? "" : " ro"}${M.pg ? " sub" : ""}${M.anim === " up" ? "" : M.anim}${fresh}" role="dialog" aria-label="${esc(t.title)}">${M.pg === "chat" ? mChat(t) : mTask(t, edit)}${S.dpick ? datePick(t) : ""}${M.status ? mStatus(t) : ""}${M.sheet ? mSheet(t, edit) : ""}</section></div></div>`;
}

// A long list opens at the next open step
const toNext = () => { const l = $(".slist"), n = l && l.querySelector(".stp:not(.on)"); if (n) l.scrollTop = Math.max(0, n.offsetTop - l.offsetTop - 56); };
// The name and your part keep their size: longer words get a little smaller first, then they scroll
const shrink = (el, from, to, high) => { let s = from; do el.style.fontSize = s + "px"; while (el.scrollHeight > high + 1 && (s -= .5) >= to); el.classList.toggle("cut", el.scrollHeight > high + 1); };
function fitTask() {
  const t = $(".op .opn:not(.sub) .ttl"), p = $(".op .opn:not(.sub) .oask p");
  if (t) { t.style.height = "60px"; shrink(t, 25, 18, 60); }
  if (p) shrink(p, 18, 15, p.clientHeight);
}

document.addEventListener("click", e => {
  const pick = e.target.closest(".op .dsheet [data-status]");
  if (pick) { M.status = false; if (pick.dataset.status === task(S.open).status) render(); } // app.js saves a new status
  const el = e.target.closest("[data-mo]"); if (!el || !PHONE.matches || swiped || !S.open) return;
  const k = el.dataset.mo, show = mShow;
  if (sheetAct(k, el, e, show)) return;
  if (k === "status") return show({ status: true });
  if (k === "steps") { show({ steps: !stepsOpen(task(S.open)), adding: false }); return toNext(); }
  if (k === "addstep") { show({ sheet: "", steps: true, adding: true }); const i = $("#stepi"); if (i) i.focus({ preventScroll: true }); return; }
  if (k === "back") { stopRec(); if (M.pg === "chat" && task(S.open).news) markSeen(task(S.open)); return show({ pg: "" }, " inl"); }
  if (task(S.open).news) markSeen(task(S.open));
  mSay(k); show({ pg: "chat", sheet: "" }, " inr");
  if (k === "change") $("#draft").focus({ preventScroll: true });
});
