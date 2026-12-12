# noir-chart — Public API Specification (v0.1.0)

Status: Draft for owner review (C0 gate 🚦) · Date: 2026-12-11
Audience: implementers of **C2** (`@noir-ui/chart-core`), **C4a** (`@noir-ui/chart-react`), **C4b** (`@noir-ui/chart-angular`), and reviewers.
Related: [`PRD.md`](./PRD.md), [`REGISTRY.md`](./REGISTRY.md). Conventions (MUST/SHOULD, "Default (can change)") as in PRD.

The signatures below are **normative**. Names, parameter order, option names, defaults and documented behaviour MUST be implemented exactly. Internal helpers MAY be added but MUST NOT be exported. Exporting anything not listed here requires a spec change. If an implementer finds an ambiguity, the rule is: pick the behaviour that keeps React and Angular identical and keeps core pure, then record it as an open question in `PROGRESS.md`.

---

## Contents

1. Package layout, exports, tree-shaking
2. `@noir-ui/chart-core`
   - 2.1 Principles · 2.2 Common types · 2.3 Numeric & SVG precision rules · 2.4 Domains · 2.5 Scales · 2.6 Paths & geometry · 2.7 Hit-testing & keyboard navigation · 2.8 Animation & interpolation · 2.9 Formatting & messages · 2.10 Layout model · 2.11 Accessibility helpers · 2.12 Edge-case matrix
3. Adapter shared model (React ≡ Angular)
4. Adapters
   - 4.1 React specifics · 4.2 Angular specifics · 4.3 Accessibility, keyboard, live region, data table · 4.4 Responsive sizing & SSR · 4.5 Motion · 4.6 Primitives reference · 4.7 Context access · 4.8 Side-by-side examples
5. Theming contract (CSS custom properties, Tailwind v4, `styles.css`)
6. Open questions

---

## 1. Package layout, exports, tree-shaking

### 1.1 `@noir-ui/chart-core`

```jsonc
// package.json (shape only — C1/C2 author the real file)
{
  "name": "@noir-ui/chart-core",
  "type": "module",
  "sideEffects": false,
  "exports": {
    ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" },
    "./package.json": "./package.json"
  },
  "dependencies": {}
}
```

- **One entry point** (`.`). No subpath exports in v0.1.0. Default (can change). Tree-shaking works because every export is a standalone function or `const`.
- ESM only. Target ES2022. No CommonJS build (Node ≥ 20 and all supported bundlers load ESM).
- No top-level side effects: no module-level `Intl` object creation, no mutation of globals, no `class` with static initialisers that do work. Formatter caches are created lazily inside functions (§2.9.4).
- No `enum` (use string-literal unions). No `namespace`. No default exports.
- Source layout (Default (can change)): `src/{types,number,domain,scale/*,path/*,geometry/*,hit,nav,animate,format,layout,a11y,index}.ts`. `index.ts` re-exports by name, never `export *` from files that contain non-exported internals.

### 1.2 `@noir-ui/chart-react`

```jsonc
{
  "name": "@noir-ui/chart-react",
  "type": "module",
  "sideEffects": ["**/*.css"],
  "exports": {
    ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" },
    "./styles.css": "./dist/styles.css",
    "./package.json": "./package.json"
  },
  "dependencies": { "@noir-ui/chart-core": "workspace:^" },
  "peerDependencies": { "react": ">=19", "react-dom": ">=19" }
}
```

- The built `dist/index.js` MUST start with the `'use client';` directive (bundler must preserve it; see §4.1.2).
- Re-exports the **types** of core that appear in its own public props (e.g. `Curve`, `ActivePoint`, `NumberFormatSpec`) so users do not need a direct core import for typing. It MUST NOT re-export core functions. Users import those from `@noir-ui/chart-core`.

### 1.3 `@noir-ui/chart-angular`

- Built with `ng-packagr` (Angular Package Format). Single primary entry `@noir-ui/chart-angular`. `styles.css` exposed via `exports["./styles.css"]`.
- `sideEffects: ["**/*.css"]`. All components/directives are `standalone: true` (default in Angular 20). A convenience array `NOIR_CHART` (all primitives) is exported for `imports: [NOIR_CHART]`.

---

## 2. `@noir-ui/chart-core`

### 2.1 Principles (normative)

