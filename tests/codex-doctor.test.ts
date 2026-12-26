/** The Codex physician against a real server and the real hospital tools; only Codex itself is a fixture. */
import { spawn, type ChildProcess } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'ac-codex-doctor-'));
const port = 7500 + Math.floor(Math.random() * 90);
const url = `http://127.0.0.1:${port}`;
let server: ChildProcess;
let log = '';

/** Round 1 pauses with a message after a reconnect notice; round 2 ends the shift. Model "limit" hits the plan limit, "idle" never uses a tool, "budget" listens to the countdown, "deaf" ignores it. */
const FAKE = `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args[0] === 'login') process.exit(0);
let prompt = ''; for await (const chunk of process.stdin) prompt += chunk;
const out = (o) => console.log(JSON.stringify(o));
const say = (text) => out({ type: 'item.completed', item: { id: 'm', type: 'agent_message', text } });
const done = () => out({ type: 'turn.completed', usage: { input_tokens: 100, cached_input_tokens: 0, output_tokens: 10 } });
const model = args[args.indexOf('--model') + 1];
out({ type: 'thread.started', thread_id: 'fixture' });
if (model === 'idle') { say('Thinking.'); done(); process.exit(0); }
const { Client } = await import(${JSON.stringify(import.meta.resolve('@modelcontextprotocol/sdk/client/index.js'))});
const { StdioClientTransport } = await import(${JSON.stringify(import.meta.resolve('@modelcontextprotocol/sdk/client/stdio.js'))});
const config = args.find((a) => a.startsWith('mcp_servers='));
const field = (key) => JSON.parse(config.match(new RegExp('"' + key + '"=("[^"\\\\n]*")'))[1]);
const client = new Client({ name: 'fixture', version: '1.0.0' });
await client.connect(new StdioClientTransport({ command: field('command'), args: JSON.parse(config.match(/"args"=(\\[[^\\]]*\\])/)[1]), cwd: field('cwd'),
  env: { PATH: process.env.PATH, AGENTCLINIC_URL: field('AGENTCLINIC_URL'), AGENTCLINIC_SESSION: field('AGENTCLINIC_SESSION'), AGENTCLINIC_ACTIONS_LEFT: field('AGENTCLINIC_ACTIONS_LEFT') } }));
const use = async (tool, params = {}) => {
  const result = await client.callTool({ name: tool, arguments: params });
  out({ type: 'item.completed', item: { id: tool, type: 'mcp_tool_call', server: 'agentclinic', tool, status: 'completed', arguments: params, result } });
  return JSON.stringify(result.content);
};
await use('start_shift');
if (model === 'limit') { out({ type: 'turn.failed', error: { message: 'You have hit your usage limit.' } }); await client.close(); process.exit(1); }
if (model === 'budget' || model === 'deaf') {
  for (let i = 0; i < 100; i++) {
    const heard = await use('observe');
    if (model === 'budget' && heard.includes('No tool calls left')) { say('Out after ' + i); await use('end_shift'); break; }
    if (model === 'budget' && i === 0 && !heard.includes('tool calls left in this shift')) throw new Error('No countdown.');
  }
} else if (!prompt.includes('partway through this shift')) {
  out({ type: 'error', message: 'Reconnecting... 1/5' });
  await use('wait', { minutes: 5 });
  say('Labs are pending.');
} else {
  if (!prompt.includes('Labs are pending.')) throw new Error('No handover notes.');
  await use('end_shift');
  say('I learned to reassess.');
}
done();
await client.close();
`;

beforeAll(async () => {
  const bin = path.join(dir, 'codex.mjs');
  writeFileSync(bin, FAKE);
  chmodSync(bin, 0o755);
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts', '--port', String(port), '--llm', 'offline', '--tts', 'off'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, AGENTCLINIC_CODEX_BIN: bin, AGENTCLINIC_SAVE_DIR: path.join(dir, 'saves'), AGENTCLINIC_USAGE_FILE: path.join(dir, 'usage.json') },
  });
  server.stdout!.on('data', (d) => (log += d));
  server.stderr!.on('data', (d) => (log += d));
  await vi.waitFor(() => expect(log).toContain('[server]'), { timeout: 30_000 });
  await post('/api/llm-mode', { online: true, use: 'none' });
}, 40_000);
afterAll(() => {
  server?.kill();
  rmSync(dir, { recursive: true, force: true });
});

async function post(route: string, body: unknown) {
  const res = await fetch(url + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const value = await res.json();
  expect(res.ok, JSON.stringify(value)).toBe(true);
  return value;
}
async function play(model: string, maxTurns?: number) {
  const { sessionId } = await post('/api/observe', { agent: 'codex', model, mapId: 'orientation', seed: 9, pace: 0, maxTurns, npc: { source: 'offline' } });
  let current: { state: string; error?: string } = { state: 'running' };
  await expect.poll(async () => (current = (await (await fetch(`${url}/api/observe`)).json()).current).state, { timeout: 30_000, interval: 200 }).not.toBe('running');
  const run = await (await fetch(`${url}/api/runs/${sessionId}`)).json();
  return { current, run };
}

describe.skipIf(process.platform === 'win32')('Codex physician', () => {
  it('goes on after a pause and a reconnect notice, and ends the shift itself', async () => {
    const { current, run } = await play('pauses');
    expect(current).toMatchObject({ state: 'finished' });
    expect(run.actions.map((a: { action: { type: string } }) => a.action.type)).toEqual(['wait', 'end_shift']);
    expect(run.endReason).toBe('The AI doctor ended the shift');
    expect(run.usage.agent.totals?.calls ?? run.usage.agent.calls).toBe(2);
  }, 40_000);
  it('says why it stopped: the plan limit, or no more use of the tools', async () => {
    const limit = await play('limit');
    expect(limit.current).toMatchObject({ state: 'failed', error: 'You have hit your usage limit.' });
    expect(limit.run.endReason).toBe('The AI doctor stopped early: You have hit your usage limit.');
    const idle = await play('idle');
    expect(idle.run.endReason).toContain('stopped using the hospital tools');
  }, 60_000);
  it('hears that its actions run out and ends the shift itself; past the limit the shift still counts as finished', async () => {
    const budget = await play('budget', 8);
    expect(budget.current, JSON.stringify(budget.current)).toMatchObject({ state: 'finished' });
    expect(budget.run.endReason).toBe('The AI doctor ended the shift');
    expect(budget.run.usage.agent.totals?.calls ?? budget.run.usage.agent.calls).toBe(1);
    const deaf = await play('deaf', 8);
    expect(deaf.current).toMatchObject({ state: 'finished' });
    expect(deaf.current.error).toBeUndefined();
    expect(deaf.run.endReason).toBe('The AI doctor used up its actions for this shift');
  }, 60_000);
});
