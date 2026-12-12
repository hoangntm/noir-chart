import { clamp } from './number.js';
import type { Orientation } from './types.js';

/** Indices of the active visible series and datum. */
export interface FocusState {
  readonly seriesIndex: number;
  readonly datumIndex: number;
}

/** Points available to keyboard navigation. */
export interface NavModel {
  readonly seriesCount: number;
  readonly datumCount: number;
  /** Return whether the visible series has a navigable point at the datum index. */
  isDefined(seriesIndex: number, datumIndex: number): boolean;
  readonly orientation: Orientation;
}

/** Keyboard keys recognized by the navigation reducer. */
export type NavKey =
  | 'ArrowLeft'
  | 'ArrowRight'
  | 'ArrowUp'
  | 'ArrowDown'
  | 'Home'
  | 'End'
  | 'PageUp'
  | 'PageDown'
  | 'Escape';

interface PolarNavModel extends NavModel {
  readonly polar: true;
}

const scatterOrder = /* @__PURE__ */ Symbol();
type NavigationOrder = { order: readonly number[]; rank: readonly number[] };
type ScatterNavModel = NavModel & { [scatterOrder]?: NavigationOrder };

export function navigationOrder(model: NavModel): NavigationOrder | undefined {
  return (model as ScatterNavModel)[scatterOrder];
}

export function navByX(model: NavModel, x: readonly number[]): ScatterNavModel {
  const order = x.map((_, i) => i);
  const rank: number[] = [];
  const coordinate = (i: number) => (Number.isFinite(x[i]) ? x[i] : Infinity);
  order.sort((a, b) => coordinate(a) - coordinate(b) || a - b);
  order.forEach((datum, index) => {
    rank[datum] = index;
  });
  return { ...model, [scatterOrder]: { order, rank } };
}

export function polarNavModel(
  datumCount: number,
  isDefined: NavModel['isDefined'],
): NavModel {
  const model: PolarNavModel = {
    seriesCount: 1,
    datumCount,
    orientation: 'vertical',
    isDefined,
    polar: true,
  };
  return model;
}

/** Report whether a keyboard key is handled by chart navigation. */
export function isNavKey(key: string): key is NavKey {
  return [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Home',
    'End',
    'PageUp',
    'PageDown',
    'Escape',
  ].includes(key);
}

/** Move the active point by one keyboard action, skipping undefined points. */
export function navigate(
  state: FocusState | null,
  key: NavKey,
  model: NavModel,
): FocusState | null {
  if (!isNavKey(key)) return state;
  const { seriesCount, datumCount, orientation } = model;
  const { order, rank } = navigationOrder(model) ?? {};
  if (key === 'Escape' || !seriesCount || !datumCount) return null;
  const horizontal = orientation === 'horizontal';
  const along = horizontal
    ? key === 'ArrowUp' || key === 'ArrowDown'
    : key === 'ArrowLeft' || key === 'ArrowRight';
  const polar = 'polar' in model;
  const arrow = key.startsWith('Arrow');
  const direction =
    key === 'ArrowLeft' ||
    key === 'ArrowUp' ||
    key === 'End' ||
    key === 'PageUp'
      ? -1
      : 1;

  function search(series: number, start: number, step: number): number {
    for (let i = start; i >= 0 && i < datumCount; i += step)
      if (model.isDefined(series, order?.[i] ?? i)) return i;
    return -1;
  }
  function nearest(series: number, index: number): number {
    const left = search(series, index, -1);
    const right = search(series, index, 1);
    return left >= 0 && (right < 0 || index - left <= right - index)
      ? left
      : right;
  }
  function focus(seriesIndex: number, index: number): FocusState {
    return { seriesIndex, datumIndex: order?.[index] ?? index };
  }

  let seriesIndex = state ? clamp(state.seriesIndex, 0, seriesCount - 1) : 0;
  const datum = state ? clamp(state.datumIndex, 0, datumCount - 1) : -1;
  let index = state ? nearest(seriesIndex, rank?.[datum] ?? datum) : -1;
  if (index < 0) {
    const step = arrow && !along && !polar ? 1 : direction;
    for (seriesIndex = 0; seriesIndex < seriesCount; seriesIndex++) {
      index = search(seriesIndex, step > 0 ? 0 : datumCount - 1, step);
      if (index >= 0) return focus(seriesIndex, index);
    }
    return null;
  }
  if (arrow && !along && !polar) {
    for (
      let s = seriesIndex + direction;
      s >= 0 && s < seriesCount;
      s += direction
    ) {
      const candidate = nearest(s, index);
      if (candidate >= 0) return focus(s, candidate);
    }
  } else {
    const page = key === 'PageDown' || key === 'PageUp';
    const start =
      key === 'Home'
        ? 0
        : key === 'End'
          ? datumCount - 1
          : page
            ? clamp(
                index + direction * Math.max(1, Math.round(datumCount / 10)),
                0,
                datumCount - 1,
              )
            : index + direction;
    let candidate = search(seriesIndex, start, direction);
    if (candidate < 0 && page)
      candidate = search(seriesIndex, start, -direction);
    if (candidate >= 0) index = candidate;
  }
  return focus(seriesIndex, index);
}
