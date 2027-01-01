/** After the shift: first your own account, then the score, your route beside the case's key steps, and the game's debrief. */
import { useEffect, useState } from 'react';
import { clockAt } from '../../shared/types';
import { useStore } from '../../client/src/store';
import { Debrief } from '../../client/src/ui/Debrief';
import type { CaseRoute, DifferentialStep, Reflection, RouteStep, Study } from '../engine/study';
import { autosave } from './engine';
import { updateStudy, usePage } from './state';

/** one account for the whole shift */
const SHIFT = 'shift';
const QUESTIONS: { id: keyof Reflection; label: string; hint: string }[] = [
  { id: 'decided', label: '¿Qué dato lo llevó a decidir?', hint: 'El hallazgo que más movió su confianza, a favor o en contra.' },
  { id: 'discarded', label: '¿Qué descartó y con qué?', hint: 'Una alternativa peligrosa y la prueba o el hallazgo que la hizo improbable.' },
  { id: 'missing', label: '¿Qué haría distinto?', hint: 'Algo que no preguntó, no exploró o hizo tarde.' },
];

export function Result() {
  const study = usePage((s) => s.study);
  useEffect(autosave, [study.reflected]);
  return study.reflected ? <Report study={study} /> : <Reflect study={study} />;
}

function Reflect({ study }: { study: Study }) {
  const [answers, setAnswers] = useState<Reflection>(study.reflections[SHIFT] ?? { decided: '', discarded: '', missing: '' });
  const go = (keep: boolean) => updateStudy((s) => ({ ...s, reflected: true, reflections: keep ? { ...s.reflections, [SHIFT]: answers } : s.reflections }));
  const some = Object.values(answers).some((a) => a.trim());
  return (
    <div className="debrief">
      <form className="reflect" onSubmit={(e) => { e.preventDefault(); go(true); }}>
        <h1>Antes de ver el resultado</h1>
        <p className="dim">Responda con sus palabras. No suma ni resta puntos: lo leerá junto a la respuesta del caso.</p>
        {QUESTIONS.map((q) => (
          <label key={q.id}>{q.label}
            <small className="dim">{q.hint}</small>
            <textarea rows={3} maxLength={1500} value={answers[q.id]} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} />
          </label>
        ))}
        <div className="row-actions">
          <button type="button" className="btn" onClick={() => go(false)}>Omitir</button>
          <button className="btn primary" disabled={!some}>Ver mi resultado</button>
        </div>
      </form>
    </div>
  );
}

function Report({ study }: { study: Study }) {
  const routes = usePage((s) => s.routes);
  const d = useStore((s) => s.debrief);
  const clockStart = useStore((s) => s.view?.clockStart ?? '00:00');
  if (!d) return null;
  const mine = study.reflections[SHIFT];
  return (
    <div className="report">
      <Debrief>
      <section className="learning">
        <p className="notice" role="note">
          <b>Este caso no tiene una revisión médica registrada.</b> Si algo no coincide con su práctica o con una guía vigente, compruébelo en la fuente antes de darlo por bueno.
        </p>
        {d.cases.map((c) => {
          const route = routes.find((r) => r.patientId === c.patientId);
          const steps = study.differentials[c.patientId] ?? [];
          return (
            <article key={c.patientId}>
              <h2>{d.cases.length > 1 ? `Su razonamiento: ${c.name}` : 'Su razonamiento'}</h2>
              {route && <Route route={route} />}
              {steps.length > 0
                ? <Evolution steps={steps} at={(t) => clockAt(clockStart, t)} truth={c.trueDiagnosis} />
                : <p className="dim">No anotó un diagnóstico diferencial. La próxima vez, escriba dos o tres hipótesis antes de pedir estudios: aquí verá cómo cambiaron.</p>}
            </article>
          );
        })}
        {mine && (
          <article>
            <h2>Su reflexión</h2>
            <dl className="mine">{QUESTIONS.filter((q) => mine[q.id].trim()).map((q) => <div key={q.id}><dt>{q.label}</dt><dd>{mine[q.id]}</dd></div>)}</dl>
          </article>
        )}
        {study.mode === 'learn' && <p className="dim">{hintsText(study)}</p>}
      </section>
      </Debrief>
    </div>
  );
}

function hintsText({ hints }: Study): string {
  const steps = new Set(hints.map((h) => `${h.patientId}/${h.key}`)).size;
  if (!steps) return 'No usó pistas.';
  const told = new Set(hints.filter((h) => h.level === 3).map((h) => `${h.patientId}/${h.key}`)).size;
  return `Pidió pistas sobre ${steps === 1 ? 'un paso' : `${steps} pasos`}. Pasos mostrados por completo: ${told}.`;
}

const STATUS: Record<RouteStep['status'], string> = { done: '✓ Hecho', late: '⏱ Tarde', missed: '✗ Faltó', na: 'No aplicó' };
const minutes = (m?: number) => (m === undefined ? '—' : `${m} min`);

function Route({ route }: { route: CaseRoute }) {
  const steps = [...route.steps].sort((a, b) => (a.yourMin ?? 1e9) - (b.yourMin ?? 1e9));
  return (
    <>
      <h3>Su ruta y las acciones clave</h3>
      <div className="scroll-x">
        <table className="route steps">
          <thead><tr><th>Acción clave del caso</th><th>Su tiempo</th><th>Meta</th><th>Resultado</th><th>Puntos</th></tr></thead>
          <tbody>
            {steps.map((s) => (
              <tr key={s.id} className={s.status}>
                <td>{s.label}{s.status !== 'done' && s.status !== 'na' && s.teaching && <small className="dim">{s.teaching}</small>}</td>
                <td className="mono" data-label="Su tiempo">{minutes(s.yourMin)}</td>
                <td className="mono" data-label="Meta">{s.targetMin === undefined ? '—' : `≤ ${s.targetMin} min`}</td>
                <td>{STATUS[s.status]}</td>
                <td className="mono" data-label="Puntos">{s.max ? `${s.points} / ${s.max}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="dim">Los tiempos cuentan desde la llegada del paciente, en el orden en que usted actuó.</p>
    </>
  );
}

/** rows: hypotheses; columns: the moments the list changed */
function Evolution({ steps, at, truth }: { steps: DifferentialStep[]; at(t: number): string; truth: string }) {
  const names = new Map(steps.flatMap((s) => s.list.map((h) => [h.id, h.text] as const)));
  return (
    <>
      <h3>Cómo cambió su diferencial</h3>
      <div className="scroll-x">
        <table className="route evolution">
          <thead><tr><th>Hipótesis</th>{steps.map((s, i) => <th key={i} className="mono">{at(s.t)}</th>)}</tr></thead>
          <tbody>
            {[...names].map(([id, name]) => (
              <tr key={id}>
                <td>{name}</td>
                {steps.map((s, i) => {
                  const h = s.list.find((x) => x.id === id);
                  return <td key={i} className="mono">{!h ? '' : h.discarded ? 'descartada' : `${h.confidence} %`}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p><b>Diagnóstico del caso:</b> {truth}. ¿En qué momento, y con qué dato, debió subir en su lista?</p>
    </>
  );
}
