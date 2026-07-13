import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { handleListComponents } from './components';
import { handleGenerate, handleEvents, handleCancel } from './generate';
import { handlePromote } from './promote';
import { handleAudit } from './audit';
import { loadConfig } from './paths';

function handleConfig(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  if (req.method !== 'GET') {
    next();
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(loadConfig()));
}

export function designPlayground(): Plugin {
  const { mountPath } = loadConfig();
  const base = mountPath.replace(/\/$/, '');

  return {
    name: 'design-playground',
    configureServer(server) {
      server.middlewares.use(`${base}/config`, handleConfig);
      server.middlewares.use(`${base}/components`, handleListComponents);
      server.middlewares.use(`${base}/generate`, handleGenerate);
      server.middlewares.use(`${base}/events`, handleEvents);
      server.middlewares.use(`${base}/cancel`, handleCancel);
      server.middlewares.use(`${base}/promote`, handlePromote);
      server.middlewares.use(`${base}/audit`, handleAudit);
    },
  };
}
