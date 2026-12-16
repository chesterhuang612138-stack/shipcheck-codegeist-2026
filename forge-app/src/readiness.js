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
  const category = String(issue?.statusCategory ?? "").trim().toLowerCase();
  if (category) return category === "done";
  return DONE_STATUSES.has(String(issue?.status ?? "").trim().toLowerCase());
}

const asArray = (v) => (Array.isArray(v) ? v : []);
export const labelsOf = (issue) => asArray(issue?.labels).map((l) => String(l).trim().toLowerCase());
export const blockedByOf = (issue) => [...new Set(asArray(issue?.blockedBy).map(String))];
const hasEstimate = (i) => typeof i.storyPoints === "number" && Number.isFinite(i.storyPoints) && i.storyPoints >= 0;
const hasAssignee = (i) => typeof i.assignee === "string" && i.assignee.trim().length > 0;
const prStatusOf = (i) => String(i?.prStatus ?? "").trim().toLowerCase();

/** Drop duplicate keys (pagination can repeat an issue updated mid-fetch)
 * and non-object rows, so one issue can never be scored twice. */
export function normalizeIssues(issues) {
  const byKey = new Map();
  for (const i of asArray(issues)) {
    if (!i || typeof i !== "object" || !i.key) continue;
    const clean = { ...i, blockedBy: blockedByOf(i).filter((k) => k !== i.key) };
    const prev = byKey.get(i.key);
    if (!prev) { byKey.set(i.key, clean); continue; }
    // Pagination can repeat an issue updated mid-fetch: keep the newest.
    const t = new Date(i.updatedAt).getTime();
    const pt = new Date(prev.updatedAt).getTime();
    if (!Number.isNaN(t) && (Number.isNaN(pt) || t >= pt)) byKey.set(i.key, clean);
  }
  return [...byKey.values()];
}
const normalizeRelease = (release) => ({ ...release, issues: normalizeIssues(release?.issues) });

export function isValidDate(v) {
  if (!v) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v).trim());
  if (m) {
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3];
  }
  return !Number.isNaN(new Date(v).getTime());
}

function daysSince(iso, now) {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 0;
  return (now.getTime() - t) / 86_400_000;
}

export function isBlockedStatus(status) {
  // Word-boundary match: "Blocked" counts; "Unblocked", "Not Blocked"
  // and "No longer blocked" must not.
  const t = String(status ?? "").toLowerCase();
  if (/\b(not|no longer|never)\s+blocked\b/.test(t)) return false;
  return /\bblocked\b/.test(t);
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
  if (/\breview\s+(completed|complete|done|finished)\b/.test(status)) return prStatusOf(issue) === "changes";
  if (/\b(completed|complete|done|finished)\s+review\b/.test(status)) return prStatusOf(issue) === "changes";
  return /\breview(ing)?\b/.test(status) || prStatusOf(issue) === "changes";
}

