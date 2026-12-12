'use client';

import { Axis, Bar, Chart, Grid } from '@noir-ui/chart-react';
import type { BarProps, ChartProps } from '@noir-ui/chart-react';
import { ChartLegend } from './chart-legend';
import { ChartTooltip, field } from './chart-tooltip';
import type { SeriesChartProps } from './chart-tooltip';

export interface BarChartProps<T> extends SeriesChartProps<T>, Pick<BarProps, 'radius' | 'barGap' | 'maxBarSize'> {
  layout?: ChartProps<T>['orientation'];
  stack?: ChartProps<T>['stack'];
  categoryGap?: number;
}

export function BarChart<T>({
  x, series, layout = 'vertical', categoryGap = 0.2, radius = 4, barGap, maxBarSize = series.length === 1 ? 56 : undefined,
  grid = 'horizontal', legend = series.length > 1, ...chart
}: BarChartProps<T>) {
  return (
    <Chart {...chart} mark="bar" series={series} x={field(x)} orientation={layout} bandPadding={{ inner: categoryGap }}>
      {grid !== 'none' && <Grid horizontal={layout === 'vertical' || grid === 'both'} vertical={layout === 'horizontal' || grid === 'both'} />}
      <Bar radius={radius} barGap={barGap} maxBarSize={maxBarSize} activeStyle="none" />
      <Axis position="bottom" />
      <Axis position="left" />
      <ChartTooltip />
      {legend && <ChartLegend />}
    </Chart>
  );
}
