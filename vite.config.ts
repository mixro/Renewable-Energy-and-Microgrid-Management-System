import { defineConfig, type Plugin } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

/** Writes the build's chunk list and a build id into dist/sw.js, so the
 *  installed app precaches every page and drops old caches on each deploy. */
function serviceWorkerManifest(): Plugin {
  let outDir = 'dist';
  return {
    name: 'gridtwin-sw-manifest',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    writeBundle(_opts, bundle) {
      const assets = Object.keys(bundle)
        .filter((f) => f.startsWith('assets/') && /\.(js|css)$/.test(f))
        .map((f) => '/' + f);
      const file = join(outDir, 'sw.js');
      const src = readFileSync(file, 'utf8')
        .replace("const BUILD = 'dev';", `const BUILD = '${Date.now().toString(36)}';`)
        .replace('const ASSETS = [];', `const ASSETS = ${JSON.stringify(assets)};`);
      writeFileSync(file, src);
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorkerManifest()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) return 'charts';
          if (id.includes('node_modules/react')) return 'react';
          return undefined;
        },
      },
    },
  },
});
