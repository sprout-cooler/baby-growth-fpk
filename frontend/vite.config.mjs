import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const GATEWAY_PREFIX = '/app/baby-growth';

export default defineConfig({
  base: GATEWAY_PREFIX + '/',
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      [GATEWAY_PREFIX]: {
        target: 'http://localhost:5001',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1024,
  },
});
