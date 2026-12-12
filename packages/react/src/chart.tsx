import { Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactElement, ReactNode } from 'react';
import {
  announcePoint, createChartModel, createPolarModel, describeChart, isNavKey, navigate,
  parseEasing, resolveMessages, toAccessor,
} from '@noir-ui/chart-core';
import type { ChartModel, FocusState, PolarModel, Rect } from '@noir-ui/chart-core';
import { Axis, Grid, q } from './axes.js';
import { Context, cartesian, palette } from './context.js';
import type {
  ActivePoint, AxisProps, ChartProps, InternalContext, LegendProps, Mark, PieProps, RadialBarProps, TooltipProps,
} from './context.js';
import { MarkLayer, kinds } from './marks.js';
import type { MarkElement } from './marks.js';
import { Center, Cursor, Legend, Table, Tooltip } from './overlays.js';
import { useTokens } from './motion.js';

declare const process: { env: { NODE_ENV?: string } };

const empty: readonly never[] = [];
const missing = () => null;
const radians = (degrees?: number) => degrees === undefined ? undefined : degrees * Math.PI / 180;
const finiteSize = (value: number) => Number.isFinite(value) && value > 0 ? Math.round(value) : 0;

function slots(children: ReactNode, explicit?: Mark) {
  const marks: MarkElement[] = [];
  const axes: ReactElement<AxisProps>[] = [];
  const grids: ReactElement[] = [];
  const extras: ReactNode[] = [];
  let tooltip: ReactElement<TooltipProps<unknown>> | undefined;
  const legends: ReactElement<LegendProps>[] = [];
  let kind = explicit;
  let mixed = false;
  const scan = (nodes: ReactNode) => Children.forEach(nodes, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) { scan((child.props as { children: ReactNode }).children); return; }
    const mark = kinds.get(child.type);
    if (mark) {
      kind ??= mark;
      if (mark === kind) marks.push(child as MarkElement);
      else mixed = true;
    } else if (child.type === Axis) axes.push(child as ReactElement<AxisProps>);
    else if (child.type === Grid) grids.push(child);
    else if (child.type === Tooltip) tooltip ??= child as ReactElement<TooltipProps<unknown>>;
    else if (child.type === Legend) legends.push(child as ReactElement<LegendProps>);
    else extras.push(child);
  });
  scan(children);
  return { mark: kind ?? 'line', marks, axes, grids, extras, tooltip, legends, mixed };
}

function plotRect(model: ChartModel<unknown> | PolarModel): Rect {
  return cartesian(model) ? model.plot : { x: 0, y: 0, width: model.width, height: model.height };
}

