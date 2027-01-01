/**
 * One thorough, generic play of a practice case, built from what the case itself scores. Used to show
 * that the practice page (web/) and the game give the same result for the same actions and seed.
 */
import type { CaseDef, Rule } from '../content/types';
import type { Action, Debrief } from '../shared/types';
import { NpcBrain } from '../server/npc/brain';
import { debrief } from '../server/sim/scoring';
import { GameSession } from '../server/sim/session';
import { ShiftJournal } from '../server/sim/shiftJournal';
import { practiceId } from '../server/sim/shiftRoster';

export const SEED = 4242;
/** the clock stands still between actions, so time passes only with `wait` and every run is comparable */
export const SETTINGS = { paused: true, lang: 'es' as const };

const QUESTIONS = ['Hola, soy el médico residente. ¿Qué le trae hoy?', '¿Cuándo empezó y qué estaba haciendo?', '¿Puede describir el dolor? ¿Se va a algún lado?', '¿Tiene problemas médicos?', '¿Qué medicamentos toma?', '¿Tiene alergias?', '¿Fuma, bebe o usa drogas?'];
const flat = (r: Rule): Rule[] => (r.type === 'any' || r.type === 'all' ? r.rules.flatMap(flat) : r.type === 'if' ? flat(r.then) : r.type === 'before' ? [...flat(r.first), ...flat(r.then)] : [r]);

/** plays the case in Node and returns what was done, the result and the whole log */
export async function playInNode(c: CaseDef): Promise<{ mapId: string; actions: Action[]; debrief: Debrief; log: string }> {
  const mapId = practiceId(c.id);
  const j = new ShiftJournal(new GameSession({ scenarioId: mapId, seed: SEED, playerName: 'Prueba', mode: 'realtime', settings: SETTINGS, brain: new NpcBrain(null) }), 'test');
  const s = j.session;
  const actions: Action[] = [];
  const act = async (a: Action) => {
    actions.push(a);
    return j.act(a);
  };
  await act({ type: 'wait', minutes: 1 });
  const p = [...s.patients.values()][0];
  const patientId = p.id;
  await act({ type: 'hygiene', kind: 'rub' });
  await act({ type: 'move', to: p.bed });
  for (const text of QUESTIONS) await act({ type: 'talk', npcId: 'pt_' + patientId, text });
  const rules = c.scoring.critical.flatMap((x) => flat(x.rule));
  for (const m of new Set(['cv_heart', 'lung_ausc', 'abd_palpate', ...rules.flatMap((r) => (r.type === 'exam' ? r.maneuvers : []))])) await act({ type: 'examine', patientId, maneuver: m });
  await act({ type: 'order', patientId, code: 'ecg12', priority: 'STAT' });
  for (const code of new Set(rules.flatMap((r) => (r.type === 'order' || r.type === 'collected' || r.type === 'given' ? (r.codes ?? []).slice(0, 2) : [])))) await act({ type: 'order', patientId, code, priority: 'STAT' });
  await act({ type: 'wait', minutes: 25 });
  for (const e of p.ecgs) await act({ type: 'sign_ecg', ecgId: e.id, interpretation: c.truth.diagnosis.label });
  for (const r of rules) if (r.type === 'consult') {
    await act({ type: 'call', contactId: r.contactId, text: '__dial__' });
    await act({ type: 'call', contactId: r.contactId, patientId, text: `Necesito su valoración: ${c.truth.diagnosis.label}. ¿Acepta al paciente?` });
  }
  if (rules.some((r) => r.type === 'escalated')) await act({ type: 'escalate', patientId, mode: 'bedside', reason: 'Necesito ayuda' });
  await act({ type: 'set_diagnoses', patientId, diagnoses: [c.truth.diagnosis.label] });
  await act({ type: 'wait', minutes: 60 });
  await act({ type: 'disposition', patientId, decision: c.truth.dispositions[0], diagnoses: [c.truth.diagnosis.label] });
  await act({ type: 'wait', minutes: 20 });
  if (!s.ended) await act({ type: 'end_shift' });
  return { mapId, actions, debrief: debrief(s), log: JSON.stringify(s.log) };
}
