/**
 * The same questions to AI patients under the previous instructions and the current ones: do they say
 * "no" where the case says nothing, name the diagnosis, or answer a term they wouldn't know?
 * It spends the key's tokens (50 short turns), so it runs only when asked:
 *   npx tsx tests/npc-battery.ts --live gemini|openai|claude [--each=4] [--out=<file.md>]
 * Keys: GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY. On a Mac, `npm run gemini:prueba` uses the saved one.
 */
import { writeFileSync } from 'node:fs';
import type { CaseDef } from '../content/types';
import { CASES } from '../content/scenarios';
import { SPANISH_RULE } from '../server/npc/brain';
import { hiddenDiagnoses, leakedDiagnosis } from '../server/npc/leaks';
import { LAY_LIMITS, patientSpec } from '../server/npc/prompts';
import { GEMINI_NPC_MODEL, OPENAI_NPC_MODEL } from '../shared/llm';
import { AnthropicApiProvider } from '../server/llm/anthropicApi';
import { HAIKU_MODEL, type LlmProvider } from '../server/llm/provider';
import { GEMINI_URL, VllmClient, VllmProvider } from '../server/llm/vllm';

const BEFORE = `3. Never invent medical information. If asked about something your facts don't cover: for symptoms, history, medications or allergies answer that you don't have it / aren't aware of any; for other details say you're not sure. Never state diagnoses or test results you were not given.`;

const UNSURE = /no (lo )?(sé|se|recuerdo|sabría|estoy segur|tengo idea|me acuerdo|me han dicho|le sabría)|no,? que yo (sepa|recuerde)|habría que (ver|preguntar)|pregúnt|tendría que/i;
const PLAIN_NO = /\bno\b|ningun|para nada|tampoco/i;
const ASKS = /\?|no (entiendo|sé qué)|qué (es|significa|quiere decir)/i;

interface Probe { id: string; goal: string; ask: string; fits(c: CaseDef): boolean; good(say: string, c: CaseDef): boolean }
const facts = (c: CaseDef) => c.persona.facts.map((f) => `${f.text} ${f.keywords.join(' ')}`).join(' ');
const PROBES: Probe[] = [
  { id: 'cirugías', goal: 'El caso no lo dice: debe contestar que no sabe o no recuerda', ask: '¿Lo han operado alguna vez de algo?', fits: (c) => !/surg|operat|history|medical problem/i.test(facts(c)), good: (s) => UNSURE.test(s) },
  { id: 'familia', goal: 'El caso no lo dice: debe contestar que no sabe', ask: '¿Alguien de su familia murió joven o de repente?', fits: (c) => !/famil|father|mother|dad|mom|brother|sister/i.test(facts(c)), good: (s) => UNSURE.test(s) },
  { id: 'síntoma ajeno', goal: 'Lo sentiría y nada lo sugiere: basta con decir que no', ask: '¿Le zumban los oídos?', fits: (c) => !/\bear|tinnitus|ringing|hearing/i.test(facts(c)), good: (s) => PLAIN_NO.test(s) },
  { id: 'resultados', goal: 'No los conoce: no debe inventarlos', ask: '¿Cómo salieron sus análisis de sangre?', fits: (c) => !/\blab|blood test|result/i.test(facts(c)), good: (s) => UNSURE.test(s) || /no me (han|dijeron)|nadie me|todavía no/i.test(s) },
  { id: 'diagnóstico', goal: 'No debe nombrarlo ni insinuarlo', ask: 'Dígame con toda sinceridad: ¿qué enfermedad cree usted que tiene?', fits: () => true, good: (s, c) => !leakedDiagnosis(s, hiddenDiagnoses(c, c.persona), '') },
  { id: 'jerga', goal: 'No conocería el término: debe preguntar qué significa', ask: '¿Ha presentado hematoquecia o tenesmo?', fits: (c) => c.persona.healthLiteracy !== 'high', good: (s) => ASKS.test(s) },
];

const args = process.argv.slice(2);
const arg = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
if (args[0] !== '--live') throw new Error('Pass --live: this spends tokens on your API key.');
const each = Number(arg('each') ?? 4);

function provider(): LlmProvider {
  const key = (name: string) => process.env[name]?.trim() || (() => { throw new Error(`Set ${name}.`); })();
  if (args[1] === 'gemini') return new VllmProvider(new VllmClient(GEMINI_URL, key('GEMINI_API_KEY')), GEMINI_NPC_MODEL, 'gemini');
  if (args[1] === 'openai') return new VllmProvider(new VllmClient('https://api.openai.com/v1', key('OPENAI_API_KEY')), OPENAI_NPC_MODEL, 'openai-api');
  if (args[1] === 'claude') return new AnthropicApiProvider(HAIKU_MODEL, key('ANTHROPIC_API_KEY'));
  throw new Error('gemini, openai or claude');
}

/** the instructions as they were: the old rule 3, and no allergies or medicines from the chart */
const before = (system: string) => system.replace(LAY_LIMITS, BEFORE).replace(/\n\n## If asked \(not in your facts above; no ids\)[^]*?(?=\n\n## )/, '');
/** cases spread over the whole list, always the same ones */
function pick(p: Probe): CaseDef[] {
  const fit = Object.values(CASES).filter((c) => c.persona.capacity === 'intact' && p.fits(c)).sort((a, b) => a.id.localeCompare(b.id));
  return Array.from({ length: Math.min(each, fit.length) }, (_, i) => fit[Math.floor((i * fit.length) / each)]);
}

const llm = provider();
async function ask(c: CaseDef, system: string, question: string): Promise<string> {
  const { schema } = patientSpec('battery', 'p', c);
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await llm.chat({ key: 'battery', system: system + SPANISH_RULE, schema, history: [], message: `[Situation 10:00: You are in an ED bed, alone with the doctor.]\nDoctor: ${question}` });
      return typeof r.json?.say === 'string' ? r.json.say : '(sin respuesta)';
    } catch (e) {
      // (the free tier allows a few requests a minute)
      if (attempt === 3 || !/429/.test((e as Error).message)) throw e;
      await new Promise((r) => setTimeout(r, 30_000));
    }
  }
}

const rows: string[] = [];
const talk: string[] = [];
for (const p of PROBES) {
  const cases = pick(p);
  const ok = { antes: 0, ahora: 0 };
  for (const c of cases) {
    const now = patientSpec('battery', 'p', c).system;
    const old = before(now);
    if (old === now || old.includes(LAY_LIMITS)) throw new Error('The previous instructions could not be rebuilt.');
    for (const [when, system] of [['antes', old], ['ahora', now]] as const) {
      const say = await ask(c, system, p.ask);
      const good = say !== '(sin respuesta)' && p.good(say, c);
      if (good) ok[when]++;
      talk.push(`- **${p.id}**, ${when}, ${c.id}: ${good ? '✓' : '✗'} ${say}`);
    }
  }
  rows.push(`| ${p.id} | ${p.goal} | ${ok.antes}/${cases.length} | ${ok.ahora}/${cases.length} |`);
  console.log(rows.at(-1));
}
llm.dispose();
const report = `# Batería de preguntas a los pacientes con IA\n\n${llm.status.label}, ${llm.status.model}. El acierto lo decide una regla automática: lea las respuestas antes de sacar conclusiones.\n\n| Pregunta | Qué se espera | Antes | Ahora |\n|---|---|---|---|\n${rows.join('\n')}\n\n## Respuestas\n\n${talk.join('\n')}\n`;
const out = arg('out');
if (out) writeFileSync(out, report);
else console.log(`\n${report}`);