export function Chart<T>({
  data, series = empty, x, mark: explicit, xScale, yScale, orientation, stack, xDomain, yDomain, yNice,
  yIncludeZero, xTickCount, yTickCount, bandPadding, xFormat, yFormat, valueFormat, margin, height = 300,
  width = 'auto', aspectRatio, initialWidth = 640, title, description, xLabel, yLabel, table = 'sr-only',
  renderTableToggle, interactive = true, locale = 'en-US', timeZone = 'UTC', messages: overrides,
  animate = true, animationDuration, animationEasing, downsample = true, hiddenSeries,
  defaultHiddenSeries = empty, nameKey, dataKey, className, onActiveChange, onPointClick, onHiddenSeriesChange,
  children,
}: ChartProps<T>) {
  const root = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const id = `noir-${useId()}`;
  const ids = useMemo(() => ({ chart: id, desc: `${id}-desc`, table: `${id}-table`, clip: `${id}-clip` }), [id]);
  const [measured, setMeasured] = useState<number>();
  const auto = width === 'auto';
  const ratio = auto && aspectRatio && Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 0;
  const outerWidth = finiteSize(auto ? measured ?? initialWidth : width);
  const outerHeight = finiteSize(ratio ? outerWidth / ratio : height);
  const tokens = useTokens(root);
  const [localHidden, setLocalHidden] = useState(defaultHiddenSeries);
  const hidden = hiddenSeries ?? localHidden;
  const layer = useMemo(() => slots(children, explicit), [children, explicit]);
  const { mark, marks, axes, grids, tooltip, legends } = layer;
  const polar = mark === 'pie' || mark === 'radial';
  const pie = mark === 'pie' ? marks[0]?.props as PieProps<T> | undefined : undefined;
  const radial = mark === 'radial' ? marks[0]?.props as RadialBarProps<T> | undefined : undefined;
  const p = pie ?? radial;
  const polarName = p?.nameKey ?? nameKey;
  const polarValue = p?.dataKey ?? dataKey;
  const innerRadius = p?.innerRadius;
  const startAngle = p?.startAngle;
  const endAngle = p?.endAngle;
  const cornerRadius = p?.cornerRadius;
  const padAngle = pie?.padAngle;
  const sort = pie?.sort;
  const max = radial?.max;
  const ringGap = radial?.ringGap;
  const axisPositions = axes.map(({ props }) => props.position).join(',');
  const axisFlags = useMemo(() => Object.fromEntries(axisPositions.split(',').map((position) => [position, true])), [axisPositions]);
  const categoryAxis = (axis: AxisProps) => (orientation === 'horizontal') === (axis.position === 'left' || axis.position === 'right');
  const visualX = xLabel ?? axes.find(({ props }) => props.label && categoryAxis(props))?.props.label;
  const visualY = yLabel ?? axes.find(({ props }) => props.label && !categoryAxis(props))?.props.label;
  const options = useMemo(() => ({ xFormat, yFormat, locale, timeZone }), [xFormat, yFormat, locale, timeZone]);
  const messages = useMemo(() => resolveMessages(overrides), [overrides]);
  const model = useMemo(() => {
    if (mark === 'pie' || mark === 'radial') {
      const name = toAccessor(polarName ?? missing);
      const byKey = new Map(series.map((entry) => [entry.key, entry]));
      const model = createPolarModel({
        data, kind: mark, value: polarValue ?? missing, name, width: outerWidth, height: outerHeight, hidden,
        innerRadius, padAngle: radians(padAngle), cornerRadius, startAngle: radians(startAngle),
        endAngle: radians(endAngle), sort, max, ringGap,
        colors: data.map((row, index) => byKey.get(String(name(row, index)))?.color ?? palette(index)),
        valueFormat: valueFormat ?? yFormat, locale, timeZone,
      });
      for (const item of model.items) Object.assign(item, { label: byKey.get(item.key)?.label ?? item.label });
      return model;
    }
    return createChartModel({
      data, series, x: x ?? missing, mark, width: outerWidth, height: outerHeight, hidden, orientation, stack,
      xScale, yScale, xDomain, yDomain, bandPadding, yNice, yIncludeZero, xTickCount, yTickCount, margin,
      ...options, valueFormat, axes: axisFlags, downsample,
    });
  }, [mark, data, series, x, hidden, outerWidth, outerHeight, orientation, stack, xScale, yScale, xDomain,
    yDomain, bandPadding, yNice, yIncludeZero, xTickCount, yTickCount, margin, options, valueFormat,
    axisFlags, downsample, polarName, polarValue, innerRadius, padAngle, cornerRadius, startAngle,
    endAngle, sort, max, ringGap, locale, timeZone]);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') {
      if (layer.mixed) console.warn('Chart supports one mark kind.');
      if (mark === 'bar' && xScale && xScale !== 'band') console.warn('Bar charts use a band scale.');
    }
  }, [layer.mixed, mark, xScale]);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element || !auto) return;
    let frame = 0;
    setMeasured(finiteSize(element.getBoundingClientRect().width));
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const next = finiteSize(entry.contentBoxSize?.[0]?.inlineSize ?? entry.contentRect.width);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setMeasured(next));
    });
    observer.observe(element);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [auto]);

  const [selection, setSelection] = useState<ActivePoint<T> | null>(null);
  const selectedRef = useRef<ActivePoint<T> | null>(null);
  const [emphasis, setEmphasis] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const announcementValue = useRef('');
  const liveFrame = useRef(0);
  const pointerFrame = useRef(0);
  const touchTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  const enabled = interactive && model.status === 'ok';
  const polarVisible = useMemo(() => cartesian(model) ? [] : model.items.filter((item) => !item.hidden), [model]);
  const announce = (next: string) => {
    cancelAnimationFrame(liveFrame.current);
    if (next && next === announcementValue.current) {
      setAnnouncement('');
      liveFrame.current = requestAnimationFrame(() => setAnnouncement(next));
    } else setAnnouncement(next);
    announcementValue.current = next;
  };
  const setActive = (next: ActivePoint<T> | null) => {
    const previous = selectedRef.current;
    const changed = previous?.seriesKey !== next?.seriesKey || previous?.datumIndex !== next?.datumIndex;
    if (!changed && previous?.source === next?.source) return;
    selectedRef.current = next;
    setSelection(next);
    if (changed) onActiveChange?.(next);
  };
  const focusFor = (point: ActivePoint<T> | null): FocusState | null => {
    if (!point) return null;
    if (cartesian(model)) {
      const i = model.visibleSeries.findIndex((entry) => entry.key === point.seriesKey);
      return i < 0 ? null : { seriesIndex: i, datumIndex: point.datumIndex };
    }
    const i = polarVisible.findIndex((entry) => entry.index === point.datumIndex && entry.key === point.seriesKey);
    return i < 0 ? null : { seriesIndex: 0, datumIndex: i };
  };
  const pointFor = (focus: FocusState | null, source: ActivePoint<T>['source']): ActivePoint<T> | null => {
    if (!enabled || !focus) return null;
    const { datumIndex, seriesIndex } = focus;
    if (cartesian(model)) {
      const s = model.visibleSeries[seriesIndex];
      const point = s?.points[datumIndex];
      return point?.defined ? { seriesKey: s.key, seriesIndex, datumIndex, datum: data[datumIndex],
        x: model.xValues[datumIndex], value: point.value, source } : null;
    }
    const arc = model.arcs[datumIndex];
    const item = polarVisible[datumIndex];
    return arc && item && model.navModel.isDefined(0, datumIndex) ? {
      seriesKey: item.key, seriesIndex, datumIndex: item.index, datum: data[item.index],
      x: arc.key, value: arc.value, source,
    } : null;
  };
  const focus = focusFor(selection);
  const active = pointFor(focus, selection?.source ?? 'pointer');
  useEffect(() => {
    if (selection && !active) {
      setActive(null);
      if (selection.source === 'keyboard') announce('');
    }
  });
  useEffect(() => () => {
    cancelAnimationFrame(liveFrame.current);
    cancelAnimationFrame(pointerFrame.current);
    clearTimeout(touchTimeout.current);
  }, []);
  const toggleSeries = (key: string) => {
    const label = cartesian(model) ? model.series.find((entry) => entry.key === key)?.label
      : model.items.find((entry) => entry.key === key)?.label;
    if (label === undefined) return;
    const isHidden = hidden.includes(key);
    const next = isHidden ? hidden.filter((entry) => entry !== key) : [...hidden, key];
    if (hiddenSeries === undefined) setLocalHidden(next);
    onHiddenSeriesChange?.(next);
    if (interactive) announce(`${label} ${isHidden ? messages.shown : messages.hidden}`);
  };

  const anchor = (() => {
    if (!active || !focus) return null;
    if (cartesian(model)) {
      const point = model.visibleSeries[focus.seriesIndex]?.points[focus.datumIndex];
      return point?.defined ? { x: point.x, y: point.y } : null;
    }
    const arc = model.arcs[focus.datumIndex];
    return arc ? { x: model.center.x + arc.centroid.x, y: model.center.y + arc.centroid.y } : null;
  })();
  const context: InternalContext<T> = {
    model, active, hidden, reducedMotion: tokens.reduced, ids, setActive, toggleSeries, mark, data, stack,
    options, messages, emphasis, setEmphasis, anchor, tokens,
  };
  const clear = (keyboard = false) => {
    cancelAnimationFrame(pointerFrame.current);
    clearTimeout(touchTimeout.current);
    setActive(null);
    if (keyboard) announce('');
  };
  const keyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const { key } = event;
    if (isNavKey(key)) {
      event.preventDefault();
      cancelAnimationFrame(pointerFrame.current);
      clearTimeout(touchTimeout.current);
      const next = navigate(focusFor(selectedRef.current), key, model.navModel);
      const point = pointFor(next, 'keyboard');
      setActive(point);
      announce(next && point ? announcePoint({ model, focus: next, messages }) : '');
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      const point = pointFor(focusFor(selectedRef.current), 'keyboard');
      if (point) onPointClick?.(point);
    }
  };

  const hit = (clientX: number, clientY: number, source: ActivePoint<T>['source']) => {
    const target = svg.current;
    if (!target) return null;
    const matrix = target.getScreenCTM?.();
    const point = matrix ? new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse()) : target.getBoundingClientRect();
    const px = matrix ? point.x : clientX - point.x;
    const py = matrix ? point.y : clientY - point.y;
    const closest = model.hitIndex.find(px, py, mark === 'scatter' ? { maxDistance: 24 } : undefined);
    return pointFor(closest?.point ?? null, source);
  };
  const pointerMove = (event: PointerEvent<SVGRectElement>) => {
    const { clientX, clientY, pointerType } = event;
    if (pointerType === 'touch' && event.buttons === 0) return;
    cancelAnimationFrame(pointerFrame.current);
    pointerFrame.current = requestAnimationFrame(() => setActive(hit(clientX, clientY, pointerType === 'touch' ? 'touch' : 'pointer')));
  };
  const box = plotRect(model);
  const sparkline = className?.split(/\s+/).includes('noir-sparkline');
  const kind = sparkline ? 'sparkline' : mark === 'pie' && innerRadius ? 'donut' : mark;
  const accessibleName = useMemo(() => description ?? describeChart({
    kind, model, title, xLabel: visualX || undefined, yLabel: visualY, messages,
  }), [description, kind, model, title, visualX, visualY, messages]);
  const duration = animationDuration ?? tokens.duration;
  const easing = useMemo(() => parseEasing(animationEasing ?? '') ?? tokens.easing, [animationEasing, tokens.easing]);
  const motion = {
    enabled: animate && !tokens.reduced && duration > 0,
    ready: (!auto || measured !== undefined) && model.status !== 'zero-size',
    layout: `${outerWidth}:${outerHeight}:${tokens.radius}:${mark}`,
    duration, easing,
    enterDuration: mark === 'scatter' ? 640 : sparkline ? duration * 1.5
      : mark === 'bar' ? duration + 240 : duration * 2 + (mark === 'pie' ? 0 : 400),
  };
  const cursor = tooltip?.props.cursor ?? (polar || !tooltip ? 'none' : mark === 'bar' ? 'band' : 'line');
  const showDot = (mark === 'line' || mark === 'area') && marks.some((element) => element.props.dots !== 'none');
  return <Context.Provider value={context as InternalContext<unknown>}>
    <div ref={root} className={className ? `noir-chart ${className}` : 'noir-chart'}
      data-slot="chart" data-status={model.status} data-input={active?.source === 'touch' ? 'pointer' : active?.source}
      style={{ '--chart-height': `${outerHeight}px`, height: ratio ? undefined : outerHeight, width: auto ? undefined : outerWidth,
        position: 'relative', aspectRatio: ratio || undefined } as CSSProperties}>
      {Children.toArray(legends.filter(({ props }) => props.position === 'top'))}
      <svg ref={svg} data-slot="chart-svg" role="img" aria-label={accessibleName} aria-describedby={interactive ? ids.desc : undefined}
        aria-roledescription={enabled ? 'interactive chart' : undefined} tabIndex={enabled ? 0 : undefined}
        width="100%" height={outerHeight} viewBox={`0 0 ${outerWidth} ${outerHeight}`} preserveAspectRatio="xMidYMid meet"
        focusable="false" onKeyDown={enabled ? keyDown : undefined} onBlur={enabled ? () => clear(true) : undefined}>
        {model.status !== 'zero-size' && <>
          <defs><clipPath id={ids.clip}><rect x={q(box.x)} y={q(box.y)} width={q(box.width)} height={q(box.height)} /></clipPath></defs>
          {Children.toArray(grids)}
          <g data-slot="chart-marks" clipPath={`url(#${ids.clip})`}>
            <MarkLayer elements={marks} root={svg} motion={motion} />
            {model.status === 'ok' && Children.toArray(layer.extras)}
          </g>
          {Children.toArray(axes)}
          {model.status !== 'ok' && <text data-slot="chart-empty" x={q(box.x + box.width / 2)} y={q(box.y + box.height / 2)}
            textAnchor="middle" dominantBaseline="central">{model.status === 'all-hidden' ? messages.allHidden : messages.noData}</text>}
          <Cursor mode={cursor} dot={showDot} />
          {enabled && <rect data-slot="chart-overlay" fill="transparent" style={{ touchAction: 'pan-y' }}
            x={q(box.x)} y={q(box.y)} width={q(box.width)} height={q(box.height)}
            onPointerMove={pointerMove} onPointerDown={(event) => {
              if (event.pointerType !== 'touch') return;
              clearTimeout(touchTimeout.current);
              event.currentTarget.setPointerCapture?.(event.pointerId);
              setActive(hit(event.clientX, event.clientY, 'touch'));
            }} onPointerUp={(event) => {
              if (event.pointerType === 'touch') touchTimeout.current = setTimeout(clear, 1500);
            }}
            onPointerLeave={(event) => { if (event.pointerType !== 'touch') clear(); }}
            onPointerCancel={() => clear()}
            onClick={(event) => {
              const source = (event.nativeEvent as MouseEvent & { pointerType?: string }).pointerType;
              const next = hit(event.clientX, event.clientY, source === 'touch' ? 'touch' : 'pointer');
              if (next) onPointClick?.(next);
            }} />}
        </>}
      </svg>
      {polar && <Center pie={pie as PieProps<unknown>} radial={radial as RadialBarProps<unknown>} />}
      {interactive && tooltip}
      {Children.toArray(legends.filter(({ props }) => props.position !== 'top'))}
      {interactive && <p id={ids.desc} className="noir-sr-only sr-only" data-slot="chart-desc">{messages.keyboardHint}</p>}
      {interactive && <div className="noir-sr-only sr-only" data-slot="chart-live" aria-live="polite" aria-atomic="true">{announcement}</div>}
      <Table mode={table} title={title} xLabel={visualX || undefined} render={renderTableToggle} />
    </div>
  </Context.Provider>;
}
