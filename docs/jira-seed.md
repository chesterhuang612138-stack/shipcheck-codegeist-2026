# Real-Jira seed data (for live panel screenshot + Rovo check)

Site: chesterhuang612138.atlassian.net (ShipCheck already installed,
production, up-to-date). Create a project (suggested key `SHIP`) and
these issues so the panel scores live data instead of the flagged demo
fallback. Due dates are relative to the day you create them.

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

Then:
1. Open the project page "ShipCheck Release Readiness" — screenshot it
   (live score, confidence, fastest path, owners, release notes).
2. Open one issue — screenshot the "ShipCheck — can we ship?" panel.
3. Rovo: ask the ShipCheck Release Agent "Can we ship project SHIP?",
   "What is the fastest path to a shippable release for project SHIP?"
   and "Draft the release notes for project SHIP" — screenshot one answer.
4. Upload the best two screenshots to the Devpost gallery ahead of the
   demo-dashboard captures.
