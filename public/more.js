"use strict";
// Laptop only: the headings with a small arrow (My Work and every list in a project), and the 3 dots at the top right of a project.
// His rule: what you need every day stays on the page, what you need once a month goes in the dots. A new row = 1 line in projMenu.
// Loaded before app.js; styles are at the end of laptop.css. A phone keeps its own headings.

// ---------- headings you can close ----------
// Which ones are closed is saved for each person (prefs.fold on the server). Only what differs from the start is kept:
// everything is open, except finished and paused work.
const STARTSHUT = /:(done|hold|finished|rejected)$/;
const foldKey = k => `${S.view === "work" ? "w" : S.view}:${k}`.slice(0, 160);
const foldNow = key => { const f = (S.prefs || {}).fold || {}; return key in f ? !!f[key] : STARTSHUT.test(key); };
// k = its short name on this page, list = what is inside, body = draws the rows, extra = a small button next to the name
function sect(k, label, list, body, cls = "", extra = "") {
  const n = `<span class="n">${list.length}</span>`;
  if (PHONE.matches) return `<div class="sec ${cls}">${label} ${n}${extra}</div>${body()}`;
  const key = foldKey(k), shut = foldNow(key), news = shut && list.some(t => t.news);
  return `<div class="sec day ${cls}"${k === "today" ? ' id="today"' : ""}><button class="dayb" data-fold="${esc(key)}" aria-expanded="${!shut}">${pi("go")}${label} ${n}${news ? '<u class="nd" title="New reply"></u>' : ""}</button>${extra}</div>${shut ? "" : body()}`;
}
let foldLine = Promise.resolve();
function setFold(key, shut) {
  const fold = { ...((S.prefs || {}).fold || {}) }; if (shut === STARTSHUT.test(key)) delete fold[key]; else fold[key] = shut ? 1 : 0;
  S.prefs = { ...S.prefs, fold }; S.folding = (S.folding || 0) + 1; render(); // while it is being saved, news from the server leaves it alone (load in app.js)
  foldLine = foldLine.then(() => api("prefs", "POST", { fold: S.prefs.fold })).catch(() => {}).finally(() => { S.folding--; });
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-fold]"); if (!b) return; e.stopImmediatePropagation();
  const key = b.dataset.fold; setFold(key, !foldNow(key));
  const to = [...document.querySelectorAll("[data-fold]")].find(x => x.dataset.fold === key); if (to) to.focus({ preventScroll: true });
});

// ---------- the 3 dots of a project ----------
const dotsMenu = name => PHONE.matches ? "" : `<button class="shareb pdots" data-dots="${esc(name)}" aria-haspopup="menu" aria-label="More for this project" title="More">${pi("more")}</button>`;
function projMenu(name, box) {
  const files = proj(name).files || [], tr = trashIn(name).length, some = S.tasks.some(t => t.project === name && isOpen(t));
  return [
    ...(files.length ? [["folder", "Files", () => popMenu(box, files.map(f => ["text", f.title, () => window.open(f.url, "_blank", "noopener")]), "Files"), files.length]] : []),
    ["clock", "History", () => histPanel(name)],
    ...(some ? [["check", "Select several", () => { S.ptab = "tasks"; S.lay = "list"; S.sel = []; remember(); S.anim = "list"; render(); }]] : []),
    ["down", "Export to Excel", () => hasPipe(name) ? popMenu(box, [["check", "Tasks", () => exportTasks(name)], ["board", "Sales pipeline", () => exportPipe(name)]], "Export") : exportTasks(name)],
    ["bin", "Trash", () => trashPanel(name), tr || null],
    ...(ME_NAME === "Muhammad" ? [["pen", "Rename project", () => renamePanel(name)], ["box", "Archive project", () => askArchive(name)]] : []),
  ];
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-dots]"); if (!b) return; e.stopImmediatePropagation();
  const r = b.getBoundingClientRect(), box = { left: r.right - 220, top: r.top, bottom: r.bottom + 4 }; popMenu(box, projMenu(b.dataset.dots, box), "More");
});
// A page over the page, like the list of shortcuts. draw gives its rows, and runs again after a change
function pagePanel(title, sub, draw, act) {
  closePop(); const v = document.createElement("div"); v.className = "popv shade";
  v.innerHTML = `<section class="keysp pgp" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><b>${esc(title)}<small>${esc(sub)}</small></b><button data-x aria-label="Close">${pi("x")}</button></header><div class="pgb"></div></section>`;
  const fill = () => { if (v.isConnected) v.querySelector(".pgb").innerHTML = draw(); };
  document.body.append(v); fill(); v.querySelector("[data-x]").focus({ preventScroll: true, focusVisible: false });
  v.addEventListener("click", e => { e.stopPropagation(); if (e.target === v || e.target.closest("[data-x]")) return closePop(); const b = e.target.closest("button"); if (b) act(b, fill); });
}
function trashPanel(name) {
  pagePanel("Trash", name, () => { const l = trashIn(name); return l.length ? l.map(x => trashRow(x)).join("") : `<p class="pgn">Nothing here. What you remove from this project can be restored from here.</p>`; },
    (b, fill) => { if (b.dataset.tr !== "back") return; b.disabled = true; restoreItem(b.dataset.kind, +b.dataset.id).finally(fill); });
}

