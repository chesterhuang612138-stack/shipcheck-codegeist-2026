/**
 * ShipCheck scoring engine — pure, deterministic, zero dependencies.
 *
 * The same file is mirrored into forge-app/src/readiness.js (see
 * scripts/sync-forge-core.mjs). Keep the two identical; the test suite
 * enforces it.
 *
 * Input: a release object
 *   { key, name, issues: [ Issue ] }
 * Issue:
 *   { key, summary, type, status, priority, assignee,
 *     updatedAt (ISO string), labels: [], prStatus: 'none'|'open'|'approved'|'changes'|'merged',
 *     hasDocs: bool, storyPoints: number|null, dueDate: ISO|null, blockedBy: [] }
 *
 * Statuses are treated case-insensitively. "Done" (and "Closed"/"Resolved")
 * means finished; everything else counts as open work.
 *
 * Scoring: start at 100, subtract penalties per rule (each rule capped so
 * one bad pattern cannot zero the score alone). The breakdown is fully
 * explainable — every point lost names the rule and the issues behind it.
 */

export const DONE_STATUSES = new Set(["done", "closed", "resolved"]);

export const RULES = [
  { id: "blocked", label: "Blocked issues", perItem: 12, cap: 24,
    detail: "Work flagged Blocked, or with an unresolved blocker link." },
  { id: "overdue", label: "Overdue open work", perItem: 6, cap: 18,
    detail: "Due date passed and the issue is not Done." },
  { id: "review", label: "Review / PR changes requested", perItem: 5, cap: 15,
    detail: "In review, or a pull request with changes requested." },
  { id: "highPriority", label: "High-priority work still open", perItem: 4, cap: 16,
    detail: "Highest / High priority issues that are not Done." },
  { id: "unassigned", label: "Unassigned open issues", perItem: 3, cap: 12,
    detail: "Open work with no assignee — nobody owns it." },
  { id: "stale", label: "Stale open issues (>7 days)", perItem: 3, cap: 12,
    detail: "No update for more than 7 days while still open." },
  { id: "prOpen", label: "PR open, not yet approved", perItem: 2, cap: 10,
    detail: "A pull request is open but not approved or merged." },
  { id: "noDocs", label: "Done work missing docs link", perItem: 2, cap: 8,
    detail: "Finished stories with no linked Confluence/docs page." },
  { id: "noEstimate", label: "Open work with no estimate", perItem: 1, cap: 5,
    detail: "Open issues with no story-point estimate." },
];

export function isDone(issue) {
  return DONE_STATUSES.has(String(issue?.status ?? "").trim().toLowerCase());
}

function daysSince(iso, now) {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 0;
  return (now.getTime() - t) / 86_400_000;
}

function isBlocked(issue) {
  const status = String(issue?.status ?? "").toLowerCase();
  const labels = (issue?.labels ?? []).map((l) => String(l).toLowerCase());
  return (
    status.includes("block") ||
    labels.includes("blocked") ||
    (Array.isArray(issue?.blockedBy) && issue.blockedBy.length > 0)
  );
}

function isInReview(issue) {
  const status = String(issue?.status ?? "").toLowerCase();
  return status.includes("review") || issue?.prStatus === "changes";
}

