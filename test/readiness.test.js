import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scoreRelease, gradeFor, ruleHits, simulateFixes, scoreConfidence, issueFocus, analyzeDependencies, ownerLoad, fastestPath, releaseNotes } from "../src/readiness.js";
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

import { toShipCheckIssue } from "../forge-app/src/mapping.js";

test("jira mapping: blockedBy only from inward 'is blocked by' links", () => {
  const j = {
    key: "A-1",
    fields: {
      summary: "a", status: { name: "In Progress", statusCategory: { key: "indeterminate" } },
      issuelinks: [
        // A-1 is blocked by A-2 (inwardIssue = blocker)
        { type: { name: "Blocks", inward: "is blocked by", outward: "blocks" }, inwardIssue: { key: "A-2" } },
        // A-1 blocks A-3 (outwardIssue) — must NOT count as A-1's blocker
        { type: { name: "Blocks", inward: "is blocked by", outward: "blocks" }, outwardIssue: { key: "A-3" } },
        // unrelated link type
        { type: { name: "Relates", inward: "relates to", outward: "relates to" }, inwardIssue: { key: "A-4" } },
      ],
    },
  };
  assert.deepEqual(toShipCheckIssue(j).blockedBy, ["A-2"]);
});

test("status matching: 'Unblocked' and 'Reviewed' are not blocked/in-review", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ key: "T-1", status: "Unblocked" }),
    issue({ key: "T-2", status: "Reviewed" }),
  ] }, NOW);
  assert.equal(r.breakdown.find((b) => b.id === "blocked").penalty, 0);
  assert.equal(r.breakdown.find((b) => b.id === "review").penalty, 0);
});

test("graph: done blocker makes no decision node; external dep gets a node", () => {
  const g = toTeamworkGraph({ key: "X", name: "x", issues: [
    issue({ key: "T-1", status: "In Progress", blockedBy: ["T-2", "EXT-9"] }),
    issue({ key: "T-2", status: "Done" }),
  ] });
  assert.ok(g.nodes.some((n) => n.id === "work:EXT-9" && n.meta.external));
  const nodeIds = new Set(g.nodes.map((n) => n.id));
  assert.ok(g.edges.every((e) => nodeIds.has(e.from) && nodeIds.has(e.to)), "no dangling edges");
});

test("fastest path revisits a rule when a later fix creates new hits", () => {
  // 4 done issues missing docs (noDocs cap 8) get fixed first; finishing
  // the 2 high-priority issues then creates fresh missing-docs debt that
  // only a second noDocs step can clear.
  const issues = [
    ...Array.from({ length: 4 }, (_, i) => issue({ key: `D-${i}`, status: "Done", hasDocs: false })),
    issue({ key: "H-1", status: "In Progress", priority: "High", hasDocs: false }),
    issue({ key: "H-2", status: "In Progress", priority: "High", hasDocs: false }),
    issue({ key: "U-1", status: "To Do", assignee: null, storyPoints: null, dueDate: null }),
  ];
  const r = scoreRelease({ key: "X", name: "x", issues }, NOW);
  assert.ok(r.fastestPath.projectedScore >= 95, `projected ${r.fastestPath.projectedScore}`);
});

test("report carries data-quality percentages", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ key: "T-1", storyPoints: null, dueDate: null }),
    issue({ key: "T-2", status: "Done", hasDocs: false }),
  ] }, NOW);
  assert.equal(r.dataQuality.withEstimatePct, 0);
  assert.equal(r.dataQuality.withDueDatePct, 0);
  assert.equal(r.dataQuality.doneWithDocsPct, 0);
});

test("searchJql interpolates raw values into route (no double-encoding)", () => {
  const index = readFileSync(new URL("../forge-app/src/index.js", import.meta.url), "utf8");
  assert.ok(!index.includes("encodeURIComponent(jql)"), "route encodes query values itself");
  assert.ok(index.includes("nextPageToken=${nextPageToken}"), "pagination token is its own parameter");
});

