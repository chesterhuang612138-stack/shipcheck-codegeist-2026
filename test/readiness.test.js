import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scoreRelease, gradeFor, ruleHits } from "../src/readiness.js";
import { toTeamworkGraph } from "../src/graph.js";
import { SCENARIOS, materialise } from "../src/sample-data.js";

const NOW = new Date("2026-12-06T16:00:00-05:00");

function issue(over = {}) {
  return {
    key: "T-1", summary: "t", type: "Story", status: "To Do", priority: "Medium",
    assignee: "Ada", updatedAt: "2026-12-06T10:00:00-05:00", labels: [],
    prStatus: "none", hasDocs: true, storyPoints: 3,
    dueDate: "2026-12-20T00:00:00-05:00", blockedBy: [], ...over,
  };
}

test("clean release scores 100 / grade A", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [issue({ status: "Done" })] }, NOW);
  assert.equal(r.score, 100);
  assert.equal(r.grade, "A");
  assert.equal(r.verdict, "Ship it");
});

test("empty release scores 100 (nothing open to block it)", () => {
  assert.equal(scoreRelease({ key: "X", name: "x", issues: [] }, NOW).score, 100);
});

test("one blocked issue costs 12, plus its knock-on rules", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [issue({ status: "Blocked", labels: ["blocked"] })] }, NOW);
  assert.equal(r.breakdown.find((b) => b.id === "blocked").penalty, 12);
  assert.equal(r.score, 88); // 12 blocked only: priority Medium, assigned, fresh, no PR
  assert.equal(r.grade, "B");
});

test("rule caps hold: 10 blocked issues cost 24, not 120", () => {
  const issues = Array.from({ length: 10 }, (_, i) => issue({ key: `T-${i}`, status: "Blocked", labels: ["blocked"] }));
  const r = scoreRelease({ key: "X", name: "x", issues }, NOW);
  assert.equal(r.breakdown.find((b) => b.id === "blocked").penalty, 24);
  assert.ok(r.score >= 0);
});

test("grade bands", () => {
  assert.equal(gradeFor(90).grade, "A");
  assert.equal(gradeFor(89).grade, "B");
  assert.equal(gradeFor(75).grade, "B");
  assert.equal(gradeFor(74).grade, "C");
  assert.equal(gradeFor(60).grade, "C");
  assert.equal(gradeFor(59).grade, "D");
});

test("stale rule: >7 days without update", () => {
  const hits = ruleHits("stale", [issue({ updatedAt: "2026-11-20T10:00:00-05:00" })], NOW);
  assert.equal(hits.length, 1);
  const fresh = ruleHits("stale", [issue({ updatedAt: "2026-12-05T10:00:00-05:00" })], NOW);
  assert.equal(fresh.length, 0);
});

test("done work is exempt from open-work rules, but needs docs", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [issue({ status: "Done", assignee: null, hasDocs: false })] }, NOW);
  assert.equal(r.breakdown.find((b) => b.id === "unassigned").penalty, 0);
  assert.equal(r.breakdown.find((b) => b.id === "noDocs").penalty, 2);
});

test("demo scenario checkout-v24 is a messy, not-ready release", () => {
  const r = scoreRelease(materialise(SCENARIOS["checkout-v24"], NOW), NOW);
  assert.ok(r.score >= 20 && r.score < 40, `score was ${r.score}`);
  assert.equal(r.grade, "D");
  assert.equal(r.counts.blocked, 1);
  assert.ok(r.actions.length > 0);
  assert.equal(r.actions[0].rule, "highPriority"); // biggest penalty (16) first
  assert.ok(r.actions.some((a) => a.rule === "blocked")); // blocked is in the list
});

test("blocked scenario scores lower than the messy one", () => {
  const bad = scoreRelease(materialise(SCENARIOS["blocked-release"], NOW), NOW);
  const mid = scoreRelease(materialise(SCENARIOS["checkout-v24"], NOW), NOW);
  assert.ok(bad.score < mid.score);
  assert.equal(bad.grade, "D");
});

test("teamwork graph: release goal + work + people + decision nodes", () => {
  const g = toTeamworkGraph(materialise(SCENARIOS["checkout-v24"], NOW));
  assert.equal(g.counts.goal, 1);
  assert.equal(g.counts.work, 12);
  assert.ok(g.counts.person >= 3);
  assert.equal(g.counts.decision, 1); // CHK-105 blocked
  assert.ok(g.edges.some((e) => e.type === "DEPENDS_ON"));
  assert.ok(g.edges.some((e) => e.type === "OWNS"));
});

test("forge mirror copies are identical to src (sync enforced)", () => {
  for (const f of ["readiness.js", "graph.js"]) {
    const a = readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
    const b = readFileSync(new URL(`../forge-app/src/${f}`, import.meta.url), "utf8");
    assert.equal(a, b, `${f} diverged — run: npm run sync-forge`);
  }
});

