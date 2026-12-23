// Team sharing mockups: 3 ways to see colleagues' tasks, on top of the real My Tasks code.
let OPT = "1";
const HUE = { Muhammad: "#F2D04B", Salem: "#9CC4DE", Abey: "#E5A48C", Haleema: "#B5CFA0" };
const poss = n => n + (n.endsWith("s") ? "'" : "'s");
const face = (n, c = "") => `<span class="face ${c}" style="background:${HUE[n] || "#C9CDD1"}" title="${esc(n)}">${esc(n.slice(0, 1))}</span>`;
const faces = l => `<span class="faces">${l.map(n => face(n, "s")).join("")}</span>`;
const LOCK = '<svg class="lk" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
const others = () => { const v = __DB.viewer, shared = Object.values(__DB.access).filter(l => l.includes(v)).flat(); return __DB.people.filter(p => p !== v && (shared.includes(p) || S.tasks.some(t => t.owner === p))); };
const openOf = n => S.tasks.filter(t => t.owner === n && t.status !== "done");
const lateN = l => l.filter(t => t.due && bucket(t.due) === "late").length;
const todayN = l => l.filter(t => t.due && bucket(t.due) === "today").length;

// Rows: a face for the person, and no tick circle on someone else's task
const row0 = row;
row = (t, o = {}) => {
  let h = row0(t, o); if (!t.owner) return h;
  h = h.replace(/<button class="ring (\w+)"[^>]*><\/button>/, `<span class="ring $1 still"></span>`);
  return o.noFace ? h : h.includes('<div class="rt">') ? h.replace('<div class="rt">', `<div class="rt">${face(t.owner, "s")}`) : h.replace(/<\/div>$/, `<div class="rt">${face(t.owner, "s")}</div></div>`);
};
// Pop-up: a colleague's task can be read and written on; only they (or whoever gave it) change it
const panel0 = panel, brief0 = cardBrief;
cardBrief = t => t.owner ? brief0(t).replace(/>Your part</g, `>${esc(poss(t.owner))} part<`) : brief0(t);
panel = t => {
  if (!t || !t.owner) return panel0(t);
  const gave = t.giver === ME_NAME, n = esc(t.owner);
  return panel0(t).replace('class="panel bare', `class="panel bare theirs${gave ? "" : " ro"}`)
    .replace('<div class="pdots">', `<div class="whose">${face(t.owner)}<p><b>${esc(poss(t.owner))} task.</b> ${gave ? `You gave it to ${n}.` : `Only ${n} can change it.`}</p></div><div class="pdots">`)
    .replace("Message Claude…", `Write to ${n}…`);
};

// Someone's own page: same days, same look as My Work
function personBody(n) {
  const all = openOf(n), shown = all.filter(t => inDay(t, S.day));
  const cnt = k => all.filter(t => inDay(t, k)).length;
  const done = S.tasks.filter(t => t.owner === n && t.status === "done").length;
  return `<div class="pstrip">${face(n, "l")}<div><b>${todayN(all) + lateN(all)} for today${lateN(all) ? `, ${lateN(all)} late` : ""}</b><small>${all.length} open · ${done} done today · shared projects only</small></div><button class="btn sm" data-act="add" data-for="${esc(n)}">Give a task</button></div>
    <div class="dtabs">${DAYTABS.map(([k, l]) => `<button class="${S.day === k ? "on" : ""}" data-day="${k}">${l}${k !== "all" && cnt(k) ? ` <em>${cnt(k)}</em>` : ""}</button>`).join("")}</div>` +
    mselBtn("day", "Show", DAYTABS.map(([k, l]) => [k, l, k === "all" ? null : cnt(k)]), S.day) +
    (shown.length ? grouped(shown, { noFace: true }) : `<div class="empty"><b>Nothing here</b><span>${esc(n)} has no tasks for these days.</span></div>`);
}
const personSide = n => weekCard(openOf(n), false) + accessCard();
function personView(n) { return head(poss(n) + " work", "", "team") + wide(personBody(n), personSide(n)); }

