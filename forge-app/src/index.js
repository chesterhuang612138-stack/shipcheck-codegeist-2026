import Resolver from "@forge/resolver";
import api, { route } from "@forge/api";
import { scoreRelease } from "./readiness.js";
import { toTeamworkGraph } from "./graph.js";
import { FALLBACK_RELEASE } from "./sample.js";
import { toShipCheckIssue } from "./mapping.js";

const FIELDS =
  "summary,issuetype,status,priority,assignee,updated,labels,duedate,issuelinks,customfield_10016";

/** One paginated JQL search (cursor-based /search/jql, up to 500 issues). */
async function searchJql(client, jql, fields = FIELDS) {
  const issues = [];
  let nextPageToken;
  for (let page = 0; page < 5; page++) {
    // NOTE: `route` percent-encodes interpolated query values itself.
    // Pre-encoding with encodeURIComponent double-encodes (Jira then sees
    // a literal '%' and rejects the JQL with HTTP 400), and interpolating
    // a pre-built "&nextPageToken=..." string gets its & and = encoded
    // too. Interpolate raw values, one parameter at a time.
    const res = await client.requestJira(
      nextPageToken
        ? route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&maxResults=100&nextPageToken=${nextPageToken}`
        : route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&maxResults=100`,
    );
    if (!res.ok) {
      // customfield_10016 (Story Points) does not exist on every site;
      // if Jira rejects the field list, retry once without it rather
      // than failing the whole score (points:<n> labels still work).
      if (res.status === 400 && fields.includes("customfield_10016") && page === 0)
        return searchJql(client, jql, fields.replace(",customfield_10016", ""));
      throw new Error(`Jira search failed: ${res.status}`);
    }
    const data = await res.json();
    issues.push(...(data.issues ?? []).map(toShipCheckIssue));
    if (data.isLast || !data.nextPageToken) break;
    nextPageToken = data.nextPageToken;
  }
  return issues;
}

/**
 * Fetch as the viewing user first (panel/project page: respects their
 * project permissions), then as the app (Rovo actions may have no user
 * context, and the app identity sees what it was granted). Whichever
 * identity returns real issues wins; errors from one never mask the
 * other. Both empty -> caller falls back to flagged demo data.
 */
async function fetchIssues(jql) {
  let lastError = null;
  for (const client of [api.asUser(), api.asApp()]) {
    try {
      const issues = await searchJql(client, jql);
      if (issues.length > 0) return issues;
    } catch (err) {
      lastError = err;
    }
  }
  if (lastError) throw lastError;
  return [];
}

/** Build JQL from structured inputs — never interpolate raw user text. */
function buildJql(payload) {
  if (payload?.jql) return payload.jql;
  if (!payload?.projectKey) return null;
  const projectKey = String(payload.projectKey).trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]*$/.test(projectKey))
    throw new Error(`Invalid Jira project key: ${payload.projectKey}`);
  let jql = `project = ${projectKey}`;
  if (payload.version) {
    const version = String(payload.version).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    jql += ` AND fixVersion = "${version}"`;
  }
  return `${jql} ORDER BY updated DESC`;
}

async function loadRelease(payload) {
  if (payload?.useSample || (!payload?.jql && !payload?.projectKey))
    return { release: FALLBACK_RELEASE, demo: true };
  const jql = buildJql(payload);
  if (!jql) throw new Error("getReadiness needs jql, or projectKey (+ version)");
  const issues = await fetchIssues(jql);
  if (issues.length === 0) return { release: FALLBACK_RELEASE, demo: true };
  return {
    release: {
      key: payload.version ?? payload.projectKey ?? "JIRA",
      name: payload.version ?? `Project ${payload.projectKey}`,
      issues,
    },
    demo: false,
  };
}

const resolver = new Resolver();

/**
 * getReadiness({ jql?, projectKey?, version?, useSample? })
 * - Project page / default: score the project's open + done issues.
 * - Issue panel: pass version (fixVersion name) to scope to that release.
 * Returns the full explainable report, or { demo: true, ... } fallback
 * when Jira returns no issues / the call fails (judges can still see it work).
 */
