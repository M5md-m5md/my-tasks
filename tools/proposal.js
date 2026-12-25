// My Tasks, proposed version: the team inside each project, plus a few helpers. Runs on top of the live code.
const UN = __DB.UN, PHONE = matchMedia("(max-width:899px)");
let P = { v: {}, note: {}, at: 1, min: false }; try { P = { ...P, ...JSON.parse(localStorage.getItem("mtprop") || "{}") }; } catch (e) {}
const keepP = () => { try { localStorage.setItem("mtprop", JSON.stringify(P)); } catch (e) {} };
const on = n => P.v[n] !== "drop";
Object.assign(S, { scope: "all", person: "", gby: "status", lay: "list", sel: null, ask: null });

const HUE = { Muhammad: "#F2D04B", Salem: "#9CC4DE", Abey: "#E5A48C", Haleema: "#B5CFA0" };
const face = (n, c = "") => n === UN ? `<span class="face un ${c}" title="Nobody yet">?</span>` : `<span class="face ${c}" style="background:${HUE[n] || "#C9CDD1"}" title="${esc(n)}">${esc(n.slice(0, 1))}</span>`;
const faces = l => `<span class="faces">${l.map(n => face(n, "s")).join("")}</span>`;
const me = () => __DB.viewer, ownerOf = t => t.owner || me(), nameOf = n => n === me() ? "You" : n;
const poss = n => n + (n.endsWith("s") ? "'" : "'s");
const canEdit = t => !t.owner || t.owner === UN || t.giver === me() || __DB.lead[t.project] === me();
const members = p => __DB.access[p] || [me()];
const LOCK = '<svg class="lk" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
const byDue = (a, b) => (a.due || "9").localeCompare(b.due || "9") || a.id - b.id;
const REP = { "": "Does not repeat", day: "Every day", week: "Every week", month: "Every month" };
const blocker = t => { const b = on(9) && t.after ? task(t.after) : null; return b && b.status !== "done" ? b : null; };

// ---------- rows ----------
const row0 = row;
row = (t, o = {}) => {
  const b = blocker(t), n = (t.steps || []).length;
  const sub = o.sub || (b && t.status !== "done" ? `Waits for “${esc(b.title)}”` : "");
  let h = row0(t, { ...o, sub });
  if (t.owner && !canEdit(t)) h = h.replace(/<button class="ring (\w+)"[^>]*><\/button>/, `<span class="ring $1 still"></span>`).replace('class="task ', 'class="task fixed ');
  let add = (on(10) && t.repeat ? `<span class="rmark" title="${REP[t.repeat]}">↻</span>` : "") + (on(8) && n && t.status !== "done" ? `<span class="rmark">${t.steps.filter(s => s.done).length}/${n}</span>` : "");
  if (t.owner === UN && on(5)) add += `<button class="nudge take" data-pp="take" data-id="${t.id}">Take it</button><button class="nudge take" data-pp="give" data-id="${t.id}">Give</button>`;
  if (o.face && (t.owner !== UN || !on(5))) add += face(ownerOf(t), "s");
  if (add) h = h.includes('<div class="rt">') ? h.replace('<div class="rt">', `<div class="rt">${add}`) : h.replace(/<\/div>\s*$/, `<div class="rt">${add}</div></div>`);
  if (S.sel && S.view.startsWith("p:")) h = h.replace(/data-open="(\d+)"/, `data-pp="pick1" data-id="$1"`).replace(/<(button|span) class="ring[\s\S]*?<\/\1>/, `<span class="cbx ${S.sel.includes(t.id) ? "on" : ""}"></span>`).replace(/<button class="nudge[\s\S]*?<\/button>/g, "").replace('class="task ', `class="task ${canEdit(t) ? "" : "nosel "}`);
  return h;
};

