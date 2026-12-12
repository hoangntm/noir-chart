import { describe, expect, test } from 'vitest';
import {
  createBandScale,
  createLinearScale,
  createLogScale,
  createPointScale,
  createTimeScale,
  extent,
  fmt,
  isFiniteNumber,
  resolveDomain,
  roundTo,
  toAccessor,
  toNumber,
} from '../src/index.js';

const day = 86_400_000;
const range = [0, 100] as const;
const date = (text: string) => new Date(text);

describe('raw values and SVG precision', () => {
  test('defined finite numbers and own keys', () => {
    expect([0, -1, NaN, null, Infinity, '1'].map(isFiniteNumber)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(toAccessor<{ v: number }, number>('v')({ v: 2 }, 0)).toBe(2);
    expect(
      toAccessor<{ v: number }, number>('v')(Object.create({ v: 2 }), 0),
    ).toBeUndefined();
    const accessor = (v: number, i: number) => v + i;
    expect(toAccessor(accessor)).toBe(accessor);
  });

  test.each([
    [0, 0],
    [-4, -4],
    [NaN, null],
    [Infinity, null],
    [-Infinity, null],
    [undefined, null],
    [null, null],
    [new Date(123), 123],
    [new Date(NaN), null],
    [' 12.5 ', 12.5],
    ['0x10', 16],
    [' ', null],
    ['a', null],
    [4n, 4],
    [9007199254740992n, null],
    [true, null],
    [{}, null],
    [Symbol('key'), null],
  ])('toNumber(%s)', (value, result) => expect(toNumber(value)).toBe(result));

  test('rounding, negative ties, endpoints, precision bounds, and plain output', () => {
    expect([
      fmt(-1.125),
      fmt(1.125),
      fmt(-0.004),
      fmt(2.5),
      fmt(1e20),
      fmt(-1e20),
      fmt(1e-6, 6),
    ]).toEqual([
      '-1.12',
      '1.13',
      '0',
      '2.5',
      '1000000',
      '-1000000',
      '0.000001',
    ]);
    expect([
      roundTo(0.5, -1),
      roundTo(-0.5, 0),
      roundTo(1.0000001, 7),
      roundTo(1.26, 1.8),
    ]).toEqual([1, 0, 1, 1.3]);
  });
});

describe('resolveDomain edge-case matrix', () => {
  test('empty data defaults per type', () => {
    expect(extent([])).toBeUndefined();
    expect(resolveDomain([])).toEqual([0, 1]);
    expect(resolveDomain([], { type: 'log' })).toEqual([1, 10]);
    expect(resolveDomain([], { type: 'time' })).toEqual([0, day]);
  });
  test('single point pads by type', () => {
    expect(resolveDomain([20])).toEqual([18, 22]);
    expect(resolveDomain([20], { type: 'log' })).toEqual([2, 200]);
    expect(resolveDomain([new Date(0)], { type: 'time' })).toEqual([
      -day / 2,
      day / 2,
    ]);
    expect(resolveDomain([0, day * 4.2], { type: 'time', nice: 4 })).toEqual([
      0,
      day * 5,
    ]);
  });
  test('equal values stay non-degenerate', () => {
    expect(resolveDomain([0, 0])).toEqual([0, 1]);
    expect(resolveDomain([3, 3], { includeZero: true })).toEqual([0, 3]);
    expect(resolveDomain([-10, -10])).toEqual([-11, -9]);
    expect(resolveDomain([1], { min: 2, max: 2, includeZero: true })).toEqual([
      0, 2,
    ]);
  });
  test('negative values and includeZero', () => {
    expect(resolveDomain([-7, -3])).toEqual([-7, -3]);
    expect(resolveDomain([-7, -3], { includeZero: true })).toEqual([-7, 0]);
  });
  test('mixed-sign stack bounds', () =>
    expect(resolveDomain([-7, 3], { includeZero: true })).toEqual([-7, 3]));
  test('NaN, null and undefined are ignored', () =>
    expect(resolveDomain([null, NaN, 2, undefined, 4])).toEqual([2, 4]));
  test('infinities are ignored', () =>
    expect(resolveDomain([Infinity, -Infinity, 3, 5])).toEqual([3, 5]));
  test('log ignores nonpositive values and bounds', () => {
    expect(resolveDomain([-5, 0], { type: 'log', min: 0, max: -2 })).toEqual([
      1, 10,
    ]);
    expect(resolveDomain([0, 2, 100], { type: 'log', nice: true })).toEqual([
      1, 100,
    ]);
  });
  test('fixed bounds, reversal and nice', () => {
    expect(resolveDomain([0], { min: 8.1, max: 1.1, nice: 4 })).toEqual([
      0, 10,
    ]);
    expect(resolveDomain([2, 3], { min: 'auto', max: Infinity })).toEqual([
      2, 3,
    ]);
    expect(resolveDomain([0, 1], { min: 0, max: 0 })).toEqual([0, 1]);
  });
  test('10k values remain one-pass', () => {
    function* values() {
      for (let i = 0; i < 10_000; i++) yield i - 1;
    }
    expect(extent(values())).toEqual([-1, 9998]);
  });
  test('non-numeric strings are ignored', () =>
    expect(extent(['not numeric', ' 2.5 ', '4'])).toEqual([2.5, 4]));
  test('extreme singleton domains remain finite and non-degenerate', () => {
    expect(resolveDomain([Number.MIN_VALUE])).toEqual([
      0,
      Number.MIN_VALUE * 2,
    ]);
    expect(
      resolveDomain([Number.MAX_VALUE], { type: 'log', nice: true })[1],
    ).toBe(Number.MAX_VALUE);
    expect(resolveDomain([-Number.MAX_VALUE])[0]).toBe(-Number.MAX_VALUE);
    expect(resolveDomain([1e100], { type: 'time' })[0]).toBeLessThan(1e100);
  });
});

describe('continuous scale edge-case matrix', () => {
  test('equal domain and width, with count zero', () => {
    const scale = createLinearScale({ domain: [10, 10], range, clamp: true });
    expect(scale).toMatchObject({ clamp: true, type: 'linear' });
    expect(scale.map(20)).toBe(50);
    expect(scale.map(-Infinity)).toBe(0);
    expect(scale.map(Infinity)).toBe(100);
    expect(scale.invert(100)).toBe(10);
    expect(scale.ticks()).toEqual([10]);
    expect(scale.ticks(0)).toEqual([]);
    expect(scale.tickStep()).toBe(0);
    const log = createLogScale({ domain: [10, 10], range });
    expect(log.map(100)).toBe(50);
    expect(log.invert(30)).toBe(10);
    expect(log.ticks()).toEqual([10]);
    const time = createTimeScale({ domain: [10, new Date(10)], range });
    expect(time.map(20)).toBe(50);
    expect(time.ticks()).toEqual([new Date(10)]);
  });
  test('negative values map and invert', () => {
    const scale = createLinearScale({ domain: [-10, 10], range });
    expect(scale.map(-5)).toBe(25);
    expect(scale.invert(5)).toBe(-9);
  });
  test('NaN, null, undefined and infinities map as documented', () => {
    const scale = createLinearScale({ domain: [0, 10], range });
    for (const value of [NaN, null, undefined, Infinity, -Infinity, '10']) {
      expect(scale.map(value as number)).toBeNaN();
      expect(scale.invert(value as number)).toBeNaN();
    }
    const clipped = createLinearScale({ domain: [10, 0], range, clamp: true });
    expect(clipped.map(Infinity)).toBe(0);
    expect(clipped.map(-Infinity)).toBe(100);
    expect(clipped.invert(-10)).toBe(10);
    expect(clipped.invert(120)).toBe(0);
  });
  test('nonpositive and invalid log options and values', () => {
    for (const domain of [
      [0, 10],
      [1, -1],
      [1, Infinity],
      [NaN, 10],
    ] as const)
      expect(() => createLogScale({ domain, range })).toThrow(RangeError);
    for (const base of [0, 1, Infinity, NaN])
      expect(() => createLogScale({ domain: [1, 10], range, base })).toThrow(
        RangeError,
      );
    const scale = createLogScale({ domain: [1, 100], range, clamp: true });
    expect(scale.map(0)).toBeNaN();
    expect(scale.map(-5)).toBeNaN();
    expect(scale.map(NaN)).toBeNaN();
    expect(scale.map('10' as unknown as number)).toBeNaN();
    expect(scale.map(Infinity)).toBe(100);
    expect(scale.invert(50)).toBe(10);
    expect(scale.invert(200)).toBe(100);
  });
  test('zero-pixel range', () => {
    const scale = createLinearScale({ domain: [1, 4], range: [5, 5] });
    expect(scale.map(3)).toBe(5);
    expect(scale.invert(9)).toBe(1);
  });
  test('reversed domains and ranges, immutability and nice', () => {
    const domain: [number, number] = [9.8, 1.2];
    const pixels: [number, number] = [100, 0];
    const scale = createLinearScale({ domain, range: pixels, nice: true });
    domain[0] = 12;
    pixels[0] = 4;
    expect(Object.isFrozen(scale)).toBe(true);
    expect(Object.isFrozen(scale.domain)).toBe(true);
    expect(Object.isFrozen(scale.range)).toBe(true);
    expect(scale.domain).toEqual([10, 0]);
    expect(scale.map(4)).toBe(40);
    expect(scale.invert(40)).toBe(4);
    expect(scale.ticks()).toEqual([0, 2, 4, 6, 8, 10]);
    expect(
      createLogScale({ domain: [35, 2], range, nice: true }).domain,
    ).toEqual([100, 1]);
  });
  test('10k maps land on the same numeric positions', () => {
    const scale = createLinearScale({ domain: [0, 9999], range: [0, 9999] });
    const mapped = Array.from({ length: 10_000 }, (_, i) => scale.map(i));
    expect(mapped[9876]).toBeCloseTo(9876);
    expect(mapped.at(-1)).toBe(9999);
  });
  test('tick factors, fractional precision and count normalization', () => {
    expect(createLinearScale({ domain: [0.1, 0.4], range }).ticks(3)).toEqual([
      0.1, 0.2, 0.3, 0.4,
    ]);
    expect(createLinearScale({ domain: [0, 0.99], range }).tickStep(2)).toBe(
      0.5,
    );
    expect(createLinearScale({ domain: [0, 99], range }).tickStep(1)).toBe(100);
    expect(createLinearScale({ domain: [0, 99], range }).tickStep(0)).toBe(0);
    const scale = createLinearScale({ domain: [0, 1000], range });
    expect(scale.ticks(NaN)).toEqual([]);
    expect(scale.ticks(Infinity)).toHaveLength(1001);
    expect(scale.ticks(-1)).toEqual([]);
    expect(scale.ticks(2.9)).toEqual([0, 500, 1000]);
    expect(createLinearScale({ domain: [0.28, 0.29], range }).ticks(1)).toEqual(
      [0.28, 0.29],
    );
    expect(
      createLinearScale({ domain: [0.28, 0.29], range, nice: 1 }).domain,
    ).toEqual([0.28, 0.29]);
    expect(createLinearScale({ domain: [NaN, 0], range }).ticks()).toEqual([]);
    expect(
      createLinearScale({
        domain: [Number.MIN_VALUE, 2 * Number.MIN_VALUE],
        range,
      }).ticks(),
    ).toEqual([]);
    expect(
      createLinearScale({
        domain: [-Number.MAX_VALUE, Number.MAX_VALUE],
        range,
      }).map(0),
    ).toBe(50);
    expect(
      createLinearScale({
        domain: [0, 100],
        range: [-Number.MAX_VALUE, Number.MAX_VALUE],
      }).map(50),
    ).toBe(0);
  });
  test('log ticks select linear, dense subdivisions or aligned powers', () => {
    expect(createLogScale({ domain: [0.0001, 0.001], range }).ticks()).toEqual([
      0.0001, 0.0002, 0.0005, 0.001,
    ]);
    expect(
      createLogScale({ domain: [3, 27], range, base: 3, nice: true }).ticks(),
    ).toEqual([3, 9, 27]);
    const base = 1 + Number.EPSILON;
    expect(
      createLogScale({
        domain: [1e100, 1e100 * (1 + 1e-13)],
        range,
        base,
      }).ticks(1000).length,
    ).toBeGreaterThan(0);
    expect(createLogScale({ domain: [2, 4], range }).ticks(2)).toEqual([
      2, 3, 4,
    ]);
    expect(createLogScale({ domain: [1, 100], range }).ticks()).toEqual([
      1, 2, 5, 10, 20, 50, 100,
    ]);
    expect(createLogScale({ domain: [0.001, 1000], range }).ticks(2)).toEqual([
      0.001, 1, 1000,
    ]);
    expect(createLogScale({ domain: [2, 16], range, base: 2 }).ticks()).toEqual(
      [2, 4, 8, 16],
    );
    expect(
      createLogScale({ domain: [2, 16], range, base: 2 }).ticks(0),
    ).toEqual([]);
    expect(createLogScale({ domain: [8, 2], range, base: 2 }).invert(100)).toBe(
      2,
    );
  });
});

describe('categorical scales', () => {
  test('duplicate categories normalize to strings and preserve the first key', () => {
    const s = createBandScale({ domain: [1, '1', 'a', 'a'], range });
    expect(s.ticks()).toEqual([1, 'a']);
    expect(s.map(1)).toBe(s.map('1'));
    expect(s.indexOf('missing')).toBe(-1);
    expect(s.map('missing')).toBeNaN();
    expect(s.center(1)).toBeCloseTo(25);
    expect(s.invert(50)).toBe('a');
    expect(s.invert(-10)).toBe(1);
    expect(s.invert(120)).toBe('a');
    expect(s.invert(NaN)).toBeUndefined();
  });
  test('empty, zero range, rounded, aligned and reversed bands', () => {
    const empty = createBandScale({ domain: [], range });
    expect(empty.step).toBe(0);
    expect(empty.bandwidth).toBe(0);
    expect(empty.map(3)).toBeNaN();
    expect(empty.invert(20)).toBeUndefined();
    const zero = createBandScale({
      domain: [1, 2],
      range: [10, 10],
      paddingOuter: -2,
    });
    expect(zero.map(2)).toBe(10);
    expect(zero.invert(30)).toBe(1);
    const s = createBandScale({
      domain: ['a', 'b'],
      range: [100, 0],
      paddingInner: 0.3,
      align: 2,
      round: true,
    });
    expect(s.step).toBe(52);
    expect(s.bandwidth).toBe(36);
    expect(s.map('a')).toBe(64);
    expect(s.invert(0)).toBe('b');
  });
  test('point scale endpoints and single key with custom alignment', () => {
    const s = createPointScale({ domain: ['a', 'b'], range, padding: 0 });
    expect([
      s.type,
      s.bandwidth,
      s.map('a'),
      s.center('b'),
      s.center === s.map,
    ]).toEqual(['point', 0, 0, 100, true]);
    expect(
      createPointScale({ domain: [1, '1'], range, align: 1 }).center(1),
    ).toBe(50);
  });
});

describe('time scales', () => {
  test.each([
    [0, 10, 5, 'millisecond', 2],
    [0, 3000, 3, 'second', 1000],
    [0, 5 * 60_000, 5, 'minute', 60_000],
    [0, 15 * 3_600_000, 5, 'hour', 3 * 3_600_000],
    [0, day * 5, 5, 'day', day],
    [0, day * 8, 4, 'day', day * 2],
    [day * 4, day * 32, 4, 'week', day * 7],
  ] as const)(
    'chooses the %s–%s interval at target count %s',
    (start, end, count, unit, step) => {
      const scale = createTimeScale({ domain: [start, end], range });
      const info = scale.tickInfo(count);
      expect(info[1].interval).toBe(unit);
      expect(+info[1].value - +info[0].value).toBe(step);
      if (unit === 'week') expect(info[0].value.getUTCDay()).toBe(1);
    },
  );
  test('month, quarter, year and multi-year boundaries', () => {
    for (const [end, count, unit, second] of [
      ['2024-06-01', 5, 'month', '2024-02-01'],
      ['2025-04-01', 5, 'month', '2024-04-01'],
      ['2028-01-01', 4, 'year', '2025-01-01'],
      ['2034-01-01', 2, 'year', '2030-01-01'],
    ] as const) {
      const scale = createTimeScale({
        domain: [date('2024-01-01'), date(end)],
        range,
      });
      expect(scale.tickInfo(count)[1]).toEqual({
        interval: unit,
        value: date(second),
      });
    }
  });
  test('nice, reversed, clamped, invalid Dates/pixels/counts and defensive domain copies', () => {
    const scale = createTimeScale({
      domain: [date('2024-01-07T10:00Z'), date('2024-01-02T12:00Z')],
      range,
      nice: true,
      clamp: true,
    });
    expect(scale.domain).toEqual([date('2024-01-08'), date('2024-01-02')]);
    scale.domain[0].setFullYear(1990);
    expect(scale.map(date('2024-01-09'))).toBe(0);
    expect(scale.map(new Date(NaN))).toBeNaN();
    expect(scale.map('2024' as unknown as number)).toBeNaN();
    expect(+scale.invert(Infinity)).toBeNaN();
    expect(scale.invert(100)).toEqual(date('2024-01-02'));
    expect(scale.ticks(0)).toEqual([]);
    expect(createTimeScale({ domain: [NaN, 2], range }).ticks()).toEqual([]);
    expect(
      createTimeScale({
        domain: [Number.MAX_VALUE, Infinity],
        range,
        nice: 5,
      }).domain[0].getTime(),
    ).toBeNaN();
  });
  test('local calendar ticks use local boundaries across short days', () => {
    const savedZone = process.env.TZ;
    process.env.TZ = 'America/New_York';
    try {
      const start = new Date(2024, 2, 9);
      const end = new Date(2024, 2, 12);
      const ticks = createTimeScale({
        domain: [start, end],
        range,
        timeZone: 'local',
      }).ticks(3);
      expect(ticks.map((tick) => tick.getHours())).toEqual([0, 0, 0, 0]);
      expect(+ticks[2] - +ticks[1]).toBe(23 * 3_600_000);
      const hours = createTimeScale({
        domain: [new Date(2024, 2, 10, 1), new Date(2024, 2, 10, 13)],
        range,
        timeZone: 'local',
      }).ticks(4);
      expect(hours.map((tick) => tick.getHours())).toEqual([3, 6, 9, 12]);
      const months = createTimeScale({
        domain: [new Date(2024, 1, 2), new Date(2024, 4, 2)],
        range,
        timeZone: 'local',
        nice: 3,
      }).ticks(4);
      expect(months.map((tick) => tick.getDate())).toEqual([1, 1, 1, 1, 1]);
      const years = createTimeScale({
        domain: [new Date(2020, 1), new Date(2025, 4)],
        range,
        timeZone: 'local',
      }).ticks(5);
      expect(years.map((tick) => tick.getFullYear())).toEqual([
        2021, 2022, 2023, 2024, 2025,
      ]);
    } finally {
      if (savedZone === undefined) delete process.env.TZ;
      else process.env.TZ = savedZone;
    }
  });
  test.each([
    {
      zone: 'Europe/Athens',
      month: 2,
      day: 30,
      end: 12,
      count: 4,
      hours: [0, 6, 9, 12],
    },
    {
      zone: 'Australia/Lord_Howe',
      month: 9,
      day: 5,
      end: 6,
      count: 6,
      hours: [0, 1, 3, 4, 5, 6],
    },
    {
      zone: 'Australia/Lord_Howe',
      month: 3,
      day: 6,
      end: 5,
      count: 5,
      hours: [0, 1, 2, 3, 4, 5],
    },
  ])(
    'local hour ticks stay on wall-clock boundaries in $zone on day $day',
    ({ zone, month, day, end, count, hours }) => {
      const savedZone = process.env.TZ;
      process.env.TZ = zone;
      try {
        const domain = [
          new Date(2025, month, day),
          new Date(2025, month, day, end),
        ] as const;
        const ticks = createTimeScale({
          domain,
          range,
          timeZone: 'local',
        }).ticks(count);
        expect(
          ticks.map((tick) => [tick.getHours(), tick.getMinutes()]),
        ).toEqual(hours.map((hour) => [hour, 0]));
      } finally {
        if (savedZone === undefined) delete process.env.TZ;
        else process.env.TZ = savedZone;
      }
    },
  );
});
