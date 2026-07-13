import type { ComponentType } from 'react';
import { useSettings } from '@/playground/app/stores/settings-store';

function resolveImportPath(componentPath: string): string {
  const config = useSettings.getState().config;
  let resolved = componentPath.replace(/^\/+/, '');
  if (config?.alias.token && resolved.startsWith(`${config.alias.token}/`)) {
    resolved = `${config.alias.target}/${resolved.slice(config.alias.token.length + 1)}`;
  }
  return resolved;
}

export async function importComponent(
  path: string,
): Promise<ComponentType<Record<string, unknown>>> {
  const resolved = resolveImportPath(path);
  const mod = await import(/* @vite-ignore */ '/' + resolved);
  return mod.default;
}
