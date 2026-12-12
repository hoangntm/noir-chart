import { clamp, isFiniteNumber } from '../number.js';

/** Parameters for a linear scale. */
export interface LinearScaleOptions {
  domain: readonly [number, number];
  range: readonly [number, number];
  nice?: boolean | number;
  clamp?: boolean;
}

/** Immutable affine scale with ascending numeric ticks. */
export interface LinearScale {
  readonly type: 'linear';
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
  readonly clamp: boolean;
  /** Map a domain value to pixels. */
  map(value: number): number;
  /** Invert a pixel position to a domain value. */
  invert(pixel: number): number;
  /** Ascending ticks within the domain. */
  ticks(count?: number): number[];
  /** The numeric interval between neighbouring ticks. */
  tickStep(count?: number): number;
}

export function tickCount(count: number): number {
  return clamp(Math.floor(count), 0, 1000) || 0;
}

// A negative increment represents the reciprocal of a fractional tick step.
export function tickIncrement(lo: number, hi: number, count: number): number {
  const span = hi - lo;
  const raw = Number.isFinite(span) ? span / count : hi / count - lo / count;
  if (!(raw > 0) || !Number.isFinite(raw)) return 0;
  const power = Math.floor(Math.log10(raw));
  const error = raw / 10 ** power;
  const factor = error >= 7.07 ? 10 : error >= 3.16 ? 5 : error >= 1.41 ? 2 : 1;
  const inc = power < 0 ? -(10 ** -power) / factor : 10 ** power * factor;
  return Number.isFinite(inc) ? inc : 0;
}

export function linearTicks(lo: number, hi: number, count: number): number[] {
  if (!count || !isFiniteNumber(lo) || !isFiniteNumber(hi)) return [];
  if (lo === hi) return [lo];
  const inc = tickIncrement(lo, hi, count);
  if (!inc) return [];
  const value = (k: number) => (inc < 0 ? k / -inc : k * inc) || 0;
  const start = Math.round(inc < 0 ? lo * -inc : lo / inc);
  const end = Math.round(inc < 0 ? hi * -inc : hi / inc);
  const first = value(start) < lo ? start + 1 : start;
  const last = value(end) > hi ? end - 1 : end;
  return Array.from({ length: last - first + 1 }, (_, i) => value(first + i));
}

export function niceLinear(
  lo: number,
  hi: number,
  count: number,
): [number, number] {
  let previous = 0;
  for (let i = 0; i < 10; i++) {
    const inc = tickIncrement(lo, hi, count);
    if (!inc || inc === previous) break;
    const value = (k: number) => (inc < 0 ? k / -inc : k * inc);
    const a = Math.round(inc < 0 ? lo * -inc : lo / inc);
    const b = Math.round(inc < 0 ? hi * -inc : hi / inc);
    const lower = value(value(a) > lo ? a - 1 : a);
    const upper = value(value(b) < hi ? b + 1 : b);
    if (!Number.isFinite(lower) || !Number.isFinite(upper)) break;
    lo = lower;
    hi = upper;
    previous = inc;
  }
  return [lo, hi];
}

function affine(v: number, a: number, b: number, c: number, d: number): number {
  if (a === b) return c / 2 + d / 2;
  if (v === a || c === d) return c;
  if (v === b) return d;
  const span = b - a;
  const t = Number.isFinite(span)
    ? (v - a) / span
    : (v / 2 - a / 2) / (b / 2 - a / 2);
  return Number.isFinite(d - c) ? c + t * (d - c) : (1 - t) * c + t * d;
}

/** Construct a linear scale, optionally clamped and niced. */
export function createLinearScale(options: LinearScaleOptions): LinearScale {
  let [d0, d1] = options.domain;
  const [r0, r1] = options.range;
  const clamped = options.clamp ?? false;
  const reversed = d0 > d1;
  if (options.nice) {
    const [lo, hi] = niceLinear(
      Math.min(d0, d1),
      Math.max(d0, d1),
      tickCount(options.nice === true ? 5 : options.nice),
    );
    [d0, d1] = reversed ? [hi, lo] : [lo, hi];
  }
  const lo = Math.min(d0, d1);
  const hi = Math.max(d0, d1);
  return Object.freeze({
    type: 'linear',
    domain: Object.freeze([d0, d1] as const),
    range: Object.freeze([r0, r1] as const),
    clamp: clamped,
    map(value: number) {
      if (
        typeof value !== 'number' ||
        Number.isNaN(value) ||
        (!clamped && !Number.isFinite(value))
      )
        return NaN;
      if (d0 === d1 && !Number.isFinite(value)) return value > 0 ? r1 : r0;
      return affine(clamped ? clamp(value, lo, hi) : value, d0, d1, r0, r1);
    },
    invert(pixel: number) {
      if (!isFiniteNumber(pixel)) return NaN;
      if (r0 === r1) return d0;
      const value = affine(pixel, r0, r1, d0, d1);
      return clamped ? clamp(value, lo, hi) : value;
    },
    ticks: (count = 5) => linearTicks(lo, hi, tickCount(count)),
    tickStep(count = 5) {
      const inc = tickIncrement(lo, hi, tickCount(count));
      return inc < 0 ? -1 / inc : inc;
    },
  });
}
