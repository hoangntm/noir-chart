'use client';

import { Area, Axis, Chart, Grid } from '@noir-ui/chart-react';
import type { AreaProps, ChartProps } from '@noir-ui/chart-react';
import { ChartLegend } from './chart-legend';
import { ChartTooltip, field } from './chart-tooltip';
import type { SeriesChartProps } from './chart-tooltip';

export interface AreaChartProps<T> extends SeriesChartProps<T>, Pick<AreaProps, 'curve' | 'dots' | 'connectNulls' | 'fill' | 'baseline'> {
  xScale?: 'point' | 'time' | 'linear';
  yScale?: ChartProps<T>['yScale'];
  stack?: ChartProps<T>['stack'];
}

export function AreaChart<T>({
  x, series, curve = 'monotone', dots, connectNulls, stack = 'none', fill, baseline,
  grid = 'horizontal', legend = series.length > 1, ...chart
}: AreaChartProps<T>) {
  return (
    <Chart {...chart} mark="area" series={series} x={field(x)} stack={stack}>
      {grid !== 'none' && <Grid vertical={grid === 'both'} />}
      <Area curve={curve} dots={dots} connectNulls={connectNulls} baseline={baseline} fill={fill ?? (stack === 'none' ? 'gradient' : 'solid')} />
      <Axis position="bottom" />
      <Axis position="left" />
      <ChartTooltip indicator="line" />
      {legend && <ChartLegend />}
    </Chart>
  );
}
