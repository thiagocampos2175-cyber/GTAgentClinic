/** Choose how to practise and which case. */
import { useEffect, useMemo, useState } from 'react';
import { level, type SlotInfo } from '../../shared/saveGame';
import type { MapSummary } from '../../shared/types';
import { englishCues, plain } from '../../shared/i18n/cues';
import { tr } from '../../client/src/i18n';
import { client } from '../../client/src/net';
import { useStore } from '../../client/src/store';
import type { StudyMode } from '../engine/study';
import { AiCharacters } from './Ai';
import { searchDiagnosis, toEngine } from './engine';
import { chooseMode, page, remember, remembered, unitsWanted, usePage } from './state';

const NAME = 'casos.nombre';
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const DIFFICULTY = { easy: 'Básico', medium: 'Intermedio', hard: 'Avanzado' } as const;
const PAGE = 24;

const MODES: { id: StudyMode; title: string; text: string }[] = [
  { id: 'learn', title: 'Aprendizaje', text: 'Puede pausar y pedir pistas en tres grados. Las pistas quedan anotadas en su informe.' },
  { id: 'assess', title: 'Evaluación', text: 'Sin pistas, sin pausa y sin búsqueda por diagnóstico. El reloj corre como en la guardia.' },
];

export function Home() {
  const maps = useStore((s) => s.maps);
  const rotation = useStore((s) => s.rotation);
  const mode = usePage((s) => s.mode);
  const cases = usePage((s) => s.cases);
  const unfinished = usePage((s) => s.unfinished);
  const [name, setName] = useState(() => remembered(NAME) ?? '');
  const practice = useMemo(() => maps.filter((m) => m.kind === 'practice'), [maps]);
  const shifts = useMemo(() => maps.filter((m) => m.kind !== 'practice'), [maps]);
  const best = (mapId: string) => rotation.best[cases.get(mapId)?.key ?? ''];
  const done = practice.filter((m) => best(m.id) !== undefined).length;

  const start = (mapId: string, seed?: number) => {
    if (page.get().unfinished && !window.confirm('Tiene un caso sin terminar. Si empieza otro, se pierde, salvo que lo haya guardado en una ranura. ¿Empezar de todos modos?')) return;
    remember(NAME, name);
    toEngine({ type: 'web_start_mode', mode });
    client.start(mapId, name.trim() || 'Residente', { units: unitsWanted() }, seed, undefined, true);
  };

  // a shared link (?map=…&seed=…) offers that same shift
  const shared = useMemo(() => {
    const q = new URLSearchParams(location.search);
    const map = maps.find((m) => m.id === q.get('map'));
    const seed = Number(q.get('seed'));
    return map && { map, seed: q.get('seed') && Number.isInteger(seed) ? seed : undefined };
  }, [maps]);

  return (
    <div className="home">
      <div className="home-inner">
        <header className="home-head">
          <div>
            <h1>Práctica de casos clínicos</h1>
            <p>Interrogue, explore, pida estudios, trate y decida. El paciente cambia según lo que usted hace y el tiempo que tarda.</p>
          </div>
          <div className="home-progress">
            <b>Nivel {level(rotation.xp)} · {rotation.xp} XP</b>
            <progress max={100} value={rotation.xp % 100} aria-label="Avance al siguiente nivel" />
            <span className="dim">{`${done} de ${practice.length} casos con destino decidido`}</span>
            <button className="btn small" onClick={() => client.openSlots('load')}>Partidas guardadas</button>
          </div>
        </header>

        <p className="notice" role="note">
          <b>Solo para practicar.</b> 106 de los 111 casos se escribieron con inteligencia artificial (30, a partir de reportes publicados) y <b>ninguno tiene una revisión médica registrada</b>. No lo use para decidir sobre pacientes reales ni como examen. Las guías, los fármacos y los recursos son sobre todo de Estados Unidos.
        </p>

        {unfinished && <Continue info={unfinished} />}
        {shared && (
          <section className="card row">
            <div><b>Le compartieron un caso: {tr(shared.map.title)}</b><div className="dim">Mismos pacientes y misma semilla{shared.seed !== undefined ? ` (${shared.seed})` : ''}.</div></div>
            <button className="btn primary" onClick={() => start(shared.map.id, shared.seed)}>Empezar</button>
          </section>
        )}

        <section>
          <h2>1. Elija cómo practicar</h2>
          <div className="modes" role="radiogroup" aria-label="Modo">
            {MODES.map((m) => (
              <button key={m.id} role="radio" aria-checked={mode === m.id} className={`card mode${mode === m.id ? ' on' : ''}`} onClick={() => chooseMode(m.id)}>
                <b>{m.title}</b>
                <span>{m.text}</span>
              </button>
            ))}
          </div>
          <label className="home-name">Su nombre (opcional)
            <input value={name} maxLength={40} autoComplete="off" placeholder="Residente" onChange={(e) => setName(e.target.value)} />
          </label>
        </section>

        <AiCharacters />

        <CaseList cases={practice} mode={mode} best={best} onStart={start} />

        <section>
          <h2>Guardias con varios pacientes</h2>
          <div className="case-grid">
            {shifts.map((m) => (
              <button key={m.id} className="card case" onClick={() => start(m.id)}>
                <span className="case-title">{tr(m.title)}</span>
                <span className="dim">{tr(m.subtitle)}</span>
                <span className="dim">{tr(m.description)}</span>
                <span className="case-foot"><span className={`diff ${m.difficulty}`}>{DIFFICULTY[m.difficulty]}</span><span className="dim">{m.patients} pacientes</span></span>
              </button>
            ))}
          </div>
        </section>

        <footer className="home-foot dim">
          <p>
            Adaptación en español de <a href="https://github.com/eth-medical-ai-lab/GTAgentClinic" target="_blank" rel="noreferrer">GTAgentClinic</a> (ETH Medical AI Lab y colaboradores), sin revisión de sus autores. Código con licencia <a href="./LICENSE.txt">Apache 2.0</a>; casos con licencia <a href="./LICENSE-CASES.txt">CC BY 4.0</a>. <a href="./NOTICE.txt">Avisos</a>.
          </p>
          <p>Su progreso y sus partidas se guardan solo en este navegador. Sin una IA conectada, los personajes responden con un guion: entienden mejor las preguntas cortas y directas.</p>
        </footer>
      </div>
    </div>
  );
}

