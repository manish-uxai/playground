# Design Playground

A local design tool for Vite + React + TypeScript + Tailwind v4 projects. Browse your components, drag them onto an infinite canvas, iterate with a coding agent, compare versions side by side, and publish back to source when ready.

The agent writes real `.tsx` files to disk. The canvas renders those files live — nothing touches your source components until you press **Publish**.

## Features

- **Component sidebar** — scans your project for default-exporting components
- **Infinite canvas** — drag, select, and compare origin vs iterations
- **Agent iterations** — prompt or generate variants via Claude Code or Cursor CLI
- **Live preview** — dynamic import of iteration files as they land on disk
- **Audit** — deterministic token lint against your `@theme` block plus agent critique
- **Portable** — drops into any compatible Vite project via config detection

## Prerequisites

- Node.js 18+
- A Vite React TypeScript project with Tailwind v4 (`@tailwindcss/vite`)
- **Claude Code** (`claude`) or **Cursor** (`cursor`) CLI installed and authenticated — used for generation and audit critique. The tool spawns these as child processes; no API keys are handled by the playground itself.

## Quick start (this repo)

```bash
git clone https://github.com/manish-uxai/playground.git
cd playground
npm install
npm run dev
```

Open the app in your browser (served at the Vite dev URL). The playground middleware mounts at `/__playground` by default.

## Using the playground

1. **Drag** a component from the sidebar onto the canvas.
2. **Select** a node to reveal controls — play (interactive mode), variant, audit, chat.
3. **Iterate** — the agent writes a new file to `src/playground/iterations/`. A sibling node appears when the file is ready.
4. **Compare** origin and iteration nodes side by side.
5. **Publish** — writes the chosen iteration back to the original component file and clears scratch iterations for that frame.

Model and provider settings live in the sidebar footer.

## Install into another project

The engine lives in `src/playground/` and is designed to be copied or installed into an existing host project.

### Clone mode

1. Copy `src/playground/` into your project's `src/`.
2. Register the Vite plugin in `vite.config.ts`:

```ts
import { designPlayground } from './src/playground/server/plugin';

export default defineConfig({
  plugins: [/* ... */, designPlayground()],
});
```

3. Run detection to write config:

```bash
npm run playground:init
# or: node src/playground/cli/init.mjs init
```

4. Install playground dependencies (see `package.json` in this repo).
5. Add the iterations directory to `.gitignore` (init does this automatically).
6. Start your dev server.

### Skill mode

Use `src/playground/SKILL.md` as an agent install skill. Point your agent at it to perform the full install automatically — same end state as clone mode.

## Configuration

Host-specific paths resolve through `src/playground/playground.config.json`:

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

Run `playground init` to auto-detect these values for your project layout. Re-run anytime to refresh.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Vite dev server with playground middleware |
| `npm run build` | Typecheck and production build |
| `npm run playground:init` | Detect project layout and write `playground.config.json` |

## Project structure

```
src/
  components/          # your source components (host project)
  playground/
    app/               # React UI (canvas, sidebar, panels)
    server/            # Vite middleware (generate, audit, publish)
    cli/               # init / detect script
    iterations/        # agent scratch output (gitignored)
    playground.config.json
```

## Internal docs

These are build and packaging specs for contributors and agents — not end-user documentation:

- [`prd.md`](./prd.md) — original build specification
- [`protable.md`](./protable.md) — portability and install packaging spec

## License

Private / unlicensed unless otherwise specified by the repository owner.
