# Codegeist 2026 — Devpost submission draft (ShipCheck)

> **Status: READY TO SUBMIT once the three links below are filled in.**
> Code, tests, screenshots and video are done; the remaining steps are
> account logins only Chester can click (Atlassian, YouTube, Devpost).
> Official page: https://codegeist2026.devpost.com/
> Deadline: **Tuesday 22 December 2026, 12:00 PM PT = 3:00 PM ET**
> (verified 2026-12-06, see VERIFICATION.md).

## Devpost form fields (copy-paste)

- **Title:** ShipCheck — Release Readiness for Jira
- **Tagline:** Can we ship? One score, every point explained.
- **Category:** Apps for Software Teams
- **Bonus prizes entered:** Best Agents — Rovo/Assignable agents; Best app
  with Atlassian MCP; Best apps with Teamwork Graph integration.
  (Marketplace bonus: NOT entered — see README.)
- **Demo video (public YouTube, < 5 min):** [paste YouTube link — file is `demo-video.mp4`, 86 seconds, ready to upload]
- **Installation link:** [paste Forge installation link — production deploy + developer-console Sharing, see checklist]
- **GitHub repo:** https://github.com/chesterhuang612138-stack/shipcheck-codegeist-2026

## Project description (Devpost "About" text)

ShipCheck answers the question every release meeting asks — "Can we ship?" —
with one score and the proof behind it. It reads a Jira release (issues,
statuses, priorities, assignees, due dates, PR state, docs links) and computes
a 0–100 readiness score: blocked work −12, overdue −6, review backlog −5,
high-priority open −4, unassigned −3, stale −3, open PRs −2, missing docs −2,
no estimate −1, each rule capped so no single pattern can zero the score.
The result is a grade (A/B/C/D), a verdict, and an action list sorted by
impact, so a team lead knows exactly what to fix first.

It lives where the work is: a Jira issue panel, a Jira project page, and a
Rovo agent that answers "Can we ship this release?" from live Jira context.
The same release is exposed as a Teamwork Graph (goal / work / people /
decision nodes) and as MCP tools (`get_release_readiness`,
`list_release_blockers`, `get_teamwork_graph`) that agents can query.

Built with: Atlassian Forge, Jira REST API (JQL), Rovo agent, Teamwork Graph
model, MCP-style tools, Node.js (zero-dependency demo + scoring engine).

## How it meets the technology requirement (Devpost "technology" field)

The app is built on Atlassian Forge (`forge-app/manifest.yml`) and integrates
with Jira (live JQL search via `@forge/api`, issue panel + project page
modules), Rovo (a `rovo:agent` module with a release-readiness prompt), and
the Teamwork Graph (the release is mapped to graph nodes/edges and exposed
through a `getTeamworkGraph` resolver). The scoring engine is deterministic
and dependency-free, covered by 14 automated tests.

## Instructions for judges (paste into Devpost "testing instructions")

1. Open the installation link above while signed in as a Jira site admin
   and install ShipCheck onto your Jira Cloud site (read-only scopes:
   `read:jira-work`, `read:jira-user`).
2. Open any Jira project: ShipCheck appears as a project page
   ("ShipCheck Release Readiness") and on issues as a panel
   ("ShipCheck — can we ship?"). A project with real issues scores live
   data; an empty project shows clearly flagged demo data.
3. To see a meaningful score fast, create a few issues: one Blocked, one
   overdue, one High priority still open, one unassigned — then re-open
   the ShipCheck project page and watch the score and action list change.
4. Rovo: open the "ShipCheck Release Agent" and ask "Can we ship this
   release?" (add your project key, e.g. "for project ABC").
5. MCP: the same three tools (`get-release-readiness`,
   `list-release-blockers`, `get-teamwork-graph`) are exposed via the
   app's `rovo:mcp` module; a site admin can enable external exposure in
   Atlassian Administration, then connect an MCP client to
   `https://mcp.atlassian.com/forge/<appId>`.
6. No Atlassian account handy? `npm test` (14 tests) and `npm run demo`
   in the GitHub repo run the identical scoring engine standalone.

## Bonus prize evidence

- **Best Agents — Rovo/Assignable agents:** `rovo:agent` module wired to
  three real GET `action` modules; handlers in `forge-app/src/index.js`
  (`getReleaseReadinessAction`, `listReleaseBlockersAction`,
  `getTeamworkGraphAction`) run the engine on live Jira data and return
  quotable summaries. Shown in the video (agent + actions section).
- **Best app with Atlassian MCP:** `rovo:mcp` module in
  `forge-app/manifest.yml` exposes the same three actions as MCP tools.
- **Best apps with Teamwork Graph integration:** `src/graph.js` maps any
  release to goal/work/people/decision nodes and
  PART_OF/OWNS/BLOCKED_BY/DEPENDS_ON edges; exposed via the
  `get-teamwork-graph` action and visualised in the demo (video + repo
  screenshots). Honest note: this is a Teamwork-Graph-shaped model built
  from Jira data, not live Teamwork Graph API calls.
- **Best Marketplace published app:** not entered.

## Chester's checklist (only login clicks are yours — everything else is done)

1. [ ] GitHub repo: create public repo `shipcheck-codegeist-2026` under
       chesterhuang612138-stack (the GitHub App integration cannot create
       repos — 403 — so this is a browser click), then push this folder's
       text files. Target URL:
       https://github.com/chesterhuang612138-stack/shipcheck-codegeist-2026
       Screenshots/video are binary and go to Devpost/YouTube, not git.
2. [ ] **Atlassian (free, no payment):** sign up / sign in at
       developer.atlassian.com and create a free Cloud developer site if
       you don't have one. Then in a terminal:
       `npm install -g @forge/cli` → `forge login` (browser opens, you
       click approve) → `cd forge-app && npm install` → `forge register`
       → `forge lint` → `forge deploy` → `forge install` (pick your site)
       → `forge deploy -e production`.
3. [ ] **Installation link:** developer console → ShipCheck app →
       Distribution → Edit → **Sharing** (not "Sharing within
       organization") → fill details (privacy:
       https://github.com/chesterhuang612138-stack/shipcheck-codegeist-2026/blob/main/PRIVACY.md
       support:
       https://github.com/chesterhuang612138-stack/shipcheck-codegeist-2026/blob/main/SUPPORT.md)
       → Save → Installation link → select **Jira** → copy link.
       Test it once yourself (open link, install) before submitting.
4. [ ] **YouTube:** upload `demo-video.mp4` (86 s) as **Public**, title
       "ShipCheck — Release Readiness for Jira (Codegeist 2026)".
       Paste the link above. Check it plays signed-out.
5. [ ] **Devpost:** sign in (GitHub login works), open
       https://codegeist2026.devpost.com/ , register for the hackathon,
       create submission, paste the fields/texts above, category
       "Apps for Software Teams", tick the three bonus prizes
       (Rovo agents / Atlassian MCP / Teamwork Graph — NOT Marketplace),
       upload screenshots from `screenshots/`, submit **before
       22 Dec 2026, 3:00 PM ET** (aim Sunday 21 Dec).
6. [ ] Optional but valuable: put a few real issues (one Blocked, one
       overdue, one High-priority open, one unassigned) on the developer
       site first, so judges see live data, not the flagged demo fallback.
