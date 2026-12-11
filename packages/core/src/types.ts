/** A value that may be missing. */
export type Maybe<T> = T | null | undefined;
/** Read a value from a datum and its input index. */
export type Accessor<T, V> = (datum: T, index: number) => V;
/** Own-property name or accessor function. */
export type KeyOrAccessor<T, V> = (keyof T & string) | Accessor<T, V>;
/** Raw horizontal or category value. */
export type XValue = string | number | Date;
/** A position in pixels. */
export interface Point {
  readonly x: number;
  readonly y: number;
}
/** An axis-aligned rectangle in pixels. */
export interface Rect extends Point {
  readonly width: number;
  readonly height: number;
}
/** Insets from the four chart edges in pixels. */
export interface Margin {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}
/** Interpolation between successive path points. */
export type Curve =
  'linear' | 'monotone' | 'step' | 'step-before' | 'step-after';
/** Direction of the chart's value axis. */
export type Orientation = 'vertical' | 'horizontal';
/** Arrangement of series over a common baseline. */
export type StackMode = 'none' | 'stacked' | 'expand';

export function readKey(datum: unknown, key: string): unknown {
  return datum != null && Object.hasOwn(datum, key)
    ? (datum as Record<string, unknown>)[key]
    : undefined;
}

/** Resolve an own-property name or function to an accessor. */
export function toAccessor<T, V>(ka: KeyOrAccessor<T, V>): Accessor<T, V> {
  return typeof ka === 'function' ? ka : (datum) => readKey(datum, ka) as V;
}
