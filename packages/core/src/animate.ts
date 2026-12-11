import { clamp, isFiniteNumber } from './number.js';
import type { Point } from './types.js';

/** Map normalized progress to eased progress. */
export type Easing = (t: number) => number;
/** Constant-speed easing. */
export const easeLinear: Easing = (t) => t;
/** Cubic acceleration. */
export const easeCubicIn: Easing = (t) => t ** 3;
/** Cubic deceleration. */
export const easeCubicOut: Easing = (t) => 1 - (1 - t) ** 3;
/** Cubic acceleration followed by cubic deceleration. */
export const easeCubicInOut: Easing = (t) =>
  t < 0.5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3;
/** Exponential deceleration with an exact endpoint. */
export const easeExpOut: Easing = (t) => (t === 1 ? 1 : 1 - 2 ** (-10 * t));

function bezier(t: number, a: number, b: number): number {
  const s = 1 - t;
  return 3 * t * s * (s * a + t * b) + t ** 3;
}

/** Solve a CSS cubic Bézier easing curve. Throws RangeError for invalid control points. */
export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Easing {
  if (
    ![x1, y1, x2, y2].every(isFiniteNumber) ||
    x1 < 0 ||
    x1 > 1 ||
    x2 < 0 ||
    x2 > 1
  ) {
    throw new RangeError(
      'Cubic Bézier x coordinates must be in [0, 1] and all coordinates must be finite.',
    );
  }
  return (x) => {
    if (x <= 0 || x >= 1) return clamp(x, 0, 1);
    let t = x;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 52; i++) {
      const error = bezier(t, x1, x2) - x;
      if (error === 0) break;
      if (error < 0) lo = t;
      else hi = t;
      const derivative =
        3 *
        ((1 - t) ** 2 * x1 + 2 * (1 - t) * t * (x2 - x1) + t ** 2 * (1 - x2));
      const next = t - error / derivative;
      if (next === t || hi - lo < 1e-12) break;
      t = next > lo && next < hi ? next : (lo + hi) / 2;
    }
    return bezier(t, y1, y2);
  };
}

const cssNumber = /[+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?/i;

/** Parse a supported CSS easing keyword or cubic-bezier function. */
export function parseEasing(css: string): Easing | undefined {
  const name = css.trim().toLowerCase();
  if (name === 'linear') return easeLinear;
  if (name === 'ease') return cubicBezier(0.25, 0.1, 0.25, 1);
  if (name === 'ease-in') return cubicBezier(0.42, 0, 1, 1);
  if (name === 'ease-out') return cubicBezier(0, 0, 0.58, 1);
  if (name === 'ease-in-out') return cubicBezier(0.42, 0, 0.58, 1);
  if (!name.startsWith('cubic-bezier(') || !name.endsWith(')'))
    return undefined;
  const tokens = name
    .slice(13, -1)
    .split(',')
    .map((token) => token.trim());
  if (
    tokens.length !== 4 ||
    !tokens.every(
      (token) =>
        token.match(cssNumber)?.[0] === token && Number.isFinite(Number(token)),
    )
  )
    return undefined;
  const [x1, y1, x2, y2] = tokens.map(Number);
  if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) return undefined;
  return cubicBezier(x1, y1, x2, y2);
}

/** Parse a CSS duration into milliseconds. */
export function parseDuration(css: string): number | undefined {
  const value = css.trim().toLowerCase();
  const match = value.match(cssNumber)?.[0];
  if (!match || !value.startsWith(match)) return undefined;
  const unit = value.slice(match.length);
  const duration = Number(match) * (unit === 's' ? 1000 : 1);
  return (unit === 's' || unit === 'ms') && Number.isFinite(duration)
    ? duration
    : undefined;
}

/** Compute eased progress from elapsed time and duration in milliseconds. */
export function progress(
  elapsed: number,
  duration: number,
  easing: Easing = easeCubicOut,
): number {
  return duration <= 0 ? 1 : easing(clamp(elapsed / duration, 0, 1));
}

function mix(a: number, b: number, t: number): number {
  return (1 - t) * a + t * b;
}

/** Build a linear interpolator between two numbers. */
export function interpolateNumber(a: number, b: number): (t: number) => number {
  return (t) => mix(a, b, t);
}

function mixPoint(a: Point, b: Point, t: number): Point {
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) };
}

/** Resample a polyline at index-proportional positions. */
export function resamplePoints(points: readonly Point[], n: number): Point[] {
  if (!points.length || n <= 0 || !Number.isFinite(n)) return [];
  n = Math.floor(n);
  return Array.from({ length: n }, (_, j) => {
    const s = n === 1 ? 0 : (j * (points.length - 1)) / (n - 1);
    const i = Math.floor(s);
    return mixPoint(points[i], points[Math.ceil(s)], s - i);
  });
}

/** Build a point-list interpolator, growing or shrinking empty endpoints to a baseline. */
export function interpolatePoints(
  from: readonly Point[],
  to: readonly Point[],
  options?: { baselineY?: number },
): (t: number) => Point[] {
  const n = Math.max(from.length, to.length);
  const baseline = (points: readonly Point[]) =>
    points.map(({ x }) => ({ x, y: options?.baselineY ?? 0 }));
  const a = resamplePoints(from.length ? from : baseline(to), n);
  const b = resamplePoints(to.length ? to : baseline(from), n);
  return (t) => a.map((point, i) => mixPoint(point, b[i], t));
}

/** A value with a stable key for animation matching. */
export interface Keyed<V> {
  readonly key: string;
  readonly value: V;
}

/** Match entries and updates in next order and exits in previous order. */
export function matchByKey<A, B>(
  prev: readonly Keyed<A>[],
  next: readonly Keyed<B>[],
): {
  enter: Keyed<B>[];
  update: { prev: Keyed<A>; next: Keyed<B> }[];
  exit: Keyed<A>[];
} {
  const old = new Map(prev.map((entry) => [entry.key, entry]));
  const keys = new Set<string>();
  const enter: Keyed<B>[] = [];
  const update: { prev: Keyed<A>; next: Keyed<B> }[] = [];
  for (const entry of next) {
    keys.add(entry.key);
    const previous = old.get(entry.key);
    if (previous) update.push({ prev: { ...previous }, next: { ...entry } });
    else enter.push({ ...entry });
  }
  return {
    enter,
    update,
    exit: prev
      .filter((entry) => !keys.has(entry.key))
      .map((entry) => ({ ...entry })),
  };
}
