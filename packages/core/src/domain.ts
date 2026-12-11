import { toNumber } from './number.js';
import { niceLinear, tickCount } from './scale/linear.js';
import { niceLog } from './scale/log.js';
import { day, niceTime } from './scale/time.js';

function numericExtent(
  values: Iterable<unknown>,
  positive: boolean,
): [number, number] | undefined {
  let min = Infinity;
  let max = -Infinity;
  for (const raw of values) {
    const value = toNumber(raw);
    if (value === null || (positive && value <= 0)) continue;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return min === Infinity ? undefined : [min, max];
}

/** Find the smallest and largest finite coerced values in one pass. */
export function extent(
  values: Iterable<unknown>,
): [number, number] | undefined {
  return numericExtent(values, false);
}

/** Rules for resolving a usable domain from raw values. */
export interface ResolveDomainOptions {
  type?: 'linear' | 'log' | 'time';
  includeZero?: boolean;
  nice?: boolean | number;
  /** Fixed bounds, or auto to derive them from data. */
  min?: number | 'auto';
  max?: number | 'auto';
}

/** Resolve finite, ascending and distinct domain bounds. */
export function resolveDomain(
  values: Iterable<unknown>,
  options: ResolveDomainOptions = {},
): [number, number] {
  const { type = 'linear', nice } = options;
  const log = type === 'log';
  const time = type === 'time';
  const includeZero = type === 'linear' && options.includeZero;
  let [lo, hi] =
    numericExtent(values, log) ?? (log ? [1, 10] : time ? [0, day] : [0, 1]);
  if (includeZero) {
    lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
  }
  const min = toNumber(options.min);
  const max = toNumber(options.max);
  if (min !== null && (!log || min > 0)) lo = min;
  if (max !== null && (!log || max > 0)) hi = max;
  if (lo > hi) [lo, hi] = [hi, lo];
  if (lo === hi) {
    const v = lo;
    if (log)
      [lo, hi] = [
        Math.max(Number.MIN_VALUE, v / 10),
        Math.min(Number.MAX_VALUE, v * 10),
      ];
    else if (time && Math.abs(v) <= 8.64e15)
      [lo, hi] = [v - day / 2, v + day / 2];
    else if (v === 0) [lo, hi] = [0, 1];
    else if (includeZero) [lo, hi] = [Math.min(0, v), Math.max(0, v)];
    else {
      const pad = Math.max(Number.MIN_VALUE, Math.abs(v) * 0.1);
      lo = Math.max(-Number.MAX_VALUE, v - pad);
      hi = Math.min(Number.MAX_VALUE, v + pad);
    }
  }
  const count = tickCount(nice === true ? 5 : nice || 0);
  if (count) {
    const [a, b] = log
      ? niceLog(lo, hi, 10)
      : time
        ? niceTime(lo, hi, count, false)
        : niceLinear(lo, hi, count);
    if (Number.isFinite(a) && Number.isFinite(b) && a < b) return [a, b];
  }
  return [lo, hi];
}
