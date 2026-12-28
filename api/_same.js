// Is a new task one we already have? Compares titles by their words: small words are left out, words that mean the same count as 1
// (make, create, build), rare words weigh more than common ones, and small spelling slips still match.
// It catches the same work in similar words. Work described in completely different words, or a part of a bigger task, is for Claude to judge: see _look.js.
const STOP = new Set("a an and are as at be by for from in into is it its of on or our so that the their them then this to up we will with your you my me i his her new one more please also need needs any all it's".split(" "));
const KIN = { make: "create build prepare produce write draft design do develop", check: "review verify audit test look go through", send: "share give forward email deliver", fix: "repair solve resolve correct", start: "launch begin open publish", finish: "complete finalize finalise close wrap", decide: "choose pick confirm agree approve select", call: "phone ring meet meeting talk", ask: "chase follow remind request", add: "put include", get: "collect receive obtain fetch", change: "update edit move", find: "search look research", setup: "set configure install connect", answer: "reply respond", safe: "safety secure security" };
const kin = {}; for (const k in KIN) for (const w of KIN[k].split(" ")) kin[w] = kin[w] || k;
const stem = w => { if (w.length > 4) { for (const [a, b] of [["ies", "y"], ["sses", "ss"], ["ings", ""], ["ing", ""], ["ed", ""], ["es", "e"], ["s", ""]]) if (w.endsWith(a) && !w.endsWith("ss") && w.length - a.length >= 3) { w = w.slice(0, -a.length) + b; break; } } return w.replace(/(.)\1$/, "$1").replace(/e$/, ""); };
// Numbers and months tell tasks apart: Phase 2 is not Phase 3, and the May invoice is not the June one
const MON = "january february march april may june july august september october november december".split(" ");
const mon = w => MON.findIndex(m => w === m || m.slice(0, 3) === w);
export function words(s) {
  const raw = String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['’]s\b/g, "").replace(/['’]/g, "").match(/[\p{L}]+|\d+/gu) || [], w = [], tag = [];
  for (const x of raw) { if (/^\d/.test(x) || mon(x) >= 0) tag.push(mon(x) >= 0 ? "m" + mon(x) : String(+x)); else if (!STOP.has(x) && x.length > 1) w.push(kin[x] ? "~" + kin[x] : kin[stem(x)] ? "~" + kin[stem(x)] : KIN[x] ? "~" + x : stem(x)); }
  return { w: [...new Set(w)], tag };
}
const near = (a, b) => { if (a === b) return 1; if (a.length < 5 || b.length < 5) return 0; const g = s => { const o = new Set(); for (let i = 0; i < s.length - 1; i++) o.add(s.slice(i, i + 2)); return o; }, A = g(a), B = g(b); let n = 0; for (const x of A) if (B.has(x)) n++; const d = 2 * n / (A.size + B.size); return d >= .75 ? d : 0; };
// How alike 2 lists of words are, where df = how many of the n tasks have each word
function scale(df, n) {
  const val = w => (w[0] === "~" ? .45 : 1) * Math.log(1 + n / ((df[w] || 0) + .5)) + .1;
  return (A, B) => {
    const hit = A.reduce((m, x) => m + val(x) * Math.max(0, ...B.map(y => near(x, y))), 0), sum = l => l.reduce((m, x) => m + val(x), 0), a = sum(A), b = sum(B);
    return a && b ? { both: Math.min(1, 2 * hit / (a + b)), short: Math.min(1, hit / Math.min(a, b)), n: A.filter(x => B.some(y => near(x, y))).length } : { both: 0, short: 0, n: 0 };
  };
}
const count = lists => { const df = {}; for (const l of lists) for (const w of l) df[w] = (df[w] || 0) + 1; return df; };
// Every task with how close it is to the new one, closest first. Looks at title, about and open steps. Only for sorting and for "worth a look": findSame decides what is the same.
export function closest(now, all) {
  const text = t => words([t.title, t.about, ...(t.steps || []).filter(s => !s.done).map(s => s.t)].join(" ")).w;
  const read = all.map(t => [t, text(t)]), alike = scale(count(read.map(x => x[1])), all.length), A = text(now);
  return read.map(([t, B]) => { const m = alike(A, B); return { t, n: m.n, score: m.both }; }).sort((a, b) => b.score - a.score);
}
// Finds the closest task, or null. now = { title, about }, all = tasks this person may know about, names = every project name.
export function findSame(now, all, names = []) {
  const read = all.map(t => [t, words(t.title)]), alike = scale(count(read.map(x => x[1].w)), all.length);
  const bare = n => String(n).replace(/^(project|m7)\s*-\s*/i, "");
  const flat = s => ` ${String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `, own = [...new Set(names.map(n => flat(bare(n))))];
  const named = s => { const l = own.filter(p => p.trim().length > 2 && flat(s).includes(p)); return l.filter(p => !l.some(q => q !== p && q.includes(p))); }; // NEP-AI is not NEP
  const A = words(now.title), Afull = words(`${now.title} ${now.about || ""}`), Aname = named(now.title);
  let best = null;
  for (const [t, B] of read) {
    let score = 0;
    if (flat(t.title) === flat(now.title)) score = 1;
    else {
      const Bname = named(t.title);
      if (A.tag.length && B.tag.length && !A.tag.some(x => B.tag.includes(x))) continue;
      if (Aname.length && Bname.length && !Aname.some(x => Bname.includes(x))) continue;
      const m = alike(A.w, B.w); if (m.n < 2 || m.both < .45) continue;
      const full = m.both >= .5 ? alike(Afull.w, words(`${t.title} ${t.about || ""}`).w).both : 0;
      if (m.both >= .66 || (m.both >= .54 && full >= .55) || (m.short >= .85 && m.n >= 3)) score = Math.max(m.both, .5);
    }
    // Of two that look alike, the open one comes first, then the finished one, then the removed one
    const rank = score && score + (t.archived ? 0 : t.status === "done" ? .02 : .05); if (score && (!best || rank > best.rank)) best = { t, score, rank };
  }
  return best && best.t;
}