/** Return the list of {issue, reason} hits for one rule. */
export function ruleHits(ruleId, issues, now = new Date()) {
  const open = issues.filter((i) => !isDone(i));
  const done = issues.filter((i) => isDone(i));
  switch (ruleId) {
    case "blocked":
      return open.filter(isBlocked).map((i) => ({ issue: i, reason: "blocked" }));
    case "overdue":
      // Date-granularity: due today is not overdue; only a due date
      // strictly before today counts. (Avoids flapping within the day.)
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return open
        .filter((i) => i.dueDate && new Date(i.dueDate).getTime() < today.getTime())
        .map((i) => ({ issue: i, reason: `due ${String(i.dueDate).slice(0, 10)}` }));
    case "review":
      return open.filter(isInReview).map((i) => ({ issue: i, reason: "in review / changes requested" }));
    case "highPriority":
      return open
        .filter((i) => ["highest", "high"].includes(String(i.priority ?? "").toLowerCase()))
        .map((i) => ({ issue: i, reason: `${i.priority} priority` }));
    case "unassigned":
      return open.filter((i) => !i.assignee).map((i) => ({ issue: i, reason: "no assignee" }));
    case "stale":
      return open
        .filter((i) => daysSince(i.updatedAt, now) > 7)
        .map((i) => ({ issue: i, reason: `no update for ${Math.floor(daysSince(i.updatedAt, now))}d` }));
    case "prOpen":
      return open.filter((i) => i.prStatus === "open").map((i) => ({ issue: i, reason: "PR open" }));
    case "noDocs":
      return done.filter((i) => !i.hasDocs).map((i) => ({ issue: i, reason: "no docs link" }));
    case "noEstimate":
      return open.filter((i) => i.storyPoints == null).map((i) => ({ issue: i, reason: "no estimate" }));
    default:
      return [];
  }
}

export function gradeFor(score) {
  if (score >= 90) return { grade: "A", verdict: "Ship it", color: "green" };
  if (score >= 75) return { grade: "B", verdict: "Almost ready", color: "green" };
  if (score >= 60) return { grade: "C", verdict: "At risk", color: "amber" };
  return { grade: "D", verdict: "Not ready — blocked", color: "red" };
}

/**
 * Score a release. Returns a full, explainable report.
 * `now` is injectable so tests and demos are deterministic.
 */
export function scoreRelease(release, now = new Date()) {
  const issues = Array.isArray(release?.issues) ? release.issues : [];
  const done = issues.filter(isDone);
  const open = issues.filter((i) => !isDone(i));

  const breakdown = RULES.map((rule) => {
    const hits = ruleHits(rule.id, issues, now);
    const penalty = Math.min(hits.length * rule.perItem, rule.cap);
    return {
      id: rule.id,
      label: rule.label,
      detail: rule.detail,
      count: hits.length,
      perItem: rule.perItem,
      cap: rule.cap,
      penalty,
      issues: hits.map((h) => ({ key: h.issue.key, summary: h.issue.summary, reason: h.reason })),
    };
  });

  const totalPenalty = breakdown.reduce((s, b) => s + b.penalty, 0);
  const score = Math.max(0, Math.min(100, 100 - totalPenalty));
  const { grade, verdict, color } = gradeFor(score);

  // Blockers first, then by penalty weight — the actions a lead should take.
  const actions = breakdown
    .filter((b) => b.penalty > 0)
    .sort((a, b) => b.penalty - a.penalty)
    .map((b) => ({
      rule: b.id,
      label: b.label,
      penalty: b.penalty,
      count: b.count,
      action: ACTION_TEXT[b.id],
      keys: b.issues.map((i) => i.key),
    }));

  return {
    releaseKey: release?.key ?? "UNKNOWN",
    releaseName: release?.name ?? "Untitled release",
    score,
    grade,
    verdict,
    color,
    counts: {
      total: issues.length,
      done: done.length,
      open: open.length,
      blocked: breakdown.find((b) => b.id === "blocked").count,
    },
    donePct: issues.length ? Math.round((done.length / issues.length) * 100) : 100,
    breakdown,
    actions,
    topBlockers: breakdown
      .find((b) => b.id === "blocked")
      .issues.map((i) => i.key),
    generatedAt: now.toISOString(),
  };
}

export const ACTION_TEXT = {
  blocked: "Unblock or descope these issues — nothing ships while they are blocked.",
  overdue: "Re-plan overdue work: move the due date with a reason, or cut scope.",
  review: "Clear the review queue first — chase reviewers today, don't start new work.",
  highPriority: "Triage high-priority open work: confirm each one is truly needed for this release.",
  unassigned: "Assign an owner to every open issue, or close it as won't-do.",
  stale: "Ping owners of stale issues — if nobody can update it, it isn't real work.",
  prOpen: "Get open PRs approved or merged; stale PRs rot and conflict.",
  noDocs: "Link the Confluence page before calling the story done.",
  noEstimate: "Add a rough estimate so the release plan means something.",
};
