# Builds preview/index.html: the website with a fake in-memory server and a copy of the tasks,
# so Muhammad can try a new round inside Claude without touching the live board.
# Optional: build_preview.py <data.json> <output.html>
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
data = (pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / "tools/preview-data.json").read_text().replace("<", "\\u003c")
mock = (root / "tools/preview-mock.js").read_text().replace("__DATA__", data)
css = (root / "public/app.css").read_text() + "\n@media(max-width:899px){\n" + (root / "public/phone.css").read_text() + "\n}\n@media(min-width:900px){\n" + (root / "public/laptop.css").read_text() + "\n}"
js = "</script>\n<script>".join((root / "public" / f).read_text() for f in ("team.js", "phone.js", "pipeline.js", "steps.js", "trash.js", "talk.js", "squeeze.js", "dots.js", "game.js", "empty.js", "laptop.js", "phone-lists.js", "search.js", "plan.js", "score.js", "opening.js", "stay.js", "keys.js", "more.js", "picture.js", "app.js"))
extra = """.pvbar{position:fixed;top:calc(8px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:20;font-size:12px;font-weight:600;padding:4px 12px;border-radius:999px;background:var(--asoft);color:var(--amber);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);pointer-events:none;white-space:nowrap}
body:has(.veil) .pvbar{display:none}
.main{padding-top:calc(46px + env(safe-area-inset-top))!important}"""
html = f"""<!DOCTYPE html>
<html lang="en" data-theme="d"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>My Tasks · preview</title>
<meta name="claude:search" content="Preview of the next My Tasks design: a frosted-glass task board in light and dark mode, with task details and history, one update box per project, daily progress and small celebrations when tasks are done. Uses a copy of the tasks, so nothing changes on the live board.">
<style>{css}
{extra}</style></head><body><div class="pvbar">Preview · sample tasks, changes aren't saved</div><div id="app"></div>
<script>try{{localStorage.setItem("mt",JSON.stringify({{view:"work",day:"all",ptab:"tasks"}}))}}catch(e){{}}</script>
<script>{mock}</script>
<script>{js}</script></body></html>"""
(pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else root / "preview/index.html").write_text(html)
print("ok", len(html))
