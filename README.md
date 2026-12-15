# ShipCheck — Release Readiness for Jira

**Codegeist 2026 entry · Category: Apps for Software Teams · Atlassian Forge**

> Every release meeting asks the same question — *"Can we ship?"* — and nobody
> can answer it without digging through Jira for an hour. ShipCheck answers it
> in one number, and proves the number: a 0–100 readiness score for any Jira
> release, with every point lost traced to the exact issue behind it.

## What it does

- **One score, fully explained.** Starting from 100, ShipCheck subtracts
  points for blocked, overdue, in-review, high-priority-open, unassigned,
  stale, unapproved-PR, missing-docs and unestimated work. Each rule is
  capped so one bad pattern can't zero the score alone. The result is a
  grade (A/B/C/D) and a verdict: *Ship it / Almost ready / At risk /
  Not ready — blocked*.
- **A to-do list, not just a number.** Actions are sorted by impact
  ("Clear the review queue first — chase reviewers today…") with the
  affected issue keys attached.
- **Where it lives:** a Jira **issue panel** ("ShipCheck — can we ship?")
  and a Jira **project page** with the full breakdown, plus a **Rovo agent**
  ("Can we ship this release?") that answers from live Jira context.
- **Teamwork Graph view:** the same release mapped to graph nodes —
  goal / work / people / decision — and edges
  (`PART_OF` / `OWNS` / `BLOCKED_BY` / `DEPENDS_ON`).
- **MCP tools:** `get_release_readiness`, `list_release_blockers`,
  `get_teamwork_graph` — so Rovo agents and other AI tools can query the
  same engine.

## How it meets the Codegeist 2026 brief

| Brief requirement | How ShipCheck meets it |
|---|---|
| App built on Atlassian's **Forge** platform | `forge-app/` — manifest, resolvers, UI Kit frontend |
| Integrates with ≥1 Atlassian product/capability | **Jira** (JQL search, issue panel, project page), **Rovo** agent, **Teamwork Graph** mapping |
| Category: Apps for Software Teams | Release readiness for dev teams: smarter triage, deployment awareness |
| Uses connected context to help teams ship with confidence | Score + actions are computed from live Jira context, not static data |
| Installation link for judges | Production deploy + developer-console Sharing — see "Deploy to Forge" below |
| Demo video (< 5 min, public YouTube) | `demo-video.mp4` (< 3 min) uploaded to YouTube for the submission |
| Judging: tech 20% / design 20% / impact 20% / innovation 20% / presentation 20% | Real working engine (14 tests), complete product UX, real problem, novel explainable scoring, scripted end-to-end demo |

## Screenshots

Real demo-dashboard captures (messy release 27/D, clean release 100/A,
blocked release) are in the Devpost submission gallery and the demo
video; run `npm run demo` to see the same dashboard live.

## The scoring rules

| Rule | Per issue | Cap | Why it matters |
|---|---|---|---|
| Blocked issues | −12 | −24 | Nothing ships while work is blocked |
| Overdue open work | −6 | −18 | Due date passed, still open |
| Review / PR changes requested | −5 | −15 | Review queue is the usual bottleneck |
| High-priority work still open | −4 | −16 | Highest/High must be done or descoped |
| Unassigned open issues | −3 | −12 | No owner = no progress |
| Stale open issues (>7 days) | −3 | −12 | No update = not real work |
| PR open, not approved | −2 | −10 | Stale PRs rot and conflict |
| Done work missing docs link | −2 | −8 | "Done" without docs isn't done |
| Open work with no estimate | −1 | −5 | Unestimated scope can't be planned |

Grades: **≥90 A — Ship it** · **75–89 B — Almost ready** · **60–74 C — At risk** · **<60 D — Not ready**.

## Run it (no Atlassian account needed)

```bash
npm test          # 14 tests — scoring engine, caps, grades, graph, Forge sync, manifest wiring
npm run demo      # → http://localhost:4173
```

The demo is a zero-dependency Node server + interactive dashboard with three
scenarios: **Checkout v2.4** (messy real-world release, 27/D), **Blocked
release** (23/D), **Clean release** (100/A). APIs:

- `GET /api/readiness?scenario=checkout-v24`
- `GET /api/graph?scenario=checkout-v24`
- `GET /mcp/tools` · `POST /mcp/invoke` (`get_release_readiness`, `list_release_blockers`, `get_teamwork_graph`)

## Deploy to Forge (Chester — free Atlassian developer account)

