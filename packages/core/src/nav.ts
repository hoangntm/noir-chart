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
      if (model.isDefined(series, i)) return i;
    return -1;
  }
  function nearest(series: number, index: number): number {
    const left = search(series, index, -1);
    const right = search(series, index, 1);
    return left >= 0 && (right < 0 || index - left <= right - index)
      ? left
      : right;
  }

  let seriesIndex = state ? clamp(state.seriesIndex, 0, seriesCount - 1) : 0;
  let datumIndex = state
    ? nearest(seriesIndex, clamp(state.datumIndex, 0, datumCount - 1))
    : -1;
  if (datumIndex < 0) {
    const step = arrow && !along && !polar ? 1 : direction;
    for (seriesIndex = 0; seriesIndex < seriesCount; seriesIndex++) {
      datumIndex = search(seriesIndex, step > 0 ? 0 : datumCount - 1, step);
      if (datumIndex >= 0) return { seriesIndex, datumIndex };
    }
    return null;
  }
  if (arrow && !along && !polar) {
    for (
      let s = seriesIndex + direction;
      s >= 0 && s < seriesCount;
      s += direction
    ) {
      const candidate = nearest(s, datumIndex);
      if (candidate >= 0) return { seriesIndex: s, datumIndex: candidate };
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
                datumIndex +
                  direction * Math.max(1, Math.round(datumCount / 10)),
                0,
                datumCount - 1,
              )
            : datumIndex + direction;
    let candidate = search(seriesIndex, start, direction);
    if (candidate < 0 && page)
      candidate = search(seriesIndex, start, -direction);
    if (candidate >= 0) datumIndex = candidate;
  }
  return { seriesIndex, datumIndex };
}
