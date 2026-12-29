import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: { host: true, port: 5173 },
  build: {
    target: 'es2022',
    // The game was one 6.5 MB chunk, so every deploy invalidated the whole
    // download. Split the stable vendor code (Three.js, Rapier physics,
    // post-processing) into its own chunks: they cache across deploys and
    // download in parallel with the game code.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'rapier', test: /node_modules\/@dimforge\/rapier3d-compat/ },
            { name: 'three', test: /node_modules\/three\// },
            { name: 'postprocessing', test: /node_modules\/(postprocessing|n8ao)\// },
          ],
        },
      },
    },
    // Rapier's compat build embeds its WASM as base64, so its chunk is a
    // known ~4.3 MB. Warn only if a chunk grows past that.
    chunkSizeWarningLimit: 4500,
  },
  test: { testTimeout: 20000 }, // some tests drive real physics for many seconds; a busy machine should not fail them
});
