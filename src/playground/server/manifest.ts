import fs from 'node:fs';
import path from 'node:path';
import { getManifestPath } from './paths';

export interface FrameManifest {
  originPath: string;
  position: { x: number; y: number };
}

export interface Manifest {
  frames: Record<string, FrameManifest>;
}

export function readManifest(): Manifest {
  const manifestPath = getManifestPath();
  if (!fs.existsSync(manifestPath)) {
    return { frames: {} };
  }
  try {
    return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Manifest;
  } catch {
    return { frames: {} };
  }
}

export function writeManifest(manifest: Manifest): void {
  const manifestPath = getManifestPath();
  const dir = path.dirname(manifestPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

export function upsertFrame(
  frameId: string,
  originPath: string,
  position: { x: number; y: number },
): void {
  const manifest = readManifest();
  manifest.frames[frameId] = { originPath, position };
  writeManifest(manifest);
}

export function removeFrameIterations(frameId: string, iterationsDir: string): void {
  if (!fs.existsSync(iterationsDir)) return;
  for (const file of fs.readdirSync(iterationsDir)) {
    if (file.startsWith(`${frameId}.iteration-`) && file.endsWith('.tsx')) {
      fs.unlinkSync(path.join(iterationsDir, file));
    }
  }
}
