/** The shift without the 3D hospital: the patient in front of you, and everything the game lets you do for them. */
import { useEffect, useState } from 'react';
import { clockAt, dischargeStatus, DISPO_LABELS, lengthOfStay, type NpcView, type PatientBoardRow, type PlayerView } from '../../shared/types';
import { formatBP } from '../../shared/units';
import { client } from '../../client/src/net';
import { store, useStore } from '../../client/src/store';
import { BedsideTab, EscalatePanel, ExamTab, PlanTab, TalkTab } from '../../client/src/ui/NpcPanel';
import { MonitorPanel } from '../../client/src/ui/MonitorPanel';
import { Phone } from '../../client/src/ui/Phone';
import { Ehr } from '../../client/src/ui/ehr/Ehr';
import { AiChip } from './Ai';
import { autosave } from './engine';
import { Reasoning } from './Reasoning';
import { chooseUnits, unitsWanted, usePage } from './state';

type Tab = 'talk' | 'exam' | 'bedside' | 'reason' | 'plan';
const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'talk', icon: '💬', label: 'Conversar' },
  { id: 'exam', icon: '🩺', label: 'Explorar' },
  { id: 'bedside', icon: '📈', label: 'Cabecera' },
  { id: 'reason', icon: '🧠', label: 'Razonar' },
  { id: 'plan', icon: '🗂', label: 'Plan' },
];
const SPEEDS = [1, 3, 6, 12, 24];
const firstName = (row: PatientBoardRow) => row.name.split(', ')[1] ?? row.name;

/** the 3D doctor walks in and out of rooms; here, turning to a patient is walking to them (times and hand hygiene depend on it) */
function goTo(room: string) {
  if (store.get().view?.player.location !== room) void client.act({ type: 'move', to: room });
}

