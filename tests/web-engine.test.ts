import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CASES } from '../content/scenarios';
import { practiceId } from '../server/sim/shiftRoster';
import { newRotation, type PlayerSave } from '../shared/saveGame';
import type { Debrief } from '../shared/types';
import { EngineHost, type HostReply, type Saved } from '../web/engine/host';
import { newStudy, recordDifferential, type StudyMode } from '../web/engine/study';
import { sha256 } from '../web/shims/sha256';
import { playInNode, SEED, SETTINGS } from './web-actions';

const player: PlayerSave = { rotation: newRotation(), camera: 'first', world: null };

function table(saves = new Map<string, Saved>()) {
  const sent: HostReply[] = [];
  const host = new EngineHost((m) => sent.push(structuredClone(m)), {
    get: async (k) => structuredClone(saves.get(k)), put: async (k, v) => void saves.set(k, structuredClone(v)), delete: async (k) => void saves.delete(k),
  });
  const last = <T extends HostReply['type']>(type: T) => sent.findLast((m) => m.type === type) as Extract<HostReply, { type: T }> | undefined;
  const start = async (mapId: string, mode: StudyMode = 'learn') => {
    await host.handle({ type: 'web_start_mode', mode });
    await host.handle({ type: 'start', mapId, seed: SEED, playerName: 'Prueba', settings: SETTINGS });
  };
  return { host, sent, last, start, saves };
}

describe('the practice page’s engine', () => {
  it('hashes as Node does (the save digest)', () => {
    for (const s of ['', 'abc', 'ñandú 🫀', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'largo '.repeat(5000)]) expect(sha256(s)).toBe(createHash('sha256').update(s).digest('hex'));
  });

  it('gives hints for every case without telling its diagnosis early, and a route that agrees with the score', async () => {
    for (const c of Object.values(CASES)) {
      const t = table();
      await t.start(practiceId(c.id));
      const patientId = t.last('state')!.view.board[0].id;
      for (const level of [1, 2] as const) {
        await t.host.handle({ type: 'web_hint', patientId, level, reqId: 'h' });
        const { hint } = t.last('web_hint')!;
        expect(hint.key, c.id).not.toBe('');
        expect(hint.label ?? hint.why, c.id).toBeUndefined();
      }
      const { actions } = await playInNode(c);
      for (const action of actions) await t.host.handle({ type: 'action', action });
      const d = t.last('debrief')!.debrief;
      const critical = d.cases[0].items.filter((i) => i.kind === 'critical');
      const { steps } = t.last('web_routes')!.routes[0];
      expect(steps.map((s) => s.points), c.id).toEqual(critical.map((i) => i.points));
      for (const s of steps) {
        if (s.status === 'done' && s.targetMin !== undefined && s.yourMin !== undefined) expect(s.yourMin, `${c.id}/${s.id}`).toBeLessThanOrEqual(s.targetMin);
        if (s.status === 'late' && s.targetMin !== undefined) expect(s.yourMin, `${c.id}/${s.id}`).toBeGreaterThanOrEqual(s.targetMin);
      }
    }
  }, 120_000);

  it('continues an unfinished shift exactly, with its learning record', async () => {
    const c = CASES.appendicitis;
    const { mapId, actions, debrief } = await playInNode(c);
    const a = table();
    await a.start(mapId);
    for (const action of actions.slice(0, 15)) await a.host.handle({ type: 'action', action });
    const study = recordDifferential(newStudy('learn'), 'p_thompson', 60, [{ id: 'a', text: 'Apendicitis', confidence: 60 }]);
    await a.host.handle({ type: 'web_study', study });
    await a.host.handle({ type: 'web_autosave', player });

    const b = table(a.saves);
    await b.host.connect('es');
    expect(b.last('web_unfinished')!.info).toMatchObject({ ended: false });
    await b.host.handle({ type: 'web_continue' });
    expect(b.last('web_study')!.study).toEqual(study);
    for (const action of actions.slice(15)) await b.host.handle({ type: 'action', action });
    const d: Debrief = b.last('debrief')!.debrief;
    expect([d.score, d.maxScore]).toEqual([debrief.score, debrief.maxScore]);
    await b.host.handle({ type: 'web_study', study: { ...study, reflected: true } });
    await b.host.handle({ type: 'web_autosave', player });
    expect(b.saves.size).toBe(0);
  });

  it('refuses a stale slot, hints and pauses in an assessment', async () => {
    const t = table();
    await t.start(practiceId('appendicitis'), 'assess');
    await t.host.handle({ type: 'web_hint', patientId: 'p_thompson', level: 3, reqId: 'h' });
    expect(t.last('web_hint')).toBeUndefined();
    await t.host.handle({ type: 'settings', settings: { paused: false, timeScale: 12 } });
    expect(t.host.session!.settings).toMatchObject({ timeScale: 12, paused: true }); // (this test starts paused)
    const save = (revision: string | null) => t.host.handle({ type: 'save_slot', owner: 'x', slot: 1, revision, name: 'Uno', player });
    await save(null);
    expect(t.last('slot_saved')!.info.name).toBe('Uno');
    await save(null);
    expect(t.last('slot_error')).toBeDefined();
  });

  it('keeps one differential step per moment, and every hypothesis ever listed', () => {
    const h = (id: string, confidence: number) => ({ id, text: id, confidence });
    let s = recordDifferential(newStudy('learn'), 'p', 0, [h('a', 50)]);
    s = recordDifferential(s, 'p', 30, [h('a', 60), h('b', 20)]);
    s = recordDifferential(s, 'p', 600, [h('a', 80), h('b', 5)]);
    expect(s.differentials.p.map((x) => x.t)).toEqual([0, 600]);
    expect(s.differentials.p[0].list).toHaveLength(2);
  });

  it('opens every shift, and restores an hour of play quickly', async () => {
    for (const mapId of ['orientation', 'night_shift', 'mixed_shift', 'mixed_roster']) {
      const t = table();
      await t.start(mapId);
      await t.host.handle({ type: 'settings', settings: { paused: false } });
      if (mapId === 'mixed_shift') for (let i = 0; i < 36_000; i++) t.host.tick(0.1);
      else t.host.tick(1);
      await t.host.handle({ type: 'web_autosave', player });
      const at = performance.now();
      await t.host.handle({ type: 'web_continue' });
      expect(t.last('slot_error'), mapId).toBeUndefined();
      console.log(mapId, Math.round(performance.now() - at), 'ms to restore at', t.host.session!.clock());
    }
  });
});
