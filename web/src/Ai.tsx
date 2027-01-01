/** Who speaks for the characters: the script, or an AI with the visitor's own key. */
import { useState } from 'react';
import { AI_SOURCES, type AiProblem, type AiSource } from '../ai';
import { toEngine } from './engine';
import { usePage } from './state';

export const PROBLEMS: Record<AiProblem, string> = {
  key: 'La clave no fue aceptada o no tiene acceso a este modelo. Revísela en la página del proveedor.',
  limit: 'Se alcanzó el límite de uso de esta clave. Espere un momento o revise su plan.',
  busy: 'No hubo respuesta del servicio de IA. Revise la conexión e inténtelo de nuevo.',
  empty: 'La IA no dio una respuesta que se pudiera usar.',
  request: 'El servicio de IA rechazó la petición.',
};
const number = (n: number) => n.toLocaleString('es');

export function AiCharacters() {
  const ai = usePage((s) => s.ai);
  const [source, setSource] = useState<AiSource>('gemini');
  const [key, setKey] = useState('');
  const checking = !ai.on && ai.checking;
  const picked = AI_SOURCES[source];

  if (ai.on) {
    return (
      <section className="card ai row">
        <div>
          <b>{`Personajes con IA: ${AI_SOURCES[ai.source].name}`}</b>
          <div className="dim">{`${ai.model} · ${number(ai.tokens)} tokens usados. La clave se borra al cerrar o recargar esta pestaña.`}</div>
          {ai.problem && <p className="ai-problem" role="alert">{PROBLEMS[ai.problem]}</p>}
        </div>
        <button className="btn" onClick={() => toEngine({ type: 'web_ai', ai: null })}>Volver al guion</button>
      </section>
    );
  }
  return (
    <details className="card ai">
      <summary><b>Personajes con IA (opcional)</b> <span className="dim">Ahora responden con un guion, gratis</span></summary>
      <p>Con una IA puede preguntar con sus palabras. Necesita su propia clave de API; el uso se carga a su cuenta.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          toEngine({ type: 'web_ai', ai: { source, key: key.trim() } });
          setKey('');
        }}
      >
        <label>Proveedor
          <select value={source} onChange={(e) => setSource(e.target.value as AiSource)}>
            {Object.entries(AI_SOURCES).map(([id, s]) => <option key={id} value={id}>{s.name}</option>)}
          </select>
        </label>
        <label className="ai-key">Clave de API
          <input type="password" value={key} autoComplete="off" spellCheck={false} placeholder="Péguela aquí" onChange={(e) => setKey(e.target.value)} />
        </label>
        <button className="btn primary" disabled={!key.trim() || !!checking}>{checking ? 'Comprobando…' : 'Conectar'}</button>
      </form>
      {ai.problem && <p className="ai-problem" role="alert">{PROBLEMS[ai.problem]}</p>}
      <ul className="dim">
        <li><a href={picked.keyUrl} target="_blank" rel="noreferrer">{`Obtener una clave de ${picked.name}`}</a>. {picked.note}</li>
        <li>La clave no se guarda ni se registra: está solo en la memoria de esta pestaña y pasa por el servidor de esta página hacia el proveedor.</li>
        <li>Lo que usted escribe llega al proveedor. <b>No escriba datos de pacientes reales.</b></li>
      </ul>
    </details>
  );
}

/** in the shift's top bar: is the AI speaking, or did the script have to step in? */
export function AiChip() {
  const ai = usePage((s) => s.ai);
  if (!ai.on) return null;
  const name = AI_SOURCES[ai.source].name;
  return <span className={`mode-chip ai-chip${ai.problem ? ' bad' : ''}`} role="status" title={ai.problem ? `${PROBLEMS[ai.problem]} Respondió el guion.` : `${number(ai.tokens)} tokens`}>{ai.problem ? `${name}: falló, respondió el guion` : `◆ ${name}`}</span>;
}
