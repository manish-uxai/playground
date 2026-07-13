import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import Canvas from '@/playground/app/Canvas';
import Sidebar from '@/playground/app/Sidebar';
import AuditPanel from '@/playground/app/panels/AuditPanel';
import { useGenerationEvents } from '@/playground/app/hooks/useGenerationEvents';
import { useCanvas } from '@/playground/app/stores/canvas-store';
import { useGeneration } from '@/playground/app/stores/generation-store';
import { useSettings } from '@/playground/app/stores/settings-store';

export default function Playground() {
  const { replaceSkeletonWithIteration } = useCanvas();
  const { setInFlight, setProgress, setError, clearFrame, skeletonByFrame } = useGeneration();
  const settings = useSettings();
  const loadConfig = useSettings((s) => s.loadConfig);
  const configLoaded = useSettings((s) => s.configLoaded);
  const [configError, setConfigError] = useState<string | null>(null);

  useEffect(() => {
    void loadConfig().catch((err: Error) => {
      setConfigError(err.message);
    });
  }, [loadConfig]);

  const findSkeletonForFrame = (frameId: string) => {
    const fromStore = skeletonByFrame[frameId];
    if (fromStore) return fromStore;
    const skeleton = useCanvas
      .getState()
      .nodes.find((n) => n.data.frameId === frameId && n.data.kind === 'skeleton');
    return skeleton?.id;
  };

  useGenerationEvents({
    onProgress: (frameId, text) => {
      setProgress(frameId, text);
    },
    onFileReady: (frameId, path) => {
      const skeletonId = findSkeletonForFrame(frameId);
      if (!skeletonId) return;
      const skeleton = useCanvas.getState().nodes.find((n) => n.id === skeletonId);
      const iterationNumber = skeleton?.data.iterationNumber ?? 1;
      replaceSkeletonWithIteration(skeletonId, path, iterationNumber, settings.model);
    },
    onDone: (frameId) => {
      setInFlight(false);
      clearFrame(frameId);
      toast.success('Generation complete');
    },
    onError: (frameId, message) => {
      setInFlight(false);
      setError(frameId, message);
      toast.error(message);
      const skeletonId = findSkeletonForFrame(frameId);
      if (skeletonId) {
        useCanvas.getState().removeNodes([skeletonId]);
      }
    },
  });

  if (configError) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8 text-sm text-destructive">
        Failed to load playground config: {configError}
      </div>
    );
  }

  if (!configLoaded) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8 text-sm text-muted-foreground">
        Loading playground…
      </div>
    );
  }

  return (
    <div className="flex h-full w-full">
      <Sidebar />
      <main className="relative flex-1">
        <Canvas />
      </main>
      <AuditPanel />
    </div>
  );
}
