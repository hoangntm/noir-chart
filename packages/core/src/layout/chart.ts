import { resolveDomain } from '../domain.js';
import {
  createDateFormatter,
  createNumberFormatter,
  formatTick,
  hasDateFields,
  hasTime,
} from '../format.js';
import type {
  DateFormat,
  DateFormatSpec,
  FormatContext,
  NumberFormat,
} from '../format.js';
import { stackExtent, stackRows } from '../geometry/stack.js';
import type { StackedSeries } from '../geometry/stack.js';
import { symbolForIndex } from '../geometry/symbol.js';
import type { SymbolType } from '../geometry/symbol.js';
import { createHitIndex } from '../hit.js';
import type { HitIndex, HitPoint } from '../hit.js';
import { navByX } from '../nav.js';
import type { NavModel } from '../nav.js';
import { clamp, isFiniteNumber, roundTo, toNumber } from '../number.js';
import { downsampleLTTB } from '../path/downsample.js';
import { createBandScale, createPointScale } from '../scale/band.js';
import type { BandKey, BandScale, PointScale } from '../scale/band.js';
import { createLinearScale } from '../scale/linear.js';
import type { LinearScale } from '../scale/linear.js';
import { createLogScale } from '../scale/log.js';
import type { LogScale } from '../scale/log.js';
import { createTimeScale } from '../scale/time.js';
import type { TimeScale, TimeZoneMode } from '../scale/time.js';
import { readKey, toAccessor } from '../types.js';
import type {
  Accessor,
  KeyOrAccessor,
  Margin,
  Maybe,
  Orientation,
  Point,
  Rect,
  StackMode,
  XValue,
} from '../types.js';
import { estimateTextWidth } from './text.js';

/** A numeric or temporal scale. */
export type ContinuousScale = LinearScale | LogScale | TimeScale;
/** A categorical scale. */
export type DiscreteScale = BandScale | PointScale;
/** A scale available on a chart axis. */
export type AnyScale = ContinuousScale | DiscreteScale;
/** Scale kind of the independent axis. */
export type XScaleType = 'band' | 'point' | 'linear' | 'time' | 'log';
/** Scale kind of the value axis. */
export type YScaleType = 'linear' | 'log';
/** Cartesian mark family used to set chart defaults. */
export type MarkKind = 'line' | 'area' | 'bar' | 'scatter';

/** Value binding and presentation options for a chart series. */
export interface SeriesConfig<T> {
  key: string;
  label?: string;
  color?: string;
  value?: Accessor<T, Maybe<number>>;
  format?: NumberFormat;
  symbol?: SymbolType;
}

/** Data, scale, axis and layout options for a Cartesian chart. */
export interface ChartModelInput<T> {
  data: readonly T[];
  series: readonly SeriesConfig<T>[];
  x: KeyOrAccessor<T, Maybe<XValue>>;
  mark: MarkKind;
  xScale?: XScaleType;
  yScale?: YScaleType;
  orientation?: Orientation;
  stack?: StackMode;
  hidden?: readonly string[];
  width: number;
  height: number;
  margin?: Partial<Margin> | 'auto';
  axes?: { top?: boolean; right?: boolean; bottom?: boolean; left?: boolean };
  xDomain?: readonly [XValue, XValue] | readonly BandKey[];
  yDomain?: readonly [number | 'auto', number | 'auto'];
  yNice?: boolean | number;
  yIncludeZero?: boolean;
  xTickCount?: number;
  yTickCount?: number;
  xFormat?: NumberFormat | DateFormat;
  yFormat?: NumberFormat;
  valueFormat?: NumberFormat;
  bandPadding?: { inner?: number; outer?: number };
  locale?: string;
  timeZone?: TimeZoneMode | string;
  fontSize?: number;
  precision?: number;
  downsample?: boolean;
}

/** Formatted axis tick with a position in outer chart coordinates. */
export interface Tick {
  readonly value: number | Date | BandKey;
  readonly label: string;
  readonly position: number;
}

/** One raw series value and its pixel geometry, when drawable. */
export interface SeriesPoint extends Point {
  readonly datumIndex: number;
  readonly value: number | null;
  readonly y0?: number;
  readonly defined: boolean;
}

interface SeriesStats {
  min: number | null;
  minIndex: number;
  max: number | null;
  maxIndex: number;
  first: number | null;
  last: number | null;
  trend: 'increasing' | 'decreasing' | 'flat' | 'mixed';
}

