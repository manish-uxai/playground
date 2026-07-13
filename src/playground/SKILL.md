---
name: design-playground
description: Install the Design Playground engine into a Vite React TypeScript Tailwind v4 project. Copies the playground middleware and UI, writes playground.config.json via detection, registers the Vite plugin, installs dependencies, and gitignores the iterations scratch directory.
---

# Design Playground Install

Install the Design Playground into the current project. Same engine as clone mode — zero manual steps beyond starting the dev server.

## Prerequisites

Stop immediately and report what is missing if any check fails:

1. **Vite** — `vite` in `package.json` dependencies or devDependencies, and a `vite.config.ts` (or `.js` / `.mjs`) at the project root.
2. **React + TypeScript** — `react`, `react-dom`, and `typescript` present; `tsconfig.json` exists.
3. **Tailwind v4** — `@tailwindcss/vite` and `tailwindcss` at v4.x in dependencies.

## Step 1 — Place the engine

Copy the bundled `src/playground` folder from this skill into the target project at `src/playground`. Overwrite only if the user confirms. Do not copy `src/playground/iterations` contents — that directory is created on first use.

The engine must remain self-contained: nothing inside `src/playground` should import from outside itself except through the project's path alias and `playground.config.json`.

## Step 2 — Register the Vite plugin

Edit the project's `vite.config.ts` (or equivalent):

1. Add: `import { designPlayground } from './src/playground/server/plugin';`
2. Add `designPlayground()` to the `plugins` array.
3. Ensure `resolve.alias` includes the alias from detection (Step 4). If missing, add:

```ts
import path from 'node:path';

resolve: {
  alias: {
    '@': path.resolve(__dirname, 'src'),
  },
},
```

Use the detected token and target instead of `@` and `src` when they differ.

## Step 3 — Run detection and write config

Run `node src/playground/cli/init.mjs` from the project root (or `npx playground init` if the bin is linked). This is idempotent — running again re-detects and rewrites.

### Detection rules

**Alias.** Parse `tsconfig.json` → `compilerOptions.paths`. Find a mapping like `"@/*": ["src/*"]`. Derive `token` (strip trailing `/*`, e.g. `@`) and `target` (strip trailing `/*`, e.g. `src`). If absent, default to `{ "token": "@", "target": "src" }` and ensure the alias exists in `vite.config.ts`.

**Theme CSS.** Recursively scan all `.css` files. Pick the file whose contents contain an `@theme` block. If exactly one matches, use it. If several match, choose the one closest to the entry CSS (`src/index.css` first, then any `src/**/index*.css`, then any under `src/`). Record alternatives in the install report. If none match, keep default `src/index.css` and warn that audit token lint has no tokens until the path is corrected.

**Components directory.** If `src/components` exists and contains `.tsx` files with `export default`, confirm it. Otherwise scan under `src/` for the directory with the most default-exporting `.tsx` components and use that. Always set `componentsExclude` to include a `ui` subfolder of primitives (e.g. `src/components/ui`).

**Iterations directory.** Default `src/playground/iterations`. If that path exists and is non-empty, suffix until free (e.g. `src/playground/iterations-scratch`).

**Mount path.** Default `/__playground`. If it collides with reserved routes (`/api`, `/assets`, `/src`, etc.), suffix until free.

Write the result to `src/playground/playground.config.json`:

```json
{
  "componentsDir": "src/components",
  "componentsExclude": ["src/components/ui"],
  "themeCssPath": "src/index.css",
  "iterationsDir": "src/playground/iterations",
  "alias": { "token": "@", "target": "src" },
  "mountPath": "/__playground"
}
```

## Step 4 — Install dependencies

Fetch current versions from npm. Do not vendor dependencies into the project. Install these if not already present:

**dependencies:** `@radix-ui/react-dropdown-menu`, `@radix-ui/react-popover`, `@radix-ui/react-slot`, `@xyflow/react`, `class-variance-authority`, `clsx`, `lucide-react`, `sonner`, `tailwind-merge`, `zustand`

**devDependencies (if missing):** `@types/node`

`react`, `react-dom`, `tailwindcss`, `@tailwindcss/vite`, `vite`, `typescript`, and `@vitejs/plugin-react` should already exist from prerequisites.

Run `npm install <packages>` (or the project's package manager equivalent).

## Step 5 — Gitignore iterations

Append the detected `iterationsDir` value to `.gitignore` if not already listed. Do not create the directory — the engine creates it on first generation.

## Step 6 — Verify and report

Confirm:

- [ ] `src/playground/playground.config.json` exists with detected values
- [ ] `designPlayground()` is in `vite.config.ts`
- [ ] Path alias in `vite.config.ts` matches config `alias`
- [ ] Dependencies installed
- [ ] Iterations path in `.gitignore`

Report to the user:

- Mount path (from config, e.g. `/__playground`)
- Command to start: `npm run dev` (or project equivalent)
- How to open: navigate to the mount path in the browser (or wire a route if the project uses a router)
- Any detection warnings (missing `@theme`, non-default layout, etc.)

## Freeze vs fetch

**Frozen in the bundle (do not modify during install):** `src/playground` engine, config schema/defaults, `cli/init.mjs`, this skill.

**Fetched on bootstrap:** npm packages and provider CLIs (`claude`, `cursor-agent`, etc.). Never bundle credentials or CLI binaries.

## Acceptance

After install, starting the dev server and opening the mount path should show the playground sidebar listing the host project's components, with audit linting against the host project's `@theme` tokens.
