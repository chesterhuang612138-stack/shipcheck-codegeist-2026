/**
 * Fallback sample used ONLY when the live Jira fetch returns no issues
 * (e.g. judges open the panel on a project with no issues yet).
 * It is always flagged as demo data in the UI and agent answers.
 * Real data always comes from Jira — see index.js.
 */
const day = 86_400_000;
const ago = (d) => new Date(Date.now() - d * day).toISOString();

export const FALLBACK_RELEASE = {
  key: "DEMO-1.0",
  name: "Demo release (sample data — Jira returned no issues)",
  issues: [
    { key: "DEMO-1", summary: "Sample: fix login redirect loop", type: "Bug", status: "Blocked", priority: "High", assignee: "Ada Lovelace", updatedAt: ago(2), labels: ["blocked"], prStatus: "none", hasDocs: false, storyPoints: 3, dueDate: ago(1), blockedBy: ["DEMO-4"] },
    { key: "DEMO-2", summary: "Sample: guest checkout validation", type: "Story", status: "In Review", priority: "High", assignee: "Mina Park", updatedAt: ago(1), labels: [], prStatus: "changes", hasDocs: false, storyPoints: 3, dueDate: ago(-2), blockedBy: [] },
    { key: "DEMO-3", summary: "Sample: checkout analytics events", type: "Task", status: "In Progress", priority: "Medium", assignee: null, updatedAt: ago(9), labels: [], prStatus: "none", hasDocs: false, storyPoints: null, dueDate: ago(-3), blockedBy: [] },
    { key: "DEMO-4", summary: "Sample: vendor API key approval", type: "Task", status: "To Do", priority: "Highest", assignee: "Priya Nair", updatedAt: ago(6), labels: [], prStatus: "none", hasDocs: false, storyPoints: 2, dueDate: ago(2), blockedBy: [] },
    { key: "DEMO-5", summary: "Sample: release notes page", type: "Task", status: "Done", priority: "Low", assignee: "Ada Lovelace", updatedAt: ago(0), labels: [], prStatus: "merged", hasDocs: true, storyPoints: 1, dueDate: ago(0), blockedBy: [] },
    { key: "DEMO-6", summary: "Sample: one-click checkout button", type: "Story", status: "Done", priority: "High", assignee: "Leo Chen", updatedAt: ago(1), labels: [], prStatus: "merged", hasDocs: true, storyPoints: 5, dueDate: ago(1), blockedBy: [] },
  ],
};
