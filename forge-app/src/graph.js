/**
 * Teamwork Graph mapping — turns a Jira release into graph nodes + edges.
 *
 * Model (matches Atlassian's Teamwork Graph concepts: goals, work, people,
 * decisions, outcomes):
 *   - work nodes: one per Jira issue
 *   - people nodes: one per assignee
 *   - goal node: the release itself
 *   - decision nodes: one per blocked issue ("blocked — decision needed")
 * Edges: issue -> release (PART_OF), person -> issue (OWNS),
 *         blocked issue -> decision (BLOCKED_BY), issue -> issue (DEPENDS_ON
 *         via blockedBy).
 * Pure + dependency-free, like readiness.js. Mirrored to forge-app/src/graph.js.
 */

export function toTeamworkGraph(release) {
  const issues = Array.isArray(release?.issues) ? release.issues : [];
  const nodes = [];
  const edges = [];
  const people = new Map();

  nodes.push({
    id: `goal:${release?.key ?? "release"}`,
    type: "goal",
    label: release?.name ?? "Release",
    meta: { key: release?.key ?? null },
  });

  for (const issue of issues) {
    const workId = `work:${issue.key}`;
    nodes.push({
      id: workId,
      type: "work",
      label: issue.summary ?? issue.key,
      meta: {
        key: issue.key,
        status: issue.status ?? null,
        type: issue.type ?? null,
        priority: issue.priority ?? null,
        prStatus: issue.prStatus ?? "none",
      },
    });
    edges.push({ from: workId, to: `goal:${release?.key ?? "release"}`, type: "PART_OF" });

    if (issue.assignee) {
      if (!people.has(issue.assignee)) {
        people.set(issue.assignee, `person:${issue.assignee.toLowerCase().replace(/\s+/g, "-")}`);
        nodes.push({ id: people.get(issue.assignee), type: "person", label: issue.assignee, meta: {} });
      }
      edges.push({ from: people.get(issue.assignee), to: workId, type: "OWNS" });
    }

    const blocked =
      String(issue.status ?? "").toLowerCase().includes("block") ||
      (Array.isArray(issue.blockedBy) && issue.blockedBy.length > 0);
    if (blocked) {
      const decisionId = `decision:${issue.key}-unblock`;
      nodes.push({
        id: decisionId,
        type: "decision",
        label: `Unblock ${issue.key}`,
        meta: { key: issue.key },
      });
      edges.push({ from: workId, to: decisionId, type: "BLOCKED_BY" });
    }

    for (const dep of issue.blockedBy ?? []) {
      edges.push({ from: workId, to: `work:${dep}`, type: "DEPENDS_ON" });
    }
  }

  const byType = {};
  for (const n of nodes) byType[n.type] = (byType[n.type] ?? 0) + 1;
  return { releaseKey: release?.key ?? null, nodes, edges, counts: byType };
}
