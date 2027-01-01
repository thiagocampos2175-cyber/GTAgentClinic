/** server/llm/provider.ts for the browser: the scripted characters need its error type and status, not its CLIs and SDKs. */
import type { LlmStatus } from '../../shared/types';
import type { LlmCallUsage } from '../../server/llm/provider';

export class LlmError extends Error {
  constructor(message: string, readonly usage?: LlmCallUsage) {
    super(message);
  }
}

export const offlineStatus = (): LlmStatus => ({ provider: 'offline', label: 'Scripted characters', ok: true });
