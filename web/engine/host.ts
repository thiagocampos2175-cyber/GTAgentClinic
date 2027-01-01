/**
 * The game's engine without its server: one solo shift, played with the same messages as the
 * WebSocket in server/index.ts (start, action, settings, focus, chart, save slots). It runs in a Web
 * Worker (worker.ts) and in Node for the tests. A few messages of its own carry the learning tools.
 *
 * Cases travel to the browser here, answers included: this page is for practice, never for exams.
 */
import { level, SLOT_COUNT, type PlayerSave, type SlotInfo } from '../../shared/saveGame';
import type { ClientMsg, GameSettings, MapSummary, ServerMsg } from '../../shared/types';
import { CASES, SCENARIOS } from '../../content/scenarios';
import { reviewLabel } from '../../content/cases/provenance';
import { caseTextInSpanish } from '../../server/i18n';
import { NpcBrain } from '../../server/npc/brain';
import { debrief } from '../../server/sim/scoring';
import { GameSession } from '../../server/sim/session';
import { ShiftJournal, type ShiftHistory } from '../../server/sim/shiftJournal';
import { findPracticeCases, mapIds, mapSummaries, practiceId } from '../../server/sim/shiftRoster';
import { buildChart, buildView } from '../../server/sim/views';
import { AiFailure, AiProvider, type AiState, type Relay } from './ai';
import type { AiSource } from '../ai';
import { caseRoute, hintFor } from './coach';
import { newStudy, type CaseRoute, type Hint, type HintLevel, type Study, type StudyMode } from './study';

export interface CaseInfo {
  mapId: string;
  /** the id under which the personal best is kept (shared/saveGame.ts); never shown */
  key?: string;
  /** a medical review of this case is on record (for a shift: of all its cases) */
  reviewed: boolean;
}

export type HostMsg =
  | ClientMsg
  | { type: 'web_start_mode'; mode: StudyMode }
  | { type: 'web_study'; study: Study }
  | { type: 'web_hint'; patientId: string; level: HintLevel; key?: string; reqId: string }
  | { type: 'web_search'; query: string; reqId: string }
  | { type: 'web_autosave'; player: PlayerSave }
  | { type: 'web_continue' }
  | { type: 'web_discard' }
  /** characters with AI from now on, or (null) back to the script. The key stays in this object: no save, no log. */
  | { type: 'web_ai'; ai: { source: AiSource; key: string } | null };

export type HostReply =
  | ServerMsg
  | { type: 'web_cases'; cases: CaseInfo[] }
  | { type: 'web_study'; study: Study }
  | { type: 'web_hint'; hint: Hint; reqId: string }
  | { type: 'web_hits'; hits: { mapId: string; diagnosis: string }[]; reqId: string }
  | { type: 'web_routes'; routes: CaseRoute[] }
  | { type: 'web_ai'; state: AiState }
  | { type: 'web_unfinished'; info: SlotInfo | null };

export interface Saved {
  version: 1;
  info: SlotInfo;
  history: ShiftHistory;
  player: PlayerSave;
  study: Study;
  digest: string;
}
/** where saves live: IndexedDB in the browser, a Map in the tests */
export interface SaveStore {
  get(key: string): Promise<Saved | undefined>;
  put(key: string, value: Saved): Promise<void>;
  delete(key: string): Promise<void>;
}

const OWNER = 'browser';
const AUTOSAVE = 'autosave';
const slotKey = (n: number) => `slot-${n}`;
const errorText = (e: unknown) => (e as Error).message;

const reviewed = (c: (typeof CASES)[string]) => !['unreviewed', 'not recorded'].includes(reviewLabel(c.provenance));
function caseInfo(): CaseInfo[] {
  const all = Object.values(CASES);
  const shifts = mapSummaries.filter((m) => m.kind !== 'practice').map((m) => ({
    mapId: m.id, reviewed: (SCENARIOS[m.id] ? SCENARIOS[m.id].patients.map((p) => CASES[p.caseId]) : all).every(reviewed),
  }));
  return [...all.map((c) => ({ mapId: practiceId(c.id), key: c.id, reviewed: reviewed(c) })), ...shifts];
}

export class EngineHost {
  private journal?: ShiftJournal;
  private charts = new Map<string, number>();
  private study: Study = newStudy('learn');
  private nextMode: StudyMode = 'learn';
  private finished = false;
  private lastView = 0;
  private spanish = true;
  private brain = new NpcBrain(null);

  constructor(private emit: (msg: HostReply) => void, private saves: SaveStore, private relay: Relay = async () => { throw new Error('No relay.'); }) {}

