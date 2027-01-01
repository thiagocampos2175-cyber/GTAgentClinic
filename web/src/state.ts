/** What the page knows besides the game's own store (client/src/store.ts): the learning record and the case list's extras. */
import { useSyncExternalStore } from 'react';
import type { SlotInfo } from '../../shared/saveGame';
import type { CaseInfo } from '../engine/host';
import type { AiState } from '../engine/ai';
import { newStudy, recordDifferential, type CaseRoute, type Hypothesis, type Study, type StudyMode } from '../engine/study';
import type { UnitSystem } from '../../shared/types';
import { client } from '../../client/src/net';
import { store } from '../../client/src/store';
import { toEngine } from './engine';

interface PageState {
  mode: StudyMode;
  cases: Map<string, CaseInfo>;
  unfinished: SlotInfo | null;
  study: Study;
  routes: CaseRoute[];
  ai: AiState;
}

/** small choices kept in this browser; without storage they last as long as the page */
export const remembered = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
export const remember = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // no storage
  }
};

const UNITS = 'casos.unidades';
/** SI unless this person chose otherwise */
export const unitsWanted = (): UnitSystem => (remembered(UNITS) === 'US' ? 'US' : 'SI');
export const chooseUnits = (units: UnitSystem) => {
  remember(UNITS, units);
  client.settings({ units });
};

const MODE = 'casos.modo';

let state: PageState = { mode: remembered(MODE) === 'assess' ? 'assess' : 'learn', cases: new Map(), unfinished: null, study: newStudy('learn'), routes: [], ai: { on: false } };
const listeners = new Set<() => void>();

export const page = {
  get: () => state,
  set(patch: Partial<PageState>) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
};
export function usePage<T>(pick: (s: PageState) => T): T {
  const now = () => pick(state);
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), now, now);
}

export function chooseMode(mode: StudyMode) {
  page.set({ mode });
  remember(MODE, mode);
}

/** every change goes to the engine too, which saves it with the shift */
export function updateStudy(change: (s: Study) => Study) {
  const study = change(state.study);
  toEngine({ type: 'web_study', study }); // first: redrawing may ask the engine to save
  page.set({ study });
}

export const setDifferential = (patientId: string, list: Hypothesis[]) =>
  updateStudy((s) => recordDifferential(s, patientId, store.get().view?.t ?? 0, list));