/** A resolved chart series with full-resolution points, draw indices and statistics. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- The public contract carries the source datum type.
export interface ResolvedSeries<T> {
  readonly key: string;
  readonly label: string;
  readonly color: string;
  readonly configIndex: number;
  readonly visibleIndex: number;
  readonly hidden: boolean;
  readonly symbol: SymbolType;
  readonly points: readonly SeriesPoint[];
  readonly drawIndices: readonly number[] | null;
  readonly format: (v: Maybe<number>) => string;
  readonly stats: SeriesStats;
}

type ChartStatus = 'ok' | 'empty' | 'no-defined' | 'all-hidden' | 'zero-size';

/** A Cartesian chart's scales, ticks, series and interaction model. */
export interface ChartModel<T> {
  readonly width: number;
  readonly height: number;
  readonly margin: Margin;
  readonly plot: Rect;
  readonly status: ChartStatus;
  readonly orientation: Orientation;
  readonly xScale: AnyScale;
  readonly yScale: AnyScale;
  readonly categoryScale: AnyScale;
  readonly valueScale: LinearScale | LogScale;
  readonly xTicks: readonly Tick[];
  readonly yTicks: readonly Tick[];
  readonly series: readonly ResolvedSeries<T>[];
  readonly visibleSeries: readonly ResolvedSeries<T>[];
  readonly xValues: readonly (XValue | null)[];
  readonly xLabels: readonly string[];
  readonly stacked: readonly StackedSeries[] | null;
  readonly hitIndex: HitIndex;
  readonly navModel: NavModel;
  readonly format: {
    x: (v: Maybe<XValue>) => string;
    value: (v: Maybe<number>, seriesKey?: string) => string;
  };
}

export function chartStatus(
  zero: boolean,
  rows: number,
  visible: number,
  defined: boolean,
): ChartStatus {
  return zero
    ? 'zero-size'
    : rows === 0
      ? 'empty'
      : visible === 0
        ? 'all-hidden'
        : defined
          ? 'ok'
          : 'no-defined';
}

export function defaultColor(index: number): string {
  return 'var(--chart-' + ((index % 8) + 1) + ')';
}

function seriesStats(values: readonly (number | null)[]): SeriesStats {
  let min: number | null = null;
  let max: number | null = null;
  let first: number | null = null;
  let last: number | null = null;
  let minIndex = -1;
  let maxIndex = -1;
  let count = 0;
  let meanX = 0;
  let meanY = 0;
  let covariance = 0;
  let variance = 0;
  let up = 0;
  let down = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null) continue;
    if (min === null || v < min) {
      min = v;
      minIndex = i;
    }
    if (max === null || v > max) {
      max = v;
      maxIndex = i;
    }
    if (last !== null) {
      if (v > last) up++;
      if (v < last) down++;
    }
    first ??= v;
    last = v;
    count++;
    const dx = i - meanX;
    meanX += dx / count;
    meanY += (v - meanY) / count;
    covariance += dx * (v - meanY);
    variance += dx * (i - meanX);
  }
  const slope = covariance / variance;
  let trend: SeriesStats['trend'] = 'flat';
  if (
    count > 1 &&
    min !== max &&
    Math.abs(slope * (count - 1)) >= 0.05 * ((max ?? 0) - (min ?? 0))
  ) {
    trend =
      (slope > 0 ? up : down) / (count - 1) < 0.8
        ? 'mixed'
        : slope > 0
          ? 'increasing'
          : 'decreasing';
  }
  return { min, minIndex, max, maxIndex, first, last, trend };
}

function rawX(value: unknown): XValue | null {
  if (value instanceof Date)
    return Number.isFinite(+value) ? new Date(+value) : null;
  return typeof value === 'string' || isFiniteNumber(value) ? value : null;
}

function categoryKey(value: XValue): BandKey {
  return value instanceof Date ? value.toISOString() : value;
}

function discrete(scale: AnyScale): scale is DiscreteScale {
  return scale.type === 'band' || scale.type === 'point';
}

function scaledX(scale: AnyScale, value: XValue | null): number {
  if (value === null) return NaN;
  if (discrete(scale)) return scale.center(categoryKey(value));
  const numeric = toNumber(value);
  return numeric === null ? NaN : scale.map(numeric);
}

function navigationX(scale: AnyScale, value: XValue | null): number {
  if (!discrete(scale)) return toNumber(value) ?? NaN;
  if (value === null) return NaN;
  const index = scale.indexOf(categoryKey(value));
  return index < 0 ? NaN : index;
}

