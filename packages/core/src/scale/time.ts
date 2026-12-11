import { isFiniteNumber } from '../number.js';
import { createLinearScale, tickCount, tickIncrement } from './linear.js';

/** Calendar alignment mode for time scales. */
export type TimeZoneMode = 'UTC' | 'local';

/** Parameters for a scale over epoch milliseconds. */
export interface TimeScaleOptions {
  domain: readonly [Date | number, Date | number];
  range: readonly [number, number];
  nice?: boolean | number;
  clamp?: boolean;
  timeZone?: TimeZoneMode;
}

/** Calendar unit associated with a time tick. */
export type TimeInterval =
  | 'millisecond'
  | 'second'
  | 'minute'
  | 'hour'
  | 'day'
  | 'week'
  | 'month'
  | 'year';

/** Date tick and the interval selected for its axis. */
export interface TimeTick {
  readonly value: Date;
  readonly interval: TimeInterval;
}

/** Immutable time scale with calendar-aligned ticks. */
export interface TimeScale {
  readonly type: 'time';
  readonly domain: readonly [Date, Date];
  readonly range: readonly [number, number];
  readonly clamp: boolean;
  readonly timeZone: TimeZoneMode;
  /** Map a Date or epoch millisecond value to pixels. */
  map(value: Date | number): number;
  /** Invert a pixel position to a Date. */
  invert(pixel: number): Date;
  /** Ascending calendar-aligned ticks. */
  ticks(count?: number): Date[];
  /** Calendar-aligned ticks paired with the selected interval. */
  tickInfo(count?: number): TimeTick[];
}

const second = 1000;
const minute = 60 * second;
const hour = 60 * minute;
export const day = 24 * hour;
const month = 30 * day;
const year = 365 * day;
type Interval = readonly [unit: TimeInterval, step: number, duration: number];

const intervals: readonly Interval[] = [
  ['second', 1, second],
  ['second', 5, 5 * second],
  ['second', 15, 15 * second],
  ['second', 30, 30 * second],
  ['minute', 1, minute],
  ['minute', 5, 5 * minute],
  ['minute', 15, 15 * minute],
  ['minute', 30, 30 * minute],
  ['hour', 1, hour],
  ['hour', 3, 3 * hour],
  ['hour', 6, 6 * hour],
  ['hour', 12, 12 * hour],
  ['day', 1, day],
  ['day', 2, 2 * day],
  ['week', 1, 7 * day],
  ['month', 1, month],
  ['month', 3, 3 * month],
  ['year', 1, year],
];

function chooseInterval(lo: number, hi: number, count: number): Interval {
  const target = (hi - lo) / count;
  if (target < second) {
    const step = Math.max(1, tickIncrement(lo, hi, count));
    return ['millisecond', step, step];
  }
  if (target > year)
    return [
      'year',
      Math.max(1, tickIncrement(lo / year, hi / year, count)),
      year,
    ];
  for (let i = 1; i < intervals.length; i++) {
    const left = intervals[i - 1];
    const right = intervals[i];
    if (target < right[2])
      return target / left[2] <= right[2] / target ? left : right;
  }
  return intervals[intervals.length - 1];
}

function remainder(n: number, size: number): number {
  return ((n % size) + size) % size;
}

function localClock(date: Date): number {
  return (
    date.getHours() * hour +
    date.getMinutes() * minute +
    date.getSeconds() * second +
    date.getMilliseconds()
  );
}

function localSubdayBoundary(
  ms: number,
  duration: number,
  forward: boolean,
): number {
  const date = new Date(ms);
  const clock = localClock(date);
  if (forward) {
    // Retain aligned repeated times when the clocks move backward.
    const next = localClock(new Date(ms + duration));
    if (next <= clock && next % duration === 0) return ms + duration;
  }
  let target = clock - (clock % duration) + (forward ? duration : 0);
  for (;;) {
    const wall = remainder(target, day);
    const sameOffset = ms + target - clock;
    date.setTime(sameOffset);
    if (localClock(date) === wall) return sameOffset;
    date.setTime(ms);
    const boundary = date.setHours(0, 0, 0, target);
    if (!Number.isFinite(boundary)) return boundary;
    if (localClock(date) === wall && (forward ? boundary > ms : boundary <= ms))
      return boundary;
    // Date normalizes skipped wall times into the gap's far side. Try the next slot.
    target += forward ? duration : -duration;
  }
}