test("overdue: date-only due date today is not overdue (any timezone)", () => {
  const dueToday = ruleHits("overdue", [issue({ dueDate: "2026-12-06" })], NOW);
  assert.equal(dueToday.length, 0);
  const dueYesterday = ruleHits("overdue", [issue({ dueDate: "2026-12-05" })], NOW);
  assert.equal(dueYesterday.length, 1);
  const garbage = ruleHits("overdue", [issue({ dueDate: "not-a-date" })], NOW);
  assert.equal(garbage.length, 0);
});

test("whitespace priority/assignee and NaN estimate do not slip through", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ priority: " High ", assignee: "   ", storyPoints: NaN }),
  ] }, NOW);
  assert.equal(r.breakdown.find((b) => b.id === "highPriority").penalty, 4);
  assert.equal(r.breakdown.find((b) => b.id === "unassigned").penalty, 3);
  assert.equal(r.breakdown.find((b) => b.id === "noEstimate").penalty, 1);
  assert.equal(r.dataQuality.withEstimatePct, 0);
});

test("self blocker links are stripped as data errors", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ key: "T-1", blockedBy: ["T-1", "T-1"] }),
  ] }, NOW);
  assert.equal(r.counts.blocked, 0);
  assert.deepEqual(r.dependencies.cycles, []);
  assert.deepEqual(r.dependencies.rootBlockers, []);
});

test("graph: 'blocked' label makes a decision node; same person merges", () => {
  const g = toTeamworkGraph({ key: "X", name: "x", issues: [
    issue({ key: "T-1", labels: ["blocked"], assignee: "Mina Park" }),
    issue({ key: "T-2", assignee: "mina  park" }),
    issue({ key: "T-1", assignee: "Mina Park", updatedAt: "2026-12-05T10:00:00-05:00" }),
  ] });
  assert.equal(g.counts.decision, 1);
  assert.equal(g.counts.person, 1);
  assert.equal(g.counts.work, 2);
  const ids = g.nodes.map((n) => n.id);
  assert.equal(new Set(ids).size, ids.length, "node ids unique");
});

test("jira mapping: PR label precedence, deduped blockers, string points", () => {
  const j = {
    key: "A-1",
    fields: {
      summary: "a", status: { name: "In Progress", statusCategory: { key: "indeterminate" } },
      labels: ["pr-open", "pr-merged"],
      customfield_10016: "5",
      issuelinks: [
        { type: { name: "Blocks", inward: "is blocked by" }, inwardIssue: { key: "A-2" } },
        { type: { name: "Blocks", inward: "is blocked by" }, inwardIssue: { key: "A-2" } },
        { type: { name: "Blocks", inward: "is blocked by" }, inwardIssue: { key: "A-1" } },
      ],
    },
  };
  const mapped = toShipCheckIssue(j);
  assert.equal(mapped.prStatus, "merged");
  assert.equal(mapped.storyPoints, 5);
  assert.deepEqual(mapped.blockedBy, ["A-2"]);
});

test("dependency chain: diamond graph resolves fast and correctly", () => {
  // 30 layers x 2 nodes, each blocked by both nodes in the next layer:
  // naive re-walking is 2^30 paths; memoised DFS is instant.
  const issues = [];
  for (let layer = 0; layer < 30; layer++)
    for (const side of ["a", "b"])
      issues.push(issue({
        key: `L${layer}${side}`,
        blockedBy: layer < 29 ? [`L${layer + 1}a`, `L${layer + 1}b`] : [],
      }));
  const started = Date.now();
  const r = scoreRelease({ key: "X", name: "x", issues }, NOW);
  assert.ok(Date.now() - started < 2000, "must not hang");
  assert.equal(r.dependencies.longestChain.length, 30);
});

test("demo frontend escapes rendered values; server caps invoke body", () => {
  const app = readFileSync(new URL("../demo/public/app.js", import.meta.url), "utf8");
  assert.ok(app.includes("esc(b.label)") && app.includes("esc(s.fix)") && app.includes("esc(e.from)"));
  const server = readFileSync(new URL("../demo/server.js", import.meta.url), "utf8");
  assert.ok(server.includes("65_536") && server.includes('"index.html", "app.js", "styles.css"'));
});

