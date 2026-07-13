import { useSettings } from '@/playground/app/stores/settings-store';
import type { ProviderId } from '@/playground/server/providers';

const MODELS: Record<ProviderId, string[]> = {
  'claude-code': ['claude-sonnet-4-6', 'claude-opus-4-6', 'claude-haiku-4-5'],
  cursor: ['claude-sonnet-4-6', 'gpt-4.1', 'o3'],
};

export default function ModelSettings() {
  const {
    provider,
    model,
    effort,
    detailedStdout,
    setProvider,
    setModel,
    setEffort,
    setDetailedStdout,
  } = useSettings();

  return (
    <div className="border-t border-border p-3">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Model settings
      </h3>
      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-xs">
          Provider
          <select
            className="rounded border border-border bg-background px-2 py-1 text-sm"
            value={provider}
            onChange={(e) => {
              const p = e.target.value as ProviderId;
              setProvider(p);
              setModel(MODELS[p][0]);
            }}
          >
            <option value="claude-code">Claude Code</option>
            <option value="cursor">Cursor</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          Model
          <select
            className="rounded border border-border bg-background px-2 py-1 text-sm"
            value={model}
            onChange={(e) => setModel(e.target.value)}
          >
            {MODELS[provider].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        {provider === 'claude-code' && (
          <>
            <label className="flex flex-col gap-1 text-xs">
              Effort
              <select
                className="rounded border border-border bg-background px-2 py-1 text-sm"
                value={effort}
                onChange={(e) => setEffort(e.target.value)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={detailedStdout}
                onChange={(e) => setDetailedStdout(e.target.checked)}
              />
              Stream JSON progress
            </label>
          </>
        )}
      </div>
    </div>
  );
}
