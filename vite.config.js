import { defineConfig } from 'vite';

// Interface compilée dans dist/ puis servie par server.js.
// En développement : `npm run dev` (proxy /api vers le serveur local).
export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:4317',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome111',
    sourcemap: false,
  },
});
