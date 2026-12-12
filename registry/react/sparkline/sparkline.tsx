'use client';

import { Area, Bar, Chart, Line, useChart } from '@noir-ui/chart-react';
import { roundTo, toAccessor, toNumber } from '@noir-ui/chart-core';
import { ChartTooltip, field } from './chart-tooltip';
import type { Key, SharedChartProps } from './chart-tooltip';

export interface SparklineProps<T> extends SharedChartProps<T> {
  data: readonly T[];
  dataKey?: Key<T, number>;
  variant?: 'line' | 'area' | 'bar';
  color?: string;
  showEnd?: boolean;
  showMinMax?: boolean;
  interactive?: boolean;
}

const index = (_: unknown, i: number) => i + 1;
const numeric = (row: unknown) => toNumber(row);
const margin = { top: 4, right: 4, bottom: 4, left: 4 };

function Markers({ showEnd, showMinMax }: { showEnd: boolean; showMinMax: boolean }) {
  const { model } = useChart();
  if (!('plot' in model)) return null;
  const series = model.visibleSeries[0];
  if (!series) return null;
  const { points, color, stats } = series;
  let last = showEnd ? points.length - 1 : -1;
  while (last >= 0 && !points[last].defined) last--;
  return [
    ['min', showMinMax ? stats.minIndex : -1],
    ['max', showMinMax ? stats.maxIndex : -1],
    ['end', last],
  ].map(([name, i]) => {
    const p = points[Number(i)];
    return p?.defined ? <circle key={name} data-slot="sparkline-marker" data-marker={name}
      cx={roundTo(p.x, 2)} cy={roundTo(p.y, 2)} r="2.5"
      fill={name === 'min' ? 'var(--chart-surface, white)' : color}
      stroke={name === 'min' ? color : 'var(--chart-surface, white)'} strokeWidth="1.5" /> : null;
  });
}

export function Sparkline<T>({
  dataKey, variant = 'line', height = 48, color = 'var(--chart-1, currentColor)',
  showEnd = true, showMinMax = false, interactive = false, className, ...chart
}: SparklineProps<T>) {
  const value = dataKey === undefined ? numeric : toAccessor(field(dataKey));
  return (
    <Chart {...chart} height={height} x={index} xLabel="Point" mark={variant} margin={margin}
      className={['noir-sparkline [--chart-area-opacity:0.18] [--chart-stroke-width:1.5]', className].filter(Boolean).join(' ')}
      series={[{ key: 'value', label: 'Value', color, value }]}
      bandPadding={variant === 'bar' ? { inner: 0.25 } : undefined} interactive={interactive}>
      {variant === 'line' && <Line strokeWidth={1.5} />}
      {variant === 'area' && <Area strokeWidth={1.5} />}
      {variant === 'bar' && <Bar radius={1.5} activeStyle="none" />}
      {(showEnd || showMinMax) && <Markers showEnd={showEnd} showMinMax={showMinMax} />}
      {interactive && <ChartTooltip />}
    </Chart>
  );
}