// 1 · Team page
function teamView() {
  const ppl = others();
  const card = n => {
    const all = openOf(n), doing = all.find(t => t.status === "doing"), rest = all.filter(t => t !== doing).sort((a, b) => (a.due || "9").localeCompare(b.due || "9"));
    const l = lateN(all), td = todayN(all);
    return `<section class="tcard"><button class="thead" data-view="t:${esc(n)}">${face(n, "l")}<span><b>${esc(n)}</b><small>${all.length} open${td ? ` · ${td} today` : ""}${l ? ` · <i class="late">${l} late</i>` : ""}</small></span></button>
      ${doing ? `<button class="tnow" data-open="${doing.id}"><small>Working on</small><b>${esc(doing.title)}</b>${doing.now ? `<p>${esc(doing.now)}</p>` : ""}</button>` : ""}
      <div class="tnext">${rest.slice(0, 3).map(t => `<button data-open="${t.id}"><span>${esc(t.title)}</span><em class="${bucket(t.due) === "late" ? "late" : ""}">${dueLabel(t.due)}</em></button>`).join("")}</div>
      <button class="tall" data-view="t:${esc(n)}">See all ${all.length}</button></section>`; };
  return head("Team") + wide(`<div class="tgrid">${ppl.map(card).join("")}${__DB.viewer === "Muhammad" ? `<button class="tcard tnew" data-tm="invite"><b>+ Add a person</b><span>They get their own sign-in and Claude link.</span></button>` : ""}</div><div class="nowide">${accessCard()}</div>`, accessCard());
}
function accessCard() {
  const v = __DB.viewer, list = Object.keys(__DB.access).filter(p => __DB.access[p].includes(v));
  return `<section class="scard acc"><div class="sh">Who sees what</div><div class="slist">${list.map(p => { const l = __DB.access[p]; return `<button class="arow" data-tm="share" data-p="${esc(p)}"><b>${esc(p)}</b>${l.length > 1 ? faces(l) : `<small>${LOCK}Only you</small>`}</button>`; }).join("")}</div></section>`;
}
// 2 · People bar on My Work
const work0 = workView;
const pbar = () => `<div class="pbarx">${[["", "Me", __DB.viewer], ...others().map(n => [n, n, n])].map(([k, l, n]) => { const x = k ? openOf(k) : [], late = k ? lateN(x) : 0; return `<button class="${(S.who || "") === k ? "on" : ""}" data-tm="who" data-n="${esc(k)}">${face(n, "l")}<span>${esc(l)}</span>${late ? `<i>${late}</i>` : ""}</button>`; }).join("")}<button class="${S.who === "*" ? "on" : ""}" data-tm="who" data-n="*"><span class="face l all">All</span><span>Everyone</span></button></div>`;
workView = mine => {
  if (OPT !== "2") return work0(mine);
  if (!S.who) return work0(mine).replace("</header>", "</header>" + pbar());
  if (S.who === "*") {
    const me = mine.filter(t => inDay(t, "today")), sec = (n, l) => l.length ? `<div class="sec">${face(n, "s")}${n === __DB.viewer ? "You" : esc(n)} <span class="n">${l.length}</span></div><div class="list">${l.map(t => row(t, { noFace: true })).join("")}</div>` : "";
    return head("Everyone today") + pbar() + wide(sec(__DB.viewer, me) + others().map(n => sec(n, openOf(n).filter(t => inDay(t, "today")))).join(""), accessCard());
  }
  return head(poss(S.who) + " work") + pbar() + wide(personBody(S.who), personSide(S.who));
};
// 3 · Inside each project
const proj0 = projectView;
projectView = name => {
  if (OPT !== "3") return proj0(name);
  const p = S.projects.find(x => x.name === name) || { name }, l = __DB.access[name] || [__DB.viewer], v = __DB.viewer;
  const all = S.tasks.filter(t => t.project === name && t.status !== "done"), of = n => all.filter(t => (t.owner || v) === n);
  const who = S.pwho && l.includes(S.pwho) ? S.pwho : "";
  const order = [v, ...l.filter(n => n !== v)].filter(n => !who || n === who);
  const chips = l.length > 1 ? `<div class="pseg"><button class="${who ? "" : "on"}" data-tm="pwho" data-n="">Everyone <em>${all.length}</em></button>${[v, ...l.filter(n => n !== v)].map(n => `<button class="${who === n ? "on" : ""}" data-tm="pwho" data-n="${esc(n)}">${face(n, "s")}${n === v ? "Me" : esc(n)} <em>${of(n).length}</em></button>`).join("")}</div>` : "";
  const share = `<button class="shareb" data-tm="share" data-p="${esc(name)}">${l.length > 1 ? faces(l) : LOCK}<span>${l.length > 1 ? "Share" : "Only you"}</span></button>`;
  return head(name, "", "projects", true).replace('<button class="addbtn"', share + '<button class="addbtn"') + chips + wide(roadmap(p) +
    (order.map(n => { const r = of(n).sort((a, b) => (a.due || "9").localeCompare(b.due || "9")); return r.length ? `<div class="sec">${face(n, "s")}${n === v ? "You" : esc(n)} <span class="n">${r.length}</span></div><div class="list">${r.map(t => row(t, { noProject: true, noFace: true })).join("")}</div>` : ""; }).join("") || `<div class="empty"><b>Nothing here</b></div>`),
    progressCard(S.tasks.filter(t => t.project === name)) + weekCard(all, false) + accessCard());
};

