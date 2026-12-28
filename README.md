# My Tasks

Muhammad's work board: every task across all his Claude projects, kept by Claude, with a two-way line to Claude inside each task. Temporary, until Majlis is ready.

- **Website:** My Work (day tabs Today, Tomorrow, This week, Next week, Later, All; project filter; + to add), Waiting on others (laptop only: by person, project filter), Projects (roadmap, tasks by day, completed folded, Files inside each project). Tap a task to edit it and talk to Claude about it, typed or by voice (Safari and Chrome dictation).
- **Search:** the third button in the bar at the bottom on a phone (My Work, Projects, Search), "Search" in the sidebar on a laptop (or press `/` or Ctrl/Cmd+K). Looks through task titles, people, projects, details, sources and chats, plus questions and files, including done tasks. On a phone it is a full page like search in Slack (`public/search.js`): the keyboard opens at once, recent searches (kept on the device) and recent files on top, then the people and projects that changed last, 1 line each. While you type, people, projects and tasks show in the same flat list; a person's name shows that person's open tasks first, late ones on top. This replaced the Waiting tab there.
- **What the Waiting tab showed on a phone:** finished work that waits for his OK is in My Work. A new reply from Claude on someone else's task shows as a card on My Work (`answered` in `public/phone-lists.js`). The rest is in Search and in each project under Everyone.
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
It calls the inbox tool with `project: "<My Tasks project name>"` and its `code`, answers on the tasks, and posts a short update in its own chat.
Every call also passes `code`. There is no call that opens every project (see "The lock on notes" below).
The register lives in Redis hash `mt:postmen` (project name -> last check time).

## The team