// ---------- rename and archive, only for Muhammad ----------
function renamePanel(name) {
  closePop(); const v = document.createElement("div"); v.className = "popv shade";
  v.innerHTML = `<form class="sure ren" role="dialog" aria-modal="true" aria-label="Rename project"><b>Rename project</b><input class="in" name="n" maxlength="60" value="${esc(name)}" aria-label="New name" autocomplete="off"><p>${colleagues(name).length ? "Everyone in it sees the new name. " : ""}Your Claude chats can keep using the old one.</p><p class="bad" role="alert" hidden></p><div><button type="button" data-no>Cancel</button><button class="yes">Rename</button></div></form>`;
  document.body.append(v); const f = v.firstElementChild; f.n.select();
  v.addEventListener("click", e => { e.stopPropagation(); if (e.target === v || e.target.closest("[data-no]")) closePop(); });
  f.addEventListener("submit", async e => {
    e.preventDefault(); e.stopPropagation(); const to = f.n.value.trim(), bad = f.querySelector(".bad"), yes = f.querySelector(".yes"); if (!to || to === name) return closePop();
    yes.disabled = true;
    try { const now = await setName(name, to); closePop(); toast(`Renamed to ${now}`, () => setName(now, name)); }
    catch (err) { clearToast(); bad.textContent = err.message; bad.hidden = false; yes.disabled = false; f.n.focus(); }
  });
}
async function setName(from, to) {
  const { name } = await api(`projects/${encodeURIComponent(from)}/rename`, "POST", { to });
  if (S.view === "p:" + from) { S.projects = S.projects.map(p => p.name === from ? { ...p, name } : p); S.view = "p:" + name; } // stay on the page
  if (S.pf === from) S.pf = name;
  S.lastSig = ""; await load(); render(); return name;
}
function askArchive(name) {
  const n = S.tasks.filter(t => t.project === name && t.status !== "done").length, all = colleagues(name);
  sure(`Archive ${name}?`, "Archive", () => setAway(name, true), `It goes away for ${all.length ? "everyone in it" : "you"}${n ? `, with its ${n} open ${n === 1 ? "task" : "tasks"}` : ""}. Nothing is deleted. You can bring it back from Archived projects, on the left.`);
}
async function setAway(name, on) {
  await api(`projects/${encodeURIComponent(name)}/archive`, "POST", { on });
  if (on && S.view === "p:" + name) S.view = "work"; if (on && S.pf === name) S.pf = "";
  S.lastSig = ""; await load(); if (!on) S.view = "p:" + name; render(); if (on) toast(`${name} is archived`, () => setAway(name, false)); else toast(`${name} is back`);
}
// 1 quiet line under the projects, only when there is something in it
const awayBtn = () => (S.away || []).length ? `<button class="pj away" data-away><span>Archived projects</span><em>${S.away.length}</em></button>` : "";
document.addEventListener("click", e => {
  if (!e.target.closest("[data-away]")) return; e.stopImmediatePropagation();
  pagePanel("Archived projects", "Nothing here is deleted", () => S.away.map(p => `<div class="trow"><div class="body"><div class="t"><span class="tt">${esc(p.name)}</span></div><div class="fsub">${p.open ? `${p.open} open ${p.open === 1 ? "task" : "tasks"}. ` : ""}Archived ${ago(p.at)}</div></div><button class="tg" data-back="${esc(p.name)}">Bring back</button></div>`).join(""),
    b => { if (!b.dataset.back) return; closePop(); setAway(b.dataset.back, false).catch(err => toast(err.message)); });
});

