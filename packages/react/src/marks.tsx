import { useMemo } from 'react';
import type { ReactElement, RefObject } from 'react';
import {
  arcCentroid, arcPath, areaPath, barRects, createLinearScale, extent, interpolateNumber,
  interpolatePoints, linePathFromPoints, lineSegments, matchByKey, progress, resamplePoints,
  symbolPath, toAccessor, toNumber,
} from '@noir-ui/chart-core';
import type { BarRect, Easing, LinearScale, LogScale, PieArc, Point, RadialBar as Ring, SeriesPoint } from '@noir-ui/chart-core';
import { cartesian, useInternal } from './context.js';
import type {
  AreaProps, BarProps, InternalContext, LineProps, Mark, PieProps, RadialBarProps, ScatterProps,
} from './context.js';
import { q } from './axes.js';
import { useScene } from './motion.js';
import type { MotionOptions } from './motion.js';

// Chart reads mark props before constructing the shared model.
export const Line: (props: LineProps) => null = () => null;
export const Area: (props: AreaProps) => null = () => null;
export const Bar: (props: BarProps) => null = () => null;
export const Scatter: <T>(props: ScatterProps<T>) => null = () => null;
export const Pie: <T>(props: PieProps<T>) => null = () => null;
export const RadialBar: <T>(props: RadialBarProps<T>) => null = () => null;

export const kinds = new Map<unknown, Mark>([
  [Line, 'line'], [Area, 'area'], [Bar, 'bar'], [Scatter, 'scatter'], [Pie, 'pie'], [RadialBar, 'radial'],
]);

type DrawPoint = Point & { y0: number };
type Shape =
  | { kind: 'line' | 'area'; runs: DrawPoint[][]; baseline: number; props: AreaProps; width?: number; pen?: Point }
  | { kind: 'bar'; rect: BarRect; base: number; horizontal: boolean; props: BarProps }
  | { kind: 'pie' | 'radial'; arc: PieArc | Ring; center: Point; props: PieProps<unknown> & RadialBarProps<unknown> }
  | { kind: 'scatter'; point: SeriesPoint; d: string; activeD: string; hollow: boolean; scale?: number };

interface Drawing {
  key: string;
  series: string;
  index: number;
  color: string;
  shape: Shape;
}

export type MarkElement = ReactElement<AreaProps & BarProps & ScatterProps<unknown> & PieProps<unknown> & RadialBarProps<unknown>>;
const selected = (keys: LineProps['dataKey'], key: string) => keys == null || (typeof keys === 'string' ? keys === key : keys.includes(key));
const varColor = (name: string, fallback: string) => `var(--chart-${name}, ${fallback})`;

function baselineAt(scale: LinearScale | LogScale, value: number) {
  const [a, b] = scale.domain;
  return scale.map(Math.min(Math.max(value, Math.min(a, b)), Math.max(a, b)));
}

