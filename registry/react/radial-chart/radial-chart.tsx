'use client';

import { Chart, RadialBar } from '@noir-ui/chart-react';
import type { RadialBarProps } from '@noir-ui/chart-react';
import { ChartLegend } from './chart-legend';
import { ChartTooltip, field } from './chart-tooltip';
import type { PolarChartProps } from './chart-tooltip';

export interface RadialChartProps<T> extends Partial<PolarChartProps<T>>, Pick<RadialBarProps<T>, 'max' | 'ringGap' | 'track' | 'centerLabel'> {
  value?: number;
  legend?: boolean;
}

export function RadialChart<T>({
  data, dataKey, nameKey, value, max = data === undefined ? 100 : undefined, innerRadius, cornerRadius,
  startAngle, endAngle, ringGap, track, centerLabel, legend = (data?.length ?? 0) > 1, title, ...chart
}: RadialChartProps<T>) {
  const rows = data ?? (value == null ? [] : [value as T]);
  return (
    <Chart {...chart} data={rows} title={title} mark="radial"
      dataKey={dataKey ? field(dataKey) : (row) => typeof row === 'number' ? row : null}
      nameKey={nameKey ? field(nameKey) : () => title ?? 'Progress'}>
      <RadialBar max={max} innerRadius={innerRadius} cornerRadius={cornerRadius ?? Number.MAX_SAFE_INTEGER} startAngle={startAngle}
        endAngle={endAngle} ringGap={ringGap} track={track} centerLabel={centerLabel ?? (({ total, active, format }) => (
          <><strong>{format(active?.value ?? total)}</strong><small>{active?.key ?? (legend ? 'Total' : title ?? 'Progress')}</small></>
        ))} />
      <ChartTooltip />
      {legend && <ChartLegend />}
    </Chart>
  );
}
