import { defineConfig } from 'vite';
import { devvit } from '@devvit/start/vite';

export default defineConfig({
  // stamps the per-viewer art cache, so each upload repaints once
  define: { __ART_BUILD__: JSON.stringify(Date.now().toString(36)) },
  plugins: [
    devvit({
      client: {
        build: {
          chunkSizeWarningLimit: 2000,
        },
      },
    }),
  ],
});
