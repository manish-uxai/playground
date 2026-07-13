import fs from 'node:fs';
import path from 'node:path';
import type { ChildProcess } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { emitEvent, playgroundEvents } from './events';
import { readJsonBody } from './http';
import { buildIterationPrompt } from './prompts';
import {
  getIterationsDir,
  ITERATION_FILE_REGEX,
  iterationFileName,
  iterationPath,
  loadConfig,
  PROJECT_ROOT,
} from './paths';
import { spawnAgent } from './spawn';
import type { ProviderId } from './providers';

interface GenerateBody {
  frameId: string;
  originPath: string;
  iterationNumber: number;
  prompt: string;
  provider: ProviderId;
  model?: string;
  options?: {
    effort?: string;
    detailedStdout?: boolean;
  };
}

let activeChild: ChildProcess | null = null;
let activeFrameId: string | null = null;
let watcher: fs.FSWatcher | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let expectedFile: string | null = null;

function ensureIterationsDir(): void {
  const iterationsDir = getIterationsDir();
  if (!fs.existsSync(iterationsDir)) {
    fs.mkdirSync(iterationsDir, { recursive: true });
  }
}

function setupWatcher(frameId: string, fileName: string): void {
  const iterationsDir = getIterationsDir();
  ensureIterationsDir();
  expectedFile = fileName;

  if (watcher) {
    watcher.close();
    watcher = null;
  }

  watcher = fs.watch(iterationsDir, (_eventType, filename) => {
    if (!filename || !expectedFile) return;
    const base = path.basename(filename.toString());
    if (base !== expectedFile) return;
    if (!ITERATION_FILE_REGEX.test(base)) return;

    const fullPath = path.join(iterationsDir, base);
    if (!fs.existsSync(fullPath)) return;

    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const relPath = `${loadConfig().iterationsDir.replace(/\\/g, '/')}/${base}`;
      emitEvent({ type: 'file-ready', frameId, path: relPath });
    }, 300);
  });
}

function parseStreamJsonLine(line: string, frameId: string, accumulated: { text: string }): void {
  try {
    const obj = JSON.parse(line) as {
      type?: string;
      event?: {
        type?: string;
        delta?: { type?: string; text?: string };
      };
    };
    if (
      obj.type === 'stream_event' &&
      obj.event?.type === 'content_block_delta' &&
      obj.event.delta?.type === 'text_delta' &&
      obj.event.delta.text
    ) {
      accumulated.text += obj.event.delta.text;
      emitEvent({ type: 'progress', frameId, text: accumulated.text });
    }
  } catch {
    // ignore non-json lines
  }
}

function attachChildHandlers(
  child: ChildProcess,
  frameId: string,
  detailedStdout: boolean,
): void {
  const accumulated = { text: '' };
  let stdoutBuffer = '';

  child.stdout?.on('data', (data: Buffer) => {
    const chunk = data.toString();
    if (detailedStdout) {
      stdoutBuffer += chunk;
      const lines = stdoutBuffer.split('\n');
      stdoutBuffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line.trim()) parseStreamJsonLine(line, frameId, accumulated);
      }
    } else {
      accumulated.text += chunk;
      emitEvent({ type: 'progress', frameId, text: accumulated.text });
    }
  });

  child.stderr?.on('data', (data: Buffer) => {
    const text = data.toString();
    if (text.trim()) {
      emitEvent({ type: 'progress', frameId, text: accumulated.text + '\n' + text });
    }
  });

  child.on('close', (code) => {
    if (activeChild === child) {
      activeChild = null;
      activeFrameId = null;
      expectedFile = null;
      if (watcher) {
        watcher.close();
        watcher = null;
      }
    }
    if (code === 0) {
      emitEvent({ type: 'done', frameId });
    } else {
      emitEvent({
        type: 'error',
        frameId,
        message: `Agent exited with code ${code ?? 'unknown'}`,
      });
    }
  });

  child.on('error', (err) => {
    emitEvent({ type: 'error', frameId, message: err.message });
    activeChild = null;
    activeFrameId = null;
  });
}

export function handleGenerate(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  if (req.method !== 'POST') {
    next();
    return;
  }

  void (async () => {
    if (activeChild) {
      res.statusCode = 409;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: false, message: 'Generation already in progress' }));
      return;
    }

    try {
      const body = await readJsonBody<GenerateBody>(req);
      const config = loadConfig();
      const fileName = iterationFileName(body.frameId, body.iterationNumber);
      const prompt = buildIterationPrompt({
        originPath: body.originPath,
        userPrompt: body.prompt,
        frameId: body.frameId,
        iterationNumber: body.iterationNumber,
        iterationsDir: config.iterationsDir,
      });

      setupWatcher(body.frameId, fileName);

      const detailedStdout = body.options?.detailedStdout ?? body.provider === 'claude-code';
      const child = spawnAgent(
        body.provider,
        {
          model: body.model,
          effort: body.options?.effort,
          detailedStdout,
        },
        PROJECT_ROOT,
      );

      activeChild = child;
      activeFrameId = body.frameId;
      attachChildHandlers(child, body.frameId, detailedStdout);

      child.stdin?.write(prompt);
      child.stdin?.end();

      const generationId = `${body.frameId}-${Date.now()}`;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, generationId, iterationPath: iterationPath(body.frameId, body.iterationNumber) }));
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          success: false,
          message: err instanceof Error ? err.message : 'Generate failed',
        }),
      );
    }
  })();
}

export function handleEvents(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  if (req.method !== 'GET') {
    next();
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const onEvent = (event: Parameters<typeof emitEvent>[0]) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  playgroundEvents.on('event', onEvent);

  req.on('close', () => {
    playgroundEvents.off('event', onEvent);
  });
}

export function handleCancel(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  if (req.method !== 'POST') {
    next();
    return;
  }

  if (activeChild) {
    const child = activeChild;
    child.kill('SIGTERM');
    setTimeout(() => {
      if (child.exitCode === null) {
        child.kill('SIGKILL');
      }
    }, 2000);
    activeChild = null;
    activeFrameId = null;
  }

  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ success: true }));
}

export function isGenerating(): boolean {
  return activeChild !== null;
}

export function getActiveFrameId(): string | null {
  return activeFrameId;
}
