/** The language the AI doctor writes in: the one of the player who started it (server/observe.ts sets AGENTCLINIC_LANG). */
export const spanish = process.env.AGENTCLINIC_LANG === 'es';

/** added to an AI doctor's instructions */
export const LANGUAGE_RULE = spanish
  ? `

Language: the people watching read Spanish. Write everything you say or type in Spanish: your reasoning before actions, what you say to patients, staff and consultants, escalation reasons, ECG interpretations, notes, discharge instructions and the final reflection. Address patients as "usted" and use natural Latin American Spanish with its usual clinical terms and abbreviations (PA, FC, SpO₂, IAMCEST, TC). Write each diagnosis in Spanish followed by its English name in brackets, e.g. "Apendicitis aguda (acute appendicitis)", because the game scores both. Tool names, ids, codes, doses and other argument values from the catalog stay exactly as the tools give them, in English.`
  : '';
