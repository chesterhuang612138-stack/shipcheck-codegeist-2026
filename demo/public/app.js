const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let current = { report: null, issues: [], filter: "all" };
let scenarioId = new URLSearchParams(location.search).get("scenario") || "checkout-v24";

const COLOR = { green: "#1f8452", amber: "#b7791f", red: "#c92a2a" };
const FIX_LABEL = {
  blocked: "Unblock the blocked issues", overdue: "Re-plan the overdue work",
  review: "Clear the review queue", highPriority: "Finish or descope high-priority work",
  unassigned: "Give every open issue an owner", stale: "Update or close stale issues",
  prOpen: "Get open PRs approved", noDocs: "Link docs for finished work",
  noEstimate: "Estimate the unestimated work",
};

async function loadScenarios() {
  const list = await (await fetch("/api/scenarios")).json();
  const sel = $("#scenario");
  sel.innerHTML = list.map((s) => `<option value="${esc(s.id)}">${esc(s.name)} (${s.issues} issues)</option>`).join("");
  if (!list.some((s) => s.id === scenarioId)) scenarioId = list[0]?.id ?? "checkout-v24";
  sel.value = scenarioId;
  sel.addEventListener("change", () => { scenarioId = sel.value; load(); });
}

function renderScore(r) {
  $("#scoreNum").textContent = r.score;
  $("#verdict").textContent = `${r.grade} — ${r.verdict}`;
  $("#verdict").style.color = COLOR[r.color];
  const circ = 2 * Math.PI * 52;
  const fg = $("#ringFg");
  fg.style.strokeDasharray = `${circ}`;
  fg.style.strokeDashoffset = `${circ * (1 - r.score / 100)}`;
  fg.style.stroke = COLOR[r.color];
  const fp = r.fastestPath;
  $("#kpis").innerHTML = [
    `<span class="chip">${r.counts.done} of ${r.counts.total} done (${r.donePct}%)</span>`,
    `<span class="chip">${r.counts.open} open</span>`,
    `<span class="chip ${r.counts.blocked ? "bad" : "good"}">${r.counts.blocked} blocked</span>`,
    fp?.pointsToNextGrade > 0 ? `<span class="chip">${fp.pointsToNextGrade} pts to grade ${esc(fp.nextGradeAt >= 90 ? "A" : fp.nextGradeAt >= 75 ? "B" : "C")}</span>` : "",
    fp?.steps?.length ? `<span class="chip good">Fastest path: ${fp.startScore} → ${fp.projectedScore} in ${fp.steps.length} steps</span>` : `<span class="chip good">Already shippable</span>`,
  ].join("");
  const c = r.confidence;
  $("#confidence").textContent = c
    ? `Confidence ${c.label} (${c.confidence}%) · plausible range ${c.bandLow}–${c.bandHigh}. ${c.note}`
    : "";
  $("#generatedAt").textContent = `Scored ${new Date(r.generatedAt).toLocaleString()} · ${esc(r.releaseName)}`;
  const dq = r.dataQuality;
  const dqRow = (label, pct) => `<div class="dq-row"><span>${label}</span><div class="dq-bar"><div class="dq-fill" style="width:${pct}%"></div></div><strong>${pct}%</strong></div>`;
  $("#dataQuality").innerHTML = dq
    ? dqRow("Estimated", dq.withEstimatePct) + dqRow("Due-dated", dq.withDueDatePct) + dqRow("Done + docs", dq.doneWithDocsPct)
    : "";
}

function renderActions(r) {
  $("#actions").innerHTML = r.actions.map((a) =>
    `<li><strong>−${a.penalty} pts · ${esc(a.label)}</strong> — ${esc(a.action)}<br><span class="muted">${esc(a.keys.join(", "))}</span></li>`).join("");
  $("#noActions").hidden = r.actions.length > 0;
}

function renderBreakdown(r) {
  $("#breakdown").innerHTML = r.breakdown.map((b) => `
    <div class="row">
      <div class="row-head"><span>${esc(b.label)}</span><span>${b.penalty ? `−${b.penalty}` : "0"} · ${b.count} issue${b.count === 1 ? "" : "s"}</span></div>
      <div class="bar"><div class="fill ${b.penalty ? "" : "zero"}" style="width:${b.penalty ? Math.min(100, (b.penalty / 24) * 100) : 100}%"></div></div>
      <p class="muted">${esc(b.detail)}${b.issues.length ? ` — ${b.issues.map((i) => `${esc(i.key)} (${esc(i.reason)})`).join(" · ")}` : ""}</p>
    </div>`).join("");
}

