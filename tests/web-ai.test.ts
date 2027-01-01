import { afterEach, describe, expect, it, vi } from 'vitest';
import { appendicitis } from '../content/cases/appendicitis';
import { CASES } from '../content/scenarios';
import { hiddenDiagnoses, leakedDiagnosis } from '../server/npc/leaks';
import { familySpec, patientSpec } from '../server/npc/prompts';
import { practiceId } from '../server/sim/shiftRoster';
import { newRotation } from '../shared/saveGame';
import { KEY_HEADER, type AiRequest, type AiSource } from '../web/ai';
import { EngineHost, type HostReply } from '../web/engine/host';
import { npc } from '../web/server/npc';
import { SEED, SETTINGS } from './web-actions';

const KEY = 'clave-secreta-123';
const turn = { op: 'chat', system: 'S', schema: { type: 'object', properties: {}, required: [], additionalProperties: false }, history: [], message: 'Doctor: hola' } as const;
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://casos.test/api/npc', { method: 'POST', headers: { host: 'casos.test', [KEY_HEADER]: KEY, ...headers }, body: JSON.stringify(body) });

/** the AI companies' servers */
function upstream(reply: (url: string) => Response) {
  const calls: { url: string; headers: Headers; body?: string }[] = [];
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    calls.push({ url, headers: new Headers(init?.headers), body: init?.body as string | undefined });
    return reply(url);
  });
  return calls;
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const SAY = { say: 'Me duele.', emotion: 'pain', revealed: [], counseled: [], actions: [] };
const spoken = (url: string, say: object = SAY) => Response.json(url.includes('anthropic')
  ? { model: 'm', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(say) }], usage: { input_tokens: 9, output_tokens: 3 } }
  : { model: 'm', choices: [{ message: { role: 'assistant', content: JSON.stringify(say) } }], usage: { prompt_tokens: 9, completion_tokens: 3, total_tokens: 12 } });

describe('the AI relay', () => {
  it.each([['gemini', 'generativelanguage.googleapis.com'], ['openai-api', 'api.openai.com'], ['anthropic-api', 'api.anthropic.com']] as [AiSource, string][])('%s: the key goes to that company only, in a header', async (source, host) => {
    const logs = (['log', 'warn', 'error', 'info'] as const).map((m) => vi.spyOn(console, m));
    const calls = upstream(spoken);
    const res = await npc(post({ ...turn, source }));
    expect(await res.json()).toMatchObject({ ok: true, result: { json: SAY } });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(calls).toHaveLength(1);
    expect(new URL(calls[0].url).host).toBe(host);
    expect(calls[0].headers.get('authorization')).toContain(KEY);
    expect(calls[0].url + calls[0].body).not.toContain(KEY);
    for (const l of logs) expect(l).not.toHaveBeenCalled();
  });

  it('says what went wrong, without the provider’s text or the key', async () => {
    const problem = async (status: number, op: AiRequest['op'], source: AiSource = 'gemini') => {
      upstream(() => Response.json({ error: { message: `bad ${KEY}` } }, { status, headers: { 'x-should-retry': 'false' } }));
      const text = await (await npc(post(op === 'chat' ? { ...turn, source } : { op, source }))).text();
      expect(text).not.toContain(KEY);
      return JSON.parse(text).problem;
    };
    expect(await problem(400, 'check')).toBe('key');
    expect(await problem(400, 'chat')).toBe('request');
    expect(await problem(401, 'check', 'anthropic-api')).toBe('key');
    expect(await problem(429, 'chat', 'openai-api')).toBe('limit');
    expect(await problem(503, 'chat')).toBe('busy');
  });

  it('refuses other sites, missing keys, unknown providers and oversized requests', async () => {
    const calls = upstream(spoken);
    const status = async (r: Request) => (await npc(r)).status;
    expect(await status(post({ ...turn, source: 'gemini' }, { origin: 'http://otro.test' }))).toBe(403);
    expect(await status(post({ ...turn, source: 'gemini' }, { [KEY_HEADER]: '' }))).toBe(401);
    expect(await status(post({ ...turn, source: 'vllm' }))).toBe(400);
    expect(await status(post({ ...turn, source: 'gemini', message: 'x'.repeat(300_000) }))).toBe(413);
    expect(await status(new Request('http://casos.test/api/npc'))).toBe(405);
    expect(calls).toHaveLength(0);
  });
});

