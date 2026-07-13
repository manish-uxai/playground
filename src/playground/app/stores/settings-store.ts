import { create } from 'zustand';
import {
  PLAYGROUND_CONFIG_DEFAULTS,
  type PlaygroundConfig,
  type ProviderId,
} from '@/playground/shared/types';

export interface SettingsState {
  provider: ProviderId;
  model: string;
  effort: string;
  detailedStdout: boolean;
  config: PlaygroundConfig | null;
  configLoaded: boolean;
  setProvider: (provider: ProviderId) => void;
  setModel: (model: string) => void;
  setEffort: (effort: string) => void;
  setDetailedStdout: (v: boolean) => void;
  setConfig: (config: PlaygroundConfig) => void;
  loadConfig: () => Promise<void>;
  apiUrl: (endpoint: string) => string;
}

export const useSettings = create<SettingsState>((set, get) => ({
  provider: 'claude-code',
  model: 'claude-sonnet-4-6',
  effort: 'high',
  detailedStdout: true,
  config: null,
  configLoaded: false,
  setProvider: (provider) => set({ provider }),
  setModel: (model) => set({ model }),
  setEffort: (effort) => set({ effort }),
  setDetailedStdout: (detailedStdout) => set({ detailedStdout }),
  setConfig: (config) => set({ config, configLoaded: true }),
  loadConfig: async () => {
    const bootstrapMount = PLAYGROUND_CONFIG_DEFAULTS.mountPath;
    const res = await fetch(`${bootstrapMount}/config`);
    if (!res.ok) {
      throw new Error(`Failed to load playground config (${res.status})`);
    }
    const config = (await res.json()) as PlaygroundConfig;
    set({ config, configLoaded: true });
  },
  apiUrl: (endpoint) => {
    const mount = get().config?.mountPath ?? PLAYGROUND_CONFIG_DEFAULTS.mountPath;
    const base = mount.replace(/\/$/, '');
    const path = endpoint.replace(/^\//, '');
    return `${base}/${path}`;
  },
}));
