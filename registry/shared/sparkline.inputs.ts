import type { ChartInputs, Key } from './chart.inputs.js';

export interface Inputs<T = unknown> extends ChartInputs {
  data: readonly T[];
  dataKey?: Key<T, number>;
  variant?: 'line' | 'area' | 'bar';
  color?: string;
  showEnd?: boolean;
  showMinMax?: boolean;
  interactive?: boolean;
}
