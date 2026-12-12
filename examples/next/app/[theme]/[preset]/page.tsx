import { notFound } from 'next/navigation';
import Link from 'next/link';
import { barData, progress, samples, series, shares, trend, visits } from '../../../../../e2e/fixtures/chart-data';
import { presets } from '../../../../../e2e/fixtures/charts';
import type { Preset } from '../../../../../e2e/fixtures/charts';
import { AreaChart } from '../../../dist/presets/area-chart';
import { BarChart } from '../../../dist/presets/bar-chart';
import { LineChart } from '../../../dist/presets/line-chart';
import { PieChart } from '../../../dist/presets/pie-chart';
import { RadialChart } from '../../../dist/presets/radial-chart';
import { ScatterChart } from '../../../dist/presets/scatter-chart';
import { Sparkline } from '../../../dist/presets/sparkline';
import { BareLine } from './bare-line';

const themes = ['light', 'dark'] as const;

export function generateStaticParams() {
  return themes.flatMap((theme) => Object.keys(presets).map((preset) => ({ theme, preset })));
}

const plots = {
  'line-chart': { title: 'Visitors by device', chart: (
    <LineChart data={visits} series={series} x="month" title="Visitors by device" />
  ) },
  'area-chart': { title: 'Audience composition', chart: (
    <AreaChart data={visits} series={series} x="month" title="Audience composition" stack="stacked" />
  ) },
  'bar-chart': { title: 'Monthly change', chart: (
    <BarChart data={barData} series={series} x="month" title="Monthly change" layout="horizontal" />
  ) },
  'pie-chart': { title: 'Traffic sources', chart: (
    <PieChart data={shares} nameKey="name" dataKey="value" title="Traffic sources" innerRadius={0.6} cornerRadius={4} padAngle={1} />
  ) },
  'radial-chart': { title: 'Editorial progress', chart: (
    <RadialChart data={progress} nameKey="name" dataKey="value" title="Editorial progress" max={100} cornerRadius={4} />
  ) },
  sparkline: { title: 'Weekly activity', chart: (
    <Sparkline data={trend} title="Weekly activity" showMinMax />
  ) },
  'scatter-chart': { title: 'Cohort engagement', chart: (
    <ScatterChart data={samples} series={series} x="x" title="Cohort engagement" />
  ) },
  'chart-tooltip': { title: 'Visitors by device', chart: <BareLine title="Visitors by device" overlay="tooltip" /> },
  'chart-legend': { title: 'Visitors by device', chart: <BareLine title="Visitors by device" overlay="legend" /> },
  'chart-theme': { title: 'Still palette', chart: (
    <ul className="swatches" aria-label="Still palette">
      {['Deep Water', 'Ember', 'Reed', 'Garnet', 'Lake', 'Orchid', 'Moss', 'Graphite'].map((label, i) =>
        <li key={label}><span aria-hidden="true" style={{ background: `var(--chart-${i + 1})` }} />{label}</li>,
      )}
    </ul>
  ) },
};

export default async function PresetPage({ params }: { params: Promise<{ theme: string; preset: string }> }) {
  const { theme, preset } = await params;
  if ((theme !== 'light' && theme !== 'dark') || !Object.hasOwn(presets, preset)) notFound();
  const { title, chart } = plots[preset as Preset];
  const target = theme === 'light' ? 'dark' : 'light';
  return (
    <main className="demo" data-theme={theme}>
      <div className="demo-inner">
        <nav aria-label="Examples">
          <Link href="/">All presets</Link>
          <Link href={`/${target}/${preset}`}>{target === 'light' ? 'Light theme' : 'Dark theme'}</Link>
        </nav>
        <h1>{presets[preset as Preset]}</h1>
        <section className="demo-plot" aria-labelledby="plot-title">
          <h2 id="plot-title">{title}</h2>
          {chart}
        </section>
      </div>
    </main>
  );
}
