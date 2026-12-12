'use client';

import { Axis, Chart, Grid, Scatter } from '@noir-ui/chart-react';
import type { ChartProps, ScatterProps } from '@noir-ui/chart-react';
import { ChartLegend } from './chart-legend';
import { ChartTooltip, field } from './chart-tooltip';
import type { Key, SeriesChartProps } from './chart-tooltip';

export interface ScatterChartProps<T> extends SeriesChartProps<T>, Pick<ScatterProps<T>, 'sizeRange'> {
  xScale?: 'linear' | 'log' | 'time';
  yScale?: ChartProps<T>['yScale'];
  symbolSize?: number;
  sizeKey?: Key<T, number>;
}

export function ScatterChart<T>({
  x, series, xScale = 'linear', symbolSize, sizeKey, sizeRange, grid = 'both', legend = series.length > 1, ...chart
}: ScatterChartProps<T>) {
  return (
    <Chart {...chart} mark="scatter" series={series} x={field(x)} xScale={xScale}>
      {grid !== 'none' && <Grid vertical={grid === 'both'} />}
      <Scatter size={symbolSize} sizeKey={sizeKey === undefined ? undefined : field(sizeKey)} sizeRange={sizeRange} />
      <Axis position="bottom" />
      <Axis position="left" />
      <ChartTooltip />
      {legend && <ChartLegend />}
    </Chart>
  );
}
