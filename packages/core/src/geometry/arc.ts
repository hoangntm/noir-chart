import { clamp, fmt, roundTo } from '../number.js';
import { pair } from '../path/line.js';
import type { Coordinate } from '../path/line.js';
import type { Point } from '../types.js';

export const turn = 2 * Math.PI;
export const fullTurn = turn - 1e-6;
const epsilon = 1e-12;

/** Radii, angular bounds and padding for an origin-centered annular sector. */
export interface ArcOptions {
  innerRadius: number;
  outerRadius: number;
  startAngle: number;
  endAngle: number;
  padAngle?: number;
  padRadius?: number;
  cornerRadius?: number;
  precision?: number;
}

function polar(r: number, a: number): Point {
  return { x: r * Math.sin(a), y: -r * Math.cos(a) };
}

function bearing(p: Point): number {
  return Math.atan2(p.x, -p.y);
}

function renderArc(
  r: number,
  large: boolean,
  sweep: boolean,
  point: Point,
  f: Coordinate,
): string {
  const rad = f(r);
  return (
    'A' +
    rad +
    ',' +
    rad +
    ',0,' +
    +large +
    ',' +
    +sweep +
    ',' +
    pair(point.x, point.y, f)
  );
}

function circle(
  r: number,
  angle: number,
  sweep: boolean,
  f: Coordinate,
): string {
  const start = polar(r, angle);
  return (
    'M' +
    pair(start.x, start.y, f) +
    renderArc(r, false, sweep, { x: -start.x, y: -start.y }, f) +
    renderArc(r, false, sweep, start, f) +
    'Z'
  );
}

interface Corner {
  edge: Point;
  circle: Point;
  center: Point;
}

function corner(
  inner: Point,
  outer: Point,
  radius: number,
  r: number,
  outside: boolean,
  side: number,
): Corner | undefined {
  const length = Math.hypot(outer.x - inner.x, outer.y - inner.y);
  if (length <= epsilon) return undefined;
  const dx = (outer.x - inner.x) / length;
  const dy = (outer.y - inner.y) / length;
  const nx = -dy * side * r;
  const ny = dx * side * r;
  const x = inner.x + nx;
  const y = inner.y + ny;
  const centerRadius = radius + (outside ? -r : r);
  const perpendicular = x * dy - y * dx;
  const clearance = centerRadius - Math.abs(perpendicular);
  const tolerance = centerRadius * epsilon;
  if (clearance < -tolerance || centerRadius <= epsilon) return undefined;
  const along =
    (clearance > tolerance
      ? Math.sqrt(clearance * (centerRadius + Math.abs(perpendicular)))
      : 0) -
    (x * dx + y * dy);
  const center = { x: x + dx * along, y: y + dy * along };
  return {
    center,
    edge: { x: center.x - nx, y: center.y - ny },
    circle: {
      x: (center.x * radius) / centerRadius,
      y: (center.y * radius) / centerRadius,
    },
  };
}

