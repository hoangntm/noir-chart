import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dataTableModel, formatTick, placeTooltip, symbolPath } from '@noir-ui/chart-core';
import type { BandKey, Point, SymbolType, XValue } from '@noir-ui/chart-core';
import { q } from './axes.js';
import { cartesian, useInternal } from './context.js';
import type {
  ChartProps, LegendProps, PieProps, RadialBarProps, TableMode, TooltipContext, TooltipProps,
} from './context.js';

const category = (value: XValue | null): value is BandKey => typeof value === 'string' || typeof value === 'number';
const move = (point: Point) => `translate3d(${q(point.x)}px, ${q(point.y)}px, 0)`;

export function Cursor({ mode, dot }: { mode: TooltipProps<unknown>['cursor']; dot: boolean }) {
  const { active, anchor, model, mark } = useInternal();
  const visible = active && anchor && cartesian(model);
  const plot = cartesian(model) ? model.plot : null;
  const horizontal = cartesian(model) && model.orientation === 'horizontal';
  const scale = cartesian(model) ? model.categoryScale : null;
  const band = mode === 'band' && scale?.type === 'band' && active && category(active.x);
  const color = active && cartesian(model) ? model.visibleSeries[active.seriesIndex]?.color : undefined;
  const start = band ? scale.map(active.x as BandKey) - 4 : 0;
  const width = band ? scale.bandwidth + 8 : 0;
  const cursor = mode === 'line' && plot && anchor;
  return <>
    <g data-slot="chart-cursor" aria-hidden="true" opacity={visible && mode !== 'none' ? 1 : 0}>
      {cursor && <>
        {!horizontal && <line x1="0" x2="0" y1={q(plot.y)} y2={q(plot.y + plot.height)}
          style={{ transform: `translateX(${q(anchor.x)}px)` }} strokeDasharray={mark === 'scatter' ? '3 3' : undefined} />}
        {(horizontal || mark === 'scatter') && <line x1={q(plot.x)} x2={q(plot.x + plot.width)} y1="0" y2="0"
          style={{ transform: `translateY(${q(anchor.y)}px)` }} strokeDasharray={mark === 'scatter' ? '3 3' : undefined} />}
      </>}
      {band && plot && <rect x={horizontal ? q(plot.x) : 0} y={horizontal ? 0 : q(plot.y)}
        width={q(horizontal ? plot.width : width)} height={q(horizontal ? width : plot.height)} rx="6"
        style={{ transform: horizontal ? `translateY(${q(start)}px)` : `translateX(${q(start)}px)` }} />}
    </g>
    <g data-slot="chart-active" aria-hidden="true" opacity={visible && dot ? 1 : 0}>
      {dot && anchor && color && <g style={{ transform: move(anchor) }}>
        <circle r="10" fill={color} fillOpacity=".12" />
        <circle data-slot="chart-active-dot" r="5" fill={color} stroke="var(--chart-active-ring, var(--chart-surface, white))" strokeWidth="2" />
      </g>}
    </g>
  </>;
}

