"use strict";
// Laptop only. A refresh keeps the page you were on, the browser's Back button goes to the page before, and each person picks the view a page opens on.
// A fresh open is still always My Work, and a phone is never touched by this. Loaded before app.js.
const KEPT = ["view", "ptab", "scope", "person", "gby", "lay", "plv", "pf", "seeDone", "showDone", "folds", "seq", "open", "lead", "leadAs"];
const FRESH = 5 * 60e3; // a browser that brings old tabs back after hours also calls it a refresh; that is a new open
addEventListener("pagehide", () => {
  try { if (PHONE.matches || !S.tasks || !S.authed) sessionStorage.removeItem("mt.page"); else sessionStorage.setItem("mt.page", JSON.stringify({ at: Date.now(), y: scrollY, me: ME_NAME, s: Object.fromEntries(KEPT.map(k => [k, S[k]])) })); } catch (e) {}
});
// Runs once, when the first tasks are here
function openPlace() {
  let p = null; try { p = JSON.parse(sessionStorage.getItem("mt.page") || "null"); sessionStorage.removeItem("mt.page"); } catch (e) {}
  if (PHONE.matches) return;
  const how = (performance.getEntriesByType("navigation")[0] || {}).type;
  if (!p || how !== "reload" || S.want || p.me !== ME_NAME || Date.now() - p.at > FRESH) { myViews(); return; }
  for (const k of KEPT) if (p.s[k] !== undefined) S[k] = p.s[k];
  if (S.open && !task(S.open)) S.open = null;
  if (S.lead && !lead(S.lead)) { S.lead = 0; S.leadAs = ""; }
  if (S.open) S.draft = unsent[S.open] || "";
  S.stepSel = S.leadCal = "";
  setTimeout(() => window.scrollTo(0, p.y)); // after the first drawing
}

// ---------- the view a page opens on ----------
// Saved on the server for each person, so it is the same on every computer. With nothing picked, a page opens on what was used last on this computer.
const FIRST = { plv: "list", lay: "list", gby: "date" };
const VIEWNAME = { list: "List", board: "Board", week: "Week" };
const myView = k => (S.prefs || {})[k] || FIRST[k];
function myViews(keys = Object.keys(FIRST)) { for (const k of keys) if ((S.prefs || {})[k]) S[k] = S.prefs[k]; }
// The button shows only while you look at something else than your default
const viewBtn = (...keys) => PHONE.matches || keys.every(k => S[k] === myView(k)) ? "" : `<button class="mydef" data-dv="${keys.join()}">Make this my default</button>`;
async function savePrefs(patch) {
  const old = S.prefs || {}; S.prefs = { ...old, ...patch }; render();
  try { S.prefs = await api("prefs", "POST", patch); } catch (e) { S.prefs = old; render(); throw e; }
}
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-dv]"); if (!el) return; e.stopImmediatePropagation();
  const keys = el.dataset.dv.split(","), back = Object.fromEntries(keys.map(k => [k, (S.prefs || {})[k] || ""]));
  try { await savePrefs(Object.fromEntries(keys.map(k => [k, S[k]]))); } catch (x) { return; }
  toast(keys[0] === "plv" ? `The Sales pipeline now opens on ${VIEWNAME[S.plv]} for you` : `Projects now open on ${VIEWNAME[S.lay]}${S.lay === "list" ? `, by ${S.gby}` : ""} for you`, () => savePrefs(back).catch(() => {}));
});

// ---------- the pages you came from ----------
const placeNow = () => S.view.startsWith("p:") ? `${S.view}\n${S.ptab}` : S.view;
function notePlace() {
  if (PHONE.matches || !S.tasks || !S.authed || S.want) return;
  const at = placeNow(), was = history.state && history.state.place; if (at === was) return;
  history[was ? "pushState" : "replaceState"]({ place: at }, "");
}
addEventListener("popstate", e => {
  const at = e.state && e.state.place; if (!at || PHONE.matches || !S.tasks) return;
  const [view, tab] = at.split("\n");
  closePop(); S.search = false; S.sel = null; S.plan = null; S.adding = S.menu = false; S.pick = S.ask = S.share = S.tell = S.oq = S.dayFor = null; closeLead();
  S.view = view; if (tab) S.ptab = tab; S.anim = true; window.scrollTo(0, 0);
  if (S.open) closeTask(); else render();
});
// Every project opens on the tab you used there last
const tabsBy = {}; const noteTab = () => { if (S.view.startsWith("p:")) tabsBy[S.view] = S.ptab; };
function enterPage(view) { if (PHONE.matches) return; noteTab(); if (view.startsWith("p:")) { S.ptab = tabsBy[view] || "tasks"; myViews(); } }
