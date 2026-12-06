import { defineConfig } from 'vite';

// base './' để chạy được dưới mọi tên repo trên GitHub Pages (https://user.github.io/<repo>/).
export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
});
