// Opens a My Tasks backup without the website. Run: MY_TASKS_PASSWORD=... node tools/open-backup.mjs copy.json > open.json
import { readFileSync } from "node:fs";
import { unlock } from "../api/_backup.js";
const d = await unlock(JSON.parse(readFileSync(process.argv[2], "utf8")), process.env.MY_TASKS_PASSWORD || "").catch(() => { console.error("Wrong password, or not a My Tasks backup."); process.exit(1); });
const open = h => Object.fromEntries(Object.entries(h).map(([k, v]) => { try { return [k, JSON.parse(v)]; } catch { return [k, v]; } }));
console.log(JSON.stringify({ at: d.at, tasks: open(d.tasks), projects: open(d.projects), questions: open(d.questions) }, null, 1));