describe('characters with AI on the practice page', () => {
  function table(say: () => object) {
    upstream((url) => spoken(url, say()));
    const sent: HostReply[] = [];
    const saves = new Map<string, unknown>();
    const host = new EngineHost((m) => sent.push(structuredClone(m)), {
      get: async (k) => structuredClone(saves.get(k)) as never, put: async (k, v) => void saves.set(k, structuredClone(v)), delete: async (k) => void saves.delete(k),
    }, (init) => npc(new Request('http://casos.test/api/npc', init)));
    return { host, sent, saves };
  }

  it('answers with the AI, keeps the key out of saves and messages, and goes back to the script', async () => {
    const t = table(() => ({ ...SAY, say: 'Desde anoche, doctor.' }));
    await t.host.handle({ type: 'web_ai', ai: { source: 'gemini', key: KEY } });
    await t.host.handle({ type: 'start', mapId: practiceId('appendicitis'), seed: SEED, playerName: 'P', settings: SETTINGS });
    const pid = [...t.host.session!.patients.keys()][0];
    const say = async () => {
      await t.host.handle({ type: 'action', action: { type: 'talk', npcId: `pt_${pid}`, text: '¿Cuándo empezó?' } });
      return t.host.session!.conversations.get(`pt_${pid}`)!.lines.at(-1)!.text;
    };
    expect(await say()).toBe('Desde anoche, doctor.');
    expect(t.sent.findLast((m) => m.type === 'web_ai')).toMatchObject({ state: { on: true, source: 'gemini', tokens: 12 } });
    await t.host.handle({ type: 'web_autosave', player: { rotation: newRotation(), camera: 'first', world: null } });
    expect(t.saves.size).toBe(1);
    expect(JSON.stringify([[...t.saves], t.sent])).not.toContain(KEY);
    await t.host.handle({ type: 'web_ai', ai: null });
    expect(await say()).not.toBe('Desde anoche, doctor.');
  });

  it('a patient who names the diagnosis first is replaced by the script', async () => {
    const t = table(() => ({ ...SAY, say: 'Creo que tengo apendicitis, doctor.' }));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await t.host.handle({ type: 'web_ai', ai: { source: 'gemini', key: KEY } });
    await t.host.handle({ type: 'start', mapId: practiceId('appendicitis'), seed: SEED, playerName: 'P', settings: SETTINGS });
    const pid = [...t.host.session!.patients.keys()][0];
    const say = async (text: string) => {
      await t.host.handle({ type: 'action', action: { type: 'talk', npcId: `pt_${pid}`, text } });
      return t.host.session!.conversations.get(`pt_${pid}`)!.lines.at(-1)!.text;
    };
    expect(await say('¿Qué cree que tiene?')).not.toMatch(/apendicitis/i);
    expect(await say('Creo que usted tiene apendicitis.')).toMatch(/apendicitis/i);
  });
});

describe('what characters are told', () => {
  it('a gap in the facts is not a "no", and allergies and medicines come from the chart', () => {
    for (const c of Object.values(CASES)) {
      const { system } = patientSpec('k', 'p', c);
      expect(system).toContain('Never turn a gap in your facts into a "no"');
      expect(/allerg/i.test(c.persona.facts.map((f) => `${f.text} ${f.keywords.join(' ')}`).join(' ')) || system.includes('- Allergies: '), c.id).toBe(true);
    }
    expect(familySpec('k', 'p', appendicitis).hidden).toContain('appendicitis');
  });

  it('tells a diagnosis from everyday words, in both languages', () => {
    const hidden = hiddenDiagnoses(appendicitis, appendicitis.persona);
    expect(leakedDiagnosis('¿Será apendicitis?', hidden, '')).toBeDefined();
    expect(leakedDiagnosis('Is it appendicitis?', hidden, '')).toBeDefined();
    expect(leakedDiagnosis('Me duele la barriga.', hidden, '')).toBeUndefined();
    // "mi" is Spanish for "my", not a myocardial infarction
    expect(leakedDiagnosis('Me duele mi pecho.', ['mi'], '')).toBeUndefined();
    expect(leakedDiagnosis('Is this an MI?', ['mi'], '')).toBe('mi');
  });
});
