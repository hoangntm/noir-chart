import { fmt, isFiniteNumber, toNumber } from '../number.js';
import type { Accessor, Curve, Point } from '../types.js';

/** Accessors and drawing options for a line path. */
export interface LineOptions<T> {
  x: Accessor<T, number>;
  y: Accessor<T, number>;
  defined?: Accessor<T, boolean>;
  curve?: Curve;
  connectNulls?: boolean;
  precision?: number;
}

/** A pixel position with its original datum index. */
export interface IndexedPoint extends Point {
  readonly index: number;
}

/** Split data into consecutive defined runs, or bridge missing values when requested. */
export function lineSegments<T>(
  data: readonly T[],
  options: Omit<LineOptions<T>, 'curve' | 'precision'>,
): IndexedPoint[][] {
  const segments: IndexedPoint[][] = [];
  let segment: IndexedPoint[] | undefined;
  for (let index = 0; index < data.length; index++) {
    const datum = data[index];
    if (!options.defined || options.defined(datum, index)) {
      const x = toNumber(options.x(datum, index));
      const y = toNumber(options.y(datum, index));
      if (x !== null && y !== null) {
        if (!segment) segments.push((segment = []));
        segment.push({ x, y, index });
        continue;
      }
    }
    if (!options.connectNulls) segment = undefined;
  }
  return segments;
}

export type Coordinate = (value: number) => string;

export function pair(x: number, y: number, f: Coordinate): string {
  return f(x) + ',' + f(y);
}

function tangent(a: Point, b: Point, c: Point): number {
  const left = b.x - a.x;
  const right = c.x - b.x;
  if (left === 0 || right === 0) return 0;
  const s0 = (b.y - a.y) / left;
  const s1 = (c.y - b.y) / right;
  const slope = (s0 * right + s1 * left) / (left + right);
  return (
    (Math.sign(s0) + Math.sign(s1)) *
      Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(slope)) || 0
  );
}

function endpoint(a: Point, b: Point, t: number): number {
  return a.x === b.x ? 0 : ((3 * (b.y - a.y)) / (b.x - a.x) - t) / 2;
}

export function trace(
  points: readonly Point[],
  curve: Curve,
  f: Coordinate,
  reverse = false,
): string {
  const n = points.length;
  if (
    curve === 'monotone' &&
    (n < 3 ||
      points.some(
        (p, i) =>
          i > 0 && (reverse ? p.x > points[i - 1].x : p.x < points[i - 1].x),
      ))
  ) {
    curve = 'linear';
  }
  let path = '';
  let t0 = 0;
  for (let i = 1; i < n; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (curve === 'monotone') {
      const t1 = i + 1 < n ? tangent(a, b, points[i + 1]) : endpoint(a, b, t0);
      if (i === 1) t0 = endpoint(a, b, t1);
      const dx = (b.x - a.x) / 3;
      const y0 = a.y + dx * t0;
      const y1 = b.y - dx * t1;
      if (Number.isFinite(dx) && Number.isFinite(y0) && Number.isFinite(y1)) {
        path +=
          'C' +
          pair(a.x + dx, y0, f) +
          ',' +
          pair(b.x - dx, y1, f) +
          ',' +
          pair(b.x, b.y, f);
      } else path += 'L' + pair(b.x, b.y, f);
      t0 = t1;
    } else if (curve === 'step') {
      path += 'H' + f(a.x / 2 + b.x / 2) + 'V' + f(b.y);
      if (i === n - 1) path += 'H' + f(b.x);
    } else if (curve === 'step-before') path += 'V' + f(b.y) + 'H' + f(b.x);
    else if (curve === 'step-after') path += 'H' + f(b.x) + 'V' + f(b.y);
    else path += 'L' + pair(b.x, b.y, f);
  }
  return path;
}

/** Draw a line in input order, respecting gaps and the selected curve. */
export function linePath<T>(
  data: readonly T[],
  options: LineOptions<T>,
): string {
  return linePathFromPoints(
    lineSegments(data, options),
    options.curve,
    options.precision,
  );
}

/** Draw a line from precomputed pixel segments. */
export function linePathFromPoints(
  segments: readonly (readonly Point[])[],
  curve: Curve = 'linear',
  precision = 2,
): string {
  const f = (v: number) => fmt(v, precision);
  let path = '';
  for (const segment of segments) {
    let start = 0;
    for (let end = 0; end <= segment.length; end++) {
      const p = segment[end];
      if (p && isFiniteNumber(p.x) && isFiniteNumber(p.y)) continue;
      if (end > start) {
        const { x, y } = segment[start];
        path += 'M' + pair(x, y, f);
        path +=
          end - start === 1
            ? 'Z'
            : trace(
                start === 0 && end === segment.length
                  ? segment
                  : segment.slice(start, end),
                curve,
                f,
              );
      }
      start = end + 1;
    }
  }
  return path;
}
