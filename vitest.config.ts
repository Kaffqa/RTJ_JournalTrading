import { readFileSync } from 'node:fs';
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    plugins: [
      {
        name: 'vitest-convex-wasm-module',
        enforce: 'pre',
        load(id) {
          const cleanId = id.split('?')[0];
          if (!process.env.VITEST || !cleanId.endsWith('.wasm')) return null;
          const b64 = readFileSync(cleanId).toString('base64');
          return `const bin = Uint8Array.from(atob(${JSON.stringify(b64)}), (c) => c.charCodeAt(0)); export default new WebAssembly.Module(bin);`;
        },
      },
    ],
    test: {
      server: {
        deps: {
          inline: ['@convex-dev/auth', 'password-hash-wasm'],
        },
      },
    },
  })
);
