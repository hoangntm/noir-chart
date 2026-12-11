# Building the registry

Run `pnpm registry:build` to validate the manifests, type-check the installed React and Angular layouts against the workspace adapters, and regenerate the static registry and CLI config schema in `apps/web/public`. The web build runs this step before Astro copies the assets.

`registry/examples/{react,angular}` contains synthetic items that the CLI tests serve from a temporary build. The example manifests stay outside the deployed catalog. The production catalog gains its first presets in C4.

When the production manifests contain `chart-theme`, the build uses the `cssVars` and `css` payload in `registry/shared/chart-theme.tokens.json` or falls back to the generated C3 artifact in `docs/design/chart-theme.tokens.json`. Both palette modes include the tokens in API.md §5.1. The payload also includes the Tailwind mappings and reduced-motion rules.

Each component item exports a component named after the item in PascalCase from `<item>.tsx` for React or `<item>.ts` for Angular. Define its shared public contract as an exported `Inputs` type in `registry/shared/<item>.inputs.ts`. The checker compares prop and input names, requiredness, and accepted types against that contract. Angular input aliases and signal transforms are checked as seen by callers. Each item compiles in its installed layout with only its declared transitive registry dependencies.

Run `pnpm registry:schema-drift` to compare the vendored schemas with shadcn. Run `pnpm registry:check` to build both registries and cross-check the React output with the pinned shadcn CLI.