// ---------- who changed what ----------
// Only changes that matter to the whole project. What was written in your part, the details, the source or a chat is never named here.
const SAID = ["created", "moved to", "assigned to", "left it unassigned", "due ", "no due date", "priority →", "title →", "project →", "changed the steps", "changed the repeat", "changed what it waits for", "merged", "undid the merge", "kept as a separate task", "removed", "restored"];
const QUIET = ["updated ", "edited ", "added ", "saved ", "suggested ", "about →", "owner →", "approved a Slack", "cancelled ", "told ", "could not "];
const SAIDCUT = new RegExp(`, (?=${[...SAID, ...QUIET].join("|")})`, "i");
const saidOf = text => text.split(SAIDCUT).filter(x => SAID.some(s => x.toLowerCase().startsWith(s))).map(x => x.replace(/^due (\d{4}-\d\d-\d\d)$/, (_, d) => `due ${prettyDue(d)}`).replace(/^removed( the .*)$/i, "")).filter(Boolean).join(", ");
function projHist(name) {
  const out = [], put = (kind, x, title) => (x.history || []).forEach(h => { const text = kind === "task" ? saidOf(h.text) : h.text; if (text) out.push({ at: h.at, by: h.by, text, kind, id: x.id, title }); });
  for (const t of S.tasks) if (t.project === name) { put("task", t, t.title); if (t.created && !(t.history || []).some(h => /^created/i.test(h.text))) out.push({ at: t.created, by: t.maker || "Muhammad", text: "Created", kind: "task", id: t.id, title: t.title }); }
  for (const l of S.leads || []) if (l.project === name) put("lead", l, l.name);
  for (const x of trashIn(name)) out.push({ at: x.at, by: x.by, text: "Moved to the Trash", title: x.title });
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
function histPanel(name) {
  const all = projHist(name); let n = 60;
  pagePanel("History", name, () => {
    let day = ""; if (!all.length) return `<p class="pgn">Nothing has changed here yet.</p>`;
    return all.slice(0, n).map(h => { const d = new Date(h.at), k = isToday(d) ? "Today" : d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }), top = k === day ? "" : `<h3>${day = k}</h3>`, text = h.text[0].toUpperCase() + h.text.slice(1);
      return `${top}<${h.kind ? "button" : "div"} class="hrow" ${h.kind ? `data-h="${h.kind}" data-id="${h.id}"` : ""}>${face(h.by)}<span><b>${esc(h.title)}</b><small>${esc(nameOf(h.by))}: ${esc(text)}</small></span><time>${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</time></${h.kind ? "button" : "div"}>`; }).join("") + (all.length > n ? `<button class="pgmore" data-more>Show more</button>` : "");
  }, (b, fill) => {
    if (b.dataset.more !== undefined) { n += 100; return fill(); }
    const id = +b.dataset.id; closePop(); if (b.dataset.h === "task") { S.seq = [id]; openTask(id); } else openLead(id);
  });
}

