"use strict";
// The + button of a project (New task, New view) and the Sales pipeline: a view that shows as a tab next to Tasks and Questions.
// A lead is a client to win. Laptops show 1 column per stage and drag; phones show 1 list, with who to follow up now on top.
// The rules live in api/_leads.js. Styles are at the end of app.css. Loaded after team.js and phone.js, before app.js.
const STAGE = { contact: "To contact", contacted: "Contacted", agreement: "Agreement sent", active: "Active", rejected: "Rejected" };
const LEADF = [["contact", "Contact", "Name of the person"], ["phone", "Phone", "+971", "tel"], ["email", "Email", "", "email"], ["kind", "Type", "Cafe, clinic…"], ["area", "Area", "Dubai…"], ["link", "Link", "https://", "url"], ["source", "Came from", "Friend, website…"]];
Object.assign(PI, { board: '<rect x="4" y="5" width="4.600" height="14" rx="1.500"/><rect x="9.700" y="5" width="4.600" height="9" rx="1.500"/><rect x="15.400" y="5" width="4.600" height="11.500" rx="1.500"/>' });
const hasPipe = name => (proj(name).views || []).includes("pipeline");
const leadsIn = name => (S.leads || []).filter(l => l.project === name && !l.archived);
const lead = id => (S.leads || []).find(l => l.id === +id);
const byFollow = (a, b) => (a.follow || "9999").localeCompare(b.follow || "9999") || a.name.localeCompare(b.name);
const followNow = l => !!l.follow && l.follow <= addDays(0) && l.stage !== "rejected";
const followText = l => !l.follow || l.stage === "rejected" ? "" : `<i class="${l.follow < addDays(0) ? "late" : ""}">Follow up ${l.follow === addDays(0) ? "today" : l.follow === addDays(1) ? "tomorrow" : short(l.follow)}</i>`;
const leadSub = l => [l.kind, l.area].filter(Boolean).map(esc).join(" · ");

// ---------- the page ----------
function pipeView(name) {
  const all = leadsIn(name).sort(byFollow), at = s => all.filter(l => l.stage === s);
  const foot = leadOf(name) === ME_NAME ? `<button class="ldoff" data-ld="off" data-p="${esc(name)}">Remove this tab</button>` : "";
  if (!all.length && PHONE.matches) return `<div class="empty"><b>No leads yet</b><span>A lead is a client you want to win. Move it from To contact to Active.</span><button class="btn ldnew" data-ld="new">Add a lead</button></div>` + foot;
  if (!PHONE.matches) return `<div class="board ldb">${Object.keys(STAGE).map(s => `<section data-stage="${s}"><h3>${STAGE[s]} <span>${at(s).length}</span></h3>${at(s).map(l => `<button class="mini ${s === "rejected" ? "done" : ""}" draggable="true" data-ld="open" data-id="${l.id}"><b>${esc(l.name)}</b>${leadSub(l) ? `<small>${leadSub(l)}</small>` : ""}${l.owner || followText(l) ? `<span>${l.owner ? face(l.owner, "s") : ""}${followText(l)}</span>` : ""}</button>`).join("")}${s === "contact" ? `<button class="ldadd" data-ld="new">Add a lead</button>` : ""}</section>`).join("")}</div>` + foot;
  const line = (l, st) => { const sub = [st ? STAGE[l.stage] : "", leadSub(l)].filter(Boolean).join(" · "); return `<button class="task fhit ldr" data-ld="open" data-id="${l.id}"><div class="body"><div class="t"><span class="tt">${esc(l.name)}</span></div>${sub ? `<div class="fsub">${sub}</div>` : ""}</div>${followText(l)}${l.owner ? face(l.owner, "s") : ""}</button>`; };
  const sec = (label, l, cls = "", st) => l.length ? `<div class="sec ${cls}">${label} <span class="n">${l.length}</span></div><div class="list">${l.map(x => line(x, st)).join("")}</div>` : "";
  const no = at("rejected");
  return sec("Follow up now", all.filter(followNow), "late", true) + ["contact", "contacted", "agreement", "active"].map(s => sec(STAGE[s], at(s).filter(l => !followNow(l)))).join("") +
    (no.length ? `<div class="sec">Rejected <span class="n">${no.length}</span></div><div class="list">${S.showNo ? no.map(l => line(l)).join("") : ""}<button class="more" data-ld="no">${S.showNo ? "Hide rejected" : "Show rejected"}</button></div>` : "") + foot;
}

