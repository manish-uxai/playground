import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getThemeCssPath, PROJECT_ROOT } from './paths';
import { readJsonBody } from './http';
import { buildAuditPrompt } from './prompts';
import { lintComponentTokens } from './token-lint';
import { spawnAgent } from './spawn';
import type { ProviderId } from './providers';

interface AuditBody {
  path: string;
  provider?: ProviderId;
  model?: string;
}

function hasDesignReviewSkill(): boolean {
  const candidates = [
    path.join(PROJECT_ROOT, '.agents/skills/design-review/SKILL.md'),
    path.join(PROJECT_ROOT, '.cursor/skills/design-review/SKILL.md'),
    path.join(process.env.HOME ?? '', '.agents/skills/design-review/SKILL.md'),
    path.join(process.env.HOME ?? '', '.cursor/skills/design-review/SKILL.md'),
  ];
  return candidates.some((p) => fs.existsSync(p));
}

function runAgentCritique(
  filePath: string,
  provider: ProviderId,
  model?: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const prompt = buildAuditPrompt(filePath, hasDesignReviewSkill());
    const child = spawnAgent(provider, { model, detailedStdout: false }, PROJECT_ROOT);
    let output = '';

    child.stdout?.on('data', (data: Buffer) => {
      output += data.toString();
    });
    child.stderr?.on('data', (data: Buffer) => {
      output += data.toString();
    });

    child.stdin?.write(prompt);
    child.stdin?.end();

    child.on('close', (code) => {
      if (code === 0) resolve(output.trim() || 'No critique returned.');
      else reject(new Error(`Audit agent exited with code ${code ?? 'unknown'}`));
    });

    child.on('error', reject);
  });
}

export function handleAudit(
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
      const body = await readJsonBody<AuditBody>(req);
      const fullPath = path.join(PROJECT_ROOT, body.path);

      if (!fs.existsSync(fullPath)) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: false, message: 'Component file not found' }));
        return;
      }

      const componentSource = fs.readFileSync(fullPath, 'utf-8');
      const themeCssPath = getThemeCssPath();
      const themeCss = fs.existsSync(themeCssPath)
        ? fs.readFileSync(themeCssPath, 'utf-8')
        : '';
      const tokenFindings = lintComponentTokens(componentSource, themeCss);

      let critique = '';
      try {
        critique = await runAgentCritique(
          body.path,
          body.provider ?? 'claude-code',
          body.model,
        );
      } catch (err) {
        critique = `Agent critique unavailable: ${err instanceof Error ? err.message : 'unknown error'}`;
      }

      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ tokenFindings, critique }));
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          success: false,
          message: err instanceof Error ? err.message : 'Audit failed',
        }),
      );
    }
  })();
}