function makeDrawings<T>(context: InternalContext<T>, elements: readonly MarkElement[]): Drawing[] {
  const { mark, model, data, stack, tokens } = context;
  if (model.status !== 'ok') return [];
  if (!cartesian(model)) {
    const props = elements[0]?.props ?? {};
    const visible = model.items.filter((item) => !item.hidden);
    return model.arcs.flatMap((arc) => {
      const item = visible[arc.index];
      return arc.d || ('trackD' in arc && arc.trackD) ? [{
        key: item.key, series: item.key, index: item.index, color: item.color,
        shape: { kind: mark as 'pie' | 'radial', arc, center: model.center, props },
      }] : [];
    });
  }
  const drawings: Drawing[] = [];
  for (const [elementIndex, element] of elements.entries()) {
    const props = element.props;
    const series = model.visibleSeries.filter((entry) => selected(props.dataKey, entry.key));
    const draw = (key: string, color: string, configIndex: number, shape: Shape, suffix = '') => {
      drawings.push({ key: JSON.stringify([element.key ?? elementIndex, key, suffix]), series: key, index: configIndex, color, shape });
    };
    if (mark === 'bar' && model.categoryScale.type === 'band') {
      const horizontal = model.orientation === 'horizontal';
      const baseline = baselineAt(model.valueScale, 0);
      const rects = barRects(data, {
        categoryScale: model.categoryScale, valueScale: model.valueScale,
        category: (_, index) => model.xValues[index] as string | number,
        series: series.map((s) => ({ key: s.key, value: (_, index) => s.points[index].value })),
        mode: stack === 'stacked' || stack === 'expand' ? stack : 'grouped',
        groupPadding: props.barGap, maxBarSize: props.maxBarSize, radius: props.radius ?? tokens.radius,
        orientation: model.orientation,
      });
      for (const rect of rects) {
        const s = series[rect.seriesIndex];
        const point = s.points[rect.datumIndex];
        const base = point.y0 ?? baseline;
        draw(s.key, s.color, s.configIndex, { kind: 'bar', rect, base, horizontal, props }, JSON.stringify([rect.category, rect.datumIndex]));
      }
      continue;
    }
    if (mark === 'scatter') {
      const accessor = props.sizeKey && toAccessor(props.sizeKey as NonNullable<ScatterProps<T>['sizeKey']>);
      const sizes = accessor ? data.map((row, index) => toNumber(accessor(row, index))) : [];
      const roots = sizes.map((v) => v === null || v < 0 ? null : Math.sqrt(v));
      const scale = createLinearScale({ domain: extent(roots) ?? [0, 1], range: props.sizeRange ?? [3, 16], clamp: true });
      for (const s of series) {
        const symbol = props.symbol === undefined || props.symbol === 'by-series' ? s.symbol : props.symbol;
        for (const point of s.points) {
          if (!point.defined) continue;
          const root = roots[point.datumIndex];
          const radius = root == null ? props.size ?? 4 : scale.map(root);
          draw(s.key, s.color, s.configIndex, {
            kind: 'scatter', point, d: symbolPath(symbol, radius), activeD: symbolPath(symbol, radius + 2), hollow: s.configIndex % 8 >= 4,
          }, String(point.datumIndex));
        }
      }
      continue;
    }
    if (mark !== 'line' && mark !== 'area') continue;
    const baseline = baselineAt(model.valueScale, props.baseline ?? 0);
    for (const s of series) {
      const points = s.drawIndices ? s.drawIndices.map((i) => s.points[i]) : s.points;
      const runs = lineSegments(points, {
        x: (p) => p.x, y: (p) => p.y, defined: (p) => p.defined, connectNulls: props.connectNulls,
      }).map((run) => run.map(({ x, y, index }) => ({ x, y, y0: model.stacked ? points[index].y0 ?? baseline : baseline })));
      if (runs.length) draw(s.key, s.color, s.configIndex, { kind: mark, runs, baseline, props });
    }
  }
  return drawings;
}

function arcFrame(shape: Extract<Shape, { arc: unknown }>, startAngle: number, endAngle: number): Shape {
  const arc = { ...shape.arc, startAngle, endAngle };
  const cornerRadius = shape.props.cornerRadius;
  arc.d = arcPath({ ...arc, cornerRadius });
  return { ...shape, arc };
}

function barFrame(shape: Extract<Shape, { rect: unknown }>, rect: BarRect): Shape {
  // The engine provides rounded end geometry for the settled frame.
  return { ...shape, rect: { ...rect, d: undefined } };
}

function collapsed(shape: Shape): Shape {
  if ('runs' in shape) return { ...shape, runs: shape.runs.map((run) => run.map((p) => ({ ...p, y: p.y0 }))) };
  if ('arc' in shape) return arcFrame(shape, shape.arc.startAngle, shape.arc.startAngle);
  if ('rect' in shape) return barFrame(shape, shape.horizontal
    ? { ...shape.rect, x: shape.base, width: 0 } : { ...shape.rect, y: shape.base, height: 0 });
  return { ...shape, scale: 0 };
}

