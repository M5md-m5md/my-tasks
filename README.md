# My Tasks

A simple online to-do list that any Claude chat can read and update. Temporary, until Majlis is ready.

- **Website:** one clean list, phone first. Each task has what it is, what it's for, the project, and a status (To do, Doing, Check, Done). Tap the circle to tick a task off, tap the task to edit it.
- **Claude connector:** `/mcp/<MCP_KEY>`. Add it once in Claude (Settings → Connectors → Add custom connector) and every chat, in every project, can list, add and update tasks.
- **Data:** Upstash Redis (free), added from Vercel's Storage tab. The first open of the site loads the open Majlis tasks.

## Put it on Vercel (about 10 minutes, all clicks)

1. **Import:** vercel.com → Add New → Project → pick the `my-tasks` GitHub repo → Deploy. (No settings to change.)
2. **Database:** in the new project → Storage → Create → **Upstash for Redis** (free plan) → Connect to this project.
3. **Two settings:** Settings → Environment Variables → add
   - `APP_PASSWORD` = the password you want for the website
   - `MCP_KEY` = a long random word (the lock on the Claude connector)
4. **Redeploy:** Deployments → the latest one → ⋯ → Redeploy (so it picks up the settings).
5. **Open** the site address, sign in, tap ⋯, copy the connector address.
6. **Claude:** Settings → Connectors → Add custom connector → name it "My Tasks", paste the address, Add.

Then in any chat: "what's on my list?", "add a task to send the hotel list, project WPS 2026", "mark the master plan review done".

## Files

| File | What it is |
|---|---|
| `api/app.js` | The whole server: login, the website's API and the Claude connector |
| `api/_seed.js` | The starting tasks (open Majlis tasks, 16 Dec 2026) |
| `public/` | The website |
| `vercel.json` | Two address rules: `/x/...` for the website, `/mcp/...` for Claude |
| `tools/dev.mjs` | Run locally: `APP_PASSWORD=test MCP_KEY=k node tools/dev.mjs` (keeps tasks in memory) |

## Good to know

- Anyone with the connector address can change tasks: keep it private. To change it, edit `MCP_KEY` in Vercel and redeploy, then update the connector in Claude.
- Leave Vercel's "Deployment Protection" as it is (it only locks preview links). If it's ever turned on for the main address, Claude can't reach the connector.
- Removing a task hides it (archived); nothing is deleted for good.
