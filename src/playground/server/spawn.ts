import { spawn, type ChildProcess } from 'node:child_process';
import { providers, type ProviderId } from './providers';

export function spawnAgent(
  id: ProviderId,
  opts: Parameters<(typeof providers)[ProviderId]['buildArgs']>[0],
  cwd: string,
): ChildProcess {
  const p = providers[id];
  return spawn(p.binary, p.buildArgs(opts), {
    cwd,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env },
  });
}
