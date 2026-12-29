import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Writes `sw.js` with every file of the build, so the gate opens without signal. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    enforce: 'post',
    generateBundle(_, bundle) {
      const built = Object.values(bundle);
      // Their names carry a hash of what is inside, except this one.
      const page = built.find((file) => file.fileName === 'index.html');
      const files = built.map((file) => (file === page ? '/' : `/${file.fileName}`)).sort();
      const source = readFileSync(new URL('sw.js', import.meta.url), 'utf8');
      const version = createHash('sha256')
        .update(JSON.stringify([files, page?.type === 'asset' && page.source, source]))
        .digest('hex')
        .slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const FILES = ${JSON.stringify([...files, '/icon.svg'])};\nconst VERSION = '${version}';\n${source}`,
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  // Inlined files would need `data:` in the security policy.
  build: { assetsInlineLimit: 0 },
});