// ---------- the project page ----------
const proj0 = projectView;
const SCOPES = [["mine", "My tasks"], ["all", "Everyone"], ["none", "Unassigned"]];
const inScope = t => !on(1) || (S.scope === "mine" ? !t.owner : S.scope === "none" ? t.owner === UN : !S.person || ownerOf(t) === S.person);
const LAY = [["list", "List"], ["board", "Board"], ["week", "Week"]], GBY = [["status", "Status"], ["person", "Person"], ["date", "Date"]];
projectView = name => {
  if (!on(11)) S.sel = null;
  const p = S.projects.find(x => x.name === name) || { name, files: [] }, ppl = members(name), team = ppl.length > 1;
  const every = S.tasks.filter(t => t.project === name), all = every.filter(inScope), open = all.filter(isOpen), cnt = f => every.filter(t => isOpen(t) && f(t)).length;
  if (S.person && !ppl.includes(S.person)) S.person = "";
  const lays = LAY.filter(([k]) => k === "list" || (k === "board" ? on(3) && !PHONE.matches : on(4) && team)), lay = lays.some(x => x[0] === S.lay) ? S.lay : "list";
  const gbys = GBY.filter(([k]) => k !== "person" || team), gby = on(2) ? (gbys.some(x => x[0] === S.gby) ? S.gby : "status") : "date";
  const N = { mine: cnt(t => !t.owner), all: cnt(() => true), none: cnt(t => t.owner === UN) };
  const scope = on(1) && (team || N.none) ? `<div class="scope">${SCOPES.map(([k, l]) => `<button class="${S.scope === k ? "on" : ""}" data-pp="scope" data-k="${k}">${l}<em>${N[k]}</em></button>`).join("")}</div>` +
    (S.scope === "all" && team ? `<div class="ppl">${[me(), ...ppl.filter(n => n !== me())].map(n => `<button class="${S.person === n ? "on" : ""}" data-pp="person" data-n="${esc(n)}">${face(n, "s")}${n === me() ? "Me" : esc(n)}<em>${cnt(t => ownerOf(t) === n)}</em></button>`).join("")}</div>` : "") : "";
  const tools = `<div class="ptools">${lays.length > 1 ? `<div class="lays">${lays.map(([k, l]) => `<button class="${lay === k ? "on" : ""}" data-pp="lay" data-k="${k}">${l}</button>`).join("")}</div>` : ""}
    ${on(2) && lay === "list" ? `<button class="gbtn" data-pp="gby">Group by <b>${gbys.find(x => x[0] === gby)[1]}</b><i></i></button>` : ""}
    ${on(11) && lay === "list" ? `<button class="gbtn" data-pp="sel">${S.sel ? "Cancel" : "Select"}</button>` : ""}</div>`;
  const share = on(6) ? `<button class="shareb" data-pp="share" data-p="${esc(name)}">${team ? faces(ppl) : LOCK}<span>${team ? "Share" : "Only you"}</span></button>` : "";
  const hd = head(name, "", "projects", true).replace('<button class="findbtn"', share + '<button class="findbtn"');
  const o = { noProject: true, face: team && S.scope !== "mine" && !S.person };
  const empty = `<div class="empty"><b>${S.scope === "none" ? "Every task has a person" : "Nothing here"}</b><span>${S.scope === "none" ? "New tasks with no name show here." : "Tap + to add a task."}</span></div>`;
  const sec = (label, l, x = {}, cls = "") => l.length ? `<div class="sec ${cls}">${label} <span class="n">${l.length}</span></div><div class="list">${l.map(t => row(t, { ...o, ...x })).join("")}</div>` : "";
  let body;
  if (lay === "board") body = board(all, o);
  else if (lay === "week") body = week(open, [me(), ...ppl.filter(n => n !== me())], name);
  else {
    const done = all.filter(t => t.status === "done").sort(newest);
    const main = gby === "date" ? sec("Check", open.filter(t => t.status === "check"), {}, "check") + grouped(open.filter(t => t.status !== "check"), o)
      : gby === "person" ? [me(), ...ppl.filter(n => n !== me()), UN].map(n => sec(face(n, "s") + esc(nameOf(n)), open.filter(t => ownerOf(t) === n).sort(byDue), { face: false })).join("")
      : sec("Check", open.filter(t => t.status === "check").sort(byDue), {}, "check") + sec("Doing", open.filter(t => t.status === "doing").sort(byDue)) + sec("To do", open.filter(t => t.status === "todo").sort(byDue));
    body = (main || empty) + holdFold(all, o) + (done.length ? `<div class="sec">Completed <span class="n">${done.length}</span></div><div class="list">${S.showDone ? done.map(t => row(t, o)).join("") : ""}<button class="more" data-act="done">${S.showDone ? "Hide completed" : "Show completed"}</button></div>` : "");
  }
  const top = roadmap(p) + (on(12) ? changes(every) : "") + scope + tools;
  if (lay !== "list") return hd + top + body;
  return hd + wide(top + body, progressCard(every) + weekCard(open, false) + peopleCard(every.filter(t => isOpen(t) && t.owner !== UN), false) + filesCard(p)) + selBar();
};

