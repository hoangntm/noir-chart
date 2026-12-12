import { clamp } from './number.js';
import type { TimeInterval, TimeZoneMode } from './scale/time.js';
import type { Maybe } from './types.js';

/** Serializable number formatting options with tick-derived precision. */
export interface NumberFormatSpec extends Intl.NumberFormatOptions {
  precision?: 'auto' | number;
}
/** Number format options or a custom number formatter. */
export type NumberFormat = NumberFormatSpec | ((value: number) => string);
/** Serializable date formatting options with an automatic tick preset. */
export interface DateFormatSpec extends Intl.DateTimeFormatOptions {
  preset?: 'auto';
}
/** Date format options or a custom date formatter. */
export type DateFormat = DateFormatSpec | ((value: Date) => string);

/** Locale, time zone and scale context for formatting values. */
export interface FormatContext {
  locale?: string;
  timeZone?: TimeZoneMode | string;
  step?: number;
  interval?: TimeInterval;
  nullText?: string;
}

let cache: Map<string, Intl.NumberFormat | Intl.DateTimeFormat> | undefined;

function cached<T extends Intl.NumberFormat | Intl.DateTimeFormat>(
  key: string,
  create: () => T,
): T {
  cache ??= new Map();
  const existing = cache.get(key);
  if (existing) return existing as T;
  const formatter = create();
  if (cache.size >= 64) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, formatter);
  return formatter;
}

function numberOptions(
  format: NumberFormatSpec,
  step: number | undefined,
): Intl.NumberFormatOptions {
  const { precision = 'auto', ...options } = format;
  if (
    options.minimumFractionDigits !== undefined ||
    options.maximumFractionDigits !== undefined
  )
    return options;
  let digits =
    precision === 'auto' ? undefined : clamp(Math.floor(precision), 0, 10);
  if (digits === undefined && step && step > 0 && Number.isFinite(step)) {
    const [mantissa, exponent = '0'] = Number(step.toPrecision(12))
      .toString()
      .split('e');
    digits = clamp(
      (mantissa.split('.')[1]?.length ?? 0) - Number(exponent),
      0,
      10,
    );
  }
  if (digits !== undefined)
    return {
      ...options,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    };
  if (
    options.notation === 'compact' ||
    options.style === 'percent' ||
    options.style === 'currency'
  )
    return options;
  return { ...options, maximumFractionDigits: 2 };
}

/** Bind a locale-aware number formatter with deterministic defaults and missing-value text. */
export function createNumberFormatter(
  format: NumberFormat = {},
  context: FormatContext = {},
): (value: Maybe<number>) => string {
  const { locale = 'en-US', step, nullText = '–' } = context;
  const options =
    typeof format === 'function' ? undefined : numberOptions(format, step);
  const key = 'n' + JSON.stringify([locale, options]);
  let formatter: Intl.NumberFormat | undefined;
  return (value) => {
    if (typeof value !== 'number' || Number.isNaN(value)) return nullText;
    if (!Number.isFinite(value)) return value < 0 ? '−∞' : '∞';
    const n = value === 0 ? 0 : value;
    if (typeof format === 'function') return format(n);
    return (formatter ??= cached(
      key,
      () => new Intl.NumberFormat(locale, options),
    )).format(n);
  };
}

function dateIntl(
  locale: string,
  options: Intl.DateTimeFormatOptions,
  zone: string,
): Intl.DateTimeFormat {
  const zoned = { ...options, timeZone: zone === 'local' ? undefined : zone };
  return cached('d' + JSON.stringify([locale, zoned]), () => {
    try {
      return new Intl.DateTimeFormat(locale, zoned);
    } catch (error) {
      if (!(error instanceof RangeError) || zone === 'UTC' || zone === 'local')
        throw error;
      return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    }
  });
}

function calendarPart(
  date: Date,
  zone: string,
  part: 'month' | 'hour' | 'minute' | 'second',
): number {
  if (zone === 'UTC' || zone === 'local') {
    if (part === 'month')
      return (zone === 'UTC' ? date.getUTCMonth() : date.getMonth()) + 1;
    if (part === 'hour')
      return zone === 'UTC' ? date.getUTCHours() : date.getHours();
    if (part === 'minute')
      return zone === 'UTC' ? date.getUTCMinutes() : date.getMinutes();
    return zone === 'UTC' ? date.getUTCSeconds() : date.getSeconds();
  }
  const formatter = dateIntl(
    'en-US',
    { calendar: 'gregory', hourCycle: 'h23', [part]: 'numeric' },
    zone,
  );
  return Number(
    formatter.formatToParts(date).find((value) => value.type === part)?.value,
  );
}

export function hasTime(date: Date, zone: string): boolean {
  return !!(
    date.getUTCMilliseconds() ||
    calendarPart(date, zone, 'hour') ||
    calendarPart(date, zone, 'minute') ||
    calendarPart(date, zone, 'second')
  );
}

function autoDate(
  date: Date,
  interval: TimeInterval | undefined,
  zone: string,
): Intl.DateTimeFormatOptions {
  if (!interval) return { dateStyle: 'medium' };
  const day: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  if (interval === 'year') return { year: 'numeric' };
  if (interval === 'month')
    return {
      month: 'short',
      year: calendarPart(date, zone, 'month') === 1 ? 'numeric' : undefined,
    };
  if (
    interval === 'week' ||
    interval === 'day' ||
    (interval === 'hour' && calendarPart(date, zone, 'hour') === 0)
  )
    return day;
  const options: Intl.DateTimeFormatOptions = { hour: 'numeric' };
  if (interval !== 'hour') options.minute = '2-digit';
  if (interval === 'second' || interval === 'millisecond')
    options.second = '2-digit';
  if (interval === 'millisecond') options.fractionalSecondDigits = 3;
  return options;
}

