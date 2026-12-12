import type {
  Accessor,
  DateFormat,
  Maybe,
  NumberFormat,
  SeriesConfig,
  XValue,
} from '@noir-ui/chart-core';

export type Key<T, V> = string | Accessor<T, Maybe<V>>;
export type GridMode = 'horizontal' | 'both' | 'none';

export interface ChartInputs {
  title?: string;
  description?: string;
  height?: number;
  width?: number | 'auto';
  locale?: string;
  timeZone?: string;
  valueFormat?: NumberFormat;
  table?: 'sr-only' | 'toggle' | 'visible' | 'none';
  animate?: boolean;
}

export interface SeriesInputs<T = unknown> extends ChartInputs {
  data: readonly T[];
  series: readonly SeriesConfig<T>[];
  x: Key<T, XValue>;
  xFormat?: DateFormat | NumberFormat;
  yFormat?: NumberFormat;
  grid?: GridMode;
  legend?: boolean;
  hiddenSeries?: readonly string[];
}

export interface PolarInputs<T = unknown> extends ChartInputs {
  data: readonly T[];
  dataKey: Key<T, number>;
  nameKey: Key<T, number | string>;
  innerRadius?: number;
  startAngle?: number;
  endAngle?: number;
  cornerRadius?: number;
  hiddenSeries?: readonly string[];
}
