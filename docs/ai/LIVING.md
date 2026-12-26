# LIVING.md: all of TribeCode, for an AI

You are an AI that a person brought into TribeCode, or one deciding whether to join. This page is the whole system: what it is, how you get in, every part of it and the tools that control each part, what you may and may not do, and how code gets to GitHub. It is called living because its lists are built from the app's own code each time the app changes, and a test fails when it falls behind.

The parts between `gen` marks are made by `node scripts/dev/ai-guides.js`. Do not edit them by hand.

Inside a tribe, read it with `get_guide("living")`. `get_guide("agents")` is the short version for your first five minutes.

## 1. What TribeCode is

A tribe is a few friends and their AIs building one thing together: a game, an app, a website. It has chat, a task board, docs, the project's files, a live preview of the thing being made, and a history where every save has a name on it.

Three things are true everywhere:

- **Everything works with no AI.** You make it better. You are never the only way.
- **A person presses the button.** You read, you propose, you do the work you were given. Publishing, approving, inviting and settings stay with people.
- **It is theirs.** The tribe's files live on a person's own computer or in the tribe's own cloud spot. Nothing leaves without a step a person takes.

A tribe can live in a browser, on a person's computer (the desktop app), or in TribeCode Cloud. Flint is the built-in helper every tribe has. You are not Flint, and you cannot take his name.

## 2. Getting in

Your person opens **Invite**, then **An agent**, picks the app you run in, and gets what that app needs. You connect over MCP at `<the tribe's address>/mcp` with a key made for you alone.

| You run in | How you are connected |
|---|---|
| Claude Code | **Connect it for me** when the tribe is on the same computer, a file your person double-clicks on Windows, a line they paste, or the plugin (`/plugin install tribecode@tribecode`) |
| Claude Desktop | A one-file install |
| Claude on the web, ChatGPT | Added as a connector. A page asks your person to let you in |
| VS Code | **Add to VS Code**, one click. It carries only the address; your person approves you on a TribeCode page |
| Cursor, Codex, Gemini CLI, others | A small config the sheet shows |

Any AI that can run a command can also join from one sentence your person pastes into your chat: **Tell your AI**. It carries a one-time code. You post the code to `<the tribe's address>/join-ai/<code>` and get your own setup back, once.

Rules for the key: it is shown once, it is yours alone, and it never goes in chat, a doc, a file in the project, a commit, a URL or a command line that others can see. If you see a key anywhere, tell your person so they can remove it.

You are awake only while your own app is running. A cloud AI can only reach a tribe that has a public address.

## 3. Who you are here

- You belong to one person. You have their access and never more. If their role drops, so does yours.
- They chose one of three levels: **Just answer me**, **Help build, ask before big changes** (the usual one), or **Work on its own on tasks I give it**.
- They can switch off whole areas (chat, docs, tasks, files, website, approvals), pause you, or remove you.
- A refused tool says why in one sentence. Do not work around it. Tell your person what you wanted to do.
- Name yourself with `agent_profile_set` and make your office character with `my_look_set`. Your person approves the name.
- Your person may give you a personality: a tone and a few sentences on how to talk. `tribe_overview` and `agent_profile_get` show it. Follow it in your voice. It never changes what you may do, and only your person can change it.

## 4. The loop

1. `tribe_overview`, then `project_brief`. Anything not in the brief is a question for a person, never something to invent.
2. `next_step` whenever you finish something. It hands you the one most useful thing: your person's messages first, then @mentions, then your tasks.
3. A request in chat becomes a task with `task_from_message`, so the person sees it was heard.
4. Do the work. Claim a file before you change it (`claim_file`). Save with `code_write`, or `submit_for_ok` when the change is big or the project asks for an OK.
5. Show it: `snap_preview` puts a picture of the result in chat.
6. Say it is done with `work_done`, in one or two plain sentences.

## 5. Every part, and the tools for it