- **People:** each colleague has 1 private key (made on the site: a project's Share button, or Connect Claude). The key signs them in to the website and connects their own Claude. Switching it off signs them out.
- **What they see:** their own private list, plus every task and the roadmap of projects shared with them (`members` on the project). Projects start private. Muhammad's Details, Source, "your part" and chat with Claude never leave the server for them. Files, questions and private projects are left out too.
- **What they change:** their own tasks, tasks they gave, and unassigned ones. Muhammad can change every task in his projects, and cannot see private lists.
- **Task fields:** `owner` ("" = Muhammad, "Nobody yet" = unassigned, several people = "Abey, Pheba", or "Muhammad, Abey" when he does it too), `giver` (who gave it; decides Waiting on others), `maker`, `steps`, `after` (waits for), `repeat` (day, week, month; the next copy is added when one is done), `priority` (high, medium, low; medium is the default and shows no label), `per` (each colleague's private chat and part).
- **Giving a task away:** a task in Check that goes to someone new leaves his approvals: it goes back to To do, "your part" is cleared, and the old lines are kept in Details (`handOver` in `api/app.js`). When that person finishes, it comes back to Check for his OK. Undo restores everything.
- **Approve with open steps:** Approve accepts only what was shown (`approvePart` in `public/phone.js`, used by `update` and `applySelected`). If the first open step is about checking it (it starts with Read, Check, Review, Approve…), that step is ticked. Steps left = the task moves to Doing and shows the next step; nothing left = Done. The same for the button, a row, a swipe, the cards, the status list, the board and Select. Undo restores everything.
- **Number and link:** the open task shows its number next to the project name (`taskNo` in `public/team.js`), number only. A tap copies the link, the site address and the number (`/117`). The link gives no new access: it opens only what that person already sees, and the answer is the same for a task that does not exist. Not signed in = the sign-in page, then the task. Search finds a task by its number.
- **Telling people on Slack:** after a task is given, the site shows a ready message (`offerTell` in `public/team.js`). Only his tap on Send approves it (`POST /x/tasks/:id/tell`; no Claude tool can). The next `inbox` check hands it to Claude once as `slack_to_send`; Claude sends the exact words on Slack and calls `told_on_slack`. It is dropped if the task moves to someone else first.
- **The lock on notes:** all Claude projects share 1 connector address, so each has its own code. A project calls `inbox` with `ask_code: true`, `project` and `from`; the code works only after he taps Allow on the site (`POST /x/locks/:id`; no Claude tool can). Redis hash `mt:locks` keeps only a hash of the code. Reading (`inbox`, `get_task`, `list_projects`), answering (`reply_on_task`, `reply_on_project`, `told_on_slack`) and moving or removing a task with a waiting note all check it (`keyRing`, `guardNote`, `hideNote`). A project with no lock is still readable by name until he taps "Lock projects with no code" (Connect Claude).
- **Connected or not:** Connect Claude (also opened from the Projects page) lists every project as Connected or Not connected, with the reason (`connOf` in `api/app.js`, `connHome` in `public/team.js`; it shows only what is not connected, and `S.cp` is the page behind each line: connected projects, backup, team, address). Connected = its code is allowed, and it checked its notes with that code in the last 3 hours. A refused check is kept in `mt:refused`. Copy fix gives the text to paste in that Claude project's chat. `list_projects` tells Claude the same (`connected`, `not_connected_because`, `last_check`).
- `public/phone.js` and `public/phone.css` hold the open task on phones (up to 899px wide). Laptops use `public/laptop.js` and `public/laptop.css` on the same idea: 4 facts on top (status, due, who, priority), your part, 1 big button, quick buttons on a list row under the mouse (or right-click, or keys D and T), the rest under More, and the chat on the right. The task decides the big button: Approve, Remind, Take it or Mark done. Next to it is a second one that opens the chat: Ask for a change, or Leave an update.
- **The dots:** `public/dots.js` fills the empty space of the open task on phones, only when at least 71 px is free. Tap = ring, move = push the dots, 2 fingers that close = 1 big dot, pull it = it bursts (`public/squeeze.js`, the extra dots shrink away as they fly, so the neat rows come back). Writing in ink was removed, his choice. A touch that starts on the dots never swipes the card, scrolls or selects text; swipe on the title or the yellow part instead. Finishing a task sends a ring from the button. With reduced motion on, the dots stand still until touched.
- `public/phone-lists.js` holds the parts of My Work and Waiting (Waiting is on laptops only): a red card for late tasks, 1 card for every task of his with no date, finished or not (Start goes through them one at a time, and a picked date brings the next one; finished work with a day sits under that day with a Check label, see `placed`), Today (only what is due today, numbered), the rest folded. Waiting shows the late tasks first and folds the rest by person (`waitList`), with a card for other people's tasks that have no date. Laptops lay out My Work in `workView()` in `public/app.js`; `waitingView()` is there too, with styles in `public/laptop.css` (900px and wider). A project page on a laptop has the same card.
- **Your own order for a day:** a day starts with High on top. When he drags a task in Today or Tomorrow, the whole order is saved per person and per day (`POST /x/order`, Redis hash `mt:order`, `{ days: { date: [ids] } }`), so phone and laptop show the same, and an order made for tomorrow is there in the morning. Days that are over drop out. Later tasks slot in by priority. Claude sees it as `place_today` or `place_that_day` in `list_tasks`.
- **Nothing due today (phone):** `public/empty.js` shows every finished task as a dot in the empty space of My Work, the newest on the outside. The last 7 days are yellow in dark and black in light, and are counted above it. Tap a dot = the name of its task, tap next to them = ring, move = grab, with several fingers at the same time. Squeezing makes 1 big dot, and pulling it bursts it into more dots, up to 220 extra, which leave after 6 quiet seconds (`public/squeeze.js`). Squeeze and burst 2 times in a row = a ball game: slide the stick, the ball hits your finished tasks at the top, 3 balls, then the score shows for a moment and the circle comes back by itself (`public/game.js`). The play is shared with the open task (`dotField` in `public/dots.js`). It hides when less than 220 px is free.
- **The planner:** `public/plan.js`, opened with Plan (Today, Tomorrow) on My Work, on phone and laptop. 7 days on top, 1 day below: drag to order, drop a task on a day to move it, tap the bars to change the priority, swipe left (laptop: Pick a date) to choose any day in a pop-up, Select to change several tasks at once (Done, Date, Priority, Status, Give; same code as Select on a project page), Sort by priority or by project (rewrites the day's order, with Undo). "You usually finish" is the middle one of the last 10 days with work.
- **Priority on a row:** 3 small bars at the start of every open task (`prioMark`): High is red and full, Medium 2, Low 1.
- **The day's score:** `public/score.js` compares today with the person's own normal day (70 = a normal day). It is worked out in the browser from finish times, never saved or sent. The number sits under the My Work title, and `dayScore().lit` lights the dots in `public/dots.js`. A ticked step keeps its time (`stampSteps` in `api/app.js`).
- **No signal:** a change that fails goes back and says so, with a Try again button. Typed words stay in the box and in the browser (`mt.unsent`) until they are sent. The page redraws by itself when a new day starts.
- **No task twice:** every new task is compared with all tasks, in every project and status, also done and removed ones (`findSame` in `api/_same.js`, by the words of the title). A repeat is refused: Claude gets `not_added` with the task that is there, and updates or reopens it. On the site he picks "Open it again" / "Use this one" or "Add mine too". If Claude says in `different` how the work differs, the task is added with `twin`, and My Work shows a card where he taps Merge (the older task stays, with everything from both) or Keep both. A nightly check calls `suggest_merge` for repeats in other words. No Claude tool can merge. A colleague only gets matches from tasks they can already see.
- **No old news (on trial in Majlis since 27 Dec 2026):** when a task gets big news (a new status, a step done, removed, or a new "where it is"), the site finds the other open tasks of that project it may touch (`findRelated` in `api/_related.js`: waits for, named in the text, rare shared words, same colleague) and marks them in Redis hash `mt:look`. Claude gets them as `related` in the answer of `update_task`, `update_tasks` and `reply_on_task`, and must fix each one or say why it is still right (`look_again` with `still_right`). A mark nobody answered comes back in that project's `inbox` after 20 minutes. Every night Claude calls `look_again` with the project and reads all open tasks, marked ones first, then late ones. Claude fixes facts only: merging, removing, deadlines and done stay with him. More projects: add them to `LOOK_IN`.
- **Suggested dates:** Claude sends `suggest_due` and `suggest_why` for a task with no date (`plan` on the task). The site shows it as "Set Mon 28 Dec" on the row, and with OK and Pick another day in the open task; it becomes the due date only when he taps it. `add_tasks` and `nightly` answer with `no_date`, the tasks that still need one.
- **Custom date:** our own calendar (`calendar` in `public/app.js`), on phone and laptop, for a task and for a new task. Never use the browser's date field here: the iPhone reports today as soon as it opens on an empty date, which saved a date by itself.
- **Move to tomorrow:** from 5 PM, a button next to Today moves what is left to tomorrow in one go (`POST /x/move`), with Undo.
- **Backup:** every night a locked copy of everything goes to his Google Drive (`nightly` tool, `api/_backup.js`). The website password is the key. My Work shows a card when the last copy is older than 2 days. Connect Claude > Backup saves a copy or goes back to one, with Undo; keys, codes and switches stay as they are today. Without the website: `tools/open-backup.mjs`.
- **To do / Done** on My Work: one tap swaps the page to every finished task, with its own search. Done is newest first. Rows have no circle and no handle. Swipe right = done, left = tomorrow; on a done task right = back to its place (same date and status), left = back for tomorrow; no questions, always Undo. Hold a task in Today to move it (mouse: just drag; keys: Alt and an arrow).
- **One deadline per task:** the due date is the only place for it. When Claude ends "your part" with "By Fri 18 Dec.", the server moves that date into the due date and takes it out of the words. On someone else's open task the words stay, because that date is only for your own step. A "Due …" line in Details is hidden when the task has a due date.
- **Link to the work:** a task's `link` is the finished thing to check. Claude sets it when a task moves to check, and the site shows it as an Open button. With no `link`, the newest link Claude wrote on the task is used. Colleagues see only links their own side added.
- `public/team.js` holds the project page, sharing, board, week and selecting; `api/app.js` holds the rules (`canSeeTask`, `canEditTask`, `viewTask`).
- Test the rules: `node tools/test-team.mjs`.

## Views and the sales pipeline

- **The + on a project** opens a small menu: New task or New view (and New lead on the pipeline). A view is kept on the project (`views`) and shows as a tab. There is 1 kind now: Sales pipeline. To add another kind, add it to `VIEWS` in `api/_leads.js` and to the New view list in `public/pipeline.js`.
- **A lead** is a client to win: name, stage (To contact, Contacted, Agreement sent, Active, Rejected), contact details, who follows up, next follow-up date, last contact, notes and history. Kept in Redis hash `mt:leads`, in the nightly backup too. Laptop = columns to drag, phone = 1 list with "Follow up now" on top.
- **Who can do what:** everyone who sees the project adds the view and changes its leads. Only the project's lead removes the tab, and the leads are kept. Routes: `POST /x/projects/:name/view`, `POST /x/leads`, `PATCH /x/leads/:id`.
- **Claude:** `list_leads`, `add_leads` (refuses a name that is already there) and `update_lead`, for Muhammad's Claude and for every colleague's.

## Shared questions box

Each shared project has a **Questions** tab. Salem and Abey ask through their own Claude with their key. Muhammad answers by number with Claude, and answers move into the master plan. Make and switch off team keys under Connect Claude → Team keys. Full guide: `docs/team-questions.md`.
