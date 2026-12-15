#!/usr/bin/env node
/**
 * ShipCheck standalone demo server — zero dependencies, Node >= 20.
 * Serves the interactive dashboard (demo/public) plus JSON APIs that mirror
 * what the Forge app exposes to Jira/Rovo/MCP:
 *   GET  /api/scenarios
 *   GET  /api/readiness?scenario=checkout-v24
 *   GET  /api/graph?scenario=checkout-v24
 *   GET  /mcp/tools                (MCP-style tool catalogue)
 *   POST /mcp/invoke               { tool: "get_release_readiness", args: { scenario } }
 * Run:  npm run demo   ->  http://localhost:4173
 */
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { scoreRelease, simulateFixes } from "../src/readiness.js";
import { toTeamworkGraph } from "../src/graph.js";
import { SCENARIOS, materialise } from "../src/sample-data.js";

const PORT = Number(process.env.PORT ?? 4173);
const PUBLIC = new URL("./public/", import.meta.url);
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };

const MCP_TOOLS = [
  {
    name: "get_release_readiness",
    description: "Score a Jira release (0-100) with an explainable breakdown: blocked, overdue, review, unassigned, stale and missing-docs work.",
    inputSchema: { type: "object", properties: { scenario: { type: "string", enum: Object.keys(SCENARIOS) } } },
  },
  {
    name: "list_release_blockers",
    description: "List the blocked issues and overdue work standing between a release and shipping.",
    inputSchema: { type: "object", properties: { scenario: { type: "string", enum: Object.keys(SCENARIOS) } } },
  },
  {
    name: "get_fastest_path",
    description: "Simulate fixing one problem at a time and return the fastest path to a shippable score, each step with its exact point gain, plus root blockers and dependency cycles.",
    inputSchema: { type: "object", properties: { scenario: { type: "string", enum: Object.keys(SCENARIOS) } } },
  },
  {
    name: "get_release_notes",
    description: "Draft Markdown release notes from the readiness report: shipped work, known blocked issues, verdict and confidence band.",
    inputSchema: { type: "object", properties: { scenario: { type: "string", enum: Object.keys(SCENARIOS) } } },
  },
  {
    name: "get_teamwork_graph",
    description: "Return the release as Teamwork Graph nodes (goal/work/people/decision) and edges (PART_OF/OWNS/BLOCKED_BY/DEPENDS_ON).",
    inputSchema: { type: "object", properties: { scenario: { type: "string", enum: Object.keys(SCENARIOS) } } },
  },
];

function scenario(reqUrl) {
  const name = reqUrl.searchParams.get("scenario") ?? "checkout-v24";
  const s = SCENARIOS[name];
  return s ? { name, release: materialise(s) } : null;
}

function json(res, status, obj) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(obj, null, 2));
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, `http://localhost:${PORT}`);
    const path = reqUrl.pathname;

    if (path === "/api/scenarios") return json(res, 200, Object.entries(SCENARIOS).map(([id, s]) => ({ id, key: s.key, name: s.name, issues: s.issues.length })));
    if (path === "/api/readiness" || path === "/api/graph" || path === "/api/release") {
      const s = scenario(reqUrl);
      if (!s) return json(res, 404, { error: `unknown scenario (try ${Object.keys(SCENARIOS).join(", ")})` });
      if (path === "/api/release") return json(res, 200, s.release);
      return json(res, 200, path === "/api/readiness" ? scoreRelease(s.release) : toTeamworkGraph(s.release));
    }
    if (path === "/mcp/tools") return json(res, 200, { tools: MCP_TOOLS });
    if (path === "/api/simulate" && req.method === "POST") {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 65_536) return json(res, 413, { error: "request body too large" });
      }
      let parsed;
      try { parsed = JSON.parse(body || "{}"); } catch { return json(res, 400, { error: "invalid JSON body" }); }
      const sc = SCENARIOS[parsed.scenario ?? "checkout-v24"];
      if (!sc) return json(res, 404, { error: "unknown scenario" });
      return json(res, 200, simulateFixes(materialise(sc), parsed.fixes ?? []));
    }
    if (path === "/mcp/invoke" && req.method === "POST") {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 65_536) return json(res, 413, { error: "request body too large" });
      }
      let parsed;
      try {
        parsed = JSON.parse(body || "{}");
      } catch {
        return json(res, 400, { error: "invalid JSON body" });
      }
      const { tool, args = {} } = parsed;
      const s = SCENARIOS[args.scenario ?? "checkout-v24"];
      if (!s) return json(res, 404, { error: "unknown scenario" });
      const release = materialise(s);
      if (tool === "get_release_readiness") return json(res, 200, { tool, result: scoreRelease(release) });
      if (tool === "list_release_blockers") {
        const r = scoreRelease(release);
        return json(res, 200, { tool, result: { score: r.score, grade: r.grade, verdict: r.verdict, blockers: r.topBlockers, actions: r.actions, dependencies: r.dependencies } });
      }
      if (tool === "get_fastest_path") {
        const r = scoreRelease(release);
        return json(res, 200, { tool, result: { score: r.score, grade: r.grade, fastestPath: r.fastestPath, dependencies: r.dependencies } });
      }
      if (tool === "get_release_notes") {
        const r = scoreRelease(release);
        return json(res, 200, { tool, result: { score: r.score, grade: r.grade, confidence: r.confidence, releaseNotes: r.releaseNotes } });
      }
      if (tool === "get_teamwork_graph") return json(res, 200, { tool, result: toTeamworkGraph(release) });
      return json(res, 404, { error: `unknown tool: ${tool}` });
    }

    // Static files — whitelist only, GET/HEAD only.
    if (req.method !== "GET" && req.method !== "HEAD")
      return json(res, 405, { error: "method not allowed" });
    const file = path === "/" ? "index.html" : normalize(path).replace(/^\/+/, "");
    if (!["index.html", "app.js", "styles.css"].includes(file))
      return json(res, 404, { error: "not found" });
    const data = await readFile(join(PUBLIC.pathname, file));
    res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
    res.end(data);
  } catch (err) {
    if (err?.code === "ENOENT") return json(res, 404, { error: "not found" });
    console.error(err);
    return json(res, 500, { error: String(err?.message ?? err) });
  }
});

server.listen(PORT, () => {
  console.log(`ShipCheck demo running at http://localhost:${PORT}`);
  console.log(`Try: /api/readiness?scenario=checkout-v24  •  /mcp/tools`);
});
