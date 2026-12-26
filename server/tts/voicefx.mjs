/**
 * Sound work for the Spanish neural voices, run in the TTS worker (server/tts/worker.mjs): new
 * voices made from Kokoro's three Spanish ones, and the sound of pain and breathlessness.
 * Plain JavaScript like the worker, which cannot load TypeScript.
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

/**
 * Kokoro's 256-number voice style: the first half is the timbre, the second half the melody and
 * rhythm. The melody stays that of the Spanish speaker; the timbre moves `mix` of the way toward
 * another voice, so the result is a different person who still speaks Spanish.
 */
export function blendStyle(base, other, mix) {
  const out = Float32Array.from(base);
  for (let i = 0; i < 128; i++) out[i] = base[i] * (1 - mix) + other[i] * mix;
  return out;
}

/** Play back at a ratio (> 1 = higher and smaller voice), with an optional wavering of pitch (pain). */
export function repitch(x, ratio, waver = 0, seed = 1) {
  if (ratio === 1 && !waver) return x;
  const out = new Float32Array(Math.ceil((x.length / ratio) * 1.1));
  const rnd = noise(seed);
  let slow = 0;
  let target = 0;
  let at = 0;
  let n = 0;
  while (at < x.length - 2 && n < out.length) {
    const i = Math.floor(at);
    const f = at - i;
    // cubic interpolation: linear dulls the consonants
    const a = x[i - 1] ?? 0;
    const b = x[i];
    const c = x[i + 1];
    const d = x[i + 2];
    out[n] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
    let r = ratio;
    if (waver) {
      if (n % 2400 === 0) target = rnd();
      slow += (target - slow) / 1800;
      // a 5.5 Hz tremor on top of a slow drift
      r *= 1 + waver * (0.6 * Math.sin((2 * Math.PI * 5.5 * n) / RATE) + slow);
    }
    at += r;
    n++;
  }
  return out.slice(0, n);
}

/** cut the silence Kokoro leaves around a phrase */
export function trim(x, keepMs = 25) {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const floor = Math.max(0.004, peak * 0.02);
  let a = 0;
  let b = x.length - 1;
  while (a < b && Math.abs(x[a]) < floor) a++;
  while (b > a && Math.abs(x[b]) < floor) b--;
  const keep = Math.round((RATE * keepMs) / 1000);
  return x.slice(Math.max(0, a - keep), Math.min(x.length, b + 1 + keep * 2));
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
 * An audible breath in (or a hiss through the teeth): noise shaped by an open mouth. It swells and
 * stops short, the way a hurried breath does. `level` is its loudness (RMS).
 */
export function breath(seconds, level, seed, size = 1, teeth = false) {
  const n = Math.round(seconds * RATE);
  const rnd = noise(seed);
  const white = new Float32Array(n).map(() => rnd());
  const bands = teeth ? [[4300, 1.6, 1], [6800, 1.4, 0.9]] : [[620, 1.4, 0.7], [1500, 1.8, 1], [2700, 2, 0.75], [4200, 1.6, 0.2]];
  const out = new Float32Array(n);
  for (const [f, q, g] of bands) {
    const y = band(white, f * size, q);
    for (let i = 0; i < n; i++) out[i] += y[i] * g;
  }
  let low = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    // no sizzle above the mouth's own sound
    if (!teeth) out[i] = low += (out[i] - low) * 0.5;
    out[i] *= t < 0.7 ? Math.sin((t / 0.7) * (Math.PI / 2)) ** 1.5 : Math.cos(((t - 0.7) / 0.3) * (Math.PI / 2));
  }
  const r = rms(out) || 1;
  for (let i = 0; i < n; i++) out[i] *= level / r;
  return out;
}

