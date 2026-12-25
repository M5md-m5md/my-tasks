// Takes one picture of each option (0 = the live version). node tools/phone/shots.cjs <out folder> [dark]
const { chromium } = require("playwright"), path = require("path");
(async () => { const out = process.argv[2], dark = process.argv[3] === "dark", b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true, colorScheme: dark ? "dark" : "light" });
  p.on("pageerror", e => console.log("ERR", e.message));
  await p.goto("file://" + path.resolve(__dirname, "../../options/phone/phone.html")); await p.waitForTimeout(400);
  for (let i = 0; i <= 11; i++) { await p.evaluate(n => showOption(n), i); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${i}.jpg`, quality: 85, type: "jpeg" }); }
  for (const r of ["ceo", "gm", "des", "vid"]) { await p.evaluate(r => showOption(11, r), r); await p.waitForTimeout(450); await p.screenshot({ path: `${out}/${r}.jpg`, quality: 85, type: "jpeg" }); }
  await b.close(); })();
