import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // The engine is linked CommonJS, which Vite only converts when told to.
  optimizeDeps: { include: ['@smogon/calc'] },
  build: {
    chunkSizeWarningLimit: 1000,
    // Separate files, so a UI change does not make returning players download the data again.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'sets', test: /sets[\\/]gen9/ },
            { name: 'engine', test: /Dystoria-Damage-Calc[\\/]calc[\\/]/ },
            { name: 'vendor', test: /node_modules/ },
          ],
        },
      },
    },
  },
  server: { port: 5180, strictPort: true, fs: { allow: ['..'] } },
});
