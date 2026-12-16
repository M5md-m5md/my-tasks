# Builds options/index.html: the same working app with a switch for 3 design options (preview only).
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
data = (root / "tools/preview-data.json").read_text().replace("<", "\\u003c")
mock = (root / "tools/preview-mock.js").read_text().replace("__DATA__", data)
# spread done tasks over this week so the week bars have something to show
mock = mock.replace("let seq = DATA.tasks.length;", """let seq = DATA.tasks.length;
{ let i = 0; const mon = new Date(); mon.setHours(10,0,0,0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const span = Math.max(1, (new Date().getDay() + 6) % 7 + 1);
  DATA.tasks.filter(t => t.status === "done").forEach(t => { const d = new Date(mon); d.setDate(d.getDate() + (i++ * 2) % span); t.doneAt = d.toISOString(); }); }""")
css = (root / "public/app.css").read_text() + "\n" + (root / "tools/themes.css").read_text()
js = (root / "public/app.js").read_text()
extra = """.pvsw{position:fixed;top:calc(8px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);max-width:calc(100vw - 16px);overflow-x:auto;scrollbar-width:none;z-index:20;display:flex;gap:4px;padding:4px;border-radius:999px;background:rgba(20,20,24,.82);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);box-shadow:0 6px 20px rgb(0 0 0/.25)}
.pvsw button{flex:none;font:600 12.5px/1 -apple-system,system-ui,sans-serif;color:#ddd;padding:7px 12px;border-radius:999px;white-space:nowrap}
.pvsw button.on{background:#fff;color:#111}
body:has(.veil) .pvsw{display:none}
.main{padding-top:calc(52px + env(safe-area-inset-top))!important}"""
html = f"""<!DOCTYPE html>
<html lang="en" data-theme="a"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>My Tasks · design options</title>
<meta name="claude:search" content="Six new looks for the My Tasks board to compare: Bold (dark cards on orange), Warm (cream and yellow bento cards) and Assistant (lavender, prompt box first), Warm with prompt box, Slate (grey and yellow) and Sage (green with mint and lavender cards). All features work on a copy of the tasks.">
<style>{css}
{extra}</style></head><body>
<div class="pvsw"><button data-t="">Now</button><button data-t="a">A · Bold</button><button data-t="b">B · Warm</button><button data-t="c">C · Assistant</button><button data-t="b2">B+ · Warm + prompt box</button><button data-t="d">D · Slate</button><button data-t="e">E · Sage</button></div>
<div id="app"></div>
<script>(function(){{const set=t=>{{if(t)document.documentElement.dataset.theme=t;else delete document.documentElement.dataset.theme;document.querySelectorAll('.pvsw button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));const o=document.querySelector('.pvsw .on');o&&o.scrollIntoView({{inline:'center',block:'nearest'}});try{{localStorage.setItem('mt-opt',t)}}catch(e){{}}}};
let s='a';try{{const v=localStorage.getItem('mt-opt');if(v!==null)s=v}}catch(e){{}}set(s);
document.querySelector('.pvsw').addEventListener('click',e=>{{const b=e.target.closest('button');if(b)set(b.dataset.t)}});}})();</script>
<script>{mock}</script>
<script>{js}</script></body></html>"""
(root / "options").mkdir(exist_ok=True)
(root / "options/index.html").write_text(html)
print("ok", len(html))
