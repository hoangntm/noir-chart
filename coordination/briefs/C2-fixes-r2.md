PR #3 round-2 review (head 9362039): 11 of 12 items FIXED. Fix the remaining item and the 4 regressions below on feat/c2-chart-core. Model gpt-6.2-sol, effort high; never fast/priority tier; if Codex offers to switch models, choose "Keep current model".

1. Item 9 PARTIAL — packages/core/src/hit.ts:245 — pie 216×216, one slice, endAngle=1, padAngle=0.8, innerRadius=0.3: a point at radius 35, angle 0.5 is inside the filled shape but hit returns undefined (the formula assumes the two padded edges stay parallel). Intersect the pointer-radius circle with the real edge running to the collapsed apex.
2. Regression — packages/core/src/layout/polar.ts:116 — same pie with padAngle=1, innerRadius=0.6: the path collapses to M…L…Z yet status is ok and Home selects the slice although the pointer can never hit it. Use one "has filled area" geometric test for hit, status and keyboard.
3. Regression — packages/core/src/layout/chart.ts:425 — two rows whose x are an ISO string and a Date of the same instant: both labels become month labels. Keep the original string in the formatter for raw data; derive the Date from the band key only for ticks / axis description.
4. Regression — packages/core/src/layout/polar.ts:138 — radial with v=30, max=0 flips status from ok to no-defined although the track is drawn and the value is in the table. Separate "has data / track" status from the focusable condition; test progress 0 with max=100 too.

Convergence rule: the next review only verifies these 4 items and looks for blockers; it will not reopen other areas. The reviewer's 6 follow-up suggestions are tracked as GitHub issues — do not work on them in this PR.

Done when: fixed with regression tests, pushed to PR #3, CI green, size gates still pass. Report via orca worker_done: one line per item (fix + test name), test count, coverage, sizes, CI run id.