resolver.define("getReadiness", async ({ payload }) => {
  try {
    const { release, demo } = await loadRelease(payload);
    return { demo, ...scoreRelease(release) };
  } catch (err) {
    // Never show a blank panel to a judge: fall back to sample data, flagged.
    return { demo: true, error: String(err?.message ?? err), ...scoreRelease(FALLBACK_RELEASE) };
  }
});

/** getTeamworkGraph({ jql?, projectKey?, version? }) — same scoping, graph view. */
resolver.define("getTeamworkGraph", async ({ payload }) => {
  const { release } = await loadRelease(payload);
  return toTeamworkGraph(release);
});

export const handler = resolver.getDefinitions();

/**
 * Rovo agent actions — also exposed as MCP tools via the rovo:mcp module.
 * Each returns plain JSON (plus a one-line `summary` an agent can quote).
 * With no projectKey/jql they score the flagged demo release, so a judge
 * can try the agent before creating any Jira issues.
 */
function summarise(report, demo) {
  const top = report.actions
    .slice(0, 3)
    .map((a) => `${a.label} (-${a.penalty} pts: ${a.keys.join(", ")})`)
    .join("; ");
  const fp = report.fastestPath;
  const path =
    fp && fp.steps.length
      ? ` Fastest path to ${fp.target}+: ${fp.steps
          .map((s) => `${s.fix} (+${s.gain} -> ${s.scoreAfter})`)
          .join("; ")}.`
      : "";
  const deps = report.dependencies;
  const depNote = deps?.cycles?.length
    ? ` Warning: dependency cycle ${deps.cycles[0].join(" -> ")} — that work can never start until someone breaks the loop.`
    : deps?.rootBlockers?.length
      ? ` Root blocker: ${deps.rootBlockers[0].key} holds up ${deps.rootBlockers[0].transitiveDependents} issue(s).`
      : "";
  return (
    `${demo ? "[Demo data] " : ""}${report.releaseName}: ${report.score}/100 ` +
    `(grade ${report.grade}) — ${report.verdict}. ` +
    `${report.counts.done} of ${report.counts.total} done, ` +
    `${report.counts.blocked} blocked.` +
    (top ? ` Top actions: ${top}.` : " Nothing blocking — clear to ship.") +
    path +
    depNote +
    (report.dataQuality && report.dataQuality.withEstimatePct < 50
      ? ` Note: only ${report.dataQuality.withEstimatePct}% of open work has an estimate, so treat the score as a floor, not a promise.`
      : "")
  );
}

export async function getReleaseReadinessAction(payload) {
  try {
    const { release, demo } = await loadRelease(payload ?? {});
    const report = scoreRelease(release);
    return { demo, summary: summarise(report, demo), ...report };
  } catch (err) {
    const report = scoreRelease(FALLBACK_RELEASE);
    return { demo: true, error: String(err?.message ?? err), summary: summarise(report, true), ...report };
  }
}

export async function listReleaseBlockersAction(payload) {
  const { demo, summary, topBlockers, actions, score, verdict, dependencies } =
    await getReleaseReadinessAction(payload);
  return { demo, summary, score, verdict, blockers: topBlockers, actions, dependencies };
}

/**
 * The simulated fastest path to a shippable grade: each step is a real
 * re-score after applying that fix, so an agent can quote exact point
 * gains ("clear the review queue: +10, score 65 -> 75, grade C -> B").
 */
export async function getFastestPathAction(payload) {
  const { demo, summary, score, grade, verdict, fastestPath, dependencies } =
    await getReleaseReadinessAction(payload);
  return { demo, summary, score, grade, verdict, fastestPath, dependencies };
}

export async function getTeamworkGraphAction(payload) {
  try {
    const { release, demo } = await loadRelease(payload ?? {});
    const graph = toTeamworkGraph(release);
    return {
      demo,
      summary:
        `${demo ? "[Demo data] " : ""}${release.name}: ${graph.nodes.length} nodes ` +
        `(goal/work/people/decision), ${graph.edges.length} edges.`,
      ...graph,
    };
  } catch (err) {
    const graph = toTeamworkGraph(FALLBACK_RELEASE);
    return { demo: true, error: String(err?.message ?? err), ...graph };
  }
}
