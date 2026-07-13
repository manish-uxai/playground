export type ProviderId = 'claude-code' | 'cursor';

export interface PlaygroundConfig {
  componentsDir: string;
  componentsExclude: string[];
  themeCssPath: string;
  iterationsDir: string;
  alias: { token: string; target: string };
  mountPath: string;
}

export const PLAYGROUND_CONFIG_DEFAULTS: PlaygroundConfig = {
  componentsDir: 'src/components',
  componentsExclude: ['src/components/ui'],
  themeCssPath: 'src/index.css',
  iterationsDir: 'src/playground/iterations',
  alias: { token: '@', target: 'src' },
  mountPath: '/__playground',
};
