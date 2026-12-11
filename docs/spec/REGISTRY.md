# noir-chart — Registry & CLI Specification (v0.1.0)

Status: Draft for owner review (C0 gate 🚦) · Date: 2026-12-11
Audience: implementers of **C5** (registry build + CLI) and **C5b** (CLI e2e), and authors of registry items in C4a/C4b.
Related: [`PRD.md`](./PRD.md), [`API.md`](./API.md). Conventions (MUST/SHOULD, "Default (can change)") as in PRD.

---

## 1. Schema verification record

The registry format was checked against the **live shadcn schemas** on **2026-12-11**:

| Schema | URL | `Last-Modified` | SHA-256 of fetched body |
|---|---|---|---|
| Registry | `https://ui.shadcn.com/schema/registry.json` | Tue, 08 Dec 2026 01:13:24 GMT | `e716ebe595bbc189db2627cb75f0484cd765a09eb397a89b1f1c49074220d4bb` |
| Registry item | `https://ui.shadcn.com/schema/registry-item.json` | Tue, 08 Dec 2026 01:13:24 GMT | `cdf0fba75a26ebf594018264eff2d55407ec14deb3071d0fce0e2b20848e5d44` |

The schemas carry no version field. The shadcn CLI at the time of checking was **`shadcn@4.24.1`** (npm `latest`). Both schemas are JSON Schema draft-07.

Fields confirmed in the current schemas and relied on by this spec:

- **`registry.json`**: `$schema`, `name`, `homepage`, `items[]` (each a registry item), `include[]` (relative paths of other registry.json files), `pagination` (dynamic catalogs only; not used). It must contain `items` or `include`.
- **Registry item**: `name` and `type` are required. Optional: `title`, `description`, `author`, `dependencies[]`, `devDependencies[]`, `registryDependencies[]`, `files[]`, `cssVars` (`theme`/`light`/`dark`), `css`, `tailwind` (v3 only, **not used**), `envVars`, `meta` (free-form object), `docs` (markdown), `categories[]`, `extends`/`style`/`iconLibrary`/`baseColor`/`theme`/`font` (style/base/font items only, **not used**).
- **Item `type` enum**: `registry:lib | block | component | ui | hook | theme | page | file | style | base | font | item`.
- **`files[]`**: `{ path, content?, type, target? }`. `target` is required for `registry:file` and `registry:page`. `target` supports the placeholders `@components/`, `@ui/`, `@lib/` and `@hooks/`, which resolve to the project's `components.json` aliases. The file `type` enum is the item enum without `registry:font`.
- **`registryDependencies`**: bare names resolve to shadcn/ui items; full URLs reference other registries.

**Re-verification (C5 MUST):** the build vendors copies of both schemas into `registry/schema/` together with this table. A CI job `registry:schema-drift` (weekly + on PRs touching `registry/`) fetches the live schemas and fails on any difference, so a human must re-check this spec.

---

## 2. Source layout

```
registry/
  schema/
    registry.json              # vendored shadcn schema (§1)
    registry-item.json         # vendored shadcn schema (§1)
    SCHEMA_VERSION.md          # the verification table
  react/
    registry.json              # manifest for React items (valid shadcn registry)
    line-chart/line-chart.tsx
    area-chart/area-chart.tsx
    bar-chart/bar-chart.tsx
    pie-chart/pie-chart.tsx
    radial-chart/radial-chart.tsx
    sparkline/sparkline.tsx
    scatter-chart/scatter-chart.tsx
    chart-tooltip/chart-tooltip.tsx
    chart-legend/chart-legend.tsx
    chart-theme/README.md      # optional docs only; the theme payload is cssVars/css in the manifest
  angular/
    registry.json              # manifest for Angular items (same schema, see §4)
    line-chart/line-chart.ts
    …                          # same item set, one standalone component per .ts (inline template)
  shared/
    chart-theme.tokens.json    # single source for token values (written in C3); both manifests' cssVars are generated from it
  examples/                    # per-item demo files used by the website gallery (not published in items)
```

Rules:

