import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

// Served from https://<user>.github.io/democracy-is-delicious/
export default defineConfig({
  root: 'src/client',
  base: '/democracy-is-delicious/',
  publicDir: new URL('./public', import.meta.url).pathname,
  plugins: [react(), tailwind()],
  server: { host: '0.0.0.0', port: 5173 },
  build: { outDir: '../../dist', emptyOutDir: true },
});
