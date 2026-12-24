# My Tasks

Muhammad's work board: every task across all his Claude projects, kept by Claude, with a two-way line to Claude inside each task. Temporary, until Majlis is ready.

- **Website:** My Work (day tabs Today, Tomorrow, This week, Next week, Later, All; project filter; + to add), Waiting on others (by person, project filter), Projects (roadmap, tasks by day, completed folded, Files inside each project). Tap a task to edit it and talk to Claude about it, typed or by voice (Safari and Chrome dictation).
- **Search:** the magnifier on a phone, "Search" in the sidebar on a laptop (or press `/` or Ctrl/Cmd+K). Looks through task titles, people, projects, details, sources and chats, plus questions and files, including done tasks.
- **Claude connector:** `/mcp/<MCP_KEY>`. Add it once in Claude (Settings → Connectors → Add custom connector) and every chat, in every project, can add tasks from meetings, update them, reply on tasks, and keep roadmaps and file links current. Tools: list_tasks, get_task, add_tasks, update_task, update_tasks, inbox, reply_on_task, reply_on_project, list_projects, set_roadmap, add_file, remove_file, recent_changes, plus questions: add_question, list_questions, get_question, answer_question, mark_saved, update_question. Each task keeps Details (notes Claude maintains) and a History of changes.
- **Two-way:** messages you leave on a task wait in Claude's inbox. A scheduled Claude run checks the inbox every hour (task messages and whole-project updates), does the work and answers on the task.
- **Data:** Upstash Redis (free), added from Vercel's Storage tab. The first open loads the open Majlis tasks, the Majlis roadmap and its master links.

## Put it on Vercel (about 10 minutes, all clicks)

1. **Import:** vercel.com → Add New → Project → pick the `my-tasks` GitHub repo → Deploy. (No settings to change.)
2. **Database:** in the new project → Storage → Create → **Upstash for Redis** (free plan) → Connect to this project.
3. **Two settings:** Settings → Environment Variables → add
   - `APP_PASSWORD` = the password you want for the website
   - `MCP_KEY` = a long random word (the lock on the Claude connector)
4. **Redeploy:** Deployments → the latest one → ⋯ → Redeploy (so it picks up the settings).
5. **Open** the site address, sign in, click "Connect Claude" (bottom left on a laptop), copy the connector address.
6. **Claude:** Settings → Connectors → Add custom connector → name it "My Tasks", paste the address, Add.

Then in any chat: "what's on my list?", "add a task to send the hotel list, project WPS 2026", "mark the master plan review done".

## Files

| File | What it is |
|---|---|
| `api/app.js` | The whole server: login, the website's API and the Claude connector |
| `api/_seed.js` | Starting data: your open tasks from the working version, Majlis roadmap and key links (16 Dec 2026) |
| `public/` | The website |
| `vercel.json` | Two address rules: `/x/...` for the website, `/mcp/...` for Claude |
| `tools/dev.mjs` | Run locally: `APP_PASSWORD=test MCP_KEY=k node tools/dev.mjs` (keeps tasks in memory) |

## Good to know

- Anyone with the connector address can change tasks: keep it private. To change it, edit `MCP_KEY` in Vercel and redeploy, then update the connector in Claude.
- Leave Vercel's "Deployment Protection" as it is (it only locks preview links). If it's ever turned on for the main address, Claude can't reach the connector.
- Removing a task hides it (archived); nothing is deleted for good.


## Postman per project

Each Claude project checks My Tasks for its own notes on a schedule (every 30 minutes).
It calls the inbox tool with `project: "<My Tasks project name>"`, answers on the tasks, and posts a short update in its own chat.
The Majlis checks call `inbox` with `others: true`: Majlis plus any project whose own postman hasn't checked in for 3 hours.
The register lives in Redis hash `mt:postmen` (project name -> last check time).

## Shared questions box

Each shared project has a **Questions** tab. Salem and Abey ask through their own Claude with a team key, which only opens questions in shared projects. Muhammad answers by number with Claude, and answers move into the master plan. Make and switch off team keys under Connect Claude → Team keys. Full guide: `docs/team-questions.md`.
