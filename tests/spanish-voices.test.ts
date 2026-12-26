import { describe, expect, it } from 'vitest';
import { NpcBrain } from '../server/npc/brain';
import { GameSession } from '../server/sim/session';
import { TtsService } from '../server/tts/index';
import { spanishPhonemes, spokenSpanish } from '../server/tts/spanishPhonemes';
import { breathGroups, isEnglish, spanishChunks, spanishJob, strainFrom, strainOf } from '../server/tts/strain';
import { blendStyle, groan, perform, repitch, rms } from '../server/tts/voicefx.mjs';
import { KOKORO_VOICES, SPANISH_VOICES, type KokoroVoiceId } from '../shared/voices';

const well = { rr: 16, spo2: 98, pain: 0, gcs: 15 };

describe('Spanish phonemes', () => {
  // the notation of eSpeak NG es-419 as misaki passes it to Kokoro (secondary stress left out)
  it.each([
    ['me falta el aire', 'me fˈalta el ˈIɾe'],
    ['cabeza', 'kaβˈesa'],
    ['pastilla', 'pastˈijja'],
    ['siento', 'sjˈɛnto'],
    ['electrocardiograma', 'elektɾokaɾðjoɣɾˈama'],
    ['ceftriaxona', 'seftɾiaksˈona'],
    ['jeringa', 'xeɾˈiŋɡa'],
    ['riesgo', 'riˈesɣo'],
    ['apendicitis', 'apendisˈitis'],
    ['corazón', 'koɾasˈon'],
    ['noche', 'nˈoʧe'],
  ])('%s', (text, ph) => expect(spanishPhonemes(text)).toBe(ph));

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

describe('Spanish voices', () => {
  it('gives every cast voice its own recipe, from a Spanish voice of the same sex', () => {
    const ids = Object.keys(KOKORO_VOICES) as KokoroVoiceId[];
    for (const id of ids) {
      const v = SPANISH_VOICES[id];
      expect(v.base[1], id).toBe(id[1]);
      expect(v.pitch).toBeGreaterThan(0.8);
      expect(v.pitch).toBeLessThan(1.2);
    }
    // the three originals are in the cast too
    expect(ids.filter((id) => SPANISH_VOICES[id].mix === 0).map((id) => SPANISH_VOICES[id].base).sort()).toEqual(['ef_dora', 'em_alex', 'em_santa']);
  });

  it('mixes the timbre and keeps the Spanish melody', () => {
    const out = blendStyle(new Float32Array(256).fill(1), new Float32Array(256).fill(3), 0.5);
    expect(out[0]).toBe(2);
    expect(out[127]).toBe(2);
    expect(out[128]).toBe(1);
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
    const calm = spanishJob('Me falta el aire.', 'af_heart', 1, { pain: 0, air: 0 }, true);
    expect(calm.phrases).toEqual([{ ph: 'me fˈalta el ˈIɾe.' }]);
    expect(calm.moan).toBeUndefined();
    const worse = spanishJob('Me falta el aire.', 'af_heart', 1, { pain: 3, air: 3 }, true);
    expect(worse.phrases).toHaveLength(2);
    expect(worse.phrases.every((p) => p.breath)).toBe(true);
    expect(worse.moan).toBeTruthy();
    // one groan per line, not per sentence
    expect(spanishJob('Me duele.', 'af_heart', 1, { pain: 3, air: 0 }, false).moan).toBeUndefined();
  });

  it('keeps every word of the line', () => {
    const text = 'Tomé dos pastillas anoche, pero no me hicieron nada. Hoy, al subir las escaleras, tuve que parar tres veces para respirar.';
    for (const air of [0, 1, 2, 3] as const) expect(spanishChunks(text, { pain: 0, air }).flatMap((c) => breathGroups(c, 3)).join(' ')).toBe(text);
  });

  it('makes sound that is longer when breathless and the same every time', async () => {
    const tone = (hz: number, s: number) => new Float32Array(24000 * s).map((_, i) => 0.2 * Math.sin((2 * Math.PI * hz * i) / 24000));
    const say = async () => tone(150, 0.6);
    const run = (pain: 0 | 3, air: 0 | 3) => perform(spanishJob('Me duele el pecho y me falta el aire.', 'bm_george', 1, { pain, air }, true), say, 5);
    const [calm, short, both, again] = await Promise.all([run(0, 0), run(0, 3), run(3, 3), run(3, 3)]);
    expect(short.length).toBeGreaterThan(calm.length * 2);
    expect(both.length).toBeGreaterThan(short.length);
    expect(both).toEqual(again);
    expect(both.every((v) => Number.isFinite(v) && Math.abs(v) < 1)).toBe(true);
    expect(repitch(tone(150, 1), 1.1).length).toBeCloseTo(24000 / 1.1, -2);
    expect(rms(groan(tone(150, 0.6), 0.5, 1))).toBeGreaterThan(0.05);
  });
});

describe('in a Spanish shift', () => {
  const shift = (lang: 'es' | 'en') => {
    const s = new GameSession({ scenarioId: 'orientation', seed: 3, playerName: 'Test', mode: 'step', brain: new NpcBrain(null), settings: { lang } });
    const tts = new TtsService('kokoro');
    tts.status = 'ready'; // no worker: clips stay queued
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

  it('speaks a scripted English line in its Spanish translation', () => {
    const { s, tts } = shift('es');
    const e = { kind: 'speech' as const, npcId: 'rn_rosa', name: 'Rosa', text: "Hi... it really hurts down here on the right. It started around my belly button last night." };
    expect(tts.speech(s, e, () => true).voice!.clips!.map((c) => c.text).join(' ')).toContain('Anoche empezó alrededor del ombligo');
    expect(shift('en').tts.speech(shift('en').s, e, () => true).voice!.clips![0].text).toMatch(/^Hi/);
    expect(isEnglish('Is there anything you want for the pain?')).toBe(true);
    expect(isEnglish('No me duele. Estoy bien.')).toBe(false);
  });
});
