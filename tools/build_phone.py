# Builds options/phone/phone.html: the website with 10 ways to open a task on the phone (preview only, sample tasks).
# options/phone/index.html is the gallery around it; the pictures come from tools/phone/shots.cjs.
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
r = lambda p: (root / p).read_text()
mock = r("tools/preview-mock.js").replace("__DATA__", r("tools/phone/data.js").split("\n", 1)[1].strip())
out = root / "options/phone"; out.mkdir(parents=True, exist_ok=True)
html = f"""<!DOCTYPE html>
<html lang="en" data-theme="d"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Phone task view, sample tasks</title>
<meta name="claude:search" content="A working phone screen with sample tasks, used by the page of 10 phone task view options.">
<style>{r("public/app.css")}
{r("tools/phone/options.css")}</style></head><body><div id="app"></div>
<script>{mock}</script>
<script>{r("public/team.js")}</script>
<script>{r("public/app.js")}</script>
<script>{r("tools/phone/options.js")}</script></body></html>"""
(out / "phone.html").write_text(html); print("ok", len(html))
(out / "index.html").write_text(r("tools/phone/index.html").replace("__LIST__", r("tools/phone/list.json").strip()))
