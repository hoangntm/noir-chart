# Cross-framework chart fixtures

`chart-data.ts` exports the rows and series used by both example apps.
`charts.ts` exports the preset IDs and display labels for browser tests.
Their exports are plain TypeScript data with no
framework, DOM or adapter dependencies.

The scatter inputs are deliberately out of x order. Preserve their input
order in both examples so the parity suite can verify that keyboard
navigation uses x order while the chart table keeps the original row order.
