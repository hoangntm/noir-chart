Project: noir-chart (repo hoangntm/noir-chart). Read MASTER_PROMPT.md §0, §3, §4, §9 and the spec files relevant to the PR (docs/spec/*.md, DESIGN.md) first.
Task: REVIEW of PR #2 — C5 registry build + CLI @noir-ui/chart
You are a reviewer only. Do NOT edit, commit, push, approve or merge anything.

Do:
1. `gh pr checkout 2` in your worktree, then run `codex review --base main` (model gpt-6.2-sol, reasoning high; never fast/priority tier). Supplement it with your own reading of the diff against the spec.
2. Check specifically: correctness bugs; conformance with the spec sections named below; public API/types (no `any` in public types, names and signatures match the spec); tests actually cover the acceptance criteria; dependency weight and justification (MASTER_PROMPT §9: few, light deps); security (no secrets, safe file writes/paths in the CLI, no shell injection); CI config sanity.
3. Spec focus for this PR: docs/spec/REGISTRY.md (all sections, esp. §3 item rules, §5 output URLs/validation, §6 CLI commands, flags, noir-chart.json, detection, conflict rules, exit codes incl. 5, NOIR_CHART_REGISTRY_URL, §6.11 runtime deps). Also judge whether the `diff` runtime dependency (126 kB packed / 519 kB unpacked) is justified or should be replaced by a small built-in line diff.

Report back (worker_done): a numbered list of findings, each with severity (blocker / should-fix / nit), file:line, the problem, and a concrete fix. End with a verdict: MERGE (no blockers, no should-fix) or CHANGES (list which findings must be fixed). Keep it concise; no praise.
