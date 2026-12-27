// Local test server that behaves like Vercel: static files from public/, plus its rewrites.
// Run: APP_PASSWORD=test MCP_KEY=localkey node tools/dev.mjs   → http://localhost:3000
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import * as fn from "../api/app.js";
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost:3000");
  let target = null, m;
  if ((m = url.pathname.match(/^\/mcp\/([^/]+)$/))) target = `/api/app?mcp=${m[1]}`;
  else if ((m = url.pathname.match(/^\/x\/(.+)$/))) target = `/api/app?p=${m[1]}`;
  if (target) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = new Request("http://localhost:3000" + target, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) });
    const out = await fn[req.method](r);
    res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer())); return;
  }
  const file = /^\/(\d+)?$/.test(url.pathname) ? "/index.html" : url.pathname;
  try { const b = await readFile(join("public", file)); res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" }); res.end(b); }
  catch { res.writeHead(404); res.end("Not found"); }
}).listen(3000, () => console.log("http://localhost:3000"));
