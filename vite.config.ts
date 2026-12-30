import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Use relative base so builds work cleanly on GitHub Pages subpaths as well as locally
export default defineConfig({
  base: './',
  plugins: [react()],
});
