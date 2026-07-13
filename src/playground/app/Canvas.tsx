import { useCallback, useEffect, useRef } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type OnSelectionChangeParams,
  SelectionMode,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import ComponentNode from '@/playground/app/nodes/ComponentNode';
import SkeletonNode from '@/playground/app/nodes/SkeletonNode';
import { useCanvas } from '@/playground/app/stores/canvas-store';
import { useInteractive } from '@/playground/app/stores/interactive-store';

const nodeTypes = {
  component: ComponentNode,
  skeleton: SkeletonNode,
};

function CanvasInner() {
  const storeNodes = useCanvas((s) => s.nodes);
  const storeEdges = useCanvas((s) => s.edges);
  const setStoreNodes = useCanvas((s) => s.setNodes);
  const setStoreEdges = useCanvas((s) => s.setEdges);
  const removeNodes = useCanvas((s) => s.removeNodes);
  const setSelectedNodeIds = useCanvas((s) => s.setSelectedNodeIds);
  const addOriginNode = useCanvas((s) => s.addOriginNode);
  const interactiveId = useInteractive((s) => s.id);
  const setInteractive = useInteractive((s) => s.set);

  const [nodes, setNodes, onNodesChange] = useNodesState(storeNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(storeEdges);
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition } = useReactFlow();

  useEffect(() => {
    setNodes(storeNodes);
  }, [storeNodes, setNodes]);

  useEffect(() => {
    setEdges(storeEdges);
  }, [storeEdges, setEdges]);

  useEffect(() => {
    setStoreNodes(nodes);
  }, [nodes, setStoreNodes]);

  useEffect(() => {
    setStoreEdges(edges);
  }, [edges, setStoreEdges]);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const raw = e.dataTransfer.getData('application/playground-component');
      if (!raw) return;
      const { path, name } = JSON.parse(raw) as { path: string; name: string };
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      addOriginNode(path, name, position);
    },
    [addOriginNode, screenToFlowPosition],
  );

  const onSelectionChange = useCallback(
    ({ nodes: selected }: OnSelectionChangeParams) => {
      setSelectedNodeIds(selected.map((n) => n.id));
      if (selected.length !== 1) {
        setInteractive(null);
      }
    },
    [setSelectedNodeIds, setInteractive],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInteractive(null);
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !interactiveId) {
        const selected = useCanvas.getState().selectedNodeIds;
        if (selected.length > 0) {
          e.preventDefault();
          removeNodes(selected);
        }
      }
      if (e.key === 'p' && !e.metaKey && !e.ctrlKey) {
        const selected = useCanvas.getState().selectedNodeIds;
        if (selected.length === 1) {
          setInteractive(selected[0]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [interactiveId, removeNodes, setInteractive]);

  const panOnDrag = !interactiveId;

  return (
    <div ref={reactFlowWrapper} className="h-full w-full" onDragOver={onDragOver} onDrop={onDrop}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        onSelectionChange={onSelectionChange}
        fitView
        panOnDrag={panOnDrag ? [1, 2] : false}
        panOnScroll
        selectionOnDrag
        selectionMode={SelectionMode.Partial}
        multiSelectionKeyCode="Shift"
        deleteKeyCode={null}
        zoomOnScroll={!interactiveId}
        nodesDraggable={!interactiveId}
        className="bg-muted/30"
      >
        <Background gap={16} size={1} />
        <Controls />
        <MiniMap zoomable pannable />
      </ReactFlow>
    </div>
  );
}

export default function Canvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}
