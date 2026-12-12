# @noir-ui/chart-core

The chart engine ships one ES module entry with zero runtime dependencies.

## Bundle budgets

CI measures both bundles with esbuild minification and gzip level 9. The limits changed at C2 and are pending owner confirmation.

| Bundle                            |     Limit |
| --------------------------------- | --------: |
| Core math (tree-shaken)           |   < 10 kB |
| Whole entry (all runtime exports) | < 17.5 kB |

The core math check imports `createLinearScale`, `createTimeScale`, `createBandScale`, `createLogScale`, `createPointScale`, `linePath`, `areaPath`, `stackSeries`, `barRects`, `pieArcs`, `findNearestPoint`, and `formatTick` from the package entry. Run `pnpm size-limit` from the repository root to build and measure both bundles.
