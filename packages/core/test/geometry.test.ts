import {
  arc as d3Arc,
  curveLinear,
  curveMonotoneX,
  curveStep,
  curveStepAfter,
  curveStepBefore,
  line as d3Line,
  pie as d3Pie,
} from 'd3-shape';
import { describe, expect, test } from 'vitest';
import {
  arcCentroid,
  arcPath,
  areaPath,
  areaTopPath,
  barRects,
  createBandScale,
  createLinearScale,
  createLogScale,
  downsampleLTTB,
  linePath,
  linePathFromPoints,
  lineSegments,
  pieArcs,
  radialBars,
  stackExtent,
  stackSeries,
  symbolForIndex,
  symbolPath,
} from '../src/index.js';
import type {
  ArcOptions,
  BarRectsOptions,
  Curve,
  Point,
} from '../src/index.js';

const tau = 2 * Math.PI;
const point = (x: number, y: number) => ({ x, y });
const x = (p: Point) => p.x;
const y = (p: Point) => p.y;
const line = { x, y };
const area = { x, y1: y, y0: 0 };

function lines(path: string): string {
  let x = '0';
  let y = '0';
  const points: string[] = [];
  path.replace(
    /([MLHV])(-?[\d.]+)(?:,(-?[\d.]+))?/g,
    (_, cmd: string, a: string, b?: string) => {
      if (cmd === 'V') y = a;
      else if (cmd === 'H') x = a;
      else {
        x = a;
        y = b ?? '0';
      }
      const pair = x + ',' + y;
      if (points.at(-1) !== pair) points.push(pair);
      return '';
    },
  );
  return points.join(' ');
}

