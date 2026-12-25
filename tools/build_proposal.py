# Builds options/proposal.html: the proposed team version on top of the live code (sample tasks, nothing is saved).
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
rd = lambda p: (root / p).read_text()
js = rd("public/app.js")
def sub(a, b):
    global js
    assert a in js, a
    js = js.replace(a, b)
sub('const ME_NAME = "Muhammad";', 'let ME_NAME = "Muhammad"; const isTheirs = t => t.owner && t.owner !== __DB.UN && t.giver === ME_NAME;')
sub('=> t.owner && isOpen(t)', '=> isTheirs(t) && isOpen(t)')
sub('S.tasks.filter(t => t.owner && (!', 'S.tasks.filter(t => isTheirs(t) && (!')
sub('open.filter(t => t.status === "check").length + qo', 'open.filter(t => t.status === "check" && (!t.owner || t.giver === ME_NAME)).length + qo')
sub('open.filter(t => t.owner).length', 'open.filter(t => t.owner && t.owner !== __DB.UN).length')
sub('S.search ? searchSheet() : ""}`', 'S.search ? searchSheet() : ""}${propSheet()}`')
sub('S.pick || S.search));\n  const keepX', 'S.pick || S.search || S.ask || S.share));\n  const keepX')
sub('hs[0].by === ME_NAME || hs[0].by === "You"', 'hs[0].by === ME_NAME')
sub('<small>${m.from === "Claude" ? "Claude" : "You"}${m.voice ? " · voice note" : ""}', '<small>${m.from === ME_NAME ? "You" : esc(m.from)}${m.to && m.to !== ME_NAME ? " to " + esc(m.to) : ""}${m.voice ? " · voice note" : ""}')
sub('<div class="msg ${m.from === "Claude" ? "ai" : "me"}"><div class="bub">${linkify(', '<div class="msg ${m.from === ME_NAME ? "me" : "ai"}"><div class="bub">${linkify(')
sub('${t.owner} owns this task. You follow up.` : ""].filter', '${t.owner} does this task.` : ""].filter')
sub('"POST", { text, voice })); S.fresh = "msg"; render(); toast("Sent to Claude"', '"POST", { text, voice, to: msgTo(task(id)) })); S.fresh = "msg"; render(); toast("Sent to " + msgTo(task(id))')
assert js.rstrip().count("\nload();\n") == 1
js = js.replace("\nload();\n", "\n")
faces = "".join(f'<button data-v="{n}" class="{"on" if n == "Muhammad" else ""}" aria-pressed="{"true" if n == "Muhammad" else "false"}" aria-label="See it as {n}"><span class="face" style="background:{c}">{n[0]}</span></button>' for n, c in [("Muhammad", "#F2D04B"), ("Salem", "#9CC4DE"), ("Abey", "#E5A48C"), ("Haleema", "#B5CFA0")])
html = f"""<!DOCTYPE html>
<html lang="en" data-theme="d"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>My Tasks proposed version</title>
<meta name="claude:search" content="Clickable proposal for the next version of a shared task board. A yellow card walks through 12 new features, such as everyone's tasks inside a project, a status board, a week view and steps, and each can be kept, changed or dropped. Sample tasks. The page can be seen as each team member.">
<style>{rd("public/app.css")}
{rd("tools/proposal.css")}</style></head><body>
<nav class="pvb"><span>Sample tasks<i>, seen as</i> <b id="asn">Muhammad</b></span>{faces}</nav>
<div id="app"></div><div id="rv"></div>
<script>{rd("tools/proposal-mock.js")}</script>
<script>{js}</script>
<script>{rd("tools/proposal.js")}</script></body></html>"""
(root / "options/proposal.html").write_text(html); print("ok", len(html))
