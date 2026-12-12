Project: noir-chart. You are the C2 chart-core worker (your own thread). PR #3 is merged (main @ f474da8 and later). Model gpt-6.2-sol, effort high; never fast/priority tier; if Codex offers to switch models, choose "Keep current model".

Task: core fix for scatter keyboard order, needed by C4a/C4b. Branch `fix/core-scatter-nav` from latest origin/main; open a PR to main; do NOT merge.

Coordinator decision (spec precedence): PRD §5.7 (scatter keyboard navigation in ascending x) and API §2.11 (data table rows in input order) both hold — they govern different outputs.
- Navigation order for scatter series is ascending x, ties broken by input index (stable). Home/End/Left/Right/PageUp/PageDown move in that order; Up/Down between series keep the current API rule but land on the nearest point in the target series' navigation order.
- Live-region ordinals and totals ("n of m") use the navigation order (consistent with the existing "count only navigable points" rule).
- Data table rows, path/point output arrays and hit-test indices stay in input order. The navigation state still identifies points by input index so adapters can map focus to the rendered mark.
- Line/area/bar are unchanged (already input order along x; the unsorted-x dev warning stays).
- Update docs/spec/API.md §2.7.2 (and §4.3.2 if it states order) with this rule; add a changeset (patch).

Tests: input [30, 10, 20] → Home, Right, Right visits 10, 20, 30 and announces 1/2/3 of 3; ties; multi-series Up/Down; table stays [30, 10, 20]; existing tests stay green.
Budget: core math must stay < 10 kB. Whole entry is at 17,471 B of the provisional 17,499 B cap; if this fix needs more, you may raise the whole-entry size-limit to 17,999 B (Coordinator provisional decision, owner to confirm) — say so in the report. No new dependencies.

Done when: PR open, CI green. Report via orca worker_done: PR URL, behaviour summary, test count, sizes, CI run id.