  private aiAsked = 0;
  private async useAi(ai: { source: AiSource; key: string } | null) {
    const asked = ++this.aiAsked;
    const tell = (state: AiState) => asked === this.aiAsked && this.send({ type: 'web_ai', state });
    this.brain.provider?.dispose();
    this.brain.provider = null;
    if (!ai) return tell({ on: false });
    tell({ on: false, checking: ai.source });
    const provider = new AiProvider(ai.source, ai.key, this.relay, tell);
    try {
      await provider.check();
      if (asked === this.aiAsked) this.brain.provider = provider;
    } catch (e) {
      tell({ on: false, problem: e instanceof AiFailure ? e.problem : 'busy' });
    }
  }

  /** the game's messages, with the case texts in Spanish as server/index.ts sends them */
  private send(msg: HostReply) {
    this.emit(this.spanish && !msg.type.startsWith('web_') ? caseTextInSpanish(msg, this.session?.settings.units) : msg);
  }

  /** the learning tools' messages hold codes and the player's own words: only the case's texts are translated */
  private text = (s?: string) => (s && this.spanish ? caseTextInSpanish(s, this.session?.settings.units) : s);

  get session(): GameSession | undefined {
    return this.journal?.session;
  }

  async connect(lang: 'en' | 'es') {
    this.spanish = lang === 'es';
    this.send({ type: 'welcome', version: 'web', llm: this.brain.status, online: false, maps: mapSummaries as MapSummary[], tts: 'browser' });
    this.send({ type: 'web_cases', cases: caseInfo() });
    await this.tellUnfinished();
  }

  private async tellUnfinished() {
    this.send({ type: 'web_unfinished', info: (await this.saves.get(AUTOSAVE).catch(() => undefined))?.info ?? null });
  }

  private open(opts: { mapId: string; seed?: number; playerName: string; settings?: Partial<GameSettings>; roster?: ShiftHistory['roster'] }): ShiftJournal {
    const session = new GameSession({
      scenarioId: opts.mapId, roster: opts.roster, seed: opts.seed, playerName: opts.playerName,
      id: 's_' + crypto.randomUUID().replaceAll('-', ''), mode: 'realtime', settings: opts.settings, brain: this.brain,
    });
    return new ShiftJournal(session, OWNER);
  }

  /** from here on this shift's messages reach the page */
  private bind(journal: ShiftJournal) {
    this.journal = journal;
    this.charts.clear();
    this.finished = false;
    journal.session.on((event) => {
      if (this.journal === journal) this.send({ type: 'event', event });
    });
    this.sendView();
    this.send({ type: 'web_study', study: this.study });
    this.checkEnd();
  }

  private sendView() {
    const s = this.session!;
    this.lastView = Date.now();
    s.dirty = false;
    this.send({ type: 'state', view: buildView(s, s.brain.status) });
    for (const [pid, version] of this.charts) {
      const p = s.patients.get(pid);
      if (p && p.version !== version) this.sendChart(pid);
    }
  }

  private sendChart(pid: string) {
    const p = this.session?.patients.get(pid);
    if (!p?.arrived) return;
    this.charts.set(pid, p.version);
    this.send({ type: 'chart', chart: buildChart(this.session!, p) });
  }

  private checkEnd() {
    const s = this.session;
    if (!s?.ended || this.finished) return;
    this.finished = true;
    this.sendView();
    const routes = [...s.patients.values()].filter((p) => p.arrived).map((p) => caseRoute(s, p));
    for (const step of routes.flatMap((r) => r.steps)) Object.assign(step, { label: this.text(step.label), teaching: this.text(step.teaching) });
    this.send({ type: 'web_routes', routes });
    this.send({ type: 'debrief', debrief: debrief(s) });
  }

  /** the realtime loop's step (server/index.ts runs it every 100 ms too); dt in real seconds */
  tick(dt: number) {
    const j = this.journal;
    if (!j) return;
    j.tick(Math.min(1, dt));
    this.checkEnd();
    const quiet = Date.now() - this.lastView;
    if ((j.session.dirty && quiet > 200) || quiet > 1000) this.sendView();
  }