function renderFastestPath(r) {
  const fp = r.fastestPath;
  $("#fastestPath").innerHTML = fp.steps.map((s) =>
    `<li><strong>${esc(s.fix)}</strong> <span class="gain">+${s.gain} pts</span> → ${s.scoreAfter}/100 (grade ${esc(s.gradeAfter)})<br><span class="muted">${esc(s.keys.join(", "))}</span></li>`).join("");
  $("#pathSummary").textContent = fp.steps.length
    ? `${fp.steps.length} step${fp.steps.length === 1 ? "" : "s"}: ${fp.startScore} → ${fp.projectedScore}/100${fp.reachesTarget ? " — shippable" : ""}`
    : "Already shippable — no fixes needed.";
  const deps = r.dependencies;
  const alerts = [];
  for (const c of deps.cycles) alerts.push(`<span class="alert"><strong>Dependency cycle:</strong> ${esc(c.join(" → "))} — this work can never start until someone breaks the loop.</span>`);
  if (deps.rootBlockers.length) {
    const root = deps.rootBlockers[0];
    alerts.push(`<span class="alert info"><strong>Root blocker:</strong> ${esc(root.key)} (${esc(root.summary)}) holds up ${root.transitiveDependents} issue(s). Unblock order: ${esc(deps.unblockOrder.join(" → "))}.</span>`);
  }
  $("#depAlerts").innerHTML = alerts.join("");
}

function renderWhatIf(r) {
  const rules = r.breakdown.filter((b) => b.penalty > 0);
  $("#whatifList").innerHTML = rules.length
    ? rules.map((b) => `<label><input type="checkbox" value="${esc(b.id)}"><span><strong>${esc(FIX_LABEL[b.id] ?? b.label)}</strong> <span class="muted">(−${b.penalty} pts today · ${esc(b.issues.map((i) => i.key).join(", "))})</span></span></label>`).join("")
    : `<p class="muted">Nothing to fix — every rule is clean.</p>`;
  $("#whatifResult").textContent = rules.length ? `Projected: ${r.score}/100 (grade ${r.grade}) — tick a fix to simulate.` : "Already shippable.";
  $("#whatifList").querySelectorAll("input").forEach((box) =>
    box.addEventListener("change", async () => {
      const fixes = [...$("#whatifList").querySelectorAll("input:checked")].map((b) => b.value);
      if (!fixes.length) {
        $("#whatifResult").textContent = `Projected: ${r.score}/100 (grade ${r.grade}) — tick a fix to simulate.`;
        return;
      }
      const sim = await (await fetch("/api/simulate", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ scenario: scenarioId, fixes }),
      })).json();
      $("#whatifResult").textContent =
        `Projected: ${sim.startScore} → ${sim.projectedScore}/100 (grade ${sim.projectedGrade}) — ${sim.verdict}. ` +
        sim.steps.map((s) => `${s.fix} +${s.gain}`).join(" · ");
    }));
}

function renderOwners(r) {
  const owners = r.ownerLoad?.owners ?? [];
  const max = Math.max(1, ...owners.map((o) => o.open));
  $("#ownerLoad").innerHTML = owners.length
    ? owners.map((o) => `<div class="owner-row"><strong>${esc(o.assignee)}</strong>
        <div class="owner-bar"><div class="owner-fill" style="width:${(o.open / max) * 100}%"></div></div>
        <span class="muted">${o.open} open · ${o.highPriority} high · ${o.blocked} blocked · ${o.overdue} overdue · ${o.points} pts</span></div>`).join("") +
      (r.ownerLoad.bottleneck ? `<p class="muted">Bottleneck: <strong>${esc(r.ownerLoad.bottleneck.assignee)}</strong> — unblock or redistribute their work first.</p>` : "")
    : `<p class="muted">No open work — nobody is carrying anything.</p>`;
}

function renderIssues() {
  const isDone = (i) => ["Done", "Closed", "Resolved"].includes(i.status) || i.statusCategory === "done";
  const rows = current.issues.filter((i) => {
    if (current.filter === "open") return !isDone(i);
    if (current.filter === "done") return isDone(i);
    if (current.filter === "blocked") return i.status === "Blocked" || (i.labels ?? []).includes("blocked") || (i.blockedBy ?? []).length > 0;
    return true;
  });
  const statusClass = (i) => isDone(i) ? "done" : i.status === "Blocked" ? "blocked" : /review/i.test(i.status) ? "review" : "";
  $("#issues").innerHTML = rows.map((i) => `<tr>
    <td><strong>${esc(i.key)}</strong></td><td>${esc(i.summary)}</td>
    <td><span class="status ${statusClass(i)}">${esc(i.status)}</span></td><td>${esc(i.priority)}</td>
    <td>${i.assignee ? esc(i.assignee) : "<span class='muted'>unassigned</span>"}</td><td>${esc(i.prStatus)}</td><td>${i.hasDocs ? "Yes" : "—"}</td>
  </tr>`).join("") || `<tr><td colspan="7" class="muted">No issues in this view.</td></tr>`;
}

