/**
 * The learning record of a shift: what the player believed and when, and the help they took. It sits
 * beside the simulation and never changes it, so a score here and in the game mean the same.
 */
export type StudyMode = 'learn' | 'assess';

export interface Hypothesis {
  id: string;
  text: string;
  /** 0–100, how likely the player thinks it is */
  confidence: number;
  discarded?: boolean;
}
/** the whole differential as it stood at game time t */
export interface DifferentialStep {
  t: number;
  list: Hypothesis[];
}
export interface Reflection {
  decided: string;
  discarded: string;
  missing: string;
}
export interface HintUse {
  t: number;
  patientId: string;
  key: string;
  level: HintLevel;
}
export type HintLevel = 1 | 2 | 3;

export interface Study {
  mode: StudyMode;
  differentials: Record<string, DifferentialStep[]>;
  hints: HintUse[];
  reflections: Record<string, Reflection>;
  /** the player pressed "see my result" (or skipped the reflection) */
  reflected?: boolean;
}

export const newStudy = (mode: StudyMode): Study => ({ mode, differentials: {}, hints: [], reflections: {} });

/** edits within this many game seconds are one step: typing a word must not fill the history */
const SAME_STEP = 60;

export function recordDifferential(s: Study, patientId: string, t: number, list: Hypothesis[]): Study {
  const steps = s.differentials[patientId] ?? [];
  const last = steps.at(-1);
  // a hypothesis that was there and is gone stays visible in the step where it was
  const merge = last && t - last.t < SAME_STEP && last.list.every((h) => list.some((x) => x.id === h.id));
  const next = [...(merge ? steps.slice(0, -1) : steps), { t: merge ? last.t : t, list }];
  return { ...s, differentials: { ...s.differentials, [patientId]: next } };
}

// ───────────────────────────── what the engine answers ─────────────────────────────

export type HintArea = 'history' | 'exam' | 'tests' | 'treatment' | 'consult' | 'ecg' | 'monitoring' | 'counseling' | 'diagnosis' | 'disposition';
export interface Hint {
  /** stable id of the step it is about; '' when nothing is pending */
  key: string;
  level: HintLevel;
  area?: HintArea;
  /** who knows it, or what kind of study or drug it is (level 2) */
  about?: string[];
  /** minutes after arrival by which it counts (level 2) */
  withinMin?: number;
  /** the step itself (level 3) */
  label?: string;
  why?: string;
}

/** one key action of the case beside what the player did */
export interface RouteStep {
  id: string;
  label: string;
  status: 'done' | 'late' | 'missed' | 'na';
  points: number;
  max: number;
  /** minutes after arrival */
  targetMin?: number;
  yourMin?: number;
  teaching?: string;
}
export interface CaseRoute {
  patientId: string;
  arrivedAt: number;
  steps: RouteStep[];
}
