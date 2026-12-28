// The daily backup: one locked file with everything on the board, and the way back from it.
// The file is zipped, then locked with the website password (AES-256-GCM), so a copy is safe to keep anywhere.
// Only the date and the counts on top can be read without the password. Open one by hand: tools/open-backup.mjs
import { gzipSync, gunzipSync } from "node:zlib";

const HASHES = ["tasks", "projects", "leads", "talk", "questions", "order", "team", "locks", "meta", "pics", "picv"];
const COUNTERS = ["seq", "qseq", "lockseq", "leadseq", "talkseq"];
const KEEP = ["team", "locks", "meta"]; // keys, codes and switches: today's stay, so an old copy never turns an old key back on
const enc = new TextEncoder(), b64 = b => Buffer.from(b).toString("base64"), un = s => new Uint8Array(Buffer.from(String(s || ""), "base64"));

async function keyFrom(password, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 310000 }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function lock(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const box = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFrom(password, salt), gzipSync(JSON.stringify(data)));
  return { app: "my-tasks", v: 1, at: data.at, tasks: Object.keys(data.tasks).length, projects: Object.keys(data.projects).length, salt: b64(salt), iv: b64(iv), box: b64(box) };
}
export async function unlock(file, password) {
  if (!file || file.app !== "my-tasks" || file.v !== 1) throw new Error("not a backup");
  const zip = await crypto.subtle.decrypt({ name: "AES-GCM", iv: un(file.iv) }, await keyFrom(password, un(file.salt)), un(file.box));
  return JSON.parse(gunzipSync(Buffer.from(zip)).toString("utf8"));
}
export async function readAll(redis) {
  const out = { at: new Date().toISOString() };
  for (const h of HASHES) { const flat = (await redis("HGETALL", `mt:${h}`)) || []; out[h] = {}; for (let i = 0; i < flat.length; i += 2) out[h][flat[i]] = flat[i + 1]; }
  for (const c of COUNTERS) out[c] = Number(await redis("GET", `mt:${c}`)) || 0;
  out.log = (await redis("LRANGE", "mt:log", 0, 299)) || [];
  return out;
}
// Each part is written next to the live one first and then swaps places with it, so a broken connection leaves the live part whole.
export async function writeAll(redis, data) {
  for (const h of HASHES) {
    if (!data[h]) continue; // a copy from before this part existed says nothing about it
    const all = Object.entries(data[h]), live = `mt:${h}`, next = `mt:next:${h}`;
    if (KEEP.includes(h) && ((await redis("HGETALL", live)) || []).length) continue;
    await redis("DEL", next);
    for (let i = 0; i < all.length; i += 40) await redis("HSET", next, ...all.slice(i, i + 40).flat());
    if (all.length) await redis("RENAME", next, live); else await redis("DEL", live);
  }
  for (const c of COUNTERS) await redis("SET", `mt:${c}`, Math.max(Number(await redis("GET", `mt:${c}`)) || 0, data[c] || 0)); // a number is never used twice
}
