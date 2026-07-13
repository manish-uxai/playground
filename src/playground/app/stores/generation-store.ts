import { create } from 'zustand';

export interface GenerationState {
  inFlight: boolean;
  activeFrameId: string | null;
  skeletonByFrame: Record<string, string>;
  progress: Record<string, string>;
  error: Record<string, string>;
  setInFlight: (v: boolean, frameId?: string | null) => void;
  setSkeleton: (frameId: string, skeletonId: string) => void;
  setProgress: (frameId: string, text: string) => void;
  setError: (frameId: string, message: string) => void;
  clearFrame: (frameId: string) => void;
}

export const useGeneration = create<GenerationState>((set) => ({
  inFlight: false,
  activeFrameId: null,
  skeletonByFrame: {},
  progress: {},
  error: {},
  setInFlight: (inFlight, frameId = null) =>
    set({ inFlight, activeFrameId: inFlight ? frameId : null }),
  setSkeleton: (frameId, skeletonId) =>
    set((s) => ({ skeletonByFrame: { ...s.skeletonByFrame, [frameId]: skeletonId } })),
  setProgress: (frameId, text) =>
    set((s) => ({ progress: { ...s.progress, [frameId]: text } })),
  setError: (frameId, message) =>
    set((s) => ({ error: { ...s.error, [frameId]: message } })),
  clearFrame: (frameId) =>
    set((s) => {
      const { [frameId]: _p, ...progress } = s.progress;
      const { [frameId]: _e, ...error } = s.error;
      const { [frameId]: _s, ...skeletonByFrame } = s.skeletonByFrame;
      return { progress, error, skeletonByFrame };
    }),
}));
