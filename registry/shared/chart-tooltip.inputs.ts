import type { DateFormat, NumberFormat, XValue } from '@noir-ui/chart-core';

export interface Inputs {
  indicator?: 'dot' | 'line' | 'dashed';
  hideLabel?: boolean;
  hideIndicator?: boolean;
  labelFormat?: NumberFormat | DateFormat | ((x: XValue | null) => string);
  valueFormat?: NumberFormat;
  showTotal?: boolean;
  cursor?: 'line' | 'band' | 'none';
  offset?: number;
}
