/** The line to the engine in the Web Worker. Game messages go through the client (net.ts); the rest is answered here. */
import type { ServerMsg } from '../../shared/types';
import type { HostMsg, HostReply } from '../engine/host';
import type { Hint, HintLevel } from '../engine/study';
import { playerSave } from '../../client/src/rotation';
import { client } from '../../client/src/net';
import { store } from '../../client/src/store';
import { page } from './state';

const worker = new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' });
const waiting = new Map<string, (reply: never) => void>();
let seq = 0;

export const toEngine = (msg: HostMsg | { type: 'web_connect'; lang: 'es' }) => worker.postMessage(msg);

function ask<T>(make: (reqId: string) => HostMsg): Promise<T> {
  const reqId = `w${++seq}`;
  return new Promise((resolve) => {
    waiting.set(reqId, resolve as (reply: never) => void);
    toEngine(make(reqId));
  });
}
function answer(reqId: string, value: unknown) {
  waiting.get(reqId)?.(value as never);
  waiting.delete(reqId);
}

export const askHint = (patientId: string, level: HintLevel, key?: string) => ask<Hint>((reqId) => ({ type: 'web_hint', patientId, level, key, reqId }));
export const searchDiagnosis = (query: string) => ask<{ mapId: string; diagnosis: string }[]>((reqId) => ({ type: 'web_search', query, reqId }));

/** keep the shift in this browser, so closing the page by accident loses little */
export function autosave() {
  if (store.get().view && store.get().screen !== 'menu') toEngine({ type: 'web_autosave', player: playerSave() });
}

export function connectEngine() {
  client.useLocal((emit) => {
    worker.onmessage = ({ data: msg }: MessageEvent<HostReply>) => {
      switch (msg.type) {
        case 'web_cases': return page.set({ cases: new Map(msg.cases.map((c) => [c.mapId, c])) });
        case 'web_unfinished': return page.set({ unfinished: msg.info });
        case 'web_study': return page.set({ study: msg.study, unfinished: null, ...(msg.study.reflected ? {} : { routes: [] }) });
        case 'web_routes': return page.set({ routes: msg.routes });
        case 'web_ai': return page.set({ ai: msg.state });
        case 'web_hint': return answer(msg.reqId, msg.hint);
        case 'web_hits': return answer(msg.reqId, msg.hits);
        default: emit(msg satisfies ServerMsg);
      }
    };
    worker.onerror = () => store.toast('El simulador se detuvo. Recargue la página para continuar donde iba.', 'bad');
    return { connect: () => toEngine({ type: 'web_connect', lang: 'es' }), send: toEngine };
  });
  client.connect();
  setInterval(() => store.get().screen === 'game' && autosave(), 20_000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || store.get().screen !== 'game') return;
    // in learning mode nobody gets worse while you look something up elsewhere
    if (page.get().study.mode === 'learn') client.settings({ paused: true });
    autosave();
  });
}
