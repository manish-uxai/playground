import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { designPlayground } from './src/playground/server/plugin';
import { loadConfig } from './src/playground/server/paths';

const config = loadConfig();

export default defineConfig({
  plugins: [react(), tailwind(), designPlayground()],
  resolve: {
    alias: {
      [config.alias.token]: path.resolve(__dirname, config.alias.target),
    },
  },
});
