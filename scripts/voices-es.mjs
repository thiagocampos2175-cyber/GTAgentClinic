#!/usr/bin/env node
/**
 * Optional Latin American Spanish voices (Chatterbox Multilingual es-mx-latam, Resemble AI, MIT),
 * for Macs with Apple Silicon and macOS 15 or later. They need Python, which this script brings along: everything lives in
 * one folder of the game's cache, nothing is installed system-wide, and `remove` deletes that folder.
 *
 *   npm run voices:es            install (about 3 GB of downloads), then restart the game
 *   npm run voices:es:test       how fast this Mac makes the voices
 *   npm run voices:es:remove     remove them
 *   node scripts/voices-es.mjs status
 *
 * Messages are in Spanish: these voices are only for the Spanish game.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const src = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'voices', 'es');
/** same rule as server/tts/index.ts defaultCacheDir; Apple Silicon only, so no Windows case */
const cache = process.env.AGENTCLINIC_CACHE_DIR || path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'GTAgentClinic');
const dir = path.join(cache, 'voices-es');
const python = path.join(dir, 'venv', 'bin', 'python');
/** written last: what is installed, and complete. VERSION also in server/tts/index.ts findSpanishEngine */
const VERSION = 2;
const stamp = path.join(dir, 'installed.json');

const UV = {
  url: 'https://files.pythonhosted.org/packages/4f/b6/53273f03693939d28b735d44d37dadd578187efefab8f91e1b3fdfb5dbfe/uv-0.14.0-py3-none-macosx_11_0_arm64.whl',
  sha256: 'facb765f1064d5831935155ff350e181a691aeb57671edac3df03e4fc19c43ee',
  bin: 'uv-0.14.0.data/scripts/uv',
};

const die = (m) => {
  console.error(`  ${m}`);
  process.exit(1);
};

function run(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, HF_HUB_DISABLE_TELEMETRY: '1', PYTHONNOUSERSITE: '1', ...env } });
  if (r.status !== 0) die('No se pudo completar (ver el mensaje de arriba). El juego sigue funcionando con las voces del navegador. Repita el comando: continúa donde quedó.');
}

async function uv() {
  const bin = path.join(dir, UV.bin);
  if (existsSync(bin)) return bin;
  const res = await fetch(UV.url);
  if (!res.ok) die(`No se pudo descargar uv (${res.status}).`);
  const wheel = Buffer.from(await res.arrayBuffer());
  if (createHash('sha256').update(wheel).digest('hex') !== UV.sha256) die('La descarga de uv no coincide con la esperada; no se usó.');
  const zip = path.join(dir, 'uv.zip');
  writeFileSync(zip, wheel);
  run('/usr/bin/unzip', ['-q', '-o', zip, UV.bin, '-d', dir]);
  rmSync(zip);
  chmodSync(bin, 0o755);
  return bin;
}

/** an older installation lacks the fast decoder: `install` adds what is missing */
const ready = existsSync(stamp) && JSON.parse(readFileSync(stamp, 'utf8')).version === VERSION;

const cmd = process.argv[2] ?? 'status';
if (cmd === 'install') {
  if (process.platform !== 'darwin' || process.arch !== 'arm64') die('Estas voces necesitan una Mac con Apple Silicon (M1 o posterior). El juego usa las voces del navegador.');
  // Darwin 24 = macOS 15, the oldest the MLX builds run on
  if (Number(os.release().split('.')[0]) < 24) die('Estas voces necesitan macOS 15 o posterior. El juego usa las voces del navegador.');
  mkdirSync(dir, { recursive: true });
  console.log(`  Instalando las voces latinoamericanas en ${dir} (unos 3 GB de descargas)…`);
  const env = { UV_PYTHON_INSTALL_DIR: path.join(dir, 'python'), UV_CACHE_DIR: path.join(dir, 'uv-cache'), UV_NO_CONFIG: '1' };
  const u = await uv();
  if (!existsSync(python)) run(u, ['venv', '-q', '--managed-python', '--python', '3.12', path.join(dir, 'venv')], env);
  run(u, ['pip', 'sync', '--python', python, '--require-hashes', path.join(src, 'requirements.lock')], env);
  run(python, [path.join(src, 'setup.py'), dir]);
  rmSync(env.UV_CACHE_DIR, { recursive: true, force: true });
  writeFileSync(stamp, `${JSON.stringify({ version: VERSION, installed: new Date().toISOString().slice(0, 10) })}\n`);
  console.log('  ● Voces instaladas. Reinicie el juego (Ctrl+C y npm start) y active 🔊.');
} else if (cmd === 'test') {
  if (!ready) die('Las voces no están instaladas: npm run voices:es');
  run(python, [path.join(src, 'bench.py'), dir, ...process.argv.slice(3)]);
} else if (cmd === 'remove') {
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  console.log('  ◌ Voces latinoamericanas quitadas. El juego usa las del navegador después de reiniciar.');
} else if (cmd === 'status') {
  console.log(ready ? `  ● Voces latinoamericanas: instaladas en ${dir} (${JSON.parse(readFileSync(stamp, 'utf8')).installed}).` : '  ◌ Voces latinoamericanas: no instaladas. npm run voices:es las añade (Mac con Apple Silicon, unos 3 GB).');
} else die('Uso: node scripts/voices-es.mjs install | test | status | remove');
