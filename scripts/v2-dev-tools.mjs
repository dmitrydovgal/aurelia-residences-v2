import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/**
 * Dev-server helpers for version 2 (never part of a build):
 *   POST /__v2/shot?name=x   → node_modules/.v2-shots/x        stills rendered by the page (?name keeps its extension)
 *   POST /__v2/bake?name=x   → public/v2-data/x                baked light of the flat, `await __v2.bake()` in the console of /v2/
 */
export default function v2DevTools() {
  return {
    name: 'aurelia-v2-dev-tools',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root;
      const dirs = { shot: join(root, 'node_modules', '.v2-shots'), bake: join(root, 'public', 'v2-data') };
      server.middlewares.use('/__v2', async (req, res) => {
        const url = new URL(req.url, 'http://localhost');
        const dir = dirs[url.pathname.slice(1)];
        const name = url.searchParams.get('name') || '';
        if (req.method !== 'POST' || !dir || !/^[\w.-]+$/.test(name)) { res.statusCode = 400; res.end('bad request'); return; }
        const chunks = [];
        for await (const c of req) chunks.push(c);
        await mkdir(dir, { recursive: true });
        const file = resolve(dir, name);
        await writeFile(file, Buffer.concat(chunks));
        res.end(file);
      });
    },
  };
}