// Sheets: who sees a project, and adding a person
function teamSheet() {
  const wrap = (title, body) => `<div class="veil" data-tm="shut"><section class="panel small" role="dialog"><div class="ph"><span>${title}</span><button class="x" data-tm="shutx" aria-label="Close">×</button></div><div class="pb">${body}</div></section></div>`;
  if (S.share) {
    const p = S.share, l = __DB.access[p] || [], lead = __DB.lead[p], own = lead === __DB.viewer;
    if (/own list$/.test(p)) return wrap("Your own list", `<p class="meta">Only you see it. It can't be shared.</p>`);
    return wrap(`Who sees ${esc(p)}`, `<div class="shl">${[lead, ...__DB.people.filter(n => n !== lead)].map(n => `<button ${n === lead || !own ? "disabled" : ""} data-tm="tog" data-n="${esc(n)}">${face(n)}<b>${n === __DB.viewer ? "You" : esc(n)}</b>${n === lead ? `<small>Runs the project</small>` : `<span class="sw ${l.includes(n) ? "on" : ""}"></span>`}</button>`).join("")}</div>
      <p class="meta">${own ? `People you switch on see every task in ${esc(p)} and can add theirs. Everyone else sees nothing.` : `${esc(lead)} decides who sees ${esc(p)}.`}</p>`);
  }
  if (S.invite) {
    const n = S.inviteName;
    if (!n) return wrap("Add a person", `<form id="invf" class="newf"><input class="in" id="invn" placeholder="Name" autocomplete="off"><p class="meta">Projects they can see. You can change this later.</p><div class="shl">${Object.keys(__DB.access).filter(p => __DB.lead[p] === __DB.viewer && !/own list$/.test(p)).map(p => `<button type="button" data-tm="invp" data-p="${esc(p)}"><b>${esc(p)}</b><span class="sw ${S.inviteP.includes(p) ? "on" : ""}"></span></button>`).join("")}</div><button class="btn">Make the invite</button></form>`);
    return wrap(`${esc(n)} is ready`, `<p class="meta">Send this message privately. It holds a personal link and shows once.</p><div class="in imsg">Hi ${esc(n)}, here is your My Tasks access.<br><br>1. Open your page: <u>your private link</u><br>2. In Claude, open Settings, then Connectors. Add a custom connector and paste: <u>your private Claude link</u><br>3. Say to Claude: “Add my tasks for this week to My Tasks.”<br><br>You see: ${esc(S.inviteP.join(", ") || "only your own list")}, and your own list.</div><button class="btn" data-tm="copyinv">Copy message</button>`);
  }
  return "";
}
const close0 = closeTask;
closeTask = () => { S.share = null; S.invite = false; close0(); };

document.addEventListener("click", e => {
  const el = e.target.closest("[data-tm]");
  const add = e.target.closest("[data-for]"); if (add) setTimeout(() => { const i = $("#nt"); if (i) { i.value = S.nt = `Ask ${add.dataset.for} to `; i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 60);
  if (!el) return; const k = el.dataset.tm, n = el.dataset.n;
  if (k === "shut" && e.target !== el) return;
  if (k === "shut" || k === "shutx") return closeTask();
  if (k === "who") { S.who = n; S.day = "today"; S.anim = true; return render(); }
  if (k === "pwho") { S.pwho = n; S.anim = "list"; return render(); }
  if (k === "share") { S.share = el.dataset.p; return render(); }
  if (k === "invite") { S.invite = true; S.inviteName = ""; S.inviteP = ["Majlis"].filter(p => __DB.lead[p] === __DB.viewer); render(); const i = $("#invn"); if (i) i.focus(); return; }
  if (k === "invp") { const p = el.dataset.p, v = $("#invn").value; S.inviteP = S.inviteP.includes(p) ? S.inviteP.filter(x => x !== p) : [...S.inviteP, p]; render(); $("#invn").value = v; return; }
  if (k === "copyinv") { navigator.clipboard.writeText($(".imsg").innerText).then(() => toast("Copied. Send it privately.")).catch(() => toast("Select the text and copy it.")); return; }
  if (k === "tog") { const p = S.share, flip = () => { const l = __DB.access[p]; __DB.access[p] = l.includes(n) ? l.filter(x => x !== n) : [...l, n]; load().then(render); }; const was = __DB.access[p].includes(n); flip(); render(); toast(was ? `${n} no longer sees ${p}` : `${n} now sees ${p}`, flip); }
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && (S.share || S.invite)) closeTask(); });
document.addEventListener("submit", e => { if (e.target.id !== "invf") return; const n = $("#invn").value.trim(); if (!n) return $("#invn").focus(); S.inviteName = n; render(); });

// The bar on top: which idea, and whose eyes
function setOpt(o) {
  OPT = o; document.documentElement.dataset.opt = o;
  document.querySelectorAll(".tbar [data-o]").forEach(b => b.classList.toggle("on", b.dataset.o === o));
  if (o === "how") return window.scrollTo(0, 0);
  S.who = ""; S.pwho = ""; S.day = "today"; S.share = null; S.invite = false; S.open = null; S.adding = false; S.view = o === "1" ? "team" : o === "2" ? "work" : "p:Majlis"; S.anim = true; window.scrollTo(0, 0); if (S.tasks) render();
}
async function setViewer(v) {
  __DB.viewer = v; ME_NAME = v; S.lastSig = null; S.tasks = null;
  document.querySelectorAll(".tbar [data-v]").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  $("#asn").textContent = v; const o = OPT === "how" ? "1" : OPT; await load(); setOpt(o);
  if (o === "3" && !__DB.access.Majlis.includes(v)) { S.view = "projects"; render(); }
}
document.querySelector(".tbar").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.o) setOpt(b.dataset.o); if (b.dataset.v) setViewer(b.dataset.v); });
setOpt("1");