  async handle(msg: HostMsg): Promise<void> {
    const j = this.journal;
    switch (msg.type) {
      case 'web_start_mode':
        this.nextMode = msg.mode;
        return;
      case 'start': {
        if (!mapIds.includes(msg.mapId)) return this.send({ type: 'error', message: `Unknown map ${msg.mapId}` });
        this.study = newStudy(this.nextMode);
        return this.bind(this.open(msg));
      }
      case 'action': {
        if (!j) return this.send({ type: 'error', message: 'No active session.' });
        const result = await j.sequence(async () => {
          try {
            return await j.act(msg.action);
          } catch (e) {
            console.error('[act]', e);
            return { ok: false, message: errorText(e) };
          }
        });
        this.send({ type: 'actionResult', reqId: msg.reqId, result });
        j.session.dirty = true;
        if (this.journal === j) this.checkEnd();
        return;
      }
      case 'settings': {
        if (!j) return;
        const st = { ...msg.settings };
        if (st.timeScale !== undefined) st.timeScale = Math.max(0.5, Math.min(60, st.timeScale));
        // an assessment runs like the shift would: no stopping the clock to think
        if (this.study.mode === 'assess') delete st.paused;
        await j.sequence(() => j.settings(st));
        j.session.dirty = true;
        return;
      }
      case 'focus':
        if (j) await j.sequence(() => j.focus(msg.focus));
        return;
      case 'chart':
        return this.sendChart(msg.patientId);
      case 'leave_solo':
        this.journal = undefined;
        return this.tellUnfinished();
      case 'web_study':
        this.study = msg.study;
        return;
      case 'web_hint': {
        const s = this.session;
        if (!s || this.study.mode !== 'learn') return;
        const hint = hintFor(s, msg.patientId, msg.level, msg.key);
        this.send({ type: 'web_hint', reqId: msg.reqId, hint: { ...hint, label: this.text(hint.label), why: this.text(hint.why) } });
        return;
      }
      case 'web_search':
        return this.send({ type: 'web_hits', reqId: msg.reqId, hits: findPracticeCases(msg.query).map((h) => ({ ...h, diagnosis: this.text(h.diagnosis)! })) });
      case 'web_autosave': {
        if (!j) return;
        // (an ended shift has nothing to continue once its result was seen)
        if (this.finished && this.study.reflected) return this.saves.delete(AUTOSAVE);
        await j.sequence(async () => this.saves.put(AUTOSAVE, this.pack(j, msg.player, 0, j.session.scenario.title)));
        return;
      }
      case 'web_ai':
        return void (await this.useAi(msg.ai));
      case 'web_discard':
        await this.saves.delete(AUTOSAVE);
        return this.tellUnfinished();
      case 'web_continue':
        return this.load(AUTOSAVE);
      case 'slots':
        return this.send({ type: 'slots', slots: await this.list() });
      case 'save_slot': {
        try {
          if (!j) throw new Error('Only your solo shift can be saved.');
          const key = slotKey(this.slot(msg.slot));
          if (((await this.saves.get(key))?.info.revision ?? null) !== msg.revision) throw new Error('This slot changed. Reopen the slot list to see its latest save.');
          const saved = await j.sequence(() => this.pack(j, msg.player, msg.slot, msg.name.trim().slice(0, 60) || j.session.scenario.title));
          await this.saves.put(key, saved);
          this.send({ type: 'slot_saved', info: saved.info });
        } catch (e) {
          this.send({ type: 'slot_error', message: errorText(e) });
        }
        return;
      }
      case 'load_slot':
        return this.load(slotKey(msg.slot));
    }
  }

  private slot(n: number): number {
    if (!Number.isInteger(n) || n < 1 || n > SLOT_COUNT) throw new Error('Choose a valid save slot.');
    return n;
  }

  private async list() {
    return Promise.all(Array.from({ length: SLOT_COUNT }, async (_, i) => (await this.saves.get(slotKey(i + 1)))?.info ?? null));
  }

  private pack(j: ShiftJournal, player: PlayerSave, slot: number, name: string): Saved {
    const s = j.session;
    return {
      version: 1, history: structuredClone(j.history), player, study: this.study, digest: j.digest(),
      info: { slot, name, map: s.scenario.title, clock: s.clock(), ended: s.ended, level: level(player.rotation.xp), date: new Date().toISOString(), revision: crypto.randomUUID() },
    };
  }

  /** a save is the shift's inputs: playing them again rebuilds it exactly (ShiftJournal.restore) */
  private async load(key: string) {
    try {
      const saved = await this.saves.get(key);
      if (!saved) throw new Error('This slot is empty.');
      const j = this.open(saved.history);
      await j.restore(saved.history);
      if (j.digest() !== saved.digest) throw new Error('This save does not match this simulation version.');
      this.study = saved.study;
      this.send({ type: 'slot_loaded', player: saved.player, sessionId: j.session.id });
      this.bind(j);
    } catch (e) {
      this.send({ type: 'slot_error', message: errorText(e) });
      if (key === AUTOSAVE) {
        await this.saves.delete(AUTOSAVE);
        await this.tellUnfinished();
      }
    }
  }
}
