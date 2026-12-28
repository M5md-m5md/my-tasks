"use strict";
// The + button of a project (New task, New view) and the Sales pipeline: a view that shows as a tab next to Tasks and Questions.
// A business (a "lead" in the code) is a client to win. The page looks like My Work: 1 flat list, 1 line per business. Laptops also have a board to drag.
// An open business uses the frame of an open task (phone.css, laptop.css): the name, 1 card, 2 big buttons, and small buttons that show what is set.
// The rules live in api/_leads.js. Styles are at the end of app.css. Loaded after team.js and phone.js, before app.js.
const STAGE = { contact: "To contact", contacted: "Contacted", agreement: "Agreement sent", active: "Active", rejected: "Rejected" };
const NEXT_STAGE = { contact: "contacted", contacted: "agreement", agreement: "active", rejected: "contact" };
const LEADF = [["contact", "Contact", "Name of the person"], ["phone", "Phone", "+971", "tel"], ["email", "Email", "name@company.com", "email"], ["value", "Value", "AED", "numeric"], ["agreement", "Agreement", "Link to the file", "url"], ["kind", "Type", "Cafe, clinic…"], ["area", "Area", "Dubai…"], ["link", "Map or site", "https://", "url"], ["source", "Came from", "Referral, website…"]];
Object.assign(PI, { board: '<rect x="4" y="5" width="4.600" height="14" rx="1.500"/><rect x="9.700" y="5" width="4.600" height="9" rx="1.500"/><rect x="15.400" y="5" width="4.600" height="11.500" rx="1.500"/>',
  call: '<path d="M8.200 4.500H5.500a1.500 1.500 0 0 0-1.500 1.600C4.600 13.500 10.500 19.400 17.900 20a1.500 1.500 0 0 0 1.600-1.500v-2.700l-4-1.600-1.700 2a12 12 0 0 1-6-6l2-1.700z"/>',
  coin: '<rect x="3.500" y="6.500" width="17" height="11" rx="2.500"/><circle cx="12" cy="12" r="2.300"/>' });
const hasPipe = name => (proj(name).views || []).includes("pipeline");
const leadsIn = name => (S.leads || []).filter(l => l.project === name && !l.archived);
const lead = id => (S.leads || []).find(l => l.id === +id);
const byFollow = (a, b) => (a.follow || "9999").localeCompare(b.follow || "9999") || a.name.localeCompare(b.name);
const followNow = l => !!l.follow && l.follow <= addDays(0) && l.stage !== "rejected";
const leadDay = d => d === addDays(0) ? "Today" : d === addDays(1) ? "Tomorrow" : short(d);
const aed = v => v ? `AED ${Number(v).toLocaleString("en-US")}` : "";
const sdot = s => `<i class="sd s-${s}"></i>`;

