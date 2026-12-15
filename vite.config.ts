import { defineConfig } from 'vite';
import { audioIndexPlugin } from './vite.audio-index.mjs';
import { cinematicIds } from './vite.cinematics.mjs';
import { makeBuildId, versionPlugin } from './vite.version.mjs';

const BUILD_ID = makeBuildId();

export default defineConfig({
  // Relative base works both for local dev and for GitHub Pages (/superglen/).
  base: './',
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID), __CINEMATICS__: JSON.stringify(cinematicIds()) },
  plugins: [audioIndexPlugin(), versionPlugin(BUILD_ID)],
  server: { host: true },
  preview: { host: true },
  build: {
    // Safari 16 on iOS is the oldest browser we support. No top-level await is used.
    target: ['es2019', 'chrome63', 'safari13'],
    // rapier3d-compat inlines its WASM as base64 (~4.3 MB raw, ~1.7 MB gzip): isolated in its own cached vendor chunk.
    chunkSizeWarningLimit: 5000,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-rapier', test: /node_modules\/@dimforge\/rapier3d-compat/, priority: 30 },
            { name: 'vendor-three', test: /node_modules\/three/, priority: 25 },
            { name: 'quiz-data', test: /src\/data\/quiz\//, priority: 20 },
          ],
        },
      },
    },
  },
});
