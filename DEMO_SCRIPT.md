# ShipCheck — demo video script (< 5 minutes, public YouTube)

> **Status: v1 uploaded** — `demo-video.mp4`, 86 seconds, Public:
> https://youtu.be/v5OLPyIFDnQ (link currently in the Devpost submission).
> **v2 recorded locally** — `demo-video-v2.mp4`, 111 seconds, 1920×1080,
> English narration + burned-in captions, 8 scenes (title → messy release
> + confidence band → fastest path + what-if → dependency cycle → owner
> load + release notes → Rovo/MCP → clean release → close). v2 still
> needs a YouTube upload (Public) and a Devpost link swap; until then v1
> remains the submitted video. The shot list below is the original plan.

## Shot list

| # | Time | On screen | Narration (say this) |
|---|---|---|---|
| 0 | 0:00–0:20 | Title card: "ShipCheck — Can we ship? Release readiness for Jira" | "Every release meeting asks the same question: can we ship? And nobody can answer it without digging through Jira for an hour. ShipCheck answers it in one number — and proves the number." |
| 1 | 0:20–1:00 | Demo dashboard, scenario **Checkout v2.4**. Score ring animates to **27/100, D — Not ready**. | "This is Checkout v2.4, a real-world messy release. Twelve issues, four done. ShipCheck scores it 27 out of 100 — not ready. And here's why that number is honest: every point lost is listed, with the issue behind it." |
| 2 | 1:00–1:50 | Scroll to **"What to do before shipping"** + **"Where the points went"**. Click issue filter: Blocked. | "It doesn't just give you a number, it gives you a to-do list, sorted by impact. Fix the blocked payment issue first, clear the review queue, assign the two ownerless tasks. One blocked issue, two overdue, four high-priority still open — that's where the 73 points went." |
| 3 | 1:50–2:40 | Switch scenario to **Clean release** → 100/A. Then **Blocked release** → 23/D. | "Same engine, a clean release: 100, ship it. And a release where everything is waiting on a vendor: 23. The score moves with the work — it's not a vibe, it's arithmetic." |
| 4 | 2:40–3:20 | **Teamwork Graph view** section; then `GET /mcp/tools` in a terminal / browser tab. | "The same release is also a Teamwork Graph — goal, work, people, and the decision that's blocking us. And because it's exposed as MCP tools, a Rovo agent can ask ShipCheck directly: can we ship? What's blocking us?" |
| 5 | 3:20–3:55 | Jira (if Forge is installed): issue panel + project page. If not installed: show `forge-app/` code briefly + say the install link is in the submission. | "In Jira, ShipCheck lives where the work is — an issue panel and a project page, reading live Jira data. [If not installed: The Forge app is in the repo; the installation link for judges is in the Devpost submission.]" |
| 6 | 3:55–4:10 | Title card + repo/Devpost link on screen. | "ShipCheck: one score, every point explained, so teams ship with confidence. Built on Forge for Codegeist 2026." |

## v2/v3 re-record (done locally, upload pending)

`demo-video-v3.mp4` (111s, American-accent narration; v2 visuals) shows Checkout v2.4's fastest path
(27 → 91 in 5 steps), the what-if simulator, the blocked release's
cycle warning, owner load, the release-notes draft and the Rovo/MCP
surface, with narration and captions. Remaining: upload Public to
YouTube, swap the Devpost video link, and (after seeding real Jira
issues per `docs/jira-seed.md`) optionally add live-Jira footage.

## Recording checklist for Chester

1. `npm run demo` and open http://localhost:4173 (Chrome, 1280×800 or larger).
2. Record screen + microphone (OBS / QuickTime / Loom — any is fine).
3. Follow the shots above; keep it under 5:00 — aim ~4:10.
4. Upload to YouTube as **Public** (not unlisted — the brief requires public).
5. Paste the YouTube URL into `SUBMISSION.md` and the Devpost form.
6. If the Forge app is installed by then, re-record shots 2–3 inside Jira —
   live Jira footage scores higher on "Technological Implementation" than the
   standalone demo.
