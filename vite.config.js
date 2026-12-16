import { defineConfig } from 'vite';
// Safari 15 is the first iPhone version with WebGL 2, so older syntax buys nothing.
export default defineConfig({ base: './', build: { target: ['es2021', 'safari15'], chunkSizeWarningLimit: 900 } });
