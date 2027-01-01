/** The characters' AI, seen from the engine: each turn goes to the relay with the visitor's key, which lives only in this worker's memory. */
import type { LlmStatus } from '../../shared/types';
import type { ChatRequest, ChatResult, LlmProvider } from '../../server/llm/provider';
import { AI_SOURCES, KEY_HEADER, type AiAnswer, type AiProblem, type AiRequest, type AiSource } from '../ai';

export type AiState =
  | { on: false; checking?: AiSource; problem?: AiProblem }
  /** problem: the last turn failed and the script answered it */
  | { on: true; source: AiSource; model: string; tokens: number; problem?: AiProblem };

/** POST to the relay; the tests give their own */
export type Relay = (init: RequestInit) => Promise<Response>;

const WAIT = 45_000;

export class AiFailure extends Error {
  constructor(readonly problem: AiProblem) {
    super(`AI: ${problem}`);
  }
}

export class AiProvider implements LlmProvider {
  readonly billing = 'api' as const;
  status: LlmStatus;
  private tokens = 0;
  private active = new Map<AbortController, string>();

  constructor(private source: AiSource, private key: string, private relay: Relay, private tell: (state: AiState) => void) {
    this.status = { provider: source, label: AI_SOURCES[source].name, ok: true };
  }

  private async send(body: AiRequest, signal: AbortSignal): Promise<Extract<AiAnswer, { ok: true }>> {
    let reply: AiAnswer;
    try {
      const res = await this.relay({ method: 'POST', headers: { 'content-type': 'application/json', [KEY_HEADER]: this.key }, body: JSON.stringify(body), signal });
      reply = (await res.json()) as AiAnswer;
    } catch {
      throw new AiFailure('busy');
    }
    if (!reply.ok) throw new AiFailure(reply.problem);
    return reply;
  }

  async check(): Promise<void> {
    const { model } = await this.send({ op: 'check', source: this.source }, AbortSignal.timeout(WAIT));
    this.status = { ...this.status, model };
    this.report();
  }

  private report(problem?: AiProblem) {
    this.tell({ on: true, source: this.source, model: this.status.model ?? '', tokens: this.tokens, problem });
  }

  async chat({ key, system, schema, history, message }: ChatRequest): Promise<ChatResult> {
    const abort = new AbortController();
    this.active.set(abort, key);
    try {
      const { result } = await this.send({ op: 'chat', source: this.source, system, schema, history, message }, AbortSignal.any([abort.signal, AbortSignal.timeout(WAIT)]));
      const u = result!.usage;
      if (u) this.tokens += u.inputTokens + u.outputTokens + u.cacheReadTokens + u.cacheWriteTokens;
      this.report(result!.json || result!.text.trim() ? undefined : 'empty');
      return result!;
    } catch (e) {
      if (!abort.signal.aborted) this.report(e instanceof AiFailure ? e.problem : 'busy');
      throw e;
    } finally {
      this.active.delete(abort);
    }
  }

  forget(prefix: string) {
    for (const [abort, key] of this.active) if (key.startsWith(prefix)) abort.abort();
  }
  dispose() {
    for (const abort of this.active.keys()) abort.abort();
  }
}
