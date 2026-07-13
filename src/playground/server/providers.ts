export type ProviderId = 'claude-code' | 'cursor';

export interface ProviderConfig {
  id: ProviderId;
  binary: string;
  buildArgs: (opts: {
    model?: string;
    effort?: string;
    detailedStdout?: boolean;
  }) => string[];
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

export const providers: Record<ProviderId, ProviderConfig> = {
  'claude-code': claudeCode,
  cursor,
};
