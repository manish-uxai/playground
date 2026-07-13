# Design Playground — Portability and Packaging Spec

This document sits on top of the built playground. It assumes the engine already exists as described in the build spec, with the Vite middleware plugin, the generation loop, publish, and audit all working against a single host project. The goal here is to make that same engine drop into any Vite React TypeScript Tailwind v4 project without edits, through two front doors: clone the folder in, or initiate a skill. Do not rebuild the engine. This is a retrofit plus a packaging layer.

## 1. The problem this fixes

The engine currently hardcodes host assumptions in several places. `components.ts` scans `src/components`. `audit.ts` reads `src/index.css` for the `@theme` block. The iterations directory, the `@` alias, and the mount path are all literals spread across the server and the Vite config. Every one of those is a reason the tool will not run cleanly in a project laid out even slightly differently. Portability means one thing: nothing host specific is a literal anywhere. Every host specific value resolves through a single config that is either detected at install time or filled by the user once.

## 2. What changes at a glance

Introduce one config file. Route every host specific path through it. Add a detect step that writes that config for a fresh project. Wrap the whole thing in two install modes that both end at the same running state. Freeze the engine, fetch the dependencies.

## 3. The config file

Create `playground.config.json` at the playground root. This is the single source of truth for everything host specific.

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

Field meanings. `componentsDir` is where source components are scanned for the sidebar. `componentsExclude` is folders skipped in that scan, primitives by default. `themeCssPath` is the file whose `@theme` block defines the tokens the audit lints against. `iterationsDir` is the scratch space the agent writes iterations into. `alias` is the project's path alias so dynamic imports resolve. `mountPath` is where the middleware endpoints are served.

The values above are defaults, not commitments. In a project that matches them, detection confirms them and nothing needs to change. In a project that does not, detection or the user overrides them.

## 4. Retrofit the engine to read config

Add a config loader and replace every literal. Do not scatter reads. Load once, pass the resolved config down.

```ts
// src/playground/server/paths.ts
import fs from 'fs';
import path from 'path';

export interface PlaygroundConfig {
  componentsDir: string;
  componentsExclude: string[];
  themeCssPath: string;
  iterationsDir: string;
  alias: { token: string; target: string };
  mountPath: string;
}

const DEFAULTS: PlaygroundConfig = {
  componentsDir: 'src/components',
  componentsExclude: ['src/components/ui'],
  themeCssPath: 'src/index.css',
  iterationsDir: 'src/playground/iterations',
  alias: { token: '@', target: 'src' },
  mountPath: '/__playground',
};

let cached: PlaygroundConfig | null = null;

export function loadConfig(root = process.cwd()): PlaygroundConfig {
  if (cached) return cached;
  const file = path.join(root, 'src/playground/playground.config.json');
  const user = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  cached = { ...DEFAULTS, ...user };
  return cached;
}
```

Then make these edits to the already built files.

In `plugin.ts`, read `loadConfig().mountPath` and mount every endpoint under it instead of the literal `/__playground`. Register a new endpoint `GET {mountPath}/config` that returns the loaded config as JSON so the client can read it at boot.

In `components.ts`, scan `config.componentsDir` and exclude `config.componentsExclude` instead of the hardcoded folders.

In `audit.ts`, read `config.themeCssPath` for the `@theme` block instead of `src/index.css`.

In `generate.ts` and `promote.ts`, build the iteration paths from `config.iterationsDir` instead of the literal. The `fs.watch` target becomes `config.iterationsDir`.

In `vite.config.ts`, the alias stays a normal Vite alias, but it must match `config.alias`. The init step keeps these in agreement.

On the client, fetch `GET {mountPath}/config` once at startup and put the result in `settings-store`. `import-component.ts` and any client path building read the alias and mount path from the store rather than assuming `@` and `/__playground`. Nothing on the client hardcodes a host path after this.

Invalidate `cached` when `playground.config.json` changes so a re detect during dev takes effect without a restart. A small `fs.watch` on the config file that nulls `cached` is enough.

## 5. The init and detect step

Add a script `playground init` that produces `playground.config.json` for whatever project it runs in. This is what makes both install modes converge. Detection order:

