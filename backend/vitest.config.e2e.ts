import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Cada archivo levanta la API completa; con todos en paralelo el arranque puede pasar de 10 s.
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
