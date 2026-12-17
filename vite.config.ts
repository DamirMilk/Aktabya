import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { releaseModels } from './scripts/release-models.mjs';

export default defineConfig({
  plugins: [react(), releaseModels()],
  build: { chunkSizeWarningLimit: 1200 },
});