// ---------- Excel ----------
// A real .xlsx with no library: a zip of 5 or 6 small text files. Text cells are plain text, so nothing in them can run as a formula.
const crcTable = [...Array(256)].map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
  const head = (sig, more) => { const b = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : sig === 0x02014b50 ? 46 : 22)); b.setUint32(0, sig, true); more.forEach(([o, v, big]) => big ? b.setUint32(o, v, true) : b.setUint16(o, v, true)); return new Uint8Array(b.buffer); };
  for (const [name, text] of files) {
    const n = enc.encode(name), d = enc.encode(text); let c = ~0; for (const x of d) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); c = ~c >>> 0;
    parts.push(head(0x04034b50, [[4, 20], [6, 0x800], [12, 33], [14, c, 1], [18, d.length, 1], [22, d.length, 1], [26, n.length]]), n, d);
    dir.push(head(0x02014b50, [[4, 20], [6, 20], [8, 0x800], [14, 33], [16, c, 1], [20, d.length, 1], [24, d.length, 1], [28, n.length], [42, at, 1]]), n); at += 30 + n.length + d.length;
  }
  const size = dir.reduce((a, x) => a + x.length, 0);
  return new Blob([...parts, ...dir, head(0x06054b50, [[8, files.length], [10, files.length], [12, size, 1], [16, at, 1]])], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
// sheets = [name, [[column, width, "date" or "num" or ""]], rows]
function xlsx(sheets) {
  const x = s => String(s ?? "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), top = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", pack = "http://schemas.openxmlformats.org/package/2006";
  const text = (v, s) => `<c t="inlineStr" s="${s}"><is><t xml:space="preserve">${x(v)}</t></is></c>`, day = d => Math.round(Date.UTC(+d.slice(0, 4), d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5) + 25569;
  const cell = (v, kind) => v === "" || v == null ? "<c/>" : kind === "date" ? `<c s="2"><v>${day(v)}</v></c>` : kind === "num" && isFinite(v) ? `<c s="3"><v>${+v}</v></c>` : text(v, 4);
  const sheet = ([, cols, rows]) => `${top}<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c[1]}" customWidth="1"/>`).join("")}</cols><sheetData><row>${cols.map(c => text(c[0], 1)).join("")}</row>${rows.map(r => `<row>${r.map((v, i) => cell(v, cols[i][2])).join("")}</row>`).join("")}</sheetData></worksheet>`;
  return zip([
    ["[Content_Types].xml", `${top}<Types xmlns="${pack}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `${top}<Relationships xmlns="${pack}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${top}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets.map((s, i) => `<sheet name="${x(s[0])}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${top}<Relationships xmlns="${pack}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${top}<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="d mmm yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s)]),
  ]);
}
function saveFile(blob, name) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${name.replace(/[\\/:*?"<>|]+/g, " ").trim()}, ${short(addDays(0))}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3); toast("The Excel file is in your downloads");
}
// Nothing private goes in the file: no your part, details, source, chats or comments, and no notes of a business
function exportTasks(name) {
  const all = S.tasks.filter(t => t.project === name), steps = t => (t.steps || []).length ? `${t.steps.filter(s => s.done).length} of ${t.steps.length}` : "", who = t => t.owner === NOBODY ? "" : ownersOf(t).join(", ");
  const cols = [["Task", 52], ["What it is", 60], ["Who", 26], ["Status", 12], ["Due", 14, "date"], ["Priority", 10], ["Steps done", 12]], line = t => [t.title, t.about || "", who(t), WORD[t.status], t.due, { high: "High", low: "Low" }[t.priority] || "Medium", steps(t)];
  const open = all.filter(t => t.status !== "done").sort(byDue), done = all.filter(t => t.status === "done").sort(newest);
  saveFile(xlsx([["Open", cols, open.map(line)], ["Completed", [...cols.slice(0, 3), ["Finished", 14, "date"]], done.map(t => [...line(t).slice(0, 3), iso(new Date(doneAt(t)))])]]), name);
}
function exportPipe(name) {
  const at = Object.keys(STAGE), l = leadsIn(name).sort((a, b) => at.indexOf(a.stage) - at.indexOf(b.stage) || byFollow(a, b));
  saveFile(xlsx([["Sales pipeline", [["Business", 34], ["Stage", 18], ["Contact", 24], ["Phone", 20], ["Email", 30], ["Type", 18], ["Area", 18], ["Value (AED)", 14, "num"], ["Follow up", 14, "date"], ["Last contact", 14, "date"], ["Came in", 14, "date"]],
    l.map(x => [x.name, STAGE[x.stage], x.contact, x.phone, x.email, x.kind, x.area, x.value, x.follow, x.last, x.received || x.created.slice(0, 10)])]]), `${name}, Sales pipeline`);
}
