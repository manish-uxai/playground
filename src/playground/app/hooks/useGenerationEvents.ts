import { useEffect } from 'react';
import { useSettings } from '@/playground/app/stores/settings-store';

export function useGenerationEvents(handlers: {
  onProgress: (frameId: string, text: string) => void;
  onFileReady: (frameId: string, path: string) => void;
  onDone: (frameId: string) => void;
  onError: (frameId: string, message: string) => void;
}) {
  const configLoaded = useSettings((s) => s.configLoaded);
  const apiUrl = useSettings((s) => s.apiUrl);

  useEffect(() => {
    if (!configLoaded) return;
    const es = new EventSource(apiUrl('events'));
    es.onmessage = (e) => {
      const d = JSON.parse(e.data) as {
        type: string;
        frameId: string;
        text?: string;
        path?: string;
        message?: string;
      };
      if (d.type === 'progress' && d.text) handlers.onProgress(d.frameId, d.text);
      else if (d.type === 'file-ready' && d.path) handlers.onFileReady(d.frameId, d.path);
      else if (d.type === 'done') handlers.onDone(d.frameId);
      else if (d.type === 'error' && d.message) handlers.onError(d.frameId, d.message);
    };
    return () => es.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configLoaded, apiUrl]);
}
