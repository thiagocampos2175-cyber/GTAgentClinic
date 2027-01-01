/**
 * The same actions and seed in the game (the real server, over its WebSocket) and in the practice page
 * (the engine bundled for the browser, in a Web Worker) must give the same debrief.
 *   npm run build:web && npx tsx tests/web-parity-e2e.ts [--all]
 * The five main cases are compared with the game's server; --all also plays every case in the page.
 */
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { chromium } from 'playwright';
import WebSocket from 'ws';
import { CASES } from '../content/scenarios';
import { caseTextInSpanish } from '../server/i18n';
import type { Action, Debrief, ServerMsg } from '../shared/types';
import { playInNode, SEED, SETTINGS } from './web-actions';

const MAIN = ['stemi_inferior', 'urosepsis_esbl', 'afib_rvr', 'appendicitis', 'ankle_sprain'];
const all = process.argv.includes('--all');
const DIST = path.resolve('dist/web');
const worker = readdirSync(path.join(DIST, 'assets')).find((f) => /^worker-.*\.js$/.test(f));
if (!worker) throw new Error('Build the page first: npm run build:web');

// CHROMIUM=<path> uses a browser that Playwright didn't download itself
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const gamePort = 7000 + Math.floor(Math.random() * 900);
const game = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts', '--port', String(gamePort), '--llm', 'offline', '--tts', 'off'], { stdio: 'ignore' });
const files = http.createServer(async (req, res) => {
  const name = path.join(DIST, path.normalize(new URL(req.url!, 'http://x').pathname));
  try {
    const body = name === DIST + '/' ? '<!doctype html><link rel="icon" href="data:,">' : await readFile(name);
    res.writeHead(200, { 'content-type': name.endsWith('.js') ? 'text/javascript' : 'text/html' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise<void>((r) => files.listen(0, '127.0.0.1', r));

async function inGame(mapId: string, actions: Action[]): Promise<Debrief> {
  const ws = new WebSocket(`ws://127.0.0.1:${gamePort}/ws?lang=es`);
  await new Promise((ok, no) => ws.once('open', ok).once('error', no));
  return new Promise((resolve, reject) => {
    let n = 0;
    const next = () => n < actions.length && ws.send(JSON.stringify({ type: 'action', action: actions[n], reqId: String(n++) }));
    ws.on('message', (raw) => {
      const m = JSON.parse(String(raw)) as ServerMsg;
      if (m.type === 'actionResult' || (m.type === 'state' && !n)) next();
      else if (m.type === 'error') reject(new Error(m.message));
      else if (m.type === 'debrief') { ws.close(); resolve(m.debrief); }
    });
    ws.send(JSON.stringify({ type: 'start', owner: '9935d964-2327-4aa4-85d8-c89e7967ebde', mapId, seed: SEED, playerName: 'Prueba', settings: SETTINGS }));
  });
}

let failed = 0;
try {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${(files.address() as { port: number }).port}/`);
  await page.evaluate('globalThis.__name = (f) => f'); // tsx names functions with a helper the page lacks
  const inPage = (mapId: string, actions: Action[]) => page.evaluate(async ({ url, mapId, actions, seed, settings }) => {
    const w = new Worker(url, { type: 'module' });
    const t0 = performance.now();
    return new Promise<{ debrief: unknown; ms: number }>((resolve, reject) => {
      let n = 0;
      const next = () => n < actions.length && w.postMessage({ type: 'action', action: actions[n], reqId: String(n++) });
      w.onerror = (e) => reject(new Error(e.message));
      w.onmessage = ({ data: m }) => {
        if (m.type === 'web_unfinished') { w.postMessage({ type: 'start', mapId, seed, playerName: 'Prueba', settings }); next(); }
        else if (m.type === 'actionResult') next();
        else if (m.type === 'error') reject(new Error(m.message));
        else if (m.type === 'debrief') { w.terminate(); resolve({ debrief: JSON.parse(JSON.stringify(m.debrief)), ms: performance.now() - t0 }); }
      };
      w.postMessage({ type: 'web_connect', lang: 'es' });
    });
  }, { url: `/assets/${worker}`, mapId, actions, seed: SEED, settings: SETTINGS });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`http://127.0.0.1:${gamePort}/api/health`).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  for (const c of Object.values(CASES)) {
    const main = MAIN.includes(c.id);
    if (!main && !all) continue;
    const node = await playInNode(c);
    const expected = JSON.parse(JSON.stringify(caseTextInSpanish(node.debrief)));
    const web = await inPage(node.mapId, node.actions);
    const sameWeb = isDeepStrictEqual(web.debrief, expected);
    const sameGame = main ? isDeepStrictEqual(await inGame(node.mapId, node.actions), expected) : undefined;
    if (!sameWeb || sameGame === false) failed++;
    const d = node.debrief;
    console.log(`${sameWeb && sameGame !== false ? 'same' : 'DIFFERENT'}  ${c.id.padEnd(34)} ${d.score}/${d.maxScore} (${d.percent}%)  page ${sameWeb}${main ? ` · game server ${sameGame}` : ''} · ${node.actions.length} actions, ${Math.round(web.ms)} ms`);
  }
  if (errors.length) {
    failed++;
    console.log('Errors in the page:', [...new Set(errors)].slice(0, 5));
  }
} finally {
  await browser.close();
  files.close();
  game.kill();
}
console.log(failed ? `${failed} differ` : 'All the same.');
process.exit(failed ? 1 : 0);
