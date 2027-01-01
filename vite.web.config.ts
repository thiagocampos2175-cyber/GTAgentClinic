/**
 * The case practice page (web/): the game's engine, cases and clinical screens without the 3D world
 * or a server. `npm run web` to develop, `npm run build:web` → dist/web (static files).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { AI_PATH } from './web/ai';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const at = (p: string) => path.join(ROOT, p);

const REPLACED: Record<string, string> = {
  'content/library.ts': at('web/shims/library.ts'),
  'server/llm/provider.ts': at('web/shims/provider.ts'),
};

/** the engine's few Node dependencies, replaced for the browser only: the game's files stay as they are */
const browserEngine = (): Plugin => ({
  name: 'browser-engine',
  enforce: 'pre',
  async resolveId(id, importer, options) {
    if (id.startsWith('node:')) return at('web/shims/node.ts');
    const name = /(?:^|\/)(library|provider)$/.exec(id)?.[1];
    if (!name || !importer) return null;
    const to = await this.resolve(id, importer, { ...options, skipSelf: true });
    return to && REPLACED[path.relative(ROOT, to.id)] || null;
  },
});

/** the AI relay (web/server/npc.ts), served beside the page by `npm run web` and `npm run preview:web` */
function relay(load: () => Promise<{ npc(r: Request): Promise<Response> }>): Connect.NextHandleFunction {
  return async (req, res, next) => {
    if (req.url?.split('?')[0] !== AI_PATH) return next();
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) if ((size += c.length) <= 1_000_000) chunks.push(c as Buffer);
    const { npc } = await load();
    const { method, headers } = req;
    const answer = await npc(new Request(`http://${headers.host}${req.url}`, { method, headers: headers as Record<string, string>, body: method === 'POST' ? Buffer.concat(chunks) : undefined }));
    res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
  };
}
const aiRelay = (): Plugin => ({
  name: 'ai-relay',
  configureServer: (server) => void server.middlewares.use(relay(() => import('./web/server/npc'))),
  configurePreviewServer: (server) => void server.middlewares.use(relay(() => import('./web/server/npc'))),
});

export default defineConfig({
  root: 'web',
  base: './',
  publicDir: false,
  plugins: [
    browserEngine(),
    aiRelay(),
    react({ jsxImportSource: '@i18n' }),
    {
      name: 'licenses',
      generateBundle() {
        // Apache-2.0 §4 and CC BY 4.0: a redistribution carries the licences and the notice
        for (const f of ['LICENSE', 'LICENSE-CASES', 'NOTICE']) this.emitFile({ type: 'asset', fileName: `${f}.txt`, source: readFileSync(at(f), 'utf8') });
      },
    },
  ],
  resolve: { alias: { '@i18n': at('client/src/i18n') } },
  define: { __RES_VERSION__: '"web"' },
  worker: { format: 'es', plugins: () => [browserEngine()] },
  build: { outDir: '../dist/web', emptyOutDir: true, license: { fileName: 'dependency-licenses.txt' }, chunkSizeWarningLimit: 9000 },
  server: { fs: { allow: ['..'] } },
});
