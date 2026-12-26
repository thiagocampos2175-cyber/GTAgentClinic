import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { NpcBrain } from '../server/npc/brain';
import { GameSession } from '../server/sim/session';
import { createTts, TtsService } from '../server/tts/index';
import { spokenSpanish } from '../server/tts/spokenSpanish';
import { breathGroups, isEnglish, spanishChunks, spanishJob, strainFrom, strainOf } from '../server/tts/strain';
import { breathe } from '../server/tts/voicefx.mjs';
import { KOKORO_VOICES, SPANISH_SPEAKERS, voiceTraits, type KokoroVoiceId } from '../shared/voices';

const tmp = mkdtempSync(path.join(tmpdir(), 'ac-voces-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const well = { rr: 16, spo2: 98, pain: 0, gcs: 15 };

describe('lines as they are said', () => {
  it('reads numbers, units and abbreviations as words', () => {
    expect(spokenSpanish('Tome 1 tableta cada 8 horas')).toBe('Tome una tableta cada ocho horas');
    expect(spokenSpanish('121 y 21 gramos')).toBe('ciento veintiuno y veintiún gramos');
    expect(spokenSpanish('38.5 °C, 0.05')).toBe('treinta y ocho punto cinco grados, cero punto cero cinco');
    expect(spokenSpanish('1,250')).toBe('mil doscientos cincuenta');
    expect(spokenSpanish('SpO2 88 %')).toBe('saturación de oxígeno ochenta y ocho por ciento');
    expect(spokenSpanish('ECG en la UCI, NO se mueva')).toBe('e ce ge en la uci, no se mueva');
    expect(spokenSpanish('La Dra. Shaw')).toBe('La doctora Shaw');
  });
});

describe('native speakers', () => {
  it('gives every cast voice its own speaker of the same sex, with a recording to imitate', () => {
    const known = JSON.parse(readFileSync(path.join(__dirname, '..', 'voices', 'es', 'speakers.json'), 'utf8')).speakers as Record<string, number[]>;
    const ids = Object.keys(KOKORO_VOICES) as KokoroVoiceId[];
    for (const id of ids) {
      expect(known[SPANISH_SPEAKERS[id]]?.length, id).toBeGreaterThan(0);
      expect(SPANISH_SPEAKERS[id].split('_')[1].toUpperCase(), id).toBe(voiceTraits(id)!.sex);
    }
    const cast = ids.filter((id) => id !== 'af_nicole' && id !== 'am_adam');
    expect(new Set(cast.map((id) => SPANISH_SPEAKERS[id])).size).toBe(26);
  });
});

describe('pain and breathlessness', () => {
  it('follow the vital signs', () => {
    expect(strainFrom(well)).toEqual({ pain: 0, air: 0 });
    expect(strainFrom({ ...well, rr: 23 }).air).toBe(1);
    expect(strainFrom({ ...well, rr: 26, spo2: 95 }).air).toBe(2);
    expect(strainFrom({ ...well, rr: 26, spo2: 88 }).air).toBe(3);
    expect(strainFrom({ ...well, rr: 34 }).air).toBe(3);
    // hypoxia without tachypnea (opioids) is not breathlessness
    expect(strainFrom({ ...well, rr: 8, spo2: 84 }).air).toBe(0);
    expect(strainFrom({ ...well, pain: 9 }).pain).toBe(3);
    expect(strainFrom(well, 'pain').pain).toBe(1);
    expect(strainFrom({ ...well, pain: 9, gcs: 10 }).pain).toBe(1);
  });

  it('breathes where a speaker would', () => {
    expect(breathGroups('Me duele el pecho desde hace dos horas y me falta el aire.', 3)).toEqual(['Me duele', 'el pecho', 'desde hace', 'dos horas', 'y me falta', 'el aire.']);
    const calm = spanishJob('Tome 1 tableta y siéntese.', 'af_heart', { pain: 0, air: 0 });
    expect(calm).toMatchObject({ groups: ['Tome una tableta y siéntese.'], exaggeration: 0.5 });
    expect(calm.breath).toBeUndefined();
    const worse = spanishJob('Me falta el aire.', 'af_heart', { pain: 3, air: 3 });
    expect(worse).toMatchObject({ groups: ['Me falta,', 'el aire.'], exaggeration: 0.75, gasp: true });
    expect(worse.breath).toBeGreaterThan(0);
  });

  it('keeps every word of the line', () => {
    const text = 'Tomé dos pastillas anoche, pero no me hicieron nada. Hoy, al subir las escaleras, tuve que parar tres veces para respirar.';
    for (const air of [0, 1, 2, 3] as const) expect(spanishChunks(text, { pain: 0, air }).flatMap((c) => breathGroups(c, 3)).join(' ')).toBe(text);
  });

  it('breathes in at the gaps, the same way every time, and loses no sound', () => {
    const tone = new Float32Array(24000).map((_, i) => 0.2 * Math.sin((2 * Math.PI * 150 * i) / 24000));
    expect(breathe(tone, [0.5], { air: 0 }, 5)).toBe(tone);
    const run = () => breathe(tone, [0.5], { air: 3, breath: 0.5, gasp: true }, 5);
    const out = run();
    expect(out.length).toBeGreaterThan(24000 * 1.8);
    expect(out).toEqual(run());
    expect(out.every((v) => Number.isFinite(v) && Math.abs(v) < 0.5)).toBe(true);
    // the sound before and after the breath is still there
    const energy = (x: Float32Array) => x.reduce((a, v) => a + v * v, 0);
    expect(energy(out)).toBeGreaterThan(energy(tone) * 0.98);
  });
});

describe('in a Spanish shift', () => {
  const shift = (lang: 'es' | 'en') => {
    const s = new GameSession({ scenarioId: 'orientation', seed: 3, playerName: 'Test', mode: 'step', brain: new NpcBrain(null), settings: { lang } });
    const chatterbox = { dir: path.join(tmp, 'none'), python: '', script: '' };
    const tts = new TtsService('kokoro', { spanish: new TtsService('kokoro', { chatterbox }) });
    tts.status = tts.spanish!.status = 'ready'; // no worker: clips stay queued
    return { s, tts };
  };

  it('reads translated lines in Spanish, and never sends the strain to the client', () => {
    const { s, tts } = shift('es');
    const p = [...s.patients.values()][0];
    p.physio.value = ((v: string) => ({ rr: 34, spo2: 85, pain: 9, gcs: 15 })[v] ?? 0) as typeof p.physio.value;
    p.physio.all = () => ({ rr: 34, spo2: 85, pain: 9, gcs: 15 }) as ReturnType<typeof p.physio.all>;
    const e = { kind: 'speech' as const, npcId: `pt_${p.id}`, name: 'x', text: 'Me duele mucho aquí, doctor.' };
    expect(strainOf(s, e)).toEqual({ pain: 3, air: 3 });
    // a relative on the phone about the same patient has a calm voice
    expect(strainOf(s, { ...e, contactId: 'gp' })).toEqual({ pain: 0, air: 0 });
    const voice = tts.speech(s, e, () => true).voice!;
    expect(voice.clips!.map((c) => c.text).join(' ')).toBe(e.text);
    expect(voice.clips!.every((c) => c.id)).toBe(true);
    expect(Object.keys(voice).sort()).toEqual(['clips', 'id', 'speed']);
    expect(Object.keys(voice.clips![0]).sort()).toEqual(['id', 'text']);
  });

  it('leaves the line to the browser when a slow computer would keep the player waiting', () => {
    const { s, tts } = shift('es');
    const say = (text: string) => tts.speech(s, { kind: 'speech', npcId: 'rn_rosa', name: 'Rosa', text }, () => true).voice!.clips;
    const line = 'Doctor, la paciente de la cama dos ya tiene los resultados del laboratorio y la familia quiere hablar con usted.';
    Object.assign(tts.spanish!.stats, { audioS: 10, synthMs: 7_000 });
    expect(say(line)).toHaveLength(1);
    Object.assign(tts.spanish!.stats, { audioS: 10, synthMs: 40_000 });
    expect(say(`Oiga: ${line}`)).toBeUndefined();
  });

  it('speaks a scripted English line in its Spanish translation', () => {
    const { s, tts } = shift('es');
    const e = { kind: 'speech' as const, npcId: 'rn_rosa', name: 'Rosa', text: "Hi... it really hurts down here on the right. It started around my belly button last night." };
    expect(tts.speech(s, e, () => true).voice!.clips!.map((c) => c.text).join(' ')).toContain('Anoche empezó alrededor del ombligo');
    expect(shift('en').tts.speech(shift('en').s, e, () => true).voice!.clips![0].text).toMatch(/^Hi/);
    expect(isEnglish('Is there anything you want for the pain?')).toBe(true);
    expect(isEnglish('No me duele. Estoy bien.')).toBe(false);
  });
});

/** a stand-in for voices/es/engine.py, run by node: it "loses its way" with the first seed it gets for "Otra vez." */
const ENGINE = `
import { createInterface } from 'node:readline';
const say = (m) => console.log(JSON.stringify(m));
console.log('noise from a library');
say({ type: 'ready', ms: 1 });
let first = true;
createInterface({ input: process.stdin }).on('line', (l) => {
  const m = JSON.parse(l);
  if (m.text.startsWith('Rompe')) process.exit(3);
  if (m.text.startsWith('Nunca')) return say({ type: 'done', id: m.id, pcm: '', gaps: [], stats: { read: false, stop: 'limit' } });
  const lost = m.text.startsWith('Otra') && first;
  if (m.text.startsWith('Otra')) first = false;
  const pcm = new Float32Array(24000).map((_, i) => 0.2 * Math.sin(i / 20));
  say({ type: 'done', id: m.id, pcm: Buffer.from(pcm.buffer).toString('base64'), gaps: m.groups.slice(1).map((_, i) => 0.3 * (i + 1)), stats: { read: !lost, stop: lost ? 'limit' : 'end' } });
});`;

describe('the Spanish voice service', () => {
  const calm = { pain: 0, air: 0 } as const;
  const service = () => {
    const script = path.join(tmp, 'engine.mjs');
    writeFileSync(script, ENGINE);
    return new TtsService('browser', { spanish: new TtsService('kokoro', { chatterbox: { dir: path.join(tmp, 'es'), python: process.execPath, script } }) });
  };

  it('speaks, tries again when the model loses its way, and keeps the clips for the next game', async () => {
    const tts = service();
    try {
      const plain = (await tts.synthesize('Hola, doctor.', 'af_heart', 1, false, calm))!;
      expect(plain.subarray(0, 4).toString()).toBe('RIFF');
      const short = (await tts.synthesize('Me falta el aire, no puedo dormir.', 'af_heart', 1, false, { pain: 0, air: 3 }))!;
      expect(short.length).toBeGreaterThan(plain.length * 1.5); // the breaths
      expect(await tts.synthesize('Otra vez.', 'af_heart', 1, false, calm)).toBeTruthy();
      expect(await tts.synthesize('Nunca termina.', 'af_heart', 1, false, calm)).toBeNull(); // → the browser's voice
      expect(tts.spanish!.stats).toMatchObject({ clips: 3, failed: 1 });
    } finally {
      tts.dispose();
    }
    const next = service();
    try {
      expect(await next.synthesize('Hola, doctor.', 'af_heart', 1, false, calm)).toBeTruthy();
      expect(next.spanish!.stats.clips).toBe(0);
      // the engine dying is not the end of the game's voices, nor of the server
      expect(await next.synthesize('Rompe todo.', 'af_heart', 1, false, calm)).toBeNull();
      expect(await next.synthesize('Buenas noches.', 'af_heart', 1, false, calm)).toBeTruthy();
    } finally {
      next.dispose();
    }
  });

  it('is found where npm run voices:es puts it, with or without Kokoro', () => {
    const cache = path.join(tmp, 'cache');
    expect(createTts(undefined, tmp, cache).spanish).toBeUndefined();
    mkdirSync(path.join(cache, 'voices-es'), { recursive: true });
    writeFileSync(path.join(cache, 'voices-es', 'installed.json'), '{"version":2}');
    const tts = createTts(undefined, tmp, cache);
    expect(tts.mode).toBe('browser');
    expect(tts.spanish!.chatterbox!.python).toBe(path.join(cache, 'voices-es', 'venv', 'bin', 'python'));
    expect(createTts('browser', tmp, cache).spanish).toBeUndefined();
  });
});