// ---------- the page ----------
function pipeView(name) {
  const all = leadsIn(name).sort(byFollow), at = s => all.filter(l => l.stage === s), lay = PHONE.matches ? "list" : S.plv;
  if (!all.length) return `<div class="empty"><b>No businesses yet</b><span>Tap + to add one, or ask Claude to.</span></div>`;
  const day = l => l.follow && l.stage !== "rejected" ? `<span class="due ${l.follow < addDays(0) ? "late" : ""}">${leadDay(l.follow)}</span>` : "";
  const tools = PHONE.matches ? "" : `<div class="ptools"><div class="lays">${[["list", "List"], ["board", "Board"]].map(([k, w]) => `<button class="${lay === k ? "on" : ""}" data-ld="lay" data-k="${k}">${w}</button>`).join("")}</div>${viewBtn("plv")}</div>`;
  if (lay === "board") return tools + `<div class="board ldb">${Object.keys(STAGE).map(s => `<section data-stage="${s}"><h3>${STAGE[s]} <span>${at(s).length}</span></h3>${at(s).map(l => `<button class="mini ${s === "rejected" ? "done" : ""}" draggable="true" data-ld="open" data-id="${l.id}"><b>${esc(l.name)}</b>${day(l)}</button>`).join("")}</section>`).join("")}</div>`;
  const line = (l, st) => `<div class="task ldr" role="button" tabindex="0" data-ld="open" data-id="${l.id}"><div class="body"><div class="t"><span class="tt">${esc(l.name)}</span></div></div>${PHONE.matches
    ? day(l) || `<span class="by">${esc(l.contact)}</span>` : `<span class="by">${st ? STAGE[l.stage] : esc(l.contact)}</span><span class="by val">${aed(l.value)}</span><span class="by day">${day(l)}</span>${leadQuick(l)}`}</div>`;
  const list = (l, st) => `<div class="list">${l.map(x => line(x, st)).join("")}</div>`;
  const sec = (k, label, l, cls = "", st) => l.length ? sect("pipe:" + k, label, l, () => list(l, st), cls) : "";
  const no = at("rejected");
  return tools + `<div class="ldlist">${sec("follow", "Follow up", all.filter(followNow), "late", true)}${["contact", "contacted", "agreement", "active"].map(s => sec(s, STAGE[s], at(s).filter(l => !followNow(l)))).join("")}${
    !PHONE.matches ? sec("rejected", "Rejected", no) : no.length ? `<button class="dfold lf" data-ld="no" aria-expanded="${!!S.showNo}">Rejected <span class="n">${no.length}</span><i>${S.showNo ? "Hide" : "Show"}</i></button>${S.showNo ? list(no) : ""}` : ""}</div>`;
}
// Quick actions, the same from a swipe, a button under the mouse and a right-click: "done" = the next stage, "tmr" = follow up tomorrow
const nextWord = l => NEXT_STAGE[l.stage] ? STAGE[NEXT_STAGE[l.stage]] : "";
const leadQuick = l => `<div class="rq">${nextWord(l) ? `<button data-ld="next" data-id="${l.id}" tabindex="-1">${nextWord(l)}</button>` : ""}${l.stage === "rejected" ? "" : `<button data-ld="tmr" data-id="${l.id}" tabindex="-1">Follow up tomorrow</button>`}</div>`;
const leadSwipe = (id, kind) => { const l = lead(id) || {}, v = stepTab(); return v ? stepSwipe(l, v, kind) : kind === "done" ? nextWord(l) : l.stage === "rejected" ? "" : "Follow up tomorrow"; };
function leadAct(id, kind) {
  const l = lead(id), v = stepTab(); if (!l || !leadSwipe(id, kind)) return; if (v) return stepAct(l, v, kind); if (navigator.vibrate) navigator.vibrate(12);
  if (kind === "done") moveLead(id, NEXT_STAGE[l.stage]); else setFollow(id, addDays(1));
}

// ---------- 1 open business ----------
const waNumber = s => { let n = String(s || "").replace(/\D/g, "").replace(/^00/, ""); if (/^0?5\d{8}$/.test(n)) n = "971" + n.replace(/^0/, ""); return /^971(?!5)|^0/.test(n) || n.length < 10 ? "" : n; }; // a UAE landline has no WhatsApp
const telLink = l => `tel:${l.phone.replace(/[^\d+]/g, "")}`;
const isMap = url => /google\.[a-z.]+\/maps|maps\.app\.goo\.gl/.test(url);
const leadOpen = () => !!(S.leadNew || (S.lead && lead(S.lead)));
const LD = { sheet: "" }; // over the open business: "" (nothing), "notes", "about" or "cal"
const talk = l => typeof talkBox === "function" ? talkBox("lead", l.id) : ""; // comments: talk.js
const leadHist = l => (l.history || []).slice(-20).reverse().map(h => `<div><p>${esc(h.text)}</p><small>${esc(h.by)} · ${ago(h.at)}</small></div>`).join("");
const leadFields = l => LEADF.map(([k, label, hint, mode]) => `<label class="ldf"><span>${label}</span><input id="lf-${k}" data-lf="${k}" value="${esc(k === "value" ? aed(l.value) : l[k] || "")}" placeholder="${esc(hint)}" ${mode ? `inputmode="${mode}"` : ""} autocomplete="off" maxlength="${/^(link|agreement)$/.test(k) ? 500 : 120}"></label>`).join("") +
  `<div class="ldf"><span>Came in</span><b>${prettyDue(l.received || l.created.slice(0, 10))}</b></div><div class="ldf"><span>Last contact</span><b>${l.last ? prettyDue(l.last) : "None yet"}</b></div>`;
