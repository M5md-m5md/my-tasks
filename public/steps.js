"use strict";
// A view of a project that shows each active client with the same list of steps, such as Onboarding. It shows as a tab next to the Sales pipeline.
// The project itself keeps its steps (`custom`: name, and per step: name, part, who, when it is done, how), so another project can have other steps with no new code.
// The clients are the businesses at Active in the Sales pipeline: one that moves there shows up here by itself. A client keeps only what differs: done, who, day, on hold (`runs`).
// An open client uses the frame of an open business (pipeline.js) and so of an open task. Loaded after pipeline.js.
const customOf = name => proj(name).custom || [];
const viewOn = (name, v) => (proj(name).views || []).includes(v.key);
const viewsOn = name => customOf(name).filter(v => viewOn(name, v));
const stepTab = () => S.view.startsWith("p:") && S.ptab.startsWith("v:") ? viewsOn(S.view.slice(2)).find(v => "v:" + v.key === S.ptab) || null : null;
const runOf = (l, v) => (l.runs || {})[v.key] || {};
const stepsOf = (l, v) => v.steps.map(s => ({ ...s, ...((runOf(l, v).steps || {})[s.id] || {}) }));
const nextStep = (l, v) => stepsOf(l, v).find(s => !s.done);
const onHold = (l, v) => !!runOf(l, v).hold;
const clientsIn = (name, v) => leadsIn(name).filter(l => l.stage === "active");
const openClients = (name, v) => clientsIn(name, v).filter(l => !onHold(l, v) && nextStep(l, v));
const doneCount = (l, v) => `${stepsOf(l, v).filter(s => s.done).length} of ${v.steps.length}`;
const stepLate = s => !!s && !s.done && !!s.due && s.due < addDays(0);
const stepMine = s => (s.who || "").split(/,\s*/).includes(ME_NAME);
const whoShort = s => { const n = (s.who || "").split(/,\s*/).filter(Boolean); return n.length ? shortName(n[0]) + (n.length > 1 ? ` +${n.length - 1}` : "") : ""; };

// ---------- the page: late clients first, then by the part they are in ----------
function stepView(name, v) {
  const all = clientsIn(name, v).map(l => ({ l, s: nextStep(l, v) })).sort((a, b) => ((a.s || {}).due || "9999").localeCompare((b.s || {}).due || "9999") || a.l.name.localeCompare(b.l.name));
  if (!all.length) return `<div class="empty"><b>No clients yet</b><span>A business shows up here when it moves to Active in the Sales pipeline.</span></div>`;
  const live = all.filter(x => x.s && !onHold(x.l, v)), held = all.filter(x => x.s && onHold(x.l, v)), fin = all.filter(x => !x.s), parts = [...new Set(v.steps.map(s => s.part))];
  const day = s => s && s.due ? `<span class="due ${stepLate(s) ? "late" : ""}">${leadDay(s.due)}</span>` : "";
  const line = ({ l, s }) => `<div class="task ldr" role="button" tabindex="0" data-ld="open" data-id="${l.id}"><div class="body"><div class="t"><span class="tt">${esc(l.name)}</span></div></div>${PHONE.matches
    ? `<span class="by">${s ? esc(s.t) : ""}</span>${stepLate(s) && !onHold(l, v) ? day(s) : ""}` : `<span class="by">${s ? esc(s.t) : ""}</span><span class="by wh">${s ? esc(whoShort(s)) : ""}</span><span class="by cnt">${doneCount(l, v)}</span><span class="by day">${onHold(l, v) ? "" : day(s)}</span>${s && !onHold(l, v) ? `<div class="rq"><button data-ld="next" data-id="${l.id}" tabindex="-1">Mark done</button><button data-ld="tmr" data-id="${l.id}" tabindex="-1">Tomorrow</button></div>` : ""}`}</div>`;
  const list = x => `<div class="list">${x.map(line).join("")}</div>`, sec = (k, label, x, cls = "") => x.length ? sect(`${v.key}:${k}`, esc(label), x, () => list(x), cls) : "";
  const fold = (k, label, x) => !PHONE.matches ? sec(k === "showHeld" ? "hold" : "finished", label, x) : x.length ? `<button class="dfold lf" data-st="fold" data-k="${k}" aria-expanded="${!!S[k]}">${label} <span class="n">${x.length}</span><i>${S[k] ? "Hide" : "Show"}</i></button>${S[k] ? list(x) : ""}` : "";
  return `<div class="ldlist stlist">${sec("late", "Late", live.filter(x => stepLate(x.s)), "late")}${parts.map(p => sec("part " + p, p, live.filter(x => x.s.part === p && !stepLate(x.s)))).join("")}${fold("showHeld", "On hold", held)}${fold("showFin", "Finished", fin)}</div>`;
}
// The same quick actions as on every row: 1 = the next step is done, 2 = its day becomes tomorrow
const stepSwipe = (l, v, kind) => !nextStep(l, v) || onHold(l, v) ? "" : kind === "done" ? `✓ ${nextStep(l, v).t}` : "Tomorrow";
function stepAct(l, v, kind) { const s = stepSwipe(l, v, kind) && nextStep(l, v); if (!s) return; if (navigator.vibrate) navigator.vibrate(12); if (kind === "done") tickStep(l, v, s); else setStep(l, v, s, { due: addDays(1) }, `${s.t}: tomorrow`); }

