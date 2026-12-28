"use strict";
// Your own picture in place of your letter. Each person changes only their own.
// The photo is cropped to a circle and made small here, before it is saved: a face shows many times on a page.
// api/_pictures.js keeps it and gives it only to signed-in people who share a project with you. Loaded before app.js.
const PICSIZE = 256;
const hasPic = () => !!(S.pics || {})[ME_NAME];
const picWord = () => hasPic() ? "Change picture" : "Add a picture";
const picRow = () => `<button class="mepic" data-mypic>${face(ME_NAME)}<span><b>${esc(ME_NAME)}</b><small>${picWord()}</small></span>${pi("camera")}</button>`; // on a phone, at the top of Connect Claude
function myPicture() { if (!hasPic()) return choosePic(); picBox("Your picture", `<span class="picbig" style="background-image:url(/x/pic/${S.pics[ME_NAME]})"></span>`, ["Remove", () => putPic("")], ["Choose a photo", choosePic]); }
document.addEventListener("click", e => { if (e.target.closest("[data-mypic]")) { e.stopImmediatePropagation(); myPicture(); } });

// A small pop-up with 2 buttons. Escape or a click outside closes it
function picBox(title, body, no, yes) {
  closePop(); const v = document.createElement("div"); v.className = "popv shade";
  v.innerHTML = `<div class="picb" role="dialog" aria-modal="true" aria-label="${title}"><b>${title}</b>${body}<footer><button data-no>${no[0]}</button><button class="yes">${yes[0]}</button></footer></div>`;
  document.body.append(v); v.querySelector(".yes").focus({ preventScroll: true });
  let inside = false; v.addEventListener("pointerdown", e => { inside = e.target !== v; }); // a drag that ends outside the box does not close it
  v.addEventListener("click", e => { e.stopPropagation(); const b = e.target.closest("footer button"); if (!b && (inside || e.target !== v)) return; closePop(); if (b) (b.matches(".yes") ? yes : no)[1](); });
  return v;
}
function choosePic() {
  const f = document.createElement("input"); f.type = "file"; f.accept = "image/*"; f.hidden = true; document.body.append(f);
  f.addEventListener("cancel", () => f.remove());
  f.addEventListener("change", async () => {
    const file = f.files[0]; f.remove(); if (!file) return;
    const url = URL.createObjectURL(file), img = new Image(); img.src = url;
    try { await img.decode(); cropPic(smaller(img, img.naturalWidth, img.naturalHeight, 1200)); } catch (e) { toast("This file can't be opened as a photo. Try a JPG or PNG."); } finally { URL.revokeObjectURL(url); }
  });
  f.click();
}
// Halves the photo until it is near the wanted size, so it stays sharp. The short side ends at `to` or a little above
function smaller(src, w, h, to) {
  for (;;) {
    const k = Math.min(1, Math.max(.5, to / Math.min(w, h))), c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); g.imageSmoothingQuality = "high";
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height); // white behind a see-through picture
    src = c; w = c.width; h = c.height; if (k === 1 || k > .5) return c;
  }
}
// Move the photo with the mouse or a finger. Zoom with the slider, the wheel or 2 fingers
function cropPic(photo) {
  const W = 240, side = Math.min(photo.width, photo.height); let zoom = 1, x = photo.width / 2, y = photo.height / 2; // x, y = the spot of the photo in the middle of the circle
  const v = picBox("Move and zoom", `<canvas class="crop" width="${W * 2}" height="${W * 2}"></canvas><input type="range" min="1" max="4" step="0.01" value="1" aria-label="Zoom">`, ["Cancel", () => {}], ["Save", save]);
  const c = v.querySelector("canvas"), r = v.querySelector("input"), seen = () => side / zoom;
  const paint = (to, size) => { const s = seen(), g = to.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(photo, x - s / 2, y - s / 2, s, s, 0, 0, size, size); };
  const draw = () => { const h = seen() / 2; x = Math.max(h, Math.min(photo.width - h, x)); y = Math.max(h, Math.min(photo.height - h, y)); paint(c, W * 2); };
  const setZoom = z => { zoom = Math.max(1, Math.min(4, z)); r.value = zoom; draw(); };
  r.addEventListener("input", () => setZoom(+r.value));
  c.addEventListener("wheel", e => { e.preventDefault(); setZoom(zoom * Math.exp(-e.deltaY / 300)); }, { passive: false });
  const on = new Map(), gap = () => { const [a, b] = [...on.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  c.addEventListener("pointerdown", e => { c.setPointerCapture(e.pointerId); on.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
  c.addEventListener("pointermove", e => {
    const was = on.get(e.pointerId); if (!was) return; const before = on.size === 2 ? gap() : 0, k = seen() / c.clientWidth / on.size;
    x -= (e.clientX - was.x) * k; y -= (e.clientY - was.y) * k; on.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (before) setZoom(zoom * gap() / before); else draw();
  });
  for (const k of ["pointerup", "pointercancel"]) c.addEventListener(k, e => on.delete(e.pointerId));
  function save() { const o = document.createElement("canvas"); o.width = o.height = PICSIZE; const s = Math.round(seen()), cut = document.createElement("canvas"); cut.width = cut.height = s; paint(cut, s); const small = smaller(cut, s, s, PICSIZE); o.getContext("2d").drawImage(small, 0, 0, PICSIZE, PICSIZE); putPic(o.toDataURL("image/jpeg", .85)); }
  draw();
}
// "" takes the picture away and brings the letter back
async function putPic(data, undo = true) {
  const me = ME_NAME; let old = "";
  if (undo && hasPic()) try { const b = await (await fetch(`/x/pic/${S.pics[me]}`)).blob(); old = await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); }); } catch (e) {}
  let v; try { v = (await api("picture", "POST", { data })).v; } catch (e) { return; }
  S.pics = { ...S.pics, [me]: v }; if (!v) delete S.pics[me];
  S.lastSig = null; render(); toast(data ? "Picture saved" : "Picture removed", undo ? () => putPic(old, false) : null);
}
