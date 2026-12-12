import { formatTick, resolveMessages } from './format.js';
import type { ChartMessages } from './format.js';
import type { ChartModel, ResolvedSeries } from './layout/chart.js';
import type { PolarModel } from './layout/polar.js';
import { navigationOrder } from './nav.js';
import type { FocusState } from './nav.js';

type ChartKind = keyof ChartMessages['chartType'];
type Model = ChartModel<unknown> | PolarModel;

/** Inputs for a plain-text chart description. */
export interface DescribeInput {
  kind: ChartKind;
  title?: string;
  model: Model;
  xLabel?: string;
  yLabel?: string;
  messages?: Partial<ChartMessages>;
  maxSeries?: number;
}

function sentence(text: string): string {
  return /[.!?]$/.test(text) ? text : text + '.';
}

function titlePrefix(title?: string): string {
  return title ? sentence(title) + ' ' : '';
}

function axisDescription(
  model: ChartModel<unknown>,
  axis: 'x' | 'y',
  label: string | undefined,
  messages: ChartMessages,
): string {
  const scale = axis === 'x' ? model.xScale : model.yScale;
  const categorical = scale.type === 'point' || scale.type === 'band';
  const category = scale === model.categoryScale;
  const first = scale.domain[0];
  const last = scale.domain[scale.domain.length - 1];
  if (first === undefined || last === undefined) return '';
  const format = (v: typeof first) =>
    'formatAxis' in model && typeof model.formatAxis === 'function'
      ? model.formatAxis(category, v)
      : category
        ? model.format.x(v)
        : model.format.value(v as number);
  const axisTitle = axis.toUpperCase() + ' axis';
  const from =
    (label ? label + ', ' : '') +
    (categorical ? scale.domain.length + ' categories, ' : '') +
    format(first);
  return messages.axisRange(axisTitle, from, format(last));
}

function polarKind(model: PolarModel): 'radial' | 'donut' | 'pie' {
  return ('radialMax' in model && typeof model.radialMax === 'number') ||
    model.arcs.some((arc) => 'trackD' in arc)
    ? 'radial'
    : model.innerRadius > 0
      ? 'donut'
      : 'pie';
}

