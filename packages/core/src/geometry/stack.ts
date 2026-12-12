import { toNumber } from '../number.js';
import { readKey } from '../types.js';
import type { Maybe } from '../types.js';

/** Value accessor, normalization mode and stack order. */
export interface StackOptions<T> {
  value?: (datum: T, key: string, index: number) => Maybe<number>;
  offset?: 'diverging' | 'expand';
  order?: 'input' | 'reverse';
}

/** Raw value and its lower and upper stack bounds for one row. */
export interface StackPoint {
  readonly index: number;
  readonly value: number | null;
  readonly y0: number;
  readonly y1: number;
  readonly defined: boolean;
}

/** A stack member in input order, with its position within the stack. */
export interface StackedSeries {
  readonly key: string;
  readonly order: number;
  readonly points: readonly StackPoint[];
}

export function stackRows<T>(
  data: readonly T[],
  keys: readonly string[],
  getValue: (datum: T, key: string, index: number, series: number) => unknown,
  expand: boolean,
  reverse = false,
): StackedSeries[] {
  const result = keys.map((key, i) => ({
    key,
    order: reverse ? keys.length - 1 - i : i,
    points: [] as StackPoint[],
  }));
  for (let index = 0; index < data.length; index++) {
    const values = keys.map((key, series) =>
      toNumber(getValue(data[index], key, index, series)),
    );
    let sum = 0;
    let divisor = 1;
    if (expand) {
      for (const value of values) sum += Math.abs(value ?? 0);
      if (!Number.isFinite(sum)) {
        for (const value of values)
          divisor = Math.max(divisor, Math.abs(value ?? 0));
        sum = values.reduce<number>(
          (total, value) => total + Math.abs((value ?? 0) / divisor),
          0,
        );
      }
    }
    let positive = 0;
    let negative = 0;
    for (let j = 0; j < keys.length; j++) {
      const i = reverse ? keys.length - 1 - j : j;
      const value = values[i];
      const v = sum ? (value ?? 0) / divisor / sum : (value ?? 0);
      let y0: number;
      let y1: number;
      if (v < 0) {
        y1 = negative;
        negative = y0 = Math.max(-Number.MAX_VALUE, negative + v);
      } else {
        y0 = positive;
        positive = y1 = Math.min(Number.MAX_VALUE, positive + v);
      }
      result[i].points.push({ index, value, y0, y1, defined: value !== null });
    }
  }
  return result;
}

/** Stack positive and negative values separately, optionally normalizing each row. */
export function stackSeries<T>(
  data: readonly T[],
  keys: readonly string[],
  options: StackOptions<T> = {},
): StackedSeries[] {
  return stackRows(
    data,
    keys,
    options.value ?? readKey,
    options.offset === 'expand',
    options.order === 'reverse',
  );
}

/** Return the minimum lower bound and maximum upper bound among defined stack points. */
export function stackExtent(
  stacked: readonly StackedSeries[],
): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const { points } of stacked)
    for (const point of points) {
      if (!point.defined) continue;
      lo = Math.min(lo, point.y0);
      hi = Math.max(hi, point.y1);
    }
  return lo === Infinity ? [0, 0] : [lo, hi];
}
