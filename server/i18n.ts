/**
 * The Spanish of the case texts (patients' answers, reports, teaching points). It stays on the
 * server like the cases themselves (the client's own dictionary would give the diagnoses away) and
 * is applied to the messages of players who chose Spanish.
 */
import dx from '../content/i18n/dx.es.json';
import es from '../content/i18n/es.json';
import { plain } from '../shared/i18n/cues';
import type { UnitSystem } from '../shared/types';
import { textInSI } from '../shared/units';
import { createTranslator, translateMessage } from '../shared/i18n/translate';

const tr = createTranslator(es);

const trSI = (text: string) => textInSI(tr(text));

/** with SI units chosen, the values inside the texts follow (the charts' own numbers are formatted where they are shown) */
export const caseTextInSpanish = <T>(msg: T, units: UnitSystem = 'US'): T => translateMessage(msg, units === 'SI' ? trSI : tr);

/** how clinicians write in Spanish the diagnoses each case accepts */
const DX = new Map(Object.entries(dx as Record<string, string[]>).map(([en, terms]) => [en, terms.map(dxWords)]));

/** small words, plurals and spelling variants don't change a diagnosis: "fractura abierta del tobillo" */
function dxWords(s: string): string {
  const words = plain(s).replace(/\.º/g, '').split(/[^a-z0-9]+/).filter((w) => w && !/^(de|del|la|el|los|las|en|por|con|a|al)$/.test(w));
  return ` ${words.map((w) => (w.length > 4 ? w.replace(/s$/, '') : w).replace('glucemi', 'glicemi').replace(/^ruptura$/, 'rotura').replace(/^shock$/, 'choque')).join(' ')} `;
}

/** does a diagnosis written in Spanish say this term of the case? */
export const saysInSpanish = (written: string, term: string): boolean => (DX.get(term) ?? []).some((es) => dxWords(written).includes(es));