// ---------- 1 lead, and a new one ----------
const waNumber = s => { let n = String(s || "").replace(/\D/g, "").replace(/^00/, ""); if (/^0?5\d{8}$/.test(n)) n = "971" + n.replace(/^0/, ""); return /^971(?!5)|^0/.test(n) || n.length < 10 ? "" : n; }; // a UAE landline has no WhatsApp
function leadLinks(l) {
  const wa = waNumber(l.phone), a = (href, label) => `<a class="ldq" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`;
  return [l.phone && a(`tel:${l.phone.replace(/[^\d+]/g, "")}`, "Call"), wa && a(`https://wa.me/${wa}`, "WhatsApp"), l.email && a(`mailto:${l.email}`, "Email"), l.link && a(l.link, "Open link")].filter(Boolean).join("");
}
const leadHist = l => (l.history || []).slice(-12).reverse().map(h => `<p><b>${esc(h.text)}</b><small>${esc(h.by)} · ${ago(h.at)}</small></p>`).join("");
const leadOpen = () => !!(S.leadNew || (S.lead && lead(S.lead)));
const pills = (cur, list) => list.map(([k, label, attr]) => `<button type="button" class="${cur === k ? "on" : ""}" aria-pressed="${cur === k}" ${attr}>${label}</button>`).join("");
function leadSheet(wrap) {
  if (S.leadNew) {
    const n = S.leadNew, f = (k, label, hint, mode) => `<label class="ldf"><span>${label}</span><input id="ln-${k}" data-ln="${k}" value="${esc(n[k])}" placeholder="${esc(hint)}" ${mode ? `inputmode="${mode}"` : ""} autocomplete="off" maxlength="120"></label>`;
    return wrap("New lead", `<form id="lnew" class="ldp">${f("name", "Name", "Business or client")}${LEADF.filter(x => ["contact", "phone", "kind", "area"].includes(x[0])).map(x => f(...x)).join("")}</form>`, `<div class="whogo"><button class="btn" form="lnew">Add lead</button></div>`);
  }
  const l = lead(S.lead), days = [["Tomorrow", addDays(1)], ["Next week", nextDow(1, 1)]], own = l.follow && !days.some(d => d[1] === l.follow);
  if (S.leadCal) S.cal = S.leadCal; // the month the calendar shows
  const date = S.leadCal ? calendar(l.follow, d => `data-ld="follow" data-k="${d}"`).replace(/data-cal="/g, 'data-ld="cal" data-k="') : "";
  return wrap(esc(l.project), `<div class="ldp"><textarea class="ldname" id="lf-name" data-lf="name" rows="1" maxlength="120" aria-label="Name" enterkeyhint="done">${esc(l.name)}</textarea>
    <div class="ldst" role="group" aria-label="Stage">${pills(l.stage, Object.entries(STAGE).map(([k, w]) => [k, w, `data-ld="stage" data-k="${k}"`]))}</div>
    <div class="ldqs" id="lq">${leadLinks(l)}</div>
    <small class="ldl">Follow up</small><div class="ldst" role="group" aria-label="Follow up">${pills(own ? "own" : l.follow || "", [...days.map(([w, d]) => [d, w, `data-ld="follow" data-k="${d}"`]), ["own", own ? prettyDue(l.follow) : "Date", `data-ld="cal" data-k="${S.leadCal ? "" : calMonth(l.follow)}" aria-expanded="${!!S.leadCal}"`], ["", "No date", 'data-ld="follow" data-k=""']])}</div>${date}
    <div class="ldgrp"><button class="ldf" data-ld="who"><span>Who</span><b>${l.owner ? `${face(l.owner, "s")} ${l.owner === ME_NAME ? "Me" : esc(l.owner)}` : "Nobody yet"}</b></button>
      <div class="ldf"><span>Last contact</span><b>${l.last ? prettyDue(l.last) : "None"}</b>${l.last === addDays(0) ? "" : `<button class="ldt" data-ld="today">Contacted today</button>`}</div>
      ${LEADF.map(([k, label, hint, mode]) => `<label class="ldf"><span>${label}</span><input id="lf-${k}" data-lf="${k}" value="${esc(l[k])}" placeholder="${esc(hint)}" ${mode ? `inputmode="${mode}"` : ""} autocomplete="off" maxlength="${k === "link" ? 500 : 120}"></label>`).join("")}</div>
    <small class="ldl">Notes</small><textarea class="in ldnotes" id="lf-notes" data-lf="notes" rows="3" maxlength="6000" aria-label="Notes" placeholder="What was said, what they want">${esc(l.notes)}</textarea>
    <small class="ldl">History</small><div class="ldh" id="lh">${leadHist(l)}</div>
    <button class="ldoff" data-ld="del">Remove this lead</button></div>`);
}
function drawLead() { const b = $(".pick .pb"), y = b ? b.scrollTop : 0; render(); const c = $(".pick .pb"); if (c) c.scrollTop = y; }
// quiet: you are still typing in the open lead, so only its buttons and history are drawn again
async function updateLead(id, patch, msg, quiet) {
  const l = lead(id); if (!l) return; const old = { ...l }, back = Object.fromEntries(Object.keys(patch).map(k => [k, old[k] ?? ""]));
  const draw = () => { if (!quiet) return drawLead(); const x = lead(id); if (S.lead === id && $("#lq")) { $("#lq").innerHTML = leadLinks(x); $("#lh").innerHTML = leadHist(x); } else render(); };
  Object.assign(l, patch); draw();
  try { putLead(await api(`leads/${id}`, "PATCH", patch)); } catch (e) { Object.assign(lead(id) || l, old); drawLead(); return; }
  draw(); if (msg) toast(msg, () => updateLead(id, back));
}
function putLead(l) { const i = S.leads.findIndex(x => x.id === l.id); if (i < 0) S.leads.push(l); else S.leads[i] = l; }
const moveLead = (id, stage) => lead(id).stage !== stage && updateLead(id, { stage }, `${lead(id).name}: ${STAGE[stage]}`);
function closeLead() { const a = document.activeElement; if (a && a.closest && a.closest(".ldp")) a.blur(); S.lead = 0; S.leadNew = null; S.leadCal = ""; } // leaving a box saves it
async function setPipe(name, on, msg) {
  const r = await api(`projects/${encodeURIComponent(name)}/view`, "POST", { view: "pipeline", on });
  S.projects = S.projects.map(p => p.name === r.project ? { ...p, views: r.views } : p);
  S.ptab = on ? "pipe" : "tasks"; remember(); S.anim = "list"; await load(); render(); if (msg) toast(msg, () => setPipe(name, !on));
}
function newLead() { S.leadNew = { name: "", contact: "", phone: "", kind: "", area: "" }; render(); const i = $("#ln-name"); if (i) i.focus(); }

document.addEventListener("click", async e => {
  const el = e.target.closest("[data-ld]"); if (!el || swiped) return;
  const d = el.dataset, k = d.ld, id = +d.id, name = S.view.slice(2); e.stopImmediatePropagation();
  if (k === "plus") {
    const r = el.getBoundingClientRect();
    return popMenu({ left: r.right - 190, top: r.top, bottom: r.bottom + 4 }, [...(S.ptab === "pipe" && hasPipe(name) ? [["person", "New lead", newLead]] : []), ["check", "New task", openAdd], ["board", "New view", () => {
      const on = hasPipe(name); ask("New view", [{ label: "Sales pipeline", sub: on ? "Already a tab" : "Clients by stage", on, run: () => { if (!on) return setPipe(name, true, "Sales pipeline added"); S.ptab = "pipe"; remember(); render(); } }]); }]], "Add");
  }
  if (k === "open") { S.lead = id; S.leadCal = ""; render(); return fitLead(); }
  if (k === "new") return newLead();
  if (k === "no") { S.showNo = !S.showNo; return render(); }
  if (k === "off") return setPipe(d.p, false, "Tab removed. Its leads are kept.");
  if (k === "stage") return moveLead(S.lead, d.k);
  if (k === "cal") { S.leadCal = d.k; return drawLead(); }
  if (k === "follow") { S.leadCal = ""; return updateLead(S.lead, { follow: d.k }, d.k ? `Follow up ${prettyDue(d.k)}` : "No follow-up date"); }
  if (k === "today") return updateLead(S.lead, { last: addDays(0), ...(lead(S.lead).stage === "contact" ? { stage: "contacted" } : {}), ...(followNow(lead(S.lead)) ? { follow: "" } : {}) }, "Contacted today");
  if (k === "who") { const l = lead(S.lead), set = n => () => n !== l.owner && updateLead(l.id, { owner: n }, n ? `${n === ME_NAME ? "You follow" : `${n} follows`} up` : "Nobody follows up"); return ask("Who follows up?", [...members(l.project).map(n => ({ label: n === ME_NAME ? "Me" : n, face: n, on: n === l.owner, run: set(n) })), { label: "Nobody yet", face: NOBODY, on: !l.owner, run: set("") }]); }
  if (k === "del") { const x = lead(S.lead); closeLead(); render(); return updateLead(x.id, { archived: true }, `${x.name} removed`); }
});
function fitLead() { const t = $("#lf-name"); if (t) { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; } }
document.addEventListener("input", e => { const k = e.target.dataset && e.target.dataset.ln; if (k && S.leadNew) S.leadNew[k] = e.target.value; if (e.target.id === "lf-name") fitLead(); });
document.addEventListener("change", e => {
  const k = e.target.dataset && e.target.dataset.lf, l = k && lead(S.lead); if (!l) return;
  const v = e.target.value.trim(); if (v === (l[k] || "")) return;
  if (k === "name" && !v) { e.target.value = l.name; return fitLead(); }
  updateLead(l.id, { [k]: k === "link" && v && !/^https?:/i.test(v) ? "https://" + v : v.replace(/^http:/i, "https:") }, "Saved", true);
});
document.addEventListener("submit", async e => {
  if (e.target.id !== "lnew") return; e.preventDefault(); e.stopImmediatePropagation();
  const n = S.leadNew, name = n.name.trim(), b = $(".whogo .btn"); if (!name) return $("#ln-name").focus(); if (b.disabled) return;
  b.disabled = true; let l; try { l = await api("leads", "POST", { ...n, name, project: S.view.slice(2) }); } catch (x) { b.disabled = false; return; } // your words stay in the boxes
  putLead(l); S.leadNew = null; render(); toast(`${l.name} added`, () => updateLead(l.id, { archived: true }));
});
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey && e.target.dataset && e.target.dataset.lf && e.target.id !== "lf-notes") { e.preventDefault(); return e.target.blur(); }
  if (e.key === "Escape" && !S.ask && leadOpen()) { e.stopImmediatePropagation(); if (S.leadCal) { S.leadCal = ""; return drawLead(); } closeLead(); render(); }
}, true);
let leadDrag = 0;
document.addEventListener("dragstart", e => { const m = e.target.closest && e.target.closest(".ldb .mini"); if (!m) return; leadDrag = +m.dataset.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", m.dataset.id); m.classList.add("drag"); });
document.addEventListener("dragend", () => { leadDrag = 0; });
document.addEventListener("dragover", e => { const z = leadDrag && e.target.closest("[data-stage]"); if (!z) return; e.preventDefault(); if (!z.classList.contains("over")) { clearOver(); z.classList.add("over"); } });
document.addEventListener("drop", e => { const z = leadDrag && e.target.closest("[data-stage]"); if (!z) return; e.preventDefault(); const id = leadDrag; leadDrag = 0; clearOver(); if (lead(id)) moveLead(id, z.dataset.stage); });
