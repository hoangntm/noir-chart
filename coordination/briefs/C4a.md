Project: noir-chart (repo hoangntm/noir-chart). Read MASTER_PROMPT.md sections 0–6, PROGRESS.md, docs/spec/API.md (§3–§5 normative for adapters), docs/spec/PRD.md §5–§8, docs/spec/REGISTRY.md §2–§4, DESIGN.md, docs/design/MOTION.md, docs/design/tokens.css, docs/design/chart-theme.tokens.json first.
Task: C4a — @noir-ui/chart-react primitives + React registry presets
Branch: feat/c4a-react (your worktree, based on current main which includes the merged chart-core). Open a PR to `main` when done; do NOT merge (a separate Codex review worker reviews it first).

Do:
1. packages/react: all primitives and hooks in API.md §4.6/§4.7 (Chart, Line, Area, Bar, Scatter, Pie, RadialBar, Axis, Grid, Tooltip, Legend, context hooks), DOM structure/data-slot/ARIA/keyboard/live-region/data-table/focus-ring per §3 and §4.3, ResizeObserver sizing with SSR fallback (§4.4), motion per §4.5 and MOTION.md incl. prefers-reduced-motion, 'use client' + RSC rules (§4.1.2). Use @noir-ui/chart-core for all math; no chart math in the adapter. Bundle < 12 kB min+gzip excluding core and React (size-limit, CI gating). Prebuilt `@noir-ui/chart-react/styles.css` (< 6 kB gzip) generated from the tokens.
2. registry/react/<item>/ for all 10 v1 presets (line-chart, area-chart, bar-chart, pie-chart, radial-chart, sparkline, scatter-chart, chart-tooltip, chart-legend, chart-theme) per PRD §5 feature scope and DESIGN.md visuals; manifest registry/react/registry.json valid against the vendored shadcn schema. Build `chart-theme` from docs/design/chart-theme.tokens.json / tokens.css (shared source under registry/shared/ per REGISTRY.md §3.5). Presets use Tailwind v4 + the CSS variables.
3. examples/next (App Router, SSR): a page per preset with fixed fixture data, no hydration warnings.
4. Tests: Vitest + Testing Library unit tests for primitives (keyboard model, announcements, table, empty/zero-size states, reduced motion); Playwright visual regression screenshots for every preset (light + dark) and axe checks (0 serious/critical) against examples/next; an SSR hydration test. Fixtures must be shareable with C4b's parity suite: put them in a framework-neutral place (e.g. e2e/fixtures/) and document it.
5. Add changesets (`@noir-ui/chart-react` minor). Install any tooling you need yourself without asking (Playwright browsers etc.).

Don't: change chart-core public API (if you need something, list it in your report; small internal helpers stay in the adapter); touch packages/angular, packages/cli, apps/web; add heavy deps.

Acceptance (MASTER_PROMPT §7 C4a): visual tests green; axe 0 serious/critical; SSR without hydration errors; CI green on the PR; size-limit pass.

Report back (worker_done): PR URL, CI run URL + status, size numbers, test counts, screenshot count, axe result, any API gaps found in core or spec, open questions.

Addendum (2026-12-12, after PR #2 and PR #3 merged):
- Follow registry/README.md exactly: `pnpm registry:build` / `pnpm registry:check`; each component item exports a PascalCase component from `<item>.tsx` (React) / `<item>.ts` (Angular); the shared public contract lives in `registry/shared/<item>.inputs.ts` as an exported `Inputs` type and is the parity source for both frameworks — C4a and C4b run in parallel, so whoever needs a `registry/shared/<item>.inputs.ts` first creates it; keep these contract files identical in intent and reconcile on rebase (do not fork the contract). `chart-theme` is already produced by the registry build from docs/design/chart-theme.tokens.json — reuse it, do not duplicate.
- chart-core's whole entry is at 17,471 B of a provisional 17,499 B cap: do not add code to packages/core. If you need a core change, stop and report it.
- Known core/CLI follow-ups are tracked as GitHub issues #4–#21 (label follow-up); do not work on them here, but mention if one blocks you.
- Model gpt-6.2-sol, effort high; never fast/priority tier; if Codex offers to switch models, choose "Keep current model".
