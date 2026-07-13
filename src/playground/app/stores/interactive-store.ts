import { create } from 'zustand';

interface InteractiveState {
  id: string | null;
  set: (id: string | null) => void;
}

export const useInteractive = create<InteractiveState>((set) => ({
  id: null,
  set: (id) => set({ id }),
}));

export const useIsInteractive = (nodeId?: string) =>
  useInteractive((s) => !!nodeId && s.id === nodeId);
