# Builds options/team.html: 3 ways to share My Tasks with colleagues (mockup only, sample tasks).
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
rd = lambda p: (root / p).read_text()
js = rd("public/app.js")
def sub(a, b):
    global js
    assert a in js, a
    js = js.replace(a, b)
sub('const ME_NAME = "Muhammad";', 'let ME_NAME = "Muhammad";')
sub('t.owner && t.status !== "done"', 't.owner && t.giver === ME_NAME && t.status !== "done"')
sub('else if (v === "projects") main = projectsView();', 'else if (v === "team") main = teamView();\n  else if (v.startsWith("t:")) main = personView(v.slice(2));\n  else if (v === "projects") main = projectsView();')
sub('(id === "projects" && v.startsWith("p:"))', '(id === "projects" && v.startsWith("p:")) || (id === "team" && v.startsWith("t:"))')
sub('${nav("waiting", "Waiting on others", "waiting", theirs.length)}', '${nav("team", "Team", "team")}${nav("waiting", "Waiting on others", "waiting", theirs.length)}')
sub('${nav("waiting", "Waiting", "waiting")}', '${nav("team", "Team", "team")}${nav("waiting", "Waiting", "waiting")}')
sub('S.pick ? pickSheet() : ""}`', 'S.pick ? pickSheet() : teamSheet()}`')
sub("const ICON = {", "const ICON = {\n  team: '<svg viewBox=\"0 0 24 24\"><circle cx=\"9\" cy=\"8.5\" r=\"3.2\"/><path d=\"M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5\"/><path d=\"M15.5 5.7a3 3 0 0 1 0 5.6M17.5 14.3c1.900.7 3.1 2.3 3.5 4.7\"/></svg>',")
sub('hs[0].by === ME_NAME || hs[0].by === "You"', 'hs[0].by === ME_NAME')
sub('<small>${m.from === "Claude" ? "Claude" : "You"}${m.voice ? " · voice note" : ""}', '<small>${m.from === ME_NAME ? "You" : esc(m.from)}${m.voice ? " · voice note" : ""}')
sub('<div class="msg ${m.from === "Claude" ? "ai" : "me"}"><div class="bub">${linkify(', '<div class="msg ${m.from === ME_NAME ? "me" : "ai"}"><div class="bub">${linkify(')
sub('${t.owner} owns this task. You follow up.` : ""].filter', '${t.owner} does this task.` : ""].filter')
sub('render(); toast("Sent to Claude", () => unsendTask(id, true));', 'render(); toast(task(id).owner ? `Sent to ${task(id).owner}` : "Sent to Claude", () => unsendTask(id, true));')
how = rd("tools/team-how.html")
faces = "".join(f'<button data-v="{n}" class="{"on" if n == "Muhammad" else ""}" aria-label="See it as {n}"><span class="face" style="background:{c}">{n[0]}</span></button>' for n, c in [("Muhammad", "#F2D04B"), ("Salem", "#9CC4DE"), ("Abey", "#E5A48C"), ("Haleema", "#B5CFA0")])
html = f"""<!DOCTYPE html>
<html lang="en" data-theme="d" data-opt="1"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>My Tasks team options</title>
<meta name="claude:search" content="Clickable mockup of a shared task board with three ways to see colleagues' tasks: a team page, a people bar and a view inside each project. Switch between ideas and see the board as each person. A last tab explains how it works. Grey and yellow look, sample tasks.">
<style>{rd("public/app.css")}
{rd("tools/team-options.css")}</style></head><body>
<nav class="tbar"><div><button data-o="1">1 Team</button><button data-o="2">2 People bar</button><button data-o="3">3 Projects</button><button data-o="how">How it works</button></div><div><small>Samples, as <b id="asn">Muhammad</b></small>{faces}</div></nav>
<div id="app"></div>
{how}
<script>try{{localStorage.removeItem("mt")}}catch(e){{}}</script>
<script>{rd("tools/team-mock.js")}</script>
<script>{js}</script>
<script>{rd("tools/team-options.js")}</script></body></html>"""
(root / "options").mkdir(exist_ok=True)
(root / "options/team.html").write_text(html); print("ok", len(html))
