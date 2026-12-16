import React, { useEffect, useRef, useState } from "react";
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  Heading,
  Inline,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Stack,
  Text,
  useProductContext,
} from "@forge/react";
import { invoke } from "@forge/bridge";

/**
 * ShipCheck panel — Forge UI Kit (React). Runs in the Jira issue panel and
 * on the Jira project page; both render this same component.
 * Data comes from the `getReadiness` resolver (live Jira via JQL), never
 * from hardcoded values — except the flagged demo fallback (see index.js).
 *
 * Layout, top to bottom, mirrors how a release lead reads it:
 * verdict banner -> score bar -> confidence -> this issue (panel) ->
 * demo/partial/cycle warnings -> root blocker -> fastest path ->
 * top actions -> where the points went -> owner load -> release notes.
 */
const App = () => {
  const context = useProductContext();
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showNotes, setShowNotes] = useState(false);

  const projectKey =
    context?.extension?.project?.key ?? context?.extension?.issue?.key?.split("-")[0];
  const version = context?.extension?.issue?.fields?.fixVersions?.[0]?.name;
  const issueKey = context?.extension?.issue?.key;

  const requestSeq = useRef(0);
  const load = () => {
    const seq = ++requestSeq.current;
    setRefreshing(true);
    setError(null);
    invoke("getReadiness", { projectKey, version, issueKey })
      .then((r) => {
        if (requestSeq.current === seq) setReport(r); // ignore stale responses
      })
      .catch((e) => {
        if (requestSeq.current === seq) setError(String(e?.message ?? e));
      })
      .finally(() => {
        if (requestSeq.current === seq) setRefreshing(false);
      });
  };

  useEffect(load, [projectKey, version, issueKey]);

  if (error)
    return (
      <Stack space="space.100">
        <SectionMessage appearance="error" title="ShipCheck could not load">
          <Text>{error}</Text>
        </SectionMessage>
        <Button appearance="primary" onClick={load} disabled={refreshing}>
          {refreshing ? "Retrying…" : "Retry"}
        </Button>
      </Stack>
    );
  if (!report) return <Text>Scoring release readiness…</Text>;

  const capKeys = (keys, n = 8) => {
    const list = Array.isArray(keys) ? keys : [];
    return list.length > n ? `${list.slice(0, n).join(", ")} +${list.length - n} more` : list.join(", ");
  };
  const banner =
    report.color === "green" ? "success" : report.color === "amber" ? "warning" : "error";
  const fp = report.fastestPath;
  const deps = report.dependencies;
  const penalties = (report.breakdown ?? []).filter((b) => b.penalty > 0);
  const maxPenalty = Math.max(24, ...penalties.map((b) => b.penalty));

  return (
    <Stack space="space.200">
      <SectionMessage
        appearance={banner}
        title={`${report.score}/100 — Grade ${report.grade}: ${report.verdict}`}
      >
        <Text>
          {report.releaseName} · {report.counts.done} of {report.counts.total} done (
          {report.donePct}%) · {report.counts.open} open · {report.counts.blocked} blocked
          {fp?.pointsToNextGrade > 0
            ? ` · ${fp.pointsToNextGrade} pts to the next grade (${fp.nextGradeAt}+)`
            : ""}
        </Text>
      </SectionMessage>

      <ProgressBar value={report.score / 100} ariaLabel={`Readiness score ${report.score} of 100`} />
      {report.confidence && (
        <Inline space="space.100" alignBlock="center">
          <Lozenge
            appearance={
              report.confidence.label === "high"
                ? "success"
                : report.confidence.label === "medium"
                  ? "inprogress"
                  : "removed"
            }
          >
            Confidence {report.confidence.label} · {report.confidence.confidence}%
          </Lozenge>
          <Text>
            Plausible range {report.confidence.bandLow}–{report.confidence.bandHigh} on this
            data. {report.confidence.note}
          </Text>
        </Inline>
      )}

      {report.issueFocus && (
        <Stack space="space.100">
          <Heading size="small">This issue: {report.issueFocus.key}</Heading>
          {report.issueFocus.deductions.length === 0 ? (
            <Text>
              {report.issueFocus.done
                ? "Done and clean — this issue costs the release no points."
                : "This issue costs the release no points right now."}
            </Text>
          ) : (
            <Stack space="space.050">
              {report.issueFocus.deductions.map((d) => (
                <Inline key={d.rule} space="space.100" alignBlock="center">
                  <Lozenge appearance="removed">−{d.points}</Lozenge>
                  <Text>
                    {d.label} — {d.reason}
                  </Text>
                </Inline>
              ))}
              <Text>
                Fixing this issue is worth up to {report.issueFocus.pointsAtStake} pts
                (rule caps apply to the release total).
              </Text>
            </Stack>
          )}
          {report.issueFocus.blockedBy.length > 0 && (
            <Text>
              Blocked by:{" "}
              {report.issueFocus.blockedBy
                .map((b) => `${b.key}${b.summary ? ` (${b.summary})` : ""}${b.done ? " — done, no longer blocking" : ""}`)
                .join(", ")}
              .
            </Text>
          )}
          {report.issueFocus.blocks.length > 0 && (
            <Text>Blocking: {capKeys(report.issueFocus.blocks)} — unblocking this frees that work.</Text>
          )}
        </Stack>
      )}

      {report.empty && !report.demo && (
        <SectionMessage appearance="information" title="Nothing in scope yet">
          <Text>
            No issues match this scope, so there is nothing to score. Add issues to the
            project or fix version and re-score.
          </Text>
        </SectionMessage>
      )}

      {report.demo && (
        <SectionMessage appearance="information" title="Demo data">
          <Text>
            {report.error
              ? `Live Jira data could not be loaded (${report.error}), so this is flagged sample data.`
              : "Jira returned no issues for this scope, so this is flagged sample data. Add real issues to the project and re-score to see live numbers."}
          </Text>
        </SectionMessage>
      )}

      {report.truncated && (
        <SectionMessage appearance="warning" title="Large release — partial score">
          <Text>
            Scored the 500 most recently updated issues; this release has more, so treat the
            score as covering recent work only.
          </Text>
        </SectionMessage>
      )}

      {deps?.cycles?.length > 0 && (
        <SectionMessage appearance="error" title="Dependency cycle — this work can never start">
          <Text>
            {deps.cycles.map((c) => capKeys(c, 10).replaceAll(", ", " → ")).join(" · ")}. Break the loop: descope or
            re-sequence one link.
          </Text>
        </SectionMessage>
      )}
      {deps?.rootBlockers?.length > 0 && (
        <Text>
          Root blocker: {deps.rootBlockers[0].key} ({deps.rootBlockers[0].summary}) holds up{" "}
          {deps.rootBlockers[0].transitiveDependents} issue(s). Unblock order:{" "}
          {capKeys(deps.unblockOrder, 10).replaceAll(", ", " → ")}.
        </Text>
      )}

      {fp?.steps?.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">Fastest path to shippable ({fp.target}+)</Heading>
          <Stack space="space.100">
            {fp.steps.map((s, idx) => (
              <Inline key={`${s.rule}-${idx}`} space="space.100" alignBlock="center">
                <Badge appearance="primary">{idx + 1}</Badge>
                <Text>
                  {s.fix} ({capKeys(s.keys)}) — +{s.gain} pts → {s.scoreAfter}/100, grade{" "}
                  {s.gradeAfter}
                </Text>
              </Inline>
            ))}
          </Stack>
          <Text>
            Simulated by re-scoring after each fix, caps and knock-on effects included — not
            penalty arithmetic.
          </Text>
        </Stack>
      )}

      <Stack space="space.100">
        <Heading size="small">Do this before shipping</Heading>
        {(report.actions ?? []).length === 0 ? (
          <Text>Nothing blocking — clear to ship.</Text>
        ) : (
          <Stack space="space.100">
            {(report.actions ?? []).slice(0, 5).map((a) => (
              <Box key={a.rule}>
                <Inline space="space.100" alignBlock="center">
                  <Lozenge appearance="removed">−{a.penalty}</Lozenge>
                  <Text>
                    {a.label}: {a.action} ({capKeys(a.keys)})
                  </Text>
                </Inline>
              </Box>
            ))}
          </Stack>
        )}
      </Stack>

      <Stack space="space.100">
        <Heading size="small">Where the points went</Heading>
        {penalties.length === 0 ? (
          <Text>No points lost — every rule is clean.</Text>
        ) : (
        <Stack space="space.100">
          {penalties.map((b) => (
            <Box key={b.id}>
              <Inline space="space.100" alignBlock="center">
                <Lozenge appearance="removed">−{b.penalty}</Lozenge>
                <Text>
                  {b.label} ({b.count} issue{b.count === 1 ? "" : "s"}):{" "}
                  {capKeys(b.issues.map((i) => i.key))}
                </Text>
              </Inline>
              <ProgressBar
                value={b.penalty / maxPenalty}
                ariaLabel={`${b.label} costs ${b.penalty} points`}
              />
            </Box>
          ))}
        </Stack>
        )}
        {report.dataQuality && (
          <Text>
            Data completeness: {report.dataQuality.withEstimatePct}% of open work estimated,{" "}
            {report.dataQuality.withDueDatePct}% with due dates,{" "}
            {report.dataQuality.doneWithDocsPct}% of done work with docs links.
          </Text>
        )}
      </Stack>

      {report.ownerLoad?.owners?.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">Who is carrying this release</Heading>
          <Stack space="space.100">
            {report.ownerLoad.owners.slice(0, 5).map((o) => (
              <Inline key={o.assignee} space="space.100" alignBlock="center">
                <Badge appearance={o.blocked > 0 ? "important" : "primary"}>{o.open}</Badge>
                <Text>
                  {o.assignee} — {o.open} open, {o.highPriority} high-priority, {o.blocked} blocked,{" "}
                  {o.overdue} overdue, {o.points} pts ({capKeys(o.keys)})
                </Text>
              </Inline>
            ))}
          </Stack>
        </Stack>
      )}

      {report.releaseNotes && (
        <Stack space="space.100">
          <Heading size="small">Release notes draft</Heading>
          <Button appearance="subtle" onClick={() => setShowNotes(!showNotes)}>
            {showNotes ? "Hide draft" : "Show draft (Markdown, ready for Confluence)"}
          </Button>
          {showNotes && (
            <Stack space="space.050">
              {report.releaseNotes.split("\n").map((line, idx) => (
                <Text key={idx}>{line || " "}</Text>
              ))}
            </Stack>
          )}
        </Stack>
      )}

      <Button appearance="primary" onClick={load} disabled={refreshing}>
        {refreshing ? "Re-scoring…" : "Re-score now"}
      </Button>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
