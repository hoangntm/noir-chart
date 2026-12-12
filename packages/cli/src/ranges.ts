type Core = [number, number, number];
type Version = [...Core, prerelease?: string[]];
interface Bounds {
  low?: Version;
  high?: Version;
  lowOpen?: boolean;
  highOpen?: boolean;
}
interface Range extends Bounds {
  prereleases: Map<string, Core>;
}

const term =
  /^(\^|~|>=|<=|>|<|=)?v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[\w.-]+)?$/;
const numeric = /^(0|[1-9]\d*)$/;
const core = ([major, minor, patch]: Version): Core => [major, minor, patch];
const key = (version: Version) => core(version).join('.');

function compare(a: Version, b: Version): number {
  const difference = a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  if (difference) return difference;
  const [, , , left] = a;
  const [, , , right] = b;
  if (!left || !right) return Number(!left) - Number(!right);
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const l = left[i];
    const r = right[i];
    if (l === r) continue;
    const lNumber = numeric.test(l);
    const rNumber = numeric.test(r);
    if (lNumber !== rNumber) return lNumber ? -1 : 1;
    if (lNumber && l.length !== r.length) return l.length - r.length;
    return l < r ? -1 : 1;
  }
  return left.length - right.length;
}

function next([major, minor, patch]: Version, index: number): Core {
  if (index === 0) return [major + 1, 0, 0];
  if (index === 1) return [major, minor + 1, 0];
  return [major, minor, patch + 1];
}

function interval(
  raw: string,
): { bounds: Bounds; prerelease?: Version } | undefined {
  const match = term.exec(raw);
  if (!match) return;
  const [, operator, major, minor, patch, tag] = match;
  const parts = [major, minor, patch];
  const wildcard = parts.findIndex((part) => !/^\d+$/.test(part ?? ''));
  if (wildcard === 0) return { bounds: {} };
  const version = parts.map((part) => Number(part) || 0) as Core;
  const prerelease = tag?.split('.');
  if (
    prerelease &&
    (wildcard >= 0 ||
      prerelease.some((part) => /^\d+$/.test(part) && !numeric.test(part)))
  )
    return;
  const bound: Version = prerelease ? [...version, prerelease] : version;
  const upper: Version = [...next(version, wildcard === 1 ? 0 : 1), ['0']];
  let bounds: Bounds;
  if (operator === '^') {
    const index =
      version[0] || wildcard === 1 ? 0 : version[1] || wildcard === 2 ? 1 : 2;
    bounds = {
      low: bound,
      high: [...next(version, index), ['0']],
      highOpen: true,
    };
  } else if (operator === '~') {
    bounds = { low: bound, high: upper, highOpen: true };
  } else if (operator === '>=') {
    bounds = { low: bound };
  } else if (operator === '>') {
    bounds =
      wildcard < 0 ? { low: bound, lowOpen: true } : { low: core(upper) };
  } else if (operator === '<') {
    bounds = {
      high: wildcard < 0 ? bound : [...version, ['0']],
      highOpen: true,
    };
  } else if (operator === '<=') {
    bounds = wildcard < 0 ? { high: bound } : { high: upper, highOpen: true };
  } else {
    bounds =
      wildcard < 0
        ? { low: bound, high: bound }
        : { low: bound, high: upper, highOpen: true };
  }
  return { bounds, prerelease: prerelease ? bound : undefined };
}

function intersect(a: Bounds, b: Bounds): Bounds {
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
  return bounds;
}

function first(
  { low, high, lowOpen, highOpen }: Bounds,
  prereleases: Iterable<Core>,
): Version | undefined {
  function inside(version: Version) {
    const bottom = low ? compare(version, low) : 1;
    const top = high ? compare(version, high) : -1;
    return (
      (bottom > 0 || (bottom === 0 && !lowOpen)) &&
      (top < 0 || (top === 0 && !highOpen))
    );
  }
  const stable = !low
    ? ([0, 0, 0] as Core)
    : lowOpen && !low[3]
      ? next(low, 2)
      : core(low);
  const candidates: Version[] = [stable];
  for (const candidate of prereleases) {
    const matchingLow = low && key(candidate) === key(low) && low[3];
    const tag = matchingLow
      ? lowOpen
        ? [...matchingLow, '0']
        : matchingLow
      : ['0'];
    candidates.push([...candidate, tag]);
  }
  return candidates.filter(inside).sort(compare)[0];
}

function parse(range: string): Range[] {
  const result = [];
  for (const alternative of range.split('||')) {
    const terms = alternative
      .trim()
      .replace(/(\^|~|>=|<=|>|<|=)\s+/g, '$1')
      .replace(/(\S+)\s+-\s+(\S+)/g, '>=$1 <=$2')
      .split(/\s+/);
    let bounds: Bounds = {};
    const prereleases = new Map<string, Core>();
    for (const part of terms) {
      const candidate = interval(part);
      if (!candidate) return [];
      bounds = intersect(bounds, candidate.bounds);
      if (candidate.prerelease)
        prereleases.set(key(candidate.prerelease), core(candidate.prerelease));
    }
    result.push({ ...bounds, prereleases });
  }
  return result;
}

export function minimum(range: string): Version | undefined {
  return parse(range)
    .flatMap((range) => {
      const version = first(range, range.prereleases.values());
      return version ? [version] : [];
    })
    .sort(compare)[0];
}

export function compareMinimum(a: string, b: string): number {
  return compare(minimum(a) ?? [0, 0, 0], minimum(b) ?? [0, 0, 0]);
}

export function overlaps(a: string, b: string): boolean {
  return parse(a).some(({ prereleases: left, ...aBounds }) =>
    parse(b).some(({ prereleases: right, ...bBounds }) => {
      // Both comparator sets must opt in to prereleases of the same major.minor.patch.
      const shared = [...left]
        .filter(([id]) => right.has(id))
        .map(([, version]) => version);
      return first(intersect(aBounds, bBounds), shared) !== undefined;
    }),
  );
}
