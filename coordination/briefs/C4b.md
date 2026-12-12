Project: noir-chart (repo hoangntm/noir-chart). Read MASTER_PROMPT.md sections 0–6, PROGRESS.md, docs/spec/API.md (§3–§5 normative for adapters, §4.2 Angular specifics), docs/spec/PRD.md §5–§8, docs/spec/REGISTRY.md §2–§4, DESIGN.md, docs/design/MOTION.md, docs/design/tokens.css first.
Task: C4b — @noir-ui/chart-angular primitives + Angular registry presets
Branch: feat/c4b-angular (your worktree, based on current main which includes the merged chart-core). Open a PR to `main` when done; do NOT merge (a separate Codex review worker reviews it first).
A parallel C4a worker builds the React adapter on feat/c4a-react. Behaviour, DOM structure, classes, data-slot names, events, keyboard, announcements, motion timing and SSR output MUST be identical to React (API.md §3). Coordinate only through the spec; if the spec is ambiguous, pick the reading that keeps parity and list it in your report.

Do:
1. packages/angular (ng-packagr APF, Angular 20+): all primitives in API.md §4.6/§4.7 as standalone components/directives with input()/output()/model()/computed(), OnPush, zoneless-compatible (test with provideZonelessChangeDetection) and Zone.js, SSR + hydration safe; `NOIR_CHART` convenience array; ResizeObserver sizing with SSR fallback; motion incl. prefers-reduced-motion. All math from @noir-ui/chart-core. Bundle < 16 kB min+gzip excluding core and Angular (size-limit, CI gating). Prebuilt `@noir-ui/chart-angular/styles.css` (< 6 kB gzip).
2. registry/angular/<item>/ for all 10 v1 presets with `meta.framework = "angular"` per REGISTRY.md §4; manifest registry/angular/registry.json valid against the vendored schema. `chart-theme` reuses the shared token source in registry/shared/ (create it from docs/design/chart-theme.tokens.json if C4a has not merged yet; keep the content identical).
3. examples/angular (SSR enabled): a page per preset with fixed fixture data, no hydration warnings.
4. Tests: unit tests (Vitest or Angular test runner already configured in C1) for keyboard model, announcements, table, empty/zero-size states, reduced motion; Playwright visual regression screenshots for every preset (light + dark) and axe (0 serious/critical) against examples/angular; SSR hydration test. Use framework-neutral fixtures (e.g. e2e/fixtures/) so a parity suite can compare React and Angular DOM snapshots after both merge.
5. Add changesets (`@noir-ui/chart-angular` minor). Install any tooling you need yourself without asking.

Don't: change chart-core public API (list needs in your report); touch packages/react, packages/cli, apps/web; add heavy deps.

Acceptance (MASTER_PROMPT §7 C4b): visual tests green; axe 0 serious/critical; SSR + zoneless without errors; CI green on the PR; size-limit pass.

Report back (worker_done): PR URL, CI run URL + status, size numbers, test counts, screenshot count, axe result, parity assumptions made, open questions.
