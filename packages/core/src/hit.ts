import { isFiniteNumber, roundTo } from './number.js';
import type { BandKey, BandScale } from './scale/band.js';
import type { Orientation, Point } from './types.js';
import { fullTurn, paddingGap, paddingInset, turn } from './geometry/arc.js';

/** A pixel position with its owning series and datum indices. */
export interface HitPoint extends Point {
  readonly seriesIndex: number;
  readonly datumIndex: number;
}

/** Spatial semantics for a hit index. */
export type HitMode = 'x' | 'xy' | 'band' | 'radial';

/** Hit mode and optional category or sector geometry. */
export interface HitIndexOptions {
  mode: HitMode;
  categoryScale?: BandScale;
  orientation?: Orientation;
  arcs?: readonly {
    startAngle: number;
    endAngle: number;
    innerRadius: number;
    outerRadius: number;
    padAngle?: number;
    padRadius?: number;
    index: number;
    defined: boolean;
  }[];
  center?: Point;
}

/** Closest result, including the other series points in the selected column. */
export interface HitResult {
  readonly datumIndex: number;
  readonly point: HitPoint;
  readonly points: readonly HitPoint[];
  readonly distance: number;
}

/** Immutable spatial index built once for a layout. */
export interface HitIndex {
  readonly mode: HitMode;
  readonly size: number;
  /** Query the nearest eligible point within the optional distance. */
  find(
    x: number,
    y: number,
    options?: { maxDistance?: number },
  ): HitResult | undefined;
}

type Query = (x: number, y: number, max: number) => HitResult | undefined;

function order(a: HitPoint, b: HitPoint): number {
  return a.seriesIndex - b.seriesIndex || a.datumIndex - b.datumIndex;
}

function result(
  point: HitPoint,
  x: number,
  y: number,
  points = [point],
): HitResult {
  return {
    point: { ...point },
    datumIndex: point.datumIndex,
    points: points.map((p) => ({ ...p })),
    distance: Math.hypot(point.x - x, point.y - y),
  };
}

function append<K>(groups: Map<K, HitPoint[]>, key: K, point: HitPoint): void {
  const group = groups.get(key);
  if (group) group.push(point);
  else groups.set(key, [point]);
}

function columnHit(
  column: HitPoint[],
  x: number,
  y: number,
  horizontal: boolean,
): HitResult {
  const axis = horizontal ? 'x' : 'y';
  const value = horizontal ? x : y;
  let point = column[0];
  let distance = Math.abs(point[axis] - value);
  for (let i = 1; i < column.length; i++) {
    const p = column[i];
    const d = Math.abs(p[axis] - value);
    if (d < distance) {
      point = p;
      distance = d;
    }
  }
  return result(point, x, y, column);
}

function xQuery(points: HitPoint[]): Query {
  const groups = new Map<number, HitPoint[]>();
  for (const point of points) append(groups, roundTo(point.x), point);
  for (const group of groups.values()) group.sort(order);
  const xs = [...groups.keys()].sort((a, b) => a - b);
  return (x, y, max) => {
    let lo = 0;
    let hi = xs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (x <= xs[mid] / 2 + xs[mid + 1] / 2) hi = mid;
      else lo = mid + 1;
    }
    const column = groups.get(xs[lo]);
    if (!column) return undefined;
    const hit = columnHit(column, x, y, false);
    return hit.distance <= max ? hit : undefined;
  };
}

function bandQuery(
  points: HitPoint[],
  scale: BandScale,
  horizontal: boolean,
): Query {
  const grouped = new Map<BandKey, HitPoint[]>();
  const bySeries = new Map<number, HitPoint[]>();
  for (const p of points) append(bySeries, p.seriesIndex, p);
  for (const index of [...bySeries.keys()].sort((a, b) => a - b))
    for (const p of bySeries.get(index) ?? []) {
      const key = scale.invert(horizontal ? p.y : p.x);
      if (key !== undefined) append(grouped, key, p);
    }
  const lo = Math.min(...scale.range);
  const hi = Math.max(...scale.range);
  return (x, y, max) => {
    const pixel = horizontal ? y : x;
    const column = grouped.get(scale.invert(pixel) as BandKey);
    if (!column) return undefined;
    const hit = columnHit(column, x, y, horizontal);
    const distance =
      pixel < lo ? lo - pixel : pixel > hi ? pixel - hi : hit.distance;
    return distance <= max ? hit : undefined;
  };
}

type Bounds = readonly [
  left: number,
  top: number,
  right: number,
  bottom: number,
];
interface Quad {
  bounds: Bounds;
  points?: HitPoint[];
  children?: Quad[];
}

