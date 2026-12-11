# noir-chart

Open-source charts for React and Angular, with a shared TypeScript engine and a registry of presets you can copy into your project.

**Status:** pre-release

| Package                  | Purpose                            |
| ------------------------ | ---------------------------------- |
| `@noir-ui/chart-core`    | Framework-independent chart engine |
| `@noir-ui/chart-react`   | React chart primitives             |
| `@noir-ui/chart-angular` | Angular chart primitives           |
| `@noir-ui/chart`         | CLI for installing chart presets   |

The Astro site lives in `apps/web`. The Next.js and Angular examples live in `examples`.

Run `pnpm install`, `pnpm build`, and `pnpm test` with Node.js 20.19 or later. For the browser smoke test, run `pnpm exec playwright install chromium` and `pnpm test:e2e`.

[MIT license](LICENSE)
