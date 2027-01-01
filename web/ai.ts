/** The practice page's optional AI characters: what the page, its engine and the relay (web/server/npc.ts) agree on. */
import type { ChatRequest, ChatResult } from '../server/llm/provider';

export type AiSource = 'gemini' | 'openai-api' | 'anthropic-api';
export const AI_SOURCES: Record<AiSource, { name: string; keyUrl: string; note: string }> = {
  gemini: { name: 'Gemini', keyUrl: 'https://aistudio.google.com/api-keys', note: 'En el nivel gratuito, Google puede usar la conversación para mejorar sus productos.' },
  'openai-api': { name: 'OpenAI', keyUrl: 'https://platform.openai.com/api-keys', note: 'Se cobra a su cuenta de la API. El plan de ChatGPT no la incluye.' },
  'anthropic-api': { name: 'Claude', keyUrl: 'https://platform.claude.com/settings/keys', note: 'Se cobra a su cuenta de la API. El plan de Claude no la incluye.' },
};

/** key: rejected · limit: quota or rate · busy: their servers or the network · empty: no usable answer · request: refused as malformed */
export type AiProblem = 'key' | 'limit' | 'busy' | 'empty' | 'request';

export type AiRequest = { source: AiSource } & ({ op: 'check' } | ({ op: 'chat' } & Pick<ChatRequest, 'system' | 'schema' | 'history' | 'message'>));
export type AiAnswer = { ok: true; model: string; result?: ChatResult } | { ok: false; problem: AiProblem };

/** the visitor's key travels in this header, never in the URL or the body */
export const KEY_HEADER = 'x-llm-key';
export const AI_PATH = '/api/npc';