/** Describe chart data, including chart type, ranges and series or sector summaries. */
export function describeChart({
  kind,
  title,
  model,
  xLabel,
  yLabel,
  messages: overrides,
  maxSeries = 5,
}: DescribeInput): string {
  const m = resolveMessages(overrides);
  const prefix = titlePrefix(title);
  const type = m.chartType[kind];
  if (model.status === 'empty' || model.status === 'no-defined')
    return (
      prefix +
      type +
      ', ' +
      m.noData.charAt(0).toLowerCase() +
      m.noData.slice(1)
    );
  if (model.status === 'all-hidden')
    return prefix + sentence(type) + ' ' + m.allHidden;
  if ('arcs' in model) {
    const hidden = model.items.filter((item) => item.hidden).length;
    const suffix = hidden ? ' (' + hidden + ' ' + m.hidden + ')' : '';
    if (kind === 'radial') {
      const radialMax =
        'radialMax' in model && typeof model.radialMax === 'number'
          ? model.radialMax
          : model.arcs.reduce(
              (largest, arc) => Math.max(largest, arc.value ?? 0),
              0,
            );
      const max = model.format.value(radialMax);
      const count = model.arcs.length;
      const rings = model.arcs.slice(0, maxSeries).map((arc) => ({
        name: String(arc.key),
        value: model.format.value(arc.value),
        percent: model.format.percent(arc.fraction),
      }));
      return (
        prefix +
        (m.radialDescription?.({
          chartType: type,
          count,
          hidden,
          max,
          rings,
        }) ??
          [
            type + ', ' + count + ' rings' + suffix + '.',
            ...rings.map(
              ({ name, value, percent }) =>
                name + ': ' + value + ' of ' + max + ' (' + percent + ').',
            ),
          ].join(' '))
      );
    }
    const positive = model.arcs.filter((arc) => arc.fraction > 0);
    let largest = positive[0];
    let smallest = positive[0];
    for (const arc of positive) {
      if (arc.fraction > largest.fraction) largest = arc;
      if (arc.fraction < smallest.fraction) smallest = arc;
    }
    const label = (arc: (typeof positive)[number] | undefined) =>
      arc && {
        name: String(arc.key),
        percent: model.format.percent(arc.fraction),
      };
    const high = label(largest);
    const low = label(smallest);
    const total = model.format.value(model.total);
    return (
      prefix +
      (m.pieDescription?.({
        chartType: type,
        count: positive.length,
        hidden,
        total,
        largest: high,
        smallest: low,
      }) ??
        type +
          ', ' +
          positive.length +
          ' slices' +
          suffix +
          ', ' +
          m.total.toLowerCase() +
          ' ' +
          total +
          '.' +
          (high ? ' Largest: ' + high.name + ' ' + high.percent + '.' : '') +
          (low ? ' Smallest: ' + low.name + ' ' + low.percent + '.' : ''))
    );
  }
  const visible = model.visibleSeries;
  if (kind === 'sparkline' && visible.length) {
    const { stats, format } = visible[0];
    const { first, last } = stats;
    const change =
      first && last !== null ? (last - first) / Math.abs(first) : undefined;
    const start = format(first);
    const end = format(last);
    if (m.sparklineDescription)
      return (
        prefix + m.sparklineDescription({ first: start, last: end, change })
      );
    return (
      prefix +
      'Trend from ' +
      start +
      ' to ' +
      end +
      (change !== undefined
        ? ', ' +
          (change < 0 ? 'down ' : 'up ') +
          formatTick(Math.abs(change), { style: 'percent' })
        : '') +
      '.'
    );
  }
  const individual = visible.slice(0, maxSeries);
  const hidden = model.series.length - visible.length;
  const names = individual.map((s) => s.label).join(', ');
  const header =
    prefix +
    type +
    ', ' +
    m.seriesCount(visible.length) +
    (names ? ': ' + names : '') +
    (hidden ? ' (' + hidden + ' ' + m.hidden + ')' : '') +
    '.';
  const summaries = individual
    .filter((s) => s.stats.min !== null)
    .map((s) => {
      const { min, max, minIndex, maxIndex, trend, first, last } = s.stats;
      const summary = {
        label: s.label,
        first: s.format(first),
        last: s.format(last),
        min: s.format(min),
        max: s.format(max),
        minAt: model.xLabels[minIndex],
        maxAt: model.xLabels[maxIndex],
        trend,
      };
      return m.seriesSummary(summary);
    });
  const rest = visible.length - individual.length;
  return [
    header,
    axisDescription(model, 'x', xLabel, m),
    axisDescription(model, 'y', yLabel, m),
    ...summaries,
    rest
      ? '… and ' + m.seriesCount(rest).replace(' series', ' more series') + '.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function totalAt(model: ChartModel<unknown>, index: number): number {
  return model.visibleSeries.reduce(
    (sum, series) => sum + (series.points[index].value ?? 0),
    0,
  );
}

function meaningful(
  series: ResolvedSeries<unknown>,
  index: number,
  model: ChartModel<unknown>,
): boolean {
  const point = series.points[index];
  if (point?.value == null) return false;
  return (
    point.defined ||
    model.status === 'zero-size' ||
    (model.valueScale.type === 'log' && point.value <= 0)
  );
}

/** Format an active point for the adapters' live regions. */
export function announcePoint({
  model,
  focus,
  messages,
}: {
  model: Model;
  focus: FocusState;
  messages?: Partial<ChartMessages>;
}): string {
  const m = resolveMessages(messages);
  const { seriesIndex, datumIndex } = focus;
  if ('arcs' in model) {
    const arc = model.arcs[datumIndex];
    if (!arc || !model.navModel.isDefined(seriesIndex, datumIndex)) return '';
    const defined = model.arcs.filter((_, i) => model.navModel.isDefined(0, i));
    return m.point({
      series: String(arc.key),
      x: '',
      value:
        model.format.value(arc.value) +
        ', ' +
        model.format.percent(arc.fraction),
      position: defined.indexOf(arc) + 1,
      total: defined.length,
      extra: 'overflow' in arc && arc.overflow ? m.exceedsMax : undefined,
    });
  }
  const series = model.visibleSeries[seriesIndex];
  if (!series || !meaningful(series, datumIndex, model)) return '';
  let position = 0;
  let total = 0;
  const nav = model.navModel;
  const navigation = navigationOrder(nav);
  const rank = nav.isDefined(seriesIndex, datumIndex)
    ? (navigation?.rank[datumIndex] ?? datumIndex)
    : -1;
  for (let i = 0; i < series.points.length; i++) {
    if (!nav.isDefined(seriesIndex, navigation?.order[i] ?? i)) continue;
    total++;
    if (i <= rank) position++;
  }
  return m.point({
    series: series.label,
    x: model.xLabels[datumIndex],
    value: series.format(series.points[datumIndex].value),
    position,
    total,
    extra: model.stacked
      ? m.total + ' ' + model.format.value(totalAt(model, datumIndex)) + '.'
      : undefined,
  });
}

/** Accessible table data with a caption, typed columns and row headers. */
export interface DataTableModel {
  readonly caption: string;
  readonly columns: readonly {
    readonly key: string;
    readonly label: string;
    readonly numeric: boolean;
  }[];
  readonly rows: readonly {
    readonly key: string;
    readonly header: string;
    readonly cells: readonly string[];
  }[];
}

/** Build a table over the original, full-resolution data. */
export function dataTableModel({
  model,
  title,
  messages,
  xLabel,
}: {
  model: Model;
  title?: string;
  messages?: Partial<ChartMessages>;
  xLabel?: string;
}): DataTableModel {
  const m = resolveMessages(messages);
  if ('arcs' in model) {
    return {
      caption: m.tableCaption(title ?? m.chartType[polarKind(model)]),
      columns: [
        { key: 'name', label: xLabel ?? 'Name', numeric: false },
        { key: 'value', label: 'Value', numeric: true },
        { key: 'percent', label: 'Percent', numeric: true },
      ],
      rows: model.arcs.map((arc) => {
        const header = String(arc.key);
        return {
          key: String(arc.index),
          header,
          cells: [
            header,
            model.format.value(arc.value),
            model.format.percent(arc.fraction),
          ],
        };
      }),
    };
  }
  const kind =
    'mark' in model
      ? (model.mark as keyof ChartMessages['chartType'])
      : model.hitIndex.mode === 'band'
        ? 'bar'
        : model.hitIndex.mode === 'xy'
          ? 'scatter'
          : 'line';
  const columns = [
    { key: 'x', label: xLabel ?? 'X', numeric: false },
    ...model.visibleSeries.map(({ key, label }) => ({
      key,
      label,
      numeric: true,
    })),
  ];
  if (model.stacked)
    columns.push({ key: 'total', label: m.total, numeric: true });
  return {
    caption: m.tableCaption(title ?? m.chartType[kind]),
    columns,
    rows: model.xLabels.map((header, i) => ({
      key: String(i),
      header,
      cells: [
        header,
        ...model.visibleSeries.map((s) => s.format(s.points[i].value)),
        ...(model.stacked ? [model.format.value(totalAt(model, i))] : []),
      ],
    })),
  };
}