// Nobody types a new client here. The clients are the Active businesses of the Sales pipeline, so + lets you pick one of those, or takes you to the pipeline
function pickClient(name, v) {
  const l = clientsIn(name, v).sort((a, b) => a.name.localeCompare(b.name));
  ask(`${v.name}: pick a client`, l.map(x => ({ label: x.name, sub: onHold(x, v) ? "On hold" : nextStep(x, v) ? `${doneCount(x, v)} done` : "Finished", run: () => openLead(x.id) })));
  Object.assign(S.ask, { note: `${l.length ? "These are the Active businesses in your Sales pipeline. They are all here already." : "No business is Active yet."} To add another one, move it to Active in the Sales pipeline.`, foot: ["Open the Sales pipeline", () => { S.ptab = "pipe"; remember(); S.anim = "list"; render(); }] });
  render(); if (!PHONE.matches) focusSheet();
}

// ---------- 1 open client ----------
const viewNow = l => l && customOf(l.project).find(v => v.key === S.leadAs);
const stepNow = (l, v) => stepsOf(l, v).find(s => s.id === S.stepSel) || nextStep(l, v) || stepsOf(l, v)[v.steps.length - 1];
function stepCard(l, v, s) {
  const word = s.done ? `${s.t}, done${s.at ? " " + ago(s.at) : ""}` : stepLate(s) ? `${s.t}, late` : s.t;
  return `<div class="oask ${!s.done && !onHold(l, v) && (stepLate(s) || stepMine(s)) ? "" : "none"}" data-st="how" role="button" tabindex="0"><small>${esc(word)}</small><button class="plink" data-st="how">Details</button><p>${esc(s.when) || "Tap to see how it is done."}</p></div>`;
}
function stepList(l, v, s) {
  let part = ""; const off = onHold(l, v) ? "disabled" : "";
  return stepsOf(l, v).map(x => `${x.part !== part ? `<h4>${esc(part = x.part)}</h4>` : ""}<div class="stl ${x.done ? "on" : ""} ${x.id === s.id ? "sel" : ""}"><button data-st="tick" data-k="${x.id}" aria-label="${esc(x.t)}: ${x.done ? "done" : "not done"}" ${off}><span class="cbx ${x.done ? "on" : ""}"></span></button><button data-st="pick" data-k="${x.id}"><b>${esc(x.t)}</b><span class="${stepLate(x) ? "late" : ""}">${stepLate(x) ? leadDay(x.due) : esc(whoShort(x))}</span></button></div>`).join("");
}
function stepMain(l, v, s) {
  const wa = waNumber(l.phone), call = wa ? `<a class="osec" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : l.phone ? `<a class="osec" href="${esc(telLink(l))}">Call</a>` : "";
  const main = onHold(l, v) ? `<button class="omain" data-st="hold">Take off hold</button>` : s.done ? `<button class="omain soft" data-st="tick" data-k="${s.id}">Not done yet</button>` : `<button class="omain" data-st="tick" data-k="${s.id}">${pi("check")}Mark done</button>`;
  return call ? `<div class="oyes">${main}${call}</div>` : main;
}
function stepOver(l, v, s) {
  if (!LD.sheet) return "";
  if (LD.sheet === "cal") { S.cal = S.leadCal; return `<div class="dpick calp" data-st="shut"><div class="dsheet" role="dialog" aria-label="Pick a date">${calendar(s.due || "", d => `data-st="day" data-k="${d}"`).replace(/data-cal="/g, 'data-st="cal" data-k="')}</div></div>`; }
  const part = (n, t) => t ? `<div><small>${n}</small><p>${linkify(esc(t))}</p></div>` : "", talks = LD.sheet === "talk";
  const body = talks ? talk(l) : `<div class="ogrp otext">${part("What to do", s.how)}${part("Done when", s.when)}${part("Who", s.who || "Nobody yet")}${s.done ? part("Finished", `${s.by || ""} · ${s.at ? ago(s.at) : ""}`) : ""}</div>`;
  return `<div class="dpick${LD.anim ? "" : " still"}" data-st="shut"><div class="dsheet abt" role="dialog" aria-label="${esc(s.t)}"><div class="shh"><b>${talks ? "Comments" : esc(s.t)}</b><button class="ox" data-st="shutx" aria-label="Close">${pi("x")}</button></div><div class="shb">${body}</div></div></div>`;
}
function stepSheet() {
  const l = lead(S.lead), v = viewNow(l), s = stepNow(l, v), fresh = LD.fresh ? " fresh opening" : "", late = stepLate(s), day = s.due ? leadDay(s.due) : "", x = `<button class="ox" data-tm="shutx" aria-label="Close">${pi("x")}</button>`;
  const title = `<textarea class="ttl" id="lf-name" rows="1" readonly aria-label="Client">${esc(l.name)}</textarea>`, state = onHold(l, v) ? "On hold" : `${doneCount(l, v)} done`;
  if (PHONE.matches) { const n = talkCount("lead", l.id), who = (s.who || "").split(/,\s*/).filter(Boolean);
    return `<div class="veil op" data-tm="shut"><div class="stack"><section class="panel bare opn ldo sto${fresh}" role="dialog" aria-label="${esc(l.name)}"><div class="ohead"><span class="oq">${state}</span>${x}</div>
    <div class="pleft obody sopen"><p class="oproj"><span>${esc(v.name)}</span></p>${title}${stepCard(l, v, s)}<div class="snext on"><div class="slist">${stepList(l, v, s)}</div></div></div>
    <div class="ofoot">${stepMain(l, v, s)}<div class="o4b" style="grid-template-columns:repeat(4,1fr)"><button class="${who.length ? "owned" : ""}" data-st="who" aria-label="Who: ${esc(s.who) || "nobody yet"}">${who.length ? face(who[0], "s") : pi("person")}<span>${esc(whoShort(s)) || "Give"}</span></button><button class="${late ? "high" : ""}" data-st="date" aria-label="Date: ${day || "none"}">${pi("cal")}<span>${day || "Date"}</span></button><button data-st="talk">${pi("text")}<span>Comments${n ? ` ${n}` : ""}</span></button><button data-st="more">${pi("more")}<span>More</span></button></div></div>${stepOver(l, v, s)}</section></div></div>`; }
  return `<div class="veil lp" data-tm="shut"><div class="stack"><section class="panel bare ldo sto${fresh}" role="dialog" aria-label="${esc(l.name)}"><div class="psplit"><div class="lleft"><p class="lproj"><span>${esc(v.name)}</span></p>${title}<div class="lfacts">${lFact("Client", `<b>${onHold(l, v) ? "On hold" : "In progress"}</b>`, 'data-st="state"', null, true)}${lFact("Steps done", `<b>${doneCount(l, v)}</b>`, "", null, false)}${lFact("Who does this step", `<b>${esc(s.who) || "Nobody yet"}</b>`, 'data-st="who"', null, true)}${lFact("Date of this step", `<b>${s.due ? prettyDue(s.due) : "No date"}</b>`, 'data-st="date"', null, true, late ? "late" : "")}</div>
    ${stepCard(l, v, s)}<div class="pleft"><div class="ogrp stbox slist">${stepList(l, v, s)}</div></div>
    <div class="lfoot">${stepMain(l, v, s)}<button class="lmo" data-st="more" aria-haspopup="menu" aria-label="More" title="More">${pi("more")}</button></div>${stepOver(l, v, s)}</div>
    <div class="pright"><div class="lchead"><b>Comments</b>${x}</div><div class="pchat">${talk(l)}</div></div></div></section></div></div>`;
}
// The list stands at the step you are on, with the one before it still in sight
function seeSel() { const b = document.querySelector(PHONE.matches ? ".sto .slist" : ".sto .pleft"), e = b && b.querySelector(".stl.sel"); if (e) b.scrollTop += e.getBoundingClientRect().top - b.getBoundingClientRect().top - 60; }
async function saveRun(l, v, patch, msg, back) {
  const old = l.runs, r = JSON.parse(JSON.stringify(runOf(l, v))), { step, ...what } = patch; r.steps = r.steps || {};
  if (step) r.steps[step] = { ...r.steps[step], ...what, ...("done" in what ? { by: ME_NAME, at: new Date().toISOString() } : {}) }; else Object.assign(r, what);
  l.runs = { ...old, [v.key]: r }; drawLead();
  try { putLead(await api(`leads/${l.id}`, "PATCH", { view: v.key, ...patch })); } catch (e) { l.runs = old; return drawLead(); }
  drawLead(); if (msg) toast(msg, back);
}
const setStep = (l, v, s, what, msg) => { const was = Object.fromEntries(Object.keys(what).map(k => [k, s[k] ?? (k === "done" ? false : "")])); return saveRun(l, v, { step: s.id, ...what }, msg, () => saveRun(lead(l.id), v, { step: s.id, ...was })); };
function tickStep(l, v, s) {
  const last = !s.done && stepsOf(l, v).filter(x => !x.done).length === 1; S.stepSel = s.done ? s.id : "";
  const p = setStep(l, v, s, { done: !s.done }, s.done ? `${s.t}: not done yet` : last ? `${l.name} finished every step` : `${s.t} done`); if (S.lead && !s.done) seeSel(); return p;
}
const setHold = (l, v, on) => saveRun(l, v, { hold: on }, on ? `${l.name} is on hold` : `${l.name} is back`, () => saveRun(lead(l.id), v, { hold: !on }));
const stateItems = (l, v) => [["In progress", false], ["On hold", true]].map(([w, on]) => [onHold(l, v) === on ? "check" : "", w, () => onHold(l, v) !== on && setHold(l, v, on)]);
const stepDays = (l, v, s) => [...[["Today", addDays(0)], ["Tomorrow", addDays(1)], ["Next week", nextDow(1, 1)]].map(([w, d]) => [d === s.due ? "check" : "", w, () => setStep(l, v, s, { due: d }, `${s.t}: ${prettyDue(d)}`), short(d)]),
  ["cal", "Custom…", () => { S.leadCal = calMonth(s.due || ""); leadShow("cal"); }], ...(s.due ? [["x", "No date", () => setStep(l, v, s, { due: "" }, "No date")]] : [])];
const stepWho = (l, v, s) => [...new Set([...members(l.project), ...(s.who || "").split(/,\s*/).filter(Boolean)])].map(n => [n === s.who ? "check" : "", n === ME_NAME ? "Me" : n, () => n !== s.who && setStep(l, v, s, { who: n }, `${s.t}: ${n}`)]);
async function setCustom(name, v, on) {
  const r = await api(`projects/${encodeURIComponent(name)}/view`, "POST", { view: v.key, on }); S.projects = S.projects.map(p => p.name === r.project ? { ...p, views: r.views } : p);
  S.ptab = on ? "v:" + v.key : "tasks"; remember(); S.anim = "list"; render(); toast(on ? `${v.name} added` : "Tab removed. Nothing in it is lost.", () => setCustom(name, v, !on));
}

document.addEventListener("click", e => {
  const el = e.target.closest("[data-st]"); if (!el || swiped || e.target.closest("a")) return;
  const d = el.dataset, k = d.st; if (k === "shut" && e.target !== el) return; e.stopImmediatePropagation();
  if (k === "fold") { S[d.k] = !S[d.k]; return render(); }
  const l = lead(S.lead), v = viewNow(l); if (!v) return; const s = stepNow(l, v), r = el.getBoundingClientRect();
  if (k === "tick") return tickStep(l, v, stepsOf(l, v).find(x => x.id === d.k));
  if (k === "pick") { S.stepSel = d.k; return drawLead(); }
  if (k === "how" || k === "talk") return leadShow(k);
  if (k === "shut" || k === "shutx") { S.leadCal = ""; return leadShow(""); }
  if (k === "cal") { S.leadCal = d.k; return leadShow(d.k ? "cal" : ""); }
  if (k === "day") { LD.sheet = S.leadCal = ""; return setStep(l, v, s, { due: d.k }, `${s.t}: ${prettyDue(d.k)}`); }
  if (k === "who") return popMenu(r, stepWho(l, v, s), "Who");
  if (k === "date") return popMenu(r, stepDays(l, v, s), "Date");
  if (k === "state") return popMenu(r, stateItems(l, v), "Client");
  if (k === "hold") return setHold(l, v, !onHold(l, v));
  if (k === "more") return popMenu({ left: r.right - 230, top: r.top, bottom: r.bottom }, [["text", "About this step", () => leadShow("how")], ["person", "Open in Sales pipeline", () => { const id = l.id; closeLead(); S.ptab = "pipe"; remember(); openLead(id); }], ["clock", onHold(l, v) ? "Take off hold" : "Put on hold", () => setHold(l, v, !onHold(l, v))]], "More");
});
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("div[data-st]")) { e.preventDefault(); e.target.click(); } });