/** Return the list of {issue, reason} hits for one rule. */
export function ruleHits(ruleId, issues, now = new Date()) {
  issues = normalizeIssues(issues);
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
        if (m) {
          const d = new Date(+m[1], +m[2] - 1, +m[3]);
          // Reject impossible dates (2026-02-30) instead of letting
          // Date roll them into a different month and flagging them.
          if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3])
            return false;
          return d.getTime() < today.getTime();
        }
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
      return open.filter((i) => prStatusOf(i) === "open").map((i) => ({ issue: i, reason: "PR open" }));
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
  release = normalizeRelease(release);
  const report = scoreCore(release, now);
  const issues = release.issues;
  report.empty = issues.length === 0;
  report.dependencies = analyzeDependencies(issues);
  report.fastestPath = fastestPath(release, now);
  report.confidence = scoreConfidence(report);
  report.ownerLoad = ownerLoad(issues, now);
  report.releaseNotes = releaseNotes(release, report);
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
        ? Math.round((open.filter((i) => isValidDate(i.dueDate)).length / open.length) * 100)
        : 100,
      withUpdatedPct: open.length
        ? Math.round((open.filter((i) => isValidDate(i.updatedAt)).length / open.length) * 100)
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
  const list = normalizeIssues(issues);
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

  // Strongly connected components (Tarjan) over dependent -> blocker
  // edges. Condensing each SCC to one node turns the graph into a DAG,
  // which makes cycles, longest chain and unblock order all exact —
  // a memoised DFS on the raw graph caches chains computed under an
  // ancestor constraint and reuses them unconstrained, and plain DFS
  // colouring misses the second cycle through a shared node.
  const involved = new Set([...blockersOf.keys(), ...dependentsOf.keys()]);
  const indexOf = new Map(), lowOf = new Map(), onStack = new Set(), tarjanStack = [];
  const sccs = [];
  let counter = 0;
  const strongConnect = (v) => {
    indexOf.set(v, counter); lowOf.set(v, counter); counter += 1;
    tarjanStack.push(v); onStack.add(v);
    for (const w of blockersOf.get(v) ?? []) {
      if (!indexOf.has(w)) { strongConnect(w); lowOf.set(v, Math.min(lowOf.get(v), lowOf.get(w))); }
      else if (onStack.has(w)) lowOf.set(v, Math.min(lowOf.get(v), indexOf.get(w)));
    }
    if (lowOf.get(v) === indexOf.get(v)) {
      const comp = [];
      let w;
      do { w = tarjanStack.pop(); onStack.delete(w); comp.push(w); } while (w !== v);
      sccs.push(comp.sort());
    }
  };
  for (const v of involved) if (!indexOf.has(v)) strongConnect(v);
  const compOf = new Map();
  sccs.forEach((comp, ci) => comp.forEach((k) => compOf.set(k, ci)));
  // A cycle is an SCC with more than one member (self-links are stripped
  // in normalizeIssues). Every member is stuck until the loop breaks.
  const cycles = sccs.filter((c) => c.length > 1);
  // Component DAG: comp -> blocker comps.
  const compBlockers = sccs.map(() => new Set());
  for (const [key, blockers] of blockersOf)
    for (const b of blockers)
      if (compOf.get(b) !== compOf.get(key)) compBlockers[compOf.get(key)].add(compOf.get(b));

  // Longest blocking chain. Without cycles the component DAG gives an
  // exact memoised path. With cycles, expanding an SCC in sorted order
  // would invent adjacencies, so search real simple paths instead
  // (budget-capped; SCCs in a release graph are small in practice).
  let longestChain = [];
  if (!cycles.length) {
    const chainMemo = new Map();
    const chainFromComp = (ci) => {
      if (chainMemo.has(ci)) return chainMemo.get(ci);
      let best = [...sccs[ci]];
      for (const b of compBlockers[ci]) {
        const candidate = [...sccs[ci], ...chainFromComp(b)];
        if (candidate.length > best.length) best = candidate;
      }
      chainMemo.set(ci, best);
      return best;
    };
    for (let ci = 0; ci < sccs.length; ci++) {
      if (!sccs[ci].some((k) => blockersOf.has(k))) continue;
      const chain = chainFromComp(ci);
      if (chain.length > longestChain.length) longestChain = chain;
    }
  } else {
    let budget = 200_000;
    const walk = (key, path, seen) => {
      if (path.length > longestChain.length) longestChain = [...path];
      if (budget-- <= 0) return;
      for (const b of blockersOf.get(key) ?? []) {
        if (seen.has(b)) continue;
        seen.add(b); path.push(b);
        walk(b, path, seen);
        path.pop(); seen.delete(b);
      }
    };
    for (const key of blockersOf.keys()) walk(key, [key], new Set([key]));
  }

  // Unblock order: Kahn over the component DAG, blockers first. Cycle
  // members stay together, after their external blockers and before
  // everything downstream of the cycle.
  const compDependents = sccs.map(() => new Set());
  compBlockers.forEach((blockers, ci) => blockers.forEach((b) => compDependents[b].add(ci)));
  const indegree = compBlockers.map((b) => b.size);
  const queue = sccs.map((_, ci) => ci).filter((ci) => indegree[ci] === 0)
    .sort((a, b) => sccs[a][0].localeCompare(sccs[b][0]));
  const unblockOrder = [];
  while (queue.length) {
    const ci = queue.shift();
    unblockOrder.push(...sccs[ci]);
    for (const dep of compDependents[ci]) {
      indegree[dep] -= 1;
      if (indegree[dep] === 0) queue.push(dep);
    }
  }

  return {
    rootBlockers,
    longestChain: { length: longestChain.length, chain: longestChain },
    cycles,
    unblockOrder,
  };
}