describe('line and area edge-case matrix', () => {
  test('empty and entirely undefined', () => {
    expect(lineSegments([], line)).toEqual([]);
    expect(linePath([], line)).toBe('');
    expect(areaPath([], area)).toBe('');
    expect(areaTopPath([], area)).toBe('');
    expect(areaPath([point(1, NaN)], area)).toBe('');
    expect(linePathFromPoints([[]])).toBe('');
    expect(
      linePathFromPoints([
        [
          point(NaN, 1),
          point(1, 1),
          point(2, 2),
          point(3, Infinity),
          point(4, 4),
        ],
      ]),
    ).toBe('M1,1L2,2M4,4Z');
  });
  test('single point and zero-width area', () => {
    expect(linePath([point(1, 2)], line)).toBe('M1,2Z');
    expect(areaPath([point(1, 2)], area)).toBe('M1,2L1,0Z');
    expect(areaTopPath([point(1, 2)], area)).toBe('M1,2Z');
  });
  test('equal values form a horizontal line', () =>
    expect(linePath([point(1, 2), point(3, 2)], line)).toBe('M1,2L3,2'));
  test('negative coordinates and precision', () => {
    expect(
      linePath([point(-2.555, -3.555), point(1, -2)], {
        ...line,
        precision: 1,
      }),
    ).toBe('M-2.6,-3.6L1,-2');
    expect(areaPath([point(1, -4), point(2, -2)], { ...area, y0: -3 })).toBe(
      'M1,-4L2,-2L2,-3L1,-3Z',
    );
  });
  test('mixed-sign area uses both bounds in input order', () => {
    const rows = [
      { a: -2, b: -3 },
      { a: 2, b: 3 },
    ];
    const points = stackSeries(rows, ['a', 'b'])[1].points;
    expect(
      areaPath(points, { x: (p) => p.index, y0: (p) => p.y0, y1: (p) => p.y1 }),
    ).toBe('M0,-2L1,5L1,2L0,-5Z');
  });
  test('NaN, null, undefined and manual masks create gaps or are bridged', () => {
    const data = [1, NaN, 2, null, undefined, 3, 4];
    const options = {
      x: (_: unknown, i: number) => i,
      y: (v: number | null | undefined) => v as number,
      defined: (_: unknown, i: number) => i !== 6,
    };
    expect(lineSegments(data, options)).toEqual([
      [{ x: 0, y: 1, index: 0 }],
      [{ x: 2, y: 2, index: 2 }],
      [{ x: 5, y: 3, index: 5 }],
    ]);
    expect(linePath(data, options)).toBe('M0,1ZM2,2ZM5,3Z');
    expect(linePath(data, { ...options, connectNulls: true })).toBe(
      'M0,1L2,2L5,3',
    );
    const bands = {
      x: options.x,
      y1: options.y,
      y0: (_: unknown, i: number) => (i === 2 ? NaN : 0),
      defined: options.defined,
    };
    expect(areaPath(data, bands)).toBe('M0,1L0,0ZM5,3L5,0Z');
    expect(areaPath(data, { ...bands, connectNulls: true })).toBe(
      'M0,1L5,3L5,0L0,0Z',
    );
    expect(areaTopPath(data, bands)).toBe('M0,1ZM2,2ZM5,3Z');
  });
  test.each([
    ['step-before', 'M0,4V7H3L3,5H0V2Z'],
    ['step-after', 'M0,4H3V7L3,5V2H0Z'],
  ] as const)(
    'area %s aligns the steps on its parallel edges',
    (curve, expected) => {
      expect(
        areaPath([point(0, 4), point(3, 7)], {
          ...area,
          curve,
          y0: (p) => p.y - 2,
        }),
      ).toBe(expected);
    },
  );
  test('area top stroke matches a line when the baseline is missing', () => {
    const data = [point(0, 4), point(1, 5), point(2, 6)];
    const options = { ...area, y0: (p: Point) => (p.x === 1 ? NaN : 0) };
    expect(areaPath(data, options)).toBe('M0,4L0,0ZM2,6L2,0Z');
    expect(areaTopPath(data, options)).toBe(linePath(data, line));
  });
  test('infinities and non-numeric strings are undefined', () => {
    const raw = [Infinity, 'invalid', -Infinity, '2', 3];
    const opts = {
      x: (_: unknown, i: number) => i,
      y: (v: unknown) => v as number,
    };
    expect(linePath(raw, opts)).toBe('M3,2L4,3');
    expect(areaPath(raw, { x: opts.x, y1: opts.y, y0: 1 })).toBe(
      'M3,2L4,3L4,1L3,1Z',
    );
  });
  test('log mapping leaves gaps', () => {
    const log = createLogScale({ domain: [1, 100], range: [0, 2] });
    expect(linePath([1, 0, 100], { x: (_, i) => i, y: log.map })).toBe(
      'M0,0ZM2,2Z',
    );
    expect(areaPath([1, -1, 100], { x: (_, i) => i, y1: log.map, y0: 0 })).toBe(
      'M0,0L0,0ZM2,2L2,0Z',
    );
  });
  test('zero-width ranges preserve degenerate paths', () => {
    const scale = createLinearScale({ domain: [0, 10], range: [5, 5] });
    expect(linePath([1, 2], { x: scale.map, y: scale.map })).toBe('M5,5L5,5');
    expect(areaPath([1, 2], { x: scale.map, y1: scale.map, y0: 5 })).toBe(
      'M5,5L5,5L5,5L5,5Z',
    );
  });
  test('10k coordinates are drawn in input order', () => {
    const data = Array.from({ length: 10_000 }, (_, i) => point(i, 2 * i));
    const path = linePath(data, line);
    expect(path).toMatch(/^M0,0L1,2/);
    expect(path.endsWith('L9999,19998')).toBe(true);
    expect(path.match(/L/g)).toHaveLength(9999);
  });
  test('unsorted and reversed x preserve order and fall back from monotone', () => {
    const data = [point(3, 1), point(1, 2), point(2, 0)];
    expect(linePath(data, { ...line, curve: 'monotone' })).toBe('M3,1L1,2L2,0');
    expect(linePathFromPoints([data.toReversed()], 'monotone')).toBe(
      'M2,0L1,2L3,1',
    );
    expect(areaPath(data, { ...area, curve: 'monotone' })).toBe(
      'M3,1L1,2L2,0L2,0L1,0L3,0Z',
    );
  });
  test('monotone two-point, equal x, and backwards baseline', () => {
    expect(linePathFromPoints([[point(0, 1), point(1, 2)]], 'monotone')).toBe(
      'M0,1L1,2',
    );
    expect(
      linePathFromPoints([[point(0, 1), point(0, 2), point(1, 3)]], 'monotone'),
    ).toBe('M0,1C0,1,0,2,0,2C0.33,2,0.67,2.5,1,3');
    const data = [point(0, 2), point(1, 4), point(2, 6)];
    expect(
      areaPath(data, { ...area, y0: (p) => p.y / 2, curve: 'monotone' }),
    ).toContain('L2,3C1.67,2.67,1.33,2.33,1,2C');
  });
  test('extreme finite coordinates still produce valid SVG', () => {
    const max = Number.MAX_VALUE;
    const path = linePath(
      [point(-max, 1), point(max / 2, 2), point(max, max)],
      { ...line, curve: 'monotone' },
    );
    expect(path).toMatch(/^M-1000000,1L1000000,2/);
    expect(path).not.toMatch(/NaN|Infinity|[eE]/);
  });
  test.each([
    ['linear', curveLinear],
    ['monotone', curveMonotoneX],
    ['step', curveStep],
    ['step-before', curveStepBefore],
    ['step-after', curveStepAfter],
  ] as const)(
    'matches d3 geometry for %s after SVG serialization',
    (curve: Curve, factory) => {
      const data = [
        point(0, 1.2),
        point(2, 8),
        point(4, -3.33),
        point(8, 2.05),
      ];
      const reference =
        d3Line<Point>().x(x).y(y).curve(factory).digits(2)(data) ?? '';
      const actual = linePath(data, { ...line, curve });
      if (curve.startsWith('step'))
        expect(lines(actual)).toBe(lines(reference));
      else expect(actual).toBe(reference);
    },
  );
});

