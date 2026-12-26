import { describe, expect, it } from 'vitest';
import caseText from '../content/i18n/es.json';
import { CASES } from '../content/scenarios';
import { pickBrowserVoice } from '../client/src/ui/voicePick';
import { ClaudeCodeProvider } from '../server/llm/claudeCode';
import { CodexProvider } from '../server/llm/codex';
import { VllmClient, VllmProvider } from '../server/llm/vllm';
import { NpcBrain } from '../server/npc/brain';
import { offlineReply, type OfflineCtx } from '../server/npc/offline';
import { patientSpec, type NpcSpec } from '../server/npc/prompts';
import { caseTextInSpanish } from '../server/i18n';
import { dxVerdict } from '../server/sim/scoring';
import type { PatientState } from '../server/sim/session';
import { englishCues } from '../shared/i18n/cues';
import interfaceText from '../shared/i18n/es.json';
import { createTranslator, type Dictionary } from '../shared/i18n/translate';
import { speechText } from '../shared/speechText';

const count = (s: string) => (s.match(/\{n?\}/g) ?? []).join();
const tr = createTranslator(interfaceText as Dictionary);

describe('Spanish dictionaries', () => {
  it.each([['interface', interfaceText], ['cases', caseText]])('%s: every entry is filled in and keeps its placeholders', (_, dict) => {
    const broken = Object.entries(dict as Dictionary).filter(([en, es]) => !es.trim() || count(en) !== count(es));
    expect(broken).toEqual([]);
  });

  it('keeps answers, reports and teaching points out of the dictionary the client ships', () => {
    const shipped = interfaceText as Dictionary;
    for (const id of ['ankle_sprain', 'appendicitis', 'urosepsis_esbl', 'stemi_inferior', 'afib_rvr']) {
      const c = CASES[id];
      for (const secret of [c.title, c.truth.diagnosis.label, c.persona.opening, ...c.persona.facts.map((f) => f.text), ...c.teaching]) expect(shipped[secret], secret).toBeUndefined();
    }
  });

  it('covers everything the people of the two built-in shifts say', () => {
    const say = (en: string) => caseTextInSpanish({ text: en }).text;
    for (const id of ['ankle_sprain', 'appendicitis', 'urosepsis_esbl', 'stemi_inferior', 'afib_rvr']) {
      const c = CASES[id];
      for (const p of [c.persona, c.family?.persona, ...(c.phoneContacts ?? []).map((x) => x.persona)]) {
        if (p) for (const line of [p.opening, p.fallback, ...p.facts.map((f) => f.text)]) expect(say(line), line).not.toBe(line);
      }
    }
  });

  it('leaves Spanish alone: text the server has translated passes through the interface dictionary too', () => {
    const fill = (s: string) => s.replace(/\{n?\}/g, '7');
    const changed = Object.values(caseText as Dictionary).map(fill).filter((s) => tr(s) !== s);
    expect(changed).toEqual([]);
  });
  it('describes every AI connection in Spanish, model name in front', () => {
    const claude = (billing: string) => new ClaudeCodeProvider({ installed: true, loggedIn: true, subscriptionType: billing === 'plan' ? 'pro' : undefined }, 'haiku');
    const api = (source?: 'openai-api' | 'gemini') => new VllmProvider(new VllmClient('http://127.0.0.1:1/v1'), 'm', source);
    for (const p of [new CodexProvider(), claude('plan'), claude('account'), api(), api('openai-api'), api('gemini')]) {
      const { model, detail } = p.status as { model?: string; detail: string };
      const shown = tr(`${model} · ${detail}`);
      expect(shown).not.toMatch(/\b(your|the|are|is|costs|estimated)\b/i);
      p.dispose();
    }
    expect(tr('$0.0018 estimated (partial)')).toBe('$0.0018 estimado (parcial)');
  });
  it('writes age and sex without the ambiguous M (male or "mujer")', () => {
    expect(tr('64M')).toBe('64 ♂');
    expect(tr('81 y F')).toBe('81 años, mujer');
  });
});

