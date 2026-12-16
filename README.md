# ShipCheck — Release Readiness for Jira

**Codegeist 2026 entry · Category: Apps for Software Teams · Atlassian Forge**

> Every release meeting asks the same question — *"Can we ship?"* — and nobody
> can answer it without digging through Jira for an hour. ShipCheck answers it
> in one number, proves the number, and then answers the follow-up — *"what do
> we fix first?"* — by simulating each fix and showing the fastest path to a
> shippable grade, point by point.

**Submitted to Codegeist 2026** (Apps for Software Teams):
[Devpost project](https://devpost.com/software/shipcheck-release-readiness-for-jira-eum2ob) ·
[81-second demo video](https://youtu.be/xe_RVSXfyCk) ·
Forge app deployed to production and installed on a live Jira Cloud site;
judges install from the installation link in the Devpost submission.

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
- **Fastest path to shippable.** ShipCheck simulates fixing one problem
  at a time — each step is a real re-score of the mutated release, so
  caps and knock-on effects are exact (finishing high-priority work also
  clears its blocked/overdue penalties; it also creates missing-docs
  debt, and the simulation shows that too). Greedy by points bought:
  Checkout v2.4 goes 27 → 91 in 5 steps, each step quoted with its gain.
- **Dependency truth, not just status.** Blocked-by links are analysed
  as a graph: the root blocker holding up the most work (transitive
  dependents), the longest blocking chain, the order to unblock in —
  and dependency **cycles**, work that can never start until someone
  breaks the loop. A blocker link to a Done issue no longer counts as
  blocked; custom workflow statuses are recognised via Jira's status
  category, so "Shipped" counts as done.
- **Honest about thin data.** Every report carries data-completeness
  percentages (estimates, due dates, docs links) and a **confidence
  band** — "27/100, plausibly 24–30 on this data" — so a score built on
  missing estimates reads as a floor, not a promise. Releases over 500
  issues are scored on the 500 most recently updated and flagged as
  partial, never silently whole.
- **What-if simulator (standalone demo + engine API).** Tick the fixes
  you are actually willing to do and ShipCheck re-scores the release
  for real after each one (`POST /api/simulate` in the demo),
  exact gains and knock-on effects included.
- **Who is carrying this release.** Owner load per assignee (open /
  high-priority / blocked / overdue / points, unassigned included) with
  the bottleneck owner named.
- **Release-notes draft.** In Jira, show the draft in the panel (or ask
  Rovo) — it turns the
  report into Markdown release notes — shipped work, known blocked
  issues, verdict and confidence — ready to paste into Confluence.
- **Where it lives:** a Jira **issue panel** ("ShipCheck — can we ship?")
  that leads with *this issue's* deductions, blockers and dependents, a
  Jira **project page** with the full breakdown, plus a **Rovo agent**
  ("Can we ship this release?") that answers from live Jira context.
- **Teamwork Graph model:** the same release mapped to graph nodes —
  visualised in the standalone demo, exposed in Forge via the
  `getTeamworkGraph` resolver / MCP tool —
  goal / work / people / decision — and edges
  (`PART_OF` / `OWNS` / `BLOCKED_BY` / `DEPENDS_ON`).
- **MCP tools:** `get_release_readiness`, `list_release_blockers`,
  `get_fastest_path`, `get_teamwork_graph`, `get_release_notes` — so Rovo agents and other AI
  tools can query the same engine. The Rovo agent answers "can we
  ship?", "what's blocking us?", "what's the fastest path to
  shippable?" and "draft the release notes" with exact point gains
  quoted from the simulation.

## How it meets the Codegeist 2026 brief

| Brief requirement | How ShipCheck meets it |
|---|---|
| App built on Atlassian's **Forge** platform | `forge-app/` — manifest, resolvers, UI Kit frontend |
| Integrates with ≥1 Atlassian product/capability | **Jira** (JQL search, issue panel, project page), **Rovo** agent, **Teamwork Graph** mapping |
| Category: Apps for Software Teams | Release readiness for dev teams: smarter triage, deployment awareness |
| Uses connected context to help teams ship with confidence | Score + actions are computed from live Jira context, not static data |
| Installation link for judges | Production deploy + developer-console Sharing — see "Deploy to Forge" below |
| Demo video (< 5 min, public YouTube) | [81 seconds, public](https://youtu.be/xe_RVSXfyCk) — American-accent narration, captions burned in |
| Judging: tech 20% / design 20% / impact 20% / innovation 20% / presentation 20% | Real working engine (66 tests), complete product UX, real problem, novel explainable scoring, scripted end-to-end demo |

## Screenshots

The gallery leads with a **live Jira capture** (SHIP project, 84/B,
confidence high, fastest path to 96/A), followed by demo-dashboard
captures (messy release 27/D with fastest path and
what-if simulator, clean release 100/A, blocked release with dependency
cycle, owner load + release notes, Teamwork Graph + MCP, architecture) are in the
Devpost submission gallery (`screenshots/00-live-jira-ship-84.png` is
the live capture); run `npm run demo` to see the same dashboard live.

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
npm test          # 66 tests — scoring engine, caps, grades, graph, Forge sync, manifest wiring
npm run demo      # → http://localhost:4173
```

The demo is a zero-dependency Node server + interactive dashboard with three
scenarios: **Checkout v2.4** (messy real-world release, 27/D), **Blocked
release** (23/D), **Clean release** (100/A). APIs:

- `GET /api/readiness?scenario=checkout-v24`
- `GET /api/graph?scenario=checkout-v24`
- `POST /api/simulate` `{scenario, fixes: [ruleIds]}` — what-if re-score
- `GET /mcp/tools` · `POST /mcp/invoke` (`get_release_readiness`, `list_release_blockers`, `get_fastest_path`, `get_teamwork_graph`, `get_release_notes`)

## Deploy to Forge (reproduce it — free Atlassian developer account)

The submitted app is already deployed to production; these are the steps to reproduce that deployment from this repo.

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
`src/index.js` (resolvers: live JQL → `scoreRelease`), `src/mapping.js`
(Jira→ShipCheck issue mapping, unit-tested), `src/frontend.jsx`
(UI Kit panel), `src/readiness.js` + `src/graph.js` (mirrored from repo
`src/` — `npm run sync-forge` keeps them identical; tests enforce it).

**Jira field mapping (best-effort, documented in `forge-app/src/mapping.js`):** PR status
is read from labels (`pr-open` / `pr-approved` / `pr-changes` /
`pr-merged`); docs linkage from a `docs` label or a Confluence-named issue link;
story points from `customfield_10016` or a `points:<n>` label. If Jira
returns no issues, the panel shows flagged sample data instead of a blank
screen — it never pretends sample data is live data.

## Bonus prizes — honest status

| Bonus ($1,500 each, 6 winners per bonus) | Status |
|---|---|
| Best Agents — Rovo/Assignable agents | **Implemented** — `rovo:agent` with prompt + starters, wired to five real `action` modules (`get-release-readiness`, `list-release-blockers`, `get-fastest-path`, `get-teamwork-graph`, `get-release-notes`, all GET) whose handlers run the scoring engine on live Jira data. |
| Best app with Atlassian MCP | **Implemented** — `rovo:mcp` module exposes the same five actions as MCP tools (endpoint `https://mcp.atlassian.com/forge/f8dd5786-669a-4a4d-b776-b1e77daa4ddb` after install; a site admin enables external exposure). The standalone demo mirrors them at `/mcp/tools` + `/mcp/invoke`. |
| Best apps with Teamwork Graph integration | **Implemented** — `src/graph.js` maps any release to goal/work/people/decision nodes + edges; demo visualises it; Forge resolver `getTeamworkGraph` exposes it. Live TWG API calls need a tenant token at deploy time. |
| Best Marketplace published app | **Not attempted** — Marketplace review takes time and is out of scope for this entry; skip it rather than fake it. |

## What is tested vs. what is not (please read before judging)

- ✅ **Live:** the Forge app is deployed to production and installed on a
  real Jira Cloud site (read-only scopes `read:jira-work`,
  `read:jira-user`); the installation link in the Devpost submission
  installs the same production build. `forge lint` passes.
- ✅ **Tested here:** scoring engine, fastest-path simulation, dependency
  analysis (root blockers, chains, cycles), manifest wiring and
  Forge-core sync — 66 tests, CI on GitHub Actions; demo server + APIs
  smoke-tested; screenshots rendered from the real demo dashboard.
- ⚠️ **Best-effort mappings, documented in `forge-app/src/mapping.js`:**
  PR state is read from labels (`pr-open` / `pr-approved` / `pr-changes`
  / `pr-merged`) because Jira issues don't carry Bitbucket PR state;
  docs linkage from a `docs` label or a Confluence-named issue link; story
  points from `customfield_10016` or a `points:<n>` label. Issues are
  fetched as the viewing user (app identity only as a no-user-context
  fallback for Rovo/MCP actions — an empty user result never escalates
  to app-visible data), paginated to 500.
  If Jira returns no issues, the panel shows clearly flagged sample
  data instead of a blank screen — it never pretends sample data is
  live. The Teamwork Graph view is a graph-shaped model built from live
  Jira data, not live Teamwork Graph API calls.
- 🎥 **Video:** [81 seconds, public on YouTube](https://youtu.be/xe_RVSXfyCk)
  — demo footage + American-accent narration + captions.
- 🖼️ **Real-Jira evidence:** the Devpost gallery leads with a live capture
  from the installed app on a real Jira Cloud site (SHIP project,
  84/100 grade B, confidence high 100%, root blocker + fastest path to
  96/A on live data) — not a mockup.

## How it works

```mermaid
flowchart LR
  J[Jira Cloud<br/>JQL search, paginated] --> R[Forge resolver /<br/>Rovo actions]
  R --> E[Scoring engine<br/>9 capped rules, explainable]
  E --> P[Fastest-path simulation<br/>re-score after each fix]
  E --> D[Dependency analysis<br/>root blockers · chains · cycles]
  E --> G[Teamwork Graph model<br/>goal / work / people / decision]
  E --> C[Confidence band · owner load<br/>what-if simulator · release notes]
  P --> U[Jira issue panel + project page<br/>Rovo agent · MCP tools]
  D --> U
  G --> U
  C --> U
```

The engine (`src/readiness.js`) is pure, deterministic and
dependency-free; the identical file runs in the Forge app, the
standalone demo and the test suite, so the scores judges see in the
video are the scores the installed app computes (the video closing
test count predates the current 66-test suite).

## Project structure

```
├── src/                  # pure engine: readiness.js, graph.js, sample-data.js
├── test/                 # node:test suite (66 tests)
├── demo/                 # zero-dep demo server + dashboard (public/)
├── forge-app/            # the real Forge app (manifest, resolvers, UI Kit)
│   └── src/              # index.js, frontend.jsx, mapping.js, sample.js + mirrored core
├── scripts/              # sync-forge-core.mjs (keeps Forge core identical)
├── docs/                 # architecture.html, jira-seed.md
├── screenshots/          # live-Jira + demo-dashboard captures (Devpost gallery)
├── demo-video-v4.mp4     # 81s demo video (also public on YouTube)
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
