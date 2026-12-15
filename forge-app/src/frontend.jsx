import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  Lozenge,
  Section,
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
 */
const App = () => {
  const context = useProductContext();
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);

  const projectKey =
    context?.extension?.project?.key ?? context?.extension?.issue?.key?.split("-")[0];
  const version = context?.extension?.issue?.fields?.fixVersions?.[0]?.name;

  useEffect(() => {
    invoke("getReadiness", { projectKey, version })
      .then(setReport)
      .catch((e) => setError(String(e?.message ?? e)));
  }, [projectKey, version]);

  if (error) return <Text>ShipCheck could not load: {error}</Text>;
  if (!report) return <Text>Scoring release readiness…</Text>;

  const tone =
    report.color === "green" ? "success" : report.color === "amber" ? "inprogress" : "removed";

  return (
    <Stack space="space.200">
      <Section>
        <Heading size="medium">
          {report.score}/100 — {report.verdict}
        </Heading>
        <Text>
          {report.releaseName} · {report.counts.done} of {report.counts.total} done ·{" "}
          {report.counts.blocked} blocked
        </Text>
        <Box>
          <Lozenge appearance={tone}>Grade {report.grade}</Lozenge>
        </Box>
        {report.demo && (
          <Text>
            Demo data — install on a project with real Jira issues to score live work.
          </Text>
        )}
      </Section>

      <Section>
        <Heading size="small">Do this before shipping</Heading>
        {report.actions.length === 0 ? (
          <Text>Nothing blocking — clear to ship. 🎉</Text>
        ) : (
          report.actions.slice(0, 3).map((a) => (
            <Box key={a.rule}>
              <Text>
                −{a.penalty} pts · {a.label}: {a.action} ({a.keys.join(", ")})
              </Text>
            </Box>
          ))
        )}
      </Section>

      <Section>
        <Heading size="small">Where the points went</Heading>
        {report.breakdown
          .filter((b) => b.penalty > 0)
          .map((b) => (
            <Text key={b.id}>
              −{b.penalty} · {b.label} ({b.count} issue{b.count === 1 ? "" : "s"})
            </Text>
          ))}
        <Button
          appearance="primary"
          onClick={() => invoke("getReadiness", { projectKey, version }).then(setReport)}
        >
          Re-score now
        </Button>
      </Section>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
