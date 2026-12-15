/**
 * Sample Jira-like data for the standalone demo (no Atlassian account needed).
 * Dates are relative to "today" so the demo always looks alive; the server
 * rewrites updatedAt/dueDate from `daysAgo` / `dueInDays` at request time.
 * Three scenarios: a realistic messy release, a clean one, and a blocked one.
 */

export const SCENARIOS = {
  "checkout-v24": {
    key: "CHECKOUT-2.4",
    name: "Checkout v2.4 — one-click checkout",
    issues: [
      { key: "CHK-101", summary: "One-click checkout button on cart page", type: "Story", status: "Done", priority: "High", assignee: "Mina Park", daysAgo: 1, labels: [], prStatus: "merged", hasDocs: true, storyPoints: 5, dueInDays: -2, blockedBy: [] },
      { key: "CHK-102", summary: "Apple Pay token refresh", type: "Story", status: "Done", priority: "Medium", assignee: "Leo Chen", daysAgo: 2, labels: [], prStatus: "merged", hasDocs: true, storyPoints: 3, dueInDays: -1, blockedBy: [] },
      { key: "CHK-103", summary: "Guest checkout email validation", type: "Story", status: "In Review", priority: "High", assignee: "Mina Park", daysAgo: 1, labels: [], prStatus: "changes", hasDocs: false, storyPoints: 3, dueInDays: 2, blockedBy: [] },
      { key: "CHK-104", summary: "Payment retry on 3-D Secure failure", type: "Story", status: "In Progress", priority: "Highest", assignee: "Leo Chen", daysAgo: 0, labels: [], prStatus: "open", hasDocs: false, storyPoints: 8, dueInDays: 1, blockedBy: [] },
      { key: "CHK-105", summary: "Fraud rules update for EU cards", type: "Story", status: "Blocked", priority: "High", assignee: "Priya Nair", daysAgo: 4, labels: ["blocked"], prStatus: "none", hasDocs: false, storyPoints: 5, dueInDays: 0, blockedBy: ["CHK-108"] },
      { key: "CHK-106", summary: "Checkout analytics events", type: "Task", status: "In Progress", priority: "Medium", assignee: null, daysAgo: 9, labels: [], prStatus: "none", hasDocs: false, storyPoints: null, dueInDays: 3, blockedBy: [] },
      { key: "CHK-107", summary: "Fix tax rounding for multi-item carts", type: "Bug", status: "To Do", priority: "High", assignee: "Sam Ortiz", daysAgo: 12, labels: [], prStatus: "none", hasDocs: false, storyPoints: 2, dueInDays: -3, blockedBy: [] },
      { key: "CHK-108", summary: "Legal sign-off on EU payment terms", type: "Task", status: "To Do", priority: "Medium", assignee: null, daysAgo: 15, labels: [], prStatus: "none", hasDocs: false, storyPoints: null, dueInDays: -5, blockedBy: [] },
      { key: "CHK-109", summary: "Load test checkout at 10x traffic", type: "Task", status: "Done", priority: "Medium", assignee: "Sam Ortiz", daysAgo: 3, labels: [], prStatus: "merged", hasDocs: false, storyPoints: 3, dueInDays: -1, blockedBy: [] },
      { key: "CHK-110", summary: "Accessibility pass on payment form", type: "Story", status: "In Review", priority: "Low", assignee: "Mina Park", daysAgo: 2, labels: [], prStatus: "open", hasDocs: false, storyPoints: 2, dueInDays: 4, blockedBy: [] },
      { key: "CHK-111", summary: "Refund flow for partial cancellations", type: "Story", status: "To Do", priority: "Medium", assignee: "Priya Nair", daysAgo: 6, labels: [], prStatus: "none", hasDocs: false, storyPoints: 5, dueInDays: 5, blockedBy: [] },
      { key: "CHK-112", summary: "Update checkout help article", type: "Task", status: "Done", priority: "Low", assignee: "Leo Chen", daysAgo: 5, labels: [], prStatus: "none", hasDocs: true, storyPoints: 1, dueInDays: -2, blockedBy: [] }
    ]
  },
  "clean-release": {
    key: "CLEAN-1.0",
    name: "Clean release — everything green",
    issues: [
      { key: "CLN-1", summary: "Passwordless login via email link", type: "Story", status: "Done", priority: "High", assignee: "Mina Park", daysAgo: 1, labels: [], prStatus: "merged", hasDocs: true, storyPoints: 5, dueInDays: -1, blockedBy: [] },
      { key: "CLN-2", summary: "Session timeout warning banner", type: "Story", status: "Done", priority: "Medium", assignee: "Leo Chen", daysAgo: 1, labels: [], prStatus: "merged", hasDocs: true, storyPoints: 3, dueInDays: -1, blockedBy: [] },
      { key: "CLN-3", summary: "Fix redirect loop after SSO login", type: "Bug", status: "Done", priority: "Highest", assignee: "Priya Nair", daysAgo: 2, labels: [], prStatus: "merged", hasDocs: true, storyPoints: 3, dueInDays: -2, blockedBy: [] },
      { key: "CLN-4", summary: "Update login help article", type: "Task", status: "Done", priority: "Low", assignee: "Sam Ortiz", daysAgo: 2, labels: [], prStatus: "none", hasDocs: true, storyPoints: 1, dueInDays: -2, blockedBy: [] },
      { key: "CLN-5", summary: "Load test auth endpoints", type: "Task", status: "Done", priority: "Medium", assignee: "Leo Chen", daysAgo: 3, labels: [], prStatus: "merged", hasDocs: true, storyPoints: 2, dueInDays: -3, blockedBy: [] },
      { key: "CLN-6", summary: "Accessibility pass on login form", type: "Story", status: "Done", priority: "Medium", assignee: "Mina Park", daysAgo: 3, labels: [], prStatus: "merged", hasDocs: true, storyPoints: 2, dueInDays: -3, blockedBy: [] }
    ]
  },
  "blocked-release": {
    key: "STUCK-9.9",
    name: "Blocked release — nothing can ship",
    issues: [
      { key: "STK-1", summary: "Waiting on vendor API key", type: "Story", status: "Blocked", priority: "Highest", assignee: "Priya Nair", daysAgo: 10, labels: ["blocked"], prStatus: "changes", hasDocs: false, storyPoints: 5, dueInDays: -4, blockedBy: ["STK-2"] },
      { key: "STK-2", summary: "Vendor contract renewal", type: "Task", status: "To Do", priority: "Highest", assignee: null, daysAgo: 20, labels: [], prStatus: "none", hasDocs: false, storyPoints: null, dueInDays: -10, blockedBy: ["STK-3"] },
      { key: "STK-3", summary: "Migrate to new payment gateway", type: "Story", status: "Blocked", priority: "High", assignee: null, daysAgo: 8, labels: ["blocked"], prStatus: "open", hasDocs: false, storyPoints: 8, dueInDays: -2, blockedBy: ["STK-1"] }
    ]
  }
};

/** Materialise a scenario: turn daysAgo/dueInDays into real ISO dates. */
export function materialise(scenario, now = new Date()) {
  const day = 86_400_000;
  return {
    key: scenario.key,
    name: scenario.name,
    issues: scenario.issues.map((i) => ({
      key: i.key,
      summary: i.summary,
      type: i.type,
      status: i.status,
      priority: i.priority,
      assignee: i.assignee,
      updatedAt: new Date(now.getTime() - i.daysAgo * day).toISOString(),
      labels: i.labels,
      prStatus: i.prStatus,
      hasDocs: i.hasDocs,
      storyPoints: i.storyPoints,
      dueDate: new Date(now.getTime() + i.dueInDays * day).toISOString(),
      blockedBy: i.blockedBy,
    })),
  };
}