- The **item set is identical** across `react/` and `angular/`: the same names and the same public props/inputs. The build fails on any difference (parity check, §5.3).
- One directory per item, named exactly like the item. File names are kebab-case.
- Item sources import primitives from `@noir-ui/chart-react` or `@noir-ui/chart-angular`, and helpers from `@noir-ui/chart-core`.
- Imports between items are **relative siblings** (`./chart-tooltip`), because all items install into the same `charts/` folder (§3.4). No `@/…` path aliases inside item sources, so no import rewriting is needed by either CLI.
- Every React item file starts with `'use client';`.

---

## 3. Registry items

### 3.1 Item types used

| Item | Item `type` | File `type` | Notes |
|---|---|---|---|
| `line-chart`, `area-chart`, `bar-chart`, `pie-chart`, `radial-chart`, `sparkline`, `scatter-chart` | `registry:component` | `registry:component` | Composed presets |
| `chart-tooltip`, `chart-legend` | `registry:component` | `registry:component` | Reused by presets |
| `chart-theme` | `registry:theme` | — (no files) | Payload in `cssVars` (+ `css` for dark selector, reduced motion) |

`registry:block` is not used. Blocks imply page-level compositions in shadcn and get different default placement. `registry:ui` is not used either, so the items do not land in the user's `ui/` folder next to shadcn primitives. Default (can change).

### 3.2 Dependencies vs registryDependencies

| Field | Contents | Example (`react/line-chart`) |
|---|---|---|
| `dependencies` | npm packages the item's source imports, with a caret range of the release version | `["@noir-ui/chart-react@^0.1.0", "@noir-ui/chart-core@^0.1.0"]` (core only if the file imports it directly) |
| `devDependencies` | none in v0.1.0 | — |
| `registryDependencies` | other noir-chart items, as **absolute URLs** of the same framework | `["https://chart.noir.io.vn/r/react/chart-tooltip.json", "https://chart.noir.io.vn/r/react/chart-legend.json", "https://chart.noir.io.vn/r/react/chart-theme.json"]` |

- **Absolute URLs**, because a bare name such as `"chart-tooltip"` would be resolved by `npx shadcn` against the shadcn/ui registry, which is the wrong item (or none at all).
- noir-chart items MUST NOT depend on shadcn/ui items (bare names), so they work in projects without shadcn.
- Dependency graph (identical for both frameworks):

```
chart-theme            (no deps)
chart-tooltip   → chart-theme
chart-legend    → chart-theme
line-chart      → chart-tooltip, chart-legend, chart-theme
area-chart      → chart-tooltip, chart-legend, chart-theme
bar-chart       → chart-tooltip, chart-legend, chart-theme
scatter-chart   → chart-tooltip, chart-legend, chart-theme
pie-chart       → chart-tooltip, chart-legend, chart-theme
radial-chart    → chart-tooltip, chart-legend, chart-theme
sparkline       → chart-tooltip, chart-theme
```

### 3.3 Item metadata

Every item carries:

- `title` and `description`, both in English.
- `author: "noir-chart <https://chart.noir.io.vn>"`.
- `categories: ["charts"]`.
- `docs`: a short markdown usage note, which `npx shadcn` prints after install.
- `meta`:

```jsonc
"meta": {
  "framework": "react",            // "react" | "angular" — REQUIRED, used by our CLI to refuse cross-framework installs
  "noirChart": {
    "itemVersion": "0.1.0",        // = release version of the registry build
    "minPackageVersion": "0.1.0",  // minimum @noir-ui/chart-<fw> the source compiles against
    "files": {                     // sha256 of each file's content, for `diff` and conflict detection
      "line-chart.tsx": "sha256-…"
    }
  }
}
```

### 3.4 File placement

| Framework | File `target` | Resolves to (defaults) |
|---|---|---|
| React | `@components/charts/<file>.tsx` | shadcn: the `components` alias in `components.json`; noir-chart CLI: `paths.components` from `noir-chart.json`, e.g. `src/components/charts/line-chart.tsx` |
| Angular | `@components/charts/<file>.ts` | noir-chart CLI only: `paths.components`, default `src/app/components/charts/line-chart.ts` |

All items of one framework install into the same `charts/` directory. That is why relative sibling imports work.

### 3.5 `chart-theme` payload

