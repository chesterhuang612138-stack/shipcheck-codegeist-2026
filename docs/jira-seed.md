# Real-Jira seed data (historical plan + actual outcome)

> **Actual outcome (2026-12-15):** project `SHIP` was created on
> chesterhuang612138.atlassian.net with 9 issues (SHIP-1…SHIP-9),
> then completed with estimates (`points:<n>` labels), due dates and
> assignees. Live score: **84/100 grade B, confidence high (100%),
> plausible range 84–84, root blocker SHIP-1, fastest path +12 to
> 96/A** — captured in `screenshots/00-live-jira-ship-84.png` and
> leading the Devpost gallery. The table below is the original seed
> plan kept for the record; it does not reproduce the final 84/B
> state on its own.

| Summary | Type | Priority | Assignee | Due | Labels | Status / links |
|---|---|---|---|---|---|---|
| One-click checkout button on cart page | Story | High | (self) | -2d | docs | Done |
| Apple Pay token refresh | Story | Medium | (self) | -1d | docs | Done |
| Guest checkout email validation | Story | High | (self) | +2d | pr-changes | In Review (or In Progress) |
| Payment retry on 3-D Secure failure | Story | Highest | (self) | +1d | pr-open | In Progress |
| Fraud rules update for EU cards | Story | High | (self) | today | blocked | Blocked if available, else To Do; link "is blocked by" Legal sign-off |
| Checkout analytics events | Task | Medium | unassigned | +3d | — | To Do |
| Fix tax rounding for multi-item carts | Bug | High | (self) | -3d | — | To Do |
| Legal sign-off on EU payment terms | Task | Medium | unassigned | -5d | — | To Do |
| Load test checkout at 10x traffic | Task | Medium | (self) | -1d | — | Done |

Story points: set 3–5 on the assigned open issues, leave the two
unassigned tasks unestimated (mirrors the demo's data-completeness story).

Done 2026-12-15: project page + SHIP-2 issue panel verified live;
gallery screenshot uploaded. Rovo Chat had no entry point in the
tenant (beta enabled, no UI), so no live Rovo screenshot exists —
stated honestly in the submission.
