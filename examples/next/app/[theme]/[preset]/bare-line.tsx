'use client';

import { Axis, Chart, Grid, Line } from '@noir-ui/chart-react';
import { visits, series } from '../../../../../e2e/fixtures/chart-data';
import { ChartTooltip } from '../../../dist/presets/chart-tooltip';
import { ChartLegend } from '../../../dist/presets/chart-legend';

export function BareLine({ title, overlay }: { title: string; overlay: 'tooltip' | 'legend' }) {
  return (
    <Chart data={visits} series={series} x="month" title={title} table={overlay === 'legend' ? 'toggle' : undefined}>
      <Grid />
      <Line curve="monotone" />
      <Axis position="bottom" />
      <Axis position="left" />
      {overlay === 'tooltip' ? <ChartTooltip indicator="line" /> : <ChartLegend align="center" />}
    </Chart>
  );
}
