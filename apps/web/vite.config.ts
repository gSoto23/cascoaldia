import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Writes `sw.js` with what the gate needs, so it opens without signal. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    enforce: 'post',
    generateBundle(_, bundle) {
      const built = Object.values(bundle);
      // Their names carry a hash of what is inside, except this one.
      const page = built.find((file) => file.fileName === 'index.html');
      const chunks = built.filter((file) => file.type === 'chunk');
      const needed = new Set<string>();
      const add = (name: string) => {
        if (needed.has(name)) return;
        needed.add(name);
        chunks.find(({ fileName }) => fileName === name)?.imports.forEach(add);
      };
      const start = chunks.find(({ isEntry }) => isEntry);
      const gate = chunks.find(({ facadeModuleId }) => facadeModuleId?.endsWith('/gate/Gate.tsx'));
      if (!start || !gate) this.error('The gate is not in the build');
      add(start.fileName);
      add(gate.fileName);
      const files = built
        .filter((file) => file.type === 'asset' || needed.has(file.fileName))
        .map((file) => (file === page ? '/' : `/${file.fileName}`))
        .sort();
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

/** Changes when the code does, so a page that stays open can be told from the published one. */
function versionOf(): string {
  const hash = createHash('sha256');
  for (const folder of ['src', '../../packages/schema/src', '../../packages/rules/src']) {
    const root = new URL(`${folder}/`, import.meta.url);
    const files = readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((file) => file.isFile())
      .map((file) => `${file.parentPath}/${file.name}`)
      .sort();
    for (const file of files) hash.update(readFileSync(file));
  }
  return hash.digest('hex').slice(0, 12);
}

export default defineConfig({
  define: { VERSION: JSON.stringify(versionOf()) },
  plugins: [react(), serviceWorker()],
  // Inlined files would need `data:` in the security policy.
  build: { assetsInlineLimit: 0 },
});
