import Link from 'next/link';
import { presets } from '../../../e2e/fixtures/charts';

export default function Home() {
  return (
    <main className="demo">
      <div className="demo-inner">
        <h1>React chart presets</h1>
        <ul className="preset-links">
          {Object.entries(presets).map(([preset, name]) => (
            <li key={preset}><Link href={`/light/${preset}`}>{name}</Link></li>
          ))}
        </ul>
      </div>
    </main>
  );
}