describe('LTTB', () => {
  const data = [
    point(0, 0),
    point(1, 1),
    point(2, 12),
    point(3, 3),
    point(4, 4),
  ];
  test('retains endpoints and peaks', () => {
    expect(downsampleLTTB(data, 3)).toEqual([0, 2, 4]);
    expect(downsampleLTTB(data, 4)).toEqual([0, 1, 2, 4]);
    expect(downsampleLTTB(data, 2)).toEqual([0, 1, 2, 3, 4]);
    expect(downsampleLTTB(data, 5)).toEqual([0, 1, 2, 3, 4]);
  });
  test('never selects missing points or crosses gaps', () => {
    const withGap = [...data, point(NaN, 4), ...data, point(5, Infinity)];
    expect(downsampleLTTB(withGap, 6)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(downsampleLTTB(withGap, 1)).toEqual([0, 1, 2, 3, 4, 6, 7, 8, 9, 10]);
    expect(downsampleLTTB([], 10)).toEqual([]);
  });
});

describe('stackSeries edge-case matrix', () => {
  test('empty data or keys', () => {
    expect(stackSeries([], ['a', 'b'])).toEqual([
      { key: 'a', order: 0, points: [] },
      { key: 'b', order: 1, points: [] },
    ]);
    expect(stackSeries([{}], [])).toEqual([]);
    expect(stackExtent([])).toEqual([0, 0]);
  });
  test('single row and equal values', () => {
    const one = stackSeries([{ a: 2 }], ['a']);
    expect(one[0].points).toEqual([
      { index: 0, value: 2, y0: 0, y1: 2, defined: true },
    ]);
    expect(
      stackSeries([{ a: 2 }, { a: 2 }], ['a'])[0].points.map((p) => p.y1),
    ).toEqual([2, 2]);
  });
  test('negative values stack downward', () => {
    expect(
      stackSeries([{ a: -2, b: -4 }], ['a', 'b'])[1].points[0],
    ).toMatchObject({ y0: -6, y1: -2 });
  });
  test('mixed signs in diverging and expand mode, with reversed order', () => {
    const data = [
      { a: 2, b: -3, c: 5, d: 0 },
      { a: 0, b: 0, c: 0, d: 0 },
    ];
    const stacked = stackSeries(data, ['a', 'b', 'c', 'd']);
    expect(stackExtent(stacked)).toEqual([-3, 7]);
    expect(stacked[3].points[0]).toMatchObject({ y0: 7, y1: 7, defined: true });
    const reverse = stackSeries(data, ['a', 'b', 'c', 'd'], {
      order: 'reverse',
      offset: 'expand',
    });
    expect(stackExtent(reverse)).toEqual([-0.3, 0.7]);
    expect(reverse[0]).toMatchObject({
      key: 'a',
      order: 3,
      points: [
        { y0: 0.5, y1: 0.7 },
        { y0: 0, y1: 0 },
      ],
    });
  });
  test.each([NaN, null, undefined, Infinity, -Infinity, 'no value'])(
    'missing %s contributes 0',
    (bad) => {
      const stacked = stackSeries([{ a: 2, b: bad }], ['a', 'b']);
      expect(stacked[1].points[0]).toEqual({
        index: 0,
        value: null,
        y0: 2,
        y1: 2,
        defined: false,
      });
      expect(stackExtent([stacked[1]])).toEqual([0, 0]);
    },
  );
  test('10k rows and duplicate categories remain separate', () => {
    const data = Array.from({ length: 10_000 }, (_, i) => ({
      key: 'same',
      a: i,
      b: -i,
    }));
    const stacked = stackSeries(data, ['a', 'b'], {
      value: (row, key) => (key === 'a' ? row.a : row.b),
    });
    expect(stacked[0].points).toHaveLength(10_000);
    expect(stackExtent(stacked)).toEqual([-9999, 9999]);
    expect(stacked[1].points[12]).toMatchObject({ index: 12, y0: -12, y1: 0 });
  });
  test('expand avoids overflowing normalization with large inputs', () => {
    const data = [{ a: Number.MAX_VALUE, b: Number.MAX_VALUE }];
    expect(
      stackExtent(stackSeries(data, ['a', 'b'], { offset: 'expand' })),
    ).toEqual([0, 1]);
    expect(stackExtent(stackSeries(data, ['a', 'b']))).toEqual([
      0,
      Number.MAX_VALUE,
    ]);
  });
});

interface BarRow {
  cat: string;
  a: unknown;
  b?: number;
  c?: number;
  d?: number;
}
const cat = createBandScale({
  domain: ['a'],
  range: [0, 40],
  paddingInner: 0,
  paddingOuter: 0,
});
const values = createLinearScale({ domain: [-10, 10], range: [100, 0] });
const a = { key: 'a', value: (r: BarRow) => r.a as number };
const b = { key: 'b', value: (r: BarRow) => r.b };
const c = { key: 'c', value: (r: BarRow) => r.c };
const d = { key: 'd', value: (r: BarRow) => r.d };
const bars: BarRectsOptions<BarRow> = {
  category: (r) => r.cat,
  categoryScale: cat,
  valueScale: values,
  series: [a],
};

describe('barRects edge-case matrix', () => {
  test('empty data and no visible series', () => {
    expect(barRects([], bars)).toEqual([]);
    expect(barRects([{ cat: 'a', a: 10 }], { ...bars, series: [] })).toEqual(
      [],
    );
  });
  test('single bar or group centered in the band', () => {
    expect(
      barRects([{ cat: 'a', a: 5 }], { ...bars, maxBarSize: 10 })[0],
    ).toMatchObject({ x: 15, y: 25, width: 10, height: 25 });
    expect(
      barRects([{ cat: 'a', a: 5, b: 5 }], {
        ...bars,
        series: [a, b],
        groupPadding: 0,
        maxBarSize: 6,
      }).map((r) => r.x),
    ).toEqual([7, 27]);
  });
  test('equal bars and duplicate categories overlap, preserving input indices', () => {
    const rects = barRects(
      [
        { cat: 'a', a: 5 },
        { cat: 'a', a: 5 },
      ],
      bars,
    );
    expect(rects[0]).toEqual({ ...rects[1], datumIndex: 0 });
    expect(rects[1].datumIndex).toBe(1);
  });
  test('negative values round bottom or left value ends', () => {
    const row = { cat: 'a', a: -8 };
    expect(barRects([row], { ...bars, radius: 80 })[0]).toMatchObject({
      x: 0,
      y: 50,
      width: 40,
      height: 40,
      d: 'M0,50L0,70A20,20,0,0,0,20,90L20,90A20,20,0,0,0,40,70L40,50Z',
    });
    const valueScale = createLinearScale({
      domain: [-10, 10],
      range: [0, 100],
    });
    expect(
      barRects([row], {
        ...bars,
        orientation: 'horizontal',
        valueScale,
        radius: 3,
      })[0],
    ).toMatchObject({ x: 10, y: 0, width: 40, height: 40 });
    expect(
      barRects([{ ...row, a: 8 }], {
        ...bars,
        orientation: 'horizontal',
        valueScale,
        radius: 3,
      })[0].d,
    ).toContain('A3,3,0,0,1,90,3');
  });
  test('mixed stacks round only the outer segments and keep raw values in expand mode', () => {
    const row = { cat: 'a', a: 2, b: -2, c: 3, d: -3 };
    const rects = barRects([row], {
      ...bars,
      mode: 'stacked',
      series: [a, b, c, d],
      radius: 4,
    });
    expect(rects.map((r) => [r.key, r.y, r.height, !!r.d])).toEqual([
      ['a', 40, 10, false],
      ['b', 50, 10, false],
      ['c', 25, 15, true],
      ['d', 60, 15, true],
    ]);
    expect(
      barRects([row], {
        ...bars,
        mode: 'expand',
        series: [a, b],
        radius: 2,
      }).map((r) => [r.value, r.height]),
    ).toEqual([
      [2, 2.5],
      [-2, 2.5],
    ]);
  });
  test.each([
    [
      'stacked',
      'horizontal',
      [
        [30, 6],
        [36, 12],
        [24, 6],
        [12, 12],
      ],
    ],
    [
      'stacked',
      'vertical',
      [
        [24, 6],
        [12, 12],
        [30, 6],
        [36, 12],
      ],
    ],
    [
      'expand',
      'horizontal',
      [
        [30, 1],
        [31, 2],
        [29, 1],
        [27, 2],
      ],
    ],
    [
      'expand',
      'vertical',
      [
        [29, 1],
        [27, 2],
        [30, 1],
        [31, 2],
      ],
    ],
  ] as const)(
    '%s %s bars preserve both cumulative edges with a nonzero baseline',
    (mode, orientation, spans) => {
      const horizontal = orientation === 'horizontal';
      const rects = barRects(
        [
          { cat: 'a', a: 2, b: 4 },
          { cat: 'a', a: -2, b: -4 },
        ],
        {
          ...bars,
          series: [a, b],
          mode,
          orientation,
          baseline: 5,
          valueScale: createLinearScale({
            domain: [-10, 10],
            range: horizontal ? [0, 60] : [60, 0],
          }),
        },
      );
      expect(rects.every((r) => r.defined)).toBe(true);
      expect(rects.map((r) => r.value)).toEqual([2, 4, -2, -4]);
      expect(
        rects.map((r) => (horizontal ? [r.x, r.width] : [r.y, r.height])),
      ).toEqual(spans);
    },
  );
  test.each([
    ['stacked', 'horizontal'],
    ['stacked', 'vertical'],
    ['expand', 'horizontal'],
    ['expand', 'vertical'],
  ] as const)(
    '%s %s bars clamp the zero stack edge when the linear domain excludes zero',
    (mode, orientation) => {
      const horizontal = orientation === 'horizontal';
      const expand = mode === 'expand';
      const total = expand ? 1 : 20;
      const tail = expand ? 50 : 30;
      for (const sign of [1, -1]) {
        const domain: [number, number] =
          sign > 0 ? [total / 2, total] : [-total, -total / 2];
        const forward = sign > 0 === horizontal;
        const valueScale = createLinearScale({
          domain,
          range: horizontal ? [0, 100] : [100, 0],
        });
        const row = {
          cat: 'a',
          a: sign * (expand ? 3 : 15),
          b: sign * (expand ? 1 : 3),
          c: 0,
        };
        for (const baseline of [undefined, sign * total]) {
          const rects = barRects([row], {
            ...bars,
            mode,
            orientation,
            baseline,
            valueScale,
            series: [c, a, b],
          });
          expect(
            rects.map((r) => (horizontal ? [r.x, r.width] : [r.y, r.height])),
          ).toEqual([
            [forward ? 0 : 100, 0],
            [forward ? 0 : 50, 50],
            [forward ? 50 : 50 - tail, tail],
          ]);
        }
      }
    },
  );
  test.each([NaN, null, undefined, Infinity, -Infinity, 'invalid'])(
    'undefined %s has zero size at the baseline',
    (value) => {
      expect(barRects([{ cat: 'a', a: value }], bars)[0]).toMatchObject({
        value: null,
        defined: false,
        y: 50,
        width: 0,
        height: 0,
      });
    },
  );
  test('log bars skip nonpositive values and clamp baseline', () => {
    const valueScale = createLogScale({ domain: [1, 100], range: [100, 0] });
    const result = barRects(
      [
        { cat: 'a', a: 0 },
        { cat: 'a', a: -2 },
        { cat: 'a', a: 10 },
      ],
      { ...bars, valueScale },
    );
    expect(result.map((r) => [r.value, r.defined, r.y, r.height])).toEqual([
      [0, false, 100, 0],
      [-2, false, 100, 0],
      [10, true, 50, 50],
    ]);
    expect(
      barRects([{ cat: 'a', a: 10 }], {
        ...bars,
        valueScale,
        baseline: 200,
      })[0],
    ).toMatchObject({ y: 0, height: 50 });
    expect(
      barRects([{ cat: 'a', a: 100, b: 10 }], {
        ...bars,
        series: [b, a],
        mode: 'stacked',
        valueScale,
      })[1].height,
    ).toBeGreaterThan(50);
  });
  test('log expand skips an underflowed segment and uses the baseline for the next segment', () => {
    const rects = barRects([{ cat: 'a', a: 1e-170, b: 1e170 }], {
      ...bars,
      mode: 'expand',
      series: [a, b],
      baseline: 0.1,
      valueScale: createLogScale({ domain: [0.01, 1], range: [100, 0] }),
    });
    expect(rects).toMatchObject([
      { value: 1e-170, defined: false, y: 50, width: 0, height: 0 },
      { value: 1e170, defined: true, y: 0, width: 40, height: 50 },
    ]);
  });
  test('0×0 ranges, unknown categories and zero lengths', () => {
    const categoryScale = createBandScale({ domain: ['a'], range: [3, 3] });
    const valueScale = createLinearScale({ domain: [-1, 1], range: [4, 4] });
    expect(
      barRects([{ cat: 'a', a: 1 }], {
        ...bars,
        categoryScale,
        valueScale,
        radius: 10,
      })[0],
    ).toMatchObject({ x: 3, y: 4, width: 0, height: 0 });
    expect(barRects([{ cat: 'unknown', a: 1 }], bars)[0]).toMatchObject({
      defined: false,
      width: 0,
      height: 0,
    });
    expect(
      barRects([{ cat: 'a', a: 0 }], { ...bars, radius: 1 })[0].d,
    ).toBeUndefined();
  });
  test('reversed scales keep rectangles normalized', () => {
    const categoryScale = createBandScale({
      domain: ['a', 'b'],
      range: [100, 0],
    });
    const valueScale = createLinearScale({
      domain: [10, -10],
      range: [100, 0],
    });
    const rects = barRects(
      [
        { cat: 'a', a: 5 },
        { cat: 'b', a: -5 },
      ],
      { ...bars, categoryScale, valueScale },
    );
    expect(rects.map((r) => [r.x, r.y, r.width, r.height])).toEqual([
      [55, 50, 40, 25],
      [5, 25, 40, 25],
    ]);
  });
  test('10k rows return one rect for each datum and series', () => {
    const data = Array.from({ length: 10_000 }, (_, i) => ({
      cat: 'a',
      a: i % 10,
      b: i % 3,
    }));
    const rects = barRects(data, { ...bars, series: [a, b] });
    expect(rects).toHaveLength(20_000);
    expect(rects.at(-1)).toMatchObject({ datumIndex: 9999, seriesIndex: 1 });
  });
});

const polar = { value: (v: unknown) => v as number, outerRadius: 40 };
const ring = { ...polar, innerRadius: 15 };

describe('polar edge-case matrix and D3 geometry oracle', () => {
  test('empty data', () => {
    expect(pieArcs([], polar)).toEqual([]);
    expect(radialBars([], ring)).toEqual([]);
  });
  test('a single pie value forms a circle or donut, ignoring padding and rounding', () => {
    expect(pieArcs([2], { ...polar, padAngle: 2, cornerRadius: 5 })[0].d).toBe(
      'M0,-40A40,40,0,0,1,0,40A40,40,0,0,1,0,-40Z',
    );
    const d = pieArcs([2], { ...polar, innerRadius: 20 })[0].d;
    expect(d).toContain('ZM0,-20A20,20,0,0,0,0,20A20,20,0,0,0,0,-20Z');
    expect(radialBars([2], ring)[0]).toMatchObject({
      fraction: 1,
      innerRadius: 15,
      outerRadius: 40,
    });
  });
  test('equal values produce equal slices with stable keys', () => {
    const arcs = pieArcs([2, 2], { ...polar, key: () => 'same' });
    expect(arcs.map((a) => [a.key, a.index, a.fraction])).toEqual([
      ['same', 0, 0.5],
      ['same', 1, 0.5],
    ]);
  });
  test('negative, zero, non-finite and non-numeric raw values', () => {
    const data = [-3, 0, NaN, null, undefined, Infinity, -Infinity, 'bad'];
    const pie = pieArcs(data, { ...polar, startAngle: 1 });
    const radial = radialBars(data, { ...ring, ringGap: 0 });
    expect(pie.map((p) => p.value)).toEqual([
      -3,
      0,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(
      pie.every(
        (p) => !p.defined && !p.d && p.startAngle === 1 && p.endAngle === 1,
      ),
    ).toBe(true);
    expect(radial.every((p) => p.fraction === 0 && !p.d && !!p.trackD)).toBe(
      true,
    );
    expect(radial.map((p) => p.defined)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });
  test('zero size and too many radial rings', () => {
    expect(
      arcPath({ startAngle: 0, endAngle: tau, innerRadius: 0, outerRadius: 0 }),
    ).toBe('');
    expect(
      arcPath({ startAngle: 0, endAngle: 0, innerRadius: 0, outerRadius: 10 }),
    ).toBe('');
    expect(
      arcPath({
        startAngle: 0,
        endAngle: NaN,
        innerRadius: 0,
        outerRadius: 10,
      }),
    ).toBe('');
    expect(
      arcPath({
        startAngle: 0,
        endAngle: tau,
        innerRadius: 0,
        outerRadius: Infinity,
      }),
    ).toBe('');
    expect(
      radialBars([1, 2, 3], { ...ring, ringGap: 20 }).map((a) => [
        a.d,
        a.trackD,
      ]),
    ).toEqual([
      ['', ''],
      ['', ''],
      ['', ''],
    ]);
    expect(radialBars([10], { ...ring, max: 0 })[0]).toMatchObject({
      fraction: 0,
      overflow: true,
    });
  });
  test('counter-clockwise sectors, swapped radii, and centroid precision', () => {
    expect(
      arcPath({
        startAngle: 0,
        endAngle: -Math.PI / 2,
        innerRadius: 40,
        outerRadius: 20,
      }),
    ).toBe('M0,-40A40,40,0,0,0,-40,0L-20,0A20,20,0,0,1,0,-20Z');
    expect(
      pieArcs([1, 2], {
        ...polar,
        startAngle: 0,
        endAngle: -Math.PI,
        padAngle: 0.2,
      })[1].endAngle,
    ).toBeCloseTo(-Math.PI);
    expect(
      arcCentroid({
        startAngle: 0,
        endAngle: Math.PI / 2,
        innerRadius: 20,
        outerRadius: 40,
      }),
    ).toEqual({ x: 21.21, y: -21.21 });
  });
  test('radial overflow, gap, custom angles and custom keys', () => {
    const bars = radialBars([3, 12], {
      ...ring,
      max: 10,
      startAngle: 1,
      endAngle: 5,
      key: (_, index) => 'r' + index,
    });
    expect(bars[0]).toMatchObject({
      key: 'r0',
      fraction: 0.3,
      startAngle: 1,
      endAngle: 2.2,
      overflow: false,
      outerRadius: 40,
      innerRadius: 29.5,
    });
    expect(bars[1]).toMatchObject({
      key: 'r1',
      fraction: 1,
      overflow: true,
      outerRadius: 25.5,
      innerRadius: 15,
    });
    expect(bars[1].d).toBe(bars[1].trackD);
    expect(bars[0].d).not.toBe(bars[0].trackD);
  });
  test('pie sorts by value while preserving rows and does not pad missing values', () => {
    const values = [4, 1, 3, 2];
    const config = {
      ...polar,
      padAngle: 0.1,
      startAngle: 0.5,
      endAngle: 5,
      sort: 'asc' as const,
    };
    const ref = d3Pie<number>()
      .padAngle(0.1)
      .startAngle(0.5)
      .endAngle(5)
      .sortValues((a, b) => a - b)(values);
    const arcs = pieArcs(values, config);
    for (const arc of arcs) {
      expect(arc.startAngle).toBeCloseTo(ref[arc.index].startAngle, 10);
      expect(arc.endAngle).toBeCloseTo(ref[arc.index].endAngle, 10);
    }
    const invalid = pieArcs([4, null, 3, -2], { ...config, sort: 'desc' });
    expect(invalid[1].startAngle).toBe(invalid[1].endAngle);
    expect(invalid[1].padAngle).toBe(0);
    expect(
      pieArcs([Number.MAX_VALUE, Number.MAX_VALUE], polar).map(
        (p) => p.fraction,
      ),
    ).toEqual([0.5, 0.5]);
  });
  test.each([
    {
      innerRadius: 20,
      outerRadius: 40,
      startAngle: 0.3,
      endAngle: 2.2,
      cornerRadius: 5,
      padAngle: 0.12,
    },
    {
      innerRadius: 0,
      outerRadius: 35,
      startAngle: -0.7,
      endAngle: 1.4,
      cornerRadius: 4,
    },
    {
      innerRadius: 12,
      outerRadius: 30,
      startAngle: 2.9,
      endAngle: -0.5,
      cornerRadius: 3,
      padAngle: 0.2,
      padRadius: 15,
    },
    {
      innerRadius: 8,
      outerRadius: 40,
      startAngle: 0,
      endAngle: 3.7,
      cornerRadius: 0,
    },
  ])(
    'corner and pad endpoints match d3 within 0.01 pixels for %j',
    (options: ArcOptions) => {
      const ref = d3Arc<ArcOptions>()
        .innerRadius((d) => d.innerRadius)
        .outerRadius((d) => d.outerRadius)
        .startAngle((d) => d.startAngle)
        .endAngle((d) => d.endAngle)
        .padAngle(options.padAngle ?? 0)
        .cornerRadius(options.cornerRadius ?? 0)
        .digits(6);
      if (options.padRadius !== undefined) ref.padRadius(options.padRadius);
      const a = arcPath(options);
      const b = ref(options) ?? '';
      expect(a.match(/[A-Z]/g)).toEqual(b.match(/[A-Z]/g));
      const actual = a.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      const expected = b.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      expect(actual).toHaveLength(expected.length);
      for (let i = 0; i < actual.length; i++)
        expect(Math.abs(actual[i] - expected[i])).toBeLessThanOrEqual(0.01);
    },
  );
  test('large rounded corner sweeps match d3 on a sector over half a turn', () => {
    const options = {
      innerRadius: 0,
      outerRadius: 40,
      startAngle: 0.3,
      endAngle: 4,
      cornerRadius: 25,
      precision: 6,
    };
    const ref = d3Arc<ArcOptions>()
      .innerRadius(0)
      .outerRadius(40)
      .startAngle(0.3)
      .endAngle(4)
      .cornerRadius(25)
      .digits(6)(options);
    expect(arcPath(options)).toBe(ref);
    expect(arcPath(options).match(/A20,20,0,1,1/g)).toHaveLength(2);
  });
  test('padding collapse and tight rounded corners produce valid paths', () => {
    const options = {
      innerRadius: 18,
      outerRadius: 40,
      startAngle: 0,
      endAngle: 0.2,
      cornerRadius: 11,
    };
    expect(arcPath(options)).toMatch(/^M.*A.*L.*A.*Z$/);
    expect(arcPath({ ...options, padAngle: 0.19 })).toMatch(/^M.*L.*Z$/);
    expect(arcPath({ ...options, padAngle: 1 })).not.toMatch(/A|NaN|Infinity/);
    expect(
      arcPath({
        ...options,
        outerRadius: 41,
        innerRadius: 40,
        cornerRadius: 2,
      }),
    ).not.toContain('NaN');
  });
});

describe('scatter symbols', () => {
  test('index cycles through four symbols', () => {
    expect([0, 1, 2, 3, 4, -1, NaN].map(symbolForIndex)).toEqual([
      'circle',
      'square',
      'diamond',
      'triangle',
      'circle',
      'triangle',
      'circle',
    ]);
  });
  test('equal-area geometry and invalid radii', () => {
    expect(symbolPath('circle', 2)).toBe('M0,-2A2,2,0,0,1,0,2A2,2,0,0,1,0,-2Z');
    expect(symbolPath('square', 2)).toBe('M-1.77,-1.77H1.77V1.77H-1.77Z');
    expect(symbolPath('diamond', 2)).toBe('M0,-2.51L2.51,0L0,2.51L-2.51,0Z');
    expect(symbolPath('triangle', 2)).toBe('M0,-3.11L2.69,1.56H-2.69Z');
    for (const radius of [0, -1, NaN, Infinity])
      expect(symbolPath('circle', radius)).toBe('');
  });
});