```jsonc
{
  "$schema": "https://ui.shadcn.com/schema/registry-item.json",
  "name": "chart-theme",
  "type": "registry:theme",
  "title": "Chart theme",
  "description": "CSS variables for noir-chart (light & dark) and Tailwind v4 color mapping.",
  "cssVars": {
    "theme": { "color-chart-1": "var(--chart-1)", "…": "…", "color-chart-grid": "var(--chart-grid)" },
    "light": { "chart-1": "<C3 value>", "…": "…", "chart-motion-duration": "<C3 value>" },
    "dark":  { "chart-1": "<C3 value>", "…": "…" }
  },
  "css": {
    "@media (prefers-reduced-motion: reduce)": { ":root": { "--chart-motion-duration": "0ms", "--chart-motion-duration-fast": "0ms" } }
  },
  "meta": { "framework": "react", "noirChart": { "itemVersion": "0.1.0", "minPackageVersion": "0.1.0", "files": {} } }
}
```

- Keys in `cssVars` are written **without** the leading `--`, as shadcn expects.
- The token list is exactly `API.md` §5.1. Values come from `registry/shared/chart-theme.tokens.json` (C3).
- The React and Angular `chart-theme` items carry the same `cssVars`/`css`; only `meta.framework` differs.

### 3.6 Example item (output form, abbreviated)

```json
{
  "$schema": "https://ui.shadcn.com/schema/registry-item.json",
  "name": "line-chart",
  "type": "registry:component",
  "title": "Line chart",
  "description": "Single and multi-series line chart with monotone or linear curves, tooltip, legend and keyboard navigation.",
  "author": "noir-chart <https://chart.noir.io.vn>",
  "dependencies": ["@noir-ui/chart-react@^0.1.0"],
  "registryDependencies": [
    "https://chart.noir.io.vn/r/react/chart-tooltip.json",
    "https://chart.noir.io.vn/r/react/chart-legend.json",
    "https://chart.noir.io.vn/r/react/chart-theme.json"
  ],
  "files": [
    {
      "path": "registry/react/line-chart/line-chart.tsx",
      "type": "registry:component",
      "target": "@components/charts/line-chart.tsx",
      "content": "'use client';\n…"
    }
  ],
  "categories": ["charts"],
  "docs": "Import `LineChart` from `@/components/charts/line-chart`. Requires the chart theme (installed automatically).",
  "meta": { "framework": "react", "noirChart": { "itemVersion": "0.1.0", "minPackageVersion": "0.1.0", "files": { "line-chart.tsx": "sha256-…" } } }
}
```

---

## 4. Angular representation (our convention)

shadcn has no Angular target. Its CLI assumes React/`components.json` and transforms TSX/JSX. noir-chart uses the **same schema** for Angular items so one validator and one CLI code path serve both, with these conventions:

1. Angular items live in a separate manifest (`registry/angular/registry.json`) and are served under `/r/angular/`.
2. `meta.framework = "angular"` is **required**. Our CLI refuses to install an item whose `meta.framework` differs from `noir-chart.json` → `framework`, and exits with code 2 (usage error).
3. File `type` is `registry:component`. `target` uses the `@components/` placeholder, resolved by our CLI only.
4. Each item is a standalone component (`.ts` with an inline template) following `API.md` §4.2: Signals, OnPush, zoneless-safe.
5. `dependencies` list `@noir-ui/chart-angular@^x` (and `@noir-ui/chart-core@^x` if imported).
6. **Compatibility statement:** `npx shadcn add` compatibility is guaranteed and tested **for React items only**. Running `npx shadcn add …/r/angular/<item>.json` is unsupported. It would copy files but cannot set up Angular, and the docs state that. Angular users use `npx @noir-ui/chart add`.

---

## 5. Build & published output

### 5.1 URLs

| URL | Content |
|---|---|
| `https://chart.noir.io.vn/r/react/<item>.json` | Full React registry item (`registry-item.json` schema) with inlined `files[].content` |
| `https://chart.noir.io.vn/r/angular/<item>.json` | Full Angular registry item |
| `https://chart.noir.io.vn/r/index.json` | Catalog (below) |
| `https://chart.noir.io.vn/r/react/registry.json`, `/r/angular/registry.json` | The manifest per framework (items without `content`), valid against `registry.json` schema. Default (can change); useful for shadcn namespace tooling |
| `https://chart.noir.io.vn/schema/noir-chart.json` | JSON Schema of `noir-chart.json` (§6.3) |

