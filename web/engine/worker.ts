/** The engine in its own thread, so the page stays smooth while the simulation runs. */
import './processShim';
import { EngineHost, type HostMsg } from './host';
import { browserSaves } from './idb';

const host = new EngineHost((msg) => self.postMessage(msg), browserSaves);
self.onmessage = (e: MessageEvent<HostMsg | { type: 'web_connect'; lang: 'en' | 'es' }>) => {
  const work = e.data.type === 'web_connect' ? host.connect(e.data.lang) : host.handle(e.data);
  work.catch((error: Error) => {
    console.error('[engine]', error);
    self.postMessage({ type: 'error', message: error.message });
  });
};

let last = Date.now();
setInterval(() => {
  const now = Date.now();
  host.tick((now - last) / 1000);
  last = now;
}, 100);
