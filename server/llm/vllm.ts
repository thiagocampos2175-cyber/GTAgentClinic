import { GEMINI_NPC_MODEL, modelName, OPENAI_NPC_MODEL, vllmUrl } from '../../shared/llm';
import { strictOutputSchema } from './codex';
import { codexCostUSD as openaiCostUSD } from './codexPricing';
import { extractJson, type ChatRequest, type ChatResult, type LlmCallUsage, type LlmProvider } from './provider';

export interface VllmMessage { role: 'system' | 'user' | 'assistant' | 'tool'; content: string | null; tool_calls?: VllmToolCall[]; tool_call_id?: string }
export interface VllmToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }
export interface VllmResponse { model?: string; service_tier?: string | null; choices: { message: VllmMessage }[]; usage?: { prompt_tokens: number; completion_tokens: number; total_tokens?: number; prompt_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number } } }

export class VllmClient {
  readonly baseUrl: string;
  constructor(baseUrl = process.env.LOCAL_API_URL ?? 'http://127.0.0.1:8000/v1', private apiKey = process.env.LOCAL_API_KEY) { this.baseUrl = vllmUrl(baseUrl); }
  async request<T>(route: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const res = await fetch(`${this.baseUrl}/${route}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(90_000)]) : AbortSignal.timeout(10_000),
      redirect: 'error',
    });
    if (res.status === 429) throw new Error('API server returned HTTP 429: the usage limit of this key was reached. Wait a moment or choose another model.');
    if (!res.ok) throw new Error(`API server returned HTTP ${res.status}. Check the server, model, and tool/structured-output support.`);
    return await res.json() as T;
  }
  async model(requested?: string): Promise<string> {
    const name = modelName(requested ?? process.env.LOCAL_API_MODEL);
    const response = await this.request<{ data: { id: string }[] }>('models');
    return vllmModelFor(response.data?.map((m) => m.id) ?? [], name);
  }
  complete(model: string, messages: VllmMessage[], extra: Record<string, unknown>, signal: AbortSignal) {
    return this.request<VllmResponse>('chat/completions', { model, messages, ...extra }, signal);
  }
}

/**
 * Which served model to run: the one asked for (a shift's pick, else LOCAL_API_MODEL), else
 * the only one served. The title screen's check uses it too (mode.ts vllmFacts), so it never offers a
 * local model as the default that then can't start.
 */
export function vllmModelFor(models: string[], name: string | undefined): string {
  if (name && models.includes(name)) return name;
  if (!name && models.length === 1) return models[0];
  throw new Error(name ? `The API server does not serve model "${name}".` : 'Select a model served by this API.');
}

export function vllmUsage(model: string, response: VllmResponse, latencyMs: number): LlmCallUsage | undefined {
  const u = response.usage;
  if (!u) return undefined;
  const cached = u.prompt_tokens_details?.cached_tokens ?? 0;
  return { model, inputTokens: Math.max(0, u.prompt_tokens - cached), outputTokens: u.completion_tokens, cacheReadTokens: cached, cacheWriteTokens: 0, costUSD: 0, costSource: 'unpriced', requests: 1, latencyMs };
}

/** OpenAI uses the same Standard API price table as Codex estimates, per request here. */
export function openaiUsage(model: string, response: VllmResponse, latencyMs: number): LlmCallUsage | undefined {
  const usage = vllmUsage(response.model ?? model, response, latencyMs);
  if (!usage) return undefined;
  usage.cacheWriteTokens = response.usage?.prompt_tokens_details?.cache_write_tokens ?? 0;
  usage.inputTokens = Math.max(0, usage.inputTokens - usage.cacheWriteTokens);
  // We request Standard. Never price a different returned tier at Standard rates.
  const estimate = !response.service_tier || response.service_tier === 'default' ? openaiCostUSD(usage.model, usage) : undefined;
  return { ...usage, costUSD: estimate ?? 0, costSource: estimate === undefined ? 'unpriced' : 'price-table',
    openaiPricedCalls: estimate === undefined ? 0 : 1, openaiUnpricedCalls: estimate === undefined ? 1 : 0 };
}

/** Gemini counts reasoning only in total_tokens, yet bills it as output. Tokens only: a key may be on the free tier. */
export function geminiUsage(model: string, response: VllmResponse, latencyMs: number): LlmCallUsage | undefined {
  const usage = vllmUsage(model, response, latencyMs);
  if (!usage) return undefined;
  const { prompt_tokens, total_tokens = 0 } = response.usage!;
  return { ...usage, outputTokens: Math.max(usage.outputTokens, total_tokens - prompt_tokens) };
}

type ApiSource = 'vllm' | 'openai-api' | 'gemini';
/** What differs between the connections that share this protocol. */
const API: Record<ApiSource, { label: string; detail: string; billing?: 'api'; extra: Record<string, unknown>; usage: typeof vllmUsage }> = {
  vllm: { label: 'Custom API (OpenAI-compatible)', detail: 'Runs on your configured API server. Token counts exclude hardware and hosting costs.', extra: { max_completion_tokens: 1024 }, usage: vllmUsage },
  'openai-api': { label: 'OpenAI API', detail: 'Billed to OPENAI_API_KEY. Costs are estimates at Standard API prices.', billing: 'api', extra: { service_tier: 'default', max_completion_tokens: 1024 }, usage: openaiUsage },
  // Gemini's reasoning can't be turned off and counts against the output limit: think little, leave room for the reply.
  gemini: { label: 'Gemini API', detail: 'Uses GEMINI_API_KEY. On the free tier, Google may use the conversation to improve its products.', billing: 'api', extra: { reasoning_effort: 'low', max_completion_tokens: 4096 }, usage: geminiUsage },
};

export class VllmProvider implements LlmProvider {
  readonly status;
  readonly billing;
  private active = new Map<AbortController, string>();
  constructor(private client: VllmClient, private model: string, private source: ApiSource = 'vllm') {
    this.billing = API[source].billing;
    this.status = { provider: source, label: API[source].label, model, ok: true, detail: API[source].detail };
  }
  async chat(req: ChatRequest): Promise<ChatResult> {
    const abort = new AbortController();
    this.active.set(abort, req.key);
    const start = Date.now();
    try {
      const result = await this.client.complete(this.model, [{ role: 'system', content: req.system }, ...req.history, { role: 'user', content: req.message }], { ...API[this.source].extra, response_format: { type: 'json_schema', json_schema: { name: 'npc_reply', strict: true, schema: strictOutputSchema(req.schema) } } }, abort.signal);
      const text = result.choices?.[0]?.message.content ?? '';
      const latencyMs = Date.now() - start;
      return { text, json: extractJson(text), latencyMs, usage: API[this.source].usage(this.model, result, latencyMs) };
    } finally { this.active.delete(abort); }
  }
  forget(prefix: string) { for (const [abort, key] of this.active) if (key.startsWith(prefix)) abort.abort(); }
  dispose() { for (const abort of this.active.keys()) abort.abort(); }
}

/** Keep API keys tied to the selected connection, never to another provider's environment. */
export async function openaiProvider(model = OPENAI_NPC_MODEL): Promise<VllmProvider> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('Set OPENAI_API_KEY in the server environment, then restart the game.');
  const client = new VllmClient('https://api.openai.com/v1', key);
  return new VllmProvider(client, await client.model(model), 'openai-api');
}

export const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';

export async function geminiProvider(requested = GEMINI_NPC_MODEL): Promise<VllmProvider> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error('Set GEMINI_API_KEY in the server environment, then restart the game.');
  const model = requested.replace(/^models\//, '');
  const client = new VllmClient(GEMINI_URL, key);
  // One model's record, not the list: it checks the key and the model, whatever form the listed ids take.
  try {
    await client.request(`models/${encodeURIComponent(model)}`);
  } catch (e) {
    const status = /HTTP (\d+)/.exec((e as Error).message)?.[1];
    if (status === '404') throw new Error(`The Gemini API does not serve model "${model}".`);
    if (status === '400' || status === '401' || status === '403') throw new Error('Google rejected GEMINI_API_KEY. Check the key in Google AI Studio, then restart the game.');
    if (status) throw new Error(`The Gemini API answered HTTP ${status}. Try again in a moment.`);
    throw new Error('Could not reach the Gemini API. Check the internet connection.');
  }
  return new VllmProvider(client, model, 'gemini');
}
