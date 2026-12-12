'use client';

import { Axis, Chart, Grid, Line } from '@noir-ui/chart-react';
import type { ChartProps, LineProps } from '@noir-ui/chart-react';
import { ChartLegend } from './chart-legend';
import { ChartTooltip, field } from './chart-tooltip';
import type { SeriesChartProps } from './chart-tooltip';

export interface LineChartProps<T> extends SeriesChartProps<T>, Pick<LineProps, 'curve' | 'dots' | 'connectNulls'> {
  xScale?: 'point' | 'time' | 'linear';
  yScale?: ChartProps<T>['yScale'];
}

export function LineChart<T>({
  x, series, curve = 'monotone', dots, connectNulls, grid = 'horizontal', legend = series.length > 1, ...chart
}: LineChartProps<T>) {
  return (
    <Chart {...chart} mark="line" series={series} x={field(x)}>
      {grid !== 'none' && <Grid vertical={grid === 'both'} />}
      <Line curve={curve} dots={dots} connectNulls={connectNulls} />
      <Axis position="bottom" />
      <Axis position="left" />
      <ChartTooltip indicator="line" />
      {legend && <ChartLegend />}
    </Chart>
  );
}
