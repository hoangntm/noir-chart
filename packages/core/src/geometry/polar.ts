import { clamp, roundTo, toNumber } from '../number.js';
import type { BandKey } from '../scale/band.js';
import type { Accessor, Maybe, Point } from '../types.js';
import { arcCentroid, arcPath, turn } from './arc.js';

/** Accessors and sector options for a pie or donut. */
export interface PieOptions<T> {
  value: Accessor<T, Maybe<number>>;
  key?: Accessor<T, BandKey>;
  startAngle?: number;
  endAngle?: number;
  padAngle?: number;
  sort?: 'none' | 'asc' | 'desc';
  innerRadius?: number;
  outerRadius: number;
  cornerRadius?: number;
  precision?: number;
}

/** One pie sector in input order, including its raw value and draw geometry. */
export interface PieArc {
  readonly key: BandKey;
  readonly index: number;
  readonly value: number | null;
  readonly fraction: number;
  readonly startAngle: number;
  readonly endAngle: number;
  readonly padAngle: number;
  readonly innerRadius: number;
  readonly outerRadius: number;
  readonly d: string;
  readonly centroid: Point;
  readonly defined: boolean;
}

/** Allocate pie angles over positive values and preserve all input rows. */
export function pieArcs<T>(
  data: readonly T[],
  options: PieOptions<T>,
): PieArc[] {
  const {
    startAngle = 0,
    endAngle = turn,
    sort = 'none',
    cornerRadius,
    precision,
  } = options;
  const span = endAngle - startAngle;
  const values = data.map((row, index) => toNumber(options.value(row, index)));
  const order = values.map((_, index) => index);
  const positive = values.map((value) => Math.max(0, value ?? 0));
  if (sort !== 'none')
    order.sort(
      (a, b) => (sort === 'asc' ? 1 : -1) * (positive[a] - positive[b]),
    );
  let total = 0;
  let count = 0;
  for (const p of positive) {
    if (p > 0) count++;
    total += p;
  }
  let divisor = 1;
  if (!Number.isFinite(total)) {
    for (const p of positive) divisor = Math.max(divisor, p);
    total = positive.reduce((sum, p) => sum + p / divisor, 0);
  }
  const pa = count
    ? Math.min(Math.abs(span) / count, Math.max(0, options.padAngle ?? 0))
    : 0;
  const available = Math.abs(span) - count * pa;
  const innerRadius = roundTo(
    Math.max(0, Math.min(options.innerRadius ?? 0, options.outerRadius)),
    precision,
  );
  const outerRadius = roundTo(
    Math.max(options.innerRadius ?? 0, options.outerRadius),
    precision,
  );
  const result: PieArc[] = [];
  let angle = startAngle;
  for (const index of order) {
    const value = values[index];
    const defined = positive[index] > 0;
    const fraction = defined ? positive[index] / divisor / total : 0;
    const arc = {
      startAngle: angle,
      endAngle:
        angle + (defined ? Math.sign(span) * (fraction * available + pa) : 0),
      padAngle: defined ? pa : 0,
      innerRadius,
      outerRadius,
    };
    angle = arc.endAngle;
    const geometry = { ...arc, cornerRadius, precision };
    result[index] = {
      ...arc,
      key: options.key?.(data[index], index) ?? index,
      index,
      value,
      fraction,
      defined,
      d: defined ? arcPath(geometry) : '',
      centroid: arcCentroid(geometry),
    };
  }
  return result;
}

/** Accessors, radii and progress bounds for radial bars. */
export interface RadialBarOptions<T> {
  value: Accessor<T, Maybe<number>>;
  key?: Accessor<T, BandKey>;
  max?: number;
  innerRadius: number;
  outerRadius: number;
  ringGap?: number;
  startAngle?: number;
  endAngle?: number;
  cornerRadius?: number;
  precision?: number;
}

/** One radial progress ring with its track and filled sector. */
export interface RadialBar {
  readonly key: BandKey;
  readonly index: number;
  readonly value: number | null;
  readonly fraction: number;
  readonly overflow: boolean;
  readonly innerRadius: number;
  readonly outerRadius: number;
  readonly startAngle: number;
  readonly endAngle: number;
  readonly d: string;
  readonly trackD: string;
  readonly centroid: Point;
  readonly defined: boolean;
}

/** Lay out progress rings from the outside inward in input order. */
export function radialBars<T>(
  data: readonly T[],
  options: RadialBarOptions<T>,
): RadialBar[] {
  const {
    startAngle = 0,
    endAngle = turn,
    cornerRadius,
    precision,
    ringGap = 4,
  } = options;
  const values = data.map((row, index) => toNumber(options.value(row, index)));
  const max =
    options.max ??
    (values.reduce<number>((m, v) => Math.max(m, v ?? 0), 0) || 1);
  const thickness = Math.max(
    0,
    (options.outerRadius - options.innerRadius - ringGap * (data.length - 1)) /
      data.length,
  );
  return values.map((value, index) => {
    const outerRadius = roundTo(
      Math.max(0, options.outerRadius - index * (thickness + ringGap)),
      precision,
    );
    const innerRadius = roundTo(
      Math.max(
        0,
        options.outerRadius - index * (thickness + ringGap) - thickness,
      ),
      precision,
    );
    const fraction = max > 0 && value !== null ? clamp(value / max, 0, 1) : 0;
    const arc = {
      startAngle,
      endAngle: startAngle + (endAngle - startAngle) * fraction,
      innerRadius,
      outerRadius,
    };
    const geometry = { ...arc, cornerRadius, precision };
    return {
      ...arc,
      index,
      key: options.key?.(data[index], index) ?? index,
      value,
      fraction,
      defined: value !== null,
      overflow: value !== null && value > max,
      d: fraction && thickness ? arcPath(geometry) : '',
      trackD: thickness ? arcPath({ ...geometry, endAngle }) : '',
      centroid: arcCentroid(geometry),
    };
  });
}