test("confidence band widens on thin data, narrows on complete data", () => {
  const thin = scoreRelease({ key: "X", name: "x", issues: [issue({ storyPoints: null, dueDate: null })] }, NOW);
  assert.ok(thin.confidence.confidence < 60, "thin data is low confidence");
  assert.ok(thin.confidence.bandHigh - thin.confidence.bandLow >= 10, "wide band");
  const rich = scoreConfidence({ score: 90, counts: { total: 20 }, dataQuality: { withEstimatePct: 100, withDueDatePct: 100, doneWithDocsPct: 100 } });
  assert.equal(rich.confidence, 100);
  assert.equal(rich.bandLow, 90);
  assert.equal(rich.bandHigh, 90);
});

test("owner load names the bottleneck, unassigned included", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ key: "T-1", assignee: "Ada", status: "Blocked", labels: ["blocked"], priority: "High" }),
    issue({ key: "T-2", assignee: "Ada" }),
    issue({ key: "T-3", assignee: null }),
    issue({ key: "T-4", assignee: "Bo", status: "Done" }),
  ] }, NOW);
  assert.equal(r.ownerLoad.bottleneck.assignee, "Ada");
  assert.equal(r.ownerLoad.bottleneck.blocked, 1);
  assert.ok(r.ownerLoad.owners.some((o) => o.assignee === "(unassigned)"));
  assert.ok(!r.ownerLoad.owners.some((o) => o.assignee === "Bo"), "done work carries nobody");
});

test("what-if simulator re-scores chosen fixes exactly, ignores junk", () => {
  const release = materialise(SCENARIOS["checkout-v24"], NOW);
  const sim = simulateFixes(release, ["review", "unassigned", "nonsense", "review"], NOW);
  assert.equal(sim.steps.length, 2, "deduped + unknown rules dropped");
  assert.ok(sim.projectedScore > sim.startScore);
  assert.equal(sim.steps[0].gain + sim.steps[1].gain, sim.projectedScore - sim.startScore);
  const none = simulateFixes(release, [], NOW);
  assert.equal(none.projectedScore, none.startScore);
});

test("release notes draft carries verdict, shipped and known issues", () => {
  const r = scoreRelease(materialise(SCENARIOS["checkout-v24"], NOW), NOW);
  assert.ok(r.releaseNotes.includes("## Shipped (4)"));
  assert.ok(r.releaseNotes.includes("CHK-105"), "blocked work is a known issue");
  assert.ok(r.releaseNotes.includes(`${r.score}/100`));
  assert.ok(r.releaseNotes.includes("confidence"));
});

test("manifest wires the release-notes action to a real handler", () => {
  const manifest = readFileSync(new URL("../forge-app/manifest.yml", import.meta.url), "utf8");
  const index = readFileSync(new URL("../forge-app/src/index.js", import.meta.url), "utf8");
  assert.ok(manifest.includes("key: get-release-notes"));
  assert.ok(manifest.includes("handler: index.getReleaseNotesAction"));
  assert.ok(index.includes("export async function getReleaseNotesAction"));
  assert.equal(manifest.split("- get-release-notes").length - 1, 2, "agent + MCP both list it");
});

test("forge frontend has no undefined identifiers in JSX props", () => {
  const jsx = readFileSync(new URL("../forge-app/src/frontend.jsx", import.meta.url), "utf8");
  // Regression: appearance={tone} crashed the panel whenever penalties > 0.
  assert.ok(!jsx.includes("appearance={tone}"));
  for (const m of jsx.matchAll(/appearance=\{([a-zA-Z]+)\}/g))
    assert.ok(jsx.includes(`const ${m[1]}`) || jsx.includes(`let ${m[1]}`), `${m[1]} is defined`);
});

test("forge-app package.json must not set type:module (breaks webpack CJS interop)", () => {
  const pkg = JSON.parse(
    readFileSync(new URL("../forge-app/package.json", import.meta.url), "utf8"),
  );
  // Regression (real Jira, Dec 2026): with "type": "module", the Forge
  // bundler's webpack treated src/index.js as strict ESM and bound the
  // default import of CJS @forge/resolver to its namespace object, so
  // `new Resolver()` threw "out_namespaceObject is not a constructor"
  // and both the issue panel and project page failed to render.
  assert.notEqual(pkg.type, "module");
});

