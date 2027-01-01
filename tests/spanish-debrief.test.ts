/**
 * The debrief as a Spanish player reads it: real shifts, scored by the server, translated and drawn
 * with the client's own components, must hold no English beyond names, codes and references.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CASES } from '../content/scenarios';
import { NpcBrain } from '../server/npc/brain';
import { caseTextInSpanish } from '../server/i18n';
import { debrief, evalRule } from '../server/sim/scoring';
import { GameSession, type LogEntry } from '../server/sim/session';
import { buildView } from '../server/sim/views';
import { ORDER_LIST } from '../shared/catalog';
import { DISPO_LABELS, type Debrief, type Dispo } from '../shared/types';

const ENGLISH = /\b(the|and|of|with|you|your|was|were|is|are|not|for|to|at|on|by|from|before|after|best|given|ordered|signed|never|none|admit|patient|increased|recorded|hides|always|stable|unstable|alarms|bedside|phone|wrong|right|min after|performed|accepted|event|observation|discharge)\b/i;

let draw: (d: Debrief, s: GameSession) => string[];

beforeAll(async () => {
  const location = { search: '?lang=es', href: 'http://localhost/?lang=es', origin: 'http://localhost', hostname: 'localhost', pathname: '/' };
  const storage = new Map<string, string>();
  vi.stubGlobal('location', location);
  vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location, matchMedia: () => ({ matches: false, addEventListener() {} }) }));
  const { store } = await import('../client/src/store');
  const { Debrief: Page } = await import('../client/src/ui/Debrief');
  draw = (d, s) => {
    const out: string[] = [];
    // one case is open at a time: put each one first
    for (const c of d.cases) {
      store.set({ debrief: caseTextInSpanish({ ...d, cases: [c, ...d.cases.filter((x) => x !== c)] }), view: caseTextInSpanish(buildView(s, s.brain.status)) } as never);
      const html = renderToStaticMarkup(createElement(Page));
      out.push(...html.replace(/<ol class="refs">.*?<\/ol>/gs, '').replace(/<style.*?<\/style>/gs, '').split(/<[^>]+>/).map((x) => x.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim()).filter(Boolean));
    }
    return [...new Set(out)];
  };
});

const english = (lines: string[]) => lines.filter((l) => ENGLISH.test(l));

async function shift(scenarioId: string) {
  const s = new GameSession({ scenarioId, seed: 7, playerName: 'Test', mode: 'step', settings: { lang: 'es' }, brain: new NpcBrain(null) });
  await s.act({ type: 'wait', minutes: 45 });
  for (const p of s.patients.values()) {
    if (!p.arrived) continue;
    await s.act({ type: 'escalate', patientId: p.id, mode: 'bedside', reason: 'Me preocupa la presión' });
    await s.act({ type: 'wait', minutes: 15 });
    await s.act({ type: 'escalate', patientId: p.id, mode: 'call' });
  }
  return s;
}

describe('the debrief in Spanish', () => {
  it.each(['orientation', 'night_shift'])('%s: a shift where little was done', async (map) => {
    const s = await shift(map);
    s.end('test');
    expect(english(draw(debrief(s), s))).toEqual([]);
  });

  it.each(['orientation', 'night_shift'])('%s: every score line, detail, outcome and timeline entry there can be', async (map) => {
    const s = await shift(map);
    const patients = [...s.patients.values()].filter((p) => p.arrived);
    const entry = (pid: string, e: Partial<LogEntry>) => ({ t: s.t, pid, ...e }) as LogEntry;
    for (const p of patients) {
      const facts = [p.c.persona, p.c.family?.persona, ...(p.c.phoneContacts ?? []).map((x) => x.persona)].flatMap((x) => x?.facts ?? []);
      for (const f of facts) p.revealed.add(f.id);
      p.diagnoses.push('Sepsis de origen urinario');
      // the debrief lists 40 entries: keep to what this case asks for, and one of each other kind
      s.log.push(entry(p.id, { kind: 'ecg_signed', correct: true }), entry(p.id, { kind: 'dispo', decision: 'admit_stepdown' }), entry(p.id, { kind: 'safety', caught: true }), entry(p.id, { kind: 'safety', caught: false }),
        entry(p.id, { kind: 'given', code: 'metoprolol_iv', byError: 'err_lookalike' }), entry(p.id, { kind: 'given', code: 'ns_bolus', volumeMl: 1000 }), entry(p.id, { kind: 'order', code: 'ecg12', text: 'Protocol (triage)' }));
      for (const flag of ['benzo_delirium', 'beta_blocker_brady', 'ccb_brady', 'foley', 'gp_records', 'lwbs', 'mri_denied', 'nitrate_rv', 'nsvt', 'pcn_reaction', 'perforation', 'septic_shock', 'vf_arrest']) s.log.push(entry(p.id, { kind: 'flag', flag }));
      for (const contactId of ['cards', 'icu', 'hosp', 'surg']) s.log.push(entry(p.id, { kind: 'consult_accept', contactId }));
    }
    s.end('test');
    const d = debrief(s);
    for (const [i, c] of d.cases.entries()) {
      const p = patients[i];
      const sc = p.c.scoring;
      const line = (label: string, detail?: string) => ({ kind: 'critical' as const, label, points: 0, max: 5, ok: false, detail });
      c.items.push(
        ...sc.critical.flatMap((x) => [line(x.label, x.teaching), line(x.label, evalRule(s, p, x.rule, s.log).detail)]),
        ...sc.harms.map((x) => line(x.label, x.teaching)),
        ...sc.lowValue.map((x) => line(`Low-value: ${x.codes.map((k) => ORDER_LIST.find((o) => o.code === k)?.name ?? k).join(', ')}`, x.why)),
        ...['ordered at +5 min', 'given at +12 min', '500 mL given', 'first step never happened', 'second step never happened', 'in the right order', 'wrong order', 'accepted at +5 min', 'accepted late (+90 min)', 'never accepted', '1/3 performed', 'ECG never signed', 'signed at +4 min after arrival', 'Not applicable this time', 'not applicable', ...Object.values(DISPO_LABELS).map((k) => `You chose: ${k}`)].map((x) => line('Estado', x)),
      );
      c.expectedDispositions = Object.keys(DISPO_LABELS) as Dispo[];
      c.items.push(line(`Disposition (best: ${Object.values(DISPO_LABELS).join(' / ')})`));
      c.outcome = `${p.c.truth.outcomeGood} ${p.c.truth.outcomeBad}`;
    }
    expect(english(draw(d, s))).toEqual([]);
  });

  it('knows every case it covers', () => expect(['ankle_sprain', 'appendicitis', 'urosepsis_esbl', 'stemi_inferior', 'afib_rvr'].every((id) => CASES[id])).toBe(true));
});
