import type { PolarInputs } from './chart.inputs.js';

export interface Inputs<T = unknown> extends Partial<PolarInputs<T>> {
  value?: number;
  max?: number;
  ringGap?: number;
  track?: boolean;
  legend?: boolean;
}
