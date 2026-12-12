import type { YScaleType } from '@noir-ui/chart-core';
import type { Key, SeriesInputs } from './chart.inputs.js';

export interface Inputs<T = unknown> extends SeriesInputs<T> {
  xScale?: 'linear' | 'log' | 'time';
  yScale?: YScaleType;
  symbolSize?: number;
  sizeKey?: Key<T, number>;
  sizeRange?: readonly [number, number];
}
