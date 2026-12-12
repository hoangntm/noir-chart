import { bench, describe } from 'vitest';
import { createChartModel, createHitIndex, linePath } from '../src/index.js';
import type { ChartModelInput, HitPoint } from '../src/index.js';

const data = Array.from({ length: 10_000 }, (_, i) => ({
  x: i * 0.17,
  y: 150 + 110 * Math.sin(i / 120),
}));
const points: HitPoint[] = data.map((point, datumIndex) => ({
  ...point,
  datumIndex,
  seriesIndex: 0,
}));
const line = {
  x: (point: (typeof data)[number]) => point.x,
  y: (point: (typeof data)[number]) => point.y,
};
const chart: ChartModelInput<(typeof data)[number]> = {
  data,
  x: 'x',
  series: [{ key: 'y' }],
  width: 900,
  height: 360,
  mark: 'line',
};
const index = createHitIndex(points, { mode: 'x' });
const scatterIndex = createHitIndex(points, { mode: 'xy' });

describe('10,000 chart points', () => {
  bench('linePath', () => {
    linePath(data, line);
  });
  bench('createHitIndex (x)', () => {
    createHitIndex(points, { mode: 'x' });
  });
  bench('createHitIndex (xy)', () => {
    createHitIndex(points, { mode: 'xy' });
  });
  bench('find (x)', () => {
    index.find(532.8, 127.3);
  });
  bench('find (xy)', () => {
    scatterIndex.find(532.8, 127.3);
  });
  bench('createChartModel (one series)', () => {
    createChartModel(chart);
  });
});
