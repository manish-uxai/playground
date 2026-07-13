import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PLAYGROUND_CONFIG_DEFAULTS,
  type PlaygroundConfig,
} from '../shared/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export type { PlaygroundConfig };

export const PROJECT_ROOT = path.resolve(__dirname, '../../..');

let cached: PlaygroundConfig | null = null;
let watcherStarted = false;

function configFilePath(root: string): string {
  return path.join(root, 'src/playground/playground.config.json');
}

function mergeConfig(user: Partial<PlaygroundConfig>): PlaygroundConfig {
  return {
    ...PLAYGROUND_CONFIG_DEFAULTS,
    ...user,
    alias: { ...PLAYGROUND_CONFIG_DEFAULTS.alias, ...user.alias },
  };
}

function startConfigWatcher(file: string): void {
  if (watcherStarted) return;
  watcherStarted = true;
  if (!fs.existsSync(file)) return;
  fs.watch(file, () => {
    cached = null;
  });
}

export function loadConfig(root = PROJECT_ROOT): PlaygroundConfig {
  if (cached) return cached;
  const file = configFilePath(root);
  const user = fs.existsSync(file)
    ? (JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<PlaygroundConfig>)
    : {};
  cached = mergeConfig(user);
  startConfigWatcher(file);
  return cached;
}

export function invalidateConfigCache(): void {
  cached = null;
}

export function getComponentsDir(root = PROJECT_ROOT): string {
  return path.join(root, loadConfig(root).componentsDir);
}

export function getIterationsDir(root = PROJECT_ROOT): string {
  return path.join(root, loadConfig(root).iterationsDir);
}

export function getThemeCssPath(root = PROJECT_ROOT): string {
  return path.join(root, loadConfig(root).themeCssPath);
}

export function getManifestPath(root = PROJECT_ROOT): string {
  return path.join(getIterationsDir(root), 'manifest.json');
}

export function toKebabCase(name: string): string {
  return name
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase();
}

export function toPascalCase(name: string): string {
  return name
    .replace(/[-_\s]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''))
    .replace(/^(.)/, (c) => c.toUpperCase());
}

export function iterationFileName(frameId: string, iterationNumber: number): string {
  return `${frameId}.iteration-${iterationNumber}.tsx`;
}

export function iterationPath(frameId: string, iterationNumber: number, root = PROJECT_ROOT): string {
  const dir = loadConfig(root).iterationsDir.replace(/\\/g, '/');
  return `${dir}/${iterationFileName(frameId, iterationNumber)}`;
}

export const ITERATION_FILE_REGEX = /^frame-(\d+)\.iteration-(\d+)\.tsx$/;
