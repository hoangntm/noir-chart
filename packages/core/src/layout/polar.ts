import { createNumberFormatter } from '../format.js';
import type { NumberFormat } from '../format.js';
import { hasArcArea } from '../geometry/arc.js';
import { pieArcs, radialBars } from '../geometry/polar.js';
import type { PieArc, RadialBar } from '../geometry/polar.js';
import { createHitIndex } from '../hit.js';
import type { HitIndex } from '../hit.js';
import { polarNavModel } from '../nav.js';
import type { NavModel } from '../nav.js';
import { clamp, roundTo, toNumber } from '../number.js';
import type { BandKey } from '../scale/band.js';
import { toAccessor } from '../types.js';
import type { KeyOrAccessor, Maybe, Point } from '../types.js';
import { chartStatus, defaultColor } from './chart.js';

/** Data and ring geometry options for a pie or radial chart. */
export interface PolarModelInput<T> {
  data: readonly T[];
  value: KeyOrAccessor<T, Maybe<number>>;
  name: KeyOrAccessor<T, Maybe<BandKey>>;
  kind: 'pie' | 'radial';
  width: number;
  height: number;
  hidden?: readonly string[];
  innerRadius?: number;
  padAngle?: number;
  cornerRadius?: number;
  startAngle?: number;
  endAngle?: number;
  sort?: 'none' | 'asc' | 'desc';
  max?: number;
  ringGap?: number;
  colors?: readonly string[];
  valueFormat?: NumberFormat;
  locale?: string;
  timeZone?: string;
  inset?: number;
  precision?: number;
}

/** Polar chart geometry, legend items, formatters and interaction model. */
export interface PolarModel {
  readonly width: number;
  readonly height: number;
  readonly center: Point;
  readonly outerRadius: number;
  readonly innerRadius: number;
  readonly status: 'ok' | 'empty' | 'no-defined' | 'all-hidden' | 'zero-size';
  readonly items: readonly {
    key: string;
    label: string;
    color: string;
    hidden: boolean;
    index: number;
  }[];
  readonly arcs: readonly (PieArc | RadialBar)[];
  readonly total: number;
  readonly hitIndex: HitIndex;
  readonly navModel: NavModel;
  readonly format: {
    value: (v: Maybe<number>) => string;
    percent: (f: number) => string;
  };
}

/** Compute polar geometry and interactions for the currently visible categories. */
export function createPolarModel<T>(input: PolarModelInput<T>): PolarModel {
  const { data, kind, width, height, inset = 8, precision = 2 } = input;
  const radial = kind === 'radial';
  const value = toAccessor(input.value);
  const name = toAccessor(input.name);
  const hidden = new Set(input.hidden);
  const items = data.map((row, index) => {
    const raw = name(row, index);
    const key =
      typeof raw === 'string' ||
      (typeof raw === 'number' && Number.isFinite(raw))
        ? String(raw)
        : String(index);
    const color = input.colors?.length
      ? input.colors[index % input.colors.length]
      : defaultColor(index);
    return { key, label: key, color, index, hidden: hidden.has(key) };
  });
  const visible = items
    .filter((item) => !item.hidden)
    .map((item) => ({
      ...item,
      value: toNumber(value(data[item.index], item.index)),
    }));
  let total = 0;
  let largest = 0;
  for (const row of visible) {
    const positive = Math.max(0, row.value ?? 0);
    total += positive;
    largest = Math.max(largest, positive);
  }
  const q = (n: number) => roundTo(n, precision);
  const outerRadius = q(Math.max(0, Math.min(width, height) / 2 - inset));
  const innerRadius = q(
    outerRadius * clamp(input.innerRadius ?? (radial ? 0.6 : 0), 0, 0.95),
  );
  const center = { x: q(width / 2), y: q(height / 2) };
  const zero = !(width > 0 && height > 0 && outerRadius > 0);
  const max = input.max ?? (largest || 1);
  const options = {
    ...input,
    innerRadius,
    outerRadius,
    max,
    value: (row: (typeof visible)[number]) => row.value,
    key: (row: (typeof visible)[number]) => row.key,
  };
  const arcs = radial
    ? radialBars(visible, options)
    : pieArcs(visible, options);
  const focusable = arcs.map((arc) => !zero && !!arc.d && hasArcArea(arc));
  const hitIndex = createHitIndex(
    arcs.flatMap((arc) =>
      focusable[arc.index]
        ? [
            {
              datumIndex: arc.index,
              seriesIndex: 0,
              x: q(center.x + arc.centroid.x),
              y: q(center.y + arc.centroid.y),
            },
          ]
        : [],
    ),
    { mode: 'radial', arcs, center },
  );
  const hasTrack = arcs.some(
    (arc) =>
      'trackD' in arc &&
      arc.defined &&
      !!arc.trackD &&
      arc.outerRadius > arc.innerRadius,
  );
  const model: PolarModel = {
    width,
    height,
    center,
    outerRadius,
    innerRadius,
    status: chartStatus(
      zero,
      data.length,
      visible.length,
      hitIndex.size > 0 || hasTrack,
    ),
    items,
    arcs,
    total,
    hitIndex,
    navModel: polarNavModel(arcs.length, (s, i) => s === 0 && !!focusable[i]),
    format: {
      value: createNumberFormatter(input.valueFormat, input),
      percent: createNumberFormatter({ style: 'percent' }, input),
    },
  };
  return Object.defineProperty(model, 'radialMax', {
    value: radial ? max : undefined,
  });
}
