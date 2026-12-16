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
  const f = (j && typeof j === "object" ? j.fields : null) ?? {};
  const labels = [...new Set((Array.isArray(f.labels) ? f.labels : []).map((l) => String(l).trim().toLowerCase()))];
  // Conflicting PR labels: the most advanced state wins, not whichever
  // label Jira happened to list first.
  const prStatus =
    ["pr-merged", "pr-approved", "pr-changes", "pr-open"].find((l) => labels.includes(l))?.slice(3) ??
    "none";
  const pointsLabel = labels.find((l) => /^points:\d+(\.\d+)?$/.test(l)); // points:0 is a real estimate
  const fieldPoints =
    typeof f.customfield_10016 === "number" || typeof f.customfield_10016 === "string"
      ? Number(f.customfield_10016)
      : NaN;
  // A junk field value ("3 pts", "") must not mask a valid points label.
  const rawPoints = Number.isFinite(fieldPoints) && fieldPoints >= 0
    ? fieldPoints
    : pointsLabel
      ? Number(pointsLabel.split(":")[1])
      : null;
  const storyPoints = rawPoints !== null && Number.isFinite(rawPoints) && rawPoints >= 0 ? rawPoints : null;
  const hasDocs =
    labels.includes("docs") ||
    (Array.isArray(f.issuelinks) ? f.issuelinks : []).some((link) =>
      String(link?.type?.name ?? "").toLowerCase().includes("confluence"),
    );
  return {
    key: j?.key,
    summary: typeof f.summary === "string" && f.summary.trim() ? f.summary : j?.key,
    type: f.issuetype?.name ?? "Task",
    status: f.status?.name ?? "To Do",
    // Custom workflow statuses ("Shipped", "Verified") are done when
    // their category says so — the engine trusts this over the name.
    statusCategory: f.status?.statusCategory?.key ?? null,
    priority: String(f.priority?.name ?? "Medium").trim() || "Medium",
    assignee: typeof f.assignee?.displayName === "string" ? f.assignee.displayName.trim() || null : null,
    // Two Jira users can share a display name; identity is the accountId.
    assigneeId: typeof f.assignee?.accountId === "string" ? f.assignee.accountId : null,
    updatedAt: f.updated ?? null,
    labels,
    prStatus,
    hasDocs,
    storyPoints,
    dueDate: f.duedate ?? null,
    blockedBy: [
      ...new Set(
        (Array.isArray(f.issuelinks) ? f.issuelinks : [])
          .filter(
            (link) => {
              const inward = String(link?.type?.inward ?? "").toLowerCase();
              // Only the inward label decides direction, and a negated
              // label ("is not blocked by") is not a blocker. A custom
              // link type merely named "Blocks" must not invert this.
              return (
                link?.inwardIssue?.key &&
                link.inwardIssue.key !== j?.key &&
                inward.includes("blocked by") &&
                !inward.includes("not blocked")
              );
            },
          )
          .map((link) => link.inwardIssue.key),
      ),
    ],
  };
}
