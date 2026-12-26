/**
 * The Spanish of the case texts (patients' answers, reports, teaching points). It stays on the
 * server like the cases themselves (the client's own dictionary would give the diagnoses away) and
 * is applied to the messages of players who chose Spanish.
 */
import es from '../content/i18n/es.json';
import { createTranslator, translateMessage } from '../shared/i18n/translate';

const tr = createTranslator(es);

export const caseTextInSpanish = <T>(msg: T): T => translateMessage(msg, tr);