// Board: one column per status, drag a card to move it
function mini(t, showFace = true) {
  const b = blocker(t), n = (t.steps || []).length, late = isOpen(t) && t.due && bucket(t.due) === "late";
  return `<button class="mini ${t.status}" ${canEdit(t) ? `draggable="true" data-drag="${t.id}"` : ""} data-open="${t.id}"><b>${esc(t.title)}</b>${b && isOpen(t) ? `<small>Waits for “${esc(b.title)}”</small>` : ""}<span>${showFace ? face(ownerOf(t), "s") : ""}${on(8) && n ? `<em>${t.steps.filter(s => s.done).length}/${n}</em>` : ""}${on(10) && t.repeat ? "<em>↻</em>" : ""}<i class="${late ? "late" : ""}">${t.status === "done" ? "" : dueLabel(t.due)}</i></span></button>`;
}
function board(all) {
  return `<div class="board">${[["todo"], ["doing"], ["check"], ["hold"], ["done"]].map(([s]) => { const l = all.filter(t => t.status === s).sort(byDue); return `<section data-drop="status" data-k="${s}"><h3>${WORD[s]} <span>${l.length}</span></h3>${l.map(t => mini(t)).join("")}</section>`; }).join("")}</div>`;
}
// Week: who has what on which day
function week(open, ppl, name) {
  const days = [...Array(7)].map((_, i) => addDays(i)), who = [...ppl, UN].filter(n => (S.scope !== "mine" || n === me()) && (S.scope !== "none" || n === UN) && (!S.person || n === S.person));
  const lab = (d, i) => i ? prettyDue(d).split(" ").slice(0, 2).join(" ").replace(",", "") : "Today", at = (n, d, i) => open.filter(t => ownerOf(t) === n && (t.due === d || (!i && t.due && t.due < d)));
  if (PHONE.matches) return `<div class="wkp"><div class="wr"><span></span>${days.map((d, i) => `<small>${i ? prettyDue(d).slice(0, 2) : "Now"}</small>`).join("")}</div>${who.map(n => `<button class="wr" data-pp="wkone" data-n="${esc(n)}"><span>${face(n)}</span>${days.map((d, i) => { const l = at(n, d, i); return `<i class="h${Math.min(3, l.length)}">${l.length || ""}</i>`; }).join("")}</button>`).join("")}</div><p class="dhint">Darker means more tasks that day. Late tasks count under Now. Tap a person to see their list.</p>`;
  return `<div class="wk" style="grid-template-columns:112px repeat(7,minmax(118px,1fr))"><div></div>${days.map((d, i) => `<h3>${lab(d, i)}</h3>`).join("")}${who.map(n => `<div class="wn">${face(n)}<b>${esc(nameOf(n))}</b></div>${days.map((d, i) => { const l = at(n, d, i).sort(byDue); return `<div class="wc ${l.length > 2 ? "full" : ""}" data-drop="cell" data-n="${esc(n)}" data-d="${d}">${l.map(t => mini(t, false)).join("")}</div>`; }).join("")}`).join("")}</div>
    <p class="dhint">Late tasks show under Today. Yellow days have 3 tasks or more. Drag a task to another day or person.${open.some(t => !t.due) ? ` ${open.filter(t => !t.due).length} with no date ${open.filter(t => !t.due).length > 1 ? "are" : "is"} not shown.` : ""}</p>`;
}
// What changed since yesterday
function changes(every) {
  const cut = new Date(Date.now() - 24 * 3600e3).toISOString(), l = [];
  every.forEach(t => (t.history || []).forEach(h => { if (h.at < cut || h.by === me()) return; const x = h.text === "Created" ? `${h.by} added it.` : eventLine(h); if (x) l.push([h.at, t, x.replace(/ it\b/, " “" + t.title + "”"), h.text]); }));
  if (!l.length) return "";
  l.sort((a, b) => b[0].localeCompare(a[0]));
  const n = f => l.filter(f).length, d = n(x => /Done/.test(x[3])), c = n(x => /Check/.test(x[3])), a = n(x => x[3] === "Created"), o = l.length - d - c - a;
  return `<div class="chg"><button data-pp="chg"><span>Since yesterday: <b>${[d && `${d} done`, c && `${c} to check`, a && `${a} new`, o && `${o} other change${o > 1 ? "s" : ""}`].filter(Boolean).join(", ")}</b></span><i>${S.chg ? "Hide" : "See"}</i></button>${S.chg ? `<ul>${l.map(x => `<li><button data-open="${x[1].id}">${face(x[2].split(" ")[0], "s")}<span>${esc(x[2])}</span><small>${ago(x[0])}</small></button></li>`).join("")}</ul>` : ""}</div>`;
}
function selBar() {
  if (!S.sel) return "";
  const n = S.sel.length;
  return `<div class="selbar"><b>${n ? `${n} selected` : "Tap the tasks"}</b>${[["status", "Status"], ["due", "Date"], ["owner", "Person"]].map(([k, l]) => `<button ${n ? "" : "disabled"} data-pp="bulk" data-k="${k}">${l}</button>`).join("")}<button class="x" data-pp="sel" aria-label="Cancel">×</button></div>`;
}

