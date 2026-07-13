import { useEffect, useState } from 'react';
import { GripVertical } from 'lucide-react';
import ModelSettings from '@/playground/app/panels/ModelSettings';
import { useSettings } from '@/playground/app/stores/settings-store';

interface ComponentEntry {
  id: string;
  name: string;
  path: string;
}

export default function Sidebar() {
  const [components, setComponents] = useState<ComponentEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const configLoaded = useSettings((s) => s.configLoaded);
  const apiUrl = useSettings((s) => s.apiUrl);

  useEffect(() => {
    if (!configLoaded) return;
    fetch(apiUrl('components'))
      .then((res) => res.json())
      .then((json) => {
        setComponents(json.components ?? []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load components');
        setLoading(false);
      });
  }, [configLoaded, apiUrl]);

  const onDragStart = (e: React.DragEvent, component: ComponentEntry) => {
    e.dataTransfer.setData(
      'application/playground-component',
      JSON.stringify({ path: component.path, name: component.name }),
    );
    e.dataTransfer.effectAllowed = 'move';
  };

  return (
    <aside className="flex h-full w-64 flex-col border-r border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <h1 className="text-sm font-semibold">Design Playground</h1>
        <p className="text-[10px] text-muted-foreground">Drag components onto the canvas</p>
      </div>

      <div className="flex-1 overflow-auto p-2">
        {loading && <p className="px-2 text-xs text-muted-foreground">Loading…</p>}
        {error && <p className="px-2 text-xs text-destructive">{error}</p>}
        {!loading &&
          !error &&
          components.map((c) => (
            <div
              key={c.id}
              draggable
              onDragStart={(e) => onDragStart(e, c)}
              className="mb-1 flex cursor-grab items-center gap-2 rounded-md border border-transparent px-2 py-2 text-sm hover:border-border hover:bg-muted active:cursor-grabbing"
            >
              <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
              <div className="flex flex-col">
                <span className="font-medium">{c.name}</span>
                <span className="text-[10px] text-muted-foreground">{c.path}</span>
              </div>
            </div>
          ))}
      </div>

      <ModelSettings />
    </aside>
  );
}
