import { isFiniteNumber } from '../number.js';
import type { Point } from '../types.js';

function triangleBuckets(
  points: readonly Point[],
  lo: number,
  hi: number,
  limit: number,
  out: number[],
): void {
  const length = hi - lo;
  if (limit >= length || limit < 3) {
    for (let i = lo; i < hi; i++) out.push(i);
    return;
  }
  const every = (length - 2) / (limit - 2);
  let a = lo;
  out.push(a);
  for (let i = 0; i < limit - 2; i++) {
    const start = lo + 1 + Math.floor((i + 1) * every);
    const end = Math.min(lo + 1 + Math.floor((i + 2) * every), hi);
    let x = 0;
    let y = 0;
    for (let j = start; j < end; j++) {
      x += points[j].x;
      y += points[j].y;
    }
    x /= end - start;
    y /= end - start;
    const first = lo + 1 + Math.floor(i * every);
    const point = points[a];
    let selected = first;
    let max = -1;
    for (let j = first; j < start; j++) {
      const candidate = points[j];
      const area = Math.abs(
        (point.x - x) * (candidate.y - point.y) -
          (point.x - candidate.x) * (y - point.y),
      );
      if (area > max) {
        max = area;
        selected = j;
      }
    }
    out.push((a = selected));
  }
  out.push(hi - 1);
}

/** Select indices with Largest-Triangle-Three-Buckets, preserving endpoints and gaps. */
export function downsampleLTTB(
  points: readonly Point[],
  threshold: number,
): number[] {
  const runs: [number, number][] = [];
  let lo = 0;
  let count = 0;
  for (let i = 0; i <= points.length; i++) {
    const p = points[i];
    if (p && isFiniteNumber(p.x) && isFiniteNumber(p.y)) continue;
    if (i > lo) {
      count += i - lo;
      runs.push([lo, i]);
    }
    lo = i + 1;
  }
  const indices: number[] = [];
  for (const [start, end] of runs) {
    const limit =
      threshold >= 3
        ? Math.max(3, Math.floor((threshold * (end - start)) / count))
        : end - start;
    triangleBuckets(points, start, end, limit, indices);
  }
  return indices;
}
