/**
 * Worker thread for the Latin American Spanish voices. The model runs in Python (voices/es/engine.py,
 * installed by `npm run voices:es`); this thread starts it, talks to it in lines of JSON and adds the
 * breaths, so the server's 100 ms simulation loop never waits. Same protocol as worker.mjs, and like
 * it plain JavaScript that imports only plain JavaScript.
 *
 * When this thread ends, Python's input closes and it ends too.
 */
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { createInterface } from 'node:readline';
import { parentPort, workerData } from 'node:worker_threads';
import { breathe, seedOf } from './voicefx.mjs';

const port = parentPort;
/** the model sometimes loses its way in a sentence; another seed usually says it well */
const TRIES = 3;

const py = spawn(workerData.python, [workerData.script, workerData.dir], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, PYTHONNOUSERSITE: '1' } });
let heard = '';
let ready = false;
py.stderr.on('data', (d) => (heard = (heard + d).slice(-600)));
py.stdin.on('error', () => {}); // its exit is reported below
py.on('error', (e) => port.postMessage({ type: 'fatal', message: e.message }));
py.on('exit', (code) => {
  const why = `the voice engine stopped (code ${code}): ${heard.trim().split('\n').pop() ?? ''}`;
  // it could not start: no use trying again. Later on, the server restarts this thread a few times.
  if (!ready) port.postMessage({ type: 'fatal', message: why });
  throw new Error(why);
});

/** the one clip being made: the server sends them one at a time */
let job;
const ask = () => {
  const { id, es } = job.m;
  py.stdin.write(`${JSON.stringify({ id, speaker: es.speaker, text: es.groups.join(' '), groups: es.groups, exaggeration: es.exaggeration, seed: job.seed + job.tries })}\n`);
};

createInterface({ input: py.stdout }).on('line', (line) => {
  let r;
  try {
    r = JSON.parse(line);
  } catch {
    return; // something a library printed
  }
  if (r.type === 'ready') {
    ready = true;
    port.postMessage(r);
  }
  if (!job || r.id !== job.m.id) return;
  if (r.type === 'fail') {
    port.postMessage(r);
    job = undefined;
  } else if (r.type === 'done') {
    // it never got to the last word, or never stopped
    const lost = !r.stats.read || r.stats.stop === 'limit';
    if (lost && ++job.tries < TRIES) return ask();
    if (lost) port.postMessage({ type: 'fail', id: r.id, message: `could not say it whole in ${TRIES} tries` });
    else {
      const raw = Buffer.from(r.pcm, 'base64');
      const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
      const pcm = Float32Array.from(breathe(x, r.gaps, job.m.es, job.seed));
      port.postMessage({ type: 'done', id: r.id, pcm, sampleRate: 24000, ms: Math.round(performance.now() - job.t0) }, [pcm.buffer]);
    }
    job = undefined;
  }
});

port.on('message', (m) => {
  if (m?.type !== 'synth') return;
  job = { m, t0: performance.now(), tries: 0, seed: seedOf(m.text) >>> 1 };
  ask();
});