describe('translator', () => {
  const t = createTranslator({ 'Walking to {}': 'Caminando a {}', 'Bed {}': 'Cama {}', '{} for {}': '{} para {}', 'No fracture.': 'Sin fractura.', 'Chest pain': 'Dolor torácico' });
  it('fills placeholders and translates what they hold', () => expect(t('Walking to Bed 4')).toBe('Caminando a Cama 4'));
  it('keeps the case, the spaces and a leading icon', () => {
    expect(t(' chest pain ')).toBe(' dolor torácico ');
    expect(t('📍 Bed 2')).toBe('📍 Cama 2');
  });
  it('joins known sentences and leaves unknown ones whole', () => {
    expect(t('No fracture. No fracture.')).toBe('Sin fractura. Sin fractura.');
    expect(t('I waited for my wife')).toBe('I waited for my wife');
  });
  it('leaves ids and codes of a message alone', () => {
    const msg = { npcId: 'Chest pain', code: 'Chest pain', text: 'Chest pain' };
    expect(caseTextInSpanish({ id: 'Chest pain', text: 'Chest pain' })).toEqual({ id: 'Chest pain', text: 'Dolor torácico' });
    expect(caseTextInSpanish(msg)).toMatchObject({ npcId: 'Chest pain', code: 'Chest pain' });
  });
  it('reads a finding behind a label it does not know', () => expect(t('Pressure in both arms: No fracture.')).toBe('Pressure in both arms: Sin fractura.'));
  it('names what an order is in the interface', () => expect(tr('ECG 12-lead')).toMatch(/ECG/));
});

describe('scripted characters asked in Spanish', () => {
  const ctx: OfflineCtx = {
    firstTurn: false,
    lang: 'es',
    beds: [
      { bed: 'bed_4', label: 'Bed 4', lastName: 'Brunner' },
      { bed: 'bed_2', label: 'Bed 2', lastName: 'Keller' },
      { bed: 'bed_3', label: 'Bed 3', lastName: 'Kellner' },
    ],
    defaultBed: 'bed_4',
  };
  const nurse = { kind: 'staff', actionIds: ['verbal_order', 'vitals_now', 'cultures_first', 'stop_med'] } as unknown as NpcSpec;
  const nurseDoes = (es: string) => offlineReply(nurse, englishCues(es), ctx).actions.map((a) => [a.id, a.code, a.patient].filter(Boolean).join(' '));

  it.each([
    ['Administra ceftriaxona 1 g iv a la cama 4, por favor', ['verbal_order ceftriaxone bed_4']],
    ['Pon oxígeno por gafas nasales a la cama 2', ['verbal_order o2_nc bed_2']],
    ['Haz un electrocardiograma a la cama 2', ['verbal_order ecg12 bed_2']],
    ['Pide un lactato y un hemograma para la cama 4', ['verbal_order cbc bed_4', 'verbal_order lactate bed_4']],
    ['Un litro de suero salino para Brunner', ['verbal_order ns_bolus bed_4']],
    ['Saca los hemocultivos antes del antibiótico en la cama 4', ['cultures_first bed_4']],
    ['Toma la temperatura de la señora Brunner', ['vitals_now bed_4']],
    ['¡Para! Ese no es el paciente', ['stop_med']],
    ['Espera, comprueba la pulsera', ['stop_med']],
  ])('carries out "%s"', (es, actions) => expect(nurseDoes(es)).toEqual(actions));

  it.each(['No le pongas nitroglicerina a Keller', 'Ponle meropenem o ceftriaxona', '¿Ya le has puesto el antibiótico?', 'Nunca le des morfina a la cama 2', 'Dale aspirina a la cama 9', 'Ceftriaxona, salvo que sea alérgica'])(
    'gives nothing for "%s"',
    (es) => expect(nurseDoes(es)).toEqual([]),
  );
  it('stops, and never starts, a drug it is told to stop giving', () => {
    for (const es of ['Para de administrar metoprolol', 'Deja de pasar la vancomicina', 'Suspende la heparina', 'Cancela la morfina']) expect(nurseDoes(es), es).toEqual(['stop_med']);
  });

  const asks = (id: string, es: string) => offlineReply(patientSpec('k', 'p', CASES[id]), englishCues(es), { firstTurn: false, lang: 'es' });
  it.each([
    ['ankle_sprain', '¿Tiene alguna alergia?', 'do_allergy'],
    ['ankle_sprain', '¿Pudo apoyar el pie después?', 'do_weight'],
    ['stemi_inferior', '¿Cuándo empezó el dolor?', 'onset'],
    ['stemi_inferior', '¿Ha tomado viagra?', 'pde5'],
    ['appendicitis', '¿Cuándo fue su última regla?', 'mt_lmp'],
    ['appendicitis', '¿Cuándo comió por última vez?', 'mt_last_meal'],
  ])('%s: "%s" gets the fact %s', (id, es, fact) => expect(asks(id, es).revealed).toContain(fact));
  it('hears the advice given in Spanish', () => {
    expect(asks('ankle_sprain', 'No necesita radiografía porque no hay fractura').counseled).toContain('do_no_imaging');
    expect(asks('appendicitis', 'No coma ni beba nada').counseled).toContain('mt_npo_talk');
  });
});