Alias. Parse the project `tsconfig.json`. Read `compilerOptions.paths` for a mapping like `"@/*": ["src/*"]` and derive the token and target. If absent, default to `@` and `src`, and note that the alias also needs to exist in `vite.config.ts`, adding it if missing.

Theme CSS. Scan the project for `.css` files and pick the one whose contents contain an `@theme` block. If exactly one matches, use it. If several match, choose the one closest to the entry CSS and record the others so the user can switch. If none match, leave the default and warn that the audit token lint will have no tokens to check until the path is set.

Components directory. If `componentsDir` from defaults exists and contains `.tsx` files with default exports, confirm it. Otherwise scan for the directory with the most default exporting `.tsx` components and propose it. Always exclude a `ui` subfolder of primitives.

Iterations and mount. Keep the defaults unless they collide with existing project paths, in which case suffix until free.

Write the resolved values to `playground.config.json`. The script is idempotent. Running it again re detects and rewrites. This is the same bias to action as the rest of the work, detect and write rather than interrogate the user.

## 6. Front door one, clone mode

For when the user copies the playground into an existing project by hand.

Steps the user performs:

1. Copy the `src/playground` folder into the target project's `src`.
2. Add one line to the target `vite.config.ts`, the `designPlayground()` plugin in the plugins array, and confirm the `@` alias is present.
3. Run `playground init` to write `playground.config.json`.
4. Install the playground dependencies.
5. Add the iterations directory to `.gitignore`.
6. Start the dev server and open the mount path.

Keep the copied folder self contained so this stays a copy plus one config plus one init. Nothing in `src/playground` should import from outside itself except through the alias and the config.

## 7. Front door two, skill mode

For when the user initiates a skill and the agent does everything. This is a plain `SKILL.md` installable setup skill. It drops into a project's skills folder and is equally publishable to agentskills.io without change, since the format is the same. Same engine, zero manual steps.

The skill bundle contains the frozen `src/playground` engine as templates plus the `SKILL.md` that drives installation. On invocation the agent does, in order:

1. Confirm the target is a Vite React TypeScript project on Tailwind v4. If not, stop and say what is missing.
2. Place the `src/playground` engine into the project from the bundled templates.
3. Register `designPlayground()` in `vite.config.ts` and ensure the `@` alias exists, adding it if absent.
4. Run the detect logic from section 5 and write `playground.config.json`.
5. Install the playground dependencies.
6. Add the iterations directory to `.gitignore`.
7. Report the mount path and the command to start.

The `SKILL.md` describes each of these as an explicit instruction to the agent, with the detection rules from section 5 stated in full so the agent needs no other document. Keep the instructions imperative and checkable, one action per step, so the agent can verify each before the next.

## 8. Freeze and fetch split

Apply the same split the harness uses so forks do not rot.

Freeze in the bundle: the `src/playground` engine, the config schema and its defaults, the init and detect logic, and the `SKILL.md`. These are the parts that define the tool and should be identical everywhere it lands.

Fetch on bootstrap: the npm dependencies and the provider CLIs. Never vendor these into the bundle. The install step fetches current versions so a cloned or skill installed copy is never pinned to a stale tree. The provider CLIs are already the user's own installs reached through the CLI door, so the tool inherits their authentication and never bundles or handles credentials.

Do not pre create empty folders in the bundle. The engine and the agent create directories on demand, so the iterations directory and any working folders come into being on first use, not as empty scaffolds.

## 9. Acceptance criteria

Config. Every host specific value in the running tool resolves from `playground.config.json`. Grepping the engine for the old literals, the components folder, the theme CSS path, the mount path, the alias token, returns nothing outside the defaults in `paths.ts`.

Detection. Running `playground init` in a fresh project with a non default layout, for example a different components folder and a theme block in a differently named CSS file, produces a correct config with no manual editing, and the tool then runs.

Clone mode. Copying the folder, adding the one plugin line, running init, and installing brings the tool up in a project it has never seen, with the sidebar listing that project's components and the audit linting against that project's tokens.

Skill mode. Initiating the skill in a fresh project reaches the same running state as clone mode with no manual steps beyond starting the dev server.

Freeze and fetch. A freshly installed copy pulls current dependencies rather than vendored ones, and no credentials are bundled anywhere.