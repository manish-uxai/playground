# Design Playground — Build Specification

This document is the complete brief to build the design playground. It is written to be executed by a coding agent without further clarification. Read it fully before writing code. Build in the phase order given at the end. Do not add anything marked out of scope.

## 1. What we are building

A local design tool that shows every component in a project on the left, lets the user drag any component onto an infinite canvas, select it to make it live and interactive, and iterate on it with a coding agent. Iterations appear as new nodes beside the original so the two can be compared. Nothing touches the original component file until the user presses Publish, at which point the chosen iteration is written back to source. A per component Audit combines a deterministic token check against the theme tokens with a qualitative agent critique.

The single idea the whole tool rests on: the coding agent writes real `.tsx` files to disk, and the canvas is a live view of those files. There is no in memory code generation. The agent edits disk, the UI renders disk.

## 2. Stack and hard constraints

- Vite, React, TypeScript.
- Tailwind CSS v4.1.12 via `@tailwindcss/vite`. Tokens defined in CSS inside an `@theme` block. No `tailwind.config` file.
- Path alias `@` points to `src`.
- Project components live in `src/components`. shadcn primitives live in `src/components/ui`.
- The playground reads and writes component files on the local filesystem, so it needs a server side. Vite is client only, so the server side is added as a Vite dev server middleware plugin. No separate backend process.
- Provider CLIs are Claude Code (`claude`) and Cursor (`cursor`), reached as child processes. The user has both installed and authenticated. The CLI is the programmatic door and inherits existing authentication, so the tool never handles API keys.

## 3. Architecture overview

Two halves in one Vite project.

The client is the React app: canvas, sidebar, nodes, stores, panels. It renders live components by dynamic import of their file paths. It never spawns processes.

The server is a Vite plugin registered in `vite.config.ts` through `configureServer`. It mounts a small set of endpoints under `/__playground`. These run inside Vite's Node dev server, so `child_process.spawn` and `fs.watch` are available. The server spawns the agent CLI, watches the iterations directory, streams progress over Server Sent Events, and performs file writes for publish.

Data flow for one iteration:

1. Client POSTs a prompt and a frame id to `/__playground/generate`.
2. Server spawns the CLI, feeds the prompt on stdin, and the CLI writes a new iteration file to `src/playground/iterations`.
3. Server `fs.watch` sees the new file and emits an event on the open SSE channel. It also parses the CLI stream for live assistant text and forwards it as progress.
4. Client receives the file ready event, dynamic imports that exact module path, and renders it as a new node beside the original.

## 4. Repository layout

```
project-root/
  vite.config.ts                 # registers the designPlayground() plugin
  src/
    index.css                    # contains the @theme token block
    components/                  # source components (the source of truth)
      ui/                        # shadcn primitives
    playground/
      server/                    # the Vite middleware (runs in Node)
        plugin.ts                # designPlayground() Vite plugin
        providers.ts             # CLI provider configs
        spawn.ts                 # spawnAgent wrapper over child_process
        generate.ts             # generate + SSE + fs.watch handlers
        components.ts            # list source components (fs scan)
        promote.ts               # publish an iteration back to source
        audit.ts                 # token lint + agent critique
        paths.ts                 # shared path + naming helpers
      iterations/                # agent working output (gitignored, ephemeral)
        manifest.json            # frameId -> originPath, node positions
      app/
        Playground.tsx           # root: canvas + sidebar + panels
        Canvas.tsx               # React Flow canvas
        Sidebar.tsx              # component list, drag source
        nodes/
          ComponentNode.tsx      # renders a live component, interactive gating
          SkeletonNode.tsx       # placeholder while generating
        panels/
          ChatPopover.tsx        # floating prompt bar anchored to a node
          AuditPanel.tsx         # audit findings
          ModelSettings.tsx      # provider + model selection
        stores/
          canvas-store.ts        # nodes, edges, positions
          interactive-store.ts   # single interactive node id
          generation-store.ts    # in flight generation state
          settings-store.ts      # provider, model, options
        hooks/
          useGenerationEvents.ts # SSE subscription
        lib/
          import-component.ts    # dynamic import of a component by path
          token-lint.ts          # deterministic @theme check (client mirror optional)
```

Keep `src/playground/iterations` out of git. Add it to `.gitignore`.

## 5. The Vite middleware plugin

Register the plugin in `vite.config.ts`. All endpoints are JSON except the SSE stream.

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { designPlayground } from './src/playground/server/plugin';

export default defineConfig({
  plugins: [react(), tailwind(), designPlayground()],
  resolve: { alias: { '@': '/src' } },
});
```

```ts
// src/playground/server/plugin.ts
import type { Plugin } from 'vite';
import { handleListComponents } from './components';
import { handleGenerate, handleEvents, handleCancel } from './generate';
import { handlePromote } from './promote';
import { handleAudit } from './audit';

export function designPlayground(): Plugin {
  return {
    name: 'design-playground',
    configureServer(server) {
      server.middlewares.use('/__playground/components', handleListComponents);
      server.middlewares.use('/__playground/generate', handleGenerate); // POST
      server.middlewares.use('/__playground/events', handleEvents);      // GET SSE
      server.middlewares.use('/__playground/cancel', handleCancel);      // POST
      server.middlewares.use('/__playground/promote', handlePromote);    // POST
      server.middlewares.use('/__playground/audit', handleAudit);        // POST
    },
  };
}
```

Each handler is a `(req, res, next)` connect style function. Parse JSON bodies manually from the request stream. Set `Content-Type: application/json` and end with `res.end(JSON.stringify(...))`.

### Endpoint contracts

`GET /__playground/components`
Returns the source components for the sidebar.
Response:
```json
{ "components": [
  { "id": "button", "name": "Button", "path": "src/components/Button.tsx" }
]}
```
Implementation: recursively scan `src/components`, exclude `src/components/ui`, keep files ending in `.tsx` that have a default export. Derive `name` from the default export name or the filename in PascalCase. `id` is the kebab case of the name.

`POST /__playground/generate`
Body:
```json
{
  "frameId": "frame-3",
  "originPath": "src/components/Button.tsx",
  "iterationNumber": 2,
  "prompt": "make the padding tighter and use the accent color for the hover state",
  "provider": "claude-code",
  "model": "claude-sonnet-4-6",
  "options": { "effort": "high", "detailedStdout": true }
}
```
Behavior: build the full agent prompt (see section 9), spawn the CLI with the prompt on stdin, cwd is the project root. The prompt instructs the agent to read `originPath` and write a complete standalone component to `src/playground/iterations/{frameId}.iteration-{iterationNumber}.tsx` with a default export. Only one generation runs at a time. Guard with an in memory flag and reject concurrent calls with 409. Response after spawn starts:
```json
{ "success": true, "generationId": "frame-3-1699999999" }
```
Completion and the written file are signaled over the SSE channel, not this response.

`GET /__playground/events`
Server Sent Events stream. Keep open. Emit these event payloads as `data: {json}\n\n`:
- `{ "type": "progress", "frameId": "frame-3", "text": "partial assistant text" }`
- `{ "type": "file-ready", "frameId": "frame-3", "path": "src/playground/iterations/frame-3.iteration-2.tsx" }`
- `{ "type": "done", "frameId": "frame-3" }`
- `{ "type": "error", "frameId": "frame-3", "message": "..." }`
The server maintains a Node `EventEmitter`. `fs.watch` on `src/playground/iterations` fires `file-ready` (debounced 300ms) when a matching `.tsx` file appears. The CLI stdout parser fires `progress`.

`POST /__playground/cancel`
Kills the running child process with SIGTERM then SIGKILL after 2s. Response `{ "success": true }`.

`POST /__playground/promote`
Body: `{ "iterationPath": "src/playground/iterations/frame-3.iteration-2.tsx", "originPath": "src/components/Button.tsx", "frameId": "frame-3" }`
Behavior: copy the iteration file content over `originPath`, then delete all `src/playground/iterations/{frameId}.iteration-*.tsx` files, then update `manifest.json`. Response `{ "success": true }`. Vite HMR reloads the origin, so the origin node re renders with the published version.

`POST /__playground/audit`
See section 8.

## 6. Provider abstraction

Copy this shape exactly. A provider is data plus one function that builds CLI args. Adding a provider is one object.

```ts
// src/playground/server/providers.ts
export type ProviderId = 'claude-code' | 'cursor';

