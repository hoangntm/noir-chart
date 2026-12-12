/** True for finite numbers only. */
export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Coerce a finite number, valid Date, numeric string or safe bigint, with null for missing values. */
export function toNumber(v: unknown): number | null {
  if (typeof v === 'bigint')
    return Number.isSafeInteger(Number(v)) ? Number(v) : null;
  const n =
    v instanceof Date
      ? v.getTime()
      : typeof v === 'string' && v.trim() !== ''
        ? Number(v)
        : v;
  return isFiniteNumber(n) ? n : null;
}

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** Clamp to the SVG coordinate range and round with Math.round semantics. */
export function roundTo(value: number, precision = 2): number {
  const factor = 10 ** clamp(Math.trunc(precision), 0, 6);
  const rounded = Math.round(clamp(value, -1e6, 1e6) * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

/** Format an SVG coordinate without exponents or trailing zeroes. */
export function fmt(value: number, precision = 2): string {
  return String(roundTo(value, precision));
}