test("forge frontend only renders components that @forge/react exports", () => {
  const jsx = readFileSync(new URL("../forge-app/src/frontend.jsx", import.meta.url), "utf8");
  // Regression (real Jira, Dec 2026): frontend imported `Section`, which
  // @forge/react does not export. The import bound to undefined, so the
  // panel showed "Scoring…" then blanked the moment the report rendered
  // (project page white screen, issue panel title only). UI Kit has no
  // Section — layout sections are Stack/Box.
  const importBlock = jsx.match(/import ForgeReconciler, \{([^}]+)\} from "@forge\/react"/);
  assert.ok(importBlock, "frontend imports from @forge/react");
  const imported = new Set(
    importBlock[1].split(",").map((s) => s.trim()).filter(Boolean),
  );
  assert.ok(!imported.has("Section"), "Section is not a UI Kit export");
  // Every capitalised JSX tag must be imported (or locally defined).
  const defined = new Set([...imported, "App", "React"]);
  for (const m of jsx.matchAll(/<([A-Z][A-Za-z0-9]*)/g))
    assert.ok(defined.has(m[1]), `<${m[1]}> is imported/defined, not undefined`);
  // When the Forge deps are installed, verify against the real exports.
  try {
    const dts =
      readFileSync(new URL("../forge-app/node_modules/@forge/react/out/components/ui-kit-components.d.ts", import.meta.url), "utf8") +
      readFileSync(new URL("../forge-app/node_modules/@forge/react/out/index.d.ts", import.meta.url), "utf8");
    for (const name of imported)
      assert.ok(new RegExp(`\\b${name}\\b`).test(dts), `${name} exists in @forge/react`);
  } catch (err) {
    if (err.code !== "ENOENT") throw err; // CI without forge deps: static checks above still ran
  }
});

test("duplicate issue keys are scored once, junk rows dropped", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ key: "T-1", status: "Blocked", labels: ["blocked"] }),
    issue({ key: "T-1", status: "Blocked", labels: ["blocked"] }),
    null, { summary: "no key" },
  ] }, NOW);
  assert.equal(r.counts.total, 1);
  assert.equal(r.breakdown.find((b) => b.id === "blocked").penalty, 12);
});

test("negative estimates count as no estimate; zero is a real estimate", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ key: "T-1", storyPoints: -5 }),
    issue({ key: "T-2", storyPoints: 0 }),
    issue({ key: "T-3", storyPoints: 2.25 }),
  ] }, NOW);
  assert.equal(r.breakdown.find((b) => b.id === "noEstimate").count, 1);
  assert.equal(r.ownerLoad.bottleneck.points, 2.3);
  const mapped = toShipCheckIssue({ key: "A-1", fields: { summary: "a", customfield_10016: -3 } });
  assert.equal(mapped.storyPoints, null);
});

test("issue focus names this issue's deductions, blockers and dependents", () => {
  const release = { key: "X", name: "x", issues: [
    issue({ key: "T-1", status: "Blocked", labels: ["blocked"], priority: "High", blockedBy: ["T-2"] }),
    issue({ key: "T-2", status: "In Progress" }),
    issue({ key: "T-3", blockedBy: ["T-1"] }),
  ] };
  const f = issueFocus(release, "T-1", NOW);
  assert.deepEqual(f.deductions.map((d) => d.rule), ["blocked", "highPriority"]);
  assert.equal(f.pointsAtStake, 28); // 12+4 own rules + 12 knock-on: finishing T-1 unblocks T-3
  assert.equal(f.blockedBy[0].key, "T-2");
  assert.deepEqual(f.blocks, ["T-3"]);
  assert.equal(issueFocus(release, "NOPE-1", NOW), null);
});

test("empty release is flagged, confidence says nothing to score", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [] }, NOW);
  assert.equal(r.empty, true);
  assert.equal(r.confidence.confidence, 0);
  assert.match(r.confidence.note, /No issues in scope/);
  assert.equal(r.confidence.bandLow, r.confidence.bandHigh);
});