// ---------- the task pop-up ----------
const brief0 = cardBrief, story0 = story, panel0 = panel;
cardBrief = t => t.owner === UN ? brief0({ ...t, owner: "" }).replace(/>Your part</g, ">What it needs<") : t.owner ? brief0(t).replace(/>Your part</g, `>${esc(poss(t.owner))} part<`) : brief0(t);
story = t => t.owner === UN ? story0({ ...t, owner: "" }) : story0(t);
const otherOf = t => t.owner && t.owner !== UN ? t.owner : t.giver && t.giver !== me() ? t.giver : ((t.msgs || []).map(m => m.from).filter(f => f !== me() && f !== "Claude").pop() || "");
function msgTo(t) { if (!on(7)) return "Claude"; const o = otherOf(t); if (S.toId !== t.id) { S.toId = t.id; S.to = o || "Claude"; } return S.to; }
panel = t => {
  if (!t) return "";
  const edit = canEdit(t), o = otherOf(t), to = msgTo(t), b = blocker(t), was = on(9) && t.after ? task(t.after) : null, st = t.steps || [];
  let h = panel0(t);
  const own = `<button class="pchip ${t.owner ? "" : "me"}" data-pp="give" data-id="${t.id}">${face(ownerOf(t), "xs")}<span>${esc(nameOf(ownerOf(t)))}</span></button>` +
    (on(10) && (t.repeat || edit) ? `<button class="pchip ${t.repeat ? "" : "quiet"} crep" data-pp="rep" data-id="${t.id}"><i>↻</i><span>${t.repeat ? REP[t.repeat] : "Repeat"}</span></button>` : "") +
    (on(9) && (was || edit) ? `<button class="pchip ${was ? "" : "quiet"} cwait" data-pp="after" data-id="${t.id}"><i>⧗</i><span>${was ? (b ? "Waits for " : "Was waiting for ") + "“" + esc(was.title) + "”" : "Waits for"}</span></button>` : "");
  h = h.replace(/<label class="pchip [^>]*><i>[^<]*<\/i><input id="f-owner"[\s\S]*?<\/label>/, own);
  if (!edit) h = h.replace('class="panel bare', 'class="panel bare ro').replace('<div class="pdots">', `<p class="whose">Only ${esc(t.owner)} can change this task. You can read it and write to ${esc(t.owner)}.</p><div class="pdots">`);
  if (t.owner) h = h.replace('class="panel bare', 'class="panel bare theirs');
  if (on(8) && (st.length || edit)) h = h.replace('<button class="histbtn" data-act="det">', `<div class="steps2">${st.length ? `<small>Steps, ${st.filter(s => s.done).length} of ${st.length} done</small>` : ""}${st.map((s, i) => `<button class="${s.done ? "on" : ""}" ${edit ? `data-pp="step" data-i="${i}"` : "disabled"}><span class="cbx ${s.done ? "on" : ""}"></span>${esc(s.t)}</button>`).join("")}${edit ? `<form id="stepf"><input id="stepi" placeholder="+ Add a step" aria-label="Add a step" autocomplete="off"></form>` : ""}</div><button class="histbtn" data-act="det">`);
  if (on(7) && o) h = h.replace('<form class="composer" id="say">', `<div class="tosw"><span>To</span>${[o, "Claude"].map(n => `<button class="${to === n ? "on" : ""}" data-pp="to" data-n="${esc(n)}">${n === "Claude" ? "" : face(n, "xs")}${esc(n)}</button>`).join("")}<small>${to === "Claude" ? "Only you see this" : ""}</small></div><form class="composer" id="say">`);
  return h.replace("Message Claude…", `Write to ${esc(to)}…`);
};

// ---------- sheets ----------
function propSheet() {
  const wrap = (title, body) => `<div class="veil" data-pp="shut"><section class="panel small pick" role="dialog"><div class="ph"><span>${title}</span><button class="x" data-pp="shutx" aria-label="Close">×</button></div><div class="pb">${body}</div></section></div>`;
  if (S.ask) return wrap(esc(S.ask.title), `<div class="picklist">${S.ask.opts.map((o, i) => `<button class="pko ${o.on ? "on" : ""}" data-pp="ans" data-i="${i}">${o.face ? face(o.face) : ""}<span>${esc(o.label)}</span>${o.sub ? `<em>${esc(o.sub)}</em>` : ""}<i>${o.on ? "✓" : ""}</i></button>`).join("")}</div>`);
  if (S.share) {
    const p = S.share, l = members(p), lead = __DB.lead[p], own = lead === me();
    if (/own list$/.test(p)) return wrap("Your own list", `<p class="meta">Only you see it.</p>`);
    return wrap(`Who sees ${esc(p)}`, `<div class="shl">${[lead, ...__DB.people.filter(n => n !== lead)].map(n => `<button ${n === lead || !own ? "disabled" : ""} data-pp="tog" data-n="${esc(n)}">${face(n)}<b>${esc(nameOf(n))}</b>${n === lead ? `<small>Runs the project</small>` : `<span class="sw ${l.includes(n) ? "on" : ""}"></span>`}</button>`).join("")}</div>
      <p class="meta">${own ? `They see every task in ${esc(p)} and add their own. They change only their tasks, tasks they gave, and unassigned ones. You can change them all.` : `${esc(lead)} decides who sees ${esc(p)}.`}</p>`);
  }
  return "";
}
const ask = (title, opts) => { S.ask = { title, opts }; S.fresh = false; render(); };
const pplOpts = (p, cur, run) => [me(), ...members(p).filter(n => n !== me()), UN].map(n => ({ label: n === me() ? "Me" : n, face: n, on: cur === n, sub: n === UN ? "" : `${S.tasks.filter(t => ownerOf(t) === n && isOpen(t) && t.due && t.due <= addDays(6)).length} this week`, run: () => run(n === me() ? "" : n) }));
const dayOpts = (cur, run) => [["Today", addDays(0)], ["Tomorrow", addDays(1)], ["This weekend", nextDow(6)], ["Next week", nextDow(1, 1)], ["No date", ""]].map(([l, d]) => ({ label: l, sub: d ? prettyDue(d) : "", on: cur === d, run: () => run(d) }));
async function bulk(patch, msg) {
  const ids = S.sel.slice(), old = ids.map(id => { const t = task(id); return [id, Object.fromEntries(Object.keys(patch).map(k => [k, t[k]]))]; });
  S.sel = null; for (const id of ids) await api("tasks/" + id, "PATCH", patch); await load(); render();
  toast(`${ids.length} task${ids.length > 1 ? "s" : ""} ${msg}`, async () => { for (const [id, o] of old) await api("tasks/" + id, "PATCH", o); await load(); render(); });
}
const close0 = closeTask;
closeTask = () => { S.share = null; S.ask = null; close0(); };
const update0 = update;
update = async (id, patch, msg) => {
  if (patch.status === "done") {
    const t = task(id), free = on(9) ? S.tasks.filter(x => x.after === t.id && isOpen(x)) : [];
    if (free.length) msg = `Done ✓ “${free[0].title}” can start now`;
    else if (on(10) && t.repeat) msg = `Done ✓ The next one is ${prettyDue(__DB.nextDue(t.due, t.repeat))}`;
  }
  await update0(id, patch, msg); await load();
};
const gaveTo = o => o === UN ? "Moved to Unassigned" : o ? `Given to ${o}` : "It is your task now";

// ---------- clicks, drag, keys ----------
document.addEventListener("click", e => {
  const el = e.target.closest("[data-pp]"); if (!el) return; const k = el.dataset.pp, d = el.dataset, id = +d.id;
  const swap = () => { S.anim = "list"; render(); };
  if (k === "shut" && e.target !== el) return;
  if (k === "shut" || k === "shutx") { S.share = null; S.ask = null; return render(); }
  if (k === "scope") { S.scope = d.k; S.person = ""; S.sel = null; return swap(); }
  if (k === "person") { S.person = S.person === d.n ? "" : d.n; return swap(); }
  if (k === "wkone") { S.scope = d.n === UN ? "none" : d.n === me() ? "mine" : "all"; S.person = S.scope === "all" ? d.n : ""; S.lay = "list"; S.gby = "date"; return swap(); }
  if (k === "lay") { S.lay = d.k; S.sel = null; return swap(); }
  if (k === "gby") return ask("Group by", GBY.filter(([x]) => x !== "person" || members(S.view.slice(2)).length > 1).map(([x, l]) => ({ label: l, on: S.gby === x, run: () => { S.gby = x; S.anim = "list"; } })));
  if (k === "sel") { S.sel = S.sel ? null : []; return render(); }
  if (k === "pick1") { if (!canEdit(task(id))) return toast(`Only ${task(id).owner} can change this task.`); S.sel = S.sel.includes(id) ? S.sel.filter(x => x !== id) : [...S.sel, id]; return render(); }
  if (k === "bulk") {
    if (d.k === "status") return ask("Move to", Object.keys(WORD).map(s => ({ label: WORD[s], run: () => bulk({ status: s }, `moved to ${WORD[s]}`) })));
    if (d.k === "due") return ask("Due date", dayOpts(null, x => bulk({ due: x }, x ? `due ${prettyDue(x)}` : "with no date")));
    return ask("Give to", pplOpts(S.view.slice(2), null, n => bulk({ owner: n }, n === UN ? "moved to Unassigned" : n ? `given to ${n}` : "are yours now")));
  }
  if (k === "take") return update(id, { owner: "" }, "It is your task now");
  if (k === "give") { const t = task(id); if (!canEdit(t)) return; return ask("Who does it?", pplOpts(t.project, ownerOf(t), n => update(id, { owner: n }, gaveTo(n)))); }
  if (k === "rep") { const t = task(id); if (!canEdit(t)) return; return ask("Repeat", Object.keys(REP).map(r => ({ label: REP[r], on: (t.repeat || "") === r, run: () => update(id, { repeat: r }, REP[r]) }))); }
  if (k === "after") { const t = task(id); if (!canEdit(t)) return; return ask("This task waits for", [{ label: "Nothing", on: !t.after, run: () => update(id, { after: 0 }, "It can start now") }, ...S.tasks.filter(x => x.project === t.project && x.id !== t.id && x.after !== t.id && x.status !== "done").map(x => ({ label: x.title, face: ownerOf(x), on: t.after === x.id, run: () => update(id, { after: x.id }, `Waits for “${x.title}”`) }))]); }
  if (k === "ans") { const o = S.ask.opts[+d.i]; S.ask = null; o.run(); return render(); }
  if (k === "to") { S.to = d.n; render(); const i = $("#draft"); if (i) i.focus(); return; }
  if (k === "step") { const t = task(S.open), s = t.steps.map((x, i) => i === +d.i ? { ...x, done: !x.done } : x); return update(t.id, { steps: s }, s.every(x => x.done) ? "All steps done" : s[+d.i].done ? "Step done" : "Step open again"); }
  if (k === "chg") { S.chg = !S.chg; return render(); }
  if (k === "share") { S.share = d.p; return render(); }
  if (k === "tog") { const p = S.share, n = d.n, flip = async () => { const l = members(p); __DB.access[p] = l.includes(n) ? l.filter(x => x !== n) : [...l, n]; await load(); render(); }, was = members(p).includes(n); flip(); return toast(was ? `${n} no longer sees ${p}` : `${n} now sees ${p}`, flip); }
});
document.addEventListener("submit", e => { if (e.target.id !== "stepf") return; const v = $("#stepi").value.trim(); if (!v) return; const t = task(S.open); $("#stepi").value = ""; update(t.id, { steps: [...(t.steps || []), { t: v, done: false }] }, "Step added").then(() => { const i = $("#stepi"); if (i) i.focus(); }); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && (S.share || S.ask || S.sel) && !(S.open && !S.ask)) { S.share = null; S.ask = null; S.sel = null; e.stopImmediatePropagation(); render(); } }, true);
document.addEventListener("touchstart", e => { if (e.target.closest(".task.fixed,.task [data-pp],.task[data-pp],.selbar")) e.stopImmediatePropagation(); }, { capture: true, passive: true });
let dragId = 0;
document.addEventListener("dragstart", e => { const m = e.target.closest("[data-drag]"); if (!m) return; dragId = +m.dataset.drag; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); m.classList.add("drag"); });
document.addEventListener("dragend", () => { dragId = 0; document.querySelectorAll(".drag,.over").forEach(x => x.classList.remove("drag", "over")); });
document.addEventListener("dragover", e => { const z = e.target.closest("[data-drop]"); if (!z || !dragId) return; e.preventDefault(); document.querySelectorAll(".over").forEach(x => x !== z && x.classList.remove("over")); z.classList.add("over"); });
document.addEventListener("drop", e => {
  const z = e.target.closest("[data-drop]"); if (!z || !dragId) return; e.preventDefault(); const t = task(dragId), d = z.dataset; dragId = 0;
  if (d.drop === "status") { if (t.status !== d.k) update(t.id, { status: d.k }, `Moved to ${WORD[d.k]}`); return; }
  const n = d.n === me() ? "" : d.n, patch = {}; if (n !== t.owner) patch.owner = n; if (d.d !== t.due) patch.due = d.d;
  if (Object.keys(patch).length) update(t.id, patch, `${esc(nameOf(d.n))}, ${prettyDue(d.d)}`);
});
let wasPhone = PHONE.matches; PHONE.addEventListener("change", () => { if (S.tasks && wasPhone !== PHONE.matches) { wasPhone = PHONE.matches; render(); } });

