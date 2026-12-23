import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // Some hosts serve the page from a sandboxed origin, where a "crossorigin" stylesheet is refused.
  plugins: [{ name: 'plain-links', transformIndexHtml: { order: 'post', handler: (html) => html.replace(/ crossorigin(?=[ >])(?! *=)(?=[^>]*\.\/assets)/g, '') } }],
  build: {
    target: 'es2022',
    // Readable output: whoever opens the published page can follow the code.
    minify: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 3000,
    rollupOptions: { output: { entryFileNames: 'assets/game.js', assetFileNames: 'assets/[name][extname]' } },
  },
});
