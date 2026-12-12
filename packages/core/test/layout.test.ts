import { describe, expect, test } from 'vitest';
import {
  announcePoint,
  createChartModel,
  createPolarModel,
  dataTableModel,
  describeChart,
  estimateTextWidth,
  navigate,
  placeTooltip,
} from '../src/index.js';
import type { ChartModelInput, PolarModelInput, XValue } from '../src/index.js';

interface Row {
  x: XValue | null;
  a?: number | string | null;
  b?: number | null;
  c?: number;
}
const base = {
  x: 'x',
  width: 240,
  height: 160,
  mark: 'line',
  series: [{ key: 'a', label: 'Alpha' }],
} as const;
function chart(
  data: readonly Row[],
  options: Partial<ChartModelInput<Row>> = {},
) {
  return createChartModel<Row>({ ...base, data, ...options });
}
const focus = (datumIndex: number, seriesIndex = 0) => ({
  datumIndex,
  seriesIndex,
});

describe('Cartesian edge-case matrix', () => {
  test('empty rows retain numeric default axes, table headers and no focus target', () => {
    const model = chart([], { xScale: 'linear' });
    expect(model.status).toBe('empty');
    expect(model.visibleSeries).toHaveLength(1);
    expect(model.xScale.domain).toEqual([0, 1]);
    expect(model.yScale.domain).toEqual([0, 1]);
    expect(model.xTicks.map((tick) => tick.value)).toEqual([
      0, 0.2, 0.4, 0.6, 0.8, 1,
    ]);
    expect(model.yTicks.length).toBeGreaterThan(1);
    expect(describeChart({ kind: 'line', model, title: 'Empty' })).toBe(
      'Empty. Line chart, no data.',
    );
    expect(
      dataTableModel({ model }).columns.map((entry) => entry.label),
    ).toEqual(['X', 'Alpha']);
    expect(dataTableModel({ model }).rows).toEqual([]);
    expect(model.hitIndex.find(1, 2)).toBeUndefined();
    expect(navigate(null, 'Home', model.navModel)).toBeNull();
  });
  test('one category uses a midpoint and remains defined', () => {
    const model = chart([{ x: 'Jan', a: 5 }]);
    expect(model.categoryScale.type).toBe('point');
    expect(model.series[0].points[0]).toMatchObject({
      x: model.plot.x + model.plot.width / 2,
      defined: true,
    });
    expect(model.yScale.domain[0]).toBeLessThan(5);
    expect(model.yScale.domain[1]).toBeGreaterThan(5);
  });
  test('equal values are a flat trend', () => {
    const model = chart([
      { x: 0, a: 5 },
      { x: 1, a: 5 },
      { x: 2, a: 5 },
    ]);
    expect(model.series[0].stats).toEqual({
      min: 5,
      max: 5,
      minIndex: 0,
      maxIndex: 0,
      first: 5,
      last: 5,
      trend: 'flat',
    });
    expect(model.series[0].points[0].y).toBe(model.series[0].points[2].y);
  });
  test('negative bar/area values include zero by default', () => {
    const rows = [
      { x: 'A', a: -5 },
      { x: 'B', a: -2 },
    ];
    const area = chart(rows, { mark: 'area', yNice: false });
    const bar = chart(rows, { mark: 'bar', xScale: 'linear', yNice: false });
    expect(area.valueScale.domain).toEqual([-5, 0]);
    expect(area.series[0].points[0].y0).toBe(area.plot.y);
    expect(bar.valueScale.domain).toEqual([-5, 0]);
    expect(bar.categoryScale.type).toBe('band');
    expect(
      chart(rows, { mark: 'area', yNice: false, yIncludeZero: false })
        .valueScale.domain,
    ).toEqual([-5, -2]);
    expect(chart(rows, { yNice: false }).valueScale.domain).toEqual([-5, -2]);
  });
  test('mixed signs in expand mode use the full signed domain and keep raw values', () => {
    const model = chart(
      [
        { x: 'Jan', a: 3, b: -1 },
        { x: 'Feb', a: -5, b: 5 },
      ],
      {
        mark: 'area',
        stack: 'expand',
        series: [{ key: 'a' }, { key: 'b' }],
      },
    );
    expect(model.valueScale.domain).toEqual([-1, 1]);
    expect(model.series[0].points[0]).toMatchObject({
      value: 3,
      defined: true,
    });
    expect(model.series[1].points[0].y0).toBe(model.series[0].points[0].y0);
    expect(model.yTicks[0].label).toContain('%');
    expect(dataTableModel({ model }).columns.at(-1)?.key).toBe('total');
    expect(model.stacked?.[0].points[0]).toMatchObject({ y0: 0, y1: 0.75 });
    expect(
      chart([{ x: 1, a: 2 }], { stack: 'expand' }).valueScale.domain,
    ).toEqual([0, 1]);
  });
  test('mixed-sign stack hits and navigates both sides of the baseline', () => {
    const model = chart(
      [
        { x: 'Jan', a: 3, b: -1 },
        { x: 'Feb', a: -5, b: 5 },
      ],
      {
        mark: 'area',
        stack: 'expand',
        series: [{ key: 'a' }, { key: 'b' }],
      },
    );
    const [a, b] = model.visibleSeries;
    for (const [seriesIndex, series] of [a, b].entries()) {
      for (const { x, y, datumIndex } of series.points) {
        expect(model.hitIndex.find(x, y)?.point).toMatchObject(
          focus(datumIndex, seriesIndex),
        );
      }
    }
    expect(a.points[0].y).toBeLessThan(b.points[0].y);
    expect(a.points[1].y).toBeGreaterThan(b.points[1].y);
    const first = navigate(null, 'Home', model.navModel);
    const along = navigate(first, 'ArrowRight', model.navModel);
    expect(first).toEqual(focus(0));
    expect(navigate(first, 'ArrowDown', model.navModel)).toEqual(focus(0, 1));
    expect(along).toEqual(focus(1));
    expect(navigate(along, 'ArrowDown', model.navModel)).toEqual(focus(1, 1));
  });
  test('expand stacks use axis percentages and raw units in data labels', () => {
    const rows = [{ x: 'Jan', a: 3, b: 1 }];
    const options = {
      mark: 'bar',
      stack: 'expand',
      series: [{ key: 'a' }, { key: 'b' }],
    } as const;
    const model = chart(rows, options);
    expect(model.yTicks.at(-1)?.label).toMatch(/^100(?:\.0)?%$/);
    expect(describeChart({ kind: 'bar', model })).toContain(
      'Y axis: ' +
        model.yTicks[0].label +
        ' to ' +
        model.yTicks.at(-1)?.label +
        '.',
    );
    expect(dataTableModel({ model }).rows[0].cells).toEqual([
      'Jan',
      '3',
      '1',
      '4',
    ]);
    expect(announcePoint({ model, focus: focus(0) })).toBe(
      'a, Jan: 3. 1 of 1. Total 4.',
    );
    const horizontal = chart(rows, {
      ...options,
      orientation: 'horizontal',
      yFormat: (v) => v * 100 + ' pct',
      valueFormat: (v) => v + ' units',
    });
    expect(horizontal.xTicks.at(-1)?.label).toBe('100 pct');
    expect(describeChart({ kind: 'bar', model: horizontal })).toContain(
      'X axis: 0 pct to 100 pct.',
    );
    expect(dataTableModel({ model: horizontal }).rows[0].cells).toEqual([
      'Jan',
      '3 units',
      '1 units',
      '4 units',
    ]);
  });
  test('NaN, null, undefined and missing x are gaps, with full table and live position count', () => {
    const model = chart([
      { x: 'Jan', a: 1 },
      { x: 'Feb', a: NaN },
      { x: 'Mar', a: null },
      { x: 'Apr' },
      { x: null, a: 4 },
      { x: 'May', a: 5 },
    ]);
    expect(model.series[0].points.map((point) => point.defined)).toEqual([
      true,
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(model.xValues[4]).toBeNull();
    expect(model.series[0].points[4]).toMatchObject({
      x: NaN,
      y: NaN,
      value: 4,
    });
    expect(dataTableModel({ model }).rows.map((row) => row.cells)).toEqual([
      ['Jan', '1'],
      ['Feb', '–'],
      ['Mar', '–'],
      ['Apr', '–'],
      ['–', '4'],
      ['May', '5'],
    ]);
    expect(announcePoint({ model, focus: focus(1) })).toBe('');
    expect(announcePoint({ model, focus: focus(5) })).toBe(
      'Alpha, May: 5. 2 of 2.',
    );
    expect(navigate(focus(0), 'ArrowRight', model.navModel)).toEqual(focus(5));
  });
  test('infinite values are undefined', () => {
    const model = chart([
      { x: 'a', a: Infinity },
      { x: 'b', a: -Infinity },
    ]);
    expect(model.status).toBe('no-defined');
    expect(model.hitIndex.size).toBe(0);
    expect(model.series[0].stats).toMatchObject({
      min: null,
      max: null,
      trend: 'flat',
    });
    expect(dataTableModel({ model }).rows.map((row) => row.cells[1])).toEqual([
      '–',
      '–',
    ]);
  });
  test('nonpositive log data is not drawable but raw values remain accessible', () => {
    const model = chart(
      [
        { x: 'a', a: 0 },
        { x: 'b', a: -40 },
        { x: 'c', a: 10 },
      ],
      { yScale: 'log' },
    );
    expect(model.valueScale.domain).toEqual([1, 100]);
    expect(model.series[0].points.map((p) => p.defined)).toEqual([
      false,
      false,
      true,
    ]);
    expect(model.hitIndex.size).toBe(1);
    expect(dataTableModel({ model }).rows[1].cells).toEqual(['b', '-40']);
    expect(announcePoint({ model, focus: focus(1) })).toBe('Alpha, b: -40.');
    expect(model.format.value(-40)).toBe('-40');
    expect(navigate(null, 'Home', model.navModel)).toEqual(focus(2));
    const stacked = chart([{ x: 'a', a: -4, b: 5 }], {
      yScale: 'log',
      stack: 'stacked',
      series: [{ key: 'a' }, { key: 'b' }],
    });
    expect(stacked.hitIndex.size).toBe(1);
    expect(
      chart(
        [
          { x: -1, a: 6 },
          { x: 2, a: 7 },
        ],
        { xScale: 'log' },
      ).hitIndex.size,
    ).toBe(1);
  });
  test('log announcements count navigable points and still read excluded raw values', () => {
    const model = chart(
      [
        { x: 'a', a: 0 },
        { x: 'b', a: -40 },
        { x: 'c', a: 10 },
      ],
      { yScale: 'log' },
    );
    expect(announcePoint({ model, focus: focus(2) })).toBe(
      'Alpha, c: 10. 1 of 1.',
    );
    expect(
      announcePoint({
        model,
        focus: focus(0),
        messages: {
          point: ({ position, total, value }) =>
            value + ' (' + position + '/' + total + ')',
        },
      }),
    ).toBe('0 (0/1)');
  });
  test('0×0 still produces accessible data and finite degenerate scale ranges', () => {
    const model = chart(
      [
        { x: 'a', a: 2 },
        { x: 'b', a: 4 },
      ],
      { width: 0, height: 0 },
    );
    expect(model.status).toBe('zero-size');
    expect(model.plot).toMatchObject({ width: 0, height: 0 });
    expect(model.xScale.range[0]).toEqual(model.xScale.range[1]);
    expect(model.yScale.range[0]).toEqual(model.yScale.range[1]);
    expect(model.series[0].points[0]).toMatchObject({
      x: NaN,
      y: NaN,
      defined: false,
      value: 2,
    });
    expect(model.hitIndex.size).toBe(0);
    expect(model.navModel.isDefined(0, 0)).toBe(false);
    expect(describeChart({ kind: 'line', model })).toContain('maximum 4 at b');
    expect(dataTableModel({ model }).rows).toHaveLength(2);
  });
  test('y range is reversed and horizontal bars swap physical axes', () => {
    const vertical = chart([{ x: 'a', a: 1 }]);
    expect(vertical.yScale.range[0]).toBeGreaterThan(vertical.yScale.range[1]);
    const horizontal = chart(
      [
        { x: 'category 1', a: 2 },
        { x: 'category 2', a: 4 },
      ],
      {
        mark: 'bar',
        orientation: 'horizontal',
        axes: { left: true, top: true, right: true },
        margin: { bottom: 0 },
      },
    );
    expect(horizontal.orientation).toBe('horizontal');
    expect(horizontal.xScale).toBe(horizontal.valueScale);
    expect(horizontal.yScale).toBe(horizontal.categoryScale);
    expect(horizontal.yScale.range[0]).toBeLessThan(horizontal.yScale.range[1]);
    expect(horizontal.margin).toMatchObject({ top: 24, bottom: 0 });
    expect(horizontal.margin.left).toBeGreaterThan(40);
    expect(horizontal.yTicks.map(({ label }) => label)).toContain('category 2');
    expect(
      horizontal.hitIndex.find(60, horizontal.series[0].points[1].y)
        ?.datumIndex,
    ).toBe(1);
  });
  test('10k rows downsample drawing only and split runs across gaps', () => {
    const data = Array.from({ length: 10_000 }, (_, i) => ({
      x: i,
      a: i === 5000 ? null : i % 20,
    }));
    const model = chart(data, { width: 100, margin: { left: 0, right: 0 } });
    const s = model.series[0];
    expect(s.points).toHaveLength(10_000);
    expect(s.drawIndices?.length).toBeLessThanOrEqual(200);
    expect(s.drawIndices).toContain(0);
    expect(s.drawIndices).toContain(4999);
    expect(s.drawIndices).not.toContain(5000);
    expect(s.drawIndices).toContain(5001);
    expect(s.drawIndices).toContain(9999);
    expect(model.hitIndex.size).toBe(9999);
    expect(model.navModel.datumCount).toBe(10_000);
    expect(dataTableModel({ model }).rows).toHaveLength(10_000);
    expect(chart(data, { downsample: false }).series[0].drawIndices).toBeNull();
  });
  test('duplicates remain in data but dedupe in category scales and group in the hit index', () => {
    const model = chart(
      [
        { x: 'dup', a: 1 },
        { x: 'dup', a: 2 },
        { x: 'b', a: 3 },
      ],
      { mark: 'bar' },
    );
    expect(model.categoryScale.domain).toEqual(['dup', 'b']);
    expect(model.series[0].points[0].x).toBe(model.series[0].points[1].x);
    expect(
      model.hitIndex.find(model.series[0].points[0].x, 20)?.points,
    ).toHaveLength(2);
  });
  test('unsorted continuous x retains row and draw order', () => {
    const model = chart([
      { x: 8, a: 1 },
      { x: 1, a: 2 },
      { x: 4, a: 3 },
    ]);
    expect(model.xValues).toEqual([8, 1, 4]);
    const points = model.series[0].points;
    expect(points[0].x).toBeGreaterThan(points[1].x);
    expect(model.hitIndex.find(points[1].x, points[1].y)?.datumIndex).toBe(1);
    expect(navigate(null, 'Home', model.navModel)).toEqual(focus(0));
  });
});

describe('layout and accessibility', () => {
  test('time axes format epoch milliseconds as dates throughout the model', () => {
    const start = Date.parse('2026-03-04T00:00:00Z');
    const noon = Date.parse('2026-03-04T15:45:00Z');
    const rows = [
      { x: start, a: 1 },
      { x: noon, a: 2 },
    ];
    const model = chart(rows, { xScale: 'time' });
    expect(model.xValues).toEqual([start, noon]);
    expect(model.xLabels[0]).toContain('Mar 4, 2026');
    expect(model.xLabels[1]).toContain('3:45');
    expect(announcePoint({ model, focus: focus(1) })).toContain(
      model.xLabels[1],
    );
    expect(chart(rows.slice(0, 1), { xScale: 'time' }).xLabels).toEqual([
      'Mar 4, 2026',
    ]);
    const custom = chart(rows, {
      xScale: 'time',
      xFormat: (d: Date) => d.toISOString(),
    });
    expect(custom.xLabels).toEqual([
      '2026-03-04T00:00:00.000Z',
      '2026-03-04T15:45:00.000Z',
    ]);
    expect(
      custom.xTicks.every(
        (tick) =>
          tick.value instanceof Date && tick.label === tick.value.toISOString(),
      ),
    ).toBe(true);
    expect(dataTableModel({ model: custom }).rows[1].header).toBe(
      custom.xLabels[1],
    );
  });
  test('date category labels share formatting for ticks, margins and thinning', () => {
    const rows = [0, 1, 2, 3].map((month) => ({
      x: new Date(Date.UTC(2026, month, 1)),
      a: 2,
    }));
    const model = chart(rows, {
      mark: 'bar',
      width: 210,
      xFormat: { month: 'short' },
    });
    expect(model.xScale.domain).toEqual(rows.map((row) => row.x.toISOString()));
    expect(model.xTicks.map(({ label }) => label)).toEqual([
      'Jan',
      'Feb',
      'Mar',
      'Apr',
    ]);
    expect(model.xTicks.map(({ value }) => value)).toEqual(model.xScale.domain);
    expect(describeChart({ kind: 'bar', model })).toContain(
      '4 categories, Jan to Apr.',
    );
    const horizontal = chart(rows, {
      mark: 'bar',
      orientation: 'horizontal',
      xFormat: (d: Date) => 'M' + d.getUTCMonth(),
      xDomain: rows.map((row) => row.x.toISOString()),
    });
    expect(horizontal.yTicks.map(({ label }) => label)).toEqual([
      'M0',
      'M1',
      'M2',
      'M3',
    ]);
    expect(horizontal.margin.left).toBe(12 + estimateTextWidth('M0', 12));
  });
  test('date band ticks format the key while raw ISO string labels stay unchanged', () => {
    const date = new Date('2026-03-01T00:00:00Z');
    const iso = date.toISOString();
    const model = chart(
      [
        { x: iso, a: 1 },
        { x: date, a: 2 },
      ],
      {
        mark: 'bar',
        xFormat: { month: 'short' },
      },
    );
    expect(model.xTicks.map(({ value, label }) => [value, label])).toEqual([
      [iso, 'Mar'],
    ]);
    expect(model.xLabels).toEqual([iso, 'Mar']);
    expect([model.format.x(iso), model.format.x(date)]).toEqual([iso, 'Mar']);
    expect(dataTableModel({ model }).rows.map(({ header }) => header)).toEqual([
      iso,
      'Mar',
    ]);
    expect(announcePoint({ model, focus: focus(0) })).toContain(iso);
    expect(describeChart({ kind: 'bar', model })).toContain(
      '1 categories, Mar to Mar.',
    );
  });
  test('empty x inference, explicit domains, mixed data and hidden stable styles', () => {
    expect(chart([]).categoryScale.type).toBe('point');
    expect(chart([], { mark: 'bar' }).categoryScale.type).toBe('band');
    const model = chart(
      [
        { x: 'A', a: 'bad', b: 8 },
        { x: 'C', a: '3.5', b: 9 },
      ],
      {
        series: [
          { key: 'a', color: 'red', value: (row) => Number(row.a) },
          { key: 'b', symbol: 'triangle' },
        ],
        xDomain: ['A', 'B'],
        yDomain: [0, 5],
        yNice: false,
        hidden: ['b'],
        bandPadding: { inner: 0, outer: 0 },
      },
    );
    expect(model.xScale.domain).toEqual(['A', 'B']);
    expect(model.yScale.domain).toEqual([0, 5]);
    expect(model.status).toBe('ok');
    expect(model.series[0]).toMatchObject({
      color: 'red',
      visibleIndex: 0,
      points: [{ value: null }, { value: 3.5 }],
    });
    expect(model.series[1]).toMatchObject({
      color: 'var(--chart-2)',
      visibleIndex: -1,
      hidden: true,
      symbol: 'triangle',
    });
    expect(model.visibleSeries.map((s) => s.key)).toEqual(['a']);
    expect(model.format.value(3, 'missing')).toBe('3');
    expect(model.navModel.isDefined(8, 0)).toBe(false);
    expect(describeChart({ kind: 'line', model })).toContain('(1 hidden)');
    const allHidden = chart([{ x: 1, a: 4 }], { hidden: ['a'] });
    expect(allHidden.status).toBe('all-hidden');
    expect(describeChart({ kind: 'line', model: allHidden })).toBe(
      'Line chart. All series are hidden.',
    );
    expect(dataTableModel({ model: allHidden }).columns).toHaveLength(1);
  });
  test('time inference, non-midnight date labels, explicit date fields and malformed x', () => {
    const first = new Date('2026-03-04T00:00:00Z');
    const noon = new Date('2026-03-04T15:45:00Z');
    const invalid = new Date(NaN);
    const rows = [
      { x: first, a: 1 },
      { x: noon, a: 2 },
      { x: invalid, a: 3 },
    ];
    const model = chart(rows, { timeZone: 'UTC', xTickCount: 3 });
    expect(model.xScale.type).toBe('time');
    expect(model.xValues[0]).toEqual(first);
    expect(model.xValues[0]).not.toBe(first);
    expect(model.xLabels[0]).toContain('12:00');
    expect(model.xLabels[1]).toContain('3:45');
    expect(model.xLabels[2]).toBe('–');
    expect(chart(rows, { xFormat: { year: 'numeric' } }).xLabels[1]).toBe(
      '2026',
    );
    expect(chart(rows, { mark: 'bar' }).categoryScale.domain).toEqual([
      first.toISOString(),
      noon.toISOString(),
    ]);
    expect(chart(rows, { timeZone: 'local' }).xScale).toMatchObject({
      timeZone: 'local',
    });
    expect(
      chart([{ x: new Date('2026-01-01T10:00:00Z'), a: 2 }], {
        timeZone: 'Pacific/Honolulu',
      }).xLabels[0],
    ).not.toContain(':');
    expect(
      chart([{ x: new Date('2026-01-01T10:15:00Z'), a: 2 }], {
        timeZone: 'Pacific/Honolulu',
      }).xLabels[0],
    ).toContain(':15');
    expect(
      chart([{ x: new Date('2026-01-01T10:00:30Z'), a: 2 }], {
        timeZone: 'Pacific/Honolulu',
      }).xLabels[0],
    ).toContain(':');
    expect(
      chart([{ x: new Date('2026-01-01T10:00:00.175Z'), a: 2 }]).xLabels[0],
    ).toContain(':');
  });
  test('scatter mode, custom formatting inheritance and axis label thinning', () => {
    const model = chart(
      Array.from({ length: 15 }, (_, i) => ({
        x: 'category ' + i,
        a: i,
        b: 4,
      })),
      {
        mark: 'scatter',
        width: 125,
        axes: {},
        series: [{ key: 'a', format: (v) => 'A=' + v }, { key: 'b' }],
        valueFormat: (v) => 'V=' + v,
      },
    );
    expect(model.hitIndex.mode).toBe('xy');
    expect(model.xTicks[0].label).toBe('category 0');
    expect(model.xTicks.length).toBeLessThan(15);
    expect(model.margin).toEqual({ top: 8, right: 8, bottom: 8, left: 8 });
    expect(model.format.value(3, 'a')).toBe('A=3');
    expect(model.format.value(3, 'b')).toBe('V=3');
    const tiny = chart(
      [
        { x: 'a', a: 1 },
        { x: 'b', a: 2 },
      ],
      { width: 22, axes: {} },
    );
    expect(tiny.xTicks.map((t) => t.label)).toEqual(['a']);
  });
  test('scatter navigation and announcements follow x while marks, hits and table keep input indices', () => {
    const model = chart(
      [
        { x: 30, a: 3 },
        { x: 10, a: 1 },
        { x: 20, a: 2 },
      ],
      { mark: 'scatter' },
    );
    const home = navigate(null, 'Home', model.navModel);
    const right = navigate(home, 'ArrowRight', model.navModel);
    const last = navigate(right, 'ArrowRight', model.navModel);
    expect([home, right, last]).toEqual([focus(1), focus(2), focus(0)]);
    expect(
      [home, right, last].map((state) =>
        announcePoint({ model, focus: state! }),
      ),
    ).toEqual([
      'Alpha, 10: 1. 1 of 3.',
      'Alpha, 20: 2. 2 of 3.',
      'Alpha, 30: 3. 3 of 3.',
    ]);
    expect(navigate(last, 'ArrowLeft', model.navModel)).toEqual(right);
    expect(navigate(home, 'End', model.navModel)).toEqual(last);
    expect(navigate(home, 'PageDown', model.navModel)).toEqual(right);
    expect(navigate(last, 'PageUp', model.navModel)).toEqual(right);
    expect(dataTableModel({ model }).rows.map(({ header }) => header)).toEqual([
      '30',
      '10',
      '20',
    ]);
    const points = model.visibleSeries[0].points;
    expect(points.map(({ datumIndex }) => datumIndex)).toEqual([0, 1, 2]);
    expect(
      points.map(({ x, y }) => model.hitIndex.find(x, y)?.datumIndex),
    ).toEqual([0, 1, 2]);
  });
  test('scatter navigation and announcements use data x when distinct values share a pixel', () => {
    const model = chart(
      [
        { x: 2, a: 2 },
        { x: 1, a: 1 },
        { x: 1e20, a: 3 },
      ],
      { mark: 'scatter' },
    );
    expect(model.visibleSeries[0].points[0].x).toBe(
      model.visibleSeries[0].points[1].x,
    );
    expect(navigate(null, 'Home', model.navModel)).toEqual(focus(1));
    expect(navigate(focus(1), 'ArrowRight', model.navModel)).toEqual(focus(0));
    expect(announcePoint({ model, focus: focus(1) })).toBe(
      'Alpha, 1: 1. 1 of 3.',
    );
    expect(announcePoint({ model, focus: focus(0) })).toBe(
      'Alpha, 2: 2. 2 of 3.',
    );
  });
  test.each(['band', 'point'] as const)(
    'scatter uses %s domain order',
    (xScale) => {
      const model = chart(
        [
          { x: 'a', a: 2 },
          { x: 'b', a: 3 },
          { x: 'c', a: 1 },
        ],
        {
          mark: 'scatter',
          xScale,
          xDomain: ['c', 'a', 'b'],
        },
      );
      expect(navigate(null, 'Home', model.navModel)).toEqual(focus(2));
      expect(navigate(focus(2), 'ArrowRight', model.navModel)).toEqual(
        focus(0),
      );
      expect(announcePoint({ model, focus: focus(2) })).toBe(
        'Alpha, c: 1. 1 of 3.',
      );
    },
  );
  test('scatter live announcements ignore string-keyed navigation metadata', () => {
    const chartModel = chart(
      [
        { x: 2, a: 2 },
        { x: 1, a: 1 },
      ],
      { mark: 'scatter' },
    );
    const navModel = { ...chartModel.navModel, order: 'asc', rank: [0, 1] };
    expect(
      announcePoint({ model: { ...chartModel, navModel }, focus: focus(1) }),
    ).toBe('Alpha, 1: 1. 1 of 2.');
  });
  test('scatter navigation breaks equal x ties by input index', () => {
    const model = chart(
      [
        { x: 30, a: 1 },
        { x: 10, a: 2 },
        { x: 10, a: 3 },
        { x: 20, a: null },
        { x: null, a: 5 },
      ],
      { mark: 'scatter' },
    );
    expect(navigate(null, 'Home', model.navModel)).toEqual(focus(1));
    expect(navigate(focus(1), 'ArrowRight', model.navModel)).toEqual(focus(2));
    expect(navigate(focus(2), 'ArrowRight', model.navModel)).toEqual(focus(0));
    expect(announcePoint({ model, focus: focus(2) })).toBe(
      'Alpha, 10: 3. 2 of 3.',
    );
  });
  test('scatter switches series at the same row or the nearest x-order position', () => {
    const model = chart(
      [
        { x: 30, a: 3, b: 30 },
        { x: 20, a: 2 },
        { x: 10, a: 1, b: 10 },
      ],
      {
        mark: 'scatter',
        series: [{ key: 'a' }, { key: 'c' }, { key: 'b' }],
      },
    );
    expect(navigate(focus(0), 'ArrowDown', model.navModel)).toEqual(
      focus(0, 2),
    );
    expect(navigate(focus(1), 'ArrowDown', model.navModel)).toEqual(
      focus(2, 2),
    );
    expect(navigate(focus(2, 2), 'ArrowUp', model.navModel)).toEqual(focus(2));
    expect(announcePoint({ model, focus: focus(0, 2) })).toBe(
      'b, 30: 30. 2 of 2.',
    );
  });
  test('trends use least squares and delta agreement', () => {
    const trend = (values: readonly (number | null)[]) =>
      chart(values.map((a, i) => ({ x: i, a }))).series[0].stats.trend;
    expect(trend([1, null, 3, 5, 7])).toBe('increasing');
    expect(trend([7, 5, 3, 1])).toBe('decreasing');
    expect(trend([1, 9, 4, 12])).toBe('mixed');
    expect(trend([10, 1, 10])).toBe('flat');
    expect(trend([1])).toBe('flat');
  });
  test('description limits, axis titles, stacked announcements and table customization', () => {
    const model = chart(
      [
        { x: 'Jan', a: 2, b: 3, c: 4 },
        { x: 'Feb', a: 4, b: 5, c: 0 },
      ],
      {
        mark: 'area',
        stack: 'stacked',
        series: [
          { key: 'a', label: 'Revenue' },
          { key: 'b', label: 'Costs' },
          { key: 'c', label: 'Other' },
        ],
      },
    );
    const desc = describeChart({
      kind: 'area',
      model,
      title: 'Sales?',
      xLabel: 'Month',
      yLabel: 'Dollars',
      maxSeries: 1,
    });
    expect(desc).toContain('Sales? Area chart, 3 series: Revenue.');
    expect(desc).toContain('X axis: Month, 2 categories, Jan to Feb.');
    expect(desc).toContain('Y axis: Dollars, 0 to');
    expect(desc).toContain(
      'Revenue: from 2 to 4, minimum 2 at Jan, maximum 4 at Feb, trend increasing.',
    );
    expect(desc).toContain('… and 2 more series.');
    expect(announcePoint({ model, focus: focus(1) })).toBe(
      'Revenue, Feb: 4. 2 of 2. Total 9.',
    );
    expect(announcePoint({ model, focus: focus(0, 7) })).toBe('');
    expect(dataTableModel({ model }).caption).toBe('Area chart');
    const table = dataTableModel({
      model,
      title: 'Sales',
      xLabel: 'Month',
      messages: { tableCaption: (title) => title + ' data', total: 'Sum' },
    });
    expect(table.caption).toBe('Sales data');
    expect(table.columns.at(-1)).toEqual({
      key: 'total',
      label: 'Sum',
      numeric: true,
    });
    expect(table.columns[0]).toEqual({
      key: 'x',
      label: 'Month',
      numeric: false,
    });
    expect(table.rows[0]).toEqual({
      key: '0',
      header: 'Jan',
      cells: ['Jan', '2', '3', '4', '9'],
    });
    expect(
      describeChart({
        kind: 'area',
        model,
        messages: { seriesSummary: ({ label }) => 'Series ' + label },
      }),
    ).toContain('Series Revenue');
  });
  test('sparkline trends, no-data overrides and axis-less categories', () => {
    const model = chart([
      { x: 'a', a: 2 },
      { x: 'b', a: 1 },
    ]);
    expect(describeChart({ kind: 'sparkline', model, title: 'Signal' })).toBe(
      'Signal. Trend from 2 to 1, down 50%.',
    );
    expect(
      describeChart({
        kind: 'sparkline',
        model: chart([
          { x: 'a', a: 0 },
          { x: 'b', a: 1 },
        ]),
      }),
    ).toBe('Trend from 0 to 1.');
    expect(
      describeChart({
        kind: 'sparkline',
        model: chart([
          { x: 'a', a: 1 },
          { x: 'b', a: 2 },
        ]),
      }),
    ).toContain('up 100%');
    expect(
      describeChart({ kind: 'line', model: chart([{ x: null, a: 1 }]) }),
    ).not.toContain('X axis');
    expect(
      describeChart({
        kind: 'line',
        model: chart([{ x: 'a' }]),
        messages: { noData: 'Empty.' },
      }),
    ).toBe('Line chart, empty.');
  });
});

const input = {
  data: [
    { n: 'a', v: 2 },
    { n: 'b', v: 6 },
    { n: 'c', v: -1 },
    { n: 'd', v: 0 },
    { n: 'e', v: null },
  ],
  width: 160,
  height: 120,
  value: 'v',
  name: 'n',
  kind: 'pie',
} as const;
type PolarRow = (typeof input.data)[number];

describe('polar layout and accessibility', () => {
  test('a pie collapsed by padding has no filled area or focus target', () => {
    const model = createPolarModel({
      ...input,
      data: input.data.slice(0, 1),
      width: 216,
      height: 216,
      endAngle: 1,
      padAngle: 1,
      innerRadius: 0.6,
    });
    expect(model.arcs[0].d).toMatch(/^M[^A]+L[^A]+Z$/);
    expect(model.status).toBe('no-defined');
    expect(model.hitIndex.size).toBe(0);
    expect(
      model.hitIndex.find(108 + 80 * Math.sin(0.5), 108 - 80 * Math.cos(0.5)),
    ).toBeUndefined();
    expect(navigate(null, 'Home', model.navModel)).toBeNull();
  });
  test.each([
    [30, 0],
    [0, 100],
  ])(
    'radial value %i with max %i retains a track without a focusable fill',
    (v, max) => {
      const model = createPolarModel({
        ...input,
        data: [{ n: 'a', v }],
        kind: 'radial',
        max,
      });
      expect(model.status).toBe('ok');
      expect(model.arcs[0]).toMatchObject({
        d: '',
        fraction: 0,
        trackD: expect.stringContaining('A'),
      });
      expect(model.hitIndex.size).toBe(0);
      expect(navigate(null, 'Home', model.navModel)).toBeNull();
      expect(dataTableModel({ model }).rows[0].cells).toEqual([
        'a',
        String(v),
        '0%',
      ]);
    },
  );
  test('radial rings without drawable paths are absent from hit tests and navigation', () => {
    const model = createPolarModel({
      ...input,
      data: input.data.slice(0, 2),
      kind: 'radial',
      width: 30,
      height: 30,
    });
    expect(model.arcs.map((arc) => arc.d)).toEqual(['', '']);
    expect(model.status).toBe('no-defined');
    expect(model.hitIndex.size).toBe(0);
    expect(navigate(null, 'Home', model.navModel)).toBeNull();
    expect(announcePoint({ model, focus: focus(0) })).toBe('');
    expect(dataTableModel({ model }).rows).toHaveLength(2);
  });
  test('message callbacks replace pie, donut, radial and sparkline descriptions', () => {
    const pie = createPolarModel({ ...input, hidden: ['d'] });
    for (const kind of ['pie', 'donut'] as const) {
      const description = describeChart({
        kind,
        title: 'Ventes',
        model: pie,
        messages: {
          chartType: {
            line: '',
            area: '',
            bar: '',
            pie: 'Camembert',
            donut: 'Anneau',
            radial: '',
            scatter: '',
            sparkline: '',
          },
          pieDescription: ({
            chartType,
            count,
            hidden,
            total,
            largest,
            smallest,
          }) =>
            chartType +
            ' (' +
            count +
            '/' +
            hidden +
            ') ' +
            total +
            ' · ' +
            largest?.name +
            ' ' +
            largest?.percent +
            ' · ' +
            smallest?.name +
            ' ' +
            smallest?.percent +
            '.',
        },
      });
      expect(description).toBe(
        'Ventes. ' +
          (kind === 'pie' ? 'Camembert' : 'Anneau') +
          ' (2/1) 8 · b 75% · a 25%.',
      );
    }
    const radial = createPolarModel({ ...input, kind: 'radial', max: 4 });
    expect(
      describeChart({
        kind: 'radial',
        model: radial,
        maxSeries: 1,
        messages: {
          radialDescription: ({ count, hidden, max, rings }) =>
            count +
            ' anneaux (' +
            hidden +
            ') · ' +
            rings
              .map((r) => r.name + ' ' + r.value + '/' + max + ' ' + r.percent)
              .join(' · ') +
            '.',
        },
      }),
    ).toBe('5 anneaux (0) · a 2/4 50%.');
    expect(
      describeChart({
        kind: 'sparkline',
        title: 'Tendance',
        model: chart([
          { x: 'a', a: 4 },
          { x: 'b', a: 3 },
        ]),
        messages: {
          sparklineDescription: ({ first, last, change }) =>
            first + ' vers ' + last + ' (' + change + ').',
        },
      }),
    ).toBe('Tendance. 4 vers 3 (-0.25).');
    expect(
      describeChart({
        kind: 'pie',
        model: createPolarModel({ ...input, data: [] }),
        messages: {
          pieDescription: () => 'Filled',
          noData: 'Sans données.',
        },
      }),
    ).toBe('Pie chart, sans données.');
  });
  test('pie keeps legend items, visible arcs and raw values in input order', () => {
    const model = createPolarModel({
      ...input,
      innerRadius: 0.5,
      colors: ['red', 'blue'],
      hidden: ['d'],
    });
    expect(model.status).toBe('ok');
    expect(model.center).toEqual({ x: 80, y: 60 });
    expect(model.outerRadius).toBe(52);
    expect(model.innerRadius).toBe(26);
    expect(model.arcs.map((a) => a.key)).toEqual(['a', 'b', 'c', 'e']);
    expect(
      model.items.map((item) => [item.key, item.color, item.hidden]),
    ).toEqual([
      ['a', 'red', false],
      ['b', 'blue', false],
      ['c', 'red', false],
      ['d', 'blue', true],
      ['e', 'red', false],
    ]);
    expect(model.total).toBe(8);
    expect(model.hitIndex.size).toBe(2);
    const first = model.arcs[0].centroid;
    expect(
      model.hitIndex.find(model.center.x + first.x, model.center.y + first.y)
        ?.datumIndex,
    ).toBe(0);
    expect(model.navModel.isDefined(0, 2)).toBe(false);
    expect(announcePoint({ model, focus: focus(1) })).toBe(
      'b: 6, 75%. 2 of 2.',
    );
    expect(announcePoint({ model, focus: focus(2) })).toBe('');
    expect(announcePoint({ model, focus: focus(1, 3) })).toBe('');
    expect(announcePoint({ model, focus: focus(100) })).toBe('');
    expect(describeChart({ kind: 'donut', model })).toBe(
      'Donut chart, 2 slices (1 hidden), total 8. Largest: b 75%. Smallest: a 25%.',
    );
    expect(dataTableModel({ model }).caption).toBe('Donut chart');
    expect(dataTableModel({ model }).rows.map((r) => r.cells)).toEqual([
      ['a', '2', '25%'],
      ['b', '6', '75%'],
      ['c', '-1', '0%'],
      ['e', '–', '0%'],
    ]);
  });
  test('radial maximum, overflow, visibility and distinct fallback names', () => {
    const config: PolarModelInput<PolarRow> = {
      ...input,
      kind: 'radial',
      max: 4,
      name: (row) => (row.n === 'a' ? null : row.n === 'b' ? 5 : row.n),
    };
    const model = createPolarModel(config);
    expect(model.arcs[1]).toMatchObject({
      key: '5',
      fraction: 1,
      overflow: true,
    });
    expect(model.navModel.isDefined(1, 0)).toBe(false);
    expect(model.items[0]).toMatchObject({
      key: '0',
      label: '0',
      color: 'var(--chart-1)',
    });
    expect(announcePoint({ model, focus: focus(1) })).toContain(
      'exceeds maximum',
    );
    expect(describeChart({ kind: 'radial', model, maxSeries: 2 })).toBe(
      'Radial chart, 5 rings. 0: 2 of 4 (50%). 5: 6 of 4 (100%).',
    );
    expect(dataTableModel({ model, xLabel: 'Category' }).columns[0].label).toBe(
      'Category',
    );
    expect(dataTableModel({ model }).caption).toBe('Radial chart');
  });
  test('empty, all hidden, no positive values and zero-size status', () => {
    expect(createPolarModel({ ...input, data: [] }).status).toBe('empty');
    const allHidden = createPolarModel({
      ...input,
      hidden: input.data.map((r) => r.n),
    });
    expect(allHidden.status).toBe('all-hidden');
    expect(allHidden.total).toBe(0);
    expect(dataTableModel({ model: allHidden }).caption).toBe('Pie chart');
    const noData = createPolarModel({ ...input, data: [{ n: 'a', v: -1 }] });
    expect(noData.status).toBe('no-defined');
    expect(noData.arcs[0].d).toBe('');
    const zero = createPolarModel({ ...input, width: 0, innerRadius: 2 });
    expect(zero.status).toBe('zero-size');
    expect(zero.hitIndex.size).toBe(0);
    expect(describeChart({ kind: 'pie', model: zero })).toContain('2 slices');
    expect(
      describeChart({
        kind: 'pie',
        model: createPolarModel({ ...input, width: 0, data: [] }),
      }),
    ).toBe('Pie chart, 0 slices, total 0.');
  });
});

describe('text estimates and tooltips', () => {
  test('rounds text estimates up using each specified character class', () => {
    expect(estimateTextWidth('1Aae 9#', 10)).toBe(34);
    expect(estimateTextWidth('', 12)).toBe(0);
    expect(estimateTextWidth('🙂', 13)).toBe(8);
  });
  test('prefers, flips and clamps all tooltip sides against the chart', () => {
    const options = {
      size: { width: 20, height: 10 },
      bounds: { x: 5, y: 10, width: 100, height: 90 },
    };
    expect(placeTooltip({ ...options, anchor: { x: 30, y: 40 } })).toEqual({
      x: 42,
      y: 35,
    });
    expect(placeTooltip({ ...options, anchor: { x: 100, y: 12 } })).toEqual({
      x: 68,
      y: 10,
    });
    expect(
      placeTooltip({
        ...options,
        anchor: { x: 40, y: 40 },
        prefer: 'left',
        offset: 5,
      }),
    ).toEqual({ x: 15, y: 35 });
    expect(
      placeTooltip({ ...options, anchor: { x: 15, y: 100 }, prefer: 'left' }),
    ).toEqual({ x: 27, y: 90 });
    expect(
      placeTooltip({ ...options, anchor: { x: 50, y: 50 }, prefer: 'top' }),
    ).toEqual({ x: 40, y: 28 });
    expect(
      placeTooltip({ ...options, anchor: { x: 5, y: 15 }, prefer: 'top' }),
    ).toEqual({ x: 5, y: 27 });
    expect(
      placeTooltip({
        ...options,
        size: { width: 120, height: 120 },
        anchor: { x: 5, y: 10 },
        prefer: 'top',
      }),
    ).toEqual({ x: 5, y: 10 });
  });
});
