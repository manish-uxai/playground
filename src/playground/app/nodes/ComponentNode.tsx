import { useEffect, useState } from 'react';
import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { MoreHorizontal, Play, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { importComponent } from '@/playground/app/lib/import-component';
import { useIsInteractive, useInteractive } from '@/playground/app/stores/interactive-store';
import type { PlaygroundNodeData } from '@/playground/app/stores/canvas-store';
import { useCanvas } from '@/playground/app/stores/canvas-store';
import { useGeneration } from '@/playground/app/stores/generation-store';
import { useSettings } from '@/playground/app/stores/settings-store';
import { useAudit } from '@/playground/app/stores/audit-store';
import { VARIANT_PROMPT } from '@/playground/server/prompts';
import ChatPopover from '@/playground/app/panels/ChatPopover';

export default function ComponentNode({ id, data, selected }: NodeProps) {
  const nodeData = data as PlaygroundNodeData;
  const isInteractive = useIsInteractive(id);
  const setInteractive = useInteractive((s) => s.set);
  const [Component, setComponent] = useState<React.ComponentType | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const { getNextIterationNumber, addSkeletonNode, getOriginNodeForFrame } = useCanvas();
  const { inFlight, setInFlight, setSkeleton } = useGeneration();
  const settings = useSettings();
  const apiUrl = useSettings((s) => s.apiUrl);
  const openAudit = useAudit((s) => s.openAudit);

  useEffect(() => {
    if (!nodeData.componentPath) return;
    let cancelled = false;
    setLoadError(null);
    importComponent(nodeData.componentPath)
      .then((Comp) => {
        if (!cancelled) setComponent(() => Comp);
      })
      .catch((err: Error) => {
        if (!cancelled) setLoadError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [nodeData.componentPath]);

  useEffect(() => {
    if (!selected) {
      setInteractive(null);
      setChatOpen(false);
    }
  }, [selected, setInteractive]);

  const handlePlay = () => {
    setInteractive(id);
  };

  const handlePublish = async () => {
    const originPath = nodeData.originPath ?? nodeData.componentPath;
    try {
      const res = await fetch(apiUrl('promote'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          iterationPath: nodeData.componentPath,
          originPath,
          frameId: nodeData.frameId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.message ?? 'Publish failed');
        return;
      }
      toast.success('Published to source');
      useCanvas.getState().removeNodes(
        useCanvas
          .getState()
          .nodes.filter(
            (n) =>
              n.data.frameId === nodeData.frameId &&
              (n.data.kind === 'iteration' || n.data.kind === 'skeleton'),
          )
          .map((n) => n.id),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Publish failed');
    }
  };

  const runGeneration = async (prompt: string) => {
    const originNode = getOriginNodeForFrame(nodeData.frameId);
    const originPath = originNode?.data.componentPath ?? nodeData.componentPath;
    const iterationNumber = getNextIterationNumber(nodeData.frameId);
    const originPos = originNode?.position ?? { x: 0, y: 0 };
    const skeletonId = addSkeletonNode(
      nodeData.frameId,
      originPath,
      iterationNumber,
      { x: originPos.x + 420, y: originPos.y },
    );

    setSkeleton(nodeData.frameId, skeletonId);
    setInFlight(true, nodeData.frameId);
    try {
      const res = await fetch(apiUrl('generate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frameId: nodeData.frameId,
          originPath,
          iterationNumber,
          prompt,
          provider: settings.provider,
          model: settings.model,
          options: {
            effort: settings.effort,
            detailedStdout: settings.detailedStdout,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Generation failed');
        useCanvas.getState().removeNodes([skeletonId]);
        setInFlight(false);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Generation failed');
      useCanvas.getState().removeNodes([skeletonId]);
      setInFlight(false);
    }
  };

  const handleVariant = () => {
    void runGeneration(VARIANT_PROMPT);
  };

  const handleAudit = () => {
    const path = nodeData.componentPath;
    openAudit(path);
    void fetch(apiUrl('audit'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path,
        provider: settings.provider,
        model: settings.model,
      }),
    })
      .then((res) => res.json())
      .then((json) => {
        useAudit.getState().setResults(json.tokenFindings ?? [], json.critique ?? '');
      })
      .catch((err) => {
        useAudit.getState().setResults([], err instanceof Error ? err.message : 'Audit failed');
      });
  };

  const tag =
    nodeData.kind === 'iteration'
      ? `v${nodeData.iterationNumber}${nodeData.model ? ` · ${nodeData.model}` : ''}`
      : nodeData.kind === 'origin'
        ? 'origin'
        : '';

  return (
    <div
      className="relative rounded-lg border border-border bg-card shadow-sm"
      style={{ pointerEvents: selected || isInteractive ? 'auto' : 'none', minWidth: 320 }}
    >
      <Handle type="target" position={Position.Left} className="!bg-accent" />

      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-foreground">{nodeData.label}</span>
          {tag && <span className="text-[10px] text-muted-foreground">{tag}</span>}
        </div>
        {selected && (
          <div className="flex items-center gap-1">
            {!isInteractive && (
              <Button size="sm" variant="ghost" className="h-7 px-2" onClick={handlePlay}>
                <Play className="h-3.5 w-3.5" />
              </Button>
            )}
            {nodeData.kind === 'iteration' && (
              <Button size="sm" variant="ghost" className="h-7 px-2" onClick={handlePublish}>
                <Upload className="h-3.5 w-3.5" />
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0">
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={handleVariant} disabled={inFlight}>
                  Variant
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleAudit}>Audit</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setChatOpen(true)}>Chat</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      <div
        className={isInteractive ? 'nodrag nowheel nopan' : ''}
        style={{ position: 'relative' }}
      >
        {loadError ? (
          <div className="p-4 text-sm text-destructive">{loadError}</div>
        ) : Component ? (
          <Component />
        ) : (
          <div className="p-4 text-sm text-muted-foreground">Loading…</div>
        )}
        {!isInteractive && (
          <div
            className="absolute inset-0"
            style={{ cursor: 'grab' }}
            aria-hidden
          />
        )}
      </div>

      {selected && (
        <ChatPopover
          open={chatOpen}
          onOpenChange={setChatOpen}
          disabled={inFlight}
          onSubmit={(prompt) => void runGeneration(prompt)}
        />
      )}

      <Handle type="source" position={Position.Right} className="!bg-accent" />
    </div>
  );
}
