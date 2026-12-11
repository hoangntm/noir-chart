import { fmt, isFiniteNumber } from '../number.js';
import { pair } from '../path/line.js';
import { arcPath, turn } from './arc.js';

/** Equal-area scatter marker shapes. */
export type SymbolType = 'circle' | 'square' | 'diamond' | 'triangle';

const symbols: readonly SymbolType[] = [
  'circle',
  'square',
  'diamond',
  'triangle',
];

/** Pick a marker shape by series index. */
export function symbolForIndex(i: number): SymbolType {
  return symbols[((i % 4) + 4) % 4] ?? 'circle';
}

/** Draw the selected marker with area equal to a circle of the given radius. */
export function symbolPath(
  type: SymbolType,
  radius: number,
  precision?: number,
): string {
  if (!isFiniteNumber(radius) || radius <= 0) return '';
  if (type === 'circle')
    return arcPath({
      innerRadius: 0,
      outerRadius: radius,
      startAngle: 0,
      endAngle: turn,
      precision,
    });
  const f = (value: number) => fmt(value, precision);
  const p = (x: number, y: number) => pair(x, y, f);
  if (type === 'square') {
    const a = (radius * Math.sqrt(Math.PI)) / 2;
    return 'M' + p(-a, -a) + 'H' + f(a) + 'V' + f(a) + 'H' + f(-a) + 'Z';
  }
  if (type === 'diamond') {
    const a = radius * Math.sqrt(Math.PI / 2);
    return (
      'M' + p(0, -a) + 'L' + p(a, 0) + 'L' + p(0, a) + 'L' + p(-a, 0) + 'Z'
    );
  }
  const a = radius * Math.sqrt(Math.PI / Math.sqrt(3));
  const y = a / Math.sqrt(3);
  return 'M' + p(0, -2 * y) + 'L' + p(a, y) + 'H' + f(-a) + 'Z';
}
