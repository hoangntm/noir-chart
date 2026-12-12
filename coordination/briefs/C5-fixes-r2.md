PR #2 round-2 review (head 491add3) verdict CHANGES. Round-1 items 1, 2, 8, 9, 10 are FIXED; 3, 4, 5, 6, 7 are PARTIAL. Fix the findings below on branch feat/c5-cli-registry. Model gpt-6.2-sol, effort high; never fast/priority tier; if Codex offers to switch models, choose "Keep current model".

1. should-fix — scripts/typecheck-registry.mjs:66,78 — union props pass when each branch adds its own required field, and string[] is treated as any[]. Check each union branch's shape and nested any; add a negative React test.
2. should-fix — packages/cli/src/files.ts:262 — on case-insensitive APFS, targets `Group` and `group/child.tsx` pass validation; the real write creates Group then fails. Compare duplicate and ancestor targets using the file system's case rules at planning time.
3. should-fix — packages/cli/src/styles.ts:41-50,168 — `:root` inside `@media` can drop the default palette with --yes; `:root, :host` silently overwrites existing values. Identify each selector, keep local branches, and handle conditional declarations separately.
4. should-fix — packages/cli/src/styles.ts:158 and packages/cli/src/index.ts:102 — reinstalling an item whose new payload has no css/cssVars leaves the old block. Remove the resolved item's block when the new payload is empty.
5. should-fix — packages/cli/src/project.ts:190-199 and packages/cli/src/index.ts:136 — pnpm `nodeLinker: hoisted` in pnpm-workspace.yaml is detected but the CLI points at the app; Angular without Tailwind also points at the app when npm hoisted. Use the actual hoist configuration and one shared resolver for the @source path and angular.json.
6. should-fix — packages/cli/src/project.ts:346-352 — with `extends` from a package, tsc uses the inherited baseUrl but the CLI writes to the wrong target. Resolve package extends the way TypeScript does, then apply the same inheritance rules.
7. should-fix — packages/cli/src/files.ts:243-257 — a file created after planning is overwritten by rename without --overwrite. Re-check the approved state and create new files with a non-overwriting operation.
8. should-fix — packages/cli/src/project.ts:61-65 — angular.json with valid comments makes init exit 3. Read it as JSONC and keep comments when adding styles (no heavy dependency; a small JSONC-aware edit is fine).
9. nit — packages/cli/src/files.ts:218-227 — a valid --path still fails when a dependency's default target is unusable. Probe the default target only to warn; require validity only for the real target.

Convergence rule (Coordinator decision): round 3 review will only verify these 9 items and look for blockers. New should-fix edge cases found after round 3 become follow-up issues, not merge blockers.

Done when: all fixed with regression tests, pushed to PR #2, CI + drift green. Report via orca worker_done: one line per item (fix + test name), test counts, CI run ids.