function ticks(
  scale: AnyScale,
  count: number,
  format: NumberFormat | DateFormat | undefined,
  context: FormatContext,
  precision: number,
  formatCategory: (value: BandKey) => string,
): Tick[] {
  const q = (value: number) => roundTo(value, precision);
  if (discrete(scale))
    return scale.ticks().map((value) => ({
      value,
      label: formatCategory(value),
      position: q(scale.center(value)),
    }));
  if (scale.type === 'time')
    return scale.tickInfo(count).map(({ value, interval }) => ({
      value,
      label: formatTick(value, format, { ...context, interval }),
      position: q(scale.map(value)),
    }));
  const label = numberTickFormatter(
    scale,
    count,
    format as NumberFormat,
    context,
  );
  return scale.ticks(count).map((value) => ({
    value,
    label: label(value),
    position: q(scale.map(value)),
  }));
}

function numberTickFormatter(
  scale: LinearScale | LogScale,
  count: number,
  format: NumberFormat | undefined,
  context: FormatContext,
) {
  const step = scale.type === 'linear' ? scale.tickStep(count) : undefined;
  return createNumberFormatter(format, { ...context, step });
}

function maxWidth(labels: readonly Tick[], fontSize: number): number {
  let width = 0;
  for (const { label } of labels)
    width = Math.max(width, estimateTextWidth(label, fontSize));
  return width;
}

function thin(labels: Tick[], scale: AnyScale, fontSize: number): Tick[] {
  if (!discrete(scale)) return labels;
  const stride =
    scale.step > 4
      ? Math.max(1, Math.ceil(maxWidth(labels, fontSize) / (scale.step - 4)))
      : Infinity;
  return labels.filter((_, i) => i === 0 || i % stride === 0);
}

function valueDomain<T>(
  input: ChartModelInput<T>,
  values: Iterable<unknown>,
  stacked: ChartModel<T>['stacked'],
): [number, number] {
  const type = input.yScale ?? 'linear';
  const includeZero =
    input.yIncludeZero ?? (input.mark === 'bar' || input.mark === 'area');
  const options = {
    type,
    includeZero,
    nice: input.yNice ?? true,
    min: input.yDomain?.[0],
    max: input.yDomain?.[1],
  };
  if (!stacked) return resolveDomain(values, options);
  if (type === 'log') {
    const ends = stacked.flatMap(({ points }) =>
      points.flatMap((p) => (p.defined ? [p.y0, p.y1] : [])),
    );
    return resolveDomain(ends, options);
  }
  const [lo, hi] = stackExtent(stacked);
  return input.stack === 'expand'
    ? resolveDomain(lo < 0 ? [-1, 1] : [0, 1], { ...options, nice: false })
    : resolveDomain([lo, hi], options);
}

