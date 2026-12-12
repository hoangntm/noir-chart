import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import type {
  BandKey, ChartMessages, ChartModel, ChartModelInput, Curve, DateFormat,
  KeyOrAccessor, Maybe, NumberFormat, PieArc, Point, PolarModel,
  RadialBar as Ring, SeriesConfig, SymbolType, XValue,
} from '@noir-ui/chart-core';

export type Mark = ChartModelInput<unknown>['mark'] | 'pie' | 'radial';
export type TableMode = 'sr-only' | 'toggle' | 'visible' | 'none';

export interface ActivePoint<T = unknown> {
  readonly seriesKey: string;
  readonly seriesIndex: number;
  readonly datumIndex: number;
  readonly datum: T;
  readonly x: XValue | null;
  readonly value: number | null;
  readonly source: 'pointer' | 'keyboard' | 'touch';
}

export interface ChartProps<T> extends Omit<ChartModelInput<T>, 'width' | 'height' | 'mark' | 'series' | 'x' | 'axes' | 'hidden' | 'precision' | 'fontSize'> {
  series?: readonly SeriesConfig<T>[];
  x?: ChartModelInput<T>['x'];
  mark?: Mark;
  width?: number | 'auto';
  height?: number;
  aspectRatio?: number;
  initialWidth?: number;
  title?: string;
  description?: string;
  xLabel?: string;
  yLabel?: string;
  table?: TableMode;
  renderTableToggle?: (state: { expanded: boolean }) => ReactNode;
  interactive?: boolean;
  messages?: Partial<ChartMessages>;
  animate?: boolean;
  animationDuration?: number;
  animationEasing?: string;
  hiddenSeries?: readonly string[];
  defaultHiddenSeries?: readonly string[];
  nameKey?: KeyOrAccessor<T, Maybe<BandKey>>;
  dataKey?: KeyOrAccessor<T, Maybe<number>>;
  className?: string;
  onActiveChange?: (point: ActivePoint<T> | null) => void;
  onPointClick?: (point: ActivePoint<T>) => void;
  onHiddenSeriesChange?: (keys: string[]) => void;
  children?: ReactNode;
}

export interface ChartContext<T> {
  readonly model: ChartModel<T> | PolarModel;
  readonly active: ActivePoint<T> | null;
  readonly hidden: readonly string[];
  readonly reducedMotion: boolean;
  readonly ids: { chart: string; desc: string; table: string; clip: string };
  setActive(point: ActivePoint<T> | null): void;
  toggleSeries(key: string): void;
}

export interface LineProps {
  dataKey?: string | readonly string[];
  curve?: Curve;
  connectNulls?: boolean;
  strokeWidth?: number;
  dots?: 'none' | 'active' | 'all';
  dotRadius?: number;
}

export interface AreaProps extends LineProps {
  fill?: 'gradient' | 'solid' | 'none';
  stroke?: boolean;
  baseline?: number;
}

export interface BarProps {
  dataKey?: LineProps['dataKey'];
  radius?: number;
  barGap?: number;
  maxBarSize?: number;
  activeStyle?: 'dim-others' | 'none';
}

export interface ScatterProps<T> {
  dataKey?: LineProps['dataKey'];
  size?: number;
  sizeKey?: KeyOrAccessor<T, Maybe<number>>;
  sizeRange?: readonly [number, number];
  symbol?: SymbolType | 'by-series';
}

interface PolarProps<T, Arc> {
  dataKey?: KeyOrAccessor<T, Maybe<number>>;
  nameKey?: KeyOrAccessor<T, Maybe<BandKey>>;
  innerRadius?: number;
  startAngle?: number;
  endAngle?: number;
  cornerRadius?: number;
  centerLabel?: (ctx: { total: number; active: Arc | null; format: (v: number) => string }) => ReactNode;
}

export interface PieProps<T> extends PolarProps<T, PieArc> {
  padAngle?: number;
  sort?: 'none' | 'asc' | 'desc';
  activeOffset?: number;
}

export interface RadialBarProps<T> extends PolarProps<T, Ring> {
  max?: number;
  ringGap?: number;
  track?: boolean;
}

export interface AxisProps {
  position: 'top' | 'right' | 'bottom' | 'left';
  tickCount?: number;
  tickValues?: readonly (number | Date | BandKey)[];
  tickFormat?: NumberFormat | DateFormat;
  tickSize?: number;
  tickPadding?: number;
  line?: boolean;
  label?: string;
  hideTicks?: boolean;
}

export interface GridProps {
  horizontal?: boolean;
  vertical?: boolean;
  strokeDasharray?: string;
}

export interface TooltipContext<T> {
  readonly active: ActivePoint<T>;
  readonly label: string;
  readonly items: readonly { key: string; label: string; color: string; value: number | null; formatted: string; datum: T }[];
  readonly total: { value: number; formatted: string } | null;
}

export interface TooltipProps<T> {
  cursor?: 'line' | 'band' | 'none';
  indicator?: 'dot' | 'line' | 'dashed';
  hideLabel?: boolean;
  hideIndicator?: boolean;
  labelFormat?: NumberFormat | DateFormat | ((x: XValue | null) => string);
  valueFormat?: NumberFormat;
  showTotal?: boolean;
  offset?: number;
  content?: (ctx: TooltipContext<T>) => ReactNode;
}

export interface LegendItemContext {
  readonly key: string;
  readonly label: string;
  readonly color: string;
  readonly hidden: boolean;
  readonly index: number;
  toggle(): void;
}

export interface LegendProps {
  position?: 'top' | 'bottom';
  align?: 'start' | 'center' | 'end';
  interactive?: boolean;
  item?: (ctx: LegendItemContext) => ReactNode;
}

export interface InternalContext<T> extends ChartContext<T> {
  mark: Mark;
  data: readonly T[];
  stack: ChartProps<T>['stack'];
  options: Pick<ChartProps<T>, 'xFormat' | 'yFormat' | 'locale' | 'timeZone'>;
  messages: ChartMessages;
  emphasis: string | null;
  setEmphasis(key: string | null): void;
  anchor: Point | null;
  tokens: { radius: number; grid: number };
}

export const Context = createContext<InternalContext<unknown> | null>(null);

export function useInternal<T = unknown>() {
  const context = useContext(Context);
  if (!context) throw new Error('Chart context requires <Chart>.');
  return context as InternalContext<T>;
}

export function useChart<T = unknown>(): ChartContext<T> {
  return useInternal<T>();
}

export function cartesian<T>(model: ChartContext<T>['model']): model is ChartModel<T> {
  return 'plot' in model;
}

export function palette(index: number) {
  return `var(--chart-${index % 8 + 1}, currentColor)`;
}
