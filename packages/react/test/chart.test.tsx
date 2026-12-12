// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { Area, Axis, Bar, Chart, Grid, Legend, Line, Pie, RadialBar, Scatter, Tooltip, useChart } from '../src/index.js';

const data = [
  { month: 'Jan', sales: 20, returns: 5 },
  { month: 'Feb', sales: null, returns: 8 },
  { month: 'Mar', sales: 30, returns: 9 },
  { month: 'Apr', sales: 40, returns: 11 },
];
const series = [{ key: 'sales', label: 'Sales' }, { key: 'returns', label: 'Returns' }];
const slot = (name: string, container: ParentNode = document) => container.querySelector(`[data-slot="${name}"]`);
const keyboard = (key: string) => fireEvent.keyDown(screen.getByRole('img'), { key });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('clicks the keyboard-active point and announces navigation past missing values', () => {
  const change = vi.fn();
  const click = vi.fn();
  render(<Chart data={data} x="month" series={series} title="Orders" width={640}
    onActiveChange={change} onPointClick={click}>
    <Tooltip /><Line /><Axis position="bottom" /><Grid /><Legend />
  </Chart>);
  const svg = screen.getByRole('img', { name: /^Orders/ });
  expect(svg.getAttribute('tabindex')).toBe('0');
  expect(svg.getAttribute('aria-roledescription')).toBe('interactive chart');
  expect(svg.children[1].getAttribute('data-slot')).toBe('chart-grid');
  expect(document.getElementById(svg.getAttribute('aria-describedby')!)?.textContent).toMatch(/arrow keys/);
  fireEvent.focus(svg);
  expect(change).not.toHaveBeenCalled();
  keyboard('ArrowRight');
  expect(slot('chart-live')?.textContent).toBe('Sales, Jan: 20. 1 of 3.');
  keyboard('ArrowRight');
  expect(slot('chart-live')?.textContent).toBe('Sales, Mar: 30. 2 of 3.');
  expect(slot('chart-tooltip', document)?.textContent).toContain('Returns9');
  keyboard('ArrowDown');
  keyboard('Enter');
  expect(click).toHaveBeenCalledWith({
    seriesKey: 'returns', datumIndex: 2, seriesIndex: 1, datum: data[2], source: 'keyboard', x: 'Mar', value: 9,
  });
  keyboard('End');
  expect(slot('chart-live')?.textContent).toMatch(/Apr.*4 of 4/);
  keyboard('PageUp');
  expect(slot('chart-live')?.textContent).toMatch(/Mar.*3 of 4/);
  keyboard('Escape');
  expect(change).toHaveBeenLastCalledWith(null);
  expect(slot('chart-live')?.textContent).toBe('');
  keyboard('Home');
  fireEvent.blur(svg);
  expect(change).toHaveBeenLastCalledWith(null);
});

test('horizontal bar keyboard swaps the arrow pairs', () => {
  const active = vi.fn();
  render(<Chart data={data} x="month" series={series} width={460} orientation="horizontal" onActiveChange={active}>
    <Bar radius={4} /><Tooltip />
  </Chart>);
  keyboard('ArrowDown');
  keyboard('ArrowDown');
  expect(active).toHaveBeenLastCalledWith(expect.objectContaining({ seriesKey: 'sales', datumIndex: 2 }));
  keyboard('ArrowRight');
  expect(active).toHaveBeenLastCalledWith(expect.objectContaining({ seriesKey: 'returns', datumIndex: 2 }));
  expect(slot('chart-cursor')?.querySelector('rect')).toBeTruthy();
});

test('pointer hover never updates the live region and is coalesced into a frame', async () => {
  render(<Chart data={data} x="month" series={series} width={640}><Line /><Tooltip /></Chart>);
  const overlay = slot('chart-overlay')!;
  fireEvent(overlay, new MouseEvent('pointermove', { bubbles: true, clientX: 8, clientY: 80 }));
  await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  expect(slot('chart-tooltip')?.hasAttribute('data-visible')).toBe(true);
  expect(slot('chart-live')?.textContent).toBe('');
});

