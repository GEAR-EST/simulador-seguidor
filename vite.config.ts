import { defineConfig } from 'vitest/config';

// O nome do repositório define o caminho base no GitHub Pages.
export default defineConfig({
  base: '/simulador-seguidor/',
  worker: { format: 'es' },
  test: {
    include: ['testes/**/*.test.ts'],
    testTimeout: 120000,
    reporters: ['verbose'],
  },
});