function renderGraph(graph) {
  $("#graphCounts").textContent = Object.entries(graph.counts).map(([k, v]) => `${v} ${k === "person" ? (v === 1 ? "person" : "people") : k}`).join(" · ") +
    ` · ${graph.edges.length} edges`;
  const groups = {};
  for (const n of graph.nodes) (groups[n.type] ??= []).push(n);
  $("#graphNodes").innerHTML = Object.entries(groups).map(([type, nodes]) =>
    `<div class="node-group"><h3>${esc(type)}</h3>${nodes.map((n) => `<span class="node ${esc(type)}" title="${esc(n.label ?? "")}">${esc(n.label ?? n.id)}</span>`).join("")}</div>`).join("");
  $("#graphEdges").innerHTML = graph.edges.slice(0, 10).map((e) =>
    `<li><code>${esc(e.from)}</code> —${esc(e.type)}→ <code>${esc(e.to)}</code></li>`).join("") +
    (graph.edges.length > 10 ? `<li>…and ${graph.edges.length - 10} more edges</li>` : "");
}

function renderMcp(mcp) {
  $("#mcpTools").innerHTML = mcp.tools.map((t) => `
    <div class="mcp-card"><div><code>${esc(t.name)}</code><p class="muted">${esc(t.description)}</p></div>
    <button class="btn" type="button" data-tool="${esc(t.name)}">Try</button></div>`).join("");
  $("#mcpTools").querySelectorAll("button").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const out = $("#mcpResult");
      out.hidden = false;
      out.textContent = "Calling…";
      const res = await (await fetch("/mcp/invoke", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ tool: btn.dataset.tool, args: { scenario: scenarioId } }),
      })).json();
      const r = res.result ?? {};
      out.textContent = r.summary ?? r.releaseNotes ??
        JSON.stringify({ score: r.score, grade: r.grade, blockers: r.blockers, fastestPath: r.fastestPath?.steps, nodes: r.nodes?.length, edges: r.edges?.length }, null, 2);
    }));
}

async function load() {
  try {
    const [report, graph, mcp, release] = await Promise.all([
      (await fetch(`/api/readiness?scenario=${scenarioId}`)).json(),
      (await fetch(`/api/graph?scenario=${scenarioId}`)).json(),
      (await fetch("/mcp/tools")).json(),
      (await fetch(`/api/release?scenario=${scenarioId}`)).json(),
    ]);
    current.report = report;
    current.issues = release.issues;
    renderScore(report);
    renderActions(report);
    renderFastestPath(report);
    renderWhatIf(report);
    renderBreakdown(report);
    renderOwners(report);
    $("#releaseNotes").textContent = report.releaseNotes ?? "";
    renderIssues();
    renderGraph(graph);
    renderMcp(mcp);
  } catch (err) {
    $("#verdict").textContent = "Could not load the demo data — is the demo server running?";
    $("#verdict").style.color = COLOR.red;
    $("#confidence").textContent = String(err?.message ?? err);
  }
}

document.querySelectorAll("#filters button").forEach((b) =>
  b.addEventListener("click", () => {
    document.querySelectorAll("#filters button").forEach((x) => x.classList.remove("on"));
    b.classList.add("on");
    current.filter = b.dataset.f;
    renderIssues();
  }));

$("#copyNotes").addEventListener("click", async () => {
  const btn = $("#copyNotes");
  try {
    await navigator.clipboard.writeText($("#releaseNotes").textContent);
    btn.textContent = "Copied";
  } catch {
    btn.textContent = "Select + copy manually";
  }
  setTimeout(() => { btn.textContent = "Copy Markdown"; }, 2000);
});

loadScenarios().then(load).then(() => {
  const sel = new URLSearchParams(location.search).get("scroll") ? `#${new URLSearchParams(location.search).get("scroll")}` : location.hash;
  const t = sel && document.querySelector(sel); if (t) window.scrollTo(0, Math.max(0, t.getBoundingClientRect().top + window.scrollY - 14));
}).catch(() => {
  $("#verdict").textContent = "Could not load the demo data — is the demo server running?";
});
