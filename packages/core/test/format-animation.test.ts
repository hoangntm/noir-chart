import { describe, expect, test, vi } from 'vitest';
import {
  createDateFormatter,
  createNumberFormatter,
  cubicBezier,
  defaultMessages,
  easeCubicIn,
  easeCubicInOut,
  easeCubicOut,
  easeExpOut,
  easeLinear,
  formatTick,
  interpolateNumber,
  interpolatePoints,
  matchByKey,
  parseDuration,
  parseEasing,
  progress,
  resamplePoints,
  resolveMessages,
} from '../src/index.js';
import type { ChartMessages, TimeInterval } from '../src/index.js';

describe('formatTick edge-case matrix', () => {
  test('negative values, locales and zero', () => {
    expect(formatTick(-1200)).toBe('-1,200');
    expect(formatTick(-1200, {}, { locale: 'de-DE' })).toBe('-1.200');
    expect(formatTick(-0)).toBe('0');
    expect(formatTick(1.2345)).toBe('1.23');
  });
  test('NaN, null, undefined, infinity and strings', () => {
    for (const value of [NaN, null, undefined, new Date(NaN)])
      expect(formatTick(value)).toBe('–');
    expect(formatTick(null, {}, { nullText: 'missing' })).toBe('missing');
    expect(formatTick(Infinity)).toBe('∞');
    expect(formatTick(-Infinity)).toBe('−∞');
    expect(formatTick('non-numeric string')).toBe('non-numeric string');
  });
  test('custom format, auto precision, compact, percent and currency', () => {
    expect(createNumberFormatter((v) => String(v * 2))(4)).toBe('8');
    expect(createNumberFormatter({ precision: 3 })(-0)).toBe('0.000');
    expect(createNumberFormatter({ precision: 40 })(1)).toBe('1.0000000000');
    expect(createNumberFormatter({ precision: -1 })(1.9)).toBe('2');
    expect(
      createNumberFormatter(
        { maximumFractionDigits: 4 },
        { step: 0.1 },
      )(1.23456),
    ).toBe('1.2346');
    expect(createNumberFormatter({}, { step: 0.25 })(1.5)).toBe('1.50');
    expect(createNumberFormatter({}, { step: 0.10000000000000002 })(1.55)).toBe(
      '1.6',
    );
    expect(createNumberFormatter({}, { step: 5 })(3)).toBe('3');
    expect(
      createNumberFormatter({}, { step: 0.0000000025 })(0.00000000123),
    ).toBe('0.0000000012');
    expect(createNumberFormatter({}, { step: Infinity })(1.234)).toBe('1.23');
    expect(createNumberFormatter({ notation: 'compact' })(1235)).toBe('1.2K');
    expect(createNumberFormatter({ style: 'percent' })(0.25)).toBe('25%');
    expect(
      createNumberFormatter({ style: 'currency', currency: 'USD' })(42),
    ).toBe('$42.00');
  });
  test('10k formats reuse Intl and the cache evicts oldest entries after 64', () => {
    const spy = vi.spyOn(Intl, 'NumberFormat');
    try {
      const format = createNumberFormatter({ minimumIntegerDigits: 16 });
      let result = '';
      for (let i = 0; i < 10_000; i++) result = format(i);
      expect(result).toBe('0,000,000,000,009,999');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(createNumberFormatter({ minimumIntegerDigits: 16 })(4)).toBe(
        '0,000,000,000,000,004',
      );
      expect(spy).toHaveBeenCalledTimes(1);
      for (let i = 1; i <= 64; i++) {
        createNumberFormatter({
          minimumFractionDigits: i % 20,
          minimumIntegerDigits: 1 + Math.floor(i / 20),
          useGrouping: false,
        })(1);
      }
      expect(spy).toHaveBeenCalledTimes(65);
      createNumberFormatter({ minimumIntegerDigits: 16 })(1);
      expect(spy).toHaveBeenCalledTimes(66);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('date format and messages', () => {
  const original = new Date('2026-03-04T15:15:30.250Z');
  test.each([
    ['year', '2026'],
    ['month', 'Mar'],
    ['week', 'Mar 4'],
    ['day', 'Mar 4'],
    ['hour', '3 PM'],
    ['minute', '3:15 PM'],
    ['second', '3:15:30 PM'],
    ['millisecond', '3:15:30.250 PM'],
  ] as const)('auto formats %s ticks', (interval: TimeInterval, label) => {
    expect(formatTick(original, {}, { interval }).replace(/\u202f/g, ' ')).toBe(
      label,
    );
  });
  test('date options, January and midnight rules, and time zone fallback', () => {
    expect(formatTick(new Date('2026-01-04'), {}, { interval: 'month' })).toBe(
      'Jan 2026',
    );
    expect(formatTick(new Date('2026-03-04'), {}, { interval: 'hour' })).toBe(
      'Mar 4',
    );
    expect(createDateFormatter()(original.getTime())).toBe('Mar 4, 2026');
    expect(
      createDateFormatter({ year: 'numeric', month: 'long' })(original),
    ).toBe('March 2026');
    expect(
      createDateFormatter(
        {},
        { interval: 'hour', timeZone: 'Asia/Tokyo' },
      )(original),
    ).toBe('Mar 5');
    expect(
      createDateFormatter(
        {},
        { interval: 'month', timeZone: 'Asia/Tokyo' },
      )(new Date('2025-12-31T20:00Z')),
    ).toBe('Jan 2026');
    expect(
      createDateFormatter({}, { timeZone: 'Invalid/Zone' })(original),
    ).toBe('Mar 4, 2026');
    expect(
      createDateFormatter(
        { timeZone: 'UTC', year: 'numeric' },
        { timeZone: 'local' },
      )(original),
    ).toBe('2026');
    expect(
      createDateFormatter({}, { timeZone: 'local' })(new Date(2026, 2, 4)),
    ).toBe('Mar 4, 2026');
    expect(createDateFormatter({ calendar: 'gregory' })(original)).toBe(
      'Mar 4, 2026',
    );
    expect(createDateFormatter({}, { nullText: 'empty' })(null)).toBe('empty');
    expect(() =>
      createDateFormatter({ dateStyle: 'medium', month: 'short' })(original),
    ).toThrow(TypeError);
  });
  test('custom date formatter receives a defensive copy', () => {
    const custom = createDateFormatter((date) => {
      date.setUTCFullYear(2030);
      return String(date.getUTCFullYear());
    });
    expect(custom(original)).toBe('2030');
    expect(original.getUTCFullYear()).toBe(2026);
  });
  test('messages merge chart type names and retain other defaults', () => {
    const messages = resolveMessages({
      chartType: { line: 'Courbe' } as ChartMessages['chartType'],
      noData: 'Vide.',
    });
    expect(messages.chartType.line).toBe('Courbe');
    expect(messages.chartType.pie).toBe('Pie chart');
    expect(defaultMessages.chartType.line).toBe('Line chart');
    expect(messages.noData).toBe('Vide.');
    expect(messages.seriesCount(2)).toBe('2 series');
    expect(
      messages.seriesSummary({
        label: 'A',
        min: '1',
        minAt: 'Jan',
        max: '2',
        maxAt: 'Feb',
        trend: 'increasing',
      }),
    ).toContain('maximum 2 at Feb');
    expect(messages.keyboardHint).toContain('arrow keys');
  });
});

describe('easing and interpolation', () => {
  test('built-in easings, boundaries and elapsed-time progress', () => {
    expect(easeLinear(0.5)).toBe(0.5);
    expect(easeCubicIn(0.5)).toBe(0.125);
    expect(easeCubicOut(0.5)).toBe(0.875);
    expect(easeCubicInOut(0.25)).toBe(0.0625);
    expect(easeCubicInOut(0.75)).toBe(0.9375);
    expect(easeExpOut(1)).toBe(1);
    expect(easeExpOut(0.5)).toBe(0.96875);
    expect(progress(10, 20)).toBe(0.875);
    expect(progress(-1, 20, easeLinear)).toBe(0);
    expect(progress(21, 20, easeLinear)).toBe(1);
    expect(progress(10, 0)).toBe(1);
  });
  test('cubic Bézier matches independent parameterization, including flat derivatives and overshoot', () => {
    const at = (t: number, a: number, b: number) =>
      3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
    for (const [x1, y1, x2, y2] of [
      [0, 2, 0, 2],
      [1, -1, 0, 2],
      [0.22, 1, 0.36, 1],
      [0, 0, 1, 1],
    ]) {
      const curve = cubicBezier(x1, y1, x2, y2);
      for (const t of [0, 0.000001, 0.01, 0.25, 0.45, 0.5, 0.8, 0.9, 1]) {
        expect(curve(at(t, x1, x2))).toBeCloseTo(at(t, y1, y2), 6);
      }
      expect(curve(-1)).toBe(0);
      expect(curve(2)).toBe(1);
    }
    for (const [x1, y1, x2, y2] of [
      [-1, 0, 0, 0],
      [2, 0, 0, 0],
      [0, 0, -1, 0],
      [0, 0, 2, 0],
      [0, Infinity, 0, 0],
    ] as const) {
      expect(() => cubicBezier(x1, y1, x2, y2)).toThrow(RangeError);
    }
  });
  test('parse CSS ease keywords, curves, time and malformed inputs', () => {
    for (const css of [
      'linear',
      ' ease ',
      'ease-in',
      'ease-out',
      'ease-in-out',
      'CUBIC-BEZIER(0, -0.2, .1, 1e0)',
    ]) {
      expect(parseEasing(css)?.(0)).toBe(0);
      expect(parseEasing(css)?.(1)).toBe(1);
    }
    for (const css of [
      'whatever',
      'cubic-bezier(0,1,0)',
      'cubic-bezier(1%,0,1,1)',
      'cubic-bezier(0,1,9,0)',
      'cubic-bezier(-1,0,0,0)',
      'cubic-bezier(0,1e999,0,0)',
      'cubic-bezier(0,0,0,0',
    ]) {
      expect(parseEasing(css)).toBeUndefined();
    }
    expect(
      ['0.3s', ' 300MS ', '0ms', '-1s', '2e2ms'].map(parseDuration),
    ).toEqual([300, 300, 0, -1000, 200]);
    for (const css of ['', '42', '1px', '1.2.3s', '1.s', 'foo1s', '1e999s'])
      expect(parseDuration(css)).toBeUndefined();
  });
  test('resample and interpolate different list lengths, including enter and exit', () => {
    const a = [
      { x: 0, y: 0 },
      { x: 2, y: 4 },
    ];
    const b = [
      { x: 0, y: 5 },
      { x: 1, y: 3 },
      { x: 4, y: 8 },
    ];
    expect(interpolateNumber(1, 5)(0.5)).toBe(3);
    expect(resamplePoints(a, 3)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 2 },
      { x: 2, y: 4 },
    ]);
    expect(resamplePoints(a, 1)).toEqual([a[0]]);
    expect(resamplePoints([a[1]], 3)).toEqual([a[1], a[1], a[1]]);
    expect(resamplePoints(a, 0)).toEqual([]);
    expect(resamplePoints(a, Infinity)).toEqual([]);
    expect(interpolatePoints(a, b)(0.5)).toEqual([
      { x: 0, y: 2.5 },
      { x: 1, y: 2.5 },
      { x: 3, y: 6 },
    ]);
    expect(interpolatePoints([], b, { baselineY: 50 })(0)).toEqual(
      b.map(({ x }) => ({ x, y: 50 })),
    );
    expect(interpolatePoints(a, [])(1)).toEqual(
      a.map(({ x }) => ({ x, y: 0 })),
    );
    expect(interpolatePoints([], [])(0.5)).toEqual([]);
  });
  test('keys match updates in next order and exits in previous order', () => {
    const prev = [
      { key: 'a', value: 1 },
      { key: 'b', value: 2 },
      { key: 'c', value: 3 },
      { key: 'exit', value: 4 },
    ];
    const next = [
      { key: 'c', value: 'C' },
      { key: 'enter', value: 'E' },
      { key: 'b', value: 'B' },
    ];
    expect(matchByKey(prev, next)).toEqual({
      enter: [next[1]],
      update: [
        { prev: prev[2], next: next[0] },
        { prev: prev[1], next: next[2] },
      ],
      exit: [prev[0], prev[3]],
    });
    expect(matchByKey([], [])).toEqual({ enter: [], update: [], exit: [] });
  });
});