function interpolateShape(from: Shape, to: Shape) {
  if ('runs' in from && 'runs' in to) {
    const a = from.runs.flat();
    const b = to.runs.flat();
    const count = Math.min(150, Math.max(a.length, b.length));
    const points = (p: readonly Point[]) => resamplePoints(p, count);
    const top = interpolatePoints(points(a), points(b));
    const bottom = interpolatePoints(points(a.map((p) => ({ x: p.x, y: p.y0 }))), points(b.map((p) => ({ x: p.x, y: p.y0 }))));
    return (t: number): Shape => {
      const baseline = bottom(t);
      return { ...to, runs: [top(t).map((p, i) => ({ ...p, y0: baseline[i].y }))] };
    };
  }
  if ('rect' in from && 'rect' in to) {
    const x = interpolateNumber(from.rect.x, to.rect.x);
    const y = interpolateNumber(from.rect.y, to.rect.y);
    const width = interpolateNumber(from.rect.width, to.rect.width);
    const height = interpolateNumber(from.rect.height, to.rect.height);
    return (t: number) => barFrame(to, { ...to.rect, x: x(t), y: y(t), width: width(t), height: height(t) });
  }
  if ('arc' in from && 'arc' in to) {
    const start = interpolateNumber(from.arc.startAngle, to.arc.startAngle);
    const end = interpolateNumber(from.arc.endAngle, to.arc.endAngle);
    const inner = interpolateNumber(from.arc.innerRadius, to.arc.innerRadius);
    const outer = interpolateNumber(from.arc.outerRadius, to.arc.outerRadius);
    return (t: number) => arcFrame({ ...to, arc: { ...to.arc, innerRadius: inner(t), outerRadius: outer(t) } }, start(t), end(t));
  }
  if ('point' in from && 'point' in to) {
    const point = interpolatePoints([from.point], [to.point]);
    const scale = interpolateNumber(from.scale ?? 1, to.scale ?? 1);
    return (t: number): Shape => ({ ...to, point: { ...to.point, ...point(t)[0] }, scale: scale(t) });
  }
  return () => to;
}

function morph(from: Drawing[], to: Drawing[]) {
  const keyed = (drawings: Drawing[]) => drawings.map((value) => ({ key: value.key, value }));
  const matches = matchByKey(keyed(from), keyed(to));
  const queue = new Map<string, ReturnType<typeof interpolateShape>>();
  for (const { prev, next } of matches.update) queue.set(next.key, interpolateShape(prev.value.shape, next.value.shape));
  for (const { key, value } of matches.enter) queue.set(key, interpolateShape(collapsed(value.shape), value.shape));
  for (const { key, value } of matches.exit) queue.set(key, interpolateShape(value.shape, collapsed(value.shape)));
  const drawings = [...to, ...matches.exit.map(({ value }) => value)];
  return (t: number) => drawings.map((item) => ({ ...item, shape: queue.get(item.key)!(t) }));
}

function transform(point: Point) { return `translate(${q(point.x)} ${q(point.y)})`; }

