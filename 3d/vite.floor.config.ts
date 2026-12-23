import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Builds the floor planner into one file, ../FloorPlans/index.html, so that it
// opens from the website and also with a double click.
function singleFile(): Plugin {
  return {
    name: 'floorplanner-single-file',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = bundle['floor.html'];
      if (page?.type !== 'asset') return;
      let html = String(page.source);
      let js = '';
      for (const [name, item] of Object.entries(bundle)) {
        if (item === page) continue;
        if (item.type === 'chunk') js += item.code;
        else if (name.endsWith('.css')) {
          const css = `<style>${String(item.source)}</style>`;
          html = html.replace(/<link rel="stylesheet"[^>]*>/, () => css);
        }
        delete bundle[name];
      }
      html = html.replace(/<script type="module"[^>]*><\/script>/, '');
      const code = js.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--');
      html = html.replace('</body>', () => `<script type="module">${code}</script>\n</body>`);
      page.source = html;
      page.fileName = 'index.html';
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [react(), singleFile()],
  build: {
    outDir: path.resolve(__dirname, '../FloorPlans'),
    emptyOutDir: false,
    chunkSizeWarningLimit: 3000,
    rollupOptions: { input: path.resolve(__dirname, 'floor.html') },
  },
});
