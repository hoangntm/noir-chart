Project: noir-chart (repo hoangntm/noir-chart). Read MASTER_PROMPT.md §0, §3, §4, §9 and the spec files relevant to the PR (docs/spec/*.md, DESIGN.md) first.
Task: REVIEW of PR #{PR} — {TITLE}
You are a reviewer only. Do NOT edit, commit, push, approve or merge anything.

Do:
1. `gh pr checkout {PR}` in your worktree, then run `codex review --base main` (model gpt-6.2-sol, reasoning high; never fast/priority tier). Supplement it with your own reading of the diff against the spec.
2. Check specifically: correctness bugs; conformance with the spec sections named below; public API/types (no `any` in public types, names and signatures match the spec); tests actually cover the acceptance criteria; dependency weight and justification (MASTER_PROMPT §9: few, light deps); security (no secrets, safe file writes/paths in the CLI, no shell injection); CI config sanity.
3. Spec focus for this PR: {FOCUS}

Report back (worker_done): a numbered list of findings, each with severity (blocker / should-fix / nit), file:line, the problem, and a concrete fix. End with a verdict: MERGE (no blockers, no should-fix) or CHANGES (list which findings must be fixed). Keep it concise; no praise.
