import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// `@` suit l'alias de tsconfig.json ; les tests de composants demandent jsdom (`// @vitest-environment jsdom`).
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  oxc: { jsx: { runtime: 'automatic' } },
});
