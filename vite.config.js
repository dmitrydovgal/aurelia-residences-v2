import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import v2DevTools from './scripts/v2-dev-tools.mjs';

const root = import.meta.dirname;

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react(), v2DevTools()],
  build: {
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      // two sites in one build: `/` is the film version, `/v2/` is the real-time 3D version
      input: { main: resolve(root, 'index.html'), v2: resolve(root, 'v2/index.html') },
    },
  },
});