function angularDelta(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function cornerArc(
  c: Corner,
  fromEdge: boolean,
  size: number,
  cw: boolean,
  f: Coordinate,
): string {
  const from = fromEdge ? c.edge : c.circle;
  const to = fromEdge ? c.circle : c.edge;
  const ax = from.x - c.center.x;
  const ay = from.y - c.center.y;
  const bx = to.x - c.center.x;
  const by = to.y - c.center.y;
  const cross = ax * by - ay * bx;
  const halfTurn =
    Math.abs(cross) <= size ** 2 * epsilon && ax * bx + ay * by < 0;
  return renderArc(size, halfTurn || (cw ? cross < 0 : cross > 0), cw, to, f);
}

export function paddingGap(
  arc: Pick<
    ArcOptions,
    'innerRadius' | 'outerRadius' | 'padAngle' | 'padRadius'
  >,
): number {
  return (
    (arc.padRadius ?? Math.hypot(arc.innerRadius, arc.outerRadius)) *
    Math.sin(Math.max(0, arc.padAngle ?? 0) / 2)
  );
}

export function paddingInset(
  gap: number,
  radius: number,
  span: number,
): number {
  return gap > 0 ? Math.min(span / 2, Math.asin(clamp(gap / radius, 0, 1))) : 0;
}

export function hasArcArea(arc: ArcOptions): boolean {
  const span = Math.abs(arc.endAngle - arc.startAngle);
  return (
    arc.outerRadius > arc.innerRadius &&
    (span >= fullTurn ||
      span > 2 * paddingInset(paddingGap(arc), arc.outerRadius, span))
  );
}

export function hitInset(
  arc: ArcOptions,
  gap: number,
  radius: number,
  span: number,
): number {
  const half = span / 2;
  const inner = arc.innerRadius;
  if (gap <= 0 || paddingInset(gap, inner, span) < half)
    return paddingInset(gap, radius, span);
  // In the start edge's frame, its outer endpoint is (x, gap).
  // Its inner endpoint has collapsed to the bisector, so the edge is tilted.
  const outer = arc.outerRadius;
  const x = Math.sqrt(outer ** 2 - gap ** 2);
  const angle = Math.atan2(
    gap - inner * Math.sin(half),
    x - inner * Math.cos(half),
  );
  const distance = gap * Math.cos(angle) - x * Math.sin(angle);
  const r = Math.min(radius, outer);
  return r ? angle + Math.asin(clamp(distance / r, -1, 1)) : angle;
}

function roundEdge(
  inner: readonly [Point, Point],
  outer: readonly [Point, Point],
  radius: number,
  r: number,
  outside: boolean,
  a: number,
  b: number,
  direction: number,
) {
  const edge = outside ? outer : inner;
  if (radius <= epsilon || Math.abs(b - a) <= epsilon) return undefined;
  function fit(size: number) {
    const first = corner(inner[0], outer[0], radius, size, outside, direction);
    const last = corner(inner[1], outer[1], radius, size, outside, -direction);
    if (!first || !last) return undefined;
    const span =
      Math.abs(b - a) -
      direction *
        (angularDelta(bearing(first.circle), bearing(edge[0])) +
          angularDelta(bearing(edge[1]), bearing(last.circle)));
    if (span < -epsilon) return undefined;
    return { first, last, size, span };
  }

  const full = fit(r);
  if (full) return full;
  let lo = 0;
  let hi = r;
  let best: ReturnType<typeof fit>;
  // Find the largest corner whose tangent points do not cross on the circular edge.
  for (let i = 0; i < 36; i++) {
    const mid = (lo + hi) / 2;
    const candidate = fit(mid);
    if (candidate) {
      lo = mid;
      best = candidate;
    } else hi = mid;
  }
  return best;
}

/** Draw a padded annular sector with optional circular corners. */
export function arcPath(options: ArcOptions): string {
  const { startAngle: start, endAngle: end, precision = 2 } = options;
  const hi = Math.max(options.outerRadius, options.innerRadius);
  const lo = Math.max(0, Math.min(options.outerRadius, options.innerRadius));
  const span = Math.abs(end - start);
  if (!Number.isFinite(hi) || !Number.isFinite(span) || hi <= 0 || span === 0)
    return '';
  const cw = end > start;
  const direction = cw ? 1 : -1;
  const f = (value: number) => fmt(value, precision);
  if (span >= fullTurn)
    return circle(hi, start, cw, f) + (lo ? circle(lo, start, !cw, f) : '');
  const gap = paddingGap({ ...options, innerRadius: lo, outerRadius: hi });
  const i = direction * paddingInset(gap, lo, span);
  const o = direction * paddingInset(gap, hi, span);
  const inner = [polar(lo, start + i), polar(lo, end - i)] as const;
  const outer = [polar(hi, start + o), polar(hi, end - o)] as const;
  const r = Math.min(options.cornerRadius ?? 0, (hi - lo) / 2);
  const out =
    r > 0
      ? roundEdge(inner, outer, hi, r, true, start + o, end - o, direction)
      : undefined;
  const inside =
    r > 0
      ? roundEdge(inner, outer, lo, r, false, start + i, end - i, direction)
      : undefined;
  const p = (point: Point) => pair(point.x, point.y, f);
  let d = 'M' + p(out ? out.first.edge : outer[0]);
  if (out) {
    d += cornerArc(out.first, true, out.size, cw, f);
    if (out.span > 1e-8)
      d += renderArc(hi, out.span > Math.PI, cw, out.last.circle, f);
    d += cornerArc(out.last, false, out.size, cw, f);
  } else if (span > 2 * Math.abs(o))
    d += renderArc(hi, span - 2 * Math.abs(o) > Math.PI, cw, outer[1], f);
  d += 'L' + p(inside ? inside.last.edge : inner[1]);
  if (inside) {
    d += cornerArc(inside.last, true, inside.size, cw, f);
    if (inside.span > 1e-8)
      d += renderArc(lo, inside.span > Math.PI, !cw, inside.first.circle, f);
    d += cornerArc(inside.first, false, inside.size, cw, f);
  } else if (lo && span > 2 * Math.abs(i))
    d += renderArc(lo, span - 2 * Math.abs(i) > Math.PI, !cw, inner[0], f);
  return d + 'Z';
}

/** Compute the midpoint of the angular and radial bounds, rounded to SVG precision. */
export function arcCentroid(options: ArcOptions): Point {
  const { innerRadius, outerRadius, startAngle, endAngle, precision } = options;
  const { x, y } = polar(
    innerRadius / 2 + outerRadius / 2,
    startAngle / 2 + endAngle / 2,
  );
  return { x: roundTo(x, precision), y: roundTo(y, precision) };
}
