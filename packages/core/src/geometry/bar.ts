import { clamp, fmt, roundTo, toNumber } from '../number.js';
import { createBandScale } from '../scale/band.js';
import type { BandKey, BandScale } from '../scale/band.js';
import type { LinearScale } from '../scale/linear.js';
import type { LogScale } from '../scale/log.js';
import type { Accessor, Maybe, Orientation, Rect } from '../types.js';
import { stackRows } from './stack.js';

/** A visible bar series and its value accessor. */
export interface BarSeriesInput<T> {
  key: string;
  value: Accessor<T, Maybe<number>>;
}

/** Scales and geometry options for grouped or stacked bars. */
export interface BarRectsOptions<T> {
  orientation?: Orientation;
  categoryScale: BandScale;
  valueScale: LinearScale | LogScale;
  category: Accessor<T, BandKey>;
  series: readonly BarSeriesInput<T>[];
  mode?: 'grouped' | 'stacked' | 'expand';
  groupPadding?: number;
  maxBarSize?: number;
  radius?: number;
  baseline?: number;
  precision?: number;
}

/** Bar geometry and its stable input identity. */
export interface BarRect extends Rect {
  readonly key: string;
  readonly seriesIndex: number;
  readonly datumIndex: number;
  readonly category: BandKey;
  readonly value: number | null;
  readonly defined: boolean;
  /** Optional path rounding only the value end. */
  readonly d?: string;
}

function roundedEnd(
  slot: number,
  thickness: number,
  from: number,
  to: number,
  r: number,
  horizontal: boolean,
  precision: number,
): string {
  const sign = Math.sign(to - from);
  const sweep = +(horizontal === sign > 0);
  const near = to - sign * r;
  const far = slot + thickness;
  const f = (value: number) => fmt(value, precision);
  const p = (across: number, along: number) =>
    horizontal ? f(along) + ',' + f(across) : f(across) + ',' + f(along);
  const arc = 'A' + f(r) + ',' + f(r) + ',0,0,' + sweep + ',';
  return (
    'M' +
    p(slot, from) +
    'L' +
    p(slot, near) +
    arc +
    p(slot + r, to) +
    'L' +
    p(far - r, to) +
    arc +
    p(far, near) +
    'L' +
    p(far, from) +
    'Z'
  );
}

/** Produce one normalized rectangle per datum and series in row-major order. */
export function barRects<T>(
  data: readonly T[],
  options: BarRectsOptions<T>,
): BarRect[] {
  const {
    categoryScale,
    valueScale,
    series,
    category,
    mode = 'grouped',
    orientation,
    precision = 2,
  } = options;
  const horizontal = orientation === 'horizontal';
  const grouped = mode === 'grouped';
  const [a, b] = valueScale.domain;
  const lo = Math.min(a, b);
  const baseline = valueScale.map(
    clamp(
      options.baseline ?? (valueScale.type === 'log' ? lo : 0),
      lo,
      Math.max(a, b),
    ),
  );
  const keys = series.map((s) => s.key);
  const slots = createBandScale({
    domain: keys.map((_, i) => i),
    range: [0, categoryScale.bandwidth],
    paddingInner: clamp(options.groupPadding ?? 0.1, 0, 0.9),
    paddingOuter: 0,
  });
  const width = grouped
    ? series.length === 1
      ? categoryScale.bandwidth
      : slots.bandwidth
    : categoryScale.bandwidth;
  const thickness = Math.max(
    0,
    Math.min(width, options.maxBarSize ?? Infinity),
  );
  const stacked = grouped
    ? undefined
    : stackRows(
        data,
        keys,
        (datum, _, index, i) => series[i].value(datum, index),
        mode === 'expand',
      );
  const result: BarRect[] = [];
  const q = (value: number) => roundTo(value, precision);
  for (let datumIndex = 0; datumIndex < data.length; datumIndex++) {
    const datum = data[datumIndex];
    const key = category(datum, datumIndex);
    const band = categoryScale.map(key);
    let lastPositive = -1;
    let lastNegative = -1;
    if (stacked && options.radius) {
      for (let i = 0; i < stacked.length; i++) {
        const value = stacked[i].points[datumIndex].value ?? 0;
        if (value > 0) lastPositive = i;
        if (value < 0) lastNegative = i;
      }
    }
    for (let i = 0; i < series.length; i++) {
      const stack = stacked?.[i].points[datumIndex];
      const value = stack
        ? stack.value
        : toNumber(series[i].value(datum, datumIndex));
      let from = baseline;
      let to = NaN;
      const negative = (value ?? 0) < 0;
      if (value !== null && (valueScale.type !== 'log' || value > 0)) {
        if (stack) {
          const start = negative ? stack.y1 : stack.y0;
          // Zero is a valid stack edge only on a linear scale.
          from =
            start === 0 && valueScale.type === 'log'
              ? baseline
              : valueScale.map(start);
          to = valueScale.map(negative ? stack.y0 : stack.y1);
        } else to = valueScale.map(value);
      }
      const defined =
        Number.isFinite(band) && Number.isFinite(to) && Number.isFinite(from);
      const slot =
        (Number.isFinite(band) ? band : categoryScale.range[0]) +
        (grouped && series.length > 1 ? slots.map(i) : 0) +
        (width - thickness) / 2;
      const start = defined ? Math.min(from, to) : baseline;
      const length = defined ? Math.abs(to - from) : 0;
      const cross = defined ? thickness : 0;
      const radius =
        grouped || i === (negative ? lastNegative : lastPositive)
          ? Math.min(options.radius ?? 0, thickness / 2, length)
          : 0;
      result.push({
        key: series[i].key,
        seriesIndex: i,
        datumIndex,
        category: key,
        value,
        defined,
        x: q(horizontal ? start : slot),
        y: q(horizontal ? slot : start),
        width: q(horizontal ? length : cross),
        height: q(horizontal ? cross : length),
        ...(radius > 0 && q(radius) > 0
          ? {
              d: roundedEnd(
                slot,
                thickness,
                from,
                to,
                radius,
                horizontal,
                precision,
              ),
            }
          : {}),
      });
    }
  }
  return result;
}
