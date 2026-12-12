import type { StackMode } from '@noir-ui/chart-core';
import type { Inputs as LineInputs } from './line-chart.inputs.js';

export interface Inputs<T = unknown> extends LineInputs<T> {
  stack?: StackMode;
  fill?: 'gradient' | 'solid' | 'none';
  baseline?: number;
}