/** The voice of someone running out of air: breathy, and fading toward the end of the phrase. */
export function airy(x, amount, seed) {
  if (!amount) return x;
  const rnd = noise(seed);
  const hiss = band(new Float32Array(x.length).map(() => rnd()), 3200, 0.7);
  const out = new Float32Array(x.length);
  let env = 0;
  for (let i = 0; i < x.length; i++) {
    env += (Math.abs(x[i]) - env) / 240;
    const t = i / x.length;
    const fade = 1 - 0.45 * amount * t * t;
    out[i] = (x[i] * (1 - 0.12 * amount) + hiss[i] * env * amount * (0.5 + 0.7 * t)) * fade;
  }
  return out;
}

/**
 * A groan in the character's own voice: the steadiest moment of a hummed "mmm", held for `seconds`
 * and sinking in pitch. (Asked for a long "mmm", Kokoro says something closer to "no, no, no".)
 */
export function groan(hum, seconds, seed) {
  const win = 960;
  let best = { score: 0, at: 0, period: 0 };
  for (let at = 0; at + win * 2 < hum.length; at += 240) {
    let e = 0;
    for (let i = 0; i < win; i++) e += hum[at + i] ** 2;
    if (e / win < 1e-4) continue;
    for (let p = 75; p <= 330; p++) {
      let xy = 0;
      let yy = 0;
      for (let i = 0; i < win; i++) {
        xy += hum[at + i] * hum[at + i + p];
        yy += hum[at + i + p] ** 2;
      }
      const score = xy / Math.sqrt(e * yy || 1);
      if (score > best.score + 0.01) best = { score, at, period: p };
    }
  }
  if (!best.period) return new Float32Array(0);
  // overlapping two-period grains, from a slightly different period each time so it doesn't buzz
  const { at, period } = best;
  const rnd = noise(seed);
  const n = Math.round(seconds * RATE);
  const out = new Float32Array(n + period * 3);
  const spare = Math.max(1, Math.floor(win / period) - 1);
  for (let pos = 0; pos < n; ) {
    const t = pos / n;
    const from = at + period * Math.floor(((rnd() + 1) / 2) * spare);
    const gain = Math.min(1, t / 0.18) * Math.min(1, (1 - t) / 0.45) * (1 + 0.08 * rnd());
    for (let i = 0; i < period * 2; i++) out[pos + i] += (hum[from + i] ?? 0) * gain * (0.5 - 0.5 * Math.cos((Math.PI * i) / period));
    pos += Math.max(40, Math.round(period * (0.92 + 0.22 * t + 0.012 * rnd())));
  }
  return out.slice(0, n);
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

/**
 * One clip from its phrases. `say(phonemes, speed)` is the model.
 * job = { phrases: [{ ph, breath?, pause? }], pitch, speed, pain: 0-3, air: 0-3, moan?, size }
 */
export async function perform(job, say, seed) {
  const { pain = 0, air = 0, pitch = 1, speed = 1 } = job;
  const size = Math.sqrt(pitch);
  const waver = [0, 0.012, 0.022, 0.032][pain];
  const voice = async (ph, k, s = speed) => repitch(trim(await say(ph, s / pitch)), pitch, waver, seed + k);
  const spoken = [];
  for (const [k, p] of job.phrases.entries()) spoken.push(airy(await voice(p.ph, k), air * 0.13, seed + 100 + k));
  const loud = rms(join(spoken)) || 0.08;
  const parts = [];
  if (job.moan) {
    parts.push(breath(0.3, loud * 0.22, seed + 7, size, true), 0.08);
    const m = groan(await voice(job.moan, 50, 0.75), 0.4 + 0.08 * pain, seed + 9);
    const g = (loud * 0.55) / (rms(m) || 1);
    parts.push(m.map((v) => v * g), 0.16);
  }
  for (const [k, p] of job.phrases.entries()) {
    if (p.pause) parts.push(p.pause);
    if (p.breath) {
      // no two breaths alike
      const vary = 1 + 0.18 * noise(seed + 300 + k)();
      parts.push(breath(p.breath * vary, loud * (0.12 + 0.05 * air) * vary, seed + 200 + k, size), 0.04);
    }
    parts.push(spoken[k]);
  }
  return join(parts);
}
