Project: noir-chart (repo hoangntm/noir-chart, main checkout /Users/ccvs023/Developer/noir-chart). Read MASTER_PROMPT.md §0 and §9 first.
Task: C3-commit — commit the approved C3 design deliverables (docs only, repetitive work).
Workspace: the main checkout (current). Other Codex workers are busy in separate worktrees; do not touch them.

Do:
1. `git switch -c docs/c3-design` from an up-to-date `main` (`git pull --ff-only` first).
2. Add `docs/design/frames/` to `.gitignore` (the frames are screenshots of a third-party design and must never be committed; they stay on disk locally).
3. Stage and commit (Conventional Commits, e.g. `docs(design): add DESIGN.md, tokens, motion spec and wireframes`): `DESIGN.md`, everything under `docs/design/` except `frames/`, `.gitignore`, `PROGRESS.md`, and `coordination/**`. Check with `git status` that no frame JPEG and no secret is staged.
4. Run `pnpm lint` and `pnpm build` (fix formatting in these docs only if a lint/format check fails on them; do not change their content). Run `node docs/design/tools/check-contrast.mjs --check` and include its output in your report.
5. Push and open a PR to `main` titled `docs(design): C3 design system`, body summarising the files and stating "Gate C3 provisionally approved by Coordinator (owner away)". End the PR body with the attribution line required by your harness, if any.
6. Wait for CI. If green, merge it with `gh pr merge --squash --delete-branch`, then `git switch main && git pull --ff-only`. If red, fix only what concerns these files and retry.

Don't: edit the content of DESIGN.md or docs/design/** beyond formatting; touch packages/, apps/, registry/; commit frames.

Report back (worker_done): PR URL, CI result, merge commit SHA, contrast check output.
