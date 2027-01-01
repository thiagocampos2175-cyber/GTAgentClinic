/**
 * The practice page, played by hand in Chromium at desktop and phone size: a whole case with its
 * learning tools, a save, an unfinished case after a reload, and a shift with several patients.
 *   npm run build:web && npx tsx tests/web-e2e.ts [--shots=<dir>] [--scale=2]
 * CHROMIUM=<path> uses a browser that Playwright didn't download itself.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright';
import { preview } from 'vite';

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const shots = arg('shots');
if (shots) mkdirSync(shots, { recursive: true });
const server = await preview({ configFile: 'vite.web.config.ts', preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
const url = server.resolvedUrls!.local[0];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });

const SIZES = { computadora: { width: 1360, height: 850 }, celular: { width: 390, height: 844 } };
try {
  await Promise.all(Object.entries(SIZES).map(([name, viewport]) => play(name, viewport)));
  console.log('ok');
} finally {
  await browser.close();
  await server.close();
}

/** category labels wider than their box, and any result left in conventional units (SI is this page's default) */
function faults(): string[] {
  const wide = [...document.querySelectorAll<HTMLElement>('.ehr-cat')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth).map((e) => e.textContent!);
  return [...new Set([...wide, ...(document.body.innerText.match(/.{0,30}(?:mg\/d[lL]|\bg\/d[lL]|°F|mEq|ng\/mL|pg\/mL|ng\/dL)/g) ?? [])])];
}

