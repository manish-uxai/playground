import { create } from 'zustand';
import type { Edge, Node } from '@xyflow/react';

export type NodeKind = 'origin' | 'iteration' | 'skeleton';

export interface PlaygroundNodeData {
  kind: NodeKind;
  frameId: string;
  componentPath: string;
  originPath?: string;
  iterationNumber?: number;
  model?: string;
  label?: string;
  [key: string]: unknown;
}

export interface CanvasState {
  nodes: Node<PlaygroundNodeData>[];
  edges: Edge[];
  frameCounter: number;
  selectedNodeIds: string[];
  setNodes: (nodes: Node<PlaygroundNodeData>[]) => void;
  setEdges: (edges: Edge[]) => void;
  onNodesChange: (changes: Parameters<CanvasState['setNodes']>[0]) => void;
  addOriginNode: (componentPath: string, name: string, position: { x: number; y: number }) => string;
  addSkeletonNode: (frameId: string, originPath: string, iterationNumber: number, position: { x: number; y: number }) => string;
  replaceSkeletonWithIteration: (
    skeletonId: string,
    componentPath: string,
    iterationNumber: number,
    model: string,
  ) => void;
  removeNodes: (ids: string[]) => void;
  setSelectedNodeIds: (ids: string[]) => void;
  getNextFrameId: () => string;
  getNextIterationNumber: (frameId: string) => number;
  getOriginNodeForFrame: (frameId: string) => Node<PlaygroundNodeData> | undefined;
}

let nextFrame = 1;

export const useCanvas = create<CanvasState>((set, get) => ({
  nodes: [],
  edges: [],
  frameCounter: 0,
  selectedNodeIds: [],

  setNodes: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges }),

  onNodesChange: () => {
    // handled by React Flow directly via useNodesState in Canvas
  },

  getNextFrameId: () => {
    const id = `frame-${nextFrame++}`;
    set((s) => ({ frameCounter: s.frameCounter + 1 }));
    return id;
  },

  getNextIterationNumber: (frameId) => {
    const iterations = get().nodes.filter(
      (n) =>
        n.data.frameId === frameId &&
        (n.data.kind === 'iteration' || n.data.kind === 'skeleton') &&
        n.data.iterationNumber,
    );
    const max = iterations.reduce((m, n) => Math.max(m, n.data.iterationNumber ?? 0), 0);
    return max + 1;
  },

  getOriginNodeForFrame: (frameId) =>
    get().nodes.find((n) => n.data.frameId === frameId && n.data.kind === 'origin'),

  addOriginNode: (componentPath, name, position) => {
    const frameId = get().getNextFrameId();
    const nodeId = `node-${frameId}`;
    const node: Node<PlaygroundNodeData> = {
      id: nodeId,
      type: 'component',
      position,
      data: {
        kind: 'origin',
        frameId,
        componentPath,
        originPath: componentPath,
        label: name,
      },
    };
    set((s) => ({ nodes: [...s.nodes, node] }));
    return nodeId;
  },

  addSkeletonNode: (frameId, originPath, iterationNumber, position) => {
    const nodeId = `skeleton-${frameId}-${iterationNumber}`;
    const node: Node<PlaygroundNodeData> = {
      id: nodeId,
      type: 'skeleton',
      position,
      data: {
        kind: 'skeleton',
        frameId,
        componentPath: '',
        originPath,
        iterationNumber,
        label: `Iteration ${iterationNumber}`,
      },
    };
    const originNode = get().getOriginNodeForFrame(frameId);
    const edges: Edge[] = originNode
      ? [
          {
            id: `edge-${originNode.id}-${nodeId}`,
            source: originNode.id,
            target: nodeId,
            animated: true,
          },
        ]
      : [];
    set((s) => ({
      nodes: [...s.nodes, node],
      edges: [...s.edges, ...edges],
    }));
    return nodeId;
  },

  replaceSkeletonWithIteration: (skeletonId, componentPath, iterationNumber, model) => {
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === skeletonId
          ? {
              ...n,
              type: 'component',
              data: {
                ...n.data,
                kind: 'iteration',
                componentPath,
                iterationNumber,
                model,
                label: `Iteration ${iterationNumber}`,
              },
            }
          : n,
      ),
    }));
  },

  removeNodes: (ids) => {
    set((s) => ({
      nodes: s.nodes.filter((n) => !ids.includes(n.id)),
      edges: s.edges.filter((e) => !ids.includes(e.source) && !ids.includes(e.target)),
      selectedNodeIds: s.selectedNodeIds.filter((id) => !ids.includes(id)),
    }));
  },

  setSelectedNodeIds: (ids) => set({ selectedNodeIds: ids }),
}));
