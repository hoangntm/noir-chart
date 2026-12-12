'use client';

import { Tooltip } from '@noir-ui/chart-react';
import type { ChartProps } from '@noir-ui/chart-react';
import type { Accessor, KeyOrAccessor, Maybe, SeriesConfig, XValue } from '@noir-ui/chart-core';

export const ChartTooltip = Tooltip;

export type Key<T, V> = string | Accessor<T, Maybe<V>>;
export type GridMode = 'horizontal' | 'both' | 'none';

export type SharedChartProps<T> = Pick<ChartProps<T>,
  'title' | 'description' | 'height' | 'width' | 'locale' | 'timeZone' | 'valueFormat' |
  'table' | 'animate' | 'className' | 'onActiveChange' | 'onPointClick'>;

export interface SeriesChartProps<T> extends SharedChartProps<T>, Pick<ChartProps<T>, 'xFormat' | 'yFormat' | 'hiddenSeries' | 'onHiddenSeriesChange'> {
  data: readonly T[];
  series: readonly SeriesConfig<T>[];
  x: Key<T, XValue>;
  grid?: GridMode;
  legend?: boolean;
}

export interface PolarChartProps<T> extends SharedChartProps<T>, Pick<ChartProps<T>, 'hiddenSeries' | 'onHiddenSeriesChange'> {
  data: readonly T[];
  dataKey: Key<T, number>;
  nameKey: Key<T, number | string>;
  innerRadius?: number;
  startAngle?: number;
  endAngle?: number;
  cornerRadius?: number;
}

// The copied preset accepts string field names, while the primitive is keyed to its generic row.
export function field<T, V>(key: Key<T, V>): KeyOrAccessor<T, Maybe<V>> {
  return key as KeyOrAccessor<T, Maybe<V>>;
}
