/** Thinking aloud: the live differential, and hints in learning mode. */
import { useState } from 'react';
import type { PatientBoardRow } from '../../shared/types';
import { client } from '../../client/src/net';
import { store, useStore } from '../../client/src/store';
import type { Hint, HintArea, HintLevel, Hypothesis } from '../engine/study';
import { askHint } from './engine';
import { setDifferential, updateStudy, usePage } from './state';

export function Reasoning({ row }: { row: PatientBoardRow }) {
  const mode = usePage((s) => s.study.mode);
  return (
    <div className="reasoning">
      <Differential pid={row.id} />
      {mode === 'learn' && <Hints key={row.id} pid={row.id} />}
    </div>
  );
}

const newId = () => Math.random().toString(36).slice(2, 9);
const NONE: Hypothesis[] = [];

function Differential({ pid }: { pid: string }) {
  const list = usePage((s) => s.study.differentials[pid]?.at(-1)?.list ?? NONE);
  const dx = useStore((s) => s.charts[pid]?.diagnoses);
  const [text, setText] = useState('');
  const change = (id: string, patch: Partial<Hypothesis>) => setDifferential(pid, list.map((h) => (h.id === id ? { ...h, ...patch } : h)));
  const add = () => {
    const t = text.trim();
    if (!t) return;
    setDifferential(pid, [...list, { id: newId(), text: t, confidence: 50 }]);
    setText('');
  };
  const record = async (h: Hypothesis) => {
    const rest = (dx ?? []).filter((d) => d !== h.text);
    const r = await client.act({ type: 'set_diagnoses', patientId: pid, diagnoses: [h.text, ...rest] });
    store.toast(r.ok ? 'Registrado como diagnóstico principal.' : r.message ?? 'No se pudo registrar.', r.ok ? 'good' : 'warn');
  };
  const order = [...list].sort((a, b) => Number(!!a.discarded) - Number(!!b.discarded) || b.confidence - a.confidence);
  return (
    <section className="card side-card">
      <h2>Diagnóstico diferencial</h2>
      <p className="dim">Anote hipótesis desde el inicio y ajuste su confianza con cada dato. Al final verá cómo cambió.</p>
      <form className="dx-new" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input value={text} maxLength={120} placeholder="Nueva hipótesis…" aria-label="Nueva hipótesis" onChange={(e) => setText(e.target.value)} />
        <button className="btn primary" disabled={!text.trim()}>Añadir</button>
      </form>
      <ul className="hypotheses">
        {order.map((h) => (
          <li key={h.id} className={h.discarded ? 'discarded' : ''}>
            <div className="row-between">
              <b>{dx?.[0] === h.text && <span title="Diagnóstico principal registrado">★ </span>}{h.text}</b>
              <span className="mono">{h.confidence} %</span>
            </div>
            {!h.discarded && <input type="range" min={0} max={100} step={5} value={h.confidence} aria-label={`Confianza en ${h.text}`} onChange={(e) => change(h.id, { confidence: Number(e.target.value) })} />}
            <div className="row-actions">
              {!h.discarded && dx?.[0] !== h.text && <button className="btn small" onClick={() => record(h)}>Registrar como principal</button>}
              <button className="btn small" onClick={() => change(h.id, { discarded: !h.discarded })}>{h.discarded ? 'Reconsiderar' : 'Descartar'}</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

const AREA: Record<HintArea, { first: string; second: string }> = {
  history: { first: 'Falta un dato importante de la historia clínica.', second: 'Pregunte con frases cortas, un tema a la vez.' },
  exam: { first: 'Hay una parte de la exploración que aún no hace y que cambia la conducta.', second: 'Vuelva al motivo de consulta: ¿qué región o sistema no ha explorado?' },
  tests: { first: 'Falta un estudio que ayuda a confirmar o a descartar.', second: '¿Qué hipótesis peligrosa sigue abierta y qué prueba la resuelve?' },
  treatment: { first: 'Falta una medida de tratamiento o de cuidado.', second: '¿Qué necesita este paciente ahora, aunque el diagnóstico no esté cerrado?' },
  consult: { first: 'Este paciente necesita a alguien más.', second: 'Use el teléfono o el botón de pedir ayuda.' },
  ecg: { first: 'Falta algo relacionado con el electrocardiograma.', second: 'Pedirlo no basta: hay que interpretarlo y firmarlo en el expediente.' },
  monitoring: { first: 'Faltan signos vitales.', second: 'Pida una toma completa, incluida la temperatura.' },
  counseling: { first: 'Falta explicarle algo importante al paciente o a su familia.', second: '¿Qué debe saber antes del siguiente paso?' },
  diagnosis: { first: 'Aún no registra un diagnóstico.', second: 'Escriba en Plan el que mejor explica todos los hallazgos.' },
  disposition: { first: 'Falta decidir el destino del paciente.', second: '¿Alta, ingreso, cuidados intensivos, quirófano o traslado? Regístrelo en el expediente.' },
};
const ABOUT: Record<string, string> = {
  patient: 'Lo sabe el paciente.', family: 'Lo sabe la familia.', phone: 'Lo sabe alguien a quien puede llamar.',
  lab: 'Es un estudio de laboratorio.', imaging: 'Es un estudio de imagen.', med: 'Es un medicamento o un líquido intravenoso.',
  nursing: 'Es un cuidado de enfermería.', procedure: 'Es un procedimiento.', ecg: 'Es un electrocardiograma.', supply: 'Es material de apoyo.', consult: 'Es una interconsulta.',
};

function Hints({ pid }: { pid: string }) {
  const [hint, setHint] = useState<Hint | null>(null);
  const [busy, setBusy] = useState(false);
  const used = usePage((s) => new Set(s.study.hints.filter((h) => h.patientId === pid).map((h) => h.key)).size);
  const ask = async (level: HintLevel, key?: string) => {
    setBusy(true);
    const h = await askHint(pid, level, key);
    setBusy(false);
    setHint(h);
    if (h.key) updateStudy((s) => ({ ...s, hints: [...s.hints, { t: store.get().view?.t ?? 0, patientId: pid, key: h.key, level: h.level }] }));
  };
  const text = hint?.area && AREA[hint.area];
  return (
    <section className="card side-card hints">
      <div className="row-between"><h2>Pistas</h2><span className="dim">{used ? `Usadas: ${used}` : 'Ninguna usada'}</span></div>
      {hint && !hint.key && <p>No queda ningún paso pendiente que aún sume puntos. Revise su diagnóstico y termine cuando quiera.</p>}
      {text && (
        <div className="hint" role="status">
          <p>{text.first}</p>
          {hint.level >= 2 && <p>{hint.about?.map((a) => ABOUT[a]).filter(Boolean).join(' ') || text.second}{hint.withinMin ? ` El tiempo cuenta: antes de ${hint.withinMin} min desde la llegada.` : ''}</p>}
          {hint.level >= 3 && <p><b>{hint.label ?? text.second}</b>{hint.why && <span className="dim">{` ${hint.why}`}</span>}</p>}
        </div>
      )}
      <div className="row-actions">
        {hint?.key && hint.level < 3 && <button className="btn small" disabled={busy} onClick={() => ask((hint.level + 1) as HintLevel, hint.key)}>{hint.level === 1 ? 'Más ayuda' : 'Mostrar el paso'}</button>}
        <button className="btn small" disabled={busy} onClick={() => ask(1)}>{hint ? 'Otra pista' : 'Pedir una pista'}</button>
      </div>
    </section>
  );
}
