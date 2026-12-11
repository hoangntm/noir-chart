# Building the registry

Run `pnpm registry:build` to validate the React and Angular manifests and regenerate the static registry and CLI config schema in `apps/web/public`. The web build runs this step before Astro copies the assets.

`registry/examples/{react,angular}` contains synthetic items that the CLI tests serve from a temporary build. The example manifests stay outside the deployed catalog. The production catalog gains its first presets in C4.

When the production manifests contain `chart-theme`, provide `registry/shared/chart-theme.tokens.json` with `light` and `dark` maps of CSS variable names to string values. The `light` map defines every token listed in API.md §5.1. The `dark` map overrides the tokens that need different values. The build derives the Tailwind color mappings and reduced-motion rules from the shared theme.

Run `pnpm registry:schema-drift` to compare the vendored schemas with shadcn. After `pnpm build`, run `pnpm registry:check` to cross-check the React output with the pinned shadcn CLI and type-check the installed React and Angular layouts.
