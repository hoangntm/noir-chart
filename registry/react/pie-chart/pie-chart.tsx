'use client';

import { Chart, Pie } from '@noir-ui/chart-react';
import type { PieProps } from '@noir-ui/chart-react';
import { ChartLegend } from './chart-legend';
import { ChartTooltip, field } from './chart-tooltip';
import type { PolarChartProps } from './chart-tooltip';

export interface PieChartProps<T> extends PolarChartProps<T>, Pick<PieProps<T>, 'padAngle' | 'sort' | 'centerLabel'> {
  legend?: boolean;
}

export function PieChart<T>({
  dataKey, nameKey, innerRadius = 0, padAngle, sort, cornerRadius, startAngle, endAngle, centerLabel,
  legend = true, ...chart
}: PieChartProps<T>) {
  return (
    <Chart {...chart} mark="pie" dataKey={field(dataKey)} nameKey={field(nameKey)}>
      <Pie innerRadius={innerRadius} padAngle={padAngle} sort={sort} cornerRadius={cornerRadius} startAngle={startAngle}
        endAngle={endAngle} activeOffset={0} centerLabel={innerRadius > 0 ? centerLabel ?? (({ total, active, format }) => (
          <><strong>{format(active?.value ?? total)}</strong><small>{active?.key ?? 'Total'}</small></>
        )) : undefined} />
      <ChartTooltip />
      {legend && <ChartLegend />}
    </Chart>
  );
}