/** Compute Cartesian scales, points, axes and interactions deterministically. */
export function createChartModel<T>(input: ChartModelInput<T>): ChartModel<T> {
  const {
    data,
    series,
    mark,
    width,
    height,
    fontSize = 12,
    precision = 2,
    axes = { bottom: true, left: true },
    xTickCount = 5,
    yTickCount = 5,
    locale = 'en-US',
    timeZone = 'UTC',
    margin: customMargin,
  } = input;
  const q = (value: number) => roundTo(value, precision);
  const horizontal = mark === 'bar' && input.orientation === 'horizontal';
  const orientation = horizontal ? 'horizontal' : 'vertical';
  const x = toAccessor(input.x);
  const xValues = data.map((row, i) => rawX(x(row, i)));
  const first = xValues.find((value) => value !== null);
  const xtype =
    mark === 'bar'
      ? 'band'
      : (input.xScale ??
        (first instanceof Date
          ? 'time'
          : typeof first === 'number'
            ? 'linear'
            : 'point'));
  const ytype = input.yScale ?? 'linear';
  const context = { locale, timeZone };
  const categoryDates = new Map<string, Date>();
  if (xtype === 'band' || xtype === 'point') {
    for (const values of [xValues, input.xDomain ?? []])
      for (const value of values)
        if (value instanceof Date)
          categoryDates.set(value.toISOString(), value);
  }
  const asDate = (v: Maybe<XValue>) =>
    v instanceof Date
      ? v
      : xtype === 'time' && typeof v === 'number'
        ? new Date(v)
        : undefined;
  const numberX = createNumberFormatter(input.xFormat as NumberFormat, context);
  const xDateFormat = input.xFormat as DateFormat | undefined;
  const zone =
    (xDateFormat as DateFormatSpec | undefined)?.timeZone ?? timeZone;
  const withTime =
    typeof xDateFormat !== 'function' &&
    !hasDateFields(xDateFormat ?? {}) &&
    xValues.some((v) => {
      const date = asDate(v);
      return date && Number.isFinite(+date) && hasTime(date, zone);
    });
  const dateX = createDateFormatter(
    withTime
      ? {
          dateStyle: 'medium',
          timeStyle: 'short',
          ...(xDateFormat as DateFormatSpec),
        }
      : xDateFormat,
    context,
  );
  const formatX = (v: Maybe<XValue>) => {
    if (typeof v === 'string') return v;
    const date = asDate(v);
    return date ? dateX(date) : numberX(v as Maybe<number>);
  };
  const formatCategory = (v: XValue) =>
    formatX(typeof v === 'string' ? (categoryDates.get(v) ?? v) : v);

  function category(range: readonly [number, number]): AnyScale {
    if (xtype === 'band' || xtype === 'point') {
      const domain = (input.xDomain ?? xValues).flatMap((v) =>
        v === null ? [] : [categoryKey(v)],
      );
      if (xtype === 'point') return createPointScale({ domain, range });
      return createBandScale({
        domain,
        range,
        paddingInner: input.bandPadding?.inner,
        paddingOuter: input.bandPadding?.outer,
      });
    }
    const domain = resolveDomain(input.xDomain ?? xValues, { type: xtype });
    if (xtype === 'time')
      return createTimeScale({
        domain,
        range,
        timeZone: timeZone === 'local' ? 'local' : 'UTC',
      });
    return xtype === 'log'
      ? createLogScale({ domain, range })
      : createLinearScale({ domain, range });
  }

  const hidden = new Set(input.hidden);
  const configs = series.map((s, i) => ({
    ...s,
    configIndex: i,
    hidden: hidden.has(s.key),
    values: data.map((row, index) =>
      toNumber(s.value ? s.value(row, index) : readKey(row, s.key)),
    ),
  }));
  const visible = configs.filter((s) => !s.hidden);
  const stacked =
    input.stack && input.stack !== 'none' && visible.length
      ? stackRows(
          data,
          visible.map((s) => s.key),
          (_, __, index, s) => visible[s].values[index],
          input.stack === 'expand',
        )
      : null;
  const domain = valueDomain(
    input,
    visible.flatMap((s) => s.values),
    stacked,
  );
  function numeric(range: readonly [number, number]): LinearScale | LogScale {
    return ytype === 'log'
      ? createLogScale({ domain, range })
      : createLinearScale({ domain, range });
  }
  const expand = input.stack === 'expand';
  const yFormat = input.yFormat ?? (expand ? { style: 'percent' } : undefined);
  const sample = horizontal ? category([0, 1]) : numeric([1, 0]);
  const sampleTicks =
    axes.left || axes.right
      ? ticks(
          sample,
          horizontal ? xTickCount : yTickCount,
          horizontal ? input.xFormat : yFormat,
          context,
          precision,
          formatCategory,
        )
      : [];
  const verticalLabel = Math.min(120, maxWidth(sampleTicks, fontSize) + 12);
  const margin = {
    top: axes.top ? fontSize + 12 : 8,
    right: axes.right ? verticalLabel : 8,
    bottom: axes.bottom ? fontSize + 12 : 8,
    left: axes.left ? verticalLabel : 8,
    ...(customMargin === 'auto' ? undefined : customMargin),
  };
  const plotWidth = q(Math.max(0, width - margin.left - margin.right));
  const plotHeight = q(Math.max(0, height - margin.top - margin.bottom));
  const zero = !(width > 0 && height > 0 && plotWidth > 0 && plotHeight > 0);
  const plot: Rect = {
    x: q(margin.left),
    y: q(margin.top),
    width: plotWidth,
    height: plotHeight,
  };
  const xr = [plot.x, plot.x + (zero ? 0 : plot.width)] as const;
  const yr = [plot.y, plot.y + (zero ? 0 : plot.height)] as const;
  const categoryScale = category(horizontal ? yr : xr);
  const valueScale = numeric(horizontal ? xr : [yr[1], yr[0]]);
  const xScale = horizontal ? valueScale : categoryScale;
  const yScale = horizontal ? categoryScale : valueScale;
  const catTicks = thin(
    ticks(
      categoryScale,
      xTickCount,
      input.xFormat,
      context,
      precision,
      formatCategory,
    ),
    categoryScale,
    fontSize,
  );
  const valTicks = ticks(
    valueScale,
    yTickCount,
    yFormat,
    context,
    precision,
    formatCategory,
  );
  const baselineValue = clamp(ytype === 'log' ? domain[0] : 0, ...domain);
  const baseline = valueScale.map(baselineValue);

  const xLabels = xValues.map(formatX);
  const categoryPixels = xValues.map((v) => scaledX(categoryScale, v));
  const chartFormat = createNumberFormatter(
    input.valueFormat ?? (expand ? undefined : input.yFormat),
    context,
  );
  const hits: HitPoint[] = [];
  let visibleIndex = 0;
  const limit = Math.floor(2 * plot.width);
  const drawing =
    !zero && input.downsample !== false && (mark === 'line' || mark === 'area');
  const resolved: ResolvedSeries<T>[] = configs.map((s) => {
    const index = s.hidden ? -1 : visibleIndex++;
    const stack = index === -1 ? undefined : stacked?.[index];
    let definedCount = 0;
    const points = s.values.map((value, datumIndex): SeriesPoint => {
      const p = stack?.points[datumIndex];
      const end = p ? (value !== null && value < 0 ? p.y0 : p.y1) : value;
      const start = p ? (value !== null && value < 0 ? p.y1 : p.y0) : 0;
      const y0 = start === 0 ? baseline : valueScale.map(start);
      const across = categoryPixels[datumIndex];
      const along = end === null ? NaN : valueScale.map(end);
      const defined =
        !zero &&
        value !== null &&
        Number.isFinite(across) &&
        Number.isFinite(along) &&
        (ytype !== 'log' || value > 0) &&
        (!(stack || mark === 'area') || Number.isFinite(y0));
      const point: SeriesPoint = {
        x: defined ? q(horizontal ? along : across) : NaN,
        y: defined ? q(horizontal ? across : along) : NaN,
        datumIndex,
        value,
        defined,
        ...(stack || mark === 'area' ? { y0: defined ? q(y0) : NaN } : {}),
      };
      if (defined) {
        definedCount++;
        if (!s.hidden)
          hits.push({ x: point.x, y: point.y, seriesIndex: index, datumIndex });
      }
      return point;
    });
    return {
      key: s.key,
      label: s.label ?? s.key,
      color: s.color ?? defaultColor(s.configIndex),
      configIndex: s.configIndex,
      visibleIndex: index,
      hidden: s.hidden,
      symbol: s.symbol ?? symbolForIndex(s.configIndex),
      points,
      drawIndices:
        drawing && definedCount > limit
          ? downsampleLTTB(points, Math.max(3, limit))
          : null,
      format: s.format ? createNumberFormatter(s.format, context) : chartFormat,
      stats: seriesStats(s.values),
    };
  });
  const visibleSeries = resolved.filter((s) => !s.hidden);
  const formats = new Map(resolved.map((s) => [s.key, s.format]));
  const navModel: NavModel = {
    seriesCount: visible.length,
    datumCount: data.length,
    orientation,
    isDefined: (s, i) => visibleSeries[s]?.points[i]?.defined ?? false,
  };
  const model: ChartModel<T> = {
    width,
    height,
    margin,
    plot,
    orientation,
    status: chartStatus(
      zero,
      data.length,
      visible.length,
      visible.some((s) => s.values.some((v) => v !== null)),
    ),
    categoryScale,
    valueScale,
    xScale,
    yScale,
    xTicks: horizontal ? valTicks : catTicks,
    yTicks: horizontal ? catTicks : valTicks,
    series: resolved,
    visibleSeries,
    xValues,
    xLabels,
    stacked,
    hitIndex: createHitIndex(hits, {
      mode: mark === 'bar' ? 'band' : mark === 'scatter' ? 'xy' : 'x',
      categoryScale: categoryScale.type === 'band' ? categoryScale : undefined,
      orientation,
    }),
    navModel:
      mark === 'scatter'
        ? navByX(
            navModel,
            xValues.map((value) => navigationX(categoryScale, value)),
          )
        : navModel,
    format: {
      x: formatX,
      value: (v, key) =>
        (key === undefined ? chartFormat : (formats.get(key) ?? chartFormat))(
          v,
        ),
    },
  };
  const formatY = numberTickFormatter(valueScale, yTickCount, yFormat, context);
  return Object.defineProperties(model, {
    mark: { value: mark },
    formatAxis: {
      value: (category: boolean, v: XValue) =>
        category ? formatCategory(v) : formatY(v as number),
    },
  });
}
