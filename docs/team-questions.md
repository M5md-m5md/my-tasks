# Shared questions box · guide

The team asks Muhammad questions in one place. Muhammad answers with Claude. Final answers go into the master plan.

Think of it as a question box at the office door. Salem and Abey drop questions in. Muhammad and Claude answer them. Each answer is then filed in the master plan, so nothing gets lost.

## How it flows

1. Salem or Abey asks through their own Claude. Their Claude calls `add_question`.
2. The question lands on the **Questions** tab of the project (Majlis) in My Tasks, with a number (Q1, Q2…), who asked and when.
3. Muhammad says "check Majlis questions" to Claude. Claude lists the open ones by number.
4. Muhammad answers by number, e.g. "1 keep 12 months, 3 let's brainstorm". Claude saves each answer (`answer_question`). Ones still being discussed move to **Discussing**.
5. Claude writes the answered ones into the master plan, adds a CHANGELOG line, and marks each one **Saved in master** with the section and link (`mark_saved`).
6. Salem and Abey's Claude reads the answers back (`list_questions`). Nobody chases anybody.

Statuses: **Open** → **Discussing** → **Answered** → **Saved in master**.

## Giving someone a key (Muhammad, about 1 minute, once per person)

1. Open a project and tap **Share**. Type the person's name and tap **Add**. (Or use Connect Claude → Your team.)
2. Tap **Copy message** and send it to that person privately. It holds their key, and it shows only once.

What the key opens: the tasks and roadmap of projects you share with them, and the questions box. It never opens your other projects, files, task details or chats with Claude.
To stop a key: Connect Claude → Your team → the 3 dots next to the person → **Switch off**. To replace a lost key, choose **New link** there; the old one stops working.

## Setting up their Claude (Salem / Abey, about 2 minutes)

The copied message has everything:

1. In Claude: Settings → Connectors → Add custom connector.
2. Name: "My Tasks". URL: the link in the message.
3. Paste the prompt from the message into a chat (or into a Claude project's instructions, so every chat follows it).

Then just talk normally: "ask Muhammad whether the pilot is 26 or 40 people", or "any new answers?".

## Paste-ready prompt (also inside the copied message)

> Use the My Tasks questions connector as my line to Muhammad for Majlis. When I need a decision or a fact only Muhammad can give, first search list_questions and the master plan for an answer. If there is none, ask it with add_question: one clear question per call, with context (what I'm building, what the answer unblocks, the options I see). When I say "any new answers?", call list_questions with status answered,saved and show me what changed since I last checked. Answered questions are final. The master plan stays the single source of truth.

## Duplicate check

Each new question is compared with:
- earlier questions in the same project (shown as `similar_questions`), and
- the live master plan at `MASTER_URL` (default https://majlis-ai-plan.vercel.app; shown as `maybe_in_master`).

The asker's Claude sees the match straight away. Muhammad sees a yellow "Maybe answered already" note on the question.

## Connector tools

| Tool | Team key | Muhammad's key |
|---|---|---|
| add_question | yes | yes |
| list_questions (project, status, asked_by, search, since) | shared projects only | all |
| get_question | yes (without private notes) | yes |
| list_projects | shared projects + counts | all projects |
| answer_question (answer, status discussing/answered, note) | no | yes |
| mark_saved (master_section, master_link) | no | yes |
| update_question (edit, status, note, remove) | no | yes |

## Technical notes

- Questions: Redis hash `mt:questions` (id → JSON), numbers from `mt:qseq`.
- Team keys: Redis hash `mt:team` (name → { name, hash, projects, off }). Only a SHA-256 hash of each key is stored. Keys are never in the repo.
- `/mcp/<key>`: the full key (`MCP_KEY`) gets every tool. A team key gets the question tools for its projects, and task tools limited to what that person may see.
- Optional env `MASTER_URL` changes where the duplicate check reads the master plan.
