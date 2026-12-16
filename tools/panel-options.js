// Five layouts for the task pop-up (preview only). Each keeps every function of the current one.
(function () {
  const L = () => document.documentElement.dataset.pl || "1";
  const cls = () => `panel pl${L()}${S.fresh === true ? " fresh opening" : S.fresh ? " fresh" : ""}`;
  const pretty = d => { if (!d) return "No date"; const x = new Date(d + "T12:00"); return x.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }); };
  const sum = t => {
    if (t.notes) return esc(t.notes).replace(/\n/g, "<br>");
    const bits = [t.about && !/[.!?]$/.test(t.about) ? t.about + "." : t.about, t.owner ? `${t.owner} is on it; you're following up.` : "", t.due ? `Due ${dueLabel(t.due).replace(/^Due /, "")}.` : ""].filter(Boolean);
    const src = String(t.source || "").replace(/^From your prompt: /, "");
    return bits.map(esc).join(" ") + (src && !/^https?:/.test(src) ? `<div class="dsrc">From what you said: “${esc(src)}”</div>` : "");
  };
  const seg = t => `<div class="seg">${Object.keys(WORD).map(s => `<button class="${s} ${t.status === s ? "on" : ""}" data-status="${s}">${WORD[s]}</button>`).join("")}</div>`;
  const star = t => `<button class="starbtn ${t.star ? "on" : ""}" data-act="star" aria-label="Top 3">${t.star ? "★" : "☆"}<span> Top 3</span></button>`;
  const x = `<button class="x" data-act="x" aria-label="Close">×</button>`;
  const title = t => `<input class="ttl" id="f-title" data-f="title" value="${esc(t.title)}" aria-label="Task">`;
  const dl = `<datalist id="pl">${S.projects.map(p => `<option value="${esc(p.name)}">`).join("")}</datalist>`;
  const chips = t => `<div class="pchips">
      <label class="pchip"><i>▦</i><input id="f-project" data-f="project" value="${esc(t.project)}" list="pl" aria-label="Project" style="width:${Math.max(5, t.project.length + 1)}ch"></label>
      <label class="pchip"><i>◷</i><span>${pretty(t.due)}</span><input id="f-due" type="date" data-f="due" value="${esc(t.due)}" aria-label="Due"></label>
      <label class="pchip"><i>◉</i><input id="f-owner" data-f="owner" value="${esc(t.owner)}" placeholder="You" aria-label="Who" style="width:${Math.max(4, (t.owner || "").length + 1)}ch"></label></div>${dl}`;
  const kv = t => `<div class="kv"><label>Project<input id="f-project" data-f="project" value="${esc(t.project)}" list="pl"></label><label>Due<input id="f-due" type="date" data-f="due" value="${esc(t.due)}"></label><label>Who<input id="f-owner" data-f="owner" value="${esc(t.owner)}" placeholder="You"></label></div>${dl}`;
  const msgs = t => (t.msgs || []).map(m => `<div class="msg ${m.from === "Claude" ? "ai" : "me"}"><div class="bub">${esc(m.text).replace(/\n/g, "<br>")}</div><small>${m.from === "Claude" ? "Claude" : "You"}${m.voice ? " · voice note" : ""} · ${ago(m.at)}</small></div>`).join("");
  const pend = t => t.waiting ? `<div class="pending"><span></span>Sent. Claude answers within the hour.<button class="cancel" data-act="unsend">Cancel</button></div>` : "";
  const chat = (t, hint = true) => `<div class="thread">${msgs(t) || (hint ? `<div class="hint2">Ask Claude anything about this task, like “split this into steps” or “draft the message to ${esc(t.owner || "Salem")}”.</div>` : "")}${pend(t)}</div>`;
  const comp = `<form class="composer" id="say"><textarea id="draft" rows="1" placeholder="Message Claude…">${esc(S.draft)}</textarea><button type="button" class="mic ${S.rec ? "rec" : ""}" data-act="mic" aria-label="Voice note">${ICON.mic}</button><button class="sendb" aria-label="Send">${ICON.send}</button></form>`;
  const hlist = t => (t.history && t.history.length ? t.history : [{ at: t.created, by: t.by, text: "Created" }]).slice().reverse();
  const wrap = (t, inner) => `<div class="veil" data-act="close"><section class="${cls()}" role="dialog">${inner}</section></div>`;

  const V = {
    // 1 · Clean card: title first, info as small chips, no boxes, history folded
    "1": t => wrap(t, `<div class="pb">
        <div class="ptop"><span class="pcrumb">${esc(t.project)}</span>${star(t)}${x}</div>${title(t)}
        ${chips(t)}
        ${seg(t)}
        <p class="psum">${sum(t)}</p>
        ${hist(t)}
        <div class="thl">Claude</div>${chat(t)}
      </div>${comp}`),
    // 2 · Tabs: Details / Chat / History, one at a time
    "2": t => { const tab = S.ptab || "details"; const n = (t.msgs || []).length;
      return wrap(t, `<div class="pb">
        <div class="ptop"><span class="pcrumb">${esc(t.project)}</span>${star(t)}${x}</div>${title(t)}
        ${chips(t)}${seg(t)}
        <div class="ptabs">${[["details", "Details"], ["chat", `Chat${n ? ` <em>${n}</em>` : ""}`], ["history", "History"]].map(([k, l]) => `<button class="${tab === k ? "on" : ""}" data-ptab="${k}">${l}</button>`).join("")}</div>
        ${tab === "details" ? `<p class="psum">${sum(t)}</p><p class="pfoot">Claude keeps this up to date.</p>` : tab === "chat" ? chat(t) : `<ol class="hist">${hlist(t).map(h => `<li><b>${esc(h.text)}</b><small>${esc(h.by || "")} · ${ago(h.at)}</small></li>`).join("")}</ol>`}
      </div>${tab === "chat" || S.draft ? comp : `<div class="pask"><button class="pchatbtn" data-ptab="chat">${ICON.mic}<span>Talk to Claude about this</span></button></div>`}`); },
    // 3 · Split: task on the left, Claude chat on the right (stacks on phone)
    "3": t => wrap(t, `<div class="psplit"><div class="pleft">
        <div class="ptop"><span class="pcrumb">${esc(t.project)}</span>${star(t)}${x}</div>
        ${title(t)}${seg(t)}${kv(t)}
        <div class="thl">Details</div><p class="psum">${sum(t)}</p>${hist(t)}
      </div><div class="pright"><div class="thl">Talk to Claude</div><div class="pchat">${chat(t)}</div>${comp}</div></div>`),
    // 4 · Minimal: status as a progress line, details on demand
    "4": t => { const order = Object.keys(WORD), at = order.indexOf(t.status);
      return wrap(t, `<div class="pb">
        <div class="ptop"><span class="pcrumb">${esc(t.project)}${t.owner ? ` · ${esc(t.owner)}` : ""} · ${pretty(t.due)}</span>${star(t)}${x}</div>
        ${title(t)}
        <div class="pstep">${order.map((s, i) => `<button class="${i <= at ? "past" : ""} ${i === at ? "now" : ""}" data-status="${s}"><i></i><span>${WORD[s]}</span></button>`).join("")}</div>
        <p class="psum">${sum(t)}</p>
        <button class="pmore" data-pedit="1">${S.pedit ? "Hide" : "Edit"} project, date or person</button>
        ${S.pedit ? kv(t) : ""}
        ${hist(t)}
        ${(t.msgs || []).length || t.waiting ? chat(t, false) : ""}
      </div>${comp}`); },
    // 5 · Properties list: label on the left, value on the right (like Notion)
    "5": t => wrap(t, `<div class="pb">
        <div class="ptop"><span class="pcrumb">Task</span>${star(t)}${x}</div>
        ${title(t)}
        <div class="props">
          <div class="prow"><span>Status</span>${seg(t)}</div>
          <label class="prow"><span>Project</span><input id="f-project" data-f="project" value="${esc(t.project)}" list="pl"></label>
          <label class="prow"><span>Due</span><input id="f-due" type="date" data-f="due" value="${esc(t.due)}"></label>
          <label class="prow"><span>Who</span><input id="f-owner" data-f="owner" value="${esc(t.owner)}" placeholder="You"></label>
        </div>${dl}
        <div class="thl">About</div><p class="psum">${sum(t)}</p>
        ${hist(t)}
        <div class="thl">Claude</div>${chat(t)}
      </div>${comp}`),
  };
  panel = function (t) { if (!t) return ""; return V[L()](t); };
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-ptab],[data-pedit]"); if (!b) return;
    if (b.dataset.ptab) { S.ptab = b.dataset.ptab; render(); if (b.dataset.ptab === "chat") setTimeout(() => { const d = document.getElementById("draft"); d && d.focus(); }, 50); }
    if (b.dataset.pedit) { S.pedit = !S.pedit; render(); }
  });
  window.__setPL = v => { document.documentElement.dataset.pl = v; S.ptab = "details"; S.pedit = false; render(); };
  // open a sample task so the pop-up shows straight away
  const iv = setInterval(() => { if (S.tasks && S.tasks.length) { clearInterval(iv); const t = S.tasks.find(t => t.msgs && t.msgs.length) || S.tasks[0]; openTask(t.id); } }, 100);
})();