export function Tooltip<T>({
  indicator = 'dot', hideLabel = false, hideIndicator = false, labelFormat, valueFormat,
  showTotal, offset = 12, content,
}: TooltipProps<T>) {
  const { active, anchor, model, data, options, messages, stack } = useInternal<T>();
  const tooltip = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const ctx = useMemo<TooltipContext<T> | null>(() => {
    if (!active) return null;
    const label = typeof labelFormat === 'function'
      // Tooltip functions are given the raw category, including null.
      ? (labelFormat as (x: XValue | null) => string)(active.x)
      : labelFormat ? formatTick(active.x, labelFormat, options)
      : cartesian(model) ? model.format.x(active.x) : String(active.x ?? '');
    if (!cartesian(model)) {
      const arc = model.arcs.find((arc) => String(arc.key) === active.seriesKey);
      const item = model.items[active.datumIndex];
      if (!arc || !item) return null;
      return { active, label, items: [{ ...item, value: arc.value, datum: active.datum,
        formatted: valueFormat ? formatTick(arc.value, valueFormat, options) : model.format.value(arc.value) }], total: null };
    }
    const rows = model.visibleSeries.flatMap((series) => {
      if (model.hitIndex.mode === 'xy' && series.key !== active.seriesKey) return [];
      const value = series.points[active.datumIndex]?.value;
      return value == null ? [] : [{
        key: series.key, label: series.label, color: series.color, value, datum: data[active.datumIndex],
        formatted: valueFormat ? formatTick(value, valueFormat, options) : series.format(value),
      }];
    });
    const stacked = stack === 'stacked' || stack === 'expand';
    if (stacked) rows.reverse();
    const total = showTotal ?? stacked ? rows.reduce((sum, row) => sum + row.value, 0) : null;
    return { active, label, items: rows, total: total === null ? null : {
      value: total, formatted: valueFormat ? formatTick(total, valueFormat, options) : model.format.value(total),
    } };
  }, [active, model, data, options, labelFormat, valueFormat, showTotal, stack]);
  const last = useRef<TooltipContext<T> | null>(null);
  const visible = !!(ctx && anchor);
  useLayoutEffect(() => {
    if (ctx) last.current = ctx;
    if (!ctx || !tooltip.current) return;
    const { width, height } = tooltip.current.getBoundingClientRect();
    setSize((size) => size.width === width && size.height === height ? size : { width, height });
  }, [ctx, content, indicator, hideLabel, hideIndicator]);
  const position = anchor ? placeTooltip({ anchor, size, offset,
    bounds: { x: 0, y: 0, width: model.width, height: model.height },
    prefer: cartesian(model) ? 'right' : 'top',
  }) : null;
  const lastPosition = useRef<Point | null>(null);
  useLayoutEffect(() => { if (position) lastPosition.current = position; }, [position]);
  const body = ctx ?? last.current;
  const at = position ?? lastPosition.current;
  const arc = !cartesian(model) && body ? model.arcs.find((entry) => String(entry.key) === body.active.seriesKey) : null;
  return <div ref={tooltip} data-slot="chart-tooltip" aria-hidden="true" data-visible={visible ? '' : undefined}
    className="pointer-events-none absolute"
    style={{ opacity: visible ? 1 : 0, transform: at ? move(at) : undefined }}>
    {body && (content ? content(body) : <>
      {!hideLabel && body.label && <div data-slot="tooltip-label">{body.label}</div>}
      {body.items.map((item) => <div key={item.key} data-slot="tooltip-item">
        <span data-slot="tooltip-series">
          {!hideIndicator && <span data-slot="tooltip-indicator" data-indicator={indicator} style={{ color: item.color }} />}
          {item.label}
        </span>
        <span data-slot="tooltip-value">{item.formatted}{arc && !cartesian(model) &&
          <small> {model.format.percent(arc.fraction)}</small>}</span>
      </div>)}
      {body.total && <div data-slot="tooltip-total"><span>{messages.total}</span><span data-slot="tooltip-value">{body.total.formatted}</span></div>}
    </>)}
  </div>;
}