export interface ProviderConfig {
  id: ProviderId;
  binary: string;
  buildArgs(opts: { model?: string; effort?: string; detailedStdout?: boolean }): string[];
  notFound: string;
}

export const claudeCode: ProviderConfig = {
  id: 'claude-code',
  binary: 'claude',
  buildArgs: (o) => {
    const a = ['-p', '--dangerously-skip-permissions', '--verbose'];
    if (o.detailedStdout) a.push('--output-format', 'stream-json', '--include-partial-messages');
    else a.push('--output-format', 'text');
    if (o.model) a.push('--model', o.model);
    if (o.effort) a.push('--effort', o.effort);
    return a;
  },
  notFound: 'Claude Code CLI not found. Install: npm install -g @anthropic-ai/claude-code',
};

export const cursor: ProviderConfig = {
  id: 'cursor',
  binary: 'cursor',
  buildArgs: (o) => {
    const a = ['agent', '--print', '--force'];
    if (o.model) a.push('--model', o.model);
    return a;
  },
  notFound: 'Cursor CLI not found. Install from cursor.com/docs/cli, then enable the CLI in Cursor settings.',
};

export const providers: Record<ProviderId, ProviderConfig> = { 'claude-code': claudeCode, cursor };
```

```ts
// src/playground/server/spawn.ts
import { spawn, type ChildProcess } from 'child_process';
import { providers, type ProviderId } from './providers';

export function spawnAgent(id: ProviderId, opts: Parameters<typeof providers[ProviderId]['buildArgs']>[0], cwd: string): ChildProcess {
  const p = providers[id];
  return spawn(p.binary, p.buildArgs(opts), { cwd, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env } });
}
```

For Claude Code with `stream-json`, parse stdout line by line. Each line is JSON. Text lives at `obj.type === 'stream_event' && obj.event.type === 'content_block_delta' && obj.event.delta.type === 'text_delta'`, in `obj.event.delta.text`. Accumulate and emit `progress`. For text output mode, forward stdout directly.

## 7. Client architecture

### Rendering a live component

Do not build a barrel file. Render any component by dynamic import of its path. Vite compiles the module on demand in dev, and newly written iteration files import cleanly the moment they exist.

```ts
// src/playground/app/lib/import-component.ts
export async function importComponent(path: string): Promise<React.ComponentType<Record<string, unknown>>> {
  const mod = await import(/* @vite-ignore */ '/' + path.replace(/^\/+/, ''));
  return mod.default;
}
```

### Interactive selection, the core gating pattern

One store holds a single interactive node id. A node is interactive only when it is selected and it is that id. Non interactive nodes pass pointer events through to the canvas so clicks pan. Interactive nodes receive pointer events and disable React Flow pan and zoom.

```ts
// src/playground/app/stores/interactive-store.ts
import { create } from 'zustand';
interface S { id: string | null; set: (id: string | null) => void; }
export const useInteractive = create<S>((set) => ({ id: null, set: (id) => set({ id }) }));
export const useIsInteractive = (nodeId?: string) =>
  useInteractive((s) => !!nodeId && s.id === nodeId);