// ---------- the review card: walk through each feature, then keep, change or drop it ----------
const idOf = title => (S.tasks.find(t => t.title === title) || {}).id;
const go = o => { Object.assign(S, { view: "p:Majlis", scope: "all", person: "", gby: "status", lay: "list", sel: null, share: null, ask: null, open: null, adding: false, search: false, menu: false, pick: null, chg: false, anim: true, ...o }); window.scrollTo(0, 0); render(); };
const openT = title => { go({}); const id = idOf(title); if (id) { S.seq = [id]; S.open = id; S.fresh = true; render(); } };
const FEAT = [
  ["My tasks, Everyone, Unassigned", "You asked for this. You open a project and choose whose tasks to see. Tap a face to see 1 person.", () => go({}), ".scope"],
  ["Group by status, person or date", "The same list answers 3 questions: where is it, who has it, and when is it due.", () => { go({ gby: "person" }); }, "[data-pp=gby]"],
  ["Board", "You see where work is stuck. Drag a card to move it to a new status.", () => go({ lay: "board" }), ".lays", "Laptop only. A phone screen is too narrow."],
  ["Week", "You see who is busy and who is free before you give more work. On a laptop, drag a task to a new day or person.", () => go({ lay: "week" }), ".lays"],
  ["Take it or give it", "Tasks with no name get forgotten. Here they have a place. Take one yourself, or give it to a person.", () => go({ scope: "none" }), ".take"],
  ["Share a project", "You choose who sees each project. The rest stay private to you.", () => go({ share: "Majlis" }), ""],
  ["Write to the person or to Claude", "You talk about a task on the task, not in Slack. Notes to Claude stay private to you.", () => openT("Build the new login screen"), ".tosw"],
  ["Steps", "A big task shows how far it is, such as 2/4, so you do not need to ask.", () => openT("Build the new login screen"), ".steps2"],
  ["Waits for", "Some tasks cannot start until another ends. You see what blocks them. You get a note when they can start.", () => openT("Put the app on test phones"), ".cwait"],
  ["Repeat", "Weekly and monthly work comes back by itself. Nobody has to remember it.", () => openT("Send the weekly update to the team"), ".crep"],
  ["Change several tasks at once", "Plans move. Pick many tasks and change the date, person or status in 1 step.", () => { go({}); S.sel = [idOf("Fix slow photo uploads"), idOf("Set up message search")].filter(Boolean); render(); }, ".selbar"],
  ["Since yesterday", "1 line tells you what the team did since yesterday. No long report to read.", () => go({ chg: true }), ".chg"]];
