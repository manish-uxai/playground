import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import type { PlaygroundNodeData } from '@/playground/app/stores/canvas-store';
import { useGeneration } from '@/playground/app/stores/generation-store';

export default function SkeletonNode({ data }: NodeProps) {
  const nodeData = data as PlaygroundNodeData;
  const progress = useGeneration((s) => s.progress[nodeData.frameId]);

  return (
    <div className="w-80 rounded-lg border border-dashed border-accent bg-muted/50 p-4 shadow-sm">
      <Handle type="target" position={Position.Left} className="!bg-accent" />
      <div className="text-sm font-medium text-foreground">
        Generating iteration {nodeData.iterationNumber}…
      </div>
      {progress && (
        <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap text-[10px] text-muted-foreground">
          {progress.slice(-500)}
        </pre>
      )}
      <Handle type="source" position={Position.Right} className="!bg-accent" />
    </div>
  );
}