export function hasDateFields(options: Intl.DateTimeFormatOptions): boolean {
  return Object.keys(options).some(
    (key) =>
      ![
        'preset',
        'timeZone',
        'calendar',
        'numberingSystem',
        'hour12',
        'hourCycle',
        'formatMatcher',
        'localeMatcher',
      ].includes(key),
  );
}

/** Bind a locale-aware formatter for dates and epoch millisecond values. */
export function createDateFormatter(
  format: DateFormat = {},
  context: FormatContext = {},
): (value: Maybe<Date | number>) => string {
  const { locale = 'en-US', interval, nullText = '–' } = context;
  const options = typeof format === 'function' ? {} : { ...format };
  const zone = options.timeZone ?? context.timeZone ?? 'UTC';
  delete options.preset;
  delete options.timeZone;
  const explicit = hasDateFields(options);
  let formatter: Intl.DateTimeFormat | undefined;
  return (value) => {
    if (!(value instanceof Date) && typeof value !== 'number') return nullText;
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(+date)) return nullText;
    if (typeof format === 'function') return format(new Date(+date));
    if (explicit)
      return (formatter ??= dateIntl(locale, options, zone)).format(date);
    return dateIntl(
      locale,
      { ...autoDate(date, interval, zone), ...options },
      zone,
    ).format(date);
  };
}

/** Format a date, number or category label using the corresponding formatter. */
export function formatTick(
  value: number | Date | string | null | undefined,
  format?: NumberFormat | DateFormat,
  context?: FormatContext,
): string {
  if (typeof value === 'string') return value;
  return value instanceof Date
    ? createDateFormatter(format as DateFormat, context)(value)
    : createNumberFormatter(format as NumberFormat, context)(value);
}

/** Overridable strings and sentence builders shared by both adapters. */
export interface ChartMessages {
  chartType: Record<
    | 'line'
    | 'area'
    | 'bar'
    | 'pie'
    | 'donut'
    | 'radial'
    | 'scatter'
    | 'sparkline',
    string
  >;
  noData: string;
  allHidden: string;
  seriesCount: (n: number) => string;
  axisRange: (axis: string, from: string, to: string) => string;
  seriesSummary: (s: {
    label: string;
    min: string;
    minAt: string;
    max: string;
    maxAt: string;
    trend: 'increasing' | 'decreasing' | 'flat' | 'mixed';
  }) => string;
  /** Replace the description of a pie or donut after its optional title. */
  pieDescription?: (p: {
    chartType: string;
    count: number;
    hidden: number;
    total: string;
    largest?: { name: string; percent: string };
    smallest?: { name: string; percent: string };
  }) => string;
  /** Replace the description of a radial chart after its optional title. */
  radialDescription?: (r: {
    chartType: string;
    count: number;
    hidden: number;
    max: string;
    rings: readonly { name: string; value: string; percent: string }[];
  }) => string;
  /** Replace the sparkline trend description after its optional title. */
  sparklineDescription?: (s: {
    first: string;
    last: string;
    change?: number;
  }) => string;
  point: (p: {
    series: string;
    x: string;
    value: string;
    position: number;
    total: number;
    extra?: string;
  }) => string;
  keyboardHint: string;
  showTable: string;
  hideTable: string;
  tableCaption: (title: string) => string;
  exceedsMax: string;
  hidden: string;
  shown: string;
  total: string;
}

type Summary = Parameters<ChartMessages['seriesSummary']>[0];

function summary(s: Summary & { first?: string; last?: string }): string {
  const range =
    s.first === undefined ? '' : 'from ' + s.first + ' to ' + s.last + ', ';
  return (
    s.label +
    ': ' +
    range +
    'minimum ' +
    s.min +
    ' at ' +
    s.minAt +
    ', maximum ' +
    s.max +
    ' at ' +
    s.maxAt +
    ', trend ' +
    s.trend +
    '.'
  );
}

/** Default English chart messages. */
export const defaultMessages: ChartMessages = {
  chartType: {
    line: 'Line chart',
    area: 'Area chart',
    bar: 'Bar chart',
    pie: 'Pie chart',
    donut: 'Donut chart',
    radial: 'Radial chart',
    scatter: 'Scatter chart',
    sparkline: 'Sparkline',
  },
  noData: 'No data.',
  allHidden: 'All series are hidden.',
  seriesCount: (n) => n + ' series',
  axisRange: (axis, from, to) => axis + ': ' + from + ' to ' + to + '.',
  seriesSummary: summary,
  point: ({ series, x, value, position, total, extra }) =>
    series +
    (x ? ', ' + x : '') +
    ': ' +
    value +
    '.' +
    (position ? ' ' + position + ' of ' + total + '.' : '') +
    (extra ? ' ' + extra : ''),
  keyboardHint: 'Use arrow keys to explore data points.',
  showTable: 'Show data table',
  hideTable: 'Hide data table',
  tableCaption: (title) => title,
  exceedsMax: 'exceeds maximum',
  hidden: 'hidden',
  shown: 'shown',
  total: 'Total',
};

/** Merge message overrides, including individual chart type labels at runtime. */
export function resolveMessages(
  partial?: Partial<ChartMessages>,
): ChartMessages {
  return {
    ...defaultMessages,
    ...partial,
    chartType: { ...defaultMessages.chartType, ...partial?.chartType },
  };
}
