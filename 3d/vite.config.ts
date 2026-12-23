import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function createJsonEndpoint(filePath: string, defaultBody?: string) {
  return (
    req: import('node:http').IncomingMessage,
    res: import('node:http').ServerResponse,
    next: () => void
  ) => {
    if (req.method === 'GET') {
      if (!fs.existsSync(filePath)) {
        if (defaultBody !== undefined) {
          res.setHeader('Content-Type', 'application/json');
          res.end(defaultBody);
          return;
        }
        res.statusCode = 404;
        res.end(JSON.stringify({ error: 'Not found' }));
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(fs.readFileSync(filePath, 'utf8'));
      return;
    }

    if (req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          fs.writeFileSync(filePath, JSON.stringify(parsed, null, 2), 'utf8');
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true }));
        } catch (err) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: String(err) }));
        }
      });
      return;
    }

    next();
  };
}

function projectStoragePlugin(): Plugin {
  const projectFile = path.resolve(__dirname, 'buitrera-project.json');
  const customObjectsFile = path.resolve(__dirname, 'custom-objects.json');

  return {
    name: 'strataplan-project-storage',
    configureServer(server) {
      // The Floor planner (floor.html) reads the plans in Pascal/floor plans
      server.middlewares.use('/floor-plans', (req, res, next) => {
        const name = path.basename(decodeURIComponent((req.url ?? '').split('?')[0]));
        const file = path.resolve(__dirname, '../Pascal/floor plans', name);
        if (!name.endsWith('.json') || !fs.existsSync(file)) return next();
        res.setHeader('Content-Type', 'application/json');
        res.end(fs.readFileSync(file, 'utf8'));
      });
      server.middlewares.use('/api/project', createJsonEndpoint(projectFile));
      server.middlewares.use(
        '/api/custom-objects',
        createJsonEndpoint(customObjectsFile, '[]')
      );
    },
    // In production builds there is no dev server, so ship the saved
    // project files as static assets next to index.html.
    generateBundle() {
      for (const [file, fallback] of [
        [projectFile, null],
        [customObjectsFile, '[]'],
      ] as const) {
        const source = fs.existsSync(file)
          ? fs.readFileSync(file, 'utf8')
          : fallback;
        if (source === null) continue;
        this.emitFile({ type: 'asset', fileName: path.basename(file), source });
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/TheMansion/3d/' : '/',
  plugins: [react(), projectStoragePlugin()],
});