test('legend hides all series, announces visibility and restores the plot', () => {
  render(<Chart data={data} x="month" series={series} width={640} animate={false}>
    <Line /><Legend position="top" />
  </Chart>);
  fireEvent.click(screen.getByRole('button', { name: 'Sales' }));
  expect(screen.getByRole('button', { name: 'Sales hidden' }).getAttribute('aria-pressed')).toBe('false');
  expect(slot('chart-live')?.textContent).toBe('Sales hidden');
  expect(screen.queryByRole('columnheader', { name: 'Sales' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Returns' }));
  expect(slot('chart')?.getAttribute('data-status')).toBe('all-hidden');
  expect(slot('chart-empty')?.textContent).toBe('All series are hidden.');
  expect(screen.getByRole('img').hasAttribute('tabindex')).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Sales hidden' }));
  expect(slot('chart')?.getAttribute('data-status')).toBe('ok');
  expect(slot('chart-live')?.textContent).toBe('Sales shown');
});

test('controlled visibility requests an update without dropping other hidden keys', () => {
  const change = vi.fn();
  const { rerender } = render(<Chart data={data} x="month" series={series} width={640} hiddenSeries={['returns']}
    onHiddenSeriesChange={change}><Line /><Legend /></Chart>);
  fireEvent.click(screen.getByRole('button', { name: 'Sales' }));
  expect(change).toHaveBeenCalledWith(['returns', 'sales']);
  expect(screen.getByRole('button', { name: 'Sales' }).getAttribute('aria-pressed')).toBe('true');
  rerender(<Chart data={data} x="month" series={series} width={640} hiddenSeries={['returns', 'sales']}
    onHiddenSeriesChange={change}><Line /><Legend /></Chart>);
  expect(screen.getByRole('button', { name: 'Sales hidden' }).getAttribute('aria-pressed')).toBe('false');
});

test('table toggle retains screen reader access, headers and formatted values', () => {
  render(<Chart data={data} x="month" xLabel="Month" series={series} width={640}
    table="toggle" title="Transactions" valueFormat={{ style: 'currency', currency: 'USD' }}>
    <Line /><Axis position="bottom" />
  </Chart>);
  const toggle = screen.getByRole('button', { name: 'Show data table' });
  const controlled = document.getElementById(toggle.getAttribute('aria-controls')!)!;
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(controlled.classList.contains('noir-sr-only')).toBe(true);
  const table = within(controlled).getByRole('table', { name: 'Transactions' });
  expect(within(table).getByRole('columnheader', { name: 'Month' }).getAttribute('scope')).toBe('col');
  expect(within(table).getByRole('rowheader', { name: 'Feb' }).getAttribute('scope')).toBe('row');
  expect(within(table).getByRole('cell', { name: '$20.00' }).hasAttribute('data-numeric')).toBe(true);
  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(toggle.textContent).toBe('Hide data table');
  expect(controlled.classList.contains('noir-sr-only')).toBe(false);
});

test('empty and no-defined layouts retain default axes and an accessible table', () => {
  const { rerender } = render(<Chart data={[]} x={() => null} width={400} series={series}>
    <Grid /><Line /><Axis position="left" />
  </Chart>);
  expect(slot('chart')?.getAttribute('data-status')).toBe('empty');
  expect(slot('chart-axis')).toBeTruthy();
  expect(screen.getByRole('img').hasAttribute('tabindex')).toBe(false);
  expect(screen.getByRole('table')).toBeTruthy();
  rerender(<Chart data={[{ month: 'Jan', sales: NaN }]} x="month" width={400} series={series}>
    <Line /><Axis position="left" />
  </Chart>);
  expect(slot('chart')?.getAttribute('data-status')).toBe('no-defined');
  expect(slot('chart-empty')?.textContent).toBe('No data.');
});

test('measures hidden containers and wakes at a rounded observed width', async () => {
  let measure: ResizeObserverCallback = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { measure = callback; }
    observe() {}
    disconnect = disconnect;
  });
  const { unmount } = render(<Chart data={data} x="month" series={series}><Line /><Axis position="left" /></Chart>);
  expect(slot('chart')?.getAttribute('data-status')).toBe('zero-size');
  expect(slot('chart-svg')?.childElementCount).toBe(0);
  expect(screen.getByRole('table')).toBeTruthy();
  await act(async () => {
    measure([{ contentBoxSize: [{ inlineSize: 503.4 }] } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
  expect(slot('chart-svg')?.getAttribute('viewBox')).toBe('0 0 503 300');
  expect(slot('chart-line')).toBeTruthy();
  unmount();
  expect(disconnect).toHaveBeenCalledOnce();
});

test('non-interactive charts have no explorer, tooltip or live region', () => {
  render(<Chart data={data} x="month" series={series} width={420} interactive={false}><Area /><Tooltip /></Chart>);
  expect(slot('chart-area')).toBeTruthy();
  for (const name of ['chart-tooltip', 'chart-live', 'chart-desc', 'chart-overlay']) expect(slot(name)).toBeNull();
  expect(screen.getByRole('img').hasAttribute('tabindex')).toBe(false);
  expect(screen.getByRole('table')).toBeTruthy();
});

test('polar points map back to the original row when a preceding slice is hidden', () => {
  const click = vi.fn();
  render(<Chart data={data} nameKey="month" dataKey="returns" width={480} defaultHiddenSeries={['Jan']} onPointClick={click}>
    <Pie innerRadius={0.6} centerLabel={({ active }) => active?.key ?? 'Total'} /><Tooltip /><Legend />
  </Chart>);
  keyboard('ArrowRight');
  keyboard(' ');
  expect(click).toHaveBeenCalledWith(expect.objectContaining({ datum: data[1], datumIndex: 1, seriesKey: 'Feb' }));
  expect(slot('chart-center')?.textContent).toBe('Feb');
  expect(slot('chart-tooltip')?.textContent).toContain('Feb');
});

test('radial overflow keeps a track and announces the maximum', () => {
  render(<Chart data={data} nameKey="month" dataKey="returns" width={480}>
    <RadialBar max={10} /><Tooltip />
  </Chart>);
  keyboard('End');
  expect(slot('chart-track')).toBeTruthy();
  expect(slot('chart-overflow')).toBeTruthy();
  expect(slot('chart-live')?.textContent).toMatch(/exceeds maximum/);
});

test('reduced motion skips a morph and updates when the media query changes', () => {
  let onChange: () => void = () => {};
  const media = { matches: true, addEventListener: (_: string, listener: () => void) => { onChange = listener; },
    removeEventListener: vi.fn() };
  vi.stubGlobal('matchMedia', () => media);
  const frame = vi.spyOn(window, 'requestAnimationFrame');
  function Probe() { return <g data-reduced={useChart().reducedMotion} />; }
  const mark = <><Line /><Probe /></>;
  const view = (rows: typeof data) => <Chart data={rows} x="month" series={series} width={420}>{mark}</Chart>;
  const { container, rerender, unmount } = render(view(data));
  expect(container.querySelector('[data-reduced="true"]')).toBeTruthy();
  const old = slot('chart-line')?.getAttribute('d');
  rerender(view(data.map((row) => ({ ...row, sales: 10 }))));
  expect(slot('chart-line')?.getAttribute('d')).not.toBe(old);
  expect(frame).not.toHaveBeenCalled();
  media.matches = false;
  act(() => onChange());
  expect(container.querySelector('[data-reduced="false"]')).toBeTruthy();
  unmount();
  expect(media.removeEventListener).toHaveBeenCalledOnce();
});

test('server markup hydrates with stable ids before adjusting to the container', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 480, height: 300 } as DOMRect);
  const view = (
    <Chart data={data} x="month" series={series} initialWidth={640} title="Orders">
      <Line /><Grid /><Axis position="bottom" /><Tooltip /><Legend position="top" />
    </Chart>
  );
  const parent = document.createElement('div');
  parent.innerHTML = renderToString(view);
  document.body.appendChild(parent);
  const ssr = slot('chart-svg', parent)!;
  const describedBy = ssr.getAttribute('aria-describedby');
  expect(ssr.getAttribute('viewBox')).toBe('0 0 640 300');
  expect(slot('chart-line', parent)).toBeTruthy();
  const error = vi.fn();
  const root = hydrateRoot(parent, view, { onRecoverableError: error });
  await act(async () => {});
  expect(error).not.toHaveBeenCalled();
  expect(slot('chart-svg', parent)?.getAttribute('aria-describedby')).toBe(describedBy);
  expect(slot('chart-svg', parent)?.getAttribute('viewBox')).toBe('0 0 480 300');
  act(() => root.unmount());
  parent.remove();
});

test.skip('scatter navigates in ascending x without reordering the table (pending core PR #23)', () => {
  const rows = [{ x: 12, y: 2 }, { x: 4, y: 3 }, { x: 8, y: 6 }];
  const change = vi.fn();
  render(<Chart data={rows} x="x" series={[{ key: 'y' }]} width={480} onActiveChange={change}><Scatter /></Chart>);
  keyboard('ArrowRight');
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ datumIndex: 1, x: 4 }));
  keyboard('ArrowRight');
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ datumIndex: 2, x: 8 }));
  expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['12', '4', '8']);
});