export function Shift() {
  const view = useStore((s) => s.view);
  const panel = useStore((s) => s.panel);
  const charts = useStore((s) => s.charts);
  const [chosen, choose] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('talk');
  const rows = view?.board ?? [];
  const row = rows.find((r) => r.id === chosen) ?? rows.find((r) => r.flowStatus !== 'Departed') ?? rows[0];
  const pid = row?.id;
  const here = row && row.flowStatus !== 'Departed' ? row.bed : undefined;

  useEffect(() => { if (here) goTo(here); }, [here]);
  useEffect(() => { if (pid) client.requestChart(pid); }, [pid]);
  // the clock slows while you talk, read the chart or phone, as in the game
  const focus = panel?.kind === 'ehr' ? 'ehr' : panel?.kind === 'phone' ? 'phone' : tab === 'talk' || tab === 'exam' ? 'chat' : null;
  useEffect(() => client.focus(focus), [focus]);
  // the parts reused from the game open "the tablet" on a person: here that is the conversation tab
  useEffect(() => {
    if (panel?.kind !== 'npc') return;
    store.set({ panel: null });
    setTab('talk');
  }, [panel]);
  // a case begun before this choice, or a saved one, opens in the chosen units too
  const session = view?.sessionId;
  useEffect(() => { if (session && store.get().view?.settings.units !== unitsWanted()) client.settings({ units: unitsWanted() }); }, [session]);
  useEffect(() => { const id = setTimeout(autosave, 1500); return () => clearTimeout(id); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && store.get().panel && !store.get().slotDialog) store.set({ panel: null });
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  if (!view) return <div className="loading">Preparando el caso…</div>;
  return (
    <div className="shift">
      <TopBar view={view} />
      <Pages view={view} />
      {rows.length > 1 && (
        <nav className="patients" aria-label="Pacientes">
          {rows.map((r) => <PatientChip key={r.id} r={r} t={view.t} on={r.id === pid} onClick={() => choose(r.id)} />)}
        </nav>
      )}
      {!row ? <p className="waiting">Todavía no hay pacientes. Avance el reloj o espere a que llegue el primero.</p> : (
        <div className="room">
          <main className="work">
            <PatientHead view={view} row={row} />
            <nav className="tabs" aria-label="Qué hacer">
              {TABS.map((t) => (
                <button key={t.id} className={`tab-${t.id}${tab === t.id ? ' on' : ''}`} aria-current={tab === t.id || undefined} onClick={() => setTab(t.id)}>
                  <span aria-hidden="true">{t.icon}</span>{t.label}
                </button>
              ))}
              <button onClick={() => store.set({ panel: { kind: 'ehr', patientId: row.id } })}>
                <span aria-hidden="true">📋</span>Expediente{row.newResults > 0 && <span className="count-dot">{row.newResults}</span>}
              </button>
            </nav>
            <section className={`pane pane-${tab}`}>
              {tab === 'talk' && <Talk key={row.id} view={view} row={row} />}
              {tab === 'exam' && <ExamTab view={view} pid={row.id} />}
              {tab === 'bedside' && <Bedside view={view} row={row} />}
              {tab === 'plan' && <PlanTab view={view} pid={row.id} />}
              {tab === 'reason' && <Reasoning row={row} />}
            </section>
          </main>
          <aside className="side">
            <MonitorCard view={view} row={row} />
            <Reasoning row={row} />
          </aside>
        </div>
      )}
      {panel?.kind === 'phone' && <Phone initialContact={panel.contactId} />}
      {panel?.kind === 'monitor' && <MonitorPanel bay={panel.bay} />}
      {panel?.kind === 'ehr' && (
        <Ehr
          key={`${panel.patientId}/${panel.section ?? ''}`}
          view={view} charts={charts} units={view.settings.units}
          initialPatientId={panel.patientId} initialSection={panel.section}
          onAction={(a) => client.act(a)} onRequestChart={(id) => client.requestChart(id)} onClose={() => store.set({ panel: null })}
        />
      )}
    </div>
  );
}

function TopBar({ view }: { view: PlayerView }) {
  const mode = usePage((s) => s.study.mode);
  const [ending, setEnding] = useState(false);
  const [more, setMore] = useState(false);
  const st = view.settings;
  const decided = view.board.length > 0 && view.board.every((r) => r.dispo || r.flowStatus === 'Departed');
  return (
    <header className="topbar">
      <div className="top-clock">
        <span className="mono">{clockAt(view.clockStart, view.t)}</span>
        <span className={`mode-chip ${mode}`}>{mode === 'learn' ? 'Aprendizaje' : 'Evaluación'}</span>
        <AiChip />
      </div>
      <div className="top-time">
        {mode === 'learn' && (
          <button className={`btn small${st.paused ? ' primary' : ''}`} onClick={() => client.settings({ paused: !st.paused })}>{st.paused ? '▶ Seguir' : '⏸ Pausa'}</button>
        )}
        <label className="speed" title="Velocidad del reloj">
          <span className="sr">Velocidad del reloj</span>
          <select value={st.timeScale} onChange={(e) => client.settings({ timeScale: Number(e.target.value), ...(mode === 'learn' ? { paused: false } : {}) })}>
            {[...new Set([...SPEEDS, st.timeScale])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{`${x}×`}</option>)}
          </select>
        </label>
        <button className="btn small" title="Adelantar el reloj 10 minutos" onClick={() => client.act({ type: 'wait', minutes: 10 })}>+10 min</button>
      </div>
      <div className="top-actions">
        <button className="btn small" onClick={() => store.set({ panel: { kind: 'phone' } })}>☎ <span className="wide">Teléfono</span></button>
        <button className="btn small" aria-expanded={more} onClick={() => setMore(!more)}>⋯ <span className="sr">Más opciones</span></button>
        {ending ? (
          <span className="ending">
            <button className="btn small danger" onClick={() => client.act({ type: 'end_shift' })}>Sí, terminar</button>
            <button className="btn small" onClick={() => setEnding(false)}>Seguir</button>
          </span>
        ) : <button className={`btn small${decided ? ' primary' : ''}`} onClick={() => setEnding(true)}>Terminar</button>}
      </div>
      {more && (
        <div className="more" onClick={() => setMore(false)}>
          <button className="btn small" onClick={() => client.openSlots('save')}>Guardar partida</button>
          <button className="btn small" onClick={() => client.settings({ tts: !st.tts })}>{st.tts ? '🔊 Voces activadas' : '🔇 Voces desactivadas'}</button>
          <button className="btn small" onClick={() => chooseUnits(st.units === 'US' ? 'SI' : 'US')}>{st.units === 'US' ? 'Unidades: convencionales' : 'Unidades: internacionales'}</button>
          <button className="btn small" onClick={() => { autosave(); client.leaveSolo(); }}>Salir y seguir después</button>
        </div>
      )}
      {st.paused && <p className="paused" role="status">En pausa: el paciente no cambia. Puede leer y pensar con calma.</p>}
    </header>
  );
}

function PatientChip({ r, t, on, onClick }: { r: PatientBoardRow; t: number; on: boolean; onClick(): void }) {
  return (
    <button className={`patient${on ? ' on' : ''}${r.critical ? ' critical' : ''}`} aria-current={on || undefined} onClick={onClick}>
      <span className={`esi esi-${r.esi}`}>{r.esi}</span>
      <span><b>{r.bedLabel}</b> · {r.name.split(',')[0]}<small className="dim">{r.discharge ? dischargeStatus(r.discharge) : r.chiefComplaint} · {Math.round(lengthOfStay(r, t) / 60)} min</small></span>
      {r.newResults > 0 && <span className="count-dot">{r.newResults}</span>}
    </button>
  );
}

function PatientHead({ view, row }: { view: PlayerView; row: PatientBoardRow }) {
  const [help, setHelp] = useState(false);
  const mon = view.monitors[row.bed];
  const visit = view.escalations?.findLast((e) => e.patientId === row.id && e.status === 'en_route');
  return (
    <>
      <div className="pt-head">
        <span className={`esi esi-${row.esi}`} title={`Triaje ESI ${row.esi} (1 = más crítico, 5 = menos urgente)`}>{row.esi}</span>
        <div className="pt-who">
          <h1>{row.name}</h1>
          <p className="dim">{row.age} años · {row.sex === 'F' ? 'Mujer' : 'Hombre'} · {row.bedLabel} · {row.chiefComplaint}</p>
          {(row.discharge || row.dispo) && <p className="pt-dispo">{row.discharge ? dischargeStatus(row.discharge) : DISPO_LABELS[row.dispo!]}</p>}
        </div>
        {mon && (
          <button className="pt-vitals mono" onClick={() => store.set({ panel: { kind: 'monitor', bay: row.bed } })} aria-label="Abrir el monitor">
            <span>FC <b>{mon.hr}</b></span><span>PA <b>{formatBP(mon)}</b></span><span>SpO₂ <b>{mon.spo2}</b></span><span>FR <b>{mon.rr}</b></span>
          </button>
        )}
        <button className={`btn small esc-btn${help ? ' on' : ''}`} aria-expanded={help} onClick={() => setHelp(!help)}>🆘 <span className="wide">Pedir ayuda</span></button>
      </div>
      {row.alerts.map((a) => <p key={a} className="alert">⚠ {a}</p>)}
      {row.precautions && <p className="alert soft">Precauciones: {{ contact: 'contacto (guantes y bata)', droplet: 'gotas (mascarilla)', airborne: 'aire (respirador)' }[row.precautions]}</p>}
      {visit && <p className="alert soft" role="status">🏃 {visit.attendingName} viene en camino{visit.etaT ? ` (llega hacia las ${clockAt(view.clockStart, visit.etaT)})` : ''}.</p>}
      {help && <EscalatePanel view={view} pid={row.id} onDone={() => setHelp(false)} />}
    </>
  );
}

/** who can be spoken to about this patient: they and their family first, then the staff */
function people(view: PlayerView, row: PatientBoardRow): NpcView[] {
  const all = view.npcs.filter((n) => n.talkable && !n.offRecord && n.visible);
  const own = all.filter((n) => n.patientId === row.id && (n.role === 'patient' || n.role === 'family'));
  const staff = all.filter((n) => ['nurse', 'tech', 'attending'].includes(n.role));
  const theirs = (n: NpcView) => n.role === 'nurse' && n.name === row.nurse;
  return [...own, ...staff.filter(theirs), ...staff.filter((n) => !theirs(n))];
}
const ICON: Partial<Record<NpcView['role'], string>> = { patient: '🛏', family: '👥', nurse: '💉', tech: '🧰', attending: '👩‍⚕️' };

function Talk({ view, row }: { view: PlayerView; row: PatientBoardRow }) {
  const who = people(view, row);
  const [id, setId] = useState<string | null>(null);
  const npc = who.find((n) => n.id === id) ?? who[0];
  const seen = (n: NpcView) => view.conversations.find((c) => c.key === n.id);
  if (!npc) return <p className="waiting">{row.flowStatus === 'Departed' ? `${firstName(row)} ya salió de urgencias.` : 'No hay nadie disponible para hablar en este momento. El paciente puede estar en un estudio.'}</p>;
  const coming = npc.role === 'attending' ? view.escalations?.findLast((e) => e.attendingId === npc.id && e.status === 'en_route') : undefined;
  return (
    <>
      <div className="people" role="group" aria-label="Con quién habla">
        {who.map((n) => (
          <button key={n.id} className={`person${n.id === npc.id ? ' on' : ''}`} aria-pressed={n.id === npc.id} onClick={() => setId(n.id)}>
            <span aria-hidden="true">{ICON[n.role]}</span>
            <span>{n.name}<small className="dim">{n.title}</small></span>
            {seen(n)?.typing && <span className="dim">…</span>}
          </button>
        ))}
      </div>
      <TalkTab key={npc.id} npc={npc} conv={seen(npc)} wait={coming ? 'Viene en camino: hable con ella cuando llegue.' : undefined} />
    </>
  );
}

function Bedside({ view, row }: { view: PlayerView; row: PatientBoardRow }) {
  const npc = view.npcs.find((n) => n.patientId === row.id && n.role === 'patient');
  const items = view.items?.filter((i) => i.patientId === row.id) ?? [];
  const [read, setRead] = useState<Record<string, string>>({});
  const { masked, gloved } = view.player;
  const clean = (kind: 'rub' | 'wash' | 'mask_on' | 'mask_off' | 'gloves_on' | 'gloves_off', said: string) => async () => {
    const r = await client.act({ type: 'hygiene', kind });
    store.toast(r.ok ? said : r.message ?? 'No se pudo.', r.ok ? 'good' : 'warn');
  };
  const look = async (id: string) => {
    const r = await client.act({ type: 'inspect', itemId: id });
    setRead((x) => ({ ...x, [id]: r.ok ? (r.text ?? '').replace(/^[^:]+:\s*/, '') : r.message ?? 'No se distingue nada.' }));
  };
  return (
    <div className="bedside-all">
      {npc ? <BedsideTab view={view} npc={npc} /> : <p className="waiting">El paciente no está en la cama en este momento.</p>}
      <div>
        <h2 className="hud-section-title">Manos y protección</h2>
        <p className="dim small-note">Límpiese las manos antes y después de tocar al paciente. Se revisa en el informe, sin puntos.</p>
        <div className="bedside-actions">
          <button className="btn" onClick={clean('rub', 'Manos limpias con alcohol.')}>🧴 Alcohol en gel</button>
          <button className="btn" onClick={clean('wash', 'Manos lavadas con agua y jabón.')}>🚰 Agua y jabón</button>
          <button className={`btn${masked ? ' req-active' : ''}`} onClick={clean(masked ? 'mask_off' : 'mask_on', masked ? 'Mascarilla desechada.' : 'Mascarilla puesta.')}>😷 {masked ? 'Quitar mascarilla' : 'Poner mascarilla'}</button>
          <button className={`btn${gloved ? ' req-active' : ''}`} onClick={clean(gloved ? 'gloves_off' : 'gloves_on', gloved ? 'Guantes desechados. Límpiese las manos.' : 'Guantes puestos.')}>🧤 {gloved ? 'Quitar guantes' : 'Poner guantes'}</button>
        </div>
      </div>
      {items.length > 0 && (
        <div>
          <h2 className="hud-section-title">Pertenencias junto a la cama</h2>
          {items.map((i) => (
            <div key={i.id} className="belonging">
              <div className="row-between">
                <b>{i.label}</b>
                <span className="row-actions">
                  <button className="btn small" onClick={() => look(i.id)}>Revisar</button>
                  <button className="btn small" disabled={i.given} onClick={async () => {
                    const r = await client.act({ type: 'give_item', itemId: i.id });
                    if (!r.ok) store.toast(r.message ?? 'No se pudo entregar.', 'warn');
                  }}>{i.given ? 'Entregado' : 'Entregar'}</button>
                </span>
              </div>
              {read[i.id] && <p>{read[i.id]}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MonitorCard({ view, row }: { view: PlayerView; row: PatientBoardRow }) {
  const mon = view.monitors[row.bed];
  if (!mon) return <section className="card side-card"><b>Sin monitor</b><p className="dim">Pídalo en Cabecera o a enfermería para ver los signos en vivo.</p></section>;
  return (
    <button className="card side-card vitals-card" onClick={() => store.set({ panel: { kind: 'monitor', bay: row.bed } })} title="Abrir el monitor">
      <span className="v-hr">FC<b>{mon.hr}</b></span><span className="v-bp">PA<b>{formatBP(mon)}</b></span>
      <span className="v-sp">SpO₂<b>{mon.spo2}</b></span><span className="v-rr">FR<b>{mon.rr}</b></span>
      {mon.alarm && <span className="v-alarm">⚠ {mon.alarm}</span>}
    </button>
  );
}

function Pages({ view }: { view: PlayerView }) {
  const unread = view.pages.filter((p) => !p.read);
  if (!unread.length) return null;
  return (
    <div className="pages" role="log" aria-label="Avisos">
      {unread.slice(-3).map((p) => (
        <button key={p.id} className={`page-note ${p.priority}`} onClick={() => client.act({ type: 'ack_page', pageId: p.id })}>
          <b>📟 {p.from} · {clockAt(view.clockStart, p.t)}</b><span>{p.text}</span><small>Marcar como leído</small>
        </button>
      ))}
    </div>
  );
}
