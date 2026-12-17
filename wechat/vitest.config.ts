import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Unit tests of the Mini Program's own code (wechat/src/**\/*.test.ts):
 *   true
 * Like wechat/build.mjs, it exposes the react-reconciler that React Three Fiber bundles as
 * 'wf:react-reconciler' for the UI renderer.
 */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r3fDist = path.join(ROOT, 'node_modules', '@react-three', 'fiber', 'dist');
const EVENTS = /[\\/]@react-three[\\/]fiber[\\/]dist[\\/]events-[0-9a-f]+\.esm\.js$/;

export default defineConfig({
  root: ROOT,
  plugins: [
    {
      name: 'wf-react-reconciler',
      enforce: 'pre',
      resolveId(id) {
        if (id !== 'wf:react-reconciler') return null;
        const f = fs.readdirSync(r3fDist).find((n) => /^events-[0-9a-f]+\.esm\.js$/.test(n));
        return f ? path.join(r3fDist, f) : null;
      },
      transform(code, id) {
        return EVENTS.test(id) ? `${code}\nexport { createReconciler };\n` : null;
      },
    },
  ],
  test: {
    environment: 'node',
    include: ['wechat/src/**/*.test.ts', 'wechat/tools/**/*.test.mjs'],
    server: { deps: { inline: [/@react-three[\\/]fiber/] } },
    testTimeout: 30000,
  },
});