```bash
npm install -g @forge/cli
forge login           # free Atlassian account (developer site, no payment)
cd forge-app
npm install
forge register        # fills in app.id in manifest.yml
forge lint            # validate manifest + Rovo agent/MCP wiring
forge deploy          # development environment, for your own testing
forge install         # pick your free Atlassian Cloud developer site
forge deploy -e production   # judges install from production
```

Then create the **installation link** in the Atlassian developer console:
open the app, **Distribution**, **Edit**, choose **Sharing** (not
"Sharing within organization" — judges are outside your org), fill in the
app details (privacy policy: `PRIVACY.md`, support: `SUPPORT.md` in this
repo), **Save**, then under **Installation link** select **Jira** and copy
the link into the Devpost submission. A Jira site admin opens the link to
install.

Forge source layout: `manifest.yml` (Jira panel + project page + Rovo agent),
`src/index.js` (resolvers: live JQL → `scoreRelease`), `src/frontend.jsx`
(UI Kit panel), `src/readiness.js` + `src/graph.js` (mirrored from repo
`src/` — `npm run sync-forge` keeps them identical; tests enforce it).

**Jira field mapping (best-effort, documented in `src/index.js`):** PR status
is read from labels (`pr-open` / `pr-approved` / `pr-changes` /
`pr-merged`); docs linkage from Confluence issuelinks or a `docs` label;
story points from `customfield_10016` or a `points:<n>` label. If Jira
returns no issues, the panel shows flagged sample data instead of a blank
screen — it never pretends sample data is live data.

## Bonus prizes — honest status

| Bonus ($1,500 × 6 each) | Status |
|---|---|
| Best Agents — Rovo/Assignable agents | **Implemented** — `rovo:agent` with prompt + starters, wired to three real `action` modules (`get-release-readiness`, `list-release-blockers`, `get-teamwork-graph`, all GET) whose handlers run the scoring engine on live Jira data. |
| Best app with Atlassian MCP | **Implemented** — `rovo:mcp` module exposes the same three actions as MCP tools (endpoint `https://mcp.atlassian.com/forge/<appId>` after install; a site admin enables external exposure). The standalone demo mirrors them at `/mcp/tools` + `/mcp/invoke`. |
| Best apps with Teamwork Graph integration | **Implemented** — `src/graph.js` maps any release to goal/work/people/decision nodes + edges; demo visualises it; Forge resolver `getTeamworkGraph` exposes it. Live TWG API calls need a tenant token at deploy time. |
| Best Marketplace published app | **Not attempted** — Marketplace review takes time and is out of scope for this entry; skip it rather than fake it. |

## What is tested vs. what is not (please read before judging)

- ✅ **Tested here:** scoring engine + manifest wiring (14 tests, CI on
  GitHub Actions), demo server + APIs (smoke-tested with curl), manifest
  YAML validity, resolver JS syntax, Forge-core sync, screenshots rendered
  from the real demo dashboard.
- ⚠️ **Not yet tested live:** `forge deploy` / `forge install` against a
  real Atlassian developer site, the UI Kit panel rendering inside Jira,
  and the Rovo agent's live answers — these need the developer's Atlassian
  login, so they happen at deploy time; `forge lint` is the first gate.
  The manifest wiring follows the current Forge docs for `rovo:agent`,
  `action`, and `rovo:mcp` modules.
- 🎥 **Video:** `demo-video.mp4` (< 3 min, real demo footage + narration)
  is uploaded to YouTube as public for the submission.

## Project structure

```
├── src/                  # pure engine: readiness.js, graph.js, sample-data.js
├── test/                 # node:test suite (14 tests)
├── demo/                 # zero-dep demo server + dashboard (public/)
├── forge-app/            # the real Forge app (manifest, resolvers, UI Kit)
│   └── src/              # index.js, frontend.jsx, sample.js + mirrored core
├── scripts/              # sync-forge-core.mjs (keeps Forge core identical)
├── screenshots/          # real demo-dashboard captures (Devpost gallery)
├── demo-video.mp4        # <3 min demo video (YouTube submission)
├── LICENSE               # MIT
├── PRIVACY.md / SUPPORT.md  # for the Forge distribution form
├── README.md             # this file
├── DEMO_SCRIPT.md        # demo video script / narration
├── SUBMISSION.md         # Devpost submission text + checklist
└── VERIFICATION.md       # official-brief verification log
```

## License

MIT — free to use, no payment, no wallet, no purchase needed to enter or win
(Codegeist 2026: "No purchase or payment is necessary to enter or win").