test("release notes flatten hostile summaries instead of breaking Markdown", () => {
  const r = scoreRelease({ key: "X", name: "x\n# injected", issues: [
    issue({ key: "T-1", status: "Done", summary: "line one\n## fake heading" }),
  ] }, NOW);
  assert.ok(!r.releaseNotes.includes("\n## fake heading"));
  assert.ok(r.releaseNotes.includes("line one ## fake heading"));
});


// --- Round 8 hardening (2026-12-15): boundary cases found by audit ---

test("prStatus matching is case-insensitive", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ key: "T-1", prStatus: "Open" }),
    issue({ key: "T-2", prStatus: " CHANGES " }),
  ] }, NOW);
  assert.equal(r.breakdown.find((b) => b.id === "prOpen").count, 1);
  assert.equal(r.breakdown.find((b) => b.id === "review").count, 1);
});

test("impossible calendar due dates are not overdue", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ key: "T-1", dueDate: "2026-02-30" }),
    issue({ key: "T-2", dueDate: "2026-13-01" }),
    issue({ key: "T-3", dueDate: "2026-12-01" }),
  ] }, NOW);
  assert.deepEqual(r.breakdown.find((b) => b.id === "overdue").issues.map((i) => i.key), ["T-3"]);
});

test("issue focus does not claim to block Done dependents", () => {
  const release = { key: "X", name: "x", issues: [
    issue({ key: "T-1" }),
    issue({ key: "T-2", status: "Done", blockedBy: ["T-1"] }),
    issue({ key: "T-3", blockedBy: ["T-1"] }),
  ] };
  assert.deepEqual(issueFocus(release, "T-1", NOW).blocks, ["T-3"]);
});

test("graph drops self-dependency edges", () => {
  const g = toTeamworkGraph({ key: "X", name: "x", issues: [
    issue({ key: "T-1", blockedBy: ["T-1", "EXT-1"] }),
  ] });
  assert.ok(!g.edges.some((e) => e.from === e.to));
  assert.ok(g.edges.some((e) => e.to === "work:EXT-1" && e.type === "DEPENDS_ON"));
});

test("graph person ids do not collide on punctuation", () => {
  const g = toTeamworkGraph({ key: "X", name: "x", issues: [
    issue({ key: "T-1", assignee: "Sam Lee" }),
    issue({ key: "T-2", assignee: "sam-lee" }),
  ] });
  assert.equal(g.counts.person, 2);
  assert.equal(new Set(g.nodes.filter((n) => n.type === "person").map((n) => n.id)).size, 2);
});

test("graph dedupes duplicate issue keys in edges too", () => {
  const g = toTeamworkGraph({ key: "X", name: "x", issues: [
    issue({ key: "T-1" }), issue({ key: "T-1" }),
  ] });
  assert.equal(g.counts.work, 1);
  assert.equal(g.edges.filter((e) => e.type === "PART_OF").length, 1);
});

test("dependency analysis ignores duplicate rows", () => {
  const deps = analyzeDependencies([
    issue({ key: "T-1" }),
    issue({ key: "T-2", blockedBy: ["T-1"] }),
    issue({ key: "T-2", blockedBy: ["T-1"] }),
  ]);
  assert.equal(deps.rootBlockers[0].directDependents, 1);
});

test("owner load ignores duplicate rows", () => {
  const load = ownerLoad([issue({ key: "T-1" }), issue({ key: "T-1" })], NOW);
  assert.equal(load.owners[0].open, 1);
});

