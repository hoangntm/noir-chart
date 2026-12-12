import { isFiniteNumber } from '../number.js';
import { createLinearScale, linearTicks, tickCount } from './linear.js';

/** Parameters for a positive logarithmic scale. */
export interface LogScaleOptions {
  domain: readonly [number, number];
  range: readonly [number, number];
  base?: number;
  nice?: boolean;
  clamp?: boolean;
}

/** Immutable logarithmic scale over positive domain values. */
export interface LogScale {
  readonly type: 'log';
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
  readonly base: number;
  readonly clamp: boolean;
  /** Map a positive domain value to pixels. */
  map(value: number): number;
  /** Invert a pixel position to a domain value. */
  invert(pixel: number): number;
  /** Ascending logarithmic subdivisions or powers. */
  ticks(count?: number): number[];
}

function logarithm(base: number): (value: number) => number {
  if (base === 10) return Math.log10;
  const logBase = Math.log(base);
  return (value) => {
    const power = Math.log(value) / logBase;
    const integer = Math.round(power);
    return base ** integer === value ? integer : power;
  };
}

function logTick(base: number, power: number, multiple = 1): number {
  return base === 10 ? Number(multiple + 'e' + power) : base ** power;
}

export function niceLog(
  lo: number,
  hi: number,
  base: number,
): [number, number] {
  const log = logarithm(base);
  return [
    logTick(base, Math.floor(log(lo))) || lo,
    Math.min(Number.MAX_VALUE, logTick(base, Math.ceil(log(hi)))),
  ];
}

/** Construct a logarithmic scale. Throws RangeError for invalid bounds or base. */
export function createLogScale(options: LogScaleOptions): LogScale {
  const {
    domain: [d0, d1],
    base = 10,
    nice,
    clamp = false,
  } = options;
  if (
    ![d0, d1, base].every(isFiniteNumber) ||
    d0 <= 0 ||
    d1 <= 0 ||
    base <= 1
  ) {
    throw new RangeError(
      'A log scale requires finite positive bounds and a finite base greater than 1.',
    );
  }
  let lo = Math.min(d0, d1);
  let hi = Math.max(d0, d1);
  if (nice) [lo, hi] = niceLog(lo, hi, base);
  const domain = Object.freeze(
    d0 > d1 ? ([hi, lo] as const) : ([lo, hi] as const),
  );
  const log = logarithm(base);
  const scale = createLinearScale({
    domain: [log(domain[0]), log(domain[1])],
    range: options.range,
    clamp,
  });
  return Object.freeze({
    type: 'log',
    domain,
    range: scale.range,
    base,
    clamp,
    map(value: number) {
      return typeof value === 'number' && value > 0
        ? scale.map(log(value))
        : NaN;
    },
    invert(pixel: number) {
      const value = scale.invert(pixel);
      if (value === scale.domain[0]) return domain[0];
      if (value === scale.domain[1]) return domain[1];
      return base ** value;
    },
    ticks(count = 5) {
      count = tickCount(count);
      if (!count) return [];
      const a = log(lo);
      const b = log(hi);
      const decades = b - a;
      if (decades < 1) return linearTicks(lo, hi, count);
      const stride = Math.ceil(decades / count);
      const multiples = base === 10 && stride === 1 ? [1, 2, 5] : [1];
      const ticks: number[] = [];
      const start = stride * Math.floor(a / stride);
      for (let i = 0; i <= count + 1; i++) {
        const power = start + i * stride;
        if (power > Math.ceil(b)) break;
        for (const m of multiples) {
          const value = logTick(base, power, m);
          if (value >= lo && value <= hi && value !== ticks.at(-1))
            ticks.push(value);
        }
      }
      return ticks;
    },
  });
}