function renderShape(drawing: Drawing, context: InternalContext<unknown>, index: number) {
  const { shape, series, color } = drawing;
  const active = context.active;
  const chosen = series === active?.seriesKey;
  const surface = varColor('surface', 'white');
  if ('runs' in shape) {
    const { props, runs, kind } = shape;
    const curve = props.curve ?? 'linear';
    const id = `${context.ids.chart}-area-${index}`;
    const clip = `${id}-wipe`;
    const fill = props.fill ?? 'gradient';
    const dots = props.dots ?? 'active';
    const path = linePathFromPoints(runs, curve);
    return <>
      {shape.width !== undefined && cartesian(context.model) && <clipPath id={clip}>
        <rect x={q(context.model.plot.x)} y="0" width={q(shape.width)} height={q(context.model.height)} />
      </clipPath>}
      <g clipPath={shape.width === undefined ? undefined : `url(#${clip})`}>
        {kind === 'area' && fill !== 'none' && <>
          {fill === 'gradient' && <linearGradient id={id} x2="0" y2="1">
            <stop stopColor={color} stopOpacity={varColor('area-opacity', '0.3')} />
            <stop offset="1" stopColor={color} stopOpacity={varColor('area-opacity-end', '0')} />
          </linearGradient>}
          <path data-slot="chart-area" fill={fill === 'gradient' ? `url(#${id})` : color}
            fillOpacity={fill === 'solid' ? varColor('area-opacity', '0.3') : undefined}
            d={runs.map((run) => areaPath(run, { x: (p) => p.x, y1: (p) => p.y, y0: (p) => p.y0, curve })).join('')} />
        </>}
        {(kind === 'line' || props.stroke !== false) && <path data-slot="chart-line" d={path} fill="none" stroke={color}
          strokeWidth={props.strokeWidth === undefined ? undefined : q(props.strokeWidth)}
          strokeDasharray={varColor(`${drawing.index % 8 + 1}-dash`, 'none')}
          strokeLinecap="round" strokeLinejoin="round" />}
        {runs.flatMap((run, i) => dots === 'all' || run.length === 1
          ? run.map((p, j) => <circle data-slot="chart-dot" key={`${i}-${j}`} cx={q(p.x)} cy={q(p.y)}
            r={q(props.dotRadius ?? 3)} data-custom-radius={props.dotRadius === undefined ? undefined : ''} fill={color} stroke={surface} strokeWidth="1.5" />) : [])}
      </g>
      {shape.pen && <circle data-slot="chart-pen" cx={q(shape.pen.x)} cy={q(shape.pen.y)} r="3" fill={color} />}
    </>;
  }
  if ('rect' in shape) {
    const { rect, props } = shape;
    const dimmed = props.activeStyle !== 'none' && active && context.model.hitIndex.mode === 'band' && active.x !== rect.category;
    const attributes = {
      'data-slot': 'chart-bar', 'data-series': series, 'data-index': rect.datumIndex,
      'data-dimmed': dimmed ? '' : undefined, fill: color,
      stroke: context.stack && context.stack !== 'none' ? surface : undefined,
    };
    return rect.d ? <path {...attributes} d={rect.d} />
      : <rect {...attributes} x={q(rect.x)} y={q(rect.y)} width={q(rect.width)} height={q(rect.height)} />;
  }
  if ('arc' in shape) {
    const { arc, center, props } = shape;
    const offset = shape.kind === 'pie' && chosen ? props.activeOffset ?? 4 : 0;
    const shift = offset ? arcCentroid({ ...arc, innerRadius: offset, outerRadius: offset }) : { x: 0, y: 0 };
    return <g transform={transform(center)}>
      {'trackD' in arc && props.track !== false && <path data-slot="chart-track" d={arc.trackD} fill={varColor('track', 'currentColor')} />}
      {arc.d && <path data-slot={shape.kind === 'pie' ? 'chart-slice' : 'chart-ring'} d={arc.d} fill={color}
        transform={offset ? transform(shift) : undefined} stroke={shape.kind === 'pie' ? surface : undefined}
        strokeWidth={shape.kind === 'pie' ? 2 : undefined} />}
      {'overflow' in arc && arc.overflow && <path data-slot="chart-overflow" stroke={surface} strokeWidth="2"
        d={linePathFromPoints([[arcCentroid({ ...arc, endAngle: arc.startAngle, outerRadius: arc.innerRadius }),
          arcCentroid({ ...arc, endAngle: arc.startAngle, innerRadius: arc.outerRadius })]])} />}
    </g>;
  }
  if ('point' in shape) {
    const highlighted = chosen && active?.datumIndex === shape.point.datumIndex;
    return <path data-slot="chart-symbol" data-index={shape.point.datumIndex}
      transform={transform(shape.point) + (shape.scale === undefined ? '' : ` scale(${q(shape.scale)})`)}
      fill={shape.hollow ? 'none' : color} fillOpacity=".85" stroke={shape.hollow ? color : surface}
      strokeWidth={highlighted ? 2 : shape.hollow ? 1.5 : 1} d={highlighted ? shape.activeD : shape.d} />;
  }
}