const VERD = [["keep", "Keep"], ["change", "Change"], ["drop", "Drop"]];
const rv = document.getElementById("rv");
function paint() {
  const f = FEAT[P.at - 1], v = P.v[P.at], n = Object.keys(P.v).length;
  const btns = (i, c = "") => `<div class="vb ${c}">${VERD.map(([k, l]) => `<button class="${k} ${P.v[i] === k ? "on" : ""}" data-r="v" data-i="${i}" data-k="${k}">${l}</button>`).join("")}</div>`;
  document.documentElement.classList.toggle("rvmin", P.min);
  if (P.all) rv.innerHTML = `<section class="rvall"><div class="rvh"><h2>What is new</h2><button data-r="shut" aria-label="Close">×</button></div><p>My Work and Waiting on others stay as they are. Drop a feature and it disappears from the page, so you can see the site without it.</p>
    <ol>${FEAT.map((x, i) => `<li class="${P.v[i + 1] === "drop" ? "off" : ""}"><button class="rt2" data-r="show" data-i="${i + 1}"><b>${i + 1}. ${x[0]}</b><span>${x[1]}${x[4] ? " " + x[4] : ""}</span></button>${btns(i + 1)}${P.v[i + 1] === "change" ? `<textarea id="nt${i + 1}" data-n="${i + 1}" rows="2" placeholder="What should change?" aria-label="What should change in ${x[0]}?">${esc(P.note[i + 1] || "")}</textarea>` : ""}</li>`).join("")}</ol>
    <div class="rvf"><span>${n} of ${FEAT.length} answered</span><button class="btn" data-r="copy">Copy my answers</button></div></section>`;
  else if (P.min) rv.innerHTML = `<button class="rvpill" data-r="max">What is new, ${P.at} of ${FEAT.length}</button>`;
  else rv.innerHTML = `<section class="rvc"><div class="rvh"><small>New, ${P.at} of ${FEAT.length}</small><button data-r="all">See all</button><button data-r="min" aria-label="Make smaller">–</button></div><h2>${f[0]}</h2><p>${v === "drop" ? "Dropped. The page now shows without it." : f[1] + (f[4] ? " " + f[4] : "")}</p>${v === "change" ? `<textarea id="nt${P.at}" data-n="${P.at}" rows="2" placeholder="What should change?" aria-label="What should change?">${esc(P.note[P.at] || "")}</textarea>` : ""}${btns(P.at)}<div class="rvn"><button data-r="go" data-d="-1" ${P.at > 1 ? "" : "disabled"}>Back</button><button data-r="again">Show me</button><button data-r="go" data-d="1">${P.at < FEAT.length ? "Next" : "Finish"}</button></div></section>`;
  document.documentElement.style.setProperty("--rvh", (rv.firstElementChild ? rv.firstElementChild.offsetHeight : 0) + "px");
}
async function show(i) {
  if (!members("Majlis").includes(me())) await setViewer("Muhammad");
  P.at = i; P.all = false; P.min = false; keepP(); FEAT[i - 1][2](); paint();
  const s = FEAT[i - 1][3], el = s && $(s); if (el) { if (!S.open) { const y = el.getBoundingClientRect().top; if (y > innerHeight - 330 || y < 120) window.scrollTo(0, scrollY + y - 170); } else el.scrollIntoView({ block: "center" }); el.classList.add("ping"); setTimeout(() => el.classList.remove("ping"), 2600); }
}
rv.addEventListener("click", e => {
  const b = e.target.closest("[data-r]"); if (!b) return; const r = b.dataset.r, i = +b.dataset.i;
  if (r === "v") { const was = P.v[i]; if (was === b.dataset.k) delete P.v[i]; else P.v[i] = b.dataset.k; const flip = (was === "drop") !== (P.v[i] === "drop"); keepP(); paint(); if (flip && S.tasks) { if (P.all) render(); else { FEAT[i - 1][2](); } } return; }
  if (r === "show") return show(i);
  if (r === "again") return show(P.at);
  if (r === "go") { const n = P.at + +b.dataset.d; if (n > FEAT.length) { P.all = true; closeTask(); return paint(); } return show(n); }
  if (r === "all" || r === "shut") { P.all = r === "all"; return paint(); }
  if (r === "min" || r === "max") { P.min = r === "min"; keepP(); return paint(); }
  if (r === "copy") { const t = "My Tasks, my answers:\n" + FEAT.map((f, k) => `${k + 1}. ${f[0]}: ${P.v[k + 1] || "no answer yet"}${P.v[k + 1] === "change" && P.note[k + 1] ? ` (${P.note[k + 1]})` : ""}`).join("\n"); navigator.clipboard.writeText(t).then(() => toast("Copied. Paste it to Claude.")).catch(() => { let a = $("#rvt"); if (!a) { a = document.createElement("textarea"); a.id = "rvt"; a.rows = 8; a.readOnly = true; a.setAttribute("aria-label", "Your answers"); $(".rvf").before(a); } a.value = t; a.select(); toast("Select the text and copy it."); }); }
});
rv.addEventListener("input", e => { if (e.target.dataset.n) { P.note[e.target.dataset.n] = e.target.value; keepP(); } });
["keydown", "change", "input", "submit"].forEach(x => rv.addEventListener(x, e => { if (x !== "keydown" || e.key !== "Escape") e.stopPropagation(); }));

async function setViewer(v) {
  __DB.viewer = v; ME_NAME = v; S.lastSig = null; Object.assign(S, { open: null, share: null, ask: null, sel: null, person: "", scope: "all" });
  document.querySelectorAll(".pvb [data-v]").forEach(b => { b.classList.toggle("on", b.dataset.v === v); b.setAttribute("aria-pressed", b.dataset.v === v); }); $("#asn").textContent = v;
  await load(); if (S.view.startsWith("p:") && !members(S.view.slice(2)).includes(v)) S.view = "projects"; S.anim = true; render();
}
document.querySelector(".pvb").addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (b) setViewer(b.dataset.v); });
P.all = false; paint(); load().then(() => show(P.at)); addEventListener("resize", () => { if (!rv.contains(document.activeElement)) paint(); });
