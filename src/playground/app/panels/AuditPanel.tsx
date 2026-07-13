import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAudit } from '@/playground/app/stores/audit-store';

export default function AuditPanel() {
  const { open, loading, path, tokenFindings, critique, closeAudit } = useAudit();

  if (!open) return null;

  return (
    <div className="fixed right-4 top-4 z-50 flex h-[calc(100vh-2rem)] w-96 flex-col rounded-lg border border-border bg-card shadow-lg">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Audit</h2>
          {path && <p className="text-[10px] text-muted-foreground">{path}</p>}
        </div>
        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={closeAudit}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-auto p-4">
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Token findings
          </h3>
          {loading ? (
            <p className="text-sm text-muted-foreground">Running audit…</p>
          ) : tokenFindings.length === 0 ? (
            <p className="text-sm text-muted-foreground">No token violations found.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-1 pr-2">Line</th>
                  <th className="py-1 pr-2">Value</th>
                  <th className="py-1 pr-2">Token</th>
                  <th className="py-1">Sev</th>
                </tr>
              </thead>
              <tbody>
                {tokenFindings.map((f, i) => (
                  <tr key={i} className="border-b border-border/50">
                    <td className="py-1 pr-2">{f.line}</td>
                    <td className="py-1 pr-2 font-mono">{f.raw}</td>
                    <td className="py-1 pr-2">{f.suggestion ?? '—'}</td>
                    <td className="py-1">{f.severity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="mt-6">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Agent critique
          </h3>
          {loading ? (
            <p className="text-sm text-muted-foreground">Waiting for agent…</p>
          ) : (
            <div className="prose prose-sm max-w-none whitespace-pre-wrap text-sm text-foreground">
              {critique}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