describe('what the player writes in Spanish', () => {
  const verdict = (id: string, dx: string, lang?: 'es') => dxVerdict({ c: CASES[id], diagnoses: [dx] } as unknown as PatientState, lang).verdict;
  it.each([
    ['ankle_sprain', 'Esguince de tobillo derecho'],
    ['appendicitis', 'Apendicitis aguda'],
    ['stemi_inferior', 'IAMCEST inferior'],
    ['stemi_inferior', 'Infarto agudo de miocardio con elevación del ST'],
    ['afib_rvr', 'FA con respuesta ventricular rápida'],
    ['urosepsis_esbl', 'Sepsis de origen urinario'],
  ])('%s: "%s" is a right diagnosis', (id, dx) => {
    expect(verdict(id, dx, 'es')).toBe('correct');
  });
  it('is not lenient with a wrong one', () => expect(verdict('stemi_inferior', 'Pericarditis aguda', 'es')).toBe('incorrect'));
});

describe('Spanish characters and voices', () => {
  it('uses Latin American words, not those of Spain', () => {
    const spain = /(?<!\p{L})(ordenador|m[oó]vil(?=$|\)| del)|coche|aparca\p{L}*|zumo|nevera|taquilla|papelera|box|boxes|ictus|anamnesis|adjunt[oa]|constantes|anal[ií]tica|prescri\p{L}*|gafas|celador|cribado|baloncesto|rat[oó]n|vosotros|vuestr\p{L}*|vale)(?!\p{L})/iu;
    const found = [...Object.entries(interfaceText), ...Object.entries(caseText)].filter(([, es]) => spain.test(es));
    expect(found).toEqual([]);
  });

  it('asks a language model for Spanish only when the player plays in Spanish', async () => {
    const systems: string[] = [];
    const provider = { status: { provider: 'vllm', label: 'test', ok: true }, chat: async (r: { system: string }) => (systems.push(r.system), { json: { say: 'ok', emotion: 'neutral', revealed: [], counseled: [], actions: [] }, text: '', latencyMs: 1 }), forget() {} };
    const brain = new NpcBrain(provider as never);
    const spec = patientSpec('s:pt', 'p', CASES.ankle_sprain);
    const conv = () => ({ key: 'pt', history: [], lines: [] }) as never;
    await brain.reply(spec, conv(), '', 'hola', { firstTurn: true, lang: 'es' });
    await brain.reply(spec, conv(), '', 'hello', { firstTurn: true });
    expect(systems[0]).toMatch(/spoken Latin American Spanish/);
    expect(systems[1]).toBe(spec.system);
  });

  it('picks a Spanish voice of the right sex and accent', () => {
    const voices = [
      { name: 'Samantha', lang: 'en-US' },
      { name: 'Mónica', lang: 'es-ES' },
      { name: 'Paulina', lang: 'es-MX' },
      { name: 'Jorge', lang: 'es-ES' },
      { name: 'Juan', lang: 'es-MX' },
    ];
    expect(pickBrowserVoice(voices, { sex: 'M', lang: 'es-MX' }, 'a')?.name).toBe('Juan');
    expect(pickBrowserVoice(voices, { sex: 'F', lang: 'es-ES' }, 'a')?.name).toBe('Mónica');
    expect(pickBrowserVoice(voices, { sex: 'F', lang: 'en-US' }, 'a')?.name).toBe('Samantha');
  });

  it('reads clinical shorthand aloud in Spanish', () => {
    expect(speechText('*suspira* PA 94/56 tras 5 mg de morfina.', 'es')).toBe('PA 94 sobre 56 tras 5 miligramos de morfina.');
  });
});
