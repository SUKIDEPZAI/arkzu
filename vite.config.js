import { defineConfig } from 'vite';

// `host: true` exposes the dev server on the LAN so an Android phone on the
// same Wi-Fi can open http://<pc-ip>:5173 for touch-control testing.
export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // Keep the (large, rarely-changing) engine library in its own chunk
        // so game-code updates do not invalidate its cache.
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          return undefined;
        },
      },
    },
  },
});
