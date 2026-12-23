import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

/** Changes whenever any source file or picture changes, so browsers may keep all files for good. */
function buildNumber() {
  const h = createHash('sha256');
  const add = (p: string) => { for (const e of readdirSync(p, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const q = join(p, e.name); if (e.isDirectory()) add(q); else h.update(q).update(readFileSync(q)); } };
  add('src'); add('public'); h.update(readFileSync('index.html'));
  return h.digest('hex').slice(0, 10);
}

export default defineConfig(({ command }) => {
  // PLAIN_URLS=1 leaves the number out, for hosts that serve files by their exact name only.
  const build = command === 'build' && !process.env.PLAIN_URLS ? buildNumber() : '';
  return {
    base: './',
    define: { __BUILD__: JSON.stringify(build) },
    plugins: [{
      name: 'plain-links',
      transformIndexHtml: { order: 'post' as const, handler: (html: string) => html
        // Some hosts serve the page from a sandboxed origin, where a "crossorigin" stylesheet is refused.
        .replace(/ crossorigin(?=[ >])(?! *=)(?=[^>]*\.\/assets)/g, '')
        .replace(/(\.\/assets\/(?:game\.js|index\.css))"/g, build ? `$1?v=${build}"` : '$1"') },
    }],
    build: {
      target: 'es2022',
      // Readable output: whoever opens the published page can follow the code.
      minify: false,
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 3000,
      rollupOptions: { output: { entryFileNames: 'assets/game.js', assetFileNames: 'assets/[name][extname]' } },
    },
  };
});