test("release notes dedupe duplicate shipped rows on direct call", () => {
  const release = { key: "X", name: "x", issues: [
    issue({ key: "T-1", status: "Done" }), issue({ key: "T-1", status: "Done" }),
  ] };
  const notes = releaseNotes(release, scoreRelease(release, NOW));
  assert.match(notes, /## Shipped \(1\)/);
});

test("jira mapping: junk story-points field falls back to points label", () => {
  const mapped = toShipCheckIssue({ key: "A-1", fields: {
    summary: "a", customfield_10016: "3 pts", labels: ["points:5"],
  } });
  assert.equal(mapped.storyPoints, 5);
});

test("jira mapping survives non-array issuelinks and non-string assignee", () => {
  const mapped = toShipCheckIssue({ key: "A-1", fields: {
    summary: "a", issuelinks: { nope: true }, assignee: { displayName: 42 },
  } });
  assert.equal(mapped.hasDocs, false);
  assert.deepEqual(mapped.blockedBy, []);
  assert.equal(mapped.assignee, null);
});

test("score never drops below zero under every rule at cap", () => {
  const issues = Array.from({ length: 30 }, (_, n) => issue({
    key: `T-${n}`, status: "Blocked", priority: "Highest", assignee: null,
    updatedAt: "2026-11-01T10:00:00-05:00", prStatus: "changes",
    storyPoints: null, dueDate: "2026-12-01", blockedBy: ["EXT-1"],
  }));
  const r = scoreRelease({ key: "X", name: "x", issues }, NOW);
  assert.ok(r.score >= 0);
  assert.equal(r.grade, "D");
});

test("fastest path projected score matches a real re-score of its steps", () => {
  const release = { key: "X", name: "x", issues: [
    issue({ key: "T-1", status: "Blocked", labels: ["blocked"] }),
    issue({ key: "T-2", assignee: null, storyPoints: null }),
  ] };
  const fp = fastestPath(release, NOW);
  const sim = simulateFixes(release, fp.steps.map((s) => s.rule), NOW);
  assert.equal(sim.projectedScore, fp.projectedScore);
});

test("simulateFixes dedupes repeated rule ids", () => {
  const release = { key: "X", name: "x", issues: [issue({ key: "T-1", assignee: null })] };
  const sim = simulateFixes(release, ["unassigned", "unassigned"], NOW);
  assert.equal(sim.steps.length, 1);
});

test("confidence band stays inside 0-100 at the extremes", () => {
  const thin = scoreRelease({ key: "X", name: "x", issues: [
    issue({ key: "T-1", storyPoints: null, dueDate: null }),
  ] }, NOW);
  assert.ok(thin.confidence.bandLow >= 0 && thin.confidence.bandHigh <= 100);
  assert.equal(scoreConfidence(null).label, "low");
});

test("stale rule boundary: exactly 7 days is not stale, 8 is", () => {
  const at = (d) => issue({ key: "T-1", updatedAt: d });
  assert.equal(ruleHits("stale", [at("2026-11-29T16:00:00-05:00")], NOW).length, 0);
  assert.equal(ruleHits("stale", [at("2026-11-28T16:00:00-05:00")], NOW).length, 1);
});

test("frontend warns when scope is empty instead of implying ship it", () => {
  const jsx = readFileSync(new URL("../forge-app/src/frontend.jsx", import.meta.url), "utf8");
  assert.match(jsx, /report\.empty/);
  assert.match(jsx, /Nothing in scope yet/);
});

test("agent summary only names a bottleneck when work is blocked or high", () => {
  const idx = readFileSync(new URL("../forge-app/src/index.js", import.meta.url), "utf8");
  assert.match(idx, /bottleneck\.blocked > 0 \|\| report\.ownerLoad\.bottleneck\.highPriority > 0/);
});


test("fetch never escalates from empty asUser result to asApp", () => {
  const idx = readFileSync(new URL("../forge-app/src/index.js", import.meta.url), "utf8");
  assert.match(idx, /allowAppFallback/);
  assert.ok(!idx.includes("Whichever\n * identity returns real issues wins"));
  // Resolver (panel) must not pass the fallback flag.
  const resolverBlock = idx.slice(idx.indexOf('resolver.define("getReadiness"'), idx.indexOf('resolver.define("getTeamworkGraph"'));
  assert.ok(!resolverBlock.includes("allowAppFallback: true"));
});

test("audit: malformed issuelink does not kill mapping", () => {
  const m = toShipCheckIssue({ key: "A-1", fields: { summary: "a", issuelinks: [null, { inwardIssue: { key: "A-2" }, type: { inward: "is blocked by" } }] } });
  assert.deepEqual(m.blockedBy, ["A-2"]);
  assert.equal(toShipCheckIssue(null).key, undefined);
});

test("audit: clearing review does not clear blocked (no status crosstalk)", () => {
  const rel = { key: "X", name: "x", issues: [issue({ key: "T-1", status: "Blocked", prStatus: "changes" })] };
  const sim = simulateFixes(rel, ["review"], NOW);
  assert.equal(sim.steps[0].gain, 5);
  assert.equal(sim.projectedScore, 88);
});

test("audit: negated/completed statuses are not blocked/in-review", () => {
  for (const status of ["Not Blocked", "No longer blocked"]) {
    assert.equal(scoreRelease({ key: "X", name: "x", issues: [issue({ status })] }, NOW).counts.blocked, 0, status);
  }
  const r = scoreRelease({ key: "X", name: "x", issues: [issue({ status: "Review Completed" })] }, NOW);
  assert.equal(r.breakdown.find((b) => b.id === "review").count, 0);
});

test("audit: dependency SCC chain/cycles/unblock order are exact", () => {
  const mk = (key, blockedBy = []) => issue({ key, blockedBy });
  const d1 = analyzeDependencies([mk("A", ["C", "E"]), mk("B", ["E"]), mk("C", ["D", "E"]), mk("D", ["C"]), mk("E", ["A"])]);
  assert.equal(d1.longestChain.length, 5);
  assert.deepEqual(d1.longestChain.chain, ["B", "E", "A", "C", "D"]);
  const d2 = analyzeDependencies([mk("D", ["A"]), mk("A", ["B"]), mk("B", ["A"])]);
  assert.deepEqual(d2.unblockOrder, ["A", "B", "D"]);
  assert.deepEqual(d2.cycles, [["A", "B"]]);
});

test("audit: pointsAtStake is cap-aware marginal value", () => {
  const rel = { key: "X", name: "x", issues: [
    issue({ key: "A-1", blockedBy: ["X-1"] }),
    issue({ key: "A-2", blockedBy: ["X-1"] }),
    issue({ key: "A-3", blockedBy: ["X-1"] }),
  ] };
  assert.equal(issueFocus(rel, "A-1", NOW).pointsAtStake, 0);
});

test("audit: junk dates/updatedAt lower confidence, not complete data", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ key: "T-1", updatedAt: null, dueDate: "garbage" }),
    issue({ key: "T-2", updatedAt: "junk", dueDate: "2026-99-99" }),
    issue({ key: "T-3", updatedAt: null, dueDate: "x" }),
  ] }, NOW);
  assert.equal(r.dataQuality.withDueDatePct, 0);
  assert.equal(r.dataQuality.withUpdatedPct, 0);
  assert.ok(r.confidence.confidence < 85);
});