test("manifest wires Rovo agent actions and MCP tools to real handlers", () => {
  const manifest = readFileSync(new URL("../forge-app/manifest.yml", import.meta.url), "utf8");
  const index = readFileSync(new URL("../forge-app/src/index.js", import.meta.url), "utf8");
  for (const key of ["get-release-readiness", "list-release-blockers", "get-teamwork-graph"]) {
    assert.ok(manifest.includes(`key: ${key}`), `action ${key} declared`);
  }
  assert.ok(manifest.includes("rovo:agent:"), "rovo agent module");
  assert.ok(manifest.includes("rovo:mcp:"), "rovo mcp module");
  for (const fn of ["getReleaseReadinessAction", "listReleaseBlockersAction", "getTeamworkGraphAction"]) {
    assert.ok(manifest.includes(`handler: index.${fn}`), `${fn} in manifest`);
    assert.ok(index.includes(`export async function ${fn}`), `${fn} exported`);
  }
});

test("manifest declares only read scopes (no write access)", () => {
  const manifest = readFileSync(new URL("../forge-app/manifest.yml", import.meta.url), "utf8");
  const scopes = [...manifest.matchAll(/- ((?:read|write|manage):[a-z:-]+)/g)].map((m) => m[1]);
  assert.deepEqual(scopes.sort(), ["read:jira-user", "read:jira-work"]);
});

test("LICENSE file exists and is MIT", () => {
  const license = readFileSync(new URL("../LICENSE", import.meta.url), "utf8");
  assert.ok(license.startsWith("MIT License"));
});

test("statusCategory done counts as done whatever the status is called", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [issue({ status: "Shipped", statusCategory: "done", assignee: null })] }, NOW);
  assert.equal(r.counts.done, 1);
  assert.equal(r.breakdown.find((b) => b.id === "unassigned").penalty, 0);
});

test("a blocker link to a Done issue no longer blocks", () => {
  const issues = [
    issue({ key: "T-1", status: "In Progress", blockedBy: ["T-2"] }),
    issue({ key: "T-2", status: "Done" }),
  ];
  const r = scoreRelease({ key: "X", name: "x", issues }, NOW);
  assert.equal(r.breakdown.find((b) => b.id === "blocked").penalty, 0);
  // ...but a link to an issue outside the release still counts.
  const ext = scoreRelease({ key: "X", name: "x", issues: [issue({ blockedBy: ["EXT-9"] })] }, NOW);
  assert.equal(ext.breakdown.find((b) => b.id === "blocked").penalty, 12);
});

test("dependency analysis finds root blockers and unblock order", () => {
  const r = scoreRelease(materialise(SCENARIOS["checkout-v24"], NOW), NOW);
  assert.equal(r.dependencies.rootBlockers[0].key, "CHK-108");
  assert.deepEqual(r.dependencies.longestChain.chain, ["CHK-105", "CHK-108"]);
  assert.deepEqual(r.dependencies.unblockOrder, ["CHK-108", "CHK-105"]);
  assert.equal(r.dependencies.cycles.length, 0);
});

test("dependency analysis detects a blocking cycle", () => {
  const r = scoreRelease(materialise(SCENARIOS["blocked-release"], NOW), NOW);
  assert.equal(r.dependencies.cycles.length, 1);
  assert.deepEqual([...r.dependencies.cycles[0]].sort(), ["STK-1", "STK-2", "STK-3"]);
  assert.equal(r.dependencies.longestChain.length, 3);
});

test("fastest path simulates real re-scores up to a shippable grade", () => {
  const r = scoreRelease(materialise(SCENARIOS["checkout-v24"], NOW), NOW);
  const fp = r.fastestPath;
  assert.equal(fp.startScore, r.score);
  assert.ok(fp.steps.length >= 2 && fp.steps.length <= 9);
  assert.ok(fp.reachesTarget, `projected ${fp.projectedScore}`);
  assert.ok(fp.projectedScore >= 90);
  // Steps are monotonic and gains add up to the projection.
  let prev = fp.startScore;
  for (const s of fp.steps) {
    assert.equal(s.scoreAfter, prev + s.gain);
    prev = s.scoreAfter;
  }
  assert.equal(prev, fp.projectedScore);
  assert.equal(fp.pointsToNextGrade, 60 - r.score);
});

test("fastest path is empty for an already-shippable release", () => {
  const r = scoreRelease(materialise(SCENARIOS["clean-release"], NOW), NOW);
  assert.equal(r.fastestPath.steps.length, 0);
  assert.equal(r.fastestPath.pointsToNextGrade, 0);
});

test("manifest wires the fastest-path action to a real handler", () => {
  const manifest = readFileSync(new URL("../forge-app/manifest.yml", import.meta.url), "utf8");
  const index = readFileSync(new URL("../forge-app/src/index.js", import.meta.url), "utf8");
  assert.ok(manifest.includes("key: get-fastest-path"), "action declared");
  assert.ok(manifest.includes("handler: index.getFastestPathAction"), "handler in manifest");
  assert.ok(index.includes("export async function getFastestPathAction"), "handler exported");
});
