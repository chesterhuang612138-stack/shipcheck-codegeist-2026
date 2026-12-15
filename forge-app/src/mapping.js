/**
 * Map one Jira issue (REST API v3 shape) onto ShipCheck's Issue shape.
 * Pure + dependency-free so the root test suite can cover it.
 * Best-effort mappings, documented honestly:
 * - PR status: Jira doesn't carry Bitbucket PR state on the issue, so we
 *   read it from labels when present (pr-open / pr-approved / pr-changes /
 *   pr-merged). No label => 'none'.
 * - hasDocs: true when an issue link type names Confluence or the issue
 *   carries a 'docs' label.
 * - dueDate: fields.duedate; storyPoints: fields.customfield_10016 is the
 *   usual Story Points field, but its ID varies per site, so we also accept
 *   a 'points:<n>' label as fallback.
 * - blockedBy: only links where THIS issue "is blocked by" the linked one.
 *   Per Atlassian's issue-linking model, when the returned link carries an
 *   `inwardIssue`, the label to display is `type.inward` ("is blocked by"
 *   for the Blocks type) and the inwardIssue is the blocker. An
 *   `outwardIssue` link means this issue blocks the other one — counting
 *   it as a blocker would invert the dependency graph.
 */
export function toShipCheckIssue(j) {
  const f = j.fields ?? {};
  const labels = (f.labels ?? []).map((l) => String(l).toLowerCase());
  const prLabel = labels.find((l) =>
    ["pr-open", "pr-approved", "pr-changes", "pr-merged"].includes(l),
  );
  const prStatus = prLabel ? prLabel.slice(3) : "none";
  const pointsLabel = labels.find((l) => /^points:\d+(\.\d+)?$/.test(l));
  const storyPoints =
    typeof f.customfield_10016 === "number"
      ? f.customfield_10016
      : pointsLabel
        ? Number(pointsLabel.split(":")[1])
        : null;
  const hasDocs =
    labels.includes("docs") ||
    (f.issuelinks ?? []).some((link) =>
      String(link.type?.name ?? "").toLowerCase().includes("confluence"),
    );
  return {
    key: j.key,
    summary: f.summary ?? j.key,
    type: f.issuetype?.name ?? "Task",
    status: f.status?.name ?? "To Do",
    // Custom workflow statuses ("Shipped", "Verified") are done when
    // their category says so — the engine trusts this over the name.
    statusCategory: f.status?.statusCategory?.key ?? null,
    priority: f.priority?.name ?? "Medium",
    assignee: f.assignee?.displayName ?? null,
    updatedAt: f.updated ?? null,
    labels,
    prStatus,
    hasDocs,
    storyPoints,
    dueDate: f.duedate ?? null,
    blockedBy: (f.issuelinks ?? [])
      .filter(
        (link) =>
          link.inwardIssue?.key &&
          (String(link.type?.inward ?? "").toLowerCase().includes("blocked by") ||
            String(link.type?.name ?? "").toLowerCase() === "blocks"),
      )
      .map((link) => link.inwardIssue.key),
  };
}