```

In `ComponentNode`:
- Wrapper style `pointerEvents: selected ? 'auto' : 'none'`.
- When not interactive, overlay an absolutely positioned transparent div over the rendered component so clicks hit the canvas, not the component.
- When interactive, remove the overlay and add the classes `nodrag nowheel nopan` to the render wrapper so React Flow stops intercepting drag, wheel, and pan.
- Enter interactive mode on a Play control shown when selected. Exit on Escape or on deselect.
- The live component is the real thing, so hover, focus, and click states all work, which is how the user checks spacing and behavior against the vision.

### Node model and naming

Two node kinds on the canvas: an origin node backed by a source component, and an iteration node backed by an iteration file. File naming is fixed:

```
base id:        frame-<n>
iteration file: src/playground/iterations/frame-<n>.iteration-<m>.tsx
regex:          /^frame-(\d+)\.iteration-(\d+)\.tsx$/
```

`manifest.json` persists the canvas so it survives reload:
```json
{
  "frames": {
    "frame-3": { "originPath": "src/components/Button.tsx", "position": { "x": 120, "y": 80 } }
  }
}
```

### The three dots menu

Shown on a selected node. A Radix dropdown with three actions:
- Variant. Generate one or more style and layout variations without a typed prompt, using a default variation instruction. Each variation is a new iteration node.
- Audit. Run the audit for this node and open the Audit panel (section 8).
- Chat. Open the floating chat popover anchored to the node (below).

### The chat popover flow

A Radix popover anchored to the selected node. It holds a single text input. On Enter:
1. Compute the next iteration number for this frame.
2. Immediately place a `SkeletonNode` on the canvas beside the origin, connected by an edge, so the user sees the duplicate forming right away.
3. POST `/__playground/generate` with the prompt, frame id, origin path, iteration number, and the active provider and model from settings.
4. The SSE hook updates the skeleton with streaming `progress` text.
5. On `file-ready`, dynamic import the returned path, swap the skeleton for a real iteration node rendering that module.
6. On `done`, mark generation complete. On `error`, show the message on the node and a toast.

Only one generation at a time. Disable Enter while a generation is in flight.

### Compare

No special mode. The origin node and each iteration node sit side by side on the canvas at the same display size, so they compare directly. Keep iteration nodes visually tagged with their iteration number and the model that produced them.

### Publish

A Publish control on an iteration node. On click, POST `/__playground/promote` with the iteration path and the origin path. The server writes the iteration over the source file and clears that frame's iterations. This is the only operation that changes a file in `src/components`. Everything before publish is scratch, which gives the guarantee that the real component is untouched until the user decides.

### SSE hook

```ts
// src/playground/app/hooks/useGenerationEvents.ts
import { useEffect } from 'react';
export function useGenerationEvents(handlers: {
  onProgress: (frameId: string, text: string) => void;
  onFileReady: (frameId: string, path: string) => void;
  onDone: (frameId: string) => void;
  onError: (frameId: string, message: string) => void;
}) {
  useEffect(() => {
    const es = new EventSource('/__playground/events');
    es.onmessage = (e) => {
      const d = JSON.parse(e.data);
      if (d.type === 'progress') handlers.onProgress(d.frameId, d.text);
      else if (d.type === 'file-ready') handlers.onFileReady(d.frameId, d.path);
      else if (d.type === 'done') handlers.onDone(d.frameId);
      else if (d.type === 'error') handlers.onError(d.frameId, d.message);
    };
    return () => es.close();
  }, []);
}
```

## 8. Audit (the differentiator)

Audit has two halves. The deterministic half is unique to this tool and must not be replaced by the agent. The qualitative half reuses the existing design review skill through the CLI.

`POST /__playground/audit`
Body: `{ "path": "src/components/Button.tsx" }`
Response:
```json
{
  "tokenFindings": [
    { "line": 12, "raw": "#3b82f6", "kind": "color", "suggestion": "--color-accent", "severity": "high" }
  ],
  "critique": "structured markdown from the agent"
}
```

### Deterministic token lint

Pure static parse. No agent. Steps:

1. Read the CSS file that holds the `@theme` block (default `src/index.css`). Parse custom properties inside `@theme { ... }`. Build allowed value maps grouped by prefix: `--color-*`, `--spacing-*`, `--radius-*`, `--font-*`, `--text-*`, and their resolved values.
2. Read the component file. Find hardcoded values that should be tokens:
   - Hex colors matching `/#[0-9a-fA-F]{3,8}\b/`.
   - `rgb(`, `rgba(`, `hsl(`, `hsla(` literals.
   - Tailwind arbitrary values inside class strings matching `/\[[^\]]+\]/`, for example `bg-[#fff]`, `p-[13px]`, `text-[15px]`.
   - Raw pixel values in inline `style` objects.
3. For each finding, if the raw value resolves to or is near a theme token value, set `suggestion` to that token. Nearest color match by CIE distance is enough; nearest spacing by numeric distance. If no close token, suggestion is null and severity is `medium`, else `high`.
4. Return findings with line numbers.

```ts
// sketch of the theme parser
function parseTheme(css: string): Record<string, string> {
  const block = css.match(/@theme\s*\{([\s\S]*?)\}/)?.[1] ?? '';
  const tokens: Record<string, string> = {};
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) tokens[m[1]] = m[2].trim();
  return tokens;
}
```

