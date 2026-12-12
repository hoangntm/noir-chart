import { describe, expect, test } from 'vitest';
import {
  createBandScale,
  createHitIndex,
  createPolarModel,
  findNearestPoint,
  isNavKey,
  navigate,
} from '../src/index.js';
import type { HitPoint, NavKey, NavModel } from '../src/index.js';

const p = (
  x: number,
  y: number,
  datumIndex = 0,
  seriesIndex = 0,
): HitPoint => ({ x, y, datumIndex, seriesIndex });
const at = (datumIndex: number, seriesIndex = 0) => ({
  datumIndex,
  seriesIndex,
});
const all = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Escape',
] as const;
const nav = (
  series: readonly (readonly number[])[],
  datumCount = 10,
  orientation: NavModel['orientation'] = 'vertical',
): NavModel => ({
  seriesCount: series.length,
  datumCount,
  orientation,
  isDefined: (s, i) => series[s]?.includes(i) ?? false,
});

describe('hit index edge-case matrix', () => {
  test('empty index in every mode', () => {
    for (const mode of ['x', 'xy', 'radial', 'band'] as const) {
      const index = createHitIndex([], { mode });
      expect(Object.isFrozen(index)).toBe(true);
      expect(index.size).toBe(0);
      expect(index.find(0, 0)).toBeUndefined();
    }
  });
  test('single point and maxDistance, including negative and invalid queries', () => {
    const index = createHitIndex([p(2, 4)], { mode: 'x' });
    expect(index.find(2, 4)).toMatchObject({
      datumIndex: 0,
      point: p(2, 4),
      points: [p(2, 4)],
      distance: 0,
    });
    expect(index.find(2, 7, { maxDistance: 3 })).toMatchObject({ distance: 3 });
    expect(index.find(2, 8, { maxDistance: 3 })).toBeUndefined();
    expect(index.find(2, 4, { maxDistance: -1 })).toBeUndefined();
    expect(index.find(2, 4, { maxDistance: NaN })).toBeUndefined();
    expect(index.find(NaN, 0)).toBeUndefined();
    expect(index.find(1, Infinity)).toBeUndefined();
  });
  test('equal distance in x goes left; series ties go to the lower index', () => {
    const input = [p(9, 2, 3), p(1, 8, 2, 1), p(1, 4, 2), p(1.004, 6, 2, 2)];
    const index = createHitIndex(input, { mode: 'x' });
    expect(index.find(5, 2)?.datumIndex).toBe(2);
    expect(index.find(1, 7)?.points).toEqual([input[2], input[1], input[3]]);
    expect(index.find(1, 7)?.point.seriesIndex).toBe(1);
    expect(index.find(1, 5)?.point.seriesIndex).toBe(0);
  });
  test('negative and mixed-axis coordinates are valid', () => {
    const input = [p(-7, 2, 0, 0), p(-2, -3, 1, 0), p(-2, 5, 1, 1)];
    expect(
      findNearestPoint(input, { x: -3, y: -2 }, { mode: 'x' })?.point,
    ).toEqual(input[1]);
    expect(
      findNearestPoint(input, { x: -2, y: 4 }, { mode: 'x' })?.point,
    ).toEqual(input[2]);
  });
  test('NaN, null, undefined, nonnumeric strings, infinities and log gaps are ignored', () => {
    const bad = [NaN, null, undefined, 'no value', Infinity, -Infinity];
    const points = bad.flatMap((v) => [p(v as number, 0), p(0, v as number)]);
    points.push(p(3, 4, 8));
    const index = createHitIndex(points, { mode: 'xy' });
    expect(index.size).toBe(1);
    expect(index.find(0, 0)).toMatchObject({ datumIndex: 8, distance: 5 });
  });
  test('x mode sorts unsorted and reversed pixels without mutating input', () => {
    const points = [p(9, 2, 0), p(2, 0, 1), p(4, 0, 2)];
    const index = createHitIndex(points, { mode: 'x' });
    const hit = index.find(1, 0);
    expect(index.find(10, 1)?.datumIndex).toBe(0);
    expect(hit?.datumIndex).toBe(1);
    expect(points[0].x).toBe(9);
    if (hit) (hit.point as { x: number }).x = 99;
    expect(index.find(1, 0)?.point.x).toBe(2);
  });
  test('duplicate categories group by key and order points by series', () => {
    const categoryScale = createBandScale({
      domain: ['a', 'a', 'b'],
      range: [0, 100],
    });
    const points = [p(30, 20, 1, 1), p(15, 30, 0), p(16, 40, 1), p(72, 30, 2)];
    const index = createHitIndex(points, { mode: 'band', categoryScale });
    expect(index.find(26, 21)).toMatchObject({
      datumIndex: 1,
      point: points[0],
      points: [points[1], points[2], points[0]],
    });
    expect(index.find(-4, 95, { maxDistance: 3 })).toBeUndefined();
    expect(index.find(-4, 95, { maxDistance: 4 })?.point).toEqual(points[2]);
    expect(index.find(103, 55, { maxDistance: 3 })?.point).toEqual(points[3]);
    expect(index.find(25, 99, { maxDistance: 5 })).toBeUndefined();
    const empty = createBandScale({ domain: [], range: [0, 100] });
    expect(
      createHitIndex(points, { mode: 'band', categoryScale: empty }).find(5, 0),
    ).toBeUndefined();
    const horizontal = createHitIndex([p(6, 25), p(15, 75, 1)], {
      mode: 'band',
      categoryScale,
      orientation: 'horizontal',
    });
    expect(horizontal.find(100, 77)?.datumIndex).toBe(1);
  });
  test('xy distance and both tie breakers', () => {
    const points = [
      p(3, 4, 2, 1),
      p(-3, -4, 3, 0),
      p(0, 5, 1, 0),
      p(5, 0, 3, 2),
    ];
    expect(
      findNearestPoint(points, p(0, 0), { mode: 'xy', maxDistance: 5 })?.point,
    ).toEqual(points[2]);
    expect(
      findNearestPoint(points, p(0, 0), { mode: 'xy', maxDistance: 4 }),
    ).toBeUndefined();
  });
  test('10k points in x and XY, including coincident and near-collinear trees', () => {
    const points = Array.from({ length: 10_000 }, (_, i) =>
      p(i % 100, Math.floor(i / 100), i),
    );
    const tree = createHitIndex(points, { mode: 'xy' });
    const columns = createHitIndex(points, { mode: 'x' });
    expect(tree.size).toBe(10_000);
    expect(tree.find(44.1, 58.9)?.point).toEqual(points[5944]);
    expect(columns.find(44.1, 58.9)?.point).toEqual(points[5944]);
    expect(tree.find(400, 400, { maxDistance: 100 })).toBeUndefined();
    const tight = Array.from({ length: 500 }, (_, i) => p(2 ** -i, 2 ** -i, i));
    expect(
      createHitIndex(tight, { mode: 'xy' }).find(2 ** -499, 2 ** -499)
        ?.datumIndex,
    ).toBe(499);
    expect(
      createHitIndex(
        tight.map((point) => ({ ...point, x: 0, y: 0 })),
        { mode: 'xy' },
      ).find(0, 0)?.datumIndex,
    ).toBe(0);
  });
  test('radial sweep, wrap, angle and radius tests, hover extension, and missing arcs', () => {
    const center = { x: 10, y: 10 };
    const wedge = {
      index: 1,
      defined: true,
      startAngle: -Math.PI / 2,
      endAngle: Math.PI / 2,
      innerRadius: 2,
      outerRadius: 8,
    };
    const arc = {
      ...wedge,
      index: 0,
      startAngle: (3 * Math.PI) / 2,
      endAngle: Math.PI / 2,
      innerRadius: 9,
      outerRadius: 20,
    };
    const index = createHitIndex([p(10, 5, 1), p(10, 24, 0)], {
      mode: 'radial',
      center,
      arcs: [
        wedge,
        arc,
        { ...wedge, index: 2, defined: false },
        { ...wedge, index: 3, endAngle: wedge.startAngle },
        { ...wedge, index: 4, outerRadius: 0 },
        { ...wedge, index: 999, outerRadius: 7 },
      ],
    });
    expect(index.find(10, 5)?.datumIndex).toBe(1);
    expect(index.find(10, -2)?.datumIndex).toBe(1);
    expect(index.find(10, 24)?.datumIndex).toBe(0);
    expect(index.find(10, 10)).toBeUndefined();
    expect(index.find(10, 40)).toBeUndefined();
    expect(index.find(10, 5, { maxDistance: 0 })?.distance).toBe(0);
    expect(index.find(10, 6, { maxDistance: 0 })).toBeUndefined();
    expect(
      createHitIndex([p(0, 0)], { mode: 'radial' }).find(0, 0),
    ).toBeUndefined();
  });
  test.each([1, -1])(
    'donut hit testing respects the padding at each radius (direction %i)',
    (direction) => {
      const input = {
        data: [
          { name: 'one', value: 1 },
          { name: 'two', value: 1 },
        ],
        value: 'value',
        name: 'name',
        kind: 'pie',
        width: 120,
        height: 120,
        innerRadius: 0.5,
        padAngle: 0.2,
        endAngle: direction * 2 * Math.PI,
      } as const;
      const model = createPolarModel(input);
      const find = (radius: number, angle: number) =>
        model.hitIndex.find(
          60 + radius * Math.sin(angle * direction),
          60 - radius * Math.cos(angle * direction),
        );
      expect(find(40, 0)).toBeUndefined();
      expect(find(30, 0.15)).toBeUndefined();
      expect(find(48, 0.15)?.datumIndex).toBe(0);
      expect(find(40, -0.2)?.datumIndex).toBe(1);
      const full = createPolarModel({ ...input, data: input.data.slice(0, 1) });
      expect(full.hitIndex.find(60, 20)?.datumIndex).toBe(0);
    },
  );
  test('padded pie hit testing follows the edge to a collapsed inner apex', () => {
    const model = createPolarModel({
      data: [{ name: 'one', value: 1 }],
      value: 'value',
      name: 'name',
      kind: 'pie',
      width: 216,
      height: 216,
      endAngle: 1,
      padAngle: 0.8,
      innerRadius: 0.3,
    });
    const hit = (radius: number, angle: number) =>
      model.hitIndex.find(
        108 + radius * Math.sin(angle),
        108 - radius * Math.cos(angle),
      );
    expect(hit(35, 0.5)?.datumIndex).toBe(0);
    expect(hit(35, 0.49)?.datumIndex).toBe(0);
    expect(hit(35, 0.45)).toBeUndefined();
    expect(hit(95, 0.45)?.datumIndex).toBe(0);
  });
});

