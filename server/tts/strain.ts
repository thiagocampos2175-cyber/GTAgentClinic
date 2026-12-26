/**
 * What pain and breathlessness do to a patient's Spanish voice. They follow the patient's real
 * state at that moment (treat the pain or the hypoxia and the voice recovers) and are mixed into
 * the audio on the server: the client gets a clip, never the numbers behind it.
 *
 * Breathlessness uses the bands clinicians use for speech in an asthma attack: phrases at 20-30
 * breaths a minute, single words above 30 or with SpO2 under 90% (Management of asthma in adults
 * in primary care, Malays Fam Physician 2018;13(3):20-26, table 6); 25 is the BTS/SIGN mark for
 * "can't complete a sentence". The cases are all adults; children would need other rates.
 *
 * Pain: mean pitch rises (Lautenbacher et al., Pain Rep 2017;2:e597) and speech does not get slower
 * (Gonzales et al., Pain Rep 2025;10:e1293). Here it raises the voice model's own "exaggeration":
 * how much of it is heard is acting, not a measurement.
 */
import { splitSpeech, speechText } from '../../shared/speechText';
import { SPANISH_SPEAKERS, type KokoroVoiceId } from '../../shared/voices';
import type { GameSession } from '../sim/session';
import type { SpeechEvent } from './casting';
import { spokenSpanish, WEAK } from './spokenSpanish';

type Level = 0 | 1 | 2 | 3;

export interface Strain {
  pain: Level;
  /** breathlessness: 1 long phrases, 2 short phrases, 3 two or three words per breath */
  air: Level;
}

export const AT_EASE: Strain = { pain: 0, air: 0 };

export function strainFrom(v: { rr: number; spo2: number; pain: number; gcs: number }, emotion?: string): Strain {
  const air: Level = v.rr > 30 || (v.rr >= 25 && v.spo2 < 90) ? 3 : v.rr >= 25 ? 2 : v.rr >= 22 ? 1 : 0;
  // the character may be hurting because of what is being done to them right now (an examination)
  const pain: Level = v.pain >= 8 ? 3 : v.pain >= 6 ? 2 : v.pain >= 4 || emotion === 'pain' ? 1 : 0;
  // a drowsy patient does not cry out
  return { pain: v.gcs < 13 && pain > 1 ? 1 : pain, air };
}

/** The strain in this line's voice: only a patient speaking in person has any. */
export function strainOf(s: GameSession, e: SpeechEvent): Strain {
  const p = !e.contactId && e.npcId?.startsWith('pt_') ? s.patients.get(e.npcId.slice(3)) : undefined;
  return p ? strainFrom(s.trueVitals(p), e.emotion) : AT_EASE;
}

/** what the worker needs to speak one clip (server/tts/spanishWorker.mjs) */
export interface SpanishJob extends Strain {
  /** the native speaker to imitate (voices/es/speakers.json) */
  speaker: string;
  /** the text as it is said, in breath groups */
  groups: string[];
  /** how intense the voice is: 0.5 = a normal conversation */
  exaggeration: number;
  /** seconds of the breath taken before every group; none = no audible breathing */
  breath?: number;
  /** a breath before the first word too */
  gasp?: boolean;
}

const WORDS_PER_BREATH = [Infinity, 8, 5, 3];

/** "dos | horas" is no place to breathe either */
const COUNT = /^(?:\d[\d.,/]*|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)$/i;

/** Breath groups: never cut after an article or a preposition ("me falta | el aire", not "me falta el | aire"). */
export function breathGroups(text: string, words: number): string[] {
  const out: string[] = [];
  let group: string[] = [];
  let unit: string[] = [];
  const flush = () => {
    if (group.length) out.push(group.join(' '));
    group = [];
  };
  for (const w of text.split(/\s+/).filter(Boolean)) {
    unit.push(w);
    const end = /[.,;:!?…]$/.test(w);
    if (!end && (COUNT.test(w) || WEAK.has(w.toLowerCase().replace(/[^\p{L}]/gu, '')))) continue;
    if (group.length && group.length + unit.length > words) flush();
    group.push(...unit);
    unit = [];
    if (end) flush();
  }
  group.push(...unit);
  flush();
  return out;
}

/** Sentence chunks for a line; someone short of breath gets shorter ones, so the first sound still comes quickly. */
export function spanishChunks(text: string, strain: Strain): string[] {
  const t = speechText(text, 'es');
  if (!t) return [];
  return strain.air >= 2 ? splitSpeech(t, 40, 90, 90) : splitSpeech(t);
}

/** 0.75 is as far as the model goes without losing words */
const EXAGGERATION = [0.5, 0.6, 0.7, 0.75];

export function spanishJob(chunk: string, voice: KokoroVoiceId, strain: Strain): SpanishJob {
  const { pain, air } = strain;
  const said = spokenSpanish(chunk);
  const groups = air ? breathGroups(said, WORDS_PER_BREATH[air]) : [said];
  return {
    speaker: SPANISH_SPEAKERS[voice],
    pain, air,
    // a phrase cut short by the breath keeps its melody up, like a comma
    groups: groups.map((g, i) => (/[.,;:!?…]$/.test(g) || i === groups.length - 1 ? g : `${g},`)),
    exaggeration: Math.max(EXAGGERATION[pain], air >= 2 ? 0.7 : 0),
    ...(air ? { breath: [0, 0.34, 0.42, 0.5][air] } : {}),
    ...(air >= 2 ? { gasp: true } : {}),
  };
}

/** Is this line still in English (a character or a line without a translation)? Then an English voice reads it. */
export function isEnglish(text: string): boolean {
  const count = (re: RegExp) => (text.match(re) ?? []).length;
  const en = count(/\b(?:the|and|you|your|is|are|was|it|it's|of|to|for|with|my|this|that|i'm|don't|have|what|she|he)\b/gi);
  const es = count(/(?<!\p{L})(?:el|la|los|las|de|que|y|en|un|una|es|está|por|con|para|se|le|lo|mi|su|del|al)(?!\p{L})/giu) + count(/[áéíóúñ¿¡]/gi);
  return en > es;
}