function quad(points: HitPoint[], depth = 0): Quad {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const p of points) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  }
  const bounds = [left, top, right, bottom] as const;
  if (points.length <= 8 || depth === 16 || (left === right && top === bottom))
    return { bounds, points };
  const x = left / 2 + right / 2;
  const y = top / 2 + bottom / 2;
  const groups: HitPoint[][] = [[], [], [], []];
  for (const p of points) groups[+(p.x > x) + 2 * +(p.y > y)].push(p);
  return {
    bounds,
    children: groups
      .filter((group) => group.length)
      .map((group) => quad(group, depth + 1)),
  };
}

function xyQuery(points: HitPoint[]): Query {
  const root = points.length > 256 ? quad(points) : undefined;
  return (x, y, max) => {
    let best: HitPoint | undefined;
    let distance = max;
    function scan(group: HitPoint[]) {
      for (const p of group) {
        const dx = Math.abs(p.x - x);
        const dy = Math.abs(p.y - y);
        if (dx > distance || dy > distance) continue;
        const d = Math.hypot(dx, dy);
        if (d < distance || (d === distance && (!best || order(p, best) < 0))) {
          distance = d;
          best = p;
        }
      }
    }
    function visit(node: Quad) {
      const [left, top, right, bottom] = node.bounds;
      if (
        Math.hypot(
          Math.max(left - x, x - right, 0),
          Math.max(top - y, y - bottom, 0),
        ) > distance
      )
        return;
      if (node.points) scan(node.points);
      else for (const child of node.children ?? []) visit(child);
    }
    if (root) visit(root);
    else scan(points);
    return best ? result(best, x, y) : undefined;
  };
}

function radialQuery(points: HitPoint[], options: HitIndexOptions): Query {
  const center = options.center ?? { x: 0, y: 0 };
  const { x: cx, y: cy } = center;
  const byIndex = new Map(points.map((p) => [p.datumIndex, p]));
  const arcs = (options.arcs ?? [])
    .filter(
      (a) => a.defined && a.endAngle !== a.startAngle && a.outerRadius > 0,
    )
    .map((a) => {
      const span = a.endAngle - a.startAngle;
      const sweep = Math.abs(span) >= fullTurn ? turn : Math.abs(span);
      return {
        ...a,
        sweep,
        direction: Math.sign(span),
        gap: sweep === turn ? 0 : paddingGap(a),
      };
    });
  return (x, y, max) => {
    const radius = Math.hypot(x - cx, y - cy);
    const angle = Math.atan2(x - cx, cy - y);
    let best: HitPoint | undefined;
    let excess = Infinity;
    for (const a of arcs) {
      const offset =
        (((a.direction * (angle - a.startAngle)) % turn) + turn) % turn;
      const inset = paddingInset(a.gap, radius, a.sweep);
      if (
        radius < a.innerRadius ||
        radius > a.outerRadius + 8 ||
        offset < inset ||
        offset > a.sweep - inset ||
        (inset > 0 && inset * 2 >= a.sweep)
      )
        continue;
      const p = byIndex.get(a.index);
      const outside = Math.max(0, radius - a.outerRadius);
      if (p && outside < excess) {
        best = p;
        excess = outside;
      }
    }
    if (!best) return undefined;
    const hit = result(best, x, y);
    return hit.distance <= max ? hit : undefined;
  };
}

/** Build a reusable spatial index, ignoring points with non-finite pixel coordinates. */
export function createHitIndex(
  points: readonly HitPoint[],
  options: HitIndexOptions,
): HitIndex {
  const valid = points
    .filter((p) => isFiniteNumber(p.x) && isFiniteNumber(p.y))
    .map((p) => ({ ...p }));
  const { mode, categoryScale } = options;
  const query =
    mode === 'xy'
      ? xyQuery(valid)
      : mode === 'radial'
        ? radialQuery(valid, options)
        : mode === 'band'
          ? categoryScale &&
            bandQuery(
              valid,
              categoryScale,
              options.orientation === 'horizontal',
            )
          : xQuery(valid);
  return Object.freeze({
    mode,
    size: valid.length,
    find(x: number, y: number, { maxDistance = Infinity } = {}) {
      return isFiniteNumber(x) && isFiniteNumber(y) && maxDistance >= 0
        ? query?.(x, y, maxDistance)
        : undefined;
    },
  });
}

/** Find a nearest point in one call. Reuse an index for repeated queries. */
export function findNearestPoint(
  points: readonly HitPoint[],
  target: Point,
  options: HitIndexOptions & { maxDistance?: number },
): HitResult | undefined {
  return createHitIndex(points, options).find(target.x, target.y, options);
}
