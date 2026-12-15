# ShipCheck — Privacy Policy

ShipCheck is a free Atlassian Forge app built for Codegeist 2026. It runs
entirely inside Atlassian Forge: it reads Jira issue data (summary, status
and status category, priority, assignee display name, labels, due dates,
last-updated time, story-point estimate, issue links) plus the project key
or fix-version name being scored, through the
Jira REST API using the `read:jira-work` and `read:jira-user` scopes, computes
a release-readiness score in memory, and displays the result in Jira, to the
Rovo agent, or through its MCP tools.

- No data is sent to any server operated by the developer.
- No data is stored outside Atlassian's platform; nothing is persisted
  between requests.
- No analytics, tracking, advertising, or third-party sharing.
- No personal data is collected beyond the Jira fields above, which are only
  used to compute and explain the score for users who can already see them.

Questions: open an issue on the GitHub repository.
