/**
 * The practice page's only server code: it passes one character's turn to the AI the visitor chose, with
 * the visitor's own key. It keeps nothing: no key, text or answer is stored or logged, also not in errors.
 * Three fixed providers and models, so it can't be used to reach anything else.
 */
import { GEMINI_NPC_MODEL, OPENAI_NPC_MODEL } from '../../shared/llm';
import { AnthropicApiProvider } from '../../server/llm/anthropicApi';
import { HAIKU_MODEL, type LlmProvider } from '../../server/llm/provider';
import { GEMINI_URL, VllmClient, VllmProvider } from '../../server/llm/vllm';
import { AI_SOURCES, KEY_HEADER, type AiAnswer, type AiProblem, type AiRequest, type AiSource } from '../ai';

const MAX_BODY = 200_000;
const MODELS: Record<AiSource, string> = { gemini: GEMINI_NPC_MODEL, 'openai-api': OPENAI_NPC_MODEL, 'anthropic-api': HAIKU_MODEL };
const URLS = { gemini: GEMINI_URL, 'openai-api': 'https://api.openai.com/v1' };

const answer = (status: number, body: AiAnswer) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

function providerFor(source: AiSource, key: string): LlmProvider {
  if (source === 'anthropic-api') return new AnthropicApiProvider(MODELS[source], key);
  return new VllmProvider(new VllmClient(URLS[source], key), MODELS[source], source);
}

/** does the key work, and for this model? Costs no tokens. */
async function check(source: AiSource, key: string): Promise<void> {
  if (source === 'anthropic-api') await (providerFor(source, key) as AnthropicApiProvider).checkModel();
  else await new VllmClient(URLS[source], key).request(`models/${encodeURIComponent(MODELS[source])}`);
}

function problemOf(e: unknown, op: AiRequest['op']): AiProblem {
  const status = Number((e as { status?: number }).status ?? /HTTP (\d+)/.exec((e as Error).message)?.[1]);
  // (Google answers 400, not 401, to a key it doesn't know)
  if (status === 401 || status === 403 || (status === 400 && op === 'check')) return 'key';
  if (status === 429 || status === 402) return 'limit';
  return status >= 400 && status < 500 ? 'request' : 'busy';
}

const isText = (v: unknown): v is string => typeof v === 'string';
function valid(r: AiRequest): boolean {
  if (!r || typeof r !== 'object' || !Object.hasOwn(AI_SOURCES, String(r.source))) return false;
  if (r.op === 'check') return true;
  return r.op === 'chat' && isText(r.system) && isText(r.message) && !!r.schema && typeof r.schema === 'object'
    && Array.isArray(r.history) && r.history.length <= 40 && r.history.every((h) => (h?.role === 'user' || h?.role === 'assistant') && isText(h.content));
}

export async function npc(request: Request): Promise<Response> {
  const bad = (status: number) => answer(status, { ok: false, problem: 'request' });
  if (request.method !== 'POST') return bad(405);
  // only this page may use it: browsers always say where a cross-site POST comes from
  const origin = request.headers.get('origin');
  if (origin && URL.parse(origin)?.host !== request.headers.get('host')) return bad(403);
  const key = request.headers.get(KEY_HEADER)?.trim() ?? '';
  if (!/^[\x21-\x7e]{8,300}$/.test(key)) return answer(401, { ok: false, problem: 'key' });
  let body: AiRequest;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return bad(413);
    body = JSON.parse(text) as AiRequest;
  } catch {
    return bad(400);
  }
  if (!valid(body)) return bad(400);
  const model = MODELS[body.source];
  try {
    if (body.op === 'check') {
      await check(body.source, key);
      return answer(200, { ok: true, model });
    }
    const { system, schema, history, message } = body;
    return answer(200, { ok: true, model, result: await providerFor(body.source, key).chat({ key: 'web', system, schema, history, message }) });
  } catch (e) {
    return answer(502, { ok: false, problem: problemOf(e, body.op) });
  }
}
