/**
 * Hints and the route comparison, read from the case's own scoring rules (server/sim/scoring.ts), so
 * they can never disagree with the score. Nothing here writes to the session.
 */
import type { Rule } from '../../content/types';
import { ORDERS } from '../../shared/catalog';
import type { OrderCategory } from '../../shared/types';
import { caseDebrief, dxVerdict, evalRule } from '../../server/sim/scoring';
import type { GameSession, PatientState } from '../../server/sim/session';
import type { CaseRoute, Hint, HintArea, HintLevel, RouteStep } from './study';

const rules = (r: Rule): Rule[] => (r.type === 'any' || r.type === 'all' ? r.rules.flatMap(rules) : r.type === 'if' ? rules(r.then) : [r]);

/** the same rule without its time limit: did it happen at all? */
function untimed(r: Rule): Rule {
  if (r.type === 'any' || r.type === 'all') return { ...r, rules: r.rules.map(untimed) };
  if (r.type === 'if') return { ...r, then: untimed(r.then) };
  if (!('withinMin' in r)) return r;
  const { withinMin: _limit, ...rest } = r;
  return rest as Rule;
}

const limit = (r: Rule): number | undefined => {
  const all = rules(r).flatMap((x) => ('withinMin' in x && x.withinMin !== undefined ? [x.withinMin] : []));
  return all.length ? Math.max(...all) : undefined;
};

const minutes = (p: PatientState, t: number) => Math.max(0, Math.round((t - p.arrivalT) / 60));

/** the first moment the log satisfies the rule (facts and counselling have their own entries in it) */
function achievedAt(s: GameSession, p: PatientState, rule: Rule): number | undefined {
  if (!evalRule(s, p, rule, s.log).ok) return undefined;
  const mine = s.log.filter((e) => e.pid === p.id || e.kind === 'call');
  const said = rules(rule).filter((r) => r.type === 'fact' || r.type === 'counseled');
  if (said.length) {
    // these rules read the patient's state, not the log: take the entry that set it
    const ids = said.flatMap((r) => (r.type === 'fact' ? r.factIds : r.type === 'counseled' ? r.ids : []));
    const hit = mine.find((e) => ids.includes((e.factId ?? e.id)!));
    if (hit) return hit.t;
  }
  // "never did X" holds from the start: it has no moment
  if (rules(rule).some((r) => r.type === 'not')) return undefined;
  for (const e of mine) if (evalRule(s, p, rule, s.log.filter((x) => x.t <= e.t)).ok) return e.t;
  return undefined;
}

export function caseRoute(s: GameSession, p: PatientState): CaseRoute {
  const items = new Map(caseDebrief(s, p).items.filter((i) => i.kind === 'critical').map((i) => [i.id, i]));
  const steps = p.c.scoring.critical.map((c): RouteStep => {
    const item = items.get(c.id)!;
    const at = item.max === 0 ? undefined : achievedAt(s, p, item.ok ? c.rule : untimed(c.rule));
    return {
      id: c.id, label: c.label, points: item.points, max: item.max, targetMin: limit(c.rule), teaching: c.teaching,
      yourMin: at === undefined ? undefined : minutes(p, at),
      status: item.max === 0 ? 'na' : item.ok ? 'done' : at === undefined ? 'missed' : 'late',
    };
  });
  return { patientId: p.id, arrivedAt: p.arrivalT, steps };
}

const ORDER_AREA: Partial<Record<OrderCategory, HintArea>> = { lab: 'tests', imaging: 'tests', ecg: 'ecg', consult: 'consult' };
function areaOf(r: Rule): { area: HintArea; about?: string[] } {
  const first = rules(r)[0];
  switch (first.type) {
    case 'fact': return { area: 'history' };
    case 'exam': return { area: 'exam' };
    case 'consult': case 'called': case 'escalated': return { area: 'consult' };
    case 'ecg_signed': case 'ecg_read': return { area: 'ecg' };
    case 'vitals': return { area: 'monitoring' };
    case 'counseled': return { area: 'counseling' };
    case 'dispo': return { area: 'disposition' };
    case 'dx': return { area: 'diagnosis' };
    case 'order': case 'collected': case 'given': {
      const categories = [...new Set(('codes' in first ? first.codes ?? [] : []).map((c) => ORDERS[c]?.category).filter((x) => x !== undefined))];
      return { area: first.type === 'given' ? 'treatment' : ORDER_AREA[categories[0]] ?? 'treatment', about: categories };
    }
    default: return { area: 'treatment' };
  }
}

/** still worth hinting: not done, can still earn its points, and is something to do (not something to avoid) */
function pending(s: GameSession, p: PatientState) {
  const age = (s.t - p.arrivalT) / 60;
  return p.c.scoring.critical.filter((c) => {
    const v = evalRule(s, p, c.rule, s.log);
    if (v.ok || v.na || rules(c.rule).some((r) => r.type === 'not' || r.type === 'before' || r.type === 'flag')) return false;
    const by = limit(c.rule);
    return by === undefined || age <= by;
  });
}

/**
 * The next step that is missing, told in three degrees: the area, what kind of step it is and by when,
 * the step itself. The diagnosis is never told, at any degree.
 */
export function hintFor(s: GameSession, patientId: string, level: HintLevel, key?: string): Hint {
  const p = s.patients.get(patientId);
  if (!p?.arrived || p.departed) return { key: '', level };
  const todo = pending(s, p);
  // what runs out first, then the order in which the case lists its steps
  todo.sort((a, b) => (limit(a.rule) ?? 1e9) - (limit(b.rule) ?? 1e9));
  const facts = caseDebrief(s, p).keyFacts;
  const missing = facts.find((f) => !f.elicited);
  const few = facts.filter((f) => f.elicited).length < Math.ceil(facts.length / 3);
  const steps: Hint[] = [
    ...(missing ? [{ key: `fact:${missing.label}`, level, area: 'history' as const, about: sources(p, missing.label), label: missing.label }] : []),
    ...todo.map((c) => ({ key: c.id, level, ...areaOf(c.rule), withinMin: limit(c.rule), label: c.label, why: c.teaching })),
    ...(dxVerdict(p, s.settings.lang).verdict === 'none' ? [{ key: 'dx', level, area: 'diagnosis' as const }] : []),
    ...(p.dispo ? [] : [{ key: 'dispo', level, area: 'disposition' as const }]),
  ];
  // the story first; once there is one, whatever is urgent goes before the rest of it
  if (!few && missing && todo.length) steps.splice(todo.length, 0, steps.shift()!);
  const hint = steps.find((h) => h.key === key) ?? steps[0];
  if (!hint) return { key: '', level };
  return {
    key: hint.key, level, area: hint.area,
    ...(level >= 2 ? { about: hint.about, withinMin: hint.withinMin } : {}),
    ...(level >= 3 ? { label: hint.label, why: hint.why } : {}),
  };
}

/** who can tell a key fact */
function sources(p: PatientState, label: string): string[] {
  const knows = (facts: { id: string; key?: boolean; label?: string }[]) => facts.some((f) => f.key && (f.label ?? f.id).replace(/^(Collateral|GP|Patient):\s*/i, '') === label);
  return [
    ...(knows(p.c.persona.facts) ? ['patient'] : []),
    ...(p.c.family && knows(p.c.family.persona.facts) ? ['family'] : []),
    ...((p.c.phoneContacts ?? []).some((c) => knows(c.persona.facts)) ? ['phone'] : []),
  ];
}
