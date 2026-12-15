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
  // Jira workflows use custom status names ("Shipped", "Verified", …), so
  // trust the status category when Jira provides it: category "done" is
  // done whatever the status is called.
  if (String(issue?.statusCategory ?? "").trim().toLowerCase() === "done") return true;
  return DONE_STATUSES.has(String(issue?.status ?? "").trim().toLowerCase());
}

const asArray = (v) => (Array.isArray(v) ? v : []);
export const labelsOf = (issue) => asArray(issue?.labels).map((l) => String(l).trim().toLowerCase());
export const blockedByOf = (issue) => [...new Set(asArray(issue?.blockedBy).map(String))];
const hasEstimate = (i) => typeof i.storyPoints === "number" && Number.isFinite(i.storyPoints);
const hasAssignee = (i) => typeof i.assignee === "string" && i.assignee.trim().length > 0;

function daysSince(iso, now) {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 0;
  return (now.getTime() - t) / 86_400_000;
}

export function isBlockedStatus(status) {
  // Word-boundary match: "Blocked" counts, "Unblocked" must not.
  return /\bblocked\b/.test(String(status ?? "").toLowerCase());
}

function isBlocked(issue, byKey = null) {
  const labels = labelsOf(issue);
  if (isBlockedStatus(issue?.status) || labels.includes("blocked")) return true;
  // A blocker link only blocks while the blocker is unfinished. A link to
  // a Done issue is history, not a blocker; a link to an issue outside
  // this release still counts (external dependency).
  return blockedByOf(issue).some((key) => {
    const blocker = byKey?.get(key);
    return !blocker || !isDone(blocker);
  });
}

function isInReview(issue) {
  // "In Review" / "Code Review" / "Reviewing" count; "Reviewed" does not.
  const status = String(issue?.status ?? "").toLowerCase();
  return /\breview(ing)?\b/.test(status) || issue?.prStatus === "changes";
}

