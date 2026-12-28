// Each person's own picture. mt:picv says who has one: name -> a random id. mt:pics keeps the photo itself: id -> JPEG in base64.
// They are apart because the page asks who has a picture all the time, and for a photo only once.
export function picturesKit({ redis, UserError, same, log }) {
  const ids = async () => { const flat = (await redis("HGETALL", "mt:picv")) || [], out = {}; for (let i = 0; i < flat.length; i += 2) out[flat[i]] = flat[i + 1]; return out; };
  // Only the people this person already sees: themselves and everyone in their projects
  async function list(who, projects, all) {
    const have = await ids(), seen = [who, ...projects.flatMap(p => [p.lead, ...(p.members || [])])].filter(Boolean);
    return Object.fromEntries(Object.entries(have).filter(([n]) => all || seen.some(s => same(s, n))));
  }
  async function save(who, data) {
    const old = (await ids())[who], b64 = (String(data || "").match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/) || [])[1];
    if (data) {
      const b = Buffer.from(b64 || "", "base64");
      if (b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) throw new UserError("This picture can't be used. Try another photo.");
      if (b.length > 100_000) throw new UserError("This picture is too big. Try another photo.");
    }
    const v = data ? Buffer.from(crypto.getRandomValues(new Uint8Array(12))).toString("hex") : "";
    if (v) { await redis("HSET", "mt:pics", v, b64); await redis("HSET", "mt:picv", who, v); } else await redis("HDEL", "mt:picv", who);
    if (old) await redis("HDEL", "mt:pics", old);
    await log(who, v ? "changed their picture" : "removed their picture"); return { v };
  }
  // An id never gets another photo, so the browser may keep it. "private" keeps it out of shared caches
  async function show(v, mine) {
    const b = Object.values(mine).includes(v) && await redis("HGET", "mt:pics", v);
    return b ? new Response(Buffer.from(b, "base64"), { headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=31536000, immutable" } }) : Response.json({ error: "No picture" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return { list, save, show };
}
