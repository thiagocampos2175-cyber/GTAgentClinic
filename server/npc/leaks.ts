/**
 * A prompt asks a character not to give the diagnosis away; this checks it. The characters' notes
 * (counseling items, the attending's brief) name it, so a model can let it slip.
 */
import type { CaseDef, PersonaDef } from '../../content/types';
import { caseTextInSpanish, saysInSpanish } from '../i18n';

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** abbreviations count only in capitals: "MI" is a heart attack, "mi" is Spanish for "my" */
function names(text: string, term: string): boolean {
  const short = term.length <= 4;
  return new RegExp(`(?<![\\p{L}\\d])${escaped(short ? term.toUpperCase() : term)}(?![\\p{L}\\d])`, short ? 'u' : 'iu').test(text) || (!short && saysInSpanish(text, term));
}

/** the case's diagnosis, in the words it accepts, minus those this person's own facts already use */
export function hiddenDiagnoses(c: CaseDef, p?: PersonaDef): string[] {
  const own = (p ? [p.opening, c.presentation.chiefComplaint, ...p.facts.map((f) => f.text)] : []).map((t) => `${t} ${caseTextInSpanish(t)}`).join(' ');
  return [...new Set([c.truth.diagnosis.label, ...c.truth.diagnosis.accept])].filter((t) => !names(own, t));
}

/** a hidden diagnosis that `say` names before anyone else did */
export const leakedDiagnosis = (say: string, hidden: string[], heard: string): string | undefined => hidden.find((t) => names(say, t) && !names(heard, t));
