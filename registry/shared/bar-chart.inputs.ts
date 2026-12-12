import type { Orientation, StackMode } from '@noir-ui/chart-core';
import type { SeriesInputs } from './chart.inputs.js';

export interface Inputs<T = unknown> extends SeriesInputs<T> {
  layout?: Orientation;
  stack?: StackMode;
  radius?: number;
  barGap?: number;
  categoryGap?: number;
  maxBarSize?: number;
}
