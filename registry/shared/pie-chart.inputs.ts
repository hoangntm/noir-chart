import type { PolarInputs } from './chart.inputs.js';

export interface Inputs<T = unknown> extends PolarInputs<T> {
  padAngle?: number;
  sort?: 'none' | 'asc' | 'desc';
  legend?: boolean;
}
