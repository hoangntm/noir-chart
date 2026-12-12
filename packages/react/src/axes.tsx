import { formatTick, roundTo } from '@noir-ui/chart-core';
import type { AnyScale, Tick, XValue } from '@noir-ui/chart-core';
import { cartesian, useInternal } from './context.js';
import type { AxisProps, GridProps } from './context.js';

export const q = (v: number) => roundTo(v, 2);

function tickPosition(scale: AnyScale, value: XValue) {
  if (scale.type === 'band') return typeof value === 'object' ? NaN : scale.center(value);
  if (scale.type === 'point') return typeof value === 'object' ? NaN : scale.map(value);
  if (scale.type === 'time') return typeof value === 'string' ? NaN : scale.map(value);
  return typeof value === 'number' ? scale.map(value) : NaN;
}

export function Axis({
  position, tickCount, tickValues, tickFormat, tickSize = 0, tickPadding = 8,
  line = false, label, hideTicks = false,
}: AxisProps) {
  const { model, options } = useInternal();
  if (!cartesian(model) || model.status === 'zero-size') return null;
  const { plot, xScale, yScale, xTicks, yTicks } = model;
  const horizontal = position === 'bottom' || position === 'top';
  const near = position === 'left' || position === 'top';
  const scale = horizontal ? xScale : yScale;
  const edge = horizontal ? plot.y + (near ? 0 : plot.height) : plot.x + (near ? 0 : plot.width);
  const offset = near ? -1 : 1;
  const format = tickFormat ?? (scale === model.categoryScale ? options.xFormat : options.yFormat);
  const values = tickValues ?? (tickCount === undefined || scale.type === 'band' || scale.type === 'point'
    ? undefined : scale.ticks(tickCount));
  const ticks: readonly Tick[] = values
    ? values.map((value) => ({
      value,
      position: tickPosition(scale, value),
      label: scale === model.categoryScale && !tickFormat
        ? model.format.x(value)
        : formatTick(value, format, options),
    })).filter((tick) => Number.isFinite(tick.position))
    : (horizontal ? xTicks : yTicks).map((tick) => tickFormat
      ? { ...tick, label: formatTick(tick.value, tickFormat, options) } : tick);
  const baseline = horizontal ? (near ? 'auto' : 'hanging') : 'central';
  const span = horizontal ? plot.width : plot.height;
  const start = horizontal ? plot.x : plot.y;
  return (
    <g data-slot="chart-axis" data-position={position}>
      {line && <line data-slot="chart-axis-line" x1={q(horizontal ? start : edge)}
        x2={q(horizontal ? start + span : edge)} y1={q(horizontal ? edge : start)} y2={q(horizontal ? edge : start + span)} />}
      {!hideTicks && ticks.map((tick, i) => (
        <g key={i} transform={horizontal ? `translate(${q(tick.position)} ${q(edge)})` : `translate(${q(edge)} ${q(tick.position)})`}>
          {tickSize > 0 && <line data-slot="chart-axis-line" x2={horizontal ? 0 : q(offset * tickSize)} y2={horizontal ? q(offset * tickSize) : 0} />}
          <text data-slot="chart-tick-label" x={horizontal ? 0 : q(offset * (tickSize + tickPadding))}
            y={horizontal ? q(offset * (tickSize + tickPadding)) : 0}
            dominantBaseline={baseline}
            textAnchor={horizontal ? (ticks.length > 1 && tick.position <= start ? 'start' : ticks.length > 1 && tick.position >= start + span ? 'end' : 'middle') : near ? 'end' : 'start'}>
            {tick.label}
          </text>
        </g>
      ))}
      {label && <text data-slot="chart-axis-label" x={q(horizontal ? plot.x + plot.width : near ? 0 : edge)}
        y={q(horizontal ? edge + offset * (hideTicks ? 6 : 24) : plot.y - 8)}
        dominantBaseline={horizontal && !near ? 'hanging' : undefined} textAnchor={horizontal ? 'end' : 'start'}>{label}</text>}
    </g>
  );
}

export function Grid({ horizontal = true, vertical = false, strokeDasharray }: GridProps) {
  const { model, tokens } = useInternal();
  if (!cartesian(model) || model.status === 'zero-size') return null;
  const { plot, xTicks, yTicks, valueScale, xScale, yScale } = model;
  const crisp = (v: number) => Math.round(v) + (tokens.grid % 2 === 1 ? 0.5 : 0);
  const zeroLine = Math.min(...valueScale.domain) < 0 && Math.max(...valueScale.domain) > 0;
  const lines = (ticks: readonly Tick[], across: boolean, valueAxis: boolean) => ticks.map(({ position, value }, i) => {
    const p = crisp(position);
    return <line key={i} data-zero={valueAxis && zeroLine && value === 0 ? '' : undefined}
      x1={across ? q(plot.x) : p} x2={across ? q(plot.x + plot.width) : p}
      y1={across ? p : q(plot.y)} y2={across ? p : q(plot.y + plot.height)} />;
  });
  return <g data-slot="chart-grid" strokeDasharray={strokeDasharray ?? 'var(--chart-grid-dash, none)'}>
    {horizontal && lines(yTicks, true, yScale === valueScale)}
    {vertical && lines(xTicks, false, xScale === valueScale)}
  </g>;
}
