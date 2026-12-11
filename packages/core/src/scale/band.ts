import { clamp } from '../number.js';

/** A categorical key, compared after string conversion. */
export type BandKey = string | number;

/** Parameters for a discrete scale with bands. */
export interface BandScaleOptions {
  domain: readonly BandKey[];
  range: readonly [number, number];
  paddingInner?: number;
  paddingOuter?: number;
  align?: number;
  round?: boolean;
}

/** Immutable discrete scale describing category slots and their widths. */
export interface BandScale {
  readonly type: 'band';
  readonly domain: readonly BandKey[];
  readonly range: readonly [number, number];
  readonly bandwidth: number;
  readonly step: number;
  /** Map a category to the start of its band. */
  map(key: BandKey): number;
  /** Map a category to the middle of its band. */
  center(key: BandKey): number;
  /** Return the domain index, or -1 for an unknown key. */
  indexOf(key: BandKey): number;
  /** Find the category whose step slot contains a pixel. */
  invert(pixel: number): BandKey | undefined;
  /** Return a copy of the deduplicated domain. */
  ticks(): BandKey[];
}

/** Parameters for a zero-width category scale. */
export interface PointScaleOptions {
  domain: readonly BandKey[];
  range: readonly [number, number];
  padding?: number;
  align?: number;
  round?: boolean;
}

/** Immutable discrete scale with one zero-width point per category. */
export interface PointScale extends Omit<BandScale, 'type'> {
  readonly type: 'point';
}

/** Construct a band scale with stable category order. */
export function createBandScale(options: BandScaleOptions): BandScale {
  const {
    range: [r0, r1],
    round = false,
  } = options;
  const inner = clamp(options.paddingInner ?? 0.2, 0, 1);
  const outer = Math.max(0, options.paddingOuter ?? 0.1);
  const align = clamp(options.align ?? 0.5, 0, 1);
  const domain: BandKey[] = [];
  const indices = new Map<string, number>();
  for (const key of options.domain) {
    const id = String(key);
    if (indices.has(id)) continue;
    indices.set(id, domain.length);
    domain.push(key);
  }
  const n = domain.length;
  const reversed = r0 > r1;
  const span = Math.abs(r1 - r0);
  let step = n ? span / Math.max(1, n - inner + 2 * outer) : 0;
  if (round) step = Math.floor(step);
  let start = Math.min(r0, r1) + (span - step * (n - inner)) * align;
  let bandwidth = step * (1 - inner);
  if (round) {
    start = Math.round(start);
    bandwidth = Math.round(bandwidth);
  }
  const indexOf = (key: BandKey) => indices.get(String(key)) ?? -1;
  function map(key: BandKey): number {
    const i = indexOf(key);
    return i < 0 ? NaN : start + step * (reversed ? n - 1 - i : i);
  }
  return Object.freeze({
    type: 'band',
    domain: Object.freeze(domain),
    range: Object.freeze([r0, r1] as const),
    bandwidth,
    step,
    indexOf,
    map,
    center: (key: BandKey) => map(key) + bandwidth / 2,
    invert(pixel: number) {
      if (!n || Number.isNaN(pixel)) return undefined;
      if (!step) return domain[0];
      const slot = clamp(
        Math.round((pixel - start - bandwidth / 2) / step),
        0,
        n - 1,
      );
      return domain[reversed ? n - 1 - slot : slot];
    },
    ticks: () => domain.slice(),
  });
}

/** Construct a point scale for categorical line, area or scatter data. */
export function createPointScale(options: PointScaleOptions): PointScale {
  const band = createBandScale({
    ...options,
    align: new Set(options.domain.map(String)).size === 1 ? 0.5 : options.align,
    paddingInner: 1,
    paddingOuter: options.padding ?? 0.5,
  });
  return Object.freeze({ ...band, type: 'point', center: band.map });
}
