# Codegeist 2026 — Devpost submission draft (ShipCheck)

> **Status: SUBMITTED 2026-12-15** —
> https://devpost.com/software/shipcheck-release-readiness-for-jira-eum2ob
> (Submitted 5/5, editable until 22 Dec 2026 15:00 EST). Forge app
> deployed to production, installed on chesterhuang612138.atlassian.net,
> installation link + App ID in the submission. This file now holds the
> current Devpost copy; update Devpost from here after each improvement
> round.
> Official page: https://codegeist2026.devpost.com/
> Deadline: **Tuesday 22 December 2026, 12:00 PM PT = 3:00 PM ET**
> (verified 2026-12-06, see VERIFICATION.md).

## Devpost form fields (copy-paste)

- **Title:** ShipCheck — Release Readiness for Jira
- **Tagline:** Can we ship? One score, every point explained.
- **Category:** Apps for Software Teams
- **Bonus prize entered:** Best Agents — Rovo/Assignable agents (the
  Devpost form allows one bonus selection). MCP and Teamwork Graph
  evidence is in the About text and below. Marketplace: not entered.
- **Demo video (public YouTube, < 5 min):** https://youtu.be/xe_RVSXfyCk (81 seconds, American-accent narration)
- **Installation link:** in the Devpost submission (Sharing with anyone, Jira). App ID `f8dd5786-669a-4a4d-b776-b1e77daa4ddb`.
- **GitHub repo:** https://github.com/chesterhuang612138-stack/shipcheck-codegeist-2026

## Project description (Devpost "About" text)

### Inspiration

Every release meeting asks the same question — "Can we ship?" — and
nobody can answer it without digging through Jira for an hour: which
issues are blocked, what's overdue, what's stuck in review, what has no
owner. The answer usually ends up a vibe. We wanted arithmetic.

### What it does

ShipCheck reads a Jira release (issues, statuses, priorities, assignees,
due dates, PR state, docs links, blocked-by links) and computes a 0–100
readiness score: blocked work −12, overdue −6, review backlog −5,
high-priority open −4, unassigned −3, stale −3, open PRs −2, missing
docs −2, no estimate −1, each rule capped so no single pattern can zero
the score. The result is a grade (A/B/C/D), a verdict, and an action
list sorted by impact — every point lost traced to the exact issue
behind it.

Then it answers the follow-up question — "what do we fix first?" — with
a **fastest path to shippable**: ShipCheck simulates fixing one problem
at a time, re-scoring the release after each simulated fix, and picks
the order that buys the most points first. Because each step is a real
re-score, caps and knock-on effects are exact: finishing high-priority
work also clears its blocked and overdue penalties, and creates
missing-docs debt — the simulation shows both. A messy release scoring
27/100 reaches 91 in five quoted steps, each with its point gain.

It also reads the blocked-by links as a graph: the **root blocker**
holding up the most other work, the longest blocking chain, the order
to unblock in, and **dependency cycles** — work that can never start
until someone breaks the loop. A blocker link to a finished issue no
longer counts as blocked, and custom workflow statuses ("Shipped",
"Verified") are recognised through Jira's status category.

Every report also carries data-completeness percentages (estimates,
due dates, docs links) and a **confidence band** — "27/100, plausibly
24–30 on this data" — so a score built on thin data reads as a floor,
not a promise. A release over 500 issues is flagged as scored on its
500 most recently updated issues rather than silently presented as
whole. ShipCheck also names **who is carrying the release** (owner
load per assignee, bottleneck first, unassigned included), offers a
**what-if simulator** in the standalone demo (tick the fixes you will
actually do; each is re-scored for real), and drafts **Markdown release notes** — shipped
work, known blocked issues, verdict — ready to paste into Confluence.

ShipCheck lives where the work is: a Jira issue panel that leads with
that issue's own deductions, blockers and dependents, a Jira project
page, and a Rovo agent that answers "Can we ship this release?",
"What's the fastest path to shippable?" and "Draft the release notes"
from live Jira context, quoting exact point gains. The same release is
exposed as a Teamwork Graph (goal / work / people / decision nodes)
and as MCP tools (`get_release_readiness`, `list_release_blockers`,
`get_fastest_path`, `get_teamwork_graph`, `get_release_notes`) that
agents can query.

### How we built it

Atlassian Forge app (UI Kit panel + project page, resolvers, Rovo agent
with five GET actions, `rovo:mcp` module) reading live Jira data via
paginated JQL search — as the viewing user (app identity only when a
Rovo/MCP action has no user context; empty results never escalate),
read-only scopes only. The scoring engine is pure, deterministic and
dependency-free; the identical file runs in the Forge app, a standalone
zero-dependency demo, and a 66-test suite, so the scores in the video
are the scores the installed app computes (its closing test count
predates the current 66-test suite). No Atlassian account handy?
`npm test` and `npm run demo` in the repo run the same engine.

### Challenges we ran into

Jira issues don't carry Bitbucket PR state, story-point field IDs vary
per site, and every team names its Done status differently. We mapped
PR state from labels, accepted a `points:<n>` label fallback, and
trusted Jira's status category over status names — and documented each
mapping honestly in the code instead of pretending the data is cleaner
than it is. If Jira returns no issues, the panel shows clearly flagged
sample data rather than a blank screen; it never pretends sample data
is live.

### Accomplishments that we're proud of

An explainable score a team lead can argue with productively: every
point names its rule and its issues. A fastest-path simulation that is
exact rather than penalty arithmetic. Cycle detection that catches the
release that can literally never start. And one engine, three surfaces
(Jira UI, Rovo agent, MCP), zero drift between them.

### What we learned

Caps matter: without them one bad pattern zeroes the score and teams
stop trusting it. Knock-on effects matter more: the cheapest fix on
paper is often not the cheapest after re-scoring, which is exactly why
the simulation exists.

