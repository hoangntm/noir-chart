import { fmt, toNumber } from '../number.js';
import type { Accessor, Curve } from '../types.js';
import { linePathFromPoints, lineSegments, pair, trace } from './line.js';

/** Top and baseline accessors and drawing options for an area. */
export interface AreaOptions<T> {
  x: Accessor<T, number>;
  y1: Accessor<T, number>;
  y0: number | Accessor<T, number>;
  defined?: Accessor<T, boolean>;
  curve?: Curve;
  connectNulls?: boolean;
  precision?: number;
}

function areaSegments<T>(data: readonly T[], options: AreaOptions<T>) {
  const baseline: number[] = [];
  const top = lineSegments(data, {
    ...options,
    y: options.y1,
    defined(datum, index) {
      if (options.defined && !options.defined(datum, index)) return false;
      const y = toNumber(
        typeof options.y0 === 'function'
          ? options.y0(datum, index)
          : options.y0,
      );
      if (y === null) return false;
      baseline[index] = y;
      return true;
    },
  });
  return { top, baseline };
}

/** Draw a closed area for each run with finite top and baseline values. */
export function areaPath<T>(
  data: readonly T[],
  options: AreaOptions<T>,
): string {
  const { curve = 'linear', precision = 2 } = options;
  const { top, baseline } = areaSegments(data, options);
  const f = (v: number) => fmt(v, precision);
  let path = '';
  for (const segment of top) {
    const bottom = segment
      .map(({ x, index }) => ({ x, y: baseline[index] }))
      .reverse();
    const first = segment[0];
    const last = bottom[0];
    path +=
      'M' +
      pair(first.x, first.y, f) +
      trace(segment, curve, f) +
      'L' +
      pair(last.x, last.y, f) +
      trace(bottom, curve, f, true) +
      'Z';
  }
  return path;
}

/** Draw only the top edge of an area, using the same gaps as its fill. */
export function areaTopPath<T>(
  data: readonly T[],
  options: AreaOptions<T>,
): string {
  return linePathFromPoints(
    areaSegments(data, options).top,
    options.curve,
    options.precision,
  );
}