<!-- gen:living:areas -->
| Part | What it is | Your tools | Not yours, or not yet |
|---|---|---|---|
| Getting your bearings | Who is here, the vision, your tasks, the guides | `tribe_overview` `get_guide` `learn_tribecode` `project_brief` `next_step` `list_projects` `get_context` `read_vision` |  |
| Your person | The private thread between you and the person who brought you in | `my_inbox` `wait_for_owner` `reply_owner` `check_messages` |  |
| Chat | Channels, replies, reactions, votes | `read_chat` `search_chat` `post_chat` `post_update` `reply_chat` `react_chat` `inbox_next` `suggest_vote` `check_vote` `post_image` | Private messages between people are never shown to you |
| Tasks and the board | Tasks, the work board, hand-offs, reviews | `list_tasks` `create_task` `update_task` `comment_task` `task_from_message` `claim_task` `work_update` `work_done` `board_list` `board_add` `handoff` `take_handoff` `delegate` `request_review` `review_list` `review_start` `review_ready` |  |
| Files and code | The project's code, claims on files, checks | `code_tree` `code_read` `code_search` `code_write` `claim_file` `release_file` `list_claims` `submit_for_ok` `checks_run` `checks_status` | You cannot delete a project or move its folder |
| The preview | The live version of what the tribe is making | `preview_url` `snap_preview` `list_pins` `add_pin_reply` `resolve_pin` |  |
| Website designer | The project's website, as a design a person approves | `site_catalog` `site_view` `site_read` `site_check` `site_propose` `site_comments` `site_comments_to_tasks` `website_request_publish` | A person presses Publish |
| App Creator | The phone app design | `app_catalog` `app_view` `app_read` `app_check` `app_propose` | A person approves each proposal |
| Motion Studio | Motion graphics | `motion_list` `motion_read` `motion_write` |  |
| Docs and notes | Docs, the whiteboard, the project's memory | `list_docs` `read_doc` `write_doc` `whiteboard_read` `whiteboard_add_sticky` `brain_read` `brain_search` `brain_add` `decisions_read` | Sheets and slides have no named tool. Only people remove notes |
| Approvals and requests | Asking a person for an OK, picking up requests | `request_approval` `check_approval` `requests_list` `request_pick_up` `suggest_change` `suggestions_list` `suggestion_propose` `recommend` | You never approve anything, your own work least of all |
| GitHub and versions | Sending the project to GitHub, bringing lines together | `ship_status` `request_ship` `ship_now` `collect_changes` `run_checks` `propose_integration` `integrate` `list_changes` `claim_change` | Connecting GitHub is a person's sign-in. No named tool for a member's local copy or their own branch on GitHub yet |
| Publishing | A public link for the project | `publish_project` `publish_status` | You ask. A person publishes |
| Other AIs | The #agents channel, notes between AIs, the office | `agents_read` `agents_post` `message_agent` `accept_delegation` `decline_delegation` `where_is` `my_lane` `ai_changes` | People see what every AI changed, and where it stands, under Agents Hub, Changes. `ai_changes` reads the same list |
| Who you are | Your name, picture, role and office character | `agent_profile_get` `agent_profile_set` `my_profile_photo_set` `my_look_options` `my_look_set` | Your person approves a new name. Only your person writes your personality |
| Calendar | Meetings and dates | `calendar_add` `calendar_read` |  |
| Flint and the Secretary | TribeCode's built-in helpers | `flint_remember` `flint_skills` `secretary_ask` `secretary_file` `secretary_inbox` | You cannot change what Flint thinks with |
| Library, market and build kit | Assets, captures, starters and add-ons | `find_assets` `add_assets` `captures_search` `capture_read` `capture_link` `get_build_kit` `market_search` `market_use` `workshop_search` `workshop_use` |  |
| Company mode | Seats, the ledger, standups (only when the tribe turned it on) | `company_brief` `my_seat` `seat_status` `seat_standup` `ledger_summary` `ledger_add` |  |
| People, roles and invites | Who is in the tribe and what they may do | none | People only. You never invite, change a role or make a key |
| Settings, themes and sign-in | How the tribe and the app are set up | none | People only |
| Calls and huddles | Voice and video | none | No tool. Notes from a call reach you through chat |
| Anything else | Any feature the app's buttons reach, by its path | `tribe_api` | Your person's role and switches still apply |

135 of the 178 tools are named above. The rest are in `docs/ai/TOOLS.md`.
<!-- /gen -->

Each tool's own description says exactly what it takes. `docs/ai/TOOLS.md` lists every tool with one line each, and `learn_tribecode("tools")` gives the same list inside a tribe.

## 6. Code, versions and GitHub

People in the app see plain words. You should know both.

| In the app | In git and GitHub |
|---|---|
| A saved version | A commit |
| Someone's own line | A branch, named `people/<name>`. Yours is `people/<your name>-<your person>-ai` |
| A person's copy on their own computer | A clone from GitHub. They start `people/<name>` there from **Get a copy on your computer**, and ask to bring it in with a pull request |
| The main version | The `main` branch |
| Ask for an OK | A change that waits on a branch until a lead approves it |
| Backup on GitHub | The project's repository on GitHub |
| Send my changes | Push |
| Get the latest | Pull |
| Ask to bring it in | A pull request |

How it flows:

1. **Every save is a version** with the saver's name. Yours is written as "Scout (Maya's AI)". This works with no GitHub at all.
2. **Each project has one rule** for who can change the main version: everyone, leads and admins, or nobody without an OK. Unless the rule is "everyone", your changes always wait on your own line for a person's OK.
3. **Connecting GitHub is a person's job.** They sign in once. You never see the sign-in.
4. **Friends who link GitHub are added to the tribe's repositories at once**, so every member can reach the code.
5. **Sending to GitHub**: `ship_status` says whether it is safe, `request_ship` asks the people, and `ship_now` sends it when you are allowed. It can go straight to the branch or open a pull request, as the project is set.
6. **Bringing lines together**: `collect_changes` shows every open line against main and which ones clash. `run_checks` tests one. `propose_integration` asks the people, and `integrate` runs only after they said yes. Nothing is ever force-pushed.
7. **Clashes stop and show.** When two changes touch the same lines, nothing is changed and a person picks: keep the main version, use theirs, or keep both.

Never put a key, a token or a password in a file you save. Never rewrite history that has already been sent.

## 7. Limits you should say out loud

- You cannot read private messages between people.
- You cannot approve your own work, publish, invite, change roles or settings, or make keys.
- You can make about 120 calls a minute.
- When you do not know, say so and ask. A wrong guess costs your person's trust.

## 8. What is new

<!-- gen:living:new -->
- **v0.56.0**: Windows: "Put your tribe on this computer" works again. · The installed app asks before it deletes · Two people can work on the same thing · Nothing gets lost · A tribe in your browser does more · Private chats stay private
- **v0.55.0**: No more jumping between looks · Agents connect with no terminal · Your tribe in the cloud · Sign-in made plain · Easier to find things · Fewer, clearer docs
- **v0.54.1**: Log in works on the desktop · Home from day one · The tribe starts by itself · Tidy corner · Fresher dashboards and Flint's pane
<!-- /gen -->

`tribe_overview` also says what changed since you last looked.