async function play(name: string, viewport: { width: number; height: number }) {
  const phone = viewport.width < 700;
  const context = await browser.newContext({ viewport, locale: 'es-MX', hasTouch: phone, isMobile: phone, deviceScaleFactor: Number(arg('scale') ?? 1) });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('dialog', (d) => void d.accept());
  let n = 0;
  const shot = async (label: string) => {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(wide <= 0, `${name}/${label}: the page is ${wide} px too wide`);
    assert.deepEqual(await page.evaluate(faults), [], `${name}/${label}: labels over their neighbours, or US units`);
    if (shots) await page.screenshot({ path: `${shots}/${name}-${String(++n).padStart(2, '0')}-${label}.png` });
  };
  const button = (text: string | RegExp) => page.getByRole('button', { name: text }).first();
  const tab = (text: string) => page.locator('.tabs button', { hasText: text }).click();
  const reason = async () => { if (await page.locator('.tab-reason').isVisible()) await tab('Razonar'); };

  // characters with AI: the relay is a stand-in here (tests/web-ai.test.ts covers the real one)
  let refuse = true;
  const asked: { system: string; message: string }[] = [];
  await context.route('**/api/npc', async (route) => {
    const body = route.request().postDataJSON() as { op: string; system: string; message: string };
    assert.equal(route.request().headers()['x-llm-key'], 'clave-de-prueba');
    if (body.op === 'chat') asked.push(body);
    const say = 'Anoche, como a las ocho, y ahora me duele abajo a la derecha.';
    await route.fulfill({ json: refuse ? { ok: false, problem: 'key' } : { ok: true, model: 'modelo-de-prueba', ...(body.op === 'chat' ? { result: { json: { say, emotion: 'pain', revealed: [], counseled: [], actions: [] }, text: '', latencyMs: 5, usage: { inputTokens: 1000, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 } } } : {}) } });
  });

  // choose appendicitis by its diagnosis (learning mode only)
  await page.goto(url);
  await page.locator('.case').first().waitFor();
  await shot('inicio');
  await page.locator('.ai summary').click();
  const connect = async () => { await page.locator('.ai input').fill('clave-de-prueba'); await button('Conectar').click(); };
  await connect();
  await page.locator('.ai-problem').waitFor();
  refuse = false;
  await shot('ia');
  await connect();
  await page.locator('.ai', { hasText: 'modelo-de-prueba' }).waitFor();
  await page.getByText('Buscar por diagnóstico').click();
  await page.getByLabel('Buscar un caso').fill('apendicitis');
  await page.locator('.case-dx').first().waitFor();
  await page.locator('.case', { has: page.locator('.case-dx') }).filter({ hasText: /24|apendicitis/i }).first().click();

  // the patient: conversation, exam, bedside
  await page.locator('.pt-who h1').waitFor();
  await page.locator('.person').first().waitFor();
  await page.locator('.quick .chip').first().click();
  await page.locator('.bubble.npc .bubble-name').first().waitFor();
  await page.getByPlaceholder(/Habla|Conversa|Di/).first().fill('¿Cuándo fue su última regla?');
  await page.keyboard.press('Enter');
  await page.locator('.bubble.npc', { hasText: 'me duele abajo a la derecha' }).first().waitFor();
  await page.waitForTimeout(3500);
  assert.ok(asked.some((a) => a.message.includes('última regla')), 'the question reaches the AI');
  assert.equal(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]).includes('clave-de-prueba')), false, 'the key is not stored');
  await shot('conversar');
  await tab('Explorar');
  await page.locator('.exam-filter').fill('abdomen');
  await page.locator('.exam-btn').nth(1).click();
  await page.locator('.finding').first().waitFor();
  await shot('explorar');
  await tab('Cabecera');
  await button(/Alcohol en gel/).click();
  await page.locator('.bedside-actions .btn').nth(1).click();
  await shot('cabecera');

  // the differential and a hint in its three degrees
  await reason();
  for (const h of ['Apendicitis aguda', 'Embarazo ectópico']) {
    await page.locator('.dx-new input:visible').fill(h);
    await page.keyboard.press('Enter');
  }
  await page.locator('.hypotheses:visible input[type=range]').first().fill('75');
  await page.getByRole('button', { name: 'Pedir una pista' }).locator('visible=true').click();
  await page.getByRole('button', { name: 'Más ayuda' }).locator('visible=true').click();
  await page.getByRole('button', { name: 'Mostrar el paso' }).locator('visible=true').click();
  await page.locator('.hint:visible p').nth(2).waitFor();
  await shot('razonar');
  await page.getByRole('button', { name: 'Registrar como principal' }).locator('visible=true').first().click();
  await page.locator('.hypotheses:visible').getByText('★').waitFor();

  // the chart and an order
  await tab('Expediente');
  await page.locator('.ehr-neworder').click();
  await page.locator('.ehr-oe-search').fill('in'); // every kind of label, INTERCONSULTA the longest
  await page.locator('.ehr-cat-consult').first().waitFor();
  await shot('buscar-indicaciones');
  await page.locator('.ehr-oe-search').fill('metab');
  await page.locator('.ehr-oe-res').first().click();
  await page.locator('.ehr-oe-mid .ehr-btn.primary').first().click();
  await page.locator('.ehr-oe-search').fill('embarazo');
  await page.locator('.ehr-oe-res').first().click();
  await shot('ordenes');
  await page.locator('.ehr-oe-mid .ehr-btn.primary').first().click();
  await page.locator('.ehr-oe-cart-foot .sign').click();
  await page.locator('.ehr-oe').waitFor({ state: 'detached' });
  await shot('expediente');
  await page.locator('.ehr-x').first().click();

  // the phone
  await button(/Teléfono|☎/).click();
  await page.locator('.contact').first().waitFor();
  await shot('telefono');
  await page.locator('.contact').first().click();
  await page.locator('.phone .bubble').first().waitFor();
  await page.locator('.phone .close-x').click();

  // leave, reload, come back: the same shift, with the learning record
  const t = () => page.evaluate(() => document.querySelector('.top-clock .mono')!.textContent!);
  await button('+10 min').click();
  for (let i = 0; i < 6; i++) await button('+10 min').click();
  await tab('Expediente');
  await page.locator('.ehr-navb', { hasText: 'Resultados' }).click();
  await page.locator('.ehr-results', { hasText: 'µmol/L' }).waitFor();
  await shot('resultados');
  await page.locator('.ehr-x').first().click();
  await page.locator('.top-actions [aria-expanded]').click();
  const before = await t();
  await button('Salir y seguir después').click();
  await page.locator('.continue').waitFor();
  await page.reload();
  await page.locator('.continue').waitFor();
  await button('Continuar').click();
  await page.locator('.pt-who h1').waitFor();
  assert.ok((await t()) >= before, `${name}: continued at ${await t()}, left at ${before}`);
  await reason();
  await page.locator('.hypotheses:visible').getByText('Embarazo ectópico').waitFor();

  // save in a slot
  await page.locator('.top-actions [aria-expanded]').click();
  await button('Guardar partida').click();
  await page.locator('.slot-row').first().click();
  await page.locator('.slots-foot .primary').click();
  await page.locator('.save-dialog').waitFor({ state: 'detached' });

  // the end: reflection first, then the score, the route and the differential
  await button('Terminar').click();
  await button('Sí, terminar').click();
  await page.locator('.reflect').waitFor();
  assert.equal(await page.locator('.grade').count(), 0, 'the score waits for the reflection');
  await page.locator('.reflect textarea').first().fill('La migración del dolor a la fosa iliaca derecha.');
  await shot('reflexion');
  await button('Ver mi resultado').click();
  await page.locator('.route').first().waitFor();
  await shot('resultado');
  if (shots) await page.screenshot({ path: `${shots}/${name}-resultado-completo.png`, fullPage: true });
  assert.match(await page.locator('.evolution').innerText(), /Embarazo ectópico/);
  await button(/Menú principal/).click();
  await page.locator('.case').first().waitFor();
  assert.equal(await page.locator('.continue').count(), 0, 'a finished case is not offered again');

  // assessment: no hints, no pause, no specialty, no search by diagnosis; several patients
  await page.getByRole('radio', { name: /Evaluación/ }).click();
  assert.equal(await page.getByText('Buscar por diagnóstico').count(), 0);
  await page.locator('.case', { hasText: /Turno de noche|Night Shift/ }).first().click();
  await button('+10 min').click(); // the second patient arrives a few minutes into the shift
  await page.locator('.patient').nth(1).click();
  await page.locator('.pt-who h1').waitFor();
  assert.equal(await button(/Pausa/).count(), 0);
  await reason();
  assert.equal(await page.getByText('Pedir una pista').count(), 0);
  await shot('guardia');
  assert.deepEqual(problems, [], `${name}: errors in the page`);
  await context.close();
  console.log(`${name}: ok`);
}