1. **Pure & deterministic.** Same input → same output, bit-for-bit, on any JS engine that implements IEEE-754 doubles and `Intl` with the same CLDR data. No `Math.random`, no `Date.now()`, no reliance on host time zone unless the caller passes `timeZone: 'local'`.
2. **No DOM, no browser globals.** Must import and run in Node 20 without polyfills and in Web Workers. The only host API used is `Intl`.
3. **No throwing on data.** Bad *data* (empty, `NaN`, `null`, `Infinity`, wrong type) never throws. It follows §2.12. Functions MAY throw `RangeError`/`TypeError` only for programmer errors in *options* (documented per function, e.g. a log domain containing 0).
4. **Inputs are never mutated.** Returned arrays/objects are fresh. Returned objects are plain data except scales and indexes, which are frozen objects with methods (closures, no prototypes required).
5. **Units.** Pixels for geometry; **radians** for angles in core (0 = 12 o'clock, clockwise positive). Adapters expose degrees (§3).

### 2.2 Common types

```ts
/** A value that may be missing. Missing = null | undefined | NaN. */
export type Maybe<T> = T | null | undefined;

/** Read a field by key or with a function. Keys are own-property names (no dot paths). */
export type Accessor<T, V> = (datum: T, index: number) => V;
export type KeyOrAccessor<T, V> = (keyof T & string) | Accessor<T, V>;

export type XValue = string | number | Date;

export interface Point { readonly x: number; readonly y: number }

export interface Rect { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

export interface Margin { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }

export type Curve = 'linear' | 'monotone' | 'step' | 'step-before' | 'step-after';

export type Orientation = 'vertical' | 'horizontal';

export type StackMode = 'none' | 'stacked' | 'expand';

/** Resolve a KeyOrAccessor to a function. Exported for adapters. */
export function toAccessor<T, V>(ka: KeyOrAccessor<T, V>): Accessor<T, V>;

/** True when v is a finite number (not NaN, not ±Infinity). */
export function isFiniteNumber(v: unknown): v is number;

/**
 * Coerce a raw value to a number or null:
 * number → itself if finite else null; Date → getTime() if finite else null;
 * numeric string ("12.5", " 3 ") → Number(); bigint → Number() if safe; anything else → null.
 */
export function toNumber(v: unknown): number | null;
```

**Definedness (`defined`)** — used by every path/geometry function. A datum is *defined* when:

- the user `defined` accessor (if given) returns `true`, **and**
- all coordinates the function needs are finite numbers after coercion.

Undefined data produce **gaps** by default. With `connectNulls: true`, they are **skipped** instead: removed from the sequence so the neighbours are joined.

### 2.3 Numeric & SVG precision rules (normative)

All SVG path strings produced by core follow these rules so output is stable across server/client and snapshot-testable:

| Rule | Value |
|---|---|
| Decimal places | `precision` option, integer 0–6, **default 2** |
| Rounding | `round(v) = Math.round(v * 10^p) / 10^p` (half away from zero is NOT used; `Math.round` semantics, i.e. half toward +∞) |
| Negative zero | Printed as `0` |
| Trailing zeros | Stripped (`1.50` → `1.5`, `2.00` → `2`) |
| Exponent notation | Never. Coordinates are clamped to **[−1e6, 1e6]** before rounding |
| Number formatting | Plain ASCII via a custom formatter (not `toFixed` then trim on exponent values); `-` for negatives, `.` decimal |
| Commands | Upper-case absolute only: `M L C H V A Z` |
| Separators | `,` between the two numbers of a pair and inside `A` parameters, no spaces anywhere; the command letter separates segments. Example: `M0,10L5.5,3C6,2,7,1,8,0Z`. `A` form: `A{rx},{ry},{rot},{large},{sweep},{x},{y}` |
| Empty | Functions that draw nothing return `''` (empty string). Never `null`. |

```ts
/** Round per the rules above. Exported for adapters (rect/circle attributes). */
export function roundTo(value: number, precision?: number /* = 2 */): number;
/** Format a number for SVG per the rules above. */
export function fmt(value: number, precision?: number /* = 2 */): string;
```

Numeric (non-string) geometry outputs (rect `x/y/width/height`, centroids, tick positions) are also passed through `roundTo(…, precision)`.

### 2.4 Domains

```ts
/** [min, max] of the finite numeric values (after toNumber), or undefined if none. O(n). */
export function extent(values: Iterable<unknown>): [number, number] | undefined;

export interface ResolveDomainOptions {
  type?: 'linear' | 'log' | 'time';  // default 'linear'
  includeZero?: boolean;             // default false; ignored for 'log' and 'time'
  nice?: boolean | number;           // default false; number = tick count to nice to; true = 5
  /** Fixed bounds; 'auto' or undefined = from data. */
  min?: number | 'auto';
  max?: number | 'auto';
}

/**
 * Turn raw values into a usable, non-degenerate [d0, d1] (d0 <= d1).
 * Never returns a zero-extent or non-finite domain.
 */
export function resolveDomain(values: Iterable<unknown>, options?: ResolveDomainOptions): [number, number];
```

`resolveDomain` algorithm (in order):

1. Collect finite values. For `type: 'log'`, also drop values ≤ 0.
2. If none:
   - `linear` → `[0, 1]`
   - `log` → `[1, 10]`
   - `time` → `[0, 86_400_000]`, i.e. 1970-01-01T00:00Z to +1 day
3. `[lo, hi] = extent`. If `includeZero` (linear only): `lo = min(lo, 0)`, `hi = max(hi, 0)`.
4. Apply fixed `min`/`max`. If the result has `lo > hi`, swap them.
5. **Zero extent** (`lo === hi`, value `v`):
   - `linear`: if `v === 0` → `[0, 1]`. Otherwise `pad = |v| * 0.1` and result `[v − pad, v + pad]`, except that with `includeZero` the result is `[min(0,v), max(0,v)]`, which is already non-degenerate.
   - `log`: `[v / 10, v * 10]`.
   - `time`: `[v − 43_200_000, v + 43_200_000]` (±12 h).
6. If `nice`, apply the scale's nice algorithm (§2.5.1, §2.5.2, §2.5.3) with the given count.

### 2.5 Scales

All scales are immutable frozen objects created by factories. To change a parameter, create a new scale. All scales expose `type`, `domain`, `range`, `map`, and `ticks`.

```ts
export type ContinuousScale = LinearScale | LogScale | TimeScale;
export type DiscreteScale = BandScale | PointScale;
export type AnyScale = ContinuousScale | DiscreteScale;
```

#### 2.5.1 Linear

```ts
export interface LinearScaleOptions {
  domain: readonly [number, number];
  range: readonly [number, number];
  nice?: boolean | number;  // default false; true = nice to 5 ticks
  clamp?: boolean;          // default false
}

export interface LinearScale {
  readonly type: 'linear';
  readonly domain: readonly [number, number]; // after nice
  readonly range: readonly [number, number];
  readonly clamp: boolean;
  /** Domain value → pixel. */
  map(value: number): number;
  /** Pixel → domain value. */
  invert(pixel: number): number;
  /** Ticks inside [min(domain), max(domain)], ascending. */
  ticks(count?: number /* = 5 */): number[];
  /** The step used by ticks(count). 0 for zero-extent domains. */
  tickStep(count?: number /* = 5 */): number;
}

export function createLinearScale(options: LinearScaleOptions): LinearScale;
```

- **map**: `r0 + (v − d0) / (d1 − d0) * (r1 − r0)`.
  - With `clamp`, `v` is first clamped to `[min(d), max(d)]`.
  - `NaN`/non-number → `NaN`.
  - `±Infinity` → `NaN`, or with `clamp` the corresponding range end.
- **invert**: the inverse of map. With `clamp`, the result is clamped to the domain. A non-finite pixel → `NaN`.
- **Zero-extent domain** (`d0 === d1`): `map` returns `(r0 + r1) / 2` for any finite value; `invert` returns `d0`; `ticks` returns `[d0]`.
- **Reversed** domain or range (`d0 > d1` or `r0 > r1`) is fully supported. A typical y axis uses `range: [plotBottom, plotTop]`. `ticks` are always ascending in domain value.
- **Zero-width range** (`r0 === r1`, e.g. a 0 px container): `map` returns `r0`; `invert` returns `d0`.
- **Tick algorithm** (1-2-5 rule, d3-compatible):
  - `count` is floored and clamped to [0, 1000]. If `count` is 0, return `[]`.
  - `raw = (hi − lo) / count`, `power = floor(log10(raw))`, `error = raw / 10^power`.
  - `step = 10^power × (error ≥ 7.07 ? 10 : error ≥ 3.16 ? 5 : error ≥ 1.41 ? 2 : 1)`.
  - Ticks are `k × step` for integer `k` from `ceil(lo/step)` to `floor(hi/step)`.
  - **Float hygiene:** when `step < 1`, compute each tick as `k / (1/step)` with `1/step` rounded to an integer. This avoids values like `0.30000000000000004`.
- **nice** (count `c`, default 5): expand the domain outward to multiples of `tickStep(c)`. Repeat at most 10 times until stable. Direction is preserved for reversed domains.

#### 2.5.2 Log

```ts
export interface LogScaleOptions {
  domain: readonly [number, number]; // both > 0
  range: readonly [number, number];
  base?: number;                     // default 10; must be > 1
  nice?: boolean;                    // default false; floor/ceil domain to powers of base
  clamp?: boolean;                   // default false
}

export interface LogScale {
  readonly type: 'log';
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
  readonly base: number;
  readonly clamp: boolean;
  map(value: number): number;
  invert(pixel: number): number;
  ticks(count?: number /* = 5 */): number[];
}

export function createLogScale(options: LogScaleOptions): LogScale;
```

- **Throws `RangeError`** if either domain bound is ≤ 0 or non-finite, or `base ≤ 1`. This is a programmer error: use `resolveDomain(values, { type: 'log' })`, which never yields invalid bounds.
- `map(v)` for `v ≤ 0`, `NaN` or non-number → `NaN`. Path functions then treat the point as undefined, so a gap appears; bars are not drawn. With `clamp`, `v ≤ 0` still maps to `NaN`, because clamping a non-positive value is meaningless; `+Infinity` maps to the range end.
- Zero-extent domain → same rules as linear (midpoint, `[d0]`).
- **Ticks:** let `decades = log_base(hi) − log_base(lo)`.
  - If `decades < 1`: use linear ticks (§2.5.1) inside the domain.
  - Else if `decades ≤ count`: all `m × base^k` within the domain, for `m ∈ {1, 2, 5}` when `base = 10`, or `m = 1` for other bases.
  - Else: powers `base^k` only, keeping every `ceil(decades / count)`-th power, aligned so that `base^0` (=1) is kept if it is in range.

#### 2.5.3 Time

```ts
export type TimeZoneMode = 'UTC' | 'local';

export interface TimeScaleOptions {
  domain: readonly [Date | number, Date | number]; // epoch ms or Date
  range: readonly [number, number];
  nice?: boolean | number;       // default false; nice to interval boundaries
  clamp?: boolean;               // default false
  timeZone?: TimeZoneMode;       // default 'UTC' — Default (can change), see §6
}

export type TimeInterval =
  | 'millisecond' | 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';

export interface TimeTick { readonly value: Date; readonly interval: TimeInterval }

export interface TimeScale {
  readonly type: 'time';
  readonly domain: readonly [Date, Date];
  readonly range: readonly [number, number];
  readonly clamp: boolean;
  readonly timeZone: TimeZoneMode;
  map(value: Date | number): number;
  invert(pixel: number): Date;
  ticks(count?: number /* = 5 */): Date[];
  /** Ticks plus the interval chosen, for formatTick's multi-scale format. */
  tickInfo(count?: number /* = 5 */): TimeTick[];
}

export function createTimeScale(options: TimeScaleOptions): TimeScale;
```

- Linear mapping over epoch milliseconds. An invalid Date or `NaN` → `NaN`. `invert` of a non-finite pixel → `new Date(NaN)`.
- **Tick intervals.** Choose the candidate closest to `(hi − lo) / count`, compared by ratio, from this list:
  - 1, 5, 15, 30 s
  - 1, 5, 15, 30 min
  - 1, 3, 6, 12 h
  - 1, 2 d
  - 1 week (weeks start Monday)
  - 1, 3 months
  - 1 year
  - above 1 year: multiples of years by the 1-2-5 rule
  - below 1 s: milliseconds by the 1-2-5 rule
- Ticks are aligned to calendar boundaries **in `timeZone`**. `'UTC'` uses UTC getters/setters. `'local'` uses host-local getters, which is non-deterministic across hosts; the adapters document this.
- DST in `'local'` mode: sub-day ticks stay aligned to the wall clock and skip nonexistent boundaries. Day and longer intervals step by calendar units, so a 23 h or 25 h day still yields one tick per day.
- `nice` floors/ceils the domain to the chosen interval's boundaries.
- Zero extent → midpoint/`[d0]` as linear.

#### 2.5.4 Band

```ts
export type BandKey = string | number;

export interface BandScaleOptions {
  domain: readonly BandKey[];
  range: readonly [number, number];
  paddingInner?: number;  // default 0.2, clamped to [0, 1]
  paddingOuter?: number;  // default 0.1, clamped to [0, ∞)
  align?: number;         // default 0.5, clamped to [0, 1]
  round?: boolean;        // default false
}

export interface BandScale {
  readonly type: 'band';
  readonly domain: readonly BandKey[];   // de-duplicated (first occurrence wins), order preserved
  readonly range: readonly [number, number];
  readonly bandwidth: number;
  readonly step: number;
  /** Start pixel of the band for key; NaN if key not in domain. */
  map(key: BandKey): number;
  /** Center pixel of the band; NaN if key not in domain. */
  center(key: BandKey): number;
  /** Index of key or -1. O(1) via internal Map. */
  indexOf(key: BandKey): number;
  /** Key whose band (step slot) contains pixel; nearest band if outside; undefined if domain empty. */
  invert(pixel: number): BandKey | undefined;
  /** = domain. count is ignored (thinning is done by the axis, §2.10.3). */
  ticks(): BandKey[];
}

export function createBandScale(options: BandScaleOptions): BandScale;
```

Layout formula (d3-compatible), with `n = domain.length`, `[a, b] = [min(range), max(range)]`:

```
step      = (b − a) / max(1, n − paddingInner + 2 × paddingOuter)
if round: step = floor(step)
start     = a + (b − a − step × (n − paddingInner)) × align
bandwidth = step × (1 − paddingInner);  if round: start = round(start), bandwidth = round(bandwidth)
position(i) = start + step × i
```

If `range[0] > range[1]` (reversed), positions are assigned in reverse order: index 0 sits at the high end. **Empty domain**: `step = 0`, `bandwidth = 0`, `map` → `NaN`, `invert` → `undefined`. Keys are matched by `===` after `String()` normalisation, so `1` and `"1"` are the same key. Date x values in a band scale are keyed by `toISOString()`.

#### 2.5.5 Point (addition to the MASTER_PROMPT sketch, see §6)

Categorical scale for line/area/scatter over string x. It is a band scale with `bandwidth = 0`.

```ts
export interface PointScaleOptions {
  domain: readonly BandKey[];
  range: readonly [number, number];
  padding?: number; // outer padding in steps, default 0.5 (Default (can change)); 0 = first/last on the edges
  align?: number;   // default 0.5
  round?: boolean;  // default false
}
export interface PointScale extends Omit<BandScale, 'type'> { readonly type: 'point' } // bandwidth === 0, center === map
export function createPointScale(options: PointScaleOptions): PointScale;
```

Equivalent to `createBandScale({ ..., paddingInner: 1, paddingOuter: padding })`. A single key is placed at the range midpoint.

### 2.6 Paths & geometry

#### 2.6.1 Segments and line paths

```ts
export interface LineOptions<T> {
  /** Pixel x of datum (already scaled). */
  x: Accessor<T, number>;
  /** Pixel y of datum (already scaled). */
  y: Accessor<T, number>;
  defined?: Accessor<T, boolean>;  // default: () => true (finiteness is always checked too)
  curve?: Curve;                   // default 'linear'
  connectNulls?: boolean;          // default false (gaps)
  precision?: number;              // default 2
}

export interface IndexedPoint extends Point { readonly index: number } // index into the input array

/** Split data into runs of consecutive defined points (or one run if connectNulls). */
export function lineSegments<T>(data: readonly T[], options: Omit<LineOptions<T>, 'curve' | 'precision'>): IndexedPoint[][];

export function linePath<T>(data: readonly T[], options: LineOptions<T>): string;

/** Same as linePath but from pre-computed pixel points (used by morph frames). */
export function linePathFromPoints(segments: readonly (readonly Point[])[], curve?: Curve, precision?: number): string;
```

- Each segment starts with `M`. Segments are concatenated without separators.
- **Single-point segment** → `M{x},{y}Z`. Per SVG, a zero-length subpath is painted with round/square caps. Adapters additionally render a visible dot for isolated points (§4.6.2).
- **Empty / all undefined** → `''`.
- Points are used **in input order**. Core never sorts path data.
- Curves (all segment-local):
  - `linear`: `L` to each point.
  - `monotone`: monotone cubic interpolation in x (Fritsch–Carlson tangents, identical to d3 `curveMonotoneX`), emitted as `C` commands. With exactly 2 points it emits `L`. It requires non-decreasing x within a segment. Equal consecutive x values get tangent 0. **If x decreases anywhere in a segment, that segment falls back to `linear`.** It never throws and never overshoots.
  - `step`: the y change happens at the midpoint between x values (`H` then `V`).
  - `step-before`: the y change happens at the start (`V` then `H`).
  - `step-after`: the y change happens at the end (`H` then `V`).
- **Test oracle:** for the same pixel inputs, output MUST match `d3-shape` `line()` with the corresponding curve after both are passed through §2.3 rounding (d3 used as a **devDependency in tests only**).

#### 2.6.2 Area paths

```ts
export interface AreaOptions<T> {
  x: Accessor<T, number>;
  /** Top edge pixel y. */
  y1: Accessor<T, number>;
  /** Baseline pixel y: constant or per datum (stacked). */
  y0: number | Accessor<T, number>;
  defined?: Accessor<T, boolean>;
  curve?: Curve;           // default 'linear'
  connectNulls?: boolean;  // default false
  precision?: number;      // default 2
}

export function areaPath<T>(data: readonly T[], options: AreaOptions<T>): string;

/** Only the top edge (for the stroke drawn over an area). Same output as linePath over (x, y1). */
export function areaTopPath<T>(data: readonly T[], options: AreaOptions<T>): string;
```

- For each segment: the top edge goes forward with `curve`, then `L` to the last baseline point, then the baseline goes **backward** with the same curve (applied to the reversed baseline points), then `Z`.
- Single-point segment → `M{x},{y1}L{x},{y0}Z` (zero width, invisible fill). Adapters draw a dot.
- A datum is undefined if `x`, `y1` or `y0` is non-finite.
- Typical usage: `y0 = yScale.map(baselineValue)` with the baseline clamped into the domain (see `barRects` baseline rule). For stacked areas, `y0`/`y1` come from `stackSeries` lower/upper values.

#### 2.6.3 Downsampling

```ts
/** Largest-Triangle-Three-Buckets. Keeps first and last; returns indices into points (ascending). */
export function downsampleLTTB(points: readonly Point[], threshold: number): number[];
```

- If `threshold >= points.length` or `threshold < 3`, return all indices.
- Undefined points (non-finite) are never selected and never merged across a gap. The adapter runs LTTB per segment and gives each segment a threshold proportional to its length.
- Used for drawing only (§3.4).

#### 2.6.4 Stacking

```ts
export interface StackOptions<T> {
  /** Value of series `key` in row `datum`. Default: toNumber(datum[key]). */
  value?: (datum: T, key: string, index: number) => Maybe<number>;
  offset?: 'diverging' | 'expand'; // default 'diverging'
  order?: 'input' | 'reverse';     // default 'input' (first key at the bottom)
}

export interface StackPoint {
  readonly index: number;          // row index
  readonly value: number | null;   // raw finite value or null
  readonly y0: number;             // lower bound (domain units)
  readonly y1: number;             // upper bound (domain units)
  readonly defined: boolean;       // false when value is null
}

export interface StackedSeries {
  readonly key: string;
  readonly order: number;          // position in the stack (0 = innermost)
  readonly points: readonly StackPoint[];
}

export function stackSeries<T>(data: readonly T[], keys: readonly string[], options?: StackOptions<T>): StackedSeries[];

/** [min y0, max y1] across all defined points; [0, 0] if none. */
export function stackExtent(stacked: readonly StackedSeries[]): [number, number];
```

- **diverging** (the default; it handles mixed signs): for each row, positive values stack upward from 0 in stack order, and negative values stack downward from 0 in stack order. A zero value gets `y0 = y1 = ` the current positive top.
- **expand**: same as diverging, then divide each bound by the row's `Σ|value|`. Positive stacks end at ≤ 1 and negative at ≥ −1. If the row's sum is 0, all bounds are 0.
- **Undefined values** (null/NaN/±Infinity/non-numeric) contribute 0, get `defined: false`, and their `y0 = y1 =` the current positive top. Bars skip them; areas break or bridge per `connectNulls`.
- Output order equals `keys` order regardless of `order`; `order` only changes who is innermost.
- Empty `data` → every series has `points: []`. Empty `keys` → `[]`.

#### 2.6.5 Bars

```ts
export interface BarSeriesInput<T> {
  key: string;
  value: Accessor<T, Maybe<number>>;
}

export interface BarRectsOptions<T> {
  orientation?: Orientation;              // default 'vertical' (categories on x)
  categoryScale: BandScale;
  valueScale: LinearScale | LogScale;
  category: Accessor<T, BandKey>;
  series: readonly BarSeriesInput<T>[];   // visible series only, in draw order
  mode?: 'grouped' | 'stacked' | 'expand';// default 'grouped' (1 series = single)
  /** Gap between bars inside a group, as a fraction of the sub-band step. Default 0.1, clamped [0, 0.9]. */
  groupPadding?: number;
  /** Max bar thickness px; bars centered in their slot. Default Infinity. */
  maxBarSize?: number;
  /** Value-end corner radius px. Default 0. */
  radius?: number;
  /** Baseline value (domain units). Default 0 (linear) / domain min (log). Clamped into the domain. */
  baseline?: number;
  precision?: number;                      // default 2
}

export interface BarRect extends Rect {
  readonly key: string;            // series key
  readonly seriesIndex: number;    // index within options.series
  readonly datumIndex: number;
  readonly category: BandKey;
  readonly value: number | null;   // raw value (expand: raw, not normalised)
  readonly defined: boolean;
  /** Present when radius > 0 and the rect is non-empty: path with rounded value-end corners only. */
  readonly d?: string;
}

export function barRects<T>(data: readonly T[], options: BarRectsOptions<T>): BarRect[];
```

- Output order: by datum, then by series (row-major). There is exactly one rect per (datum, series), including undefined ones, so indices stay stable for keyboard navigation and animation keys. Undefined values give `defined: false`, `width/height = 0`, positioned at the baseline.
- **Grouped**: the band is split into `series.length` sub-slots (an inner band scale with `paddingInner = groupPadding`, `paddingOuter = 0`).
- **Stacked/expand**: uses `stackSeries` (diverging), so each rect spans `[y0, y1]`.
- **Negative values**: the bar spans from baseline to value. `width/height` are always ≥ 0 (rect normalised), so a negative vertical bar has `y` = the baseline pixel.
- **Baseline**: clamped into `[min(domain), max(domain)]`. For a log scale the default baseline is `min(domain)`.
- **Radius**: `r = min(radius, thickness / 2, length)`. Only the two value-end corners are rounded; for negative bars these are at the bottom/left. In stacked modes only the outermost defined segment in each direction (top of positive stack, bottom of negative stack) is rounded; inner segments get no `d`. If `r = 0` or the length is 0, `d` is omitted.
- Categories not in `categoryScale.domain` → the rect is `defined: false`.

#### 2.6.6 Pie / donut arcs

```ts
export interface ArcOptions {
  innerRadius: number;     // px, >= 0
  outerRadius: number;     // px, >= innerRadius
  startAngle: number;      // radians, 0 = 12 o'clock, clockwise
  endAngle: number;
  padAngle?: number;       // radians, default 0
  padRadius?: number;      // px, default sqrt(inner² + outer²)
  cornerRadius?: number;   // px, default 0
  precision?: number;      // default 2
}

/** Path for a single annular sector centred at (0,0). '' if outerRadius <= 0 or the angle span is 0. */
export function arcPath(options: ArcOptions): string;
/** Midpoint of the arc at mid-angle, mid-radius (labels, tooltip anchor). */
export function arcCentroid(options: ArcOptions): Point;

export interface PieOptions<T> {
  value: Accessor<T, Maybe<number>>;
  key?: Accessor<T, BandKey>;      // default: index
  startAngle?: number;             // default 0
  endAngle?: number;               // default 2π
  padAngle?: number;               // default 0
  sort?: 'none' | 'asc' | 'desc';  // default 'none' (input order)
  innerRadius?: number;            // px, default 0
  outerRadius: number;             // px
  cornerRadius?: number;           // px, default 0
  precision?: number;
}

export interface PieArc {
  readonly key: BandKey;
  readonly index: number;          // input index
  readonly value: number | null;   // raw finite value, or null if undefined
  readonly fraction: number;       // value / total in [0,1]; 0 for undefined/<=0
  readonly startAngle: number;
  readonly endAngle: number;
  readonly padAngle: number;
  readonly innerRadius: number;
  readonly outerRadius: number;
  readonly d: string;
  readonly centroid: Point;
  readonly defined: boolean;       // false for null/NaN/negative/zero values
}

export function pieArcs<T>(data: readonly T[], options: PieOptions<T>): PieArc[];
```

- **Values**:
  - Negative, zero, null, NaN and ±Infinity count as 0. The arc stays in the output with `defined: false`, `fraction: 0` and `d: ''`, so the legend and table stay complete.
  - `value` keeps the raw finite number (negative included). It is null only for non-finite input.
- **Angles** (d3-compatible), with `span = endAngle − startAngle`, `m` = the number of arcs with value > 0, and `total` = the sum of positive values:
  - `pa = min(|span| / m, padAngle)` and `k = (span − m × pa) / total`.
  - Each positive arc covers `value × k + pa`; zero-value arcs get zero span (no pad).
  - With `sort`, angles follow the sorted order, but the output array stays in input order.
- **All zero / empty** (`total === 0`): every arc has `startAngle = endAngle = startAngle option`, `d: ''`. Adapters render the track ring (`arcPath` full circle) and the empty state.
- **Single positive value / full circle** (`|span| ≥ 2π − 1e−6`): emit two semicircular `A` commands for the outer edge. For a donut, append a second subpath for the inner circle drawn in the **opposite direction**, so the default `fill-rule: nonzero` leaves a hole. Corner radius and pad are ignored for a full circle.
- **padAngle** is applied as a constant linear gap: at radius `r` each side is inset by `asin(padRadius × sin(pa/2) / r)`. If an edge's inset exceeds half its span, that edge collapses to its mid-angle.
- **cornerRadius**: clamped to `min(cornerRadius, (outer − inner) / 2)`, then reduced so the corner circles fit the arc's angular span. Corners are circular arcs tangent to the radial edge and the circular edge (the d3-shape `cornerTangents` construction).
- **Test oracle**: `d3-shape` `arc()`/`pie()` output after rounding, within 0.01 px.
- `innerRadius > outerRadius` → the two are swapped. `outerRadius ≤ 0` → `d: ''`.

#### 2.6.7 Radial bars (progress rings)

```ts
export interface RadialBarOptions<T> {
  value: Accessor<T, Maybe<number>>;
  key?: Accessor<T, BandKey>;   // default: index
  max?: number;                 // default: max(defined values), or 1 if none > 0
  innerRadius: number;          // px, radius of the innermost ring's inner edge
  outerRadius: number;          // px, radius of the outermost ring's outer edge
  ringGap?: number;             // px between rings, default 4
  startAngle?: number;          // default 0
  endAngle?: number;            // default 2π
  cornerRadius?: number;        // px, default 0
  precision?: number;
}

export interface RadialBar {
  readonly key: BandKey;
  readonly index: number;
  readonly value: number | null;
  readonly fraction: number;      // clamp(value / max, 0, 1)
  readonly overflow: boolean;     // value > max
  readonly innerRadius: number;
  readonly outerRadius: number;
  readonly startAngle: number;
  readonly endAngle: number;      // startAngle + (span × fraction)
  readonly d: string;             // '' when fraction === 0
  readonly trackD: string;        // full span track at the same radii
  readonly centroid: Point;
  readonly defined: boolean;
}

export function radialBars<T>(data: readonly T[], options: RadialBarOptions<T>): RadialBar[];
```

- Ring `i` (input order, **i = 0 outermost**) gets an equal radial band: `thickness = (outer − inner − ringGap × (n − 1)) / n`. If the thickness is ≤ 0 (too many rings), every ring gets thickness 0 and `d`/`trackD` are `''`.
- Negative or undefined values → `fraction 0` and `defined: false` for undefined. `max ≤ 0` → all fractions 0.
- The single-value progress use case is `max` passed explicitly (the preset defaults it to 100, see PRD §5.5).

#### 2.6.8 Symbols (scatter)

```ts
export type SymbolType = 'circle' | 'square' | 'diamond' | 'triangle';
/** Path centred at (0,0) whose area equals π × radius² (equal visual weight across shapes). */
export function symbolPath(type: SymbolType, radius: number, precision?: number): string;
/** Symbol for series i: cycles circle, square, diamond, triangle. */
export function symbolForIndex(i: number): SymbolType;
```

`radius ≤ 0` or non-finite → `''`.

### 2.7 Hit-testing & keyboard navigation

#### 2.7.1 Hit index

```ts
export interface HitPoint extends Point {
  readonly seriesIndex: number;
  readonly datumIndex: number;
}

export type HitMode = 'x' | 'xy' | 'band' | 'radial';

export interface HitIndexOptions {
  mode: HitMode;
  /** For mode 'band': the category scale and orientation. */
  categoryScale?: BandScale;
  orientation?: Orientation;
  /** For mode 'radial': arcs (pie or radial bars) and centre. */
  arcs?: readonly { startAngle: number; endAngle: number; innerRadius: number; outerRadius: number; padAngle?: number; padRadius?: number; index: number; defined: boolean }[];
  center?: Point;
}

export interface HitResult {
  /** The datum index under the pointer (x/band: the column; xy/radial: the point/arc). */
  readonly datumIndex: number;
  /** Nearest single point (xy) or nearest series point at that column (x/band). */
  readonly point: HitPoint;
  /** x/band: every defined series point in that column, ascending seriesIndex. xy/radial: [point]. */
  readonly points: readonly HitPoint[];
  readonly distance: number;      // px from pointer to `point`
}

export interface HitIndex {
  readonly mode: HitMode;
  readonly size: number;
  find(x: number, y: number, options?: { maxDistance?: number /* = Infinity */ }): HitResult | undefined;
}

/** Build once per layout; points with non-finite x/y are ignored. */
export function createHitIndex(points: readonly HitPoint[], options: HitIndexOptions): HitIndex;

/** Convenience: createHitIndex + find (O(n log n) per call; prefer a cached index). */
export function findNearestPoint(points: readonly HitPoint[], target: Point, options: HitIndexOptions & { maxDistance?: number }): HitResult | undefined;
```

Behaviour and complexity per mode:

| Mode | Used by | Build | Query | Rule |
|---|---|---|---|---|
| `x` | line, area (and sparkline) | O(n log n): sort unique x columns | **O(log n)** binary search (bisect) on x | Nearest column by \|Δx\| only (y ignored). Ties → lower x (left). `point` = the column's point with the smallest \|Δy\| (ties → lower seriesIndex). |
| `band` | bar | O(n) group by category | **O(1)**: `categoryScale.invert(pixel)` on the category axis | Every point in the band. `point` = nearest by the value-axis distance. Outside the plot → `maxDistance` rule on the category axis. |
| `xy` | scatter | n ≤ 256: array; otherwise a **quadtree** (fixed depth ≤ 16, leaf capacity 8), O(n log n) | brute force O(n) for n ≤ 256; quadtree **O(log n)** on average | Euclidean nearest. Ties → lower seriesIndex, then lower datumIndex. |
| `radial` | pie, radial | O(n) | O(n), n is small | Pointer polar coords relative to `center`. The hit arc contains the angle within its padded bounds at the pointer radius, with `innerRadius ≤ r ≤ outerRadius + 8px`. Undefined arcs are never hit. |

- `maxDistance`: the result is `undefined` if `distance > maxDistance`. Adapters use `Infinity` for x/band (hovering anywhere in the plot shows the column) and **24 px** for xy (Default (can change)).
- Empty index → `find` returns `undefined`.
- Multi-series `x` mode with differing x arrays: columns are keyed by `roundTo(x, 2)`. A column contains the series that have a point at that x.
- 10 000 points: build < 10 ms, query < 0.05 ms (PRD §7).

#### 2.7.2 Keyboard navigation reducer

Pure state machine shared by both adapters. It is the single source of truth for keyboard behaviour.

```ts
export interface FocusState {
  readonly seriesIndex: number;   // index into the visible series list
  readonly datumIndex: number;
}

export interface NavModel {
  /** Visible series count (pie/radial: 1). */
  readonly seriesCount: number;
  /** Number of data rows (pie/radial: arcs). */
  readonly datumCount: number;
  /** Whether (series, datum) is a navigable defined point. */
  isDefined(seriesIndex: number, datumIndex: number): boolean;
  /** 'vertical' = categories along x. In 'horizontal', Up/Down move along categories. */
  readonly orientation: Orientation;
}

export type NavKey =
  | 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'
  | 'Home' | 'End' | 'PageUp' | 'PageDown' | 'Escape';

/** Returns the next state; null = no active point. Unknown keys return `state` unchanged. */
export function navigate(state: FocusState | null, key: NavKey, model: NavModel): FocusState | null;

/** True when `key` is handled (adapter then calls preventDefault). */
export function isNavKey(key: string): key is NavKey;
```

Rules (`along` = Right/Left in vertical orientation or Down/Up in horizontal; `across` = the other pair):

1. With no defined points: every key returns `null`.
2. With `state === null`:
   - `along+` (Right/Down), `Home` or `PageDown` → the first defined point of the first series that has one.
   - `along−`, `End` or `PageUp` → the last defined point of that series.
   - `across` keys → same as `along+`.
   - `Escape` → `null`.
3. `along±`: moves to the next/previous **defined** datum in the same series. At the ends it stays put, with no wrap.
4. `Home`/`End`: the first/last defined datum in the current series.
5. `PageDown`/`PageUp`: move by `max(1, round(datumCount / 10))` datums and land on the nearest defined datum in the direction of travel. Clamped at the ends.
6. `across±`: next/previous series, cycling through **visible** series without wrap. It keeps `datumIndex`; if that datum is undefined in the target series, it lands on the nearest defined datum (ties → lower index). A series with no defined points is skipped. With one series it is a no-op.
7. `Escape` → `null`.
8. If `state` is out of range (for example data shrank), it is first clamped into range, then the key is applied.

Pie/radial use `seriesCount: 1`, so both arrow pairs move between arcs: Right/Down = next, Left/Up = previous. Undefined arcs (value ≤ 0) are skipped.

Scatter walks the points of a series by ascending data x value for linear, log, and time scales and by domain order for band and point scales. Ties break by input index. Home, End, Left, Right, PageUp and PageDown use that order. Up and Down keep the input index when it is defined in the target series. Otherwise they select the nearest defined point by position in the x order, breaking ties toward the earlier position. Live announcements count only navigable points in that order. `FocusState.datumIndex` still identifies the original input row, and the point arrays, hit-test indices and table rows preserve input order.

### 2.8 Animation & interpolation

Core provides math only. Adapters own `requestAnimationFrame` and timing (§4.5).

```ts
export type Easing = (t: number) => number;        // t in [0,1] → [0,1] (may overshoot for custom beziers)
export const easeLinear: Easing;
export const easeCubicIn: Easing;
export const easeCubicOut: Easing;
export const easeCubicInOut: Easing;
export const easeExpOut: Easing;
/** CSS-compatible cubic-bezier(x1, y1, x2, y2); solved with Newton–Raphson + bisection fallback, error < 1e-6. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): Easing;
/** Parse a CSS easing string: 'linear' | 'ease' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'cubic-bezier(a,b,c,d)'. Unknown → undefined. */
export function parseEasing(css: string): Easing | undefined;
/** Parse a CSS <time> ('300ms' | '0.3s'); invalid → undefined. */
export function parseDuration(css: string): number | undefined;

/** Eased progress for elapsed ms; clamps to [0,1]; duration <= 0 → 1. */
export function progress(elapsed: number, duration: number, easing?: Easing /* = easeCubicOut */): number;

export function interpolateNumber(a: number, b: number): (t: number) => number;

/** Resample a polyline to exactly n points by index-proportional linear interpolation. */
export function resamplePoints(points: readonly Point[], n: number): Point[];

/** Interpolator between two point lists of possibly different lengths. */
export function interpolatePoints(from: readonly Point[], to: readonly Point[], options?: { baselineY?: number }): (t: number) => Point[];

export interface Keyed<V> { readonly key: string; readonly value: V }
/** Enter/update/exit matching by key, for bars and arcs. */
export function matchByKey<A, B>(prev: readonly Keyed<A>[], next: readonly Keyed<B>[]):
  { enter: Keyed<B>[]; update: { prev: Keyed<A>; next: Keyed<B> }[]; exit: Keyed<A>[] };
```

**Path morph strategy** (line/area). It works on pixel point arrays, never on `d` strings:

1. The adapter keeps the previous frame's per-series segments (the points actually drawn).
2. For each series key present in both old and new: `interpolatePoints(oldPoints, newPoints)`.
   - If the lengths differ, both are resampled to `N = max(m, n)` with `resamplePoints`: target index `j` maps to source position `s = j × (len − 1) / (N − 1)`, interpolating linearly between `floor(s)` and `ceil(s)`.
   - `m = 1`: replicate the point. `N = 1`: no resampling.
3. **Enter** (series or data newly present, `m = 0`): `from` = the new points with `y = baselineY` (the plot bottom, or the stack baseline), so the series grows from the baseline. **Exit** (`n = 0`): `to` = the old points with `y = baselineY`, then the element is removed.
4. Gaps: morphing operates on the flattened defined points. On the **final frame** (`t = 1`), the adapter renders the exact target path from `linePath`/`areaPath`, so gaps and curve are exact. Intermediate frames use `linePathFromPoints` with the target curve over the interpolated points.
5. Bars: `matchByKey` on `${seriesKey}|${category}`. Updates interpolate x/y/width/height; enters grow from the baseline (length 0 → final); exits shrink to the baseline.
6. Pie/radial: `matchByKey` on arc key. Updates interpolate start/end angles; enters grow from zero span at their final `startAngle`; exits collapse to zero span.
7. Interrupting an animation starts the next one from the **current interpolated** state, not from the old target.

### 2.9 Formatting & messages

#### 2.9.1 Format specs

```ts
/** Serializable number format (safe to pass from React Server Components). */
export interface NumberFormatSpec extends Intl.NumberFormatOptions {
  /** 'auto' derives fraction digits from the tick step. Default 'auto' for ticks. */
  precision?: 'auto' | number;
}
export type NumberFormat = NumberFormatSpec | ((value: number) => string);

export interface DateFormatSpec extends Intl.DateTimeFormatOptions {
  /** 'auto' = multi-scale format by tick interval (§2.9.3). Default 'auto'. */
  preset?: 'auto';
}
export type DateFormat = DateFormatSpec | ((value: Date) => string);

export interface FormatContext {
  locale?: string;            // BCP 47, default 'en-US' (never the host default, for SSR determinism)
  timeZone?: TimeZoneMode | string; // 'UTC' | 'local' | IANA id; default 'UTC'
  /** Tick step (numbers) or tick interval (dates), used by 'auto'. */
  step?: number;
  interval?: TimeInterval;
  /** Text for missing values. Default '–' (U+2013 en dash). */
  nullText?: string;
}
```

#### 2.9.2 Functions

```ts
/** Format a tick or value. Numbers use NumberFormat, Dates use DateFormat, strings pass through. */
export function formatTick(value: number | Date | string | null | undefined, format?: NumberFormat | DateFormat, context?: FormatContext): string;

/** Pre-bound formatters (adapters build one per axis/series and reuse it). */
export function createNumberFormatter(format?: NumberFormat, context?: FormatContext): (value: Maybe<number>) => string;
export function createDateFormatter(format?: DateFormat, context?: FormatContext): (value: Maybe<Date | number>) => string;
```

- **Number `'auto'` precision**: for `step > 0`, `fractionDigits` = the number of decimal digits of `step` after rounding it to 12 significant digits, clamped to [0, 10]. Examples: 0.25 → 2, 0.1 → 1, 5 → 0, 2500 → 0. Both `minimumFractionDigits` and `maximumFractionDigits` are set to it, so tick labels align. If no step is given, use `maximumFractionDigits: 2`.
- **Compact**: the `notation: 'compact'` passthrough (e.g. `{ notation: 'compact' }` → `1.2K`).
- **Percent**: `{ style: 'percent' }`. The value is a fraction (`0.25` → `25%`). Expand-mode stacks use this by default.
- `-0` → formatted as `0`. `NaN`/null/undefined → `nullText`. `±Infinity` → `'∞'`/`'−∞'`.
- `timeZone: 'local'` → `Intl.DateTimeFormat` without a `timeZone` option. An IANA id is passed through. An invalid IANA id falls back to `'UTC'` (no throw).

#### 2.9.3 Multi-scale date format (`preset: 'auto'`)

The tick's interval selects the format:

| Interval | Format | Example (`en-US`) |
|---|---|---|
| year | `{ year: 'numeric' }` | 2026 |
| month | `{ month: 'short' }`; January ticks add `year: 'numeric'` | Mar · Jan 2026 |
| week, day | `{ month: 'short', day: 'numeric' }` | Mar 4 |
| hour | `{ hour: 'numeric' }`; midnight ticks use the day format | 3 PM |
| minute | `{ hour: 'numeric', minute: '2-digit' }` | 3:15 PM |
| second | `{ hour: 'numeric', minute: '2-digit', second: '2-digit' }` | 3:15:30 PM |
| millisecond | as second + `fractionalSecondDigits: 3` | 3:15:30.250 PM |

Tooltip/announcement date values (not ticks) use `{ dateStyle: 'medium' }`, plus `timeStyle: 'short'` if the series' x data contains non-midnight times.

#### 2.9.4 Caching

`Intl.*` instances are cached in a module-level `Map` keyed by `JSON.stringify([locale, options])`, created lazily on first use. The cache is bounded to 64 entries with FIFO eviction. This is the only module-level mutable state in core. It is semantically pure.

#### 2.9.5 Messages (i18n of built-in strings)

```ts
export interface ChartMessages {
  chartType: Record<'line' | 'area' | 'bar' | 'pie' | 'donut' | 'radial' | 'scatter' | 'sparkline', string>; // e.g. 'Line chart'
  noData: string;                       // 'No data.'
  allHidden: string;                    // 'All series are hidden.'
  seriesCount: (n: number) => string;   // n => `${n} series`
  axisRange: (axis: string, from: string, to: string) => string; // 'X axis: Month, Jan to Dec.'
  seriesSummary: (s: { label: string; min: string; minAt: string; max: string; maxAt: string; trend: 'increasing' | 'decreasing' | 'flat' | 'mixed' }) => string;
  pieDescription?: (p: { chartType: string; count: number; hidden: number; total: string; largest?: { name: string; percent: string }; smallest?: { name: string; percent: string } }) => string;
  radialDescription?: (r: { chartType: string; count: number; hidden: number; max: string; rings: readonly { name: string; value: string; percent: string }[] }) => string;
  sparklineDescription?: (s: { first: string; last: string; change?: number }) => string;
  point: (p: { series: string; x: string; value: string; position: number; total: number; extra?: string }) => string;
  keyboardHint: string;                 // 'Use arrow keys to explore data points.'
  showTable: string;                    // 'Show data table'
  hideTable: string;                    // 'Hide data table'
  tableCaption: (title: string) => string;
  exceedsMax: string;                   // 'exceeds maximum'
  hidden: string;                       // 'hidden' (legend state suffix for SR)
  shown: string;                        // 'shown' (legend toggle announcement)
  total: string;                        // 'Total'
}
export const defaultMessages: ChartMessages; // English
/** Shallow-merge partial overrides (nested chartType merged too). */
export function resolveMessages(partial?: Partial<ChartMessages>): ChartMessages;
```

### 2.10 Layout model

The adapters' whole cartesian computation is one pure call. This is what guarantees React ≡ Angular.

#### 2.10.1 Series config

```ts
export interface SeriesConfig<T> {
  /** Unique id; also the default value key: toNumber(datum[key]). */
  key: string;
  label?: string;                         // default: key
  /** Any CSS color; default `var(--chart-${(i % 8) + 1})` where i = config index. */
  color?: string;
  value?: Accessor<T, Maybe<number>>;     // overrides datum[key]
  /** Value format for tooltip/table/announcements; default inherits the chart's valueFormat. */
  format?: NumberFormat;
  symbol?: SymbolType;                    // scatter; default symbolForIndex(i)
}
```

#### 2.10.2 `createChartModel`

```ts
export type XScaleType = 'band' | 'point' | 'linear' | 'time' | 'log';
export type YScaleType = 'linear' | 'log';
export type MarkKind = 'line' | 'area' | 'bar' | 'scatter';

export interface ChartModelInput<T> {
  data: readonly T[];
  series: readonly SeriesConfig<T>[];
  x: KeyOrAccessor<T, Maybe<XValue>>;
  /** Mark kind drives defaults (scale inference, includeZero, hit mode). */
  mark: MarkKind;
  xScale?: XScaleType;        // default: inferred (below)
  yScale?: YScaleType;        // default 'linear'
  orientation?: Orientation;  // default 'vertical'; 'horizontal' only meaningful for 'bar'
  stack?: StackMode;          // default 'none'
  hidden?: readonly string[]; // series keys hidden; default []
  width: number;              // px, outer
  height: number;             // px, outer
  margin?: Partial<Margin> | 'auto'; // default 'auto'
  axes?: { top?: boolean; right?: boolean; bottom?: boolean; left?: boolean }; // which axes are drawn (affects 'auto' margin); default { bottom: true, left: true }
  xDomain?: readonly [XValue, XValue] | readonly BandKey[];
  yDomain?: readonly [number | 'auto', number | 'auto'];
  yNice?: boolean | number;   // default true
  yIncludeZero?: boolean;     // default: true for bar/area, false for line/scatter
  xTickCount?: number;        // default 5 (continuous), band/point: auto-thinned
  yTickCount?: number;        // default 5
  xFormat?: NumberFormat | DateFormat;
  yFormat?: NumberFormat;     // default 'auto' precision; expand → percent
  valueFormat?: NumberFormat; // tooltip/table/announcement values; defaults to yFormat, or plain numbers for expand stacks
  bandPadding?: { inner?: number; outer?: number }; // default 0.2 / 0.1
  locale?: string;            // default 'en-US'
  timeZone?: TimeZoneMode | string; // default 'UTC'
  fontSize?: number;          // px, for 'auto' margin & tick thinning estimates; default 12
  precision?: number;         // default 2
  downsample?: boolean;       // default true (line/area only)
}

export interface Tick {
  readonly value: number | Date | BandKey;
  readonly label: string;
  readonly position: number;   // px along the axis (plot coordinates, i.e. outer coords incl. margin)
}

export interface SeriesPoint extends Point {     // x/y NaN when undefined
  readonly datumIndex: number;
  readonly value: number | null;                 // raw
  readonly y0?: number;                          // px baseline (area/stacked)
  readonly defined: boolean;
}

export interface ResolvedSeries<T> {
  readonly key: string;
  readonly label: string;
  readonly color: string;
  readonly configIndex: number;   // index in input.series (stable colour)
  readonly visibleIndex: number;  // -1 when hidden
  readonly hidden: boolean;
  readonly symbol: SymbolType;
  readonly points: readonly SeriesPoint[];     // one per datum, all data (not downsampled)
  readonly drawIndices: readonly number[] | null; // LTTB-selected datum indices; null = draw all
  readonly format: (v: Maybe<number>) => string;
  readonly stats: { min: number | null; minIndex: number; max: number | null; maxIndex: number; first: number | null; last: number | null; trend: 'increasing' | 'decreasing' | 'flat' | 'mixed' };
}

export interface ChartModel<T> {
  readonly width: number;
  readonly height: number;
  readonly margin: Margin;
  readonly plot: Rect;                    // inner area
  /** 'ok' | 'empty' (no data rows) | 'no-defined' (rows but no finite values) | 'all-hidden' | 'zero-size' (plot width or height <= 0) */
  readonly status: 'ok' | 'empty' | 'no-defined' | 'all-hidden' | 'zero-size';
  readonly orientation: Orientation;
  readonly xScale: AnyScale;              // horizontal axis scale
  readonly yScale: AnyScale;              // vertical axis scale
  readonly categoryScale: AnyScale;       // = x in vertical, y in horizontal
  readonly valueScale: LinearScale | LogScale;
  readonly xTicks: readonly Tick[];
  readonly yTicks: readonly Tick[];
  readonly series: readonly ResolvedSeries<T>[];  // config order, hidden included
  readonly visibleSeries: readonly ResolvedSeries<T>[];
  readonly xValues: readonly (XValue | null)[];   // raw x per datum
  readonly xLabels: readonly string[];            // formatted x per datum (tooltip/table)
  readonly stacked: readonly StackedSeries[] | null;
  readonly hitIndex: HitIndex;                    // mode from mark: line/area→x, bar→band, scatter→xy
  readonly navModel: NavModel;
  readonly format: { x: (v: Maybe<XValue>) => string; value: (v: Maybe<number>, seriesKey?: string) => string };
}

export function createChartModel<T>(input: ChartModelInput<T>): ChartModel<T>;
```

Rules:

- **xScale inference** (from the first defined x value):
  - `Date` → `'time'`.
  - number → `'linear'`.
  - string → `'band'` if `mark === 'bar'`, else `'point'`.
  - No defined x at all → `'band'` for bar, otherwise `'point'`.
  - A bar mark always uses `'band'` for the category axis. Any other `xScale` passed with bar is ignored, with a dev warning in the adapter.
- **Domains**:
  - Categorical domain = the distinct x values in data order.
  - Continuous x → `resolveDomain`, with no nice.
  - y → `resolveDomain` over the visible series values (or `stackExtent` when stacked), with `includeZero`, `nice` and fixed bounds from `yDomain`.
  - Stack `expand` → y domain `[min(0, stack min), max(0, stack max)]`, which is `[0, 1]` for all-positive data.
- **Ranges**: x range `[plot.x, plot.x + plot.width]`; y range `[plot.y + plot.height, plot.y]` (inverted). In `horizontal`, the category scale runs top → bottom: `[plot.y, plot.y + plot.height]`.
- **Margin `'auto'`** (deterministic, no text measurement):
  - top = 8; right = 8.
  - bottom = `axes.bottom ? fontSize + 12 : 8`.
  - left = `axes.left ? min(120, ceil(max(estimateTextWidth(yTickLabel, fontSize))) + 12) : 8`.
  - Right/top axes get the same treatment.
  - Horizontal orientation swaps the roles (the left axis shows category labels).
  - Partial margins override per side.
- **Band/point tick thinning**: show every `k`-th label, where `k = ceil(maxLabelWidth / (step − 4))`, so labels never overlap. The first label is always kept.
- **Status**:
  - `zero-size`: `width ≤ 0`, `height ≤ 0` or plot ≤ 0. Scales are still created (degenerate ranges), and `series[].points` are computed with NaN pixels. Hit index is empty.
  - `empty`: `data.length === 0`. Domains use the §2.4 defaults; ticks are still produced, so the axes render.
  - `no-defined`: rows exist but no visible series has a finite value.
  - `all-hidden`: every series is hidden.
- **Downsampling**: line/area with `drawIndices` = LTTB per segment to `2 × plot.width` points when the count exceeds that. Points, hit index and nav model always use full data.
- **Trend** (`stats.trend`): least-squares slope over (index, value) of the defined values. `|slope × (n − 1)| < 5% of (max − min)` → `'flat'`. Otherwise, if ≥ 80% of consecutive defined deltas share the slope's sign → `'increasing'`/`'decreasing'`, else `'mixed'`. Fewer than 2 defined → `'flat'`.

#### 2.10.3 Polar model

```ts
export interface PolarModelInput<T> {
  data: readonly T[];
  value: KeyOrAccessor<T, Maybe<number>>;
  name: KeyOrAccessor<T, Maybe<BandKey>>;
  kind: 'pie' | 'radial';
  width: number; height: number;
  hidden?: readonly string[];          // names hidden via legend (pie/radial legends toggle categories)
  innerRadius?: number;                // ratio 0–0.95 of outer radius; default 0 (pie), 0.6 (radial)
  padAngle?: number;                   // radians, default 0
  cornerRadius?: number;               // px, default 0
  startAngle?: number; endAngle?: number; // radians, default 0 / 2π
  sort?: 'none' | 'asc' | 'desc';
  max?: number;                        // radial only
  ringGap?: number;                    // radial only, px, default 4
  colors?: readonly string[];          // default var(--chart-1..8) cycling by data index
  valueFormat?: NumberFormat; locale?: string; timeZone?: TimeZoneMode | string;
  inset?: number;                      // px kept free around the circle for the hover offset, default 8
  precision?: number;
}

export interface PolarModel {
  readonly width: number; readonly height: number;
  readonly center: Point;              // (width/2, height/2)
  readonly outerRadius: number;        // max(0, min(width, height) / 2 − inset)
  readonly innerRadius: number;
  readonly status: 'ok' | 'empty' | 'no-defined' | 'all-hidden' | 'zero-size';
  readonly items: readonly { key: string; label: string; color: string; hidden: boolean; index: number }[];
  readonly arcs: readonly (PieArc | RadialBar)[]; // visible items only, input order
  readonly total: number;              // sum of positive visible values
  readonly hitIndex: HitIndex;         // mode 'radial'
  readonly navModel: NavModel;
  readonly format: { value: (v: Maybe<number>) => string; percent: (f: number) => string };
}

export function createPolarModel<T>(input: PolarModelInput<T>): PolarModel;
```

#### 2.10.4 Text estimate & tooltip placement

```ts
/** Deterministic width estimate: sum of per-char advance (digits/upper/lower/narrow/space classes) × fontSize. Never measures DOM. */
export function estimateTextWidth(text: string, fontSize: number): number;

export interface PlaceTooltipInput {
  anchor: Point;            // active point px (chart coords)
  size: { width: number; height: number }; // measured tooltip box (adapter measures in browser)
  bounds: Rect;             // chart outer rect (0,0,width,height)
  offset?: number;          // px, default 12
  prefer?: 'right' | 'left' | 'top'; // default 'right' for cartesian, 'top' for polar
}
/** Top-left position: tries prefer side, flips to the opposite side if it overflows, then clamps inside bounds. */
export function placeTooltip(input: PlaceTooltipInput): Point;
```

Character classes for `estimateTextWidth` (em units): digits 0.56, upper-case 0.64, lower-case 0.52, narrow (`.,:;'|!iIl1()[] `) 0.28, other 0.6. Results are rounded up to an integer px.

### 2.11 Accessibility helpers

```ts
export interface DescribeInput {
  kind: 'line' | 'area' | 'bar' | 'pie' | 'donut' | 'radial' | 'scatter' | 'sparkline';
  title?: string;
  model: ChartModel<unknown> | PolarModel;
  xLabel?: string;           // axis title, if any
  yLabel?: string;
  messages?: Partial<ChartMessages>;
  /** Max series summarised individually; the rest are counted. Default 5. */
  maxSeries?: number;
}

/** Plain-text description for aria-label/desc. Deterministic. */
export function describeChart(input: DescribeInput): string;

export function announcePoint(input: {
  model: ChartModel<unknown> | PolarModel;
  focus: FocusState;
  messages?: Partial<ChartMessages>;
}): string;

export interface DataTableModel {
  readonly caption: string;
  readonly columns: readonly { readonly key: string; readonly label: string; readonly numeric: boolean }[];
  /** First cell is the row header (x / category). Values are formatted strings; missing → nullText. */
  readonly rows: readonly { readonly key: string; readonly header: string; readonly cells: readonly string[] }[];
}

export function dataTableModel(input: { model: ChartModel<unknown> | PolarModel; title?: string; messages?: Partial<ChartMessages>; xLabel?: string }): DataTableModel;
```

**`describeChart` template** (English defaults; each sentence comes from `messages`):

```
{title}. {ChartType}, {n} series: {label1}, {label2}, … .
X axis: {xLabel?}, {firstXLabel} to {lastXLabel}.          // categorical: "{count} categories, {first} to {last}"
Y axis: {yLabel?}, {domainMin} to {domainMax}.
{label1}: from {first} to {last}, minimum {min} at {minAt}, maximum {max} at {maxAt}, trend {trend}.   // per series ≤ maxSeries
… and {k} more series.
```

- Pie/donut: `{title}. Donut chart, {n} slices, total {total}. Largest: {name} {percent}. Smallest: {name} {percent}.`
- Radial: `{title}. Radial chart, {n} rings. {name}: {value} of {max} ({percent})…` (each ring ≤ maxSeries).
- Sparkline: `{title}. Trend from {first} to {last}, {up|down} {percentChange}.` If the first value is 0, the percent clause is omitted.
- `pieDescription`, `radialDescription`, and `sparklineDescription` can replace the entire description after the optional title. They receive formatted labels and values. Sparkline `change` is a signed fraction and is omitted when the first value is zero or missing. Status overrides still apply.
- Status overrides:
  - `empty`/`no-defined` → `{title}. {ChartType}, no data.`
  - `all-hidden` → `{title}. {ChartType}. All series are hidden.`
  - `zero-size` → normal text, because the data is still describable.
- Hidden series are excluded and listed as `({k} hidden)`.

**`announcePoint`**: `{series}, {x}: {value}. {position} of {total}.` For example: `Revenue, Mar 2026: $4,200. 3 of 12.`

- Stacked: `extra` = `Total {sum}.`
- Pie: `{name}: {value}, {percent}. {i} of {n}.`
- Radial overflow appends `messages.exceedsMax`.
- `position`/`total` count **navigable** points of that series. A direct announcement for a nonpositive log value keeps the raw value and passes `position: 0` to the message callback. The default message omits the ordinal in that case.

**`dataTableModel`**:

- Cartesian: the columns are x plus one per **visible** series (hidden series omitted). There is one row per datum, in data order. `numeric` is true for value columns.
- Polar: the columns are name, value and percent.
- Stacked charts add a `Total` column.
- Caption = `messages.tableCaption(title ?? chartTypeName)`.
- The table always uses full data (never downsampled).

### 2.12 Edge-case matrix (normative)

"—" = not applicable. Every cell MUST have a unit test in C2.

| Case | Scales | `resolveDomain` | `linePath` / `areaPath` | `stackSeries` | `barRects` | `pieArcs` / `radialBars` | `createHitIndex` / `navigate` | `formatTick` | `createChartModel` / adapters |
|---|---|---|---|---|---|---|---|---|---|
| **Empty data** (`[]`) | n/a (scales take domains) | defaults §2.4 step 2 | `''` | each series `points: []` | `[]` | `[]` | `find` → `undefined`; `navigate` → `null` | — | `status: 'empty'`; axes with default-domain ticks; description "no data"; table with headers, no rows; chart not focusable (`tabindex` removed) |
| **Single point** | — | zero-extent rule §2.4 step 5 | `M x,y Z` (line) / zero-width area; adapter draws a dot | normal | one bar (or group) centred in its band | single arc = full circle/ring | finds it; nav stays on it | — | point scale puts it mid-plot; line shows dot always |
| **All values equal** | zero-extent: map → range midpoint, ticks `[d0]` | padded (0 → `[0,1]`; v → `[0.9v, 1.1v]`, or includeZero) | horizontal line | normal | equal bars | equal slices | x ties → left | — | trend `'flat'` |
| **Negative values** | fine | fine; includeZero spans both | fine | diverging below 0 | grow from baseline down/left; radius at value end | treated as 0, `defined: false` | fine | `−1,200` per locale | bar/area include 0 by default |
| **Mixed-sign stacks** | — | from `stackExtent` | per stack bounds | diverging (positives up, negatives down) | stacked segments both sides; outer segments rounded | — | fine | — | expand → domain `[−1, 1]` if negatives present |
| **NaN / null / undefined** | map → `NaN` | ignored | **gap** (new `M`); `connectNulls` → **skip** | contributes 0, `defined: false` | rect `defined: false`, size 0 | arc `defined: false`, `d: ''` | ignored in index; nav skips | `nullText` (`–`) | table cell `–`; announce skips |
| **±Infinity** | map → `NaN` (clamp → range end) | ignored | treated as undefined (gap) | as undefined | as undefined | as 0 | ignored | `∞` / `−∞` | as undefined |
| **Log scale with ≤ 0** | factory throws `RangeError` for domain ≤ 0; `map(≤0)` → `NaN` | `type:'log'` drops ≤ 0; none → `[1,10]` | gap | — | bar not drawn (`defined: false`) | — | ignored | — | geometry omitted for values ≤ 0; tooltip/table/announcement still show the raw value |
| **Container 0×0** | zero-width range: map → r0 | — | all points at r0 (degenerate, valid) | — | rects with 0 size | `outerRadius ≤ 0` → `d: ''` | empty index | — | `status: 'zero-size'`; adapter renders empty `<svg>` + aria-label + table; no throw, no NaN attributes in DOM (NaN coords are omitted) |
| **Reversed ranges / domains** | supported both ways; ticks ascending | returns `lo ≤ hi`; reversal is the caller's choice | fine | — | rect normalised | `endAngle < startAngle` → counter-clockwise | fine | — | y range is reversed by design |
| **Very large data (10k)** | O(1) map | O(n) | O(n) string build, < 8 ms | O(n × k) | O(n × k) | — (small n expected; O(n)) | build O(n log n), find O(log n) | cached Intl | LTTB for drawing; full data for hit/nav/table; table of 10k rows is rendered (sr-only) but **virtual rendering is out of scope**. Adapters set `content-visibility: auto` on the table container |
| **Duplicate categories** | band dedupes (first wins) | — | — | rows stay separate | rects of duplicate rows overlap at the same band (documented; user should aggregate) | keys may repeat; `index` disambiguates | `band` groups by category key | — | dev warning in adapters |
| **Unsorted x (continuous)** | — | — | drawn in input order; `monotone` falls back to linear per §2.6.1 | — | — | — | `x` mode sorts internally | — | dev warning: "x values are not sorted" |
| **Non-numeric strings as values** | — | `toNumber` coercion; non-numeric ignored | as undefined | as undefined | as undefined | as 0 | ignored | passthrough for string ticks | — |

---

## 3. Adapter shared model (React ≡ Angular)

**Behaviour MUST be identical** in both adapters. That covers the DOM structure (element types, attributes, order), classes, `data-slot` names, defaults, events and their payloads, keyboard handling, announcements, animation timing and the SSR output. The parity suite (C4) renders the same fixtures in both example apps and compares DOM snapshots (after normalising framework-specific attributes such as `_ngcontent-*` and `ng-reflect-*`) and screenshots.

### 3.1 Naming mapping

| Concept | React | Angular |
|---|---|---|
| Component names | `Chart`, `Line`, `Area`, `Bar`, `Scatter`, `Pie`, `RadialBar`, `Axis`, `Grid`, `Tooltip`, `Legend` | `NoirChart` (`<noir-chart>`), `NoirLine` (`svg:g[noirLine]`), `NoirArea`, `NoirBar`, `NoirScatter`, `NoirPie`, `NoirRadialBar`, `NoirAxis`, `NoirGrid` (all `svg:g[…]`), `NoirTooltip` (`<noir-chart-tooltip>`), `NoirLegend` (`<noir-chart-legend>`) |
| Inputs | props, same name | `input()` with the same name |
| Events | `onXxx` prop | `xxx` via `output()`. Example: `onActiveChange` ↔ `(activeChange)` |
| Two-way state | `value` + `onValueChange` + `defaultValue` | `model()` → `[(value)]` |
| Custom render | render prop `(ctx) => ReactNode` | `<ng-template noirXxx let-ctx>` structural directive, with typed context via `ngTemplateContextGuard` |
| Class passthrough | `className` | `class` on the host (merged) |
| Context access | `useChart()` | `injectChart()` |

**Why `svg:g[noir…]` attribute selectors in Angular:** custom elements are not valid children of `<svg>`. Marks and axes are therefore attribute components on `<svg:g>` elements, which Angular content-projects into the chart's `<svg>`. HTML pieces (tooltip, legend) are element components projected into HTML slots.

### 3.2 DOM structure (both adapters)

```html
<div class="noir-chart {className}" data-slot="chart" data-status="ok|empty|no-defined|all-hidden|zero-size"
     style="--chart-height: {height}px; height: {height}px; position: relative">
  <!-- legend (position top) projects here -->
  <svg data-slot="chart-svg" role="img" aria-label="{accessible name}" aria-describedby="{descId}"
       aria-roledescription="interactive chart" tabindex="0"
       width="100%" height="{height}" viewBox="0 0 {width} {height}" preserveAspectRatio="xMidYMid meet"
       focusable="false">
    <defs>…gradients/clipPath ids…</defs>
    <g data-slot="chart-grid">…</g>
    <g data-slot="chart-marks" clip-path="url(#{clipId})">
      <g data-slot="chart-series" data-series="{key}" data-mark="line|area|bar|scatter|pie|radial">…</g>
    </g>
    <g data-slot="chart-axis" data-position="bottom">…</g>
    <g data-slot="chart-cursor" aria-hidden="true">…crosshair / band highlight…</g>
    <g data-slot="chart-active" aria-hidden="true">…active point marker…</g>
    <rect data-slot="chart-overlay" fill="transparent" style="touch-action: pan-y" …/>  <!-- pointer target -->
  </svg>
  <div data-slot="chart-tooltip" aria-hidden="true" …>…</div>
  <!-- legend (position bottom) projects here -->
  <p id="{descId}" class="noir-sr-only" data-slot="chart-desc">{keyboard hint}</p>
  <div class="noir-sr-only" data-slot="chart-live" aria-live="polite" aria-atomic="true">{announcement}</div>
  <div data-slot="chart-table-region">  <!-- per `table` mode, §4.3.5 --> </div>
</div>
```

- The accessible name (`aria-label`) = `describeChart(...)`, or `description` if given. `aria-describedby` points to the keyboard hint, which is present only when interactive.
- `aria-roledescription` and `tabindex="0"` are present only when the chart is interactive **and** `status` is `ok`. Otherwise both are absent.
- The SVG keeps `role="img"`. The rationale for making it focusable: it is the single keyboard target for the point explorer. Screen-reader users in browse mode get the full accessible name plus the data table, which is the primary non-visual path. Focus-mode users and sighted keyboard users get the explorer and live announcements.
- Ids come from `useId()` (React) or the `NoirIdGenerator` service (Angular, §4.2). Both produce `noir-{n}`-style ids that are stable between SSR and hydration.

### 3.3 Event payloads

```ts
export interface ActivePoint {
  readonly seriesKey: string;
  readonly seriesIndex: number;      // visible index
  readonly datumIndex: number;
  readonly datum: unknown;           // typed as T in generic components
  readonly x: XValue | null;
  readonly value: number | null;
  readonly source: 'pointer' | 'keyboard' | 'touch';
}
```

| Event | React | Angular | When |
|---|---|---|---|
| active change | `onActiveChange(p: ActivePoint \| null)` | `activeChange: OutputRef<ActivePoint \| null>` | The active point changes (pointer, touch, keyboard, Escape, blur). It is not fired on re-render if the value is unchanged (same series + datum). |
| point click | `onPointClick(p: ActivePoint)` | `pointClick` | Pointer click on a hit, or Enter/Space on the focused point |
| hidden series | `onHiddenSeriesChange(keys: string[])` | `hiddenSeries` model change | Legend toggles |

### 3.4 Rendering rules shared by marks

- Colours: a series colour is applied as `stroke`/`fill` **presentation attributes** with CSS-variable values (`stroke="var(--chart-1)"`), so marks render correctly without any stylesheet. Theme CSS may refine them.
- Non-finite coordinates never reach the DOM. Elements whose geometry is undefined are omitted, except bars, which render with 0 size so their keys stay stable for animation.
- Line/area draw `drawIndices` (downsampled) but hit/nav use full data.
- All numbers written to attributes go through `roundTo(…, 2)`.

---

## 4. Adapters

### 4.1 React specifics

#### 4.1.1 Typing

All components are generic over the row type: `Chart<T>`, and marks read `T` from context through a typed factory hook when needed. Example: `<Chart<Row> data={rows} … />`. No `any` in public types. Accessors are typed `KeyOrAccessor<T, …>`.

#### 4.1.2 `'use client'` and RSC

- The package entry `dist/index.js` begins with `'use client';`. Every export of `@noir-ui/chart-react` is therefore a client reference. Types-only re-exports are fine.
- Charts can be **rendered from a Server Component** when every prop is serializable:
  - `data`: plain objects, strings, numbers, booleans, `Date`, null.
  - `x`/`dataKey`: string keys.
  - Formats: `NumberFormatSpec`/`DateFormatSpec` objects.
  - `series`: config objects without `value` accessors.
- Function props (accessors, formatter functions, render props, event handlers) require the parent to be a Client Component. This is documented in the React docs page.
- Registry preset files (`line-chart.tsx`, …) also start with `'use client'`.
- `@noir-ui/chart-core` has no directive. It is safe on the server and in Server Components (e.g. to pre-format data).
- No `window`, `document`, `matchMedia` or `ResizeObserver` access during render. Access happens only in effects or event handlers.

#### 4.1.3 Hooks and effects

- `useIsomorphicLayoutEffect` (layout effect in the browser, no-op on the server) for the first measurement, which avoids a flash at the fallback size.
- State updates from ResizeObserver and pointermove are coalesced with `requestAnimationFrame` (one layout per frame).
- `createChartModel` is memoised with `useMemo` on its input fields. Accessor identity matters, so the docs recommend stable functions or string keys.

### 4.2 Angular specifics

- **Standalone** components with `changeDetection: ChangeDetectionStrategy.OnPush`, `encapsulation: ViewEncapsulation.None` (styles come from `styles.css`/Tailwind, keyed by `data-slot`).
- **Signals only**:
  - Inputs use `input()` / `input.required()`; outputs use `output()`; two-way state uses `model()`.
  - Derived state uses `computed()`. The model is `computed(() => createChartModel({...}))`.
  - Side effects use `effect()` only for animation scheduling, never to propagate state.
  - No `@Input()`/`@Output()` decorators, no `EventEmitter`, no `ngOnChanges`.
- **Zoneless**:
  - Correct under `provideZonelessChangeDetection()`. All async updates (ResizeObserver, rAF, pointer events registered outside templates) write to signals, which schedules change detection.
  - No `NgZone.run`, `ApplicationRef.tick` or `ChangeDetectorRef.detectChanges` requirements.
  - Pointer listeners are template `(pointermove)` bindings or `Renderer2.listen` calls that write signals.
- **SSR**:
  - Browser-only work (ResizeObserver, `matchMedia`, rAF, tooltip measurement) runs in `afterNextRender` / `afterRenderEffect`, and is cleaned up with `DestroyRef.onDestroy`.
  - No `isPlatformBrowser` branching in render templates, so the server output matches client hydration.
  - Compatible with `provideClientHydration()` (incremental hydration welcome; no `ngSkipHydration` needed).
- **Ids**: `NoirIdGenerator` (`providedIn: 'root'`) hands out `noir-{n}` with a per-application counter. Server (per request) and client both start at 0, so ids match during hydration.
- **Context**: `NoirChart` provides `NOIR_CHART_CONTEXT` (an `InjectionToken<ChartContext>`). Child primitives call `injectChart()`.
- **Template customisation**: `ng-template` directives `noirTooltipContent`, `noirLegendItem`, `noirCenterLabel`, `noirTableToggle`. Each has a static `ngTemplateContextGuard` so `let-ctx` is typed.
- Exported convenience array: `export const NOIR_CHART = [NoirChart, NoirLine, NoirArea, NoirBar, NoirScatter, NoirPie, NoirRadialBar, NoirAxis, NoirGrid, NoirTooltip, NoirLegend, NoirTooltipContent, NoirLegendItem, NoirCenterLabel, NoirTableToggle] as const;`

### 4.3 Accessibility, keyboard, live region, data table

#### 4.3.1 Roles & attributes

As in §3.2. Additional rules:

- Marks, axes, grid, cursor and tooltip are presentational: they sit inside `role="img"` (their children are not exposed) or are marked `aria-hidden="true"`.
- The legend lives **outside** the SVG: `<ul data-slot="chart-legend" role="list">` with `<li>` → `<button type="button" aria-pressed="true|false">`. Each button's accessible name is the series label. A hidden series gets an sr-only suffix `messages.hidden`.
- The table toggle is a native `<button type="button" aria-expanded aria-controls="{tableId}">`.

#### 4.3.2 Keyboard model

The SVG (`tabindex="0"`) receives the `keydown` events. The adapter calls `isNavKey(e.key)`; if true it calls `preventDefault()`, then `navigate(state, key, model.navModel)`.

| Key | Action |
|---|---|
| Tab / Shift+Tab | Enter/leave the chart (single tab stop). On **blur** the active point is cleared (`activeChange(null)`, source `keyboard`). |
| ← / → | Previous/next defined point in the current series (vertical layouts, pie, radial) |
| ↑ / ↓ | Previous/next visible series at the same x (multi-series). In **horizontal** bar layout ↑/↓ move along categories and ←/→ switch series. Pie/radial: same as ←/→. |
| Home / End | First / last point of the current series |
| PageUp / PageDown | Jump ~10% of the points |
| Enter / Space | Fire `pointClick` for the active point (no-op if none) |
| Escape | Clear the active point; focus stays on the chart |

On focus, nothing is selected. The first navigation key selects the first point (or the last, for ←/End/PageUp) per §2.7.2. The keyboard-active point shows the tooltip and the active marker exactly like hover.

For scatter, keyboard traversal and live-region ordinals follow ascending x as specified in §2.7.2. Data table rows stay in input order.

#### 4.3.3 Live announcements

- One `aria-live="polite" aria-atomic="true"` sr-only region per chart.
- When the active point changes **from the keyboard**, its text is set to `announcePoint(...)`. Clearing via Escape empties it.
- Pointer/touch changes do **not** update it.
- To make a repeated identical string re-announce, the adapter clears the text and sets it again on the next animation frame.
- Hiding or showing a series via the legend announces `{label} {messages.hidden}` / `{label} {messages.shown}`.

#### 4.3.4 Description

The SVG's `aria-label` is `describeChart(...)` or the `description` prop. It is recomputed when data, hidden series or the title change. It never includes the keyboard hint; that lives in `aria-describedby`.

#### 4.3.5 Data table

`table` prop/input: `'sr-only' | 'toggle' | 'visible' | 'none'`. Default **`'sr-only'`**.

- The markup comes from `dataTableModel(...)`:
  - `<table data-slot="chart-table">` with `<caption>`.
  - `<thead><tr><th scope="col">…`.
  - `<tbody><tr><th scope="row">{header}</th><td>…`.
  - Numeric cells get `data-numeric` for right alignment and tabular numerals.
- `sr-only`: the wrapper has class `noir-sr-only`.
- `toggle`: a visible button (`messages.showTable` / `hideTable`) with `aria-expanded`. While collapsed the table is still rendered **sr-only**, so screen-reader access never depends on the toggle. Expanding makes it visible below the chart. Custom button content: React `renderTableToggle={(state) => …}`, Angular `ng-template noirTableToggle`.
- `visible`: always shown.
- `none`: not rendered. Allowed only when the page provides an equivalent; the docs warn about this.
- Large tables: the wrapper gets `content-visibility: auto`.

#### 4.3.6 Focus ring

`[data-slot="chart-svg"]:focus-visible { outline: var(--chart-focus-ring-width) solid var(--chart-focus-ring); outline-offset: var(--chart-focus-ring-offset); }`. This is shipped in `styles.css` and in the Tailwind classes. The active point marker uses `--chart-active-ring`.

### 4.4 Responsive sizing & SSR

| Prop/input | Type | Default | Meaning |
|---|---|---|---|
| `height` | `number` | `300` | Outer height in px. Fixed, so there is no layout shift. |
| `width` | `number \| 'auto'` | `'auto'` | `'auto'` = container width via ResizeObserver. A number fixes the width. |
| `aspectRatio` | `number \| undefined` | `undefined` | If set and `width` is `'auto'`, height = measured width / aspectRatio. The container reserves space with CSS `aspect-ratio`, which avoids CLS. Overrides `height`. |
| `initialWidth` | `number` | `640` | Layout width for SSR and the first render before measurement. Default (can change). |

- **Measurement**: ResizeObserver on the root `div` (`contentBoxSize`). Width is rounded to integer px. Updates are rAF-coalesced, and a change of less than 1 px is ignored. The observer is disconnected on destroy.
- **SSR output**: the full chart computed at `initialWidth × height`, with `viewBox="0 0 {initialWidth} {height}"`, `width="100%"` and `preserveAspectRatio="xMidYMid meet"`. The container's height is fixed, so before hydration the chart scales uniformly inside a stable box. After the first measurement the layout is recomputed at the real width, the viewBox matches 1:1, and the update happens without animation.
- **0×0 / hidden containers** (`display:none`, collapsed panel): `status: 'zero-size'` → empty `<svg>` (no marks/axes), the accessible name and table still render, and the chart is not focusable. When the container becomes visible, ResizeObserver fires and the chart renders without an enter animation.
- No `window.innerWidth` fallbacks. No polling.

### 4.5 Motion

| Prop/input | Type | Default |
|---|---|---|
| `animate` | `boolean` | `true` |
| `animationDuration` | `number` (ms) | from `--chart-motion-duration`, else 400 |
| `animationEasing` | `'linear' \| 'ease' \| 'ease-in' \| 'ease-out' \| 'ease-in-out' \| string` (CSS cubic-bezier) | from `--chart-motion-easing`, else `easeCubicOut` |

- Token reading: once per chart after mount, via `getComputedStyle(root)` → `parseDuration`/`parseEasing`.
- **Reduced motion**: the adapter subscribes to `matchMedia('(prefers-reduced-motion: reduce)')`. When it matches, the morph/draw/enter animations are skipped: the final state is rendered immediately, and the crosshair/tooltip use no CSS transitions (`styles.css` also contains the `@media (prefers-reduced-motion: reduce)` rules). Live changes of the preference apply immediately.
- **SSR/first paint**: the server renders the final state. The enter animation (if any; its style is defined by DESIGN.md) starts after mount, only when motion is allowed and the chart is in the viewport (IntersectionObserver, threshold 0.2, played once).
- Data changes → morph per §2.8. Resize → no animation.
- Crosshair and tooltip move with `transform` only; opacity is used for show/hide. Nothing animates layout properties.
- One rAF loop per chart, cancelled on destroy and on new data (interrupt rule §2.8 #7).

### 4.6 Primitives reference

Each table lists props (React) = inputs (Angular), with the same names, types and defaults. `T` = row type. `NumberFormat`, `DateFormat`, `Curve`, etc. are from core (§2).

#### 4.6.1 `Chart` / `<noir-chart>`

Cartesian **and** polar container. Exactly one kind of mark per chart in v0.1.0 (line, area, bar, scatter, pie or radial). Combo charts are a non-goal. A dev warning is logged if marks of different kinds are mixed; the first mark kind wins. The mark kind is inferred from children/content **at construction time** (React: by scanning `children` element types; Angular: `contentChildren()` of mark types, available before first render), or set explicitly with `mark`. Default (can change): explicit `mark` is optional; presets always pass it.

| Prop / input | Type | Default | Notes |
|---|---|---|---|
| `data` | `readonly T[]` | **required** | |
| `series` | `readonly SeriesConfig<T>[]` | `[]` | Cartesian: required for marks to draw. Polar: optional (labels/colours by name). |
| `x` | `KeyOrAccessor<T, Maybe<XValue>>` | — | Cartesian: required. Polar: not used. |
| `mark` | `'line' \| 'area' \| 'bar' \| 'scatter' \| 'pie' \| 'radial'` | inferred | |
| `xScale` | `XScaleType` | inferred §2.10.2 | |
| `yScale` | `YScaleType` | `'linear'` | |
| `orientation` | `Orientation` | `'vertical'` | bar only |
| `stack` | `StackMode` | `'none'` | area, bar |
| `xDomain`, `yDomain`, `yNice`, `yIncludeZero`, `xTickCount`, `yTickCount`, `bandPadding` | see `ChartModelInput` | see §2.10.2 | |
| `xFormat` | `NumberFormat \| DateFormat` | auto | |
| `yFormat` | `NumberFormat` | auto | |
| `valueFormat` | `NumberFormat` | = `yFormat` | |
| `margin` | `Partial<Margin> \| 'auto'` | `'auto'` | |
| `height`, `width`, `aspectRatio`, `initialWidth` | §4.4 | | |
| `title` | `string` | `undefined` | Leads the accessible name, e.g. "Monthly revenue." |
| `description` | `string` | auto | Replaces the auto description |
| `xLabel`, `yLabel` | `string` | `undefined` | Used in descriptions/table headers; visual axis titles come from `Axis label` |
| `table` | `'sr-only' \| 'toggle' \| 'visible' \| 'none'` | `'sr-only'` | §4.3.5 |
| `interactive` | `boolean` | `true` | `false`: not focusable, no pointer handlers, no tooltip/live region |
| `locale` | `string` | `'en-US'` | |
| `timeZone` | `'UTC' \| 'local' \| string` | `'UTC'` | |
| `messages` | `Partial<ChartMessages>` | English | |
| `animate`, `animationDuration`, `animationEasing` | §4.5 | | |
| `downsample` | `boolean` | `true` | |
| `hiddenSeries` / `defaultHiddenSeries` (React) · `hiddenSeries` model (Angular) | `readonly string[]` | `[]` | |
| **Polar-only**: `nameKey` | `KeyOrAccessor<T, Maybe<BandKey>>` | — | required for pie/radial |
| **Polar-only**: `dataKey` | `KeyOrAccessor<T, Maybe<number>>` | — | required for pie/radial (may also be set on `Pie`/`RadialBar`, see below) |
| `className` (React) / host `class` | `string` | — | |
| **Events** | `onActiveChange`/`activeChange`, `onPointClick`/`pointClick`, `onHiddenSeriesChange`/`hiddenSeries` model | | §3.3 |

Polar options (`innerRadius`, `padAngle`, `cornerRadius`, `startAngle`, `endAngle`, `sort`, `max`, `ringGap`) are props of `Pie`/`RadialBar`. The chart reads them through context to build the `PolarModel`.

**Children / content**: marks, `Grid`, `Axis` go in the SVG. `Tooltip` and `Legend` go in the HTML layer. React renders children in this fixed order regardless of JSX order: SVG layer `Grid` → marks → `Axis` → cursor/active; HTML layer: legend-top, tooltip, legend-bottom. Angular uses projection slots: `<ng-content select="[noirGrid]">`, `<ng-content select="[noirLine],[noirArea],[noirBar],[noirScatter],[noirPie],[noirRadialBar]">`, `<ng-content select="[noirAxis]">`, `<ng-content select="noir-chart-tooltip">`, `<ng-content select="noir-chart-legend">`.

**Empty states**: when `status !== 'ok'`, the plot shows a centred `<text data-slot="chart-empty">` with `messages.noData`/`allHidden` (zero-size shows nothing). Axes still render for `empty`/`no-defined`/`all-hidden`, using the default domains.

#### 4.6.2 `Line` / `svg:g[noirLine]`

| Prop / input | Type | Default |
|---|---|---|
| `dataKey` | `string \| readonly string[]` | all series in `Chart.series` |
| `curve` | `Curve` | `'linear'` (preset default `'monotone'`) |
| `connectNulls` | `boolean` | `false` |
| `strokeWidth` | `number` | `var(--chart-stroke-width)` |
| `dots` | `'none' \| 'active' \| 'all'` | `'active'` |
| `dotRadius` | `number` | `var(--chart-dot-radius)` |

- Renders one `<path data-slot="chart-line" fill="none" stroke="{color}" stroke-linejoin="round" stroke-linecap="round">` per series.
- Isolated points (single-point segments) get a `<circle data-slot="chart-dot">` even when `dots='none'`, so the data stays visible.
- `dots='all'` draws circles at every defined point. Above 500 defined points a dev warning suggests `'active'`.

#### 4.6.3 `Area` / `svg:g[noirArea]`

| Prop / input | Type | Default |
|---|---|---|
| `dataKey` | `string \| readonly string[]` | all series |
| `curve` | `Curve` | `'linear'` |
| `connectNulls` | `boolean` | `false` |
| `fill` | `'gradient' \| 'solid' \| 'none'` | `'gradient'` |
| `stroke` | `boolean` | `true` (top edge line) |
| `baseline` | `number` | `0` (clamped into the y domain) |

- Gradient: `<linearGradient id="{chartId}-{key}">` with stops `--chart-area-opacity` → `--chart-area-opacity-end`, both in the series colour.
- Stacking follows `Chart.stack`. Draw order is bottom series first.
- `dots` behaves as in `Line` (`'active'`).

#### 4.6.4 `Bar` / `svg:g[noirBar]`

| Prop / input | Type | Default |
|---|---|---|
| `dataKey` | `string \| readonly string[]` | all series |
| `radius` | `number` | `var(--chart-bar-radius)` resolved at mount; `0` during SSR (Default (can change): presets pass an explicit number, so SSR matches) |
| `barGap` | `number` | `0.1` (`groupPadding`) |
| `maxBarSize` | `number` | `Infinity` |
| `activeStyle` | `'dim-others' \| 'none'` | `'dim-others'` (non-active categories get `opacity: var(--chart-inactive-opacity)`) |

- Renders `<rect>` (or `<path d>` when rounded) with `data-slot="chart-bar"`, `data-series`, `data-index`.
- `Chart.orientation` and `Chart.stack` decide the layout. The category gap is `bandPadding.inner`.

#### 4.6.5 `Scatter` / `svg:g[noirScatter]`

| Prop / input | Type | Default |
|---|---|---|
| `dataKey` | `string \| readonly string[]` | all series |
| `size` | `number` | `4` (radius px) |
| `sizeKey` | `KeyOrAccessor<T, Maybe<number>>` | — (bubble: radius = sqrt-scaled into `sizeRange`) |
| `sizeRange` | `readonly [number, number]` | `[3, 16]` |
| `symbol` | `SymbolType \| 'by-series'` | `'by-series'` |

Each point is a `<path data-slot="chart-symbol" transform="translate(x,y)" d="{symbolPath}">`. Hit mode `xy`, max distance 24 px.

#### 4.6.6 `Pie` / `svg:g[noirPie]`

| Prop / input | Type | Default |
|---|---|---|
| `dataKey` | `KeyOrAccessor<T, Maybe<number>>` | from `Chart.dataKey` |
| `nameKey` | `KeyOrAccessor<T, Maybe<BandKey>>` | from `Chart.nameKey` |
| `innerRadius` | `number` (ratio 0–0.95) | `0` |
| `padAngle` | `number` (**degrees**) | `0` |
| `cornerRadius` | `number` (px) | `0` |
| `startAngle` / `endAngle` | `number` (**degrees**, 0 = 12 o'clock, clockwise) | `0` / `360` |
| `sort` | `'none' \| 'asc' \| 'desc'` | `'none'` |
| `activeOffset` | `number` (px the active slice moves outward via `transform`) | `4` |
| center label | React `centerLabel?: (ctx: { total: number; active: PieArc \| null; format: (v: number) => string }) => ReactNode` · Angular `ng-template noirCenterLabel let-ctx` | none |

Slice colours: `series` config entry whose `key === String(name)`, otherwise `var(--chart-{(i % 8) + 1})`. The centre label renders in an HTML overlay centred on the chart (not SVG text), so it can be styled with normal CSS.

#### 4.6.7 `RadialBar` / `svg:g[noirRadialBar]`

| Prop / input | Type | Default |
|---|---|---|
| `dataKey`, `nameKey` | as Pie | |
| `max` | `number` | max of values (§2.6.7); presets: 100 for single progress |
| `innerRadius` | `number` (ratio) | `0.6` |
| `ringGap` | `number` (px) | `4` |
| `startAngle` / `endAngle` | degrees | `0` / `360` |
| `cornerRadius` | `number` (px) | `0` |
| `track` | `boolean` | `true` (`fill: var(--chart-track)`) |
| center label | as Pie | |

#### 4.6.8 `Axis` / `svg:g[noirAxis]`

| Prop / input | Type | Default |
|---|---|---|
| `position` | `'top' \| 'right' \| 'bottom' \| 'left'` | **required** |
| `tickCount` | `number` | 5 (continuous); categorical: all, auto-thinned |
| `tickValues` | `readonly (number \| Date \| BandKey)[]` | — (overrides ticks) |
| `tickFormat` | `NumberFormat \| DateFormat` | chart `xFormat`/`yFormat` |
| `tickSize` | `number` | `0` |
| `tickPadding` | `number` | `8` |
| `line` | `boolean` | `false` (domain line) |
| `label` | `string` | — (axis title; also feeds `xLabel`/`yLabel` if those are unset) |
| `hideTicks` | `boolean` | `false` |

- Axes in the category direction use the category scale; the other direction uses the value scale.
- Tick labels are `<text data-slot="chart-tick-label">` with `font-variant-numeric: tabular-nums`, positioned with `dominant-baseline`/`text-anchor`, never measured.
- With `status: 'zero-size'`, axes are not rendered.

#### 4.6.9 `Grid` / `svg:g[noirGrid]`

| Prop / input | Type | Default |
|---|---|---|
| `horizontal` | `boolean` | `true` |
| `vertical` | `boolean` | `false` |
| `strokeDasharray` | `string` | `var(--chart-grid-dash)` |

Lines sit at the value-axis ticks (horizontal lines in vertical layout) and at the category ticks (vertical lines). Crisp-edge alignment: line positions are rounded to `n + 0.5` px when `--chart-grid-width` is odd. The adapter reads it once at mount; SSR assumes 1.

#### 4.6.10 `Tooltip` / `<noir-chart-tooltip>`

| Prop / input | Type | Default |
|---|---|---|
| `cursor` | `'line' \| 'band' \| 'none'` | `'line'` for line/area/scatter (scatter: crosshair both axes), `'band'` for bar, `'none'` for pie/radial |
| `indicator` | `'dot' \| 'line' \| 'dashed'` | `'dot'` |
| `hideLabel` | `boolean` | `false` |
| `hideIndicator` | `boolean` | `false` |
| `labelFormat` | `DateFormat \| NumberFormat \| ((x: XValue \| null) => string)` | chart x format |
| `valueFormat` | `NumberFormat` | chart `valueFormat` |
| `showTotal` | `boolean` | `true` when stacked |
| `offset` | `number` | `12` |
| custom content | React `content?: (ctx: TooltipContext<T>) => ReactNode` · Angular `ng-template noirTooltipContent let-ctx` | default markup |

```ts
export interface TooltipContext<T> {
  readonly active: ActivePoint;
  readonly label: string;                               // formatted x / name
  readonly items: readonly { key: string; label: string; color: string; value: number | null; formatted: string; datum: T }[];
  readonly total: { value: number; formatted: string } | null;
}
```

- The tooltip is an HTML `div[data-slot="chart-tooltip"]` absolutely positioned at `transform: translate3d(x, y, 0)` (from `placeTooltip`), `aria-hidden="true"`, `pointer-events: none`.
- It shows/hides via `opacity`, with `--chart-motion-duration-fast` unless reduced motion.
- It is measured in the browser after render (one `getBoundingClientRect` per content change, not per move).
- Default markup: `[data-slot=tooltip-label]` then rows `[data-slot=tooltip-item]` (indicator, label, value), then the optional `[data-slot=tooltip-total]`.
- Item order: series config order. Stacked charts list top-down (reverse stack order). Undefined values are omitted.

#### 4.6.11 `Legend` / `<noir-chart-legend>`

| Prop / input | Type | Default |
|---|---|---|
| `position` | `'top' \| 'bottom'` | `'bottom'` |
| `align` | `'start' \| 'center' \| 'end'` | `'start'` |
| `interactive` | `boolean` | `true` (buttons toggle visibility) |
| custom item | React `item?: (ctx: LegendItemContext) => ReactNode` · Angular `ng-template noirLegendItem let-ctx` | default markup |

```ts
export interface LegendItemContext {
  readonly key: string; readonly label: string; readonly color: string;
  readonly hidden: boolean; readonly index: number;
  toggle(): void;
}
```

- Items come from `series` (cartesian) or `PolarModel.items` (polar).
- Hovering or focusing a legend item highlights that series: the others get `--chart-inactive-opacity`. This is not announced.
- When `interactive=false`, plain `<li>` elements are rendered with no buttons.

### 4.7 Context access

```ts
// React
export function useChart<T = unknown>(): ChartContext<T>;            // throws outside <Chart>
// Angular
export function injectChart<T = unknown>(): ChartContext<T>;         // call in injection context; throws outside <noir-chart>

export interface ChartContext<T> {
  readonly model: ChartModel<T> | PolarModel;   // React: plain value; Angular: Signal<…>
  readonly active: ActivePoint | null;          // React: value; Angular: Signal<ActivePoint | null>
  readonly hidden: readonly string[];           // React: value; Angular: Signal<readonly string[]>
  readonly reducedMotion: boolean;              // React: value; Angular: Signal<boolean>
  readonly ids: { chart: string; desc: string; table: string; clip: string };
  setActive(p: ActivePoint | null): void;
  toggleSeries(key: string): void;
}
```

The Angular type is `ChartContextSignals<T>`: same members, with signals for the reactive fields. Documented as "mirrors React; values are signals".

### 4.8 Side-by-side examples (normative output parity)

**Multi-series line chart**

```tsx
// React
'use client';
import { Chart, Line, Axis, Grid, Tooltip, Legend } from '@noir-ui/chart-react';

const series = [
  { key: 'desktop', label: 'Desktop' },
  { key: 'mobile', label: 'Mobile' },
];

export function Visitors({ data }: { data: { month: string; desktop: number; mobile: number }[] }) {
  return (
    <Chart data={data} series={series} x="month" height={300} title="Visitors by device"
           yFormat={{ notation: 'compact' }} onActiveChange={(p) => console.log(p)}>
      <Grid />
      <Axis position="bottom" />
      <Axis position="left" />
      <Line curve="monotone" />
      <Tooltip />
      <Legend />
    </Chart>
  );
}
```

```ts
// Angular
import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { NOIR_CHART, type ActivePoint } from '@noir-ui/chart-angular';

type Row = { month: string; desktop: number; mobile: number };

@Component({
  selector: 'app-visitors',
  imports: [NOIR_CHART],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <noir-chart [data]="data()" [series]="series" x="month" [height]="300" title="Visitors by device"
                [yFormat]="{ notation: 'compact' }" (activeChange)="log($event)">
      <svg:g noirGrid />
      <svg:g noirAxis position="bottom" />
      <svg:g noirAxis position="left" />
      <svg:g noirLine curve="monotone" />
      <noir-chart-tooltip />
      <noir-chart-legend />
    </noir-chart>
  `,
})
export class Visitors {
  readonly data = input.required<readonly Row[]>();
  readonly series = [{ key: 'desktop', label: 'Desktop' }, { key: 'mobile', label: 'Mobile' }];
  log(p: ActivePoint | null) { console.log(p); }
}
```

**Custom tooltip content**

```tsx
<Tooltip content={(ctx) => <div>{ctx.label}: {ctx.items[0]?.formatted}</div>} />
```

```html
<noir-chart-tooltip>
  <ng-template noirTooltipContent let-ctx>
    <div>{{ ctx.label }}: {{ ctx.items[0]?.formatted }}</div>
  </ng-template>
</noir-chart-tooltip>
```

**Donut with centre label & controlled hidden slices**

```tsx
const [hidden, setHidden] = useState<string[]>([]);
<Chart data={browsers} mark="pie" nameKey="browser" dataKey="visitors" hiddenSeries={hidden} onHiddenSeriesChange={setHidden} height={260}>
  <Pie innerRadius={0.6} padAngle={1} cornerRadius={4}
       centerLabel={({ total, active, format }) => <strong>{format(active?.value ?? total)}</strong>} />
  <Tooltip /><Legend />
</Chart>
```

```html
<noir-chart [data]="browsers" mark="pie" nameKey="browser" dataKey="visitors" [(hiddenSeries)]="hidden" [height]="260">
  <svg:g noirPie [innerRadius]="0.6" [padAngle]="1" [cornerRadius]="4">
    <ng-template noirCenterLabel let-ctx><strong>{{ ctx.format(ctx.active?.value ?? ctx.total) }}</strong></ng-template>
  </svg:g>
  <noir-chart-tooltip /><noir-chart-legend />
</noir-chart>
```

(`hidden` is a `signal<string[]>([])` in the Angular component.)

---

## 5. Theming contract

Only **names, meaning and fallbacks** are defined here. **Values** are decided in C3 (`DESIGN.md`) and shipped by the `chart-theme` registry item and `styles.css`. Components consume every token as `var(--token, fallback)`, so a chart renders legibly with no theme loaded.

### 5.1 Tokens

| Token | Meaning | Fallback used by components |
|---|---|---|
| `--chart-1` … `--chart-8` | Categorical series palette; series `i` uses `--chart-{(i % 8) + 1}` | `currentColor` |
| `--chart-1-dash` … `--chart-8-dash` | Optional per-series `stroke-dasharray` for non-colour differentiation | `none` |
| `--chart-surface` | Chart background / tooltip-adjacent surface; contrast reference | `transparent` (canvas) |
| `--chart-foreground` | Primary text (tooltip values, centre label) | `currentColor` |
| `--chart-muted` | Secondary text (tick labels, legend labels) | `color-mix(in oklab, currentColor 60%, transparent)` |
| `--chart-grid` | Grid line colour | `color-mix(in oklab, currentColor 12%, transparent)` |
| `--chart-grid-width` | Grid stroke width (px, unitless number used in `stroke-width`) | `1` |
| `--chart-grid-dash` | Grid dasharray | `none` |
| `--chart-axis` | Axis domain line & tick colour | `color-mix(in oklab, currentColor 30%, transparent)` |
| `--chart-axis-width` | Axis stroke width | `1` |
| `--chart-crosshair` | Cursor line / band highlight colour | `color-mix(in oklab, currentColor 25%, transparent)` |
| `--chart-crosshair-width` | Cursor line width | `1` |
| `--chart-band-highlight` | Bar hover band fill | `color-mix(in oklab, currentColor 6%, transparent)` |
| `--chart-track` | Radial track fill | `color-mix(in oklab, currentColor 8%, transparent)` |
| `--chart-stroke-width` | Line series stroke width | `2` |
| `--chart-stroke-width-active` | Active series stroke width | `2.5` |
| `--chart-dot-radius` | Dot radius px | `3` |
| `--chart-active-dot-radius` | Active point marker radius | `5` |
| `--chart-active-ring` | Ring around the active marker | `var(--chart-surface, white)` |
| `--chart-bar-radius` | Default bar corner radius px | `0` |
| `--chart-area-opacity` | Area gradient start opacity (top) | `0.3` |
| `--chart-area-opacity-end` | Area gradient end opacity (baseline) | `0` |
| `--chart-inactive-opacity` | Opacity of non-active series/bars while one is emphasised | `0.35` |
| `--chart-tooltip-bg` | Tooltip background | `Canvas` |
| `--chart-tooltip-fg` | Tooltip text | `CanvasText` |
| `--chart-tooltip-muted` | Tooltip secondary text | `GrayText` |
| `--chart-tooltip-border` | Tooltip border colour | `color-mix(in oklab, CanvasText 12%, transparent)` |
| `--chart-tooltip-radius` | Tooltip corner radius | `6px` |
| `--chart-tooltip-shadow` | Tooltip box-shadow | `0 4px 16px rgb(0 0 0 / 0.08)` |
| `--chart-tooltip-padding` | Tooltip padding | `8px 10px` |
| `--chart-legend-fg` | Legend label colour | `var(--chart-muted)` fallback chain |
| `--chart-legend-hidden-opacity` | Opacity of a hidden-series legend item | `0.45` |
| `--chart-legend-gap` | Gap between legend items | `16px` |
| `--chart-focus-ring` | Focus outline colour | `Highlight` |
| `--chart-focus-ring-width` | Focus outline width | `2px` |
| `--chart-focus-ring-offset` | Focus outline offset | `2px` |
| `--chart-font-family` | Chart text font | `inherit` |
| `--chart-font-size` | Tick/legend font size | `12px` |
| `--chart-font-size-tooltip` | Tooltip font size | `12px` |
| `--chart-font-weight-value` | Weight for numeric values in tooltip/centre label | `600` |
| `--chart-numeric` | `font-variant-numeric` for numbers | `tabular-nums` |
| `--chart-motion-duration` | Morph/enter duration | `400ms` |
| `--chart-motion-duration-fast` | Tooltip/crosshair fade | `120ms` |
| `--chart-motion-easing` | Easing for morph/enter (CSS easing string) | `cubic-bezier(0.22, 1, 0.36, 1)` |

Rules:

- Tokens live on `:root` (light) and on `.dark` / `[data-theme="dark"]` (dark) in `chart-theme`. They can be overridden on any ancestor, including per chart via `className`/`class`.
- Size tokens consumed as SVG presentation attributes (`--chart-grid-width`, `--chart-stroke-width`, radii) are applied through CSS properties (`stroke-width: var(--chart-stroke-width, 2)`), not attributes. The exceptions are values JS must know for geometry (`--chart-bar-radius`, `--chart-dot-radius`); those are read once at mount.
- **Name compatibility with shadcn/ui:** shadcn themes already define `--chart-1` … `--chart-5`. Using the same names means a shadcn project's palette is picked up automatically. Installing `chart-theme` sets `--chart-1` … `--chart-8` (overwriting 1–5). See `REGISTRY.md` open questions.

### 5.2 Tailwind CSS v4

- `chart-theme` adds an `@theme inline` block mapping colour tokens to Tailwind colours. This enables utilities such as `text-chart-1`, `fill-chart-2`, `stroke-chart-grid` and `bg-chart-tooltip`:

```css
@theme inline {
  --color-chart-1: var(--chart-1);
  /* … through --color-chart-8 */
  --color-chart-grid: var(--chart-grid);
  --color-chart-axis: var(--chart-axis);
  --color-chart-surface: var(--chart-surface);
  --color-chart-tooltip: var(--chart-tooltip-bg);
}
```

- Primitives in the npm packages use Tailwind utility classes only for HTML parts (tooltip, legend, table, sr-only) and reference tokens through arbitrary values (e.g. `bg-(--chart-tooltip-bg)`). Tailwind v4 does not scan `node_modules`, so Tailwind users add one line, which `noir-chart init` writes automatically:

```css
@import "tailwindcss";
@source "../node_modules/@noir-ui/chart-react";   /* or chart-angular; path relative to this CSS file */
```

- Registry presets (user-owned source) use Tailwind classes freely, and the user's own Tailwind build scans them.

### 5.3 Prebuilt `styles.css` (non-Tailwind users)

- `@noir-ui/chart-react/styles.css` and `@noir-ui/chart-angular/styles.css` are generated at build time (Tailwind v4 CLI over the package source **and** the registry presets of that framework).
- Contents: every utility class those sources use, the `.noir-sr-only` helper, focus-ring rules, reduced-motion rules, and default token values identical to `chart-theme`.
- Everything is wrapped in `@layer noir-chart` so user styles win without specificity fights. No Preflight/reset is included.
- Usage:
  - React: `import '@noir-ui/chart-react/styles.css'` in the root layout.
  - Angular: add `node_modules/@noir-ui/chart-angular/styles.css` to `angular.json` → `styles`. `noir-chart init` does this automatically.
- Users who modify presets with new utility classes need Tailwind. This is documented.

---

## 6. Open questions

1. **Default `timeZone` = `'UTC'`** (core time scale, formatters and adapters). Chosen for SSR determinism. Should it be `'local'` instead, accepting possible hydration differences? (PRD Q2.)
2. **`createPointScale`** is added beyond the MASTER_PROMPT sketch (§2.5.5) because line/area over string categories need it. Confirm adding it to the public API. Default (can change).
3. **Extra primitives** `Scatter` and `RadialBar` (needed by the `scatter-chart` and `radial-chart` presets) and the `createChartModel`/`createPolarModel`/`navigate`/`describeChart` core exports go beyond the §3.2/§3.3 sketch. Confirm.
4. **Adapter angle units in degrees** (core uses radians). Default (can change).
5. **Automatic LTTB downsampling** for line/area above `2 × plot width` points. It is on by default, with an opt-out via `downsample={false}`. Default (can change).
6. **One mark kind per chart** (no combo line+bar) in v0.1.0. Confirm as a non-goal.
7. **`--chart-bar-radius` vs SSR**: geometry tokens read from CSS at mount can differ from the SSR render (radius 0). Presets pass explicit numbers to avoid this. Should `radius` simply not be token-driven? Default (can change): explicit prop in presets; the token is used only when the prop is omitted.
8. **Log axis with zero/negative values**: values ≤ 0 are not drawn but stay in the table/tooltip with their raw value. Confirm.
