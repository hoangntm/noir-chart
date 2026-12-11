import { clamp } from '../number.js';
import type { Point, Rect } from '../types.js';

/** Estimate a label's width from deterministic, font-independent character advances. */
export function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const ch of text) {
    width += ".,:;'|!iIl1()[] ".includes(ch)
      ? 28
      : /[0-9]/.test(ch)
        ? 56
        : /[A-Z]/.test(ch)
          ? 64
          : /[a-z]/.test(ch)
            ? 52
            : 60;
  }
  return Math.ceil((width * fontSize) / 100);
}

/** Anchor, measured tooltip size and placement boundaries. */
export interface PlaceTooltipInput {
  anchor: Point;
  size: { width: number; height: number };
  bounds: Rect;
  offset?: number;
  prefer?: 'right' | 'left' | 'top';
}

/** Place a tooltip beside its anchor, flipping and clamping it as needed. */
export function placeTooltip({
  anchor,
  size,
  bounds,
  offset = 12,
  prefer = 'right',
}: PlaceTooltipInput): Point {
  const maxX = Math.max(bounds.x, bounds.x + bounds.width - size.width);
  const maxY = Math.max(bounds.y, bounds.y + bounds.height - size.height);
  let x: number;
  let y: number;
  if (prefer === 'top') {
    x = anchor.x - size.width / 2;
    y = anchor.y - offset - size.height;
    if (y < bounds.y) y = anchor.y + offset;
  } else {
    const left = anchor.x - offset - size.width;
    const right = anchor.x + offset;
    x =
      prefer === 'left'
        ? left < bounds.x
          ? right
          : left
        : right > maxX
          ? left
          : right;
    y = anchor.y - size.height / 2;
  }
  return { x: clamp(x, bounds.x, maxX), y: clamp(y, bounds.y, maxY) };
}