export function Legend({ position = 'bottom', align = 'start', interactive = true, item }: LegendProps) {
  const { model, mark, messages, setEmphasis, toggleSeries } = useInternal();
  const entries = cartesian(model) ? model.series.map((s) => ({ ...s, index: s.configIndex })) : model.items;
  return <ul data-slot="chart-legend" data-position={position} role="list" className="flex flex-wrap"
    style={{ justifyContent: align }}>
    {entries.map((entry) => {
      const toggle = () => { if (interactive) toggleSeries(entry.key); };
      const label = item?.({ ...entry, toggle }) ?? <>
        <svg data-slot="legend-swatch" aria-hidden="true" viewBox="0 0 14 14" width="14" height="14">
          {(mark === 'line' || mark === 'area') ? <line x1="1" x2="13" y1="7" y2="7" stroke={entry.color}
            strokeWidth="2" strokeLinecap="round" strokeDasharray={`var(--chart-${entry.index % 8 + 1}-dash, none)`} />
            : 'symbol' in entry && mark === 'scatter' ? <path d={symbolPath(entry.symbol as SymbolType, 4)} fill={entry.color} transform="translate(7 7)" />
            : <rect x="2" y="2" width="10" height="10" rx="3" fill={entry.color} />}
        </svg>
        <span data-slot="legend-label">{entry.label}</span>
      </>;
      return <li key={`${entry.key}-${entry.index}`} data-hidden={entry.hidden ? '' : undefined}
        onPointerEnter={() => setEmphasis(entry.hidden ? null : entry.key)} onPointerLeave={() => setEmphasis(null)}>
        {interactive ? <button type="button" aria-pressed={!entry.hidden} aria-label={entry.hidden ? `${entry.label} ${messages.hidden}` : entry.label}
          onClick={toggle} onFocus={() => setEmphasis(entry.hidden ? null : entry.key)} onBlur={() => setEmphasis(null)}>
          {label}{entry.hidden && <span className="noir-sr-only sr-only"> {messages.hidden}</span>}
        </button> : label}
      </li>;
    })}
  </ul>;
}

export function Center({ pie, radial }: { pie?: PieProps<unknown>; radial?: RadialBarProps<unknown> }) {
  const { active, model } = useInternal();
  if (cartesian(model) || model.status === 'zero-size') return null;
  const arc = model.arcs.find((entry) => String(entry.key) === active?.seriesKey) ?? null;
  const ctx = { total: model.total, format: model.format.value };
  const label = pie?.centerLabel?.({ ...ctx, active: arc && 'padAngle' in arc ? arc : null }) ??
    radial?.centerLabel?.({ ...ctx, active: arc && 'trackD' in arc ? arc : null });
  return label == null ? null : <div data-slot="chart-center" aria-hidden="true" className="pointer-events-none absolute grid place-content-center">{label}</div>;
}

export function Table({ mode, title, xLabel, render }: {
  mode: TableMode; title?: string; xLabel?: string; render?: ChartProps<unknown>['renderTableToggle'];
}) {
  const { model, messages, ids } = useInternal();
  const [expanded, setExpanded] = useState(false);
  const table = useMemo(() => mode === 'none' ? null : dataTableModel({ model, title, messages, xLabel }), [mode, model, title, messages, xLabel]);
  if (!table) return null;
  const hidden = mode === 'sr-only' || (mode === 'toggle' && !expanded);
  return <div data-slot="chart-table-region" className={mode === 'sr-only' ? 'noir-sr-only sr-only' : undefined}>
    {mode === 'toggle' && <button type="button" aria-expanded={expanded} aria-controls={ids.table}
      onClick={() => setExpanded((open) => !open)}>{render?.({ expanded }) ?? (expanded ? messages.hideTable : messages.showTable)}</button>}
    <div id={ids.table} className={hidden && mode === 'toggle' ? 'noir-sr-only sr-only' : undefined}
      style={!hidden && table.rows.length > 100 ? { contentVisibility: 'auto' } : undefined}>
      <table data-slot="chart-table">
        <caption>{table.caption}</caption>
        <thead><tr>{table.columns.map((column) => <th key={column.key} scope="col" data-numeric={column.numeric ? '' : undefined}>{column.label}</th>)}</tr></thead>
        <tbody>{table.rows.map((row, index) => <tr key={`${row.key}-${index}`}>
          <th scope="row">{row.header}</th>
          {row.cells.slice(1).map((cell, i) => <td key={i} data-numeric={table.columns[i + 1]?.numeric ? '' : undefined}>{cell}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}