export function MarkLayer({ elements, root, motion }: {
  elements: readonly MarkElement[]; root: RefObject<SVGSVGElement | null>; motion: MotionOptions;
}) {
  const context = useInternal();
  const { mark, model, data, stack, tokens, emphasis, active } = context;
  const target = useMemo(() => makeDrawings(context, elements), [mark, model, data, stack, tokens, elements]);
  const enter = useMemo(() => (items: Drawing[], easing: Easing) => {
    const ranked = [...items].sort((a, b) => ('point' in a.shape ? a.shape.point.x : 0) - ('point' in b.shape ? b.shape.point.x : 0));
    const rank = new Map(ranked.map((item, i) => [item.key, i]));
    const width = cartesian(model) ? model.plot.width : 0;
    const left = cartesian(model) ? model.plot.x : 0;
    const span = items.length > 1 ? items.length - 1 : 1;
    const stagger = items.map((item) => 'rect' in item.shape ? Math.min(240, 24 * item.shape.rect.datumIndex)
      : 'point' in item.shape ? 400 * (rank.get(item.key) ?? 0) / span
      : item.shape.kind === 'pie' ? 0 : Math.min(400, 80 * item.index));
    const tweens = items.map(({ shape }) => interpolateShape(collapsed(shape), shape));
    const sweepStart = items.reduce((start, { shape }) => 'arc' in shape
      ? Math.min(start, shape.arc.startAngle, shape.arc.endAngle) : start, Infinity);
    const settle = mark === 'scatter' ? 240 : motion.duration * (mark === 'bar' ? 1 : 2);
    return (_: number, elapsed: number) => items.map((item, i): Drawing => {
      const { shape } = item;
      const t = progress(elapsed - stagger[i], settle, easing);
      if ('runs' in shape) {
        const x = left + width * t;
        const points = shape.runs.flat();
        const nearest = items.length === 1 && t < 1
          ? points.reduce((a, b) => Math.abs(x - a.x) < Math.abs(x - b.x) ? a : b) : undefined;
        return { ...item, shape: { ...shape, width: width * t, pen: nearest && { x, y: nearest.y } } };
      }
      if (shape.kind === 'pie' && 'arc' in shape) {
        return { ...item, shape: arcFrame(shape, interpolateNumber(sweepStart, shape.arc.startAngle)(t), interpolateNumber(sweepStart, shape.arc.endAngle)(t)) };
      }
      return { ...item, shape: t >= 1 ? shape : tweens[i](t) };
    });
  }, [model, mark, motion.duration]);
  const frame = useScene(target, root, motion, enter, morph);
  const groups = new Map<string, Drawing[]>();
  for (const item of frame) {
    const group = groups.get(item.series) ?? [];
    if (!groups.has(item.series)) groups.set(item.series, group);
    group.push(item);
  }
  let index = 0;
  return [...groups].map(([key, drawings]) => {
    const highlight = emphasis ?? ((mark === 'pie' || mark === 'radial') ? active?.seriesKey : null);
    const dimmed = highlight != null && highlight !== key;
    return <g key={key} data-slot="chart-series" data-series={key} data-mark={mark}
      data-dimmed={dimmed ? '' : undefined} data-emphasis={highlight === key ? '' : undefined}>
      {drawings.map((item) => <g key={item.key}>{renderShape(item, context, index++)}</g>)}
    </g>;
  });
}
