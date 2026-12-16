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

import { blockedByOf, isBlockedStatus, isDone, labelsOf, normalizeIssues } from "./readiness.js";

export function toTeamworkGraph(release) {
  const issues = normalizeIssues(release?.issues);
  const nodes = [];
  const edges = [];
  const people = new Map();
  const byKey = new Map(issues.map((i) => [i.key, i]));
  const nodeIds = new Set();

  nodeIds.add(`goal:${release?.key ?? "release"}`);
  nodes.push({
    id: `goal:${release?.key ?? "release"}`,
    type: "goal",
    label: release?.name ?? "Release",
    meta: { key: release?.key ?? null },
  });

  for (const issue of issues) {
    const workId = `work:${issue.key}`;
    if (nodeIds.has(workId)) continue; // duplicate key in input: one node wins
    nodeIds.add(workId);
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

    const assignee = typeof issue.assignee === "string" ? issue.assignee.trim().replace(/\s+/g, " ") : "";
    if (assignee) {
      const personKey = issue.assigneeId ? `id:${issue.assigneeId}` : assignee.toLowerCase();
      if (!people.has(personKey)) {
        people.set(personKey, `person:${personKey}`);
        nodes.push({ id: people.get(personKey), type: "person", label: assignee, meta: {} });
      }
      edges.push({ from: people.get(personKey), to: workId, type: "OWNS" });
    }

    // Same semantics as the scoring engine: only open work counts as
    // blocked, and a link to a finished blocker is history, not a
    // decision still waiting to be made.
    const blocked =
      !isDone(issue) &&
      (isBlockedStatus(issue.status) ||
        labelsOf(issue).includes("blocked") ||
        blockedByOf(issue).some((k) => {
          const b = byKey.get(k);
          return !b || !isDone(b);
        }));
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

    for (const dep of blockedByOf(issue)) {
      if (dep === issue.key) continue; // self-dependency is a data error, not an edge
      // External dependencies get their own node so no edge dangles.
      if (!byKey.has(dep) && !nodeIds.has(`work:${dep}`)) {
        nodeIds.add(`work:${dep}`);
        nodes.push({
          id: `work:${dep}`,
          type: "work",
          label: dep,
          meta: { key: dep, external: true },
        });
      }
      edges.push({ from: workId, to: `work:${dep}`, type: "DEPENDS_ON" });
    }
  }

  const byType = {};
  for (const n of nodes) byType[n.type] = (byType[n.type] ?? 0) + 1;
  return { releaseKey: release?.key ?? null, nodes, edges, counts: byType };
}
