import { defineConfig } from 'vite';

// relative base so the built site works from any sub-path (GitHub Pages, a folder on a static host)
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 900 } });
