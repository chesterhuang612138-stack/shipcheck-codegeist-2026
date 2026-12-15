const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let current = { report: null, issues: [], filter: "all" };
let scenarioId = new URLSearchParams(location.search).get("scenario") || "checkout-v24";

const COLOR = { green: "#1f8452", amber: "#b7791f", red: "#c92a2a" };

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
  $("#counts").textContent =
    `${r.counts.done} of ${r.counts.total} done (${r.donePct}%) · ${r.counts.open} open · ${r.counts.blocked} blocked`;
  $("#generatedAt").textContent = `Scored ${new Date(r.generatedAt).toLocaleString()}` +
    (r.dataQuality ? ` · Data completeness: ${r.dataQuality.withEstimatePct}% estimated, ${r.dataQuality.withDueDatePct}% due-dated, ${r.dataQuality.doneWithDocsPct}% of done work documented` : "");
}

function renderActions(r) {
  const ol = $("#actions");
  ol.innerHTML = r.actions.map((a) =>
    `<li><strong>−${a.penalty} pts · ${esc(a.label)}</strong> — ${esc(a.action)}<br><span class="muted">${esc(a.keys.join(", "))}</span></li>`).join("");
  $("#noActions").hidden = r.actions.length > 0;
}

function renderBreakdown(r) {
  $("#breakdown").innerHTML = r.breakdown.map((b) => `
    <div class="row">
      <div class="row-head"><span>${esc(b.label)}</span><span>${b.penalty ? `−${b.penalty}` : "0"} · ${b.count} issue${b.count === 1 ? "" : "s"}</span></div>
      <div class="bar"><div class="fill" style="width:${Math.min(100, (b.penalty / 24) * 100)}%"></div></div>
      <p class="muted">${esc(b.detail)}</p>
      ${b.issues.length ? `<p class="muted">${b.issues.map((i) => `${esc(i.key)} (${esc(i.reason)})`).join(" · ")}</p>` : ""}
    </div>`).join("");
}

function renderFastestPath(r) {
  const fp = r.fastestPath;
  $("#fastestPath").innerHTML = fp.steps.map((s) =>
    `<li><strong>${esc(s.fix)}</strong> — +${s.gain} pts → ${s.scoreAfter}/100 (grade ${esc(s.gradeAfter)})<br><span class="muted">${esc(s.keys.join(", "))}</span></li>`).join("");
  $("#pathSummary").textContent = fp.steps.length
    ? `${fp.steps.length} step${fp.steps.length === 1 ? "" : "s"}: ${fp.startScore} → ${fp.projectedScore}/100${fp.reachesTarget ? " — shippable" : ""}`
    : "Already shippable — no fixes needed.";
  const deps = r.dependencies;
  const alerts = [];
  for (const c of deps.cycles) alerts.push(`⚠️ Dependency cycle: ${c.join(" → ")} — this work can never start until someone breaks the loop.`);
  if (deps.rootBlockers.length) {
    const root = deps.rootBlockers[0];
    alerts.push(`Root blocker: ${root.key} (${root.summary}) holds up ${root.transitiveDependents} issue(s). Unblock order: ${deps.unblockOrder.join(" → ")}.`);
  }
  $("#depAlerts").innerHTML = alerts.map((a) => `<span class="alert">${esc(a)}</span>`).join("");
}

function renderIssues() {
  const rows = current.issues.filter((i) => {
    if (current.filter === "open") return !["Done", "Closed", "Resolved"].includes(i.status);
    if (current.filter === "done") return ["Done", "Closed", "Resolved"].includes(i.status);
    if (current.filter === "blocked") return i.status === "Blocked" || (i.labels ?? []).includes("blocked");
    return true;
  });
  $("#issues").innerHTML = rows.map((i) => `<tr>
    <td><strong>${esc(i.key)}</strong></td><td>${esc(i.summary)}</td><td>${esc(i.status)}</td><td>${esc(i.priority)}</td>
    <td>${i.assignee ? esc(i.assignee) : "<span class='muted'>unassigned</span>"}</td><td>${esc(i.prStatus)}</td><td>${i.hasDocs ? "✓" : "—"}</td>
  </tr>`).join("") || `<tr><td colspan="7" class="muted">No issues in this view.</td></tr>`;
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
  renderBreakdown(report);
  renderIssues();
  $("#graphCounts").textContent = Object.entries(graph.counts).map(([k, v]) => `${v} ${k}`).join(" · ") +
    ` · ${graph.edges.length} edges`;
  $("#graphEdges").innerHTML = graph.edges.slice(0, 14).map((e) =>
    `<li><code>${esc(e.from)}</code> —${esc(e.type)}→ <code>${esc(e.to)}</code></li>`).join("") +
    (graph.edges.length > 14 ? `<li class="muted">…and ${graph.edges.length - 14} more</li>` : "");
  $("#mcpTools").textContent = JSON.stringify(mcp.tools.map((t) => t.name), null, 2);
  } catch (err) {
    $("#verdict").textContent = "Could not load the demo data — is the demo server running?";
    $("#verdict").style.color = COLOR.red;
    $("#counts").textContent = String(err?.message ?? err);
  }
}

document.querySelectorAll("#filters button").forEach((b) =>
  b.addEventListener("click", () => {
    document.querySelectorAll("#filters button").forEach((x) => x.classList.remove("on"));
    b.classList.add("on");
    current.filter = b.dataset.f;
    renderIssues();
  }));

loadScenarios().then(load).catch(() => {
  $("#verdict").textContent = "Could not load the demo data — is the demo server running?";
});