/** What "fixing" a rule means, applied to a copy of the issue. */
const stripStatusWord = (status, re) => {
  const cleaned = String(status ?? "").replace(re, " ").replace(/[-–—/]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || "In Progress";
};

const FIXES = {
  // Strip only the blocked marker: a "Blocked - In Review" issue that
  // gets unblocked is still in review, and vice versa. Overwriting the
  // whole status would let one fix silently clear another rule.
  blocked: (i) => ({ ...i, status: stripStatusWord(i.status, /\bblocked\b/gi), labels: asArray(i.labels).filter((l) => String(l).trim().toLowerCase() !== "blocked"), blockedBy: [] }),
  overdue: (i, now) => ({ ...i, dueDate: new Date(now.getTime() + 7 * 86_400_000).toISOString() }),
  review: (i) => ({ ...i, status: stripStatusWord(i.status, /\b(in\s+)?(code\s+)?review(ing)?\b/gi), prStatus: prStatusOf(i) === "changes" ? "approved" : i.prStatus }),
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
  release = normalizeRelease(release);
  const baseIssues = release.issues;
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

/**
 * Score confidence: how much evidence the score rests on. A 90 built on
 * complete estimates/dates/docs is a promise; a 90 with no estimates and
 * no due dates is a floor. Returns a 0-100 confidence, a plain label, and
 * an uncertainty band around the score derived from the missing signals,
 * so "27/100" can be read as "27, plausibly 19-35 on this data".
 */
export function scoreConfidence(report) {
  const dq = report?.dataQuality ?? { withEstimatePct: 100, withDueDatePct: 100, doneWithDocsPct: 100 };
  const completeness = Math.round(
    dq.withEstimatePct * 0.35 + dq.withDueDatePct * 0.3 +
    dq.doneWithDocsPct * 0.15 + (dq.withUpdatedPct ?? 100) * 0.2,
  );
  const total = report?.counts?.total ?? 0;
  // Tiny releases are noisier evidence than large ones.
  const sizeFactor = total === 0 ? 0 : total < 3 ? 0.7 : total < 8 ? 0.88 : 1;
  const confidence = Math.round(completeness * sizeFactor);
  const halfBand = total === 0 ? 0 : Math.round(((100 - confidence) / 100) * 18);
  const score = report?.score ?? 0;
  return {
    confidence,
    label: confidence >= 85 ? "high" : confidence >= 60 ? "medium" : "low",
    bandLow: Math.max(0, score - halfBand),
    bandHigh: Math.min(100, score + halfBand),
    note:
      total === 0
        ? "No issues in scope — nothing to score yet."
        : confidence >= 85
        ? "Score rests on complete data."
        : confidence >= 60
          ? "Mostly complete data — read the band, not just the number."
          : "Thin data — treat the score as a floor, not a promise.",
  };
}

/**
 * Owner load: who is carrying the release, and who is the bottleneck.
 * Counts open / high-priority / blocked / overdue work and open story
 * points per assignee (unassigned work is its own row — it is usually
 * the most dangerous owner of all: nobody).
 */
export function ownerLoad(issues, now = new Date()) {
  const list = normalizeIssues(issues);
  const blockedKeys = new Set(ruleHits("blocked", list, now).map((h) => h.issue.key));
  const overdueKeys = new Set(ruleHits("overdue", list, now).map((h) => h.issue.key));
  const rows = new Map();
  for (const i of list) {
    if (isDone(i)) continue;
    const name = hasAssignee(i) ? i.assignee.trim().replace(/\s+/g, " ") : "(unassigned)";
    const identity = i.assigneeId ? `id:${i.assigneeId}` : name.toLowerCase();
    const row = rows.get(identity) ?? { assignee: name, open: 0, highPriority: 0, blocked: 0, overdue: 0, points: 0, keys: [] };
    row.open += 1;
    if (["highest", "high"].includes(String(i.priority ?? "").trim().toLowerCase())) row.highPriority += 1;
    if (blockedKeys.has(i.key)) row.blocked += 1;
    if (overdueKeys.has(i.key)) row.overdue += 1;
    if (hasEstimate(i)) row.points += i.storyPoints;
    row.keys.push(i.key);
    rows.set(identity, row);
  }
  const owners = [...rows.values()].sort(
    (a, b) => b.blocked - a.blocked || b.highPriority - a.highPriority || b.open - a.open,
  );
  for (const o of owners) o.points = Math.round(o.points * 10) / 10;
  return { owners, bottleneck: owners[0] ?? null };
}

/**
 * What-if simulator: apply the named rule fixes (in the given order) and
 * re-score for real after each one. Powers the demo's interactive
 * checkboxes and lets an agent answer "what if we just clear review and
 * assign owners?" with exact numbers instead of vibes.
 */
export function simulateFixes(release, ruleIds, now = new Date()) {
  const wanted = [...new Set(Array.isArray(ruleIds) ? ruleIds : [])].filter((id) => FIXES[id]);
  release = normalizeRelease(release);
  let issues = release.issues.map((i) => ({ ...i }));
  let current = scoreCore({ ...release, issues }, now);
  const startScore = current.score;
  const steps = [];
  for (const id of wanted) {
    const hits = ruleHits(id, issues, now);
    if (!hits.length) {
      steps.push({ rule: id, fix: FIX_TEXT[id], keys: [], gain: 0, scoreAfter: current.score, gradeAfter: current.grade });
      continue;
    }
    const hitKeys = new Set(hits.map((h) => h.issue.key));
    issues = issues.map((i) => (hitKeys.has(i.key) ? FIXES[id](i, now) : i));
    const rescored = scoreCore({ ...release, issues }, now);
    steps.push({
      rule: id, fix: FIX_TEXT[id], keys: [...hitKeys],
      gain: rescored.score - current.score,
      scoreAfter: rescored.score, gradeAfter: rescored.grade,
    });
    current = rescored;
  }
  return { startScore, steps, projectedScore: current.score, projectedGrade: current.grade, verdict: current.verdict };
}

/**
 * Per-issue focus for the Jira issue panel: which rules this one issue
 * is costing points under (per-item weight; rule caps still apply to
 * the release total), who blocks it, and what fixing it is worth.
 */
export function issueFocus(release, issueKey, now = new Date()) {
  const issues = normalizeIssues(release?.issues);
  const issue = issues.find((i) => i.key === issueKey);
  if (!issue) return null;
  const byKey = new Map(issues.map((i) => [i.key, i]));
  const deductions = RULES.flatMap((rule) =>
    ruleHits(rule.id, issues, now)
      .filter((h) => h.issue.key === issueKey)
      .map((h) => ({ rule: rule.id, label: rule.label, points: rule.perItem, reason: h.reason })),
  ).sort((a, b) => b.points - a.points);
  return {
    key: issue.key,
    summary: issue.summary ?? issue.key,
    status: issue.status ?? null,
    done: isDone(issue),
    deductions,
    // Marginal value: re-score with this issue's fixes applied, so rule
    // caps count — fixing one of three capped blocked issues is worth 0
    // until the cap clears, and the panel must say so.
    pointsAtStake: (() => {
      if (!deductions.length) return 0;
      const before = scoreCore({ issues }, now).score;
      let fixed = { ...issue };
      for (const d of deductions) fixed = FIXES[d.rule](fixed, now);
      const after = scoreCore({ issues: issues.map((i) => (i.key === issueKey ? fixed : i)) }, now).score;
      return Math.max(0, after - before);
    })(),
    blockedBy: blockedByOf(issue).map((k) => ({
      key: k,
      summary: byKey.get(k)?.summary ?? null,
      done: byKey.has(k) ? isDone(byKey.get(k)) : null,
    })),
    // Only open dependents are actually held up; a Done dependent is
    // history, not work this issue is still blocking.
    blocks: issues
      .filter((i) => i.key !== issueKey && !isDone(i) && blockedByOf(i).includes(issueKey))
      .map((i) => i.key),
  };
}

/**
 * Release-notes draft (Markdown) generated from the same report:
 * what shipped, known issues, and the readiness verdict — ready to paste
 * into Confluence. Lists are capped so a 500-issue release stays readable.
 */
export function releaseNotes(release, report) {
  const issues = normalizeIssues(release?.issues);
  const done = issues.filter(isDone);
  const blockedKeys = new Set(report?.topBlockers ?? []);
  const known = issues.filter((i) => !isDone(i) && blockedKeys.has(i.key));
  const clean = (v) => String(v ?? "").replace(/\s+/g, " ").replace(/^#+\s*/, "").replace(/([\[\]])/g, "\\$1").trim();
  const line = (i) => `- **${clean(i.key)}** ${clean(i.summary)}`.trimEnd();
  const cap = (arr, n = 20) =>
    arr.length > n ? [...arr.slice(0, n), `- …and ${arr.length - n} more`] : arr;
  const conf = report?.confidence;
  return [
    `# ${String(report?.releaseName ?? release?.name ?? "Release").replace(/\s+/g, " ").trim()} — release notes`,
    "",
    `Readiness: **${report?.score ?? "?"}/100 (grade ${report?.grade ?? "?"}) — ${report?.verdict ?? ""}**` +
      (conf ? ` · confidence ${conf.label} (${conf.confidence}%), plausible range ${conf.bandLow}–${conf.bandHigh}` : ""),
    "",
    `## Shipped (${done.length})`,
    ...(done.length ? cap(done.map(line)) : ["- Nothing marked done yet."]),
    "",
    `## Known issues (${known.length} blocked)`,
    ...(known.length ? cap(known.map(line)) : ["- No blocked work."]),
    "",
    "## Before shipping",
    ...((report?.actions ?? []).length
      ? report.actions.slice(0, 5).map((a) => `- ${a.action} (${a.keys.slice(0, 8).join(", ")}${a.keys.length > 8 ? ` +${a.keys.length - 8} more` : ""})`)
      : ["- Nothing blocking — clear to ship."]),
    "",
    "_Generated by ShipCheck from live Jira data. Every point explained._",
  ].join("\n");
}