// Every open business has the same parts in the same places. Each part can be drawn again by itself, so typing is never interrupted
const LPART = {
  "#ld-card": l => { const due = followNow(l), day = l.follow === addDays(0) ? "Follow up today" : `Follow up was due ${prettyDue(l.follow)}`;
    return `<div class="oask ${due ? "" : "none"}" data-ld="notes" role="button" tabindex="0"><small>${due ? day : "Notes"}</small>${l.link ? `<a class="plink" href="${esc(l.link)}" target="_blank" rel="noopener">${isMap(l.link) ? "Map" : "Website"}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16L16.5 7.5M9.5 7h7.5v7.5"/></svg></a>` : ""}<p>${esc(l.notes) || "Add what was said, and what they want."}</p></div>`; },
  "#ld-who": l => `<div class="snext"><div class="snr"><button class="snt" data-ld="about"><small>Contact</small><b>${esc(l.contact || l.phone || l.email || "Add a contact")}</b></button>${l.phone ? `<a class="sno" href="${esc(telLink(l))}" aria-label="Call">${pi("call")}</a>` : ""}</div></div>`,
  "#ld-main": l => { const wa = waNumber(l.phone), main = wa ? `<a class="omain" href="https://wa.me/${wa}" target="_blank" rel="noopener">${pi("chat")}WhatsApp</a>` : l.phone ? `<a class="omain" href="${esc(telLink(l))}">${pi("call")}Call</a>` : `<button class="omain" data-ld="about" data-k="phone">Add a phone</button>`;
    return `<div class="oyes">${main}${l.last === addDays(0) ? `<button class="osec" data-ld="notes">Add a note</button>` : `<button class="osec" data-ld="today">Contacted today</button>`}</div>`; },
  "#ld-set": l => { const late = l.follow && l.follow < addDays(0) && l.stage !== "rejected", day = l.follow ? leadDay(l.follow) : "";
    if (PHONE.matches) { const n = typeof talkCount === "function" ? talkCount("lead", l.id) : 0, c = typeof talkBox === "function"; return `<div class="o4b" style="grid-template-columns:repeat(${c ? 5 : 4},1fr)"><button data-ld="stage" aria-label="Stage: ${STAGE[l.stage]}">${sdot(l.stage)}<span>${STAGE[l.stage]}</span></button><button class="${late ? "high" : ""}" data-ld="date" aria-label="Follow up: ${day || "no date"}">${pi("cal")}<span>${day || "Date"}</span></button><button data-ld="about" data-k="value">${pi("coin")}<span>${l.value ? Number(l.value).toLocaleString("en-US") : "Value"}</span></button>${c ? `<button data-ld="talk">${pi("text")}<span>Comments${n ? ` ${n}` : ""}</span></button>` : ""}<button data-ld="more">${pi("more")}<span>More</span></button></div>`; }
    return lFact("Stage", `${sdot(l.stage)}<b>${STAGE[l.stage]}</b>`, 'data-ld="stage"', null, true) + lFact("Follow up", `<b>${l.follow ? prettyDue(l.follow) : "No date"}</b>`, 'data-ld="date"', null, true, late ? "late" : "") + lFact("Contact", `<b>${esc(l.contact) || "None yet"}</b>`, 'data-ld="edit" data-k="contact"', null, true) + lFact("Value", `<b>${aed(l.value) || "None yet"}</b>`, 'data-ld="edit" data-k="value"', null, true); },
  "#ld-hist": l => `<div class="ldh">${leadHist(l)}</div>`,
};
const lpart = (id, l, cls = "") => `<div id="${id}" class="${cls}">${LPART["#" + id](l)}</div>`;
function leadOver(l) {
  if (!LD.sheet) return "";
  if (LD.sheet === "cal") { S.cal = S.leadCal; return `<div class="dpick calp" data-ld="shut"><div class="dsheet" role="dialog" aria-label="Pick a date">${calendar(l.follow, d => `data-ld="follow" data-k="${d}"`).replace(/data-cal="/g, 'data-ld="cal" data-k="')}</div></div>`; }
  const name = { notes: "Notes", about: "About this business", talk: "Comments" }[LD.sheet];
  const body = LD.sheet === "notes" ? `<textarea class="in ldnotes" id="lf-notes" data-lf="notes" maxlength="6000" aria-label="Notes" placeholder="What was said, and what they want">${esc(l.notes)}</textarea>`
    : LD.sheet === "talk" ? talk(l) : `${PHONE.matches ? `<div class="ogrp ldgrp">${leadFields(l)}</div>` : ""}<div class="ogrp otext ldhs"><small>History</small>${lpart("ld-hist", l)}</div>`;
  return `<div class="dpick${LD.anim ? "" : " still"}" data-ld="shut"><div class="dsheet abt ${LD.sheet === "notes" ? "nts" : ""}" role="dialog" aria-label="${name}"><div class="shh"><b>${name}</b><button class="ox" data-ld="shutx" aria-label="Close">${pi("x")}</button></div><div class="shb">${body}</div></div></div>`;
}
function leadSheet(wrap) {
  if (S.leadNew) {
    const n = S.leadNew, f = (k, label, hint, mode) => `<label class="ldf"><span>${label}</span><input id="ln-${k}" data-ln="${k}" value="${esc(n[k])}" placeholder="${esc(hint)}" ${mode ? `inputmode="${mode}"` : ""} autocomplete="off" maxlength="120"></label>`;
    return wrap("New business", `<form id="lnew">${f("name", "Name", "Restaurant, shop…")}${LEADF.slice(0, 2).map(x => f(...x)).join("")}</form>`, `<div class="whogo"><button class="btn" form="lnew">Add</button></div>`);
  }
  if (S.leadAs) return stepSheet(); // steps.js
  const l = lead(S.lead), fresh = LD.fresh ? " fresh opening" : "", title = `<textarea class="ttl" id="lf-name" data-lf="name" rows="1" maxlength="120" aria-label="Name" enterkeyhint="done">${esc(l.name)}</textarea>`, x = `<button class="ox" data-tm="shutx" aria-label="Close">${pi("x")}</button>`;
  if (PHONE.matches) return `<div class="veil op" data-tm="shut"><div class="stack"><section class="panel bare opn ldo${fresh}" role="dialog" aria-label="${esc(l.name)}"><div class="ohead"><span class="oq">${[l.kind, l.area].filter(Boolean).map(esc).join(", ")}</span>${x}</div>
    <div class="pleft obody"><p class="oproj"><span>${esc(l.project)}</span></p>${title}${lpart("ld-card", l)}${lpart("ld-who", l)}</div>
    <div class="ofoot">${lpart("ld-main", l)}${lpart("ld-set", l)}</div>${leadOver(l)}</section></div></div>`;
  const words = talk(l);
  return `<div class="veil lp" data-tm="shut"><div class="stack"><section class="panel bare ldo${fresh}" role="dialog" aria-label="${esc(l.name)}"><div class="psplit"><div class="lleft"><p class="lproj"><span>${esc(l.project)}</span></p>${title}${lpart("ld-set", l, "lfacts")}
    <div class="pleft">${lpart("ld-card", l)}<div class="ogrp ldgrp">${leadFields(l)}</div></div>
    <div class="lfoot">${lpart("ld-main", l)}<button class="lmo" data-ld="more" aria-haspopup="menu" aria-label="More" title="More">${pi("more")}</button></div>${leadOver(l)}</div>
    <div class="pright"><div class="lchead"><b>${words ? "Comments" : "History"}</b>${x}</div><div class="pchat">${words || lpart("ld-hist", l)}</div></div></div></section></div></div>`;
}
const LSCROLL = ".ldo .pleft,.ldo .slist,.ldo .shb,.ldo .pchat";
function drawLead() { const y = [...document.querySelectorAll(LSCROLL)].map(e => [e.className, e.scrollTop]); render(); y.forEach(([c, t]) => { const e = [...document.querySelectorAll(LSCROLL)].find(x => x.className === c); if (e) e.scrollTop = t; }); fitLead(); }
function fitLead() { const t = $("#lf-name"); if (!t) return; if (PHONE.matches) return fitTask(); t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }
function leadShow(sheet, focus) { LD.sheet = sheet; LD.anim = !!sheet; drawLead(); LD.anim = false; const i = focus && $(focus); if (i) { i.focus(); if (i.tagName === "INPUT") i.select(); } }
// quiet: you are still typing in the open business, so only the parts around the box are drawn again
async function updateLead(id, patch, msg, quiet) {
  const l = lead(id); if (!l) return; const old = { ...l }, back = Object.fromEntries(Object.keys(patch).map(k => [k, old[k] ?? ""]));
  const draw = () => { if (!quiet || S.lead !== id || !$(".ldo")) return drawLead(); const x = lead(id); for (const k in LPART) { const e = $(k); if (e && !e.contains(document.activeElement)) e.innerHTML = LPART[k](x); } fitLead(); };
  Object.assign(l, patch); draw();
  try { putLead(await api(`leads/${id}`, "PATCH", patch)); } catch (e) { Object.assign(lead(id) || l, old); drawLead(); return; }
  draw(); if (msg) toast(msg, () => updateLead(id, back));
}
function putLead(l) { const i = S.leads.findIndex(x => x.id === l.id); if (i < 0) S.leads.push(l); else S.leads[i] = l; }
const moveLead = (id, stage) => lead(id).stage !== stage && updateLead(id, { stage }, `${lead(id).name}: ${STAGE[stage]}${stage === "active" ? viewsOn(lead(id).project).map(v => `, now in ${v.name}`).join("") : ""}`);
const setFollow = (id, d) => lead(id).follow !== d && updateLead(id, { follow: d }, d ? `Follow up ${prettyDue(d)}` : "No follow-up date");
async function removeLead(l) {
  const again = () => { S.lastSig = null; return load(); };
  closeLead(); S.leads = S.leads.filter(x => x.id !== l.id); render();
  try { await api(`leads/${l.id}`, "PATCH", { archived: true }); } catch (e) { return again(); }
  await again(); toast(`${l.name} moved to the Trash`, async () => { putLead(await api(`leads/${l.id}`, "PATCH", { archived: false })); render(); again(); });
}
function openLead(id) { S.lead = id; S.leadAs = (stepTab() || {}).key || ""; S.stepSel = ""; S.leadCal = LD.sheet = ""; LD.fresh = true; render(); LD.fresh = false; fitLead(); if (S.leadAs) seeSel(); }
function closeLead() { const a = document.activeElement; if (a && a.dataset && a.dataset.lf) a.blur(); S.lead = 0; S.leadAs = ""; S.leadNew = null; S.leadCal = LD.sheet = ""; } // leaving a box saves it
async function setPipe(name, on, msg) {
  const r = await api(`projects/${encodeURIComponent(name)}/view`, "POST", { view: "pipeline", on });
  S.projects = S.projects.map(p => p.name === r.project ? { ...p, views: r.views } : p);
  S.ptab = on ? "pipe" : "tasks"; remember(); S.anim = "list"; await load(); render(); if (msg) toast(msg, () => setPipe(name, !on));
}
const askTab = (tab, name, run) => major(`Remove the ${tab} tab?`, "Remove", run, `${colleagues(name).length ? `It goes away for everyone in ${name}. ` : ""}Nothing in it is lost. Add it again with + and New view.`);
function newLead() { S.leadNew = { name: "", contact: "", phone: "" }; render(); const i = $("#ln-name"); if (i) i.focus(); }
// The first thing + offers, and what the N key opens: it follows the page and the tab you are on
function newHere() {
  if (!S.view.startsWith("p:") || S.plan) return openAdd(); const name = S.view.slice(2), tab = tabOf(name);
  return tab === "q" ? newQuestion(name) : tab === "pipe" ? newLead() : tab === "tasks" ? openAdd() : pickClient(name, stepTab());
}
const stageItems = l => Object.entries(STAGE).map(([k, w]) => [k === l.stage ? "check" : "", w, () => moveLead(l.id, k)]);
const dayItems = l => [...[["Today", addDays(0)], ["Tomorrow", addDays(1)], ["Next week", nextDow(1, 1)]].map(([w, d]) => [d === l.follow ? "check" : "", w, () => setFollow(l.id, d), short(d)]),
  ["cal", "Custom…", () => { if (S.lead !== l.id) openLead(l.id); S.leadCal = calMonth(l.follow); leadShow("cal"); }], ...(l.follow ? [["x", "No date", () => setFollow(l.id, "")]] : [])];

document.addEventListener("click", async e => {
  const el = e.target.closest("[data-ld]"); if (!el || swiped || e.target.closest("a")) return;
  const d = el.dataset, k = d.ld, id = +d.id, name = S.view.slice(2), l = lead(S.lead), r = el.getBoundingClientRect();
  if (k === "shut" && e.target !== el) return; e.stopImmediatePropagation();
  if (k === "plus") {
    const tab = tabOf(name), own = stepTab(), lead1 = leadOf(name) === ME_NAME, on = hasPipe(name);
    const off = own ? () => askTab(own.name, name, () => setCustom(name, own, false)) : () => askTab("Sales pipeline", name, () => setPipe(name, false, "Tab removed. Its businesses are kept."));
    const drop = tab !== "tasks" && tab !== "q" && lead1 ? [["x", "Remove this tab", off]] : [], first = tab === "tasks" || tab === "q" ? [] : [["person", own ? "Add a client" : "New business", newHere]];
    if (!PHONE.matches && (tab === "q" || (first.length && !drop.length))) return newHere(); // only 1 thing to offer, so no menu
    if (!PHONE.matches && first.length) return popMenu({ left: r.right - 190, top: r.top, bottom: r.bottom + 4 }, [...first, ...drop], "Add");
    return popMenu({ left: r.right - 190, top: r.top, bottom: r.bottom + 4 }, [...(own ? [] : first), ["check", "New task", openAdd], ["board", "New view", () =>
      ask("New view", [{ label: "Sales pipeline", sub: on ? "Already a tab" : "Clients by stage", on, run: () => { if (!on) return setPipe(name, true, "Sales pipeline added"); S.ptab = "pipe"; remember(); render(); } }, ...customOf(name).map(v => ({ label: v.name, sub: viewOn(name, v) ? "Already a tab" : "The steps of each active client", on: viewOn(name, v), run: () => { if (!viewOn(name, v)) return setCustom(name, v, true); S.ptab = "v:" + v.key; remember(); render(); } }))])], ...drop], "Add");
  }
  if (k === "open") return openLead(id);
  if (k === "next") return leadAct(id, "done");
  if (k === "tmr") return leadAct(id, "tmr");
  if (k === "no") { S.showNo = !S.showNo; return render(); }
  if (k === "lay") { S.plv = d.k; remember(); return render(); }
  if (!l) return;
  if (k === "stage") return popMenu(r, stageItems(l), "Stage");
  if (k === "date") return popMenu(r, dayItems(l), "Follow up");
  if (k === "cal") { S.leadCal = d.k; return leadShow(d.k ? "cal" : ""); }
  if (k === "follow") { LD.sheet = S.leadCal = ""; drawLead(); return setFollow(l.id, d.k); }
  if (k === "today") return updateLead(l.id, { last: addDays(0), ...(l.stage === "contact" ? { stage: "contacted" } : {}), ...(followNow(l) ? { follow: "" } : {}) }, "Contacted today");
  if (k === "shut" || k === "shutx") { const a = document.activeElement; if (a && a.dataset.lf) a.blur(); return leadShow(""); }
  if (k === "notes") return leadShow("notes", "#lf-notes");
  if (k === "edit" || (k === "about" && !PHONE.matches && d.k)) { const i = $(`#lf-${d.k}`); i.focus(); return i.select(); }
  if (k === "about" || k === "talk") return leadShow(k, d.k && `#lf-${d.k}`);
  if (k === "more") { const go = url => () => window.open(url, "_blank", "noopener"); return popMenu({ left: r.right - 230, top: r.top, bottom: r.bottom }, [...(PHONE.matches || talk(l) ? [["text", PHONE.matches ? "About this business" : "History", () => leadShow("about")]] : []), ...(l.phone ? [["call", "Call", () => { location.href = telLink(l); }]] : []), ...(l.email ? [["pen", "Email", () => { location.href = `mailto:${l.email}`; }]] : []), ...(l.agreement ? [["go", "Open the agreement", go(l.agreement)]] : []), ["bin", "Remove", () => askTrash(l.name, l.project, () => removeLead(l))]], "More"); }
});
// A right-click on a row or a card
document.addEventListener("contextmenu", e => {
  const el = e.target.closest(".main [data-ld=open]"), l = el && lead(el.dataset.id); if (!l || PHONE.matches || e.pointerType === "touch") return;
  e.preventDefault(); const at = { left: e.clientX, top: e.clientY, bottom: e.clientY }, v = stepTab();
  if (v) return popMenu(at, [["text", "Open", () => openLead(l.id)], ...(stepSwipe(l, v, "done") ? [["check", `${nextStep(l, v).t} is done`, () => stepAct(l, v, "done")]] : []), ["clock", onHold(l, v) ? "Take off hold" : "Put on hold", () => setHold(l, v, !onHold(l, v))]], l.name);
  popMenu(at, [["text", "Open", () => openLead(l.id)], ["go", "Stage", () => popMenu(at, stageItems(l), "Stage")], ["cal", "Follow up", () => popMenu(at, dayItems(l), "Follow up")], ["bin", "Remove", () => askTrash(l.name, l.project, () => removeLead(l))]], l.name);
});
document.addEventListener("input", e => { const k = e.target.dataset && e.target.dataset.ln; if (k && S.leadNew) S.leadNew[k] = e.target.value; if (e.target.id === "lf-name") fitLead(); });
document.addEventListener("change", e => {
  const k = e.target.dataset && e.target.dataset.lf, l = k && lead(S.lead); if (!l) return;
  let v = e.target.value.trim();
  if (k === "value") { v = v.replace(/[^\d.]/g, ""); v = v && +v ? Math.round(+v) : ""; e.target.value = aed(v); }
  if ((k === "link" || k === "agreement") && v) v = (/^https?:/i.test(v) ? v : "https://" + v).replace(/^http:/i, "https:");
  if (v === (l[k] || "")) return;
  if (k === "name" && !v) { e.target.value = l.name; return fitLead(); }
  updateLead(l.id, { [k]: v }, "Saved", true);
});
document.addEventListener("submit", async e => {
  if (e.target.id !== "lnew") return; e.preventDefault(); e.stopImmediatePropagation();
  const n = S.leadNew, name = n.name.trim(), b = $(".whogo .btn"); if (!name) return $("#ln-name").focus(); if (b.disabled) return;
  b.disabled = true; let l; try { l = await api("leads", "POST", { ...n, name, project: S.view.slice(2) }); } catch (x) { b.disabled = false; return; } // your words stay in the boxes
  putLead(l); S.leadNew = null; render(); toast(`${l.name} added`, () => updateLead(l.id, { archived: true }));
});
document.addEventListener("keydown", e => {
  const el = e.target;
  if (e.key === "Enter" && !e.shiftKey && el.dataset && el.dataset.lf && el.id !== "lf-notes") { e.preventDefault(); return el.blur(); }
  if ((e.key === "Enter" || e.key === " ") && el.matches && el.matches("div[data-ld]")) { e.preventDefault(); return el.click(); }
  if (e.key === "Escape" && !S.ask && leadOpen() && !document.querySelector(".popv")) { e.stopImmediatePropagation(); if (LD.sheet) { if (el.dataset && el.dataset.lf) el.blur(); S.leadCal = ""; return leadShow(""); } closeLead(); render(); }
}, true);
let leadDrag = 0;
document.addEventListener("dragstart", e => { const m = e.target.closest && e.target.closest(".ldb .mini"); if (!m) return; leadDrag = +m.dataset.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", m.dataset.id); m.classList.add("drag"); });
document.addEventListener("dragend", () => { leadDrag = 0; });
document.addEventListener("dragover", e => { const z = leadDrag && e.target.closest("[data-stage]"); if (!z) return; e.preventDefault(); if (!z.classList.contains("over")) { clearOver(); z.classList.add("over"); } });
document.addEventListener("drop", e => { const z = leadDrag && e.target.closest("[data-stage]"); if (!z) return; e.preventDefault(); const id = leadDrag; leadDrag = 0; clearOver(); if (lead(id)) moveLead(id, z.dataset.stage); });