### What's next for ShipCheck

Score trend over time (is this release getting readier or rotting?),
per-version comparison, configurable rule weights per team, and
publishing the release-notes draft straight to a Confluence page.
Marketplace listing after the hackathon.

Built with: Atlassian Forge, Jira REST API (JQL), Rovo agent, Teamwork
Graph model, MCP tools, Node.js.

## How it meets the technology requirement (Devpost "technology" field)

The app is built on Atlassian Forge (`forge-app/manifest.yml`) and
integrates with Jira (live paginated JQL search via `@forge/api`, issue
panel + project page modules, read-only scopes), Rovo (a `rovo:agent`
module wired to five real GET actions), MCP (the same actions exposed
through `rovo:mcp`), and the Teamwork Graph (the release mapped to
goal/work/people/decision nodes and edges). The deterministic scoring
engine, fastest-path simulation and dependency analysis are covered by
66 automated tests. Deployed to production and installed on a live Jira
Cloud site; judges install from the installation link.

## Instructions for judges (paste into Devpost "testing instructions")

1. Open the installation link above while signed in as a Jira site admin
   and install ShipCheck onto your Jira Cloud site (read-only scopes:
   `read:jira-work`, `read:jira-user`).
2. Open any Jira project: ShipCheck appears as a project page
   ("ShipCheck Release Readiness") and on issues as a panel
   ("ShipCheck — can we ship?"). A project with real issues scores live
   data; an empty project shows clearly flagged demo data.
3. To see a meaningful score fast, create a few issues: one Blocked
   (link it "is blocked by" another open issue), one overdue, one High
   priority still open, one unassigned — then re-open the ShipCheck
   project page and watch the score, the fastest path, and the root
   blocker change.
4. Rovo: open the "ShipCheck Release Agent" and ask "Can we ship this
   release?", "What is the fastest path to a shippable release?" or
   "Draft the release notes" (add your project key, e.g. "for project
   ABC").
5. MCP: the same five tools (`get-release-readiness`,
   `list-release-blockers`, `get-fastest-path`, `get-teamwork-graph`,
   `get-release-notes`)
   are exposed via the app's `rovo:mcp` module; a site admin can enable
   external exposure in Atlassian Administration, then connect an MCP
   client to `https://mcp.atlassian.com/forge/f8dd5786-669a-4a4d-b776-b1e77daa4ddb`.
6. No Atlassian account handy? `npm test` (66 tests) and `npm run demo`
   in the GitHub repo run the identical engine standalone, including
   the fastest-path simulation and dependency-cycle detection.

## Bonus prize evidence

- **Best Agents — Rovo/Assignable agents (entered):** `rovo:agent`
  module wired to five real GET `action` modules; handlers in
  `forge-app/src/index.js` run the engine on live Jira data and return
  quotable summaries, including exact fastest-path point gains and
  dependency-cycle warnings. The agent prompt forbids inventing issues
  or scores and requires flagging demo data.
- **Best app with Atlassian MCP:** `rovo:mcp` module in
  `forge-app/manifest.yml` exposes the same five actions as MCP tools.
- **Best apps with Teamwork Graph integration:** `src/graph.js` maps any
  release to goal/work/people/decision nodes and
  PART_OF/OWNS/BLOCKED_BY/DEPENDS_ON edges; exposed via the
  `get-teamwork-graph` action and visualised in the demo. Honest note:
  this is a Teamwork-Graph-shaped model built from live Jira data, not
  live Teamwork Graph API calls.
- **Best Marketplace published app:** not entered.

## Submission checklist — all done 2026-12-15 (kept for the record)

1. [x] GitHub repo: create public repo `shipcheck-codegeist-2026` under
       chesterhuang612138-stack (the GitHub App integration cannot create
       repos — 403 — so this is a browser click), then push this folder's
       text files. Target URL:
       https://github.com/chesterhuang612138-stack/shipcheck-codegeist-2026
       Screenshots also go to the Devpost gallery; video to YouTube.
2. [x] **Atlassian (free, no payment):** sign up / sign in at
       developer.atlassian.com and create a free Cloud developer site if
       you don't have one. Then in a terminal:
       `npm install -g @forge/cli` → `forge login` (browser opens, you
       click approve) → `cd forge-app && npm install` → `forge register`
       → `forge lint` → `forge deploy` → `forge install` (pick your site)
       → `forge deploy -e production`.
3. [x] **Installation link:** developer console → ShipCheck app →
       Distribution → Edit → **Sharing** (not "Sharing within
       organization") → fill details (privacy:
       https://github.com/chesterhuang612138-stack/shipcheck-codegeist-2026/blob/main/PRIVACY.md
       support:
       https://github.com/chesterhuang612138-stack/shipcheck-codegeist-2026/blob/main/SUPPORT.md)
       → Save → Installation link → select **Jira** → copy link.
       Test it once yourself (open link, install) before submitting.
4. [x] **YouTube:** v4 uploaded **Public** (81 s, American-accent
       narration): https://youtu.be/xe_RVSXfyCk — link swapped into the
       Devpost submission. (v3 111 s: https://youtu.be/MIg_r3DRnSM)
5. [x] **Devpost:** sign in (GitHub login works), open
       https://codegeist2026.devpost.com/ , register for the hackathon,
       create submission, paste the fields/texts above, category
       "Apps for Software Teams", select the Best Agents bonus
       (form allows one; MCP/Teamwork Graph covered in text),
       upload screenshots from `screenshots/`, submit **before
       22 Dec 2026, 3:00 PM ET**.
6. [x] Real issues seeded on the developer site (SHIP project, 9 issues):
       live score 84/100 grade B, confidence high — judges see live data,
       not the flagged demo fallback.