The mirror domain `chart.hoangntm.cv` serves identical files. Item JSON always contains **`chart.noir.io.vn`** URLs in `registryDependencies`, regardless of the domain it is served from.

Headers (Cloudflare Workers static assets):

- `Content-Type: application/json; charset=utf-8`
- `Access-Control-Allow-Origin: *`
- `Cache-Control: public, max-age=300, stale-while-revalidate=86400`

Default (can change).

### 5.2 `index.json` (catalog)

A valid `registry.json`-schema document. Items carry no `files` and use `meta` to list frameworks:

```json
{
  "$schema": "https://ui.shadcn.com/schema/registry.json",
  "name": "noir-chart",
  "homepage": "https://chart.noir.io.vn",
  "items": [
    {
      "name": "line-chart",
      "type": "registry:component",
      "title": "Line chart",
      "description": "Single and multi-series line chart …",
      "categories": ["charts"],
      "meta": {
        "frameworks": ["react", "angular"],
        "urls": {
          "react": "https://chart.noir.io.vn/r/react/line-chart.json",
          "angular": "https://chart.noir.io.vn/r/angular/line-chart.json"
        },
        "itemVersion": "0.1.0"
      }
    }
  ]
}
```

### 5.3 Build & validation step (C5: `pnpm registry:build`)

Inputs: `registry/{react,angular}/registry.json`, the item source files, `registry/shared/chart-theme.tokens.json`. Output: `apps/web/public/r/**`, which is deployed with the website.

Steps (the build fails on the first error, and the CI job runs them all):

