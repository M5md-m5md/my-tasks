// 10 ways to open a task on the phone. Preview only: each one replaces panel() from app.js.
(() => {
const today = panel;                       // the live version, shown as "Now"
let OPT = 0;
const P = { pg: "", tab: "task", big: false, flip: false, steps: false, story: false, st: false, id: null };
const reset = () => Object.assign(P, { pg: "", tab: "task", big: false, flip: false, steps: false, story: false, st: false });
const I = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  chat: '<path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4.5 19.5l1.3-4A7.5 7.5 0 1 1 20 11.5z"/>', more: '<circle cx="5.5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18.5" cy="12" r="1"/>',
  person: '<circle cx="12" cy="8.5" r="3.7"/><path d="M4.8 20c.8-3.8 3.6-5.6 7.2-5.6s6.4 1.8 7.2 5.6"/>', flag: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>', x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', go: '<path d="M9.5 6l6 6-6 6"/>', turn: '<path d="M4.5 12a7.5 7.5 0 0 1 13-5.1L20 9.3M20 4.5v4.8h-4.8M19.5 12a7.5 7.5 0 0 1-13 5.1L4 14.7M4 19.5v-4.8h4.8"/>', bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5h4"/>', list: '<path d="M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01"/>' };
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
// ---------- what the task says ----------
function info(t) {
  const d = document.createElement("div"); d.innerHTML = cardBrief(t);
  const g = c => { const e = d.querySelector(`.bk.${c} p`); return e ? e.innerHTML : ""; };
  const late = t.due && t.due < addDays(0) && isOpen(t);
  const due = !t.due ? "No date" : t.due === addDays(0) ? "Today" : t.due === addDays(1) ? "Tomorrow" : prettyDue(t.due);
  const n = (t.steps || []).length, dn = (t.steps || []).filter(s => s.done).length, theirs = t.owner && t.owner !== NOBODY;
  return { ask: g("ask"), what: g("what"), now: g("now"), next: g("next"), due, late, n, dn, theirs, who: !t.owner ? "Me" : t.owner };
}
const mo = (k, inner, cls = "", extra = "") => `<button class="${cls}" data-mo="${k}" ${extra}>${inner}</button>`;
const X = `<button class="ox" data-act="x" aria-label="Close">${ic("x")}</button>`;
const title = t => `<textarea class="ttl" id="f-title" data-f="title" rows="1" aria-label="Task name">${esc(t.title)}</textarea>`;
const quiet = (t, i) => `<button class="oq ${i.late ? "late" : ""}" data-act="dpick" aria-label="Change due date">${t.due ? (i.late ? "Late, " : "Due ") + (i.due === "Today" || i.due === "Tomorrow" ? i.due.toLowerCase() : i.due) : "No date"}</button>`;
const part = (t, i) => i.ask && t.status !== "done" ? `<div class="oask"><small>Your part</small><p>${i.ask}</p></div>` : `<div class="oask none"><small>${i.theirs ? `With ${esc(t.owner)}` : t.status === "done" ? "Finished" : "Where it is"}</small><p>${i.now}</p></div>`;
// The one main button changes with the task, so there is only ever one obvious thing to press
function main(t, i, cls = "omain") {
  if (t.status === "done") return `<button class="${cls} soft" data-status="todo">Done. Tap to reopen</button>`;
  if (t.status === "hold") return `<button class="${cls}" data-reopen="${t.id}">Reopen</button>`;
  if (i.theirs) return `<button class="${cls}" data-nudge="${t.id}">${ic("bell")}${t.waiting ? "Claude is drafting…" : `Remind ${esc(t.owner)}`}</button>`;
  return `<button class="${cls}" data-status="done">${ic("check")}Mark done</button>`;
}
const stepList = t => `<div class="osteps">${stepsBox(t, true)}</div>`;
// ---------- the second layer: same page for every option ----------
const row = (label, val, attr, cls = "") => `<button class="orow ${cls}" ${attr}><span>${label}</span><b>${val}</b>${ic("go")}</button>`;
function fields(t, i, keys = "status due who project rep after star") {
  const b = t.after ? task(t.after) : null, R = {
    status: () => row("Status", `<i class="sd ${t.status}"></i>${WORD[t.status]}`, 'data-mo="st"'), due: () => row("Due", i.due, 'data-act="dpick"', i.late ? "late" : ""),
    who: () => row("Who", esc(i.who), `data-tm="give" data-id="${t.id}"`),
    project: () => `<label class="orow"><span>Project</span><input id="f-project" data-f="project" value="${esc(t.project)}" aria-label="Project">${ic("go")}</label>`,
    rep: () => row("Repeat", t.repeat ? REPEAT[t.repeat] : "Never", `data-tm="rep" data-id="${t.id}"`), after: () => row("Waits for", b ? esc(b.title) : "Nothing", `data-tm="after" data-id="${t.id}"`),
    star: () => `<button class="orow" data-act="star" aria-pressed="${!!t.star}"><span>Top 3</span><b></b><i class="sw ${t.star ? "on" : ""}"></i></button>` };
  return `<div class="ogrp">${keys.split(" ").map(k => R[k]()).join("")}</div>`;
}
const about = (t, i) => `<div class="ogrp otext">${i.what ? `<div><small>What it is</small><p>${i.what}</p></div>` : ""}<div><small>Where it is</small><p>${i.now}</p></div>${i.next ? `<div><small>Next</small><p>${i.next}</p></div>` : ""}</div>`;
const folds = t => `<div class="ogrp ofold"><button class="histbtn" data-act="det">Details<i>${S.showDet ? "Hide" : "Show"}</i></button>${S.showDet ? `<div class="psum">${summary(t)}</div>` : ""}${sourceBox(t)}${hist(t)}</div>`;
const page = (name, body, foot = "") => `<div class="ohead">${mo("back", ic("back"), "oback", 'aria-label="Back to the task"')}<b>${name}</b>${X}</div><div class="pleft obody">${body}</div>${foot}`;
const composer = (ph = "Message Claude…") => `<form class="composer" id="say"><textarea id="draft" rows="1" placeholder="${ph}">${esc(S.draft)}</textarea><button type="button" class="mic ${S.rec ? "rec" : ""}" data-act="mic" aria-label="Voice note">${ICON.mic}</button><button class="sendb" aria-label="Send">${ICON.send}</button></form>`;
const waiting = t => t.waiting ? `<div class="pending"><span></span>Sent. Claude answers within the hour.<button class="cancel" data-act="unsend">Cancel</button></div>` : "";
const chat = t => `<div class="pchat"><div class="thread">${story(t)}${waiting(t)}</div></div>${composer()}`;
const chatPage = t => `<div class="ohead">${mo("back", ic("back"), "oback", 'aria-label="Back to the task"')}<b>Claude</b>${X}</div>${chat(t)}`;
const morePage = (t, i, o = {}) => page(o.name || "All settings", (o.title ? title(t) : "") + fields(t, i) + (o.steps === false ? "" : stepList(t)) + about(t, i) + folds(t));
const statusSheet = t => `<div class="dpick" data-mo="stx"><div class="dsheet"><div class="dh">Status</div>${Object.keys(WORD).map(s => `<button class="pko ${t.status === s ? "on" : ""}" data-status="${s}"><i class="sd ${s}"></i><span>${WORD[s]}</span><i>${t.status === s ? "✓" : ""}</i></button>`).join("")}</div></div>`;
const news = t => t.news ? '<u class="nd"></u>' : "";
// ---------- the 10 options ----------
const V = {
  1: (t, i) => `<div class="ohead">${quiet(t, i)}${X}</div>
    <div class="pleft obody o1">${title(t)}${part(t, i)}${i.n ? mo("steps", `Steps<b>${i.dn} of ${i.n}</b>${ic("go")}`, "oline" + (P.steps ? " open" : "")) + (P.steps ? stepList(t) : "") : ""}</div>
    <div class="ofoot">${main(t, i)}<div class="o3"><button data-act="dpick">${ic("cal")}Date</button>${mo("chat", ic("chat") + "Claude" + news(t))}${mo("more", ic("more") + "More")}</div></div>`,
  2: (t, i) => `${mo("big", "<i></i>", "ograb", `aria-label="${P.big ? "Show less" : "Show everything"}"`)}<div class="ohead">${quiet(t, i)}${X}</div>
    <div class="pleft obody o2">${title(t)}${part(t, i)}
    <div class="oround">${t.status === "done" ? `<button data-status="todo"><i>${ic("turn")}</i>Reopen</button>` : `<button class="hot" data-status="done"><i>${ic("check")}</i>Done</button>`}<button data-act="dpick"><i>${ic("cal")}</i>Date</button>${mo("chat", `<i>${ic("chat")}</i>Claude`)}${i.theirs ? `<button data-nudge="${t.id}"><i>${ic("bell")}</i>Remind</button>` : `<button data-tm="give" data-id="${t.id}"><i>${ic("person")}</i>Give</button>`}</div>
    ${P.big ? stepList(t) + about(t, i) + fields(t, i, "status project rep after star") + folds(t) : mo("big", "Show everything", "omorelink")}</div>`,
  3: (t, i) => `<div class="ohead">${quiet(t, i)}${X}</div>
    ${P.tab === "chat" ? chat(t) : `<div class="pleft obody ${P.tab === "task" ? "o3t" : ""}">${P.tab === "task" ? title(t) + part(t, i) + (i.n ? stepList(t) : "") + `<div class="grow"></div>` + main(t, i) : fields(t, i) + stepList(t) + about(t, i) + folds(t)}</div>`}
    <div class="otabs" role="tablist">${[["task", "Task"], ["chat", "Chat"], ["info", "Settings"]].map(([k, l]) => `<button role="tab" aria-selected="${P.tab === k}" class="${P.tab === k ? "on" : ""}" data-mo="tab" data-k="${k}">${l}</button>`).join("")}</div>`,
  4: (t, i) => `<div class="ohead"><span></span>${X}</div>
    <div class="pleft obody o4">${title(t)}<div class="read">${i.ask && t.status !== "done" ? `<p class="lead"><mark>${i.ask}</mark></p>` : ""}<p>${i.now}</p>${i.next ? `<p class="dim">${i.next}</p>` : ""}</div>${i.n ? stepList(t) : ""}</div>
    <div class="obar">${mo("st", `<i class="sd ${t.status}"></i>${WORD[t.status]}`)}<button data-act="dpick" class="${i.late ? "late" : ""}">${ic("cal")}${t.due ? i.due.replace(/^\w+, /, "").replace(/^\w{3} (?=\d)/, "") : "Date"}</button><button data-tm="give" data-id="${t.id}">${ic("person")}${esc(i.who)}</button>${mo("chat", ic("chat") + "Claude" + news(t))}${mo("more", ic("more") + "More")}</div>`,
  5: (t, i) => P.flip ? `<div class="ohead">${mo("flip", ic("turn") + "Turn back", "oturn")}${X}</div><div class="pleft obody">${title(t)}${fields(t, i)}${stepList(t)}${about(t, i)}${folds(t)}</div>`
    : `<div class="ohead">${mo("flip", ic("turn") + "Turn over", "oturn")}${X}</div>
    <div class="pleft obody o5"><div class="grow"></div><button class="oq" data-act="dpick">${t.due ? "Due " + i.due.replace(/^To/, "to") : "No date"}</button><h3>${esc(t.title)}</h3><p>${i.ask && t.status !== "done" ? i.ask : i.now}</p></div>
    <div class="ofoot">${main(t, i)}${mo("chat", ic("chat") + "Message Claude" + news(t), "osec")}</div>`,
  6: (t, i) => `<div class="ohead"><span></span>${X}</div>
    <div class="pleft obody o6">${title(t)}${part(t, i)}${fields(t, i, "status due who")}
    <div class="ogrp">${mo("chat", `<span>Claude</span><b class="pre">${esc(((t.msgs || []).slice(-1)[0] || { text: "Ask anything" }).text.split("\n")[0])}</b>${ic("go")}`, "orow")}${mo("stepsp", `<span>Steps</span><b>${i.n ? `${i.dn} of ${i.n}` : "None"}</b>${ic("go")}`, "orow")}${mo("aboutp", `<span>About this task</span><b></b>${ic("go")}`, "orow")}${mo("setp", `<span>More settings</span><b></b>${ic("go")}`, "orow")}</div></div><div class="ofoot">${main(t, i)}</div>`,
  7: (t, i) => { const w = (a, x) => `<button class="ow" ${a}>${x}</button>`; const own = !i.theirs;
    return `<div class="ohead"><b class="tsm">${esc(t.title)}</b>${X}</div>
    <div class="pleft obody o7"><p>${w(`data-tm="give" data-id="${t.id}"`, own ? "You" : t.owner === NOBODY ? "Nobody" : esc(t.owner))} ${own ? "have" : "has"} this ${t.due ? "until" : "with"} ${w('data-act="dpick"', t.due ? i.due.replace(/^To/, "to") : "no date")}.</p>
    ${i.ask && t.status !== "done" ? `<p class="big">${i.ask}</p>` : `<p>${i.now}</p>`}
    <p class="dim">It is in ${w('data-mo="st"', WORD[t.status])}${i.n ? `, with ${w('data-mo="stepsp"', `${i.dn} of ${i.n} steps`)} done` : ""}.${i.next ? ` After this: ${i.next}` : ""}</p>
    ${mo("more", "Everything else", "omorelink left")}${mo("chat", "See the chat" + news(t), "omorelink left")}</div><div class="ofoot">${main(t, i)}</div>${composer("Tell Claude…")}`; },
  8: (t, i) => { const ms = (t.msgs || []), say = [i.now, i.ask && t.status !== "done" ? `<b>${i.ask}</b>` : i.next].filter(Boolean).map(x => `<p>${x}</p>`).join("");
    return `<div class="ohead o8h">${mo("more", `<b>${esc(t.title)}</b><small>${t.due ? "Due " + i.due.replace(/^To/, "to") : "No date"}, ${WORD[t.status].toLowerCase()}</small>`, "", 'aria-label="Open all settings"')}${X}</div>
    <div class="pchat o8"><div class="thread">${P.story ? story(t) : mo("story", "Show earlier", "oearly") + ms.slice(-2).map(m => `<div class="msg ${m.from === "Claude" ? "ai" : "me"}"><div class="bub">${esc(m.text).replace(/\n/g, "<br>")}</div></div>`).join("")}
    ${t.waiting ? waiting(t) : `<div class="msg ai lead"><div class="bub">${say}</div></div>`}</div></div>
    <div class="oquick">${t.status === "done" ? `<button data-status="todo">Reopen</button>` : i.theirs ? `<button class="hot" data-nudge="${t.id}">Remind ${esc(t.owner)}</button><button data-status="done">It's done</button>` : `<button class="hot" data-status="done">It's done</button>`}${isOpen(t) ? `<button data-due="${addDays(1)}">Move to tomorrow</button>${i.n ? mo("stepsp", `Steps ${i.dn}/${i.n}`) : ""}` : ""}</div>${composer()}`; },
  9: (t, i) => `<div class="ohead">${quiet(t, i)}${X}</div>
    <div class="pleft obody o9">${title(t)}<ol class="oline3"><li class="was"><small>So far</small><p>${i.now}</p></li>
    <li class="now"><small>${i.theirs ? "Now, with " + esc(t.owner) : "Now, your part"}</small><p>${i.ask && t.status !== "done" ? i.ask : t.status === "done" ? "Finished." : i.theirs ? "Wait, or send a reminder." : i.what || "Nothing for now."}</p>${i.n ? stepsBox(t, false).replace(/<button disabled>/g, () => `<button data-tm="step" data-i="${P.k++}">`) : ""}${main(t, i)}</li>
    ${i.next ? `<li class="then"><small>Next</small><p>${i.next}</p></li>` : ""}</ol></div>
    <div class="ofoot o9f">${mo("chat", ic("chat") + "Message Claude" + news(t), "osec")}${mo("more", ic("more") + "More", "osec")}</div>`,
  10: (t, i) => { const who = esc(t.owner || ""), done = t.status === "done";
    const q = done ? "This one is done." : i.theirs ? `Did ${who} finish this?` : t.status === "check" ? "Is it good to go?" : "Did you finish this?";
    return `<div class="ohead">${mo("more", "See the full task", "oturn")}${X}</div>
    <div class="pleft obody o10"><small>${esc(t.title)}</small><h3>${q}</h3><p>${i.ask && !done ? i.ask : i.now}</p></div>
    <div class="ofoot oans">${done ? `<button data-status="todo">Reopen it</button>` : `<button class="hot" data-status="done">${t.status === "check" ? "Yes, it is good" : "Yes, it is done"}</button>${i.theirs ? `<button data-nudge="${t.id}">No, remind ${who}</button>` : mo("chat", t.status === "check" ? "No, change something" : "No, I need help")}<button data-due="${addDays(1)}">Ask me tomorrow</button>`}</div>`; },
  // The mix: option 1, plus what each kind of task needs. The task decides, not the job title.
  11: (t, i) => { const yes = t.status === "check" && !i.theirs, last = (t.msgs || []).slice(-1)[0], open = i.n && !yes && t.status !== "done";
    return `<div class="ohead">${quiet(t, i)}${X}</div>
    <div class="pleft obody o11">${title(t)}${part(t, i)}
    ${last && last.from === "Claude" ? mo("chat", `<span>${ic("chat")}</span><b>${esc(last.text.split("\n")[0])}</b>${ic("go")}`, "olast") : ""}
    ${open ? stepList(t) : i.n ? mo("steps", `Steps<b>${i.dn} of ${i.n}</b>${ic("go")}`, "oline" + (P.steps ? " open" : "")) + (P.steps ? stepList(t) : "") : ""}</div>
    <div class="ofoot">${yes ? `<div class="oyes"><button class="omain" data-status="done">${ic("check")}Approve</button>${mo("chat", "Ask for a change", "osec")}</div>` : main(t, i)}
    <div class="o4b"><button data-act="dpick">${ic("cal")}Date</button><button data-tm="give" data-id="${t.id}">${ic("person")}Give</button>${mo("chat", ic("chat") + "Claude" + news(t))}${mo("more", ic("more") + "More")}</div></div>`; },
};
panel = function (t) {
  if (!OPT) return today(t);
  if (!t) return "";
  if (P.id !== t.id) { reset(); P.id = t.id; }
  P.k = 0;
  const i = info(t), seq = (S.seq || []).filter(id => task(id)), at = seq.indexOf(t.id), behind = at < 0 || P.pg ? 0 : Math.min(2, seq.length - 1 - at);
  const sub = { more: () => morePage(t, i, { title: [7, 8, 10].includes(OPT) }), chat: () => chatPage(t), stepsp: () => page("Steps", stepList(t)), aboutp: () => page("About this task", about(t, i) + folds(t)), setp: () => page("More settings", fields(t, i, "project rep after star")) }[P.pg];
  const fresh = S.fresh === true ? " fresh opening" : S.fresh === "next" ? " fresh slide-next" : S.fresh === "prev" ? " fresh slide-prev" : S.fresh ? " fresh" : "";
  return `<div class="veil op v${OPT}${P.big ? " big" : ""}" data-act="close"><div class="stack">${behind > 1 ? '<div class="ghost g2"></div>' : ""}${behind ? '<div class="ghost g1"></div>' : ""}<section class="panel bare opn${sub ? " sub" : ""}${P.flip ? " back" : ""}${P.anim ? " " + P.anim : ""}${fresh}" role="dialog" aria-label="${esc(t.title)}">${sub ? sub() : V[OPT](t, i)}${S.dpick ? datePick(t) : ""}${P.st ? statusSheet(t) : ""}</section></div></div>`;
};
// ---------- taps ----------
const go = (patch, anim) => { Object.assign(P, patch); P.anim = anim; render(); P.anim = ""; };
addEventListener("click", e => {
  if (!OPT || !e.target.closest) return;
  if (e.target.closest(".dsheet [data-status]")) P.st = false;
  if (e.target.closest(".oquick [data-due],.oans [data-due]")) S.dpick = false;
  const el = e.target.closest("[data-mo]"); if (!el || swiped || !S.open) return;
  const k = el.dataset.mo;
  if (k === "stx") { if (e.target === el) go({ st: false }); return; }
  e.stopPropagation(); e.preventDefault();
  if (k === "st") return go({ st: true });
  if (k === "back") return go({ pg: "" }, "inl");
  if (k === "tab") return go({ tab: el.dataset.k });
  if (k === "big") return go({ big: !P.big }, "grow1");
  if (k === "flip") return go({ flip: !P.flip }, "turning");
  if (k === "steps" || k === "story") return go({ [k]: !P[k] });
  go({ pg: k }, "inr");
}, true);
// After a message is sent, show it in the chat
addEventListener("submit", e => { if (OPT && e.target.id === "say" && $("#draft").value.trim() && ![3, 8].includes(OPT)) P.pg = "chat"; if (e.target.id === "say") P.story = false; }, true);
// Inside a second page a side swipe must not jump to another task
addEventListener("touchstart", e => { if (OPT && S.open && (P.pg || P.flip || e.target.closest(".oquick"))) e.stopPropagation(); }, true);
// Half sheet: pull up for everything, pull down to shrink or close
let ty = null;
addEventListener("touchstart", e => { ty = OPT === 2 && e.target.closest(".ograb,.v2 .ohead") ? e.touches[0].clientY : null; }, { capture: true, passive: true });
addEventListener("touchend", e => { if (ty === null) return; const d = e.changedTouches[0].clientY - ty; ty = null; if (d < -30 && !P.big) go({ big: true }, "grow1"); else if (d > 30) P.big ? go({ big: false }) : closeTask(); }, true);
const ROLE = { any: [1, 3, 2, 4, 6], ceo: [11, 1, 5], gm: [21, 22, 5, 2, 6], des: [31, 3, 6], vid: [41, 3] };
window.showOption = (n, id = 1) => { const seq = ROLE[id] || ROLE.any; if (ROLE[id]) id = seq[0]; OPT = +n; reset(); document.querySelectorAll('.toast').forEach(x => x.remove()); document.documentElement.dataset.po = n; S.view = "work"; S.day = "all"; S.dpick = false; S.ask = null; S.search = false; S.showDet = S.showSrc = S.showHist = false; S.seq = seq; if (S.tasks) { S.open = null; render(); openTask(id); } };
addEventListener("message", e => { if (e.source === parent && e.data && e.data.opt !== undefined) window.showOption(e.data.opt, e.data.role || 1); });
const wait = setInterval(() => { if (!S.tasks) return; clearInterval(wait); if (parent !== window) parent.postMessage({ phone: "ready" }, "*"); }, 30);
})();