function floorTime(ms: number, interval: Interval, local: boolean): number {
  const [unit, step, duration] = interval;
  if (duration < day)
    return local && duration >= minute
      ? localSubdayBoundary(ms, duration, false)
      : Math.floor(ms / duration) * duration;
  const d = new Date(ms);
  const date = local ? d.getDate() : d.getUTCDate();
  const weekday = local ? d.getDay() : d.getUTCDay();
  const m = local ? d.getMonth() : d.getUTCMonth();
  const y = local ? d.getFullYear() : d.getUTCFullYear();
  const setHours = local ? 'setHours' : 'setUTCHours';
  const setDate = local ? 'setDate' : 'setUTCDate';
  const setYear = local ? 'setFullYear' : 'setUTCFullYear';
  d[setHours](0, 0, 0, 0);
  if (unit === 'day') d[setDate](date - remainder(date - 1, step));
  else if (unit === 'week') d[setDate](date - remainder(weekday - 1, 7));
  else if (unit === 'month') d[setYear](y, m - remainder(m, step), 1);
  else d[setYear](y - remainder(y, step), 0, 1);
  return +d;
}

function nextTime(ms: number, interval: Interval, local: boolean): number {
  const [unit, step, duration] = interval;
  if (duration < day)
    return local && duration >= minute
      ? localSubdayBoundary(ms, duration, true)
      : ms + duration;
  const d = new Date(ms);
  if (unit === 'year') {
    if (local) d.setFullYear(d.getFullYear() + step, 0, 1);
    else d.setUTCFullYear(d.getUTCFullYear() + step, 0, 1);
  } else if (unit === 'month') {
    if (local) d.setMonth(d.getMonth() + step, 1);
    else d.setUTCMonth(d.getUTCMonth() + step, 1);
  } else {
    const days = unit === 'week' ? 7 : step;
    if (local) d.setDate(d.getDate() + days);
    else d.setUTCDate(d.getUTCDate() + days);
    // Two-day intervals restart on the first of each month.
    if (unit === 'day' && step === 2) {
      const date = local ? d.getDate() : d.getUTCDate();
      d[local ? 'setDate' : 'setUTCDate'](date - remainder(date - 1, step));
    }
  }
  d[local ? 'setHours' : 'setUTCHours'](0, 0, 0, 0);
  return +d;
}

export function niceTime(
  lo: number,
  hi: number,
  count: number,
  local: boolean,
): [number, number] {
  if (!count || lo === hi) return [lo, hi];
  const interval = chooseInterval(lo, hi, count);
  const start = floorTime(lo, interval, local);
  const end = floorTime(hi, interval, local);
  const ceiling = end === hi ? hi : nextTime(end, interval, local);
  return [
    Number.isFinite(start) ? start : lo,
    Number.isFinite(ceiling) ? ceiling : hi,
  ];
}

function millis(value: Date | number): number {
  return value instanceof Date
    ? +value
    : typeof value === 'number'
      ? value
      : NaN;
}

/** Construct a time scale. Calendar alignment defaults to UTC. */
export function createTimeScale(options: TimeScaleOptions): TimeScale {
  const {
    domain: [a, b],
    nice,
    timeZone = 'UTC',
  } = options;
  let lo = Math.min(millis(a), millis(b));
  let hi = Math.max(millis(a), millis(b));
  const reversed = millis(a) > millis(b);
  const local = timeZone === 'local';
  if (nice)
    [lo, hi] = niceTime(lo, hi, tickCount(nice === true ? 5 : nice), local);
  const scale = createLinearScale({
    range: options.range,
    clamp: options.clamp,
    domain: reversed ? [hi, lo] : [lo, hi],
  });
  function tickInfo(count = 5): TimeTick[] {
    count = tickCount(count);
    if (!count || !isFiniteNumber(lo) || !isFiniteNumber(hi)) return [];
    if (lo === hi) return [{ value: new Date(lo), interval: 'millisecond' }];
    const interval = chooseInterval(lo, hi, count);
    const floor = floorTime(lo, interval, local);
    const ticks: TimeTick[] = [];
    for (
      let t = floor < lo ? nextTime(floor, interval, local) : floor;
      t <= hi;
    ) {
      ticks.push({ value: new Date(t), interval: interval[0] });
      const next = nextTime(t, interval, local);
      if (!(next > t)) break;
      t = next;
    }
    return ticks;
  }
  return Object.freeze({
    type: 'time',
    get domain() {
      return Object.freeze([
        new Date(scale.domain[0]),
        new Date(scale.domain[1]),
      ] as const);
    },
    range: scale.range,
    clamp: scale.clamp,
    timeZone,
    tickInfo,
    map: (value: Date | number) => scale.map(millis(value)),
    invert: (pixel: number) => new Date(scale.invert(pixel)),
    ticks: (count?: number) => tickInfo(count).map((tick) => tick.value),
  });
}