test("audit: owner identity merges case/spacing, splits same-name ids", () => {
  const load = ownerLoad([
    issue({ key: "T-1", assignee: "Alice Smith" }),
    issue({ key: "T-2", assignee: "alice  smith" }),
    issue({ key: "T-3", assignee: "Alice Smith", assigneeId: "u2" }),
  ], NOW);
  assert.equal(load.owners.length, 2);
});

test("audit: mapping blockedBy rejects negated/custom link types", () => {
  const neg = toShipCheckIssue({ key: "A-1", fields: { issuelinks: [{ inwardIssue: { key: "A-2" }, type: { name: "Dependency", inward: "is not blocked by" } }] } });
  assert.deepEqual(neg.blockedBy, []);
  const custom = toShipCheckIssue({ key: "A-1", fields: { issuelinks: [{ inwardIssue: { key: "A-2" }, type: { name: "Blocks", inward: "depends on" } }] } });
  assert.deepEqual(custom.blockedBy, []);
});

test("audit: ruleHits is null-safe and dedupes; newest duplicate wins", () => {
  assert.deepEqual(ruleHits("blocked", null, NOW), []);
  assert.equal(ruleHits("blocked", [issue({ status: "Blocked" }), issue({ status: "Blocked" })], NOW).length, 1);
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ key: "T-1", status: "In Progress", updatedAt: "2026-12-05T10:00:00-05:00" }),
    issue({ key: "T-1", status: "Done", updatedAt: "2026-12-06T10:00:00-05:00" }),
  ] }, NOW);
  assert.equal(r.counts.done, 1);
});

test("audit: statusCategory overrides Done name when reopened", () => {
  const r = scoreRelease({ key: "X", name: "x", issues: [
    issue({ status: "Done", statusCategory: "indeterminate" }),
  ] }, NOW);
  assert.equal(r.counts.open, 1);
});
