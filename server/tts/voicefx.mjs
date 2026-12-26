/**
 * The sound of breathlessness: breaths in between the groups of words of a Spanish clip. Run in the
 * TTS worker (server/tts/spanishWorker.mjs), so plain JavaScript like it.
 */

const RATE = 24000;

/** repeatable noise: the same clip always sounds the same */
function noise(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
}

export function seedOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function rms(x) {
  let e = 0;
  let n = 0;
  for (const v of x) {
    if (Math.abs(v) < 0.003) continue;
    e += v * v;
    n++;
  }
  return n ? Math.sqrt(e / n) : 0;
}

/** two-pole band-pass */
function band(x, freq, q) {
  const w = (2 * Math.PI * freq) / RATE;
  const al = Math.sin(w) / (2 * q);
  const a0 = 1 + al;
  const b0 = al / a0;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - al) / a0;
  const out = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const y = b0 * (x[i] - x2) - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

/**
 * An audible breath in: noise shaped by an open mouth. It swells and
 * stops short, the way a hurried breath does. `level` is its loudness (RMS).
 */
export function breath(seconds, level, seed) {
  const n = Math.round(seconds * RATE);
  const rnd = noise(seed);
  const white = new Float32Array(n).map(() => rnd());
  const bands = [[620, 1.4, 0.7], [1500, 1.8, 1], [2700, 2, 0.75], [4200, 1.6, 0.2]];
  const out = new Float32Array(n);
  for (const [f, q, g] of bands) {
    const y = band(white, f, q);
    for (let i = 0; i < n; i++) out[i] += y[i] * g;
  }
  let low = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    // no sizzle above the mouth's own sound
    out[i] = low += (out[i] - low) * 0.5;
    out[i] *= t < 0.7 ? Math.sin((t / 0.7) * (Math.PI / 2)) ** 1.5 : Math.cos(((t - 0.7) / 0.3) * (Math.PI / 2));
  }
  const r = rms(out) || 1;
  for (let i = 0; i < n; i++) out[i] *= level / r;
  return out;
}

/** parts one after another; numbers are silences in seconds */
export function join(parts) {
  const len = parts.map((p) => (typeof p === 'number' ? Math.round(p * RATE) : p.length));
  const out = new Float32Array(len.reduce((a, b) => a + b, 0));
  let at = 0;
  for (const [i, p] of parts.entries()) {
    if (typeof p !== 'number') out.set(p, at);
    at += len[i];
  }
  return out;
}

/** a short fade at both ends of a piece that was cut out of a sentence */
function soften(x) {
  const n = Math.min(120, x.length >> 1);
  for (let i = 0; i < n; i++) {
    x[i] *= i / n;
    x[x.length - 1 - i] *= i / n;
  }
  return x;
}

/** The clip `x` with a breath in at each of `gaps` (seconds: where a group of words ends). */
export function breathe(x, gaps, job, seed) {
  if (!job.breath) return x;
  const loud = rms(x) || 0.08;
  const parts = [];
  const take = (k) => {
    // no two breaths alike
    const vary = 1 + 0.18 * noise(seed + 300 + k)();
    parts.push(breath(job.breath * vary, loud * (0.12 + 0.05 * job.air) * vary, seed + 200 + k), 0.04);
  };
  if (job.gasp) take(0);
  let from = 0;
  for (const [k, g] of gaps.entries()) {
    const at = Math.round(g * RATE);
    if (at <= from || at >= x.length) continue;
    parts.push(soften(x.slice(from, at)), 0.05);
    take(k + 1);
    from = at;
  }
  parts.push(soften(x.slice(from)));
  return join(parts);
}