1. **Schema**: validate each manifest against the vendored `registry.json` schema, and each item against `registry-item.json`, using **Ajv** (draft-07, `strict: false` to allow the schema's `if/then`). Ajv is a **devDependency of the build script only**, never of a published package.
2. **Files**: every `files[].path` exists; every `target` starts with `@components/charts/`; the React target extension is `.tsx` and Angular `.ts`.
3. **Parity**: the React and Angular item name sets are equal, and their `registryDependencies` graphs are isomorphic (same names).
4. **Dependencies**:
   - Every `registryDependencies` entry is an absolute URL `https://chart.noir.io.vn/r/<same framework>/<existing item>.json`.
   - The graph has no cycles.
   - Every bare import in an item's source (`import … from 'pkg'`) appears in `dependencies` (simple regex scan of import specifiers).
   - Every `@noir-ui/*` range equals `^<workspace version>`.
5. **Theme**: generate `chart-theme` `cssVars` from the token file. Fail if a token from `API.md` §5.1 is missing or unknown.
6. **Inline**: read each file and set `content` (LF line endings, trailing newline). Compute `meta.noirChart.files` sha256 values. Stamp `itemVersion`.
7. **Write** `r/react/<name>.json`, `r/angular/<name>.json`, `r/{react,angular}/registry.json`, `r/index.json`, `schema/noir-chart.json`. The output is deterministic: keys are written in schema order, with 2-space indentation and a trailing newline.
8. **shadcn cross-check** (CI only): run `npx shadcn@<pinned> build registry/react/registry.json --output <tmp>` and assert it exits 0. Also diff item names and the `files[].target` lists against our output, to catch shadcn-incompatible fields early.
9. **Type-check items**: compile each React item with `tsc --noEmit` against `@noir-ui/chart-react` (workspace), and each Angular item with `ngc`/`tsc` against `@noir-ui/chart-angular`.

C5b e2e also runs `npx shadcn@latest add http://localhost:<port>/r/react/line-chart.json` on a fresh shadcn Next.js app, with the registry served locally and the absolute URLs rewritten for the test via a local proxy mapping `chart.noir.io.vn` → localhost.

---

## 6. CLI `@noir-ui/chart` (bin `noir-chart`)

Run as `npx @noir-ui/chart@latest <command>` (or `pnpm dlx`, `yarn dlx`, `bunx`). Requires **Node ≥ 20**: the CLI checks `process.versions.node` at start and exits with code 7 and a clear message if it is older.

### 6.1 Commands

```
noir-chart init [--framework react|angular] [--yes] [--cwd <dir>] [--no-install] [--dry-run]
noir-chart add <item|url|path>... [--overwrite] [--path <dir>] [--yes] [--cwd <dir>] [--no-install] [--dry-run]
noir-chart diff [item...] [--cwd <dir>] [--check]
noir-chart list [--framework react|angular] [--json]
noir-chart --help | -h        noir-chart <command> --help
noir-chart --version | -v
```

| Flag | Applies to | Meaning |
|---|---|---|
| `--overwrite` | add | Overwrite existing files that differ, without asking |
| `--path <dir>` | add | Install item files into `<dir>` (relative to cwd) instead of `paths.components/charts`. It applies to all items **and their dependencies** in this run, so sibling imports keep working. A warning is printed if a dependency already exists at the default location. |
| `--yes`, `-y` | init, add | Non-interactive: accept defaults and never prompt. Conflicts are **skipped** unless `--overwrite` is set (see §6.6). |
| `--cwd <dir>` | all | Project root to operate in (default `process.cwd()`) |
| `--framework` | init, list | Force the framework (required in non-interactive mode when detection is ambiguous). `list` filters by it. |
| `--no-install` | init, add | Do not run the package manager; print the install command instead. Justification: CI, monorepos with custom install flows, offline. |
| `--dry-run` | init, add | Print the plan (files, CSS edits, deps) and write nothing. Justification: safe preview and e2e assertions. |
| `--check` | diff | Exit 10 if any difference is found (for CI). Justification: lets users guard local edits. |
| `--json` | list | Machine-readable output (array of catalog items) |

Unknown flags or missing arguments → exit 2 with usage text. `NO_COLOR` and non-TTY disable colours. Non-TTY implies that prompts are impossible: the CLI behaves as with `--yes` and says so.

### 6.2 `init`

1. Detect framework, package manager, Tailwind and paths (§6.4). In interactive mode, confirm the detections.
2. Write `noir-chart.json` (§6.3). If it already exists: interactive → ask to overwrite (default No); `--yes` → keep the existing file and continue to the next steps.
3. **Styles**:
   - **Tailwind v4**: insert `@source "<relative path to node_modules/@noir-ui/chart-<fw>>";` after `@import "tailwindcss";` in `style.css`. The insertion is idempotent, detected by the exact line.
   - **No Tailwind, React**: print the one-line import to add (`import '@noir-ui/chart-react/styles.css'`). The CLI does not edit TS/TSX entry files.
   - **No Tailwind, Angular**: add `node_modules/@noir-ui/chart-angular/styles.css` to `angular.json` → `projects.<defaultProject>.architect.build.options.styles`, before the user's own styles. The edit is idempotent and keeps JSON formatting (2-space indentation).
4. Install `chart-theme`, using the same flow as `add chart-theme`.
5. Install npm packages `@noir-ui/chart-<fw>` and `@noir-ui/chart-core` (§6.5) unless `--no-install` is set.
6. Print next steps (`noir-chart add line-chart`).

### 6.3 `noir-chart.json`

Located at the project root (`--cwd`). JSON Schema published at `https://chart.noir.io.vn/schema/noir-chart.json`.

```json
{
  "$schema": "https://chart.noir.io.vn/schema/noir-chart.json",
  "framework": "react",
  "registry": "https://chart.noir.io.vn/r",
  "packageManager": "pnpm",
  "style": {
    "tailwind": true,
    "css": "src/app/globals.css"
  },
  "paths": {
    "components": "src/components",
    "lib": "src/lib",
    "hooks": "src/hooks"
  }
}
```

| Field | Type | Required | Default / rule |
|---|---|---|---|
| `$schema` | string | no | The URL above |
| `framework` | `"react" \| "angular"` | **yes** | Detected |
| `registry` | string (URL, no trailing slash) | no | `https://chart.noir.io.vn/r` |
| `packageManager` | `"npm" \| "pnpm" \| "yarn" \| "bun"` | no | Detected at each run if absent |
| `style.tailwind` | boolean | yes | Detected (Tailwind v4 only) |
| `style.css` | string (path) | yes | Detected global CSS file. Theme `cssVars` are written into it, for both Tailwind and non-Tailwind projects. |
| `paths.components` | string (path) | yes | React: `components.json` `aliases.components` resolved through tsconfig `paths` if present, else `src/components` (if `src/` exists) or `components`. Angular: `src/app/components`. |
| `paths.lib`, `paths.hooks` | string | no | Reserved for future items (`@lib/`, `@hooks/` targets); defaults `<src>/lib`, `<src>/hooks` |

Unknown fields → warning (not an error). Invalid JSON or a schema violation → exit 3.

### 6.4 Detection rules

The CLI reads `package.json` in `--cwd`. If none exists → exit 3 ("not a JS project").

| What | Rule (first match wins) |
|---|---|
| **Framework** | `--framework` flag → existing `noir-chart.json` → `@angular/core` in deps/devDeps (or `angular.json` present) ⇒ angular → `react` in deps ⇒ react. Both present → interactive prompt; with `--yes` → exit 2 asking for `--framework`. Neither → exit 3. |
| **Framework version** | Resolved from the installed package's `package.json` in `node_modules`, else from the declared range's minimum. React < 19 or Angular < 20 → exit 7 (unsupported) with an upgrade hint. |
| **Package manager** | `packageManager` field in `package.json` (Corepack) → lockfile in cwd or the nearest ancestor up to the git/workspace root: `pnpm-lock.yaml` ⇒ pnpm, `bun.lock`/`bun.lockb` ⇒ bun, `yarn.lock` ⇒ yarn, `package-lock.json` ⇒ npm → `npm_config_user_agent` prefix → `npm`. |
| **Tailwind** | `tailwindcss` in deps/devDeps with major ≥ 4, **and** a CSS file containing `@import "tailwindcss"` (or `@import 'tailwindcss'`). Tailwind 3 → treated as no Tailwind, with a warning. |
| **CSS file** | `components.json` `tailwind.css` (shadcn projects) → Angular: first `.css`/`.scss` in `angular.json` build `styles` → first existing of `src/app/globals.css`, `app/globals.css`, `src/styles/globals.css`, `styles/globals.css`, `src/index.css`, `src/styles.css`, `src/main.css`. None found → interactive prompt for a path; with `--yes` → exit 3. |
| **Components path** | As in the `paths.components` row above. If shadcn `components.json` exists, its aliases are reused so items sit next to shadcn components. |
| **Monorepo** | `--cwd` must point at the app package, not the workspace root. If cwd has a `pnpm-workspace.yaml`/`workspaces` field and no framework dependency, the CLI exits 3 with that hint. |

### 6.5 Registry resolution & dependency resolution

- **Base URL precedence:** `NOIR_CHART_REGISTRY_URL` env var → `noir-chart.json` `registry` → default `https://chart.noir.io.vn/r`. The value may be `https://…`, `http://localhost…` (dev) or `file:///abs/path/to/public/r` (tests).
- **Item argument forms:**
  1. A **name** (`line-chart`) → `${base}/${framework}/${name}.json`.
  2. A **URL** → fetched as is. `http:` is allowed only for `localhost`/`127.0.0.1`, unless the env var itself is http.
  3. A **local path** (`./x.json`, `/abs/x.json`) → read from disk.
- **URL rewriting for dev/test:** any `registryDependencies` URL starting with `https://chart.noir.io.vn/r/` has that prefix replaced by the active base URL. Other absolute URLs are fetched as is after a warning ("third-party registry item"); in interactive mode the user is asked first. Bare names (shadcn/ui items) are not installed: the CLI prints `npx shadcn add <name>` and continues.
- **Fetch:**
  - Node built-in `fetch`, 15 s timeout, 2 retries with backoff (500 ms, 1500 ms) on network errors or 5xx; 4xx is not retried.
  - Header `User-Agent: noir-chart-cli/<version>`.
  - In-run cache by URL.
  - Responses must parse as JSON and pass a minimal structural check (`name`, `type`, `files[]` shape, `meta.framework`). Otherwise → exit 4.
- **Resolution:**
  - Depth-first traversal of `registryDependencies` with de-duplication by resolved URL.
  - A cycle → exit 4 with the cycle path.
  - Install order is a topological order (dependencies first), stable by first appearance.
  - A `meta.framework` mismatch → exit 2.
- **npm dependencies:**
  - Collect the union of `dependencies` (and `devDependencies`). For the same package with different ranges, the highest minimum wins.
  - Skip packages already declared in `package.json` whose declared range intersects the requested one. A simple `^`/`~`/exact comparison is enough: no full semver dependency is needed because only caret ranges are emitted. If the declared major differs → warning, no change.
  - Install with one command per kind:
    - pnpm: `pnpm add <pkgs>` / `pnpm add -D <pkgs>`
    - npm: `npm install <pkgs>` / `npm install -D <pkgs>`
    - yarn: `yarn add <pkgs>` / `yarn add -D <pkgs>`
    - bun: `bun add <pkgs>` / `bun add -d <pkgs>`
  - Run with `stdio: 'inherit'` in `--cwd`, after all files are written. A non-zero exit → exit 6; the written files are kept, and the command to retry is printed.

### 6.6 File writing & conflict rules

1. **Plan first.** Compute every file target, CSS edit and dependency before writing anything. `--dry-run` prints the plan and exits 0.
2. **Target resolution:** `@components/` → `paths.components/`, or `--path` (where `@components/charts/` maps to `<path>/`). `@lib/` → `paths.lib`. `@hooks/` → `paths.hooks`. Any other target, or a target that resolves outside `--cwd` after normalisation (path traversal), is rejected with exit 4 (malicious or invalid item).
3. **Per-file decision:**
   - Missing → **create**.
   - Exists with identical content (after LF normalisation) → **unchanged** (skip silently).
   - Exists and differs:
     - With `--overwrite` → **overwrite**.
     - Interactive → prompt `Overwrite <path>? (y/N/a=all/q=quit)`.
     - With `--yes` and without `--overwrite` → **skip**, recorded as a conflict.
4. **Writes are atomic per file:** write `<file>.noir-tmp` then rename. Parent directories are created as needed. Line endings are LF. File mode is 0644.
5. **CSS (`chart-theme`):**
   - Variables are written inside a marked block in `style.css`, which is replaced idempotently on re-install:

     ```
     /* noir-chart:theme:start */ … /* noir-chart:theme:end */
     ```

   - Light vars go under `:root`, dark vars under `.dark, [data-theme="dark"]`. The `cssVars.theme` entries go into `@theme inline { … }`, emitted only when `style.tailwind` is true. The `css` object is serialised as nested CSS.
   - If the file already defines any `--chart-N` **outside** the block (e.g. a shadcn theme):
     - Interactive → ask "Replace existing --chart-1..5 values with noir-chart's palette?" (default Yes).
     - `--yes` → keep the user's values for the colliding tokens, write the rest, and warn.
6. **Summary**: print created / overwritten / unchanged / skipped lists and the install result.
7. Ctrl+C during writing: the current file's tmp is removed; already-renamed files stay; exit 130.

### 6.7 `diff`

- With no item: check every catalog item whose files exist at their resolved targets (stateless: there is no lockfile of installed items).
- For each file: fetch the current registry content and compare it with the local file (LF-normalised). Print a unified diff with 3 lines of context, coloured on TTY.
- Labels: `registry` vs `local`. A local file missing → reported as "not installed". The diff is informational, and local edits are expected (users own the code).
- Exit 0 normally. With `--check`, exit **10** if any difference is found.

### 6.8 `list`

Fetches `${base}/index.json` and prints the name, title and supported frameworks. Items not available for the configured framework are marked. `--json` prints the raw `items` array. If there is no `noir-chart.json`, it lists everything.

### 6.9 Exit codes

| Code | Meaning |
|---|---|
| 0 | Success (including `diff` with differences when `--check` is not set) |
| 1 | Unexpected error (bug); stack printed only with `DEBUG=noir-chart` |
| 2 | Usage error: bad flags or arguments, ambiguous framework in non-interactive mode, framework mismatch of an item |
| 3 | Project/config error: no `package.json`, invalid or missing `noir-chart.json` (for `add`/`diff`: "run `noir-chart init`"), CSS file not found |
| 4 | Registry error: network failure after retries, 404 item, invalid item JSON, dependency cycle, unsafe target path |
| 5 | Completed, but one or more conflicting files were **skipped** (non-interactive without `--overwrite`) |
| 6 | Package manager install failed |
| 7 | Unsupported version: React < 19, Angular < 20, or Node < 20 (the Node check runs first, before any dependency loads) |
| 10 | `diff --check` found differences |
| 130 | Interrupted (SIGINT) |

### 6.10 Environment variables

| Variable | Effect |
|---|---|
| `NOIR_CHART_REGISTRY_URL` | Overrides the registry base URL (§6.5). Used by dev servers, e2e tests and forks. |
| `NO_COLOR` / `FORCE_COLOR` | Standard colour control |
| `DEBUG=noir-chart` | Verbose logs (resolved URLs, timings, stack traces) |
| `HTTPS_PROXY` / `HTTP_PROXY` | Honoured. Node ≥ 20 `fetch` does not read them natively, so the CLI uses `undici`'s `EnvHttpProxyAgent` **only if** `undici` is importable at runtime. No proxy support is guaranteed otherwise. Default (can change); see open questions. |

### 6.11 Runtime dependencies (minimal)

| Need | Choice | Justification |
|---|---|---|
| Argument parsing | `node:util` `parseArgs` | Built in (Node ≥ 18.3) |
| HTTP | global `fetch` | Built in |
| Prompts | `node:readline/promises` | Built in; only y/n/select prompts are needed |
| Colours | **`picocolors`** (~2.6 kB, 0 deps) | `util.styleText` only exists from Node 20.12, and Node ≥ 20.0 is supported |
| Unified diff | **`diff`** (jsdiff, 0 deps) | A correct Myers diff with hunks is non-trivial; jsdiff is the de facto standard |
| JSON Schema validation | none at runtime | Minimal hand-written structural checks; full Ajv validation happens at build time (§5.3) |
| semver | none | Only caret ranges are compared (§6.5) |

The CLI is bundled to a single ESM file (`dist/index.js`) with these two packages kept as regular `dependencies` (not inlined), for transparency and provenance. Default (can change). No telemetry.

### 6.12 Testing expectations (for C5/C5b)

- Unit tests:
  - detection on fixture projects: Next.js+Tailwind4, Next.js without Tailwind, Vite React, Angular CLI with and without Tailwind, a pnpm monorepo app, a shadcn project
  - dependency resolution: graph, cycle, mismatch
  - target resolution, including path-traversal rejection
  - conflict matrix
  - CSS block idempotency
  - exit codes
- Registry served from `file://` via `NOIR_CHART_REGISTRY_URL` in unit/integration tests, and from a local static server in e2e.
- e2e (C5b): `create-next-app` + `init` + `add line-chart` + `next build`; `ng new` + `init` + `add line-chart` + `ng build` (SSR enabled); a shadcn app + `npx shadcn add <local url>/r/react/line-chart.json` + build.

---

## 7. Open questions

1. **Overwriting shadcn's `--chart-1..5`.** Our token names intentionally match shadcn's. Installing `chart-theme` with `npx shadcn add` replaces the user's existing chart colours (shadcn merges `cssVars`). Is that acceptable? The alternative is to namespace our tokens (e.g. `--noir-chart-1`), which would change MASTER_PROMPT §2 naming and so needs the owner. Interim: keep the `--chart-N` names, and our CLI asks before replacing them.
2. **Exit code 5 for skipped conflicts under `--yes`.** This treats "completed but skipped" as non-zero so CI notices. Is it preferred over exit 0 with warnings? Default (can change): 5.
3. **Proxy support** (`HTTPS_PROXY`) would need `undici` as a third runtime dependency for reliable behaviour on Node 20–22. Add it, or document "no proxy support" for v0.1.0? Interim: optional, if importable.
4. **Item type `registry:component` vs `registry:block`** for the chart presets. Component placement is predictable (`components/charts/…`), and blocks would show differently in shadcn's tooling. Default (can change): `registry:component`.
5. **Publishing `/r/<fw>/registry.json` manifests** in addition to the per-item files and `index.json`. Useful for shadcn namespaced-registry users (`@noir-chart/line-chart`), but not required by MASTER_PROMPT. Default (can change): publish them.