### Qualitative agent critique

Spawn the CLI with an audit prompt. If the design review skill is installed in the project, instruct the agent to run a design system integrity review on the file using that skill. Otherwise inline the review dimensions. Capture stdout as the critique markdown. Keep this half clearly separated from the deterministic findings in the panel so the user always knows which came from parsing and which from judgment.

The Audit panel shows token findings first as a table with line, value, suggested token, and severity, then the agent critique below it. Do not merge the two.

## 9. Prompts

Keep prompts as plain template functions in the server. The iteration prompt is the load bearing one.

Iteration prompt, sent on stdin:

```
You are editing a single React component for a design iteration.

Read the current component at: {originPath}

Produce a complete, standalone, self contained TypeScript React component that applies this change:
{userPrompt}

Rules:
- Write the full component. Do not write a diff or partial file.
- Keep the same default export shape and props so it renders in isolation.
- Use only Tailwind classes that map to the project theme tokens. Do not introduce hardcoded hex colors or arbitrary pixel values when a theme token exists.
- Do not add new dependencies.

Write the result to exactly this path, creating the folder if needed:
src/playground/iterations/{frameId}.iteration-{iterationNumber}.tsx

Write only that one file. Do not modify any other file.
```

Variant prompt is the iteration prompt with `{userPrompt}` replaced by a fixed instruction such as: produce a distinct layout and style variation that keeps the same content and purpose.

Audit critique prompt: instruct a read only review of `{path}` for spacing rhythm, visual hierarchy, token consistency, state coverage, and accessibility, returning concise findings as markdown. If the design review skill is present, tell the agent to use it and stay in the design system integrity lane.

## 10. Build phases

Build in this order. Each phase must be provably working before the next. Cut scope the moment anything over engineers.

Phase 1, render proof. Vite app with the plugin skeleton. `GET /__playground/components` returns the source list. Sidebar lists them. Drag one onto the canvas and it renders live by dynamic import. Select it, press Play, and it becomes interactive with working hover and click and correct pointer gating. This proves the two hardest unknowns, live rendering of real components and interactive gating, before anything else is built.

Phase 2, generation loop. `POST /__playground/generate` spawns the CLI and writes an iteration file. `fs.watch` plus SSE deliver progress and file ready. Chat popover, skeleton node, iteration node rendering beside the origin, compare by adjacency, and Publish through `/__playground/promote`. This is the core product.

Phase 3, audit. Deterministic token lint against the `@theme` block, agent critique through the CLI, the three dots Audit action, and the Audit panel with the two halves kept separate.

Phase 4, full canvas UX. Pan and zoom polish, multi select, delete, node labels showing iteration number and model, the Variant action producing multiple variations at once, and Model Settings for provider, model, and Claude Code options. Keyboard shortcuts for Play, Enter to iterate, and Escape to exit interactive.

Phase 5, packaging. Turn the playground into the distributable form, a template or an installable setup skill, following the freeze and fetch split. Foundational config freezes in the repo. Skills and dependencies fetch fresh on bootstrap so forks do not go stale. Do not pre create empty folders. The agent creates directories on demand.

## 11. Out of scope

Do not build any of these. They were considered and cut.

- Multiplayer, presence, cursors, comments.
- Tunneling or sharing the local canvas over a public URL.
- PDF handling and PDF nodes.
- Flow simulation or multi screen flow stitching.
- Telemetry.
- Agent driven project discovery. Component listing is a plain filesystem scan because this runs on the user's own project.
- A generated barrel index. Rendering is by dynamic import.

## 12. Acceptance criteria

Phase 1: a real source component renders on the canvas and is fully interactive when selected, with the canvas panning normally when it is not.

Phase 2: typing a change in the chat popover and pressing Enter produces a new iteration node beside the original within the CLI's generation time, both are comparable side by side, and Publish overwrites the source file while leaving it untouched until pressed.

Phase 3: Audit returns deterministic token violations with line numbers and suggested tokens parsed from the `@theme` block, plus a separate agent critique.

Phase 4: multiple variations, model switching, and the full keyboard and selection interactions all work.

Phase 5: the playground installs into a fresh project through the packaged form with no manual folder setup.