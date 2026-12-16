# Builds options/split.html: five task pop-up layouts to compare (preview only).
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
data = (root/"tools/preview-data.json").read_text().replace("<", "\\u003c")
mock = (root/"tools/preview-mock.js").read_text().replace("__DATA__", data)
mock = mock.replace("let seq = DATA.tasks.length;", """let seq = DATA.tasks.length;
{ const t = DATA.tasks.find(t => t.owner && !t.archived && t.status !== "done") || DATA.tasks[0]; const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
  t.msgs = [{ from: "Muhammad", text: "Can you draft a reminder to " + (t.owner || "them") + "?", at: ago(5) }, { from: "Claude", text: "Here's a draft: “Hi " + (t.owner || "") + ", just checking where we are on this. Could you confirm by tomorrow? Thanks!” Want me to soften it?", at: ago(4) }];
  t.history = [{ at: ago(30), by: "Muhammad", text: "Created" }, { at: ago(6), by: "Claude", text: "moved to Doing" }, { at: ago(4), by: "Claude", text: "replied on the task" }]; }""")
css = (root/"public/app.css").read_text() + "\n" + (root/"tools/split-options.css").read_text()
js = (root/"public/app.js").read_text()
po = (root/"tools/split-options.js").read_text()
opts = [("1", "A · Chips"), ("2", "B · Progress line"), ("3", "C · Wide chat"), ("4", "D · Chat first"), ("5", "E · Bare")]
extra = """.pvsw{position:fixed;top:calc(8px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:30;display:flex;gap:4px;padding:4px;border-radius:999px;background:rgba(20,20,24,.86);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);box-shadow:0 6px 20px rgb(0 0 0/.25);max-width:calc(100vw - 16px);overflow-x:auto;scrollbar-width:none}
.pvsw button{flex:none;font:600 12.5px/1 -apple-system,system-ui,sans-serif;color:#ddd;padding:7px 12px;border-radius:999px;white-space:nowrap}
.pvsw button.on{background:#F2D04B;color:#111}
.veil{padding-top:calc(56px + env(safe-area-inset-top))!important}
.main{padding-top:calc(52px + env(safe-area-inset-top))!important}"""
btns = "".join(f'<button data-pl="{k}">{l}</button>' for k, l in opts)
html = f"""<!DOCTYPE html>
<html lang="en" data-theme="d" data-pl="1"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>My Tasks · split pop-up options</title>
<meta name="claude:search" content="Five minimal split layouts for the My Tasks task pop-up: task on one side, Claude chat on the other. All buttons work on a copy of the tasks.">
<style>{css}
{extra}</style></head><body>
<div class="pvsw">{btns}</div>
<div id="app"></div>
<script>{mock}</script>
<script>{js}</script>
<script>{po}</script>
<script>(function(){{const sw=document.querySelector('.pvsw');const set=v=>{{sw.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.pl===v));window.__setPL(v);}};sw.querySelector('[data-pl="1"]').classList.add('on');sw.addEventListener('click',e=>{{const b=e.target.closest('button');if(!b)return;e.stopPropagation();set(b.dataset.pl);if(!S.open){{const t=S.tasks.find(t=>t.msgs&&t.msgs.length)||S.tasks[0];openTask(t.id);}}}});}})();</script>
</body></html>"""
(root/"options").mkdir(exist_ok=True)
(root/"options/split.html").write_text(html); print("ok", len(html))