/** Return the list of {issue, reason} hits for one rule. */
export function ruleHits(ruleId, issues, now = new Date()) {
  const open = issues.filter((i) => !isDone(i));
  const done = issues.filter((i) => isDone(i));
  const byKey = new Map(issues.map((i) => [i.key, i]));
  switch (ruleId) {
    case "blocked":
      return open
        .filter((i) => isBlocked(i, byKey))
        .map((i) => ({ issue: i, reason: "blocked" }));
    case "overdue":
      // Date-granularity: due today is not overdue; only a due date
      // strictly before today counts. (Avoids flapping within the day.)
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const isOverdue = (due) => {
        if (!due) return false;
        // Jira duedate is date-only (YYYY-MM-DD): compare calendar dates,
        // not instants — Date("2026-12-15") is UTC midnight, which is
        // "yesterday evening" in US timezones and would flag work due
        // today as overdue.
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(due).trim());
        if (m) return new Date(+m[1], +m[2] - 1, +m[3]).getTime() < today.getTime();
        const t = new Date(due).getTime();
        return !Number.isNaN(t) && t < today.getTime();
      };
      return open
        .filter((i) => isOverdue(i.dueDate))
        .map((i) => ({ issue: i, reason: `due ${String(i.dueDate).slice(0, 10)}` }));
    case "review":
      return open.filter(isInReview).map((i) => ({ issue: i, reason: "in review / changes requested" }));
    case "highPriority":
      return open
        .filter((i) => ["highest", "high"].includes(String(i.priority ?? "").trim().toLowerCase()))
        .map((i) => ({ issue: i, reason: `${i.priority} priority` }));
    case "unassigned":
      return open.filter((i) => !hasAssignee(i)).map((i) => ({ issue: i, reason: "no assignee" }));
    case "stale":
      return open
        .filter((i) => daysSince(i.updatedAt, now) > 7)
        .map((i) => ({ issue: i, reason: `no update for ${Math.floor(daysSince(i.updatedAt, now))}d` }));
    case "prOpen":
      return open.filter((i) => i.prStatus === "open").map((i) => ({ issue: i, reason: "PR open" }));
    case "noDocs":
      return done.filter((i) => i.hasDocs !== true).map((i) => ({ issue: i, reason: "no docs link" }));
    case "noEstimate":
      return open.filter((i) => !hasEstimate(i)).map((i) => ({ issue: i, reason: "no estimate" }));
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
 * Score a release. Returns a full, explainable report, including the
 * dependency analysis and the simulated fastest path to a shippable
 * grade. `now` is injectable so tests and demos are deterministic.
 */
export function scoreRelease(release, now = new Date()) {
  const report = scoreCore(release, now);
  const issues = Array.isArray(release?.issues) ? release.issues : [];
  report.dependencies = analyzeDependencies(issues);
  report.fastestPath = fastestPath(release, now);
  return report;
}

function scoreCore(release, now = new Date()) {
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

  // Sorted by penalty weight — biggest point loss first.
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
    // How much of the score rests on real signals vs missing fields.
    // A high score on thin data (no estimates, no due dates, no docs
    // links) is weaker evidence than the same score on complete data,
    // so the report says so instead of hiding it.
    dataQuality: {
      withEstimatePct: open.length
        ? Math.round((open.filter(hasEstimate).length / open.length) * 100)
        : 100,
      withDueDatePct: open.length
        ? Math.round((open.filter((i) => i.dueDate).length / open.length) * 100)
        : 100,
      doneWithDocsPct: done.length
        ? Math.round((done.filter((i) => i.hasDocs === true).length / done.length) * 100)
        : 100,
    },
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

/**
 * Dependency analysis over blockedBy links inside the release.
 * Answers the questions a score alone cannot: which single issue is
 * holding up the most other work (root blockers, by transitive
 * dependents), how deep the longest blocking chain runs, whether the
 * links form a cycle (work that can never start), and the order to
 * unblock in (blockers before the work waiting on them).
 */
export function analyzeDependencies(issues) {
  const list = Array.isArray(issues) ? issues : [];
  const byKey = new Map(list.map((i) => [i.key, i]));
  // Edge dependent -> blockers, only for open work blocked by open work
  // inside this release. Done blockers and external links are excluded
  // here (external links still cost points in the blocked rule).
  const blockersOf = new Map();
  const dependentsOf = new Map();
  for (const issue of list) {
    if (isDone(issue)) continue;
    const blockers = blockedByOf(issue).filter((k) => {
      const b = byKey.get(k);
      return b && !isDone(b);
    });
    if (blockers.length) blockersOf.set(issue.key, blockers);
    for (const b of blockers) {
      if (!dependentsOf.has(b)) dependentsOf.set(b, []);
      dependentsOf.get(b).push(issue.key);
    }
  }

  // Transitive dependents per issue (cycle-safe).
  const transitive = (start) => {
    const seen = new Set();
    const stack = [...(dependentsOf.get(start) ?? [])];
    while (stack.length) {
      const k = stack.pop();
      if (k === start || seen.has(k)) continue;
      seen.add(k);
      stack.push(...(dependentsOf.get(k) ?? []));
    }
    return seen;
  };
  const rootBlockers = [...dependentsOf.keys()]
    .map((key) => ({
      key,
      summary: byKey.get(key)?.summary ?? key,
      directDependents: dependentsOf.get(key).length,
      transitiveDependents: transitive(key).size,
      itselfBlocked: blockersOf.has(key),
    }))
    .sort((a, b) => b.transitiveDependents - a.transitiveDependents);

  // Cycles via DFS colouring.
  const cycles = [];
  const state = new Map(); // 1 = in stack, 2 = finished
  const stack = [];
  const visit = (key) => {
    state.set(key, 1);
    stack.push(key);
    for (const b of blockersOf.get(key) ?? []) {
      if (state.get(b) === 1) {
        const cycle = stack.slice(stack.indexOf(b));
        if (!cycles.some((c) => c.length === cycle.length && c.every((k) => cycle.includes(k))))
          cycles.push(cycle);
      } else if (!state.has(b)) visit(b);
    }
    stack.pop();
    state.set(key, 2);
  };
  for (const key of blockersOf.keys()) if (!state.has(key)) visit(key);

  // Longest blocking chain (dependent -> ... -> root), cycle-safe.
  // Memoised DFS: without the memo a diamond-shaped graph re-walks
  // exponentially many paths (500 fetched issues would hang the panel).
  // Nodes on the current stack are skipped, so cycles terminate; a
  // self-block yields chain [key], not [key, key].
  const memo = new Map();
  const chainFrom = (key, seen) => {
    const cached = memo.get(key);
    // A cached chain is reusable unless it passes through an ancestor
    // of the current walk (possible only inside a cycle).
    if (cached && !cached.some((k) => seen.has(k))) return cached;
    let best = [key];
    for (const b of blockersOf.get(key) ?? []) {
      if (b === key || seen.has(b)) continue;
      const candidate = [key, ...chainFrom(b, new Set([...seen, key]))];
      if (candidate.length > best.length) best = candidate;
    }
    if (!cached) memo.set(key, best);
    return best;
  };
  let longestChain = [];
  for (const key of blockersOf.keys()) {
    const chain = chainFrom(key, new Set());
    if (chain.length > longestChain.length) longestChain = chain;
  }

  // Unblock order: Kahn topological sort, blockers first. Issues stuck
  // in a cycle are appended at the end (they need a decision, not order).
  const involved = new Set([...blockersOf.keys(), ...dependentsOf.keys()]);
  const indegree = new Map([...involved].map((k) => [k, (blockersOf.get(k) ?? []).length]));
  const queue = [...involved].filter((k) => indegree.get(k) === 0).sort();
  const unblockOrder = [];
  while (queue.length) {
    const k = queue.shift();
    unblockOrder.push(k);
    for (const dep of dependentsOf.get(k) ?? []) {
      indegree.set(dep, indegree.get(dep) - 1);
      if (indegree.get(dep) === 0) queue.push(dep);
    }
  }
  const ordered = new Set(unblockOrder);
  for (const k of involved) if (!ordered.has(k)) unblockOrder.push(k);

  return {
    rootBlockers,
    longestChain: { length: longestChain.length, chain: longestChain },
    cycles,
    unblockOrder,
  };
}

/** What "fixing" a rule means, applied to a copy of the issue. */
const FIXES = {
  blocked: (i) => ({ ...i, status: "In Progress", labels: asArray(i.labels).filter((l) => String(l).trim().toLowerCase() !== "blocked"), blockedBy: [] }),
  overdue: (i, now) => ({ ...i, dueDate: new Date(now.getTime() + 7 * 86_400_000).toISOString() }),
  review: (i) => ({ ...i, status: "In Progress", prStatus: i.prStatus === "changes" ? "approved" : i.prStatus }),
  highPriority: (i) => ({ ...i, status: "Done", statusCategory: "done" }),
  unassigned: (i) => ({ ...i, assignee: "(assigned)" }),
  stale: (i, now) => ({ ...i, updatedAt: now.toISOString() }),
  prOpen: (i) => ({ ...i, prStatus: "approved" }),
  noDocs: (i) => ({ ...i, hasDocs: true }),
  noEstimate: (i) => ({ ...i, storyPoints: 3 }),
};

export const FIX_TEXT = {
  blocked: "Unblock (or descope) the blocked issues",
  overdue: "Re-plan the overdue work",
  review: "Clear the review queue",
  highPriority: "Finish or descope the high-priority work",
  unassigned: "Give every open issue an owner",
  stale: "Update or close the stale issues",
  prOpen: "Get the open PRs approved",
  noDocs: "Link docs for the finished work",
  noEstimate: "Estimate the unestimated work",
};

/**
 * Fastest path to shippable: greedily simulate fixing one rule at a
 * time, each step picking the fix that buys the most points *after*
 * caps and knock-on effects (finishing high-priority work also clears
 * its blocked/overdue penalties, and so on). Every step is a real
 * re-score of mutated issues, not penalty arithmetic, so the projected
 * scores are exactly what the engine would say after the fix.
 */
export function fastestPath(release, now = new Date(), target = 90) {
  const baseIssues = Array.isArray(release?.issues) ? release.issues : [];
  let issues = baseIssues.map((i) => ({ ...i }));
  let current = scoreCore({ ...release, issues }, now);
  const startScore = current.score;
  const steps = [];

  // Rules may be revisited: a later fix can create new hits for an
  // earlier rule (finishing high-priority work creates missing-docs
  // debt). Every accepted step strictly raises the score, so this
  // terminates; the step cap is a belt-and-braces bound.
  while (current.score < target && steps.length < 20) {
    let best = null;
    for (const rule of RULES) {
      const hits = ruleHits(rule.id, issues, now);
      if (!hits.length) continue;
      const hitKeys = new Set(hits.map((h) => h.issue.key));
      const trial = issues.map((i) => (hitKeys.has(i.key) ? FIXES[rule.id](i, now) : i));
      const rescored = scoreCore({ ...release, issues: trial }, now);
      const gain = rescored.score - current.score;
      if (gain > 0 && (!best || gain > best.gain))
        best = { rule, keys: [...hitKeys], gain, scoreAfter: rescored.score, gradeAfter: rescored.grade, trial };
    }
    if (!best) break;
    issues = best.trial;
    steps.push({
      rule: best.rule.id,
      fix: FIX_TEXT[best.rule.id],
      keys: best.keys,
      gain: best.gain,
      scoreAfter: best.scoreAfter,
      gradeAfter: best.gradeAfter,
    });
    current = scoreCore({ ...release, issues }, now);
  }

  const nextThreshold = [60, 75, 90].find((t) => startScore < t) ?? null;
  return {
    target,
    startScore,
    steps,
    projectedScore: current.score,
    projectedGrade: current.grade,
    reachesTarget: current.score >= target,
    pointsToNextGrade: nextThreshold === null ? 0 : nextThreshold - startScore,
    nextGradeAt: nextThreshold,
  };
}
