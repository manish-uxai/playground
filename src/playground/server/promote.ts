import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getIterationsDir, PROJECT_ROOT } from './paths';
import { readJsonBody } from './http';
import { removeFrameIterations, readManifest, writeManifest } from './manifest';

interface PromoteBody {
  iterationPath: string;
  originPath: string;
  frameId: string;
}

export function handlePromote(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  if (req.method !== 'POST') {
    next();
    return;
  }

  void (async () => {
    try {
      const body = await readJsonBody<PromoteBody>(req);
      const iterationFull = path.join(PROJECT_ROOT, body.iterationPath);
      const originFull = path.join(PROJECT_ROOT, body.originPath);

      if (!fs.existsSync(iterationFull)) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: false, message: 'Iteration file not found' }));
        return;
      }

      const content = fs.readFileSync(iterationFull, 'utf-8');
      fs.writeFileSync(originFull, content);
      removeFrameIterations(body.frameId, getIterationsDir());

      const manifest = readManifest();
      delete manifest.frames[body.frameId];
      writeManifest(manifest);

      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true }));
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          success: false,
          message: err instanceof Error ? err.message : 'Promote failed',
        }),
      );
    }
  })();
}
