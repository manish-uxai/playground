import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getComponentsDir,
  loadConfig,
  PROJECT_ROOT,
  toKebabCase,
  toPascalCase,
} from './paths';

export interface ComponentEntry {
  id: string;
  name: string;
  path: string;
}

function hasDefaultExport(content: string): boolean {
  return /export\s+default\s/.test(content);
}

function isExcluded(fullPath: string, excludePaths: string[]): boolean {
  const normalized = fullPath.split(path.sep).join('/');
  return excludePaths.some((excluded) => {
    const normExcluded = excluded.split(path.sep).join('/');
    return normalized === normExcluded || normalized.startsWith(`${normExcluded}/`);
  });
}

function scanDir(
  dir: string,
  results: ComponentEntry[],
  excludePaths: string[],
): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (isExcluded(fullPath, excludePaths)) continue;
      scanDir(fullPath, results, excludePaths);
    } else if (entry.name.endsWith('.tsx')) {
      const content = fs.readFileSync(fullPath, 'utf-8');
      if (!hasDefaultExport(content)) continue;
      const relPath = path.relative(PROJECT_ROOT, fullPath).split(path.sep).join('/');
      const baseName = entry.name.replace(/\.tsx$/, '');
      const exportMatch = content.match(/export\s+default\s+function\s+(\w+)/);
      const name = exportMatch?.[1] ?? toPascalCase(baseName);
      results.push({
        id: toKebabCase(name),
        name,
        path: relPath,
      });
    }
  }
}

export function listComponents(): ComponentEntry[] {
  const config = loadConfig();
  const excludePaths = config.componentsExclude.map((p) =>
    path.join(PROJECT_ROOT, p),
  );
  const results: ComponentEntry[] = [];
  scanDir(getComponentsDir(), results, excludePaths);
  return results.sort((a, b) => a.name.localeCompare(b.name));
}

export function handleListComponents(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  if (req.method !== 'GET') {
    next();
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ components: listComponents() }));
}
