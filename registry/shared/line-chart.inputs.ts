import type { Curve, YScaleType } from '@noir-ui/chart-core';
import type { SeriesInputs } from './chart.inputs.js';

export interface Inputs<T = unknown> extends SeriesInputs<T> {
  curve?: Curve;
  dots?: 'none' | 'active' | 'all';
  connectNulls?: boolean;
  xScale?: 'point' | 'time' | 'linear';
  yScale?: YScaleType;
}