describe('navigate edge-case matrix', () => {
  test('navigation ignores order and rank metadata on caller-supplied models', () => {
    const model = { ...nav([[0, 2]]), order: 'asc', rank: [2, 1, 0] };
    expect(navigate(null, 'Home', model)).toEqual(at(0));
    expect(navigate(at(0), 'ArrowRight', model)).toEqual(at(2));
    expect(navigate(null, 'End', model)).toEqual(at(2));
  });
  test('empty or all-missing points return null for every handled key', () => {
    for (const key of all) {
      expect(isNavKey(key)).toBe(true);
      expect(navigate(null, key, nav([]))).toBeNull();
      expect(navigate(at(4), key, nav([[], []]))).toBeNull();
      expect(navigate(at(4), key, nav([[3]], 0))).toBeNull();
    }
    const state = at(4);
    expect(isNavKey('Tab')).toBe(false);
    expect(navigate(state, 'Tab' as NavKey, nav([[4]]))).toBe(state);
  });
  test('single point stays in place', () => {
    for (const key of all.filter((key) => key !== 'Escape'))
      expect(navigate(at(3), key, nav([[3]]))).toEqual(at(3));
  });
  test('initial keys, gaps, bounds and across series', () => {
    const model = nav([[], [0, 3, 8], [], [1, 5, 9]]);
    for (const key of [
      'ArrowDown',
      'ArrowUp',
      'ArrowRight',
      'Home',
      'PageDown',
    ] as const) {
      expect(navigate(null, key, model)).toEqual(at(0, 1));
    }
    for (const key of ['ArrowLeft', 'End', 'PageUp'] as const)
      expect(navigate(null, key, model)).toEqual(at(8, 1));
    expect(navigate(at(3, 1), 'ArrowRight', model)).toEqual(at(8, 1));
    expect(navigate(at(3, 1), 'ArrowLeft', model)).toEqual(at(0, 1));
    expect(navigate(at(8, 1), 'Home', model)).toEqual(at(0, 1));
    expect(navigate(at(0, 1), 'End', model)).toEqual(at(8, 1));
    expect(navigate(at(3, 1), 'ArrowDown', model)).toEqual(at(1, 3));
    expect(navigate(at(5, 3), 'ArrowUp', model)).toEqual(at(3, 1));
    expect(navigate(at(0, 1), 'ArrowUp', model)).toEqual(at(0, 1));
    expect(navigate(at(9, 3), 'ArrowDown', model)).toEqual(at(9, 3));
    expect(navigate(at(90, 90), 'ArrowLeft', model)).toEqual(at(5, 3));
    expect(navigate(at(-1, -1), 'ArrowLeft', model)).toEqual(at(8, 1));
    expect(navigate(at(3, 1), 'Escape', model)).toBeNull();
  });
  test('page travel targets the jump amount and clamps to the last reachable point', () => {
    const model = nav([[2, 3, 5, 8, 13, 22]], 30);
    expect(navigate(at(3), 'PageDown', model)).toEqual(at(8));
    expect(navigate(at(22), 'PageDown', model)).toEqual(at(22));
    expect(navigate(at(8), 'PageUp', model)).toEqual(at(5));
    expect(navigate(at(3), 'PageUp', model)).toEqual(at(2));
  });
  test('horizontal along and across keys, and both pairs move between polar arcs', () => {
    const model = nav(
      [
        [0, 3],
        [0, 2],
      ],
      4,
      'horizontal',
    );
    expect(navigate(at(0), 'ArrowDown', model)).toEqual(at(3));
    expect(navigate(at(3), 'ArrowUp', model)).toEqual(at(0));
    expect(navigate(at(3), 'ArrowRight', model)).toEqual(at(2, 1));
    expect(navigate(at(2, 1), 'ArrowLeft', model)).toEqual(at(3));
    expect(navigate(null, 'ArrowUp', model)).toEqual(at(3));
    const polar = createPolarModel({
      data: [
        { n: 'a', v: 1 },
        { n: 'skip', v: -1 },
        { n: 'b', v: 2 },
      ],
      name: 'n',
      value: 'v',
      kind: 'pie',
      width: 100,
      height: 100,
    }).navModel;
    expect(navigate(at(0), 'ArrowDown', polar)).toEqual(at(2));
    expect(navigate(at(2), 'ArrowUp', polar)).toEqual(at(0));
    expect(navigate(at(0), 'ArrowRight', polar)).toEqual(at(2));
    expect(navigate(at(2), 'ArrowLeft', polar)).toEqual(at(0));
  });
});
