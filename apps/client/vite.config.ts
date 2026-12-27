import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: { host: true, port: 5173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  test: { testTimeout: 20000 }, // some tests drive real physics for many seconds; a busy machine should not fail them
});
