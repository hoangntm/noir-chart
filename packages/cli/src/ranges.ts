type Version = [number, number, number];
interface Interval {
  low?: Version;
  high?: Version;
  lowOpen?: boolean;
  highOpen?: boolean;
}

const term =
  /^(\^|~|>=|<=|>|<|=)?v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-[\w.-]+)?(?:\+[\w.-]+)?$/;

function compare(a: Version, b: Version): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function next([major, minor, patch]: Version, index: number): Version {
  if (index === 0) return [major + 1, 0, 0];
  if (index === 1) return [major, minor + 1, 0];
  return [major, minor, patch + 1];
}

function interval(raw: string): Interval | undefined {
  const match = term.exec(raw);
  if (!match) return;
  const [, operator, ...parts] = match;
  const precision = parts.findIndex((part) => !/^\d+$/.test(part ?? ''));
  const [major, minor, patch] = parts.map((part) => Number(part) || 0);
  if (!precision) return {};
  const version: Version = [major, minor, patch];
  const upper = next(version, precision === 1 ? 0 : 1);
  if (operator === '^') {
    const index =
      major || precision === 1 ? 0 : minor || precision === 2 ? 1 : 2;
    return { low: version, high: next(version, index), highOpen: true };
  }
  if (operator === '~') return { low: version, high: upper, highOpen: true };
  if (operator === '>=') return { low: version };
  if (operator === '>')
    return precision < 0 ? { low: version, lowOpen: true } : { low: upper };
  if (operator === '<') return { high: version, highOpen: true };
  if (operator === '<=')
    return precision < 0 ? { high: version } : { high: upper, highOpen: true };
  if (precision < 0) return { low: version, high: version };
  return { low: version, high: upper, highOpen: true };
}

function intersect(a: Interval, b: Interval): Interval | undefined {
  const bounds = { ...a };
  if (b.low && (!a.low || compare(b.low, a.low) > 0)) {
    bounds.low = b.low;
    bounds.lowOpen = b.lowOpen;
  } else if (b.low && a.low && compare(b.low, a.low) === 0) {
    bounds.lowOpen ||= b.lowOpen;
  }
  if (b.high && (!a.high || compare(b.high, a.high) < 0)) {
    bounds.high = b.high;
    bounds.highOpen = b.highOpen;
  } else if (b.high && a.high && compare(b.high, a.high) === 0) {
    bounds.highOpen ||= b.highOpen;
  }
  if (!bounds.high) return bounds;
  const low = bounds.low ?? [0, 0, 0];
  const first = bounds.lowOpen ? next(low, 2) : low;
  const relation = compare(first, bounds.high);
  return relation > 0 || (relation === 0 && bounds.highOpen)
    ? undefined
    : bounds;
}

function parse(range: string): Interval[] {
  const result: Interval[] = [];
  for (const alternative of range.split('||')) {
    const terms = alternative
      .trim()
      .replace(/(\^|~|>=|<=|>|<|=)\s+/g, '$1')
      .replace(/(\S+)\s+-\s+(\S+)/g, '>=$1 <=$2')
      .split(/\s+/);
    let bounds: Interval | undefined = {};
    for (const part of terms) {
      const candidate = interval(part);
      bounds = candidate && intersect(bounds, candidate);
      if (!bounds) break;
    }
    if (bounds) result.push(bounds);
  }
  return result;
}

export function minimum(range: string): Version | undefined {
  return parse(range)
    .map(({ low = [0, 0, 0], lowOpen }) => (lowOpen ? next(low, 2) : low))
    .sort(compare)[0];
}

export function compareMinimum(a: string, b: string): number {
  return compare(minimum(a) ?? [0, 0, 0], minimum(b) ?? [0, 0, 0]);
}

export function overlaps(a: string, b: string): boolean {
  return (
    a === b ||
    parse(a).some((left) => parse(b).some((right) => intersect(left, right)))
  );
}
