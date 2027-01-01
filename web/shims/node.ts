/**
 * Stand-ins for the Node built-ins that the shared server modules import (the usage ledger's file,
 * the LLM provider lookup, the save digest). In the browser there is no disk, no child process and no
 * environment: every file is missing and nothing is written. vite.web.config.ts points `node:*` here.
 */
import { sha256 } from './sha256';

const nowhere = (): never => {
  throw new Error('Not available in the browser.');
};

// node:fs
export const existsSync = () => false;
export const readFileSync = nowhere;
export const readdirSync = (): string[] => [];
export const statSync = nowhere;
export const mkdirSync = () => undefined;
export const writeFileSync = () => undefined;
export const renameSync = () => undefined;

// node:child_process
export const execFile = nowhere;

// node:url
export const fileURLToPath = (u: string | URL) => String(u);

// node:crypto: the one digest the engine needs (server/sim/shiftJournal.ts)
export const randomUUID = () => crypto.randomUUID();
export function createHash(algorithm: string) {
  if (algorithm !== 'sha256') return nowhere();
  let text = '';
  const hash = { update: (s: string) => ((text += s), hash), digest: (_encoding: 'hex') => sha256(text) };
  return hash;
}

// node:path
const join = (...parts: string[]) => parts.filter(Boolean).join('/').replace(/\/{2,}/g, '/');
const path = {
  join,
  resolve: join,
  dirname: (p: string) => p.replace(/\/[^/]*$/, ''),
  basename: (p: string) => p.replace(/^.*\//, ''),
  isAbsolute: (p: string) => p.startsWith('/'),
};
export default path;