function Continue({ info }: { info: SlotInfo }) {
  const [busy, setBusy] = useState(false);
  const problem = useStore((s) => s.slotError);
  useEffect(() => setBusy(false), [problem]);
  return (
    <section className="card row continue">
      <div>
        <b>Caso sin terminar: {tr(info.map)}</b>
        <div className="dim">{info.ended ? 'Falta ver el resultado' : `Iba en las ${info.clock}`} · {new Date(info.date).toLocaleString('es')}</div>
      </div>
      <div className="row-actions">
        <button className="btn" disabled={busy} onClick={() => window.confirm('¿Descartar este caso?') && toEngine({ type: 'web_discard' })}>Descartar</button>
        <button className="btn primary" disabled={busy} onClick={() => { setBusy(true); toEngine({ type: 'web_continue' }); }}>{busy ? 'Abriendo…' : 'Continuar'}</button>
      </div>
    </section>
  );
}

function CaseList({ cases, mode, best, onStart }: { cases: MapSummary[]; mode: StudyMode; best(id: string): number | undefined; onStart(id: string): void }) {
  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [state, setState] = useState('');
  const [wantsDx, setByDx] = useState(false);
  const [hits, setHits] = useState<Map<string, string>>(new Map());
  const [shown, setShown] = useState(PAGE);
  const byDx = wantsDx && mode === 'learn';
  const term = query.trim();
  useEffect(() => {
    if (!byDx || !term) return setHits(new Map());
    let live = true;
    const timer = setTimeout(async () => {
      const found = await searchDiagnosis(englishCues(term.toLowerCase()));
      if (live) setHits(new Map(found.map((h) => [h.mapId, h.diagnosis])));
    }, 150);
    return () => { live = false; clearTimeout(timer); };
  }, [byDx, term]);
  useEffect(() => setShown(PAGE), [term, specialty, difficulty, state, byDx]);

  // the specialty narrows down the diagnosis: an assessment doesn't tell it
  const showsSpecialty = mode === 'learn';
  const specialties = [...new Set(cases.map((c) => c.specialty).filter((s) => s !== undefined))].map((s) => ({ id: s, label: upper(tr(s)) })).sort((a, b) => a.label.localeCompare(b.label, 'es'));
  const matches = cases
    .filter((c) => (!showsSpecialty || !specialty || c.specialty === specialty) && (!difficulty || c.difficulty === difficulty))
    .filter((c) => !state || (state === 'new' ? best(c.id) === undefined : state === 'low' ? (best(c.id) ?? 100) < 70 : best(c.id) !== undefined))
    .filter((c) => (byDx ? !term || hits.has(c.id) : plain(`${c.title} ${tr(c.title)}`).includes(plain(term))))
    .sort((a, b) => tr(a.title).localeCompare(tr(b.title), 'es'));
  const random = () => matches.length && onStart(matches[Math.floor(Math.random() * matches.length)].id);

  return (
    <section>
      <h2>2. Elija un caso</h2>
      <div className="filters">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={byDx ? 'Diagnóstico, p. ej. apendicitis' : 'Motivo de consulta, p. ej. dolor torácico'} aria-label="Buscar un caso" />
        {showsSpecialty && (
          <select value={specialty} onChange={(e) => setSpecialty(e.target.value)} aria-label="Especialidad">
            <option value="">Todas las especialidades</option>
            {specialties.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        )}
        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Dificultad">
          <option value="">Toda dificultad</option>
          {Object.entries(DIFFICULTY).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select value={state} onChange={(e) => setState(e.target.value)} aria-label="Avance">
          <option value="">Hechos y nuevos</option>
          <option value="new">Sin hacer</option>
          <option value="done">Ya hechos</option>
          <option value="low">Por reforzar (menos de 70 %)</option>
        </select>
        <button className="btn" disabled={!matches.length} onClick={random}>🎲 Al azar</button>
      </div>
      {mode === 'learn' && <label className="by-dx"><input type="checkbox" checked={wantsDx} onChange={(e) => setByDx(e.target.checked)} /> Buscar por diagnóstico (revela la respuesta)</label>}
      <p className="dim count" role="status">{matches.length === 1 ? '1 caso' : `${matches.length} casos`}</p>
      <div className="case-grid">
        {matches.slice(0, shown).map((c) => (
          <button key={c.id} className="card case" onClick={() => onStart(c.id)}>
            <span className="case-title">{tr(c.title)}</span>
            {byDx && hits.has(c.id) && <span className="case-dx">{hits.get(c.id)}</span>}
            <span className="dim">{tr(c.description)}</span>
            <span className="case-foot">
              <span className={`diff ${c.difficulty}`}>{DIFFICULTY[c.difficulty]}</span>
              {showsSpecialty && c.specialty && <span className="dim">{upper(tr(c.specialty))}</span>}
              {best(c.id) !== undefined && <span className="best">Su mejor: {best(c.id)} %</span>}
            </span>
          </button>
        ))}
      </div>
      {matches.length > shown && <button className="btn more" onClick={() => setShown(shown + PAGE)}>{`Ver más (${matches.length - shown})`}</button>}
    </section>
  );
}
