# GTAgentClinic en español

Versión en español de [GTAgentClinic](https://github.com/eth-medical-ai-lab/GTAgentClinic), un servicio de Urgencias simulado en 3D. Los pacientes y sus expedientes son ficticios.

> **Solo para investigación y aprendizaje personal.** Los autores originales avisan de que los casos aún no han sido validados por expertos clínicos, y esta traducción tampoco. No la use para atender pacientes. No escriba datos de pacientes reales en el juego ni en este repositorio, que es público.

## Instalar en un Mac

Necesita [Node.js](https://nodejs.org) 22.12 o posterior, git, y Chrome o Edge.

1. Abra **Terminal** (⌘ + espacio, escriba “Terminal”, Intro).
2. Compruebe Node y git. Si `node --version` da error o un número menor que 22.12, instale Node desde su web. Si falta git, macOS le ofrece instalarlo.

   ```bash
   node --version
   git --version
   ```

3. Descargue el juego y ejecútelo:

   ```bash
   git clone -b idioma-espanol https://github.com/thiagocampos2175-cyber/GTAgentClinic.git
   cd GTAgentClinic
   npm start
   ```

La primera vez instala unos 200 MB de dependencias y tarda unos minutos. Después abre `http://127.0.0.1:5317`. Para cerrar el juego, presione Control + C en Terminal.

- **Volver a jugar:** `cd GTAgentClinic` y `npm start`.
- **Actualizar:** `git pull` y `npm start`.
- **Sin modelo de IA:** `npm start -- --llm offline`. Los personajes siguen un guion y no tiene costo.
- **Con modelo de IA:** la conversación es libre. Las opciones y su costo están en [docs/SETUP.md](../SETUP.md) (en inglés).

## Conectar Gemini o ChatGPT

Los personajes conversan libremente con el modelo que elija. No escriba datos de pacientes reales con ninguno.

**Gemini**

1. Cree una clave en [Google AI Studio](https://aistudio.google.com/api-keys) y cópiela.
2. En Terminal, dentro de la carpeta del juego, ejecute `npm run gemini`. La primera vez pide la clave (no se ve al pegarla), la guarda en el Llavero del Mac y arranca el juego con Gemini. Las siguientes veces arranca directamente.

Para cambiar la clave: `npm run gemini -- --nueva-clave`. En el nivel gratuito, Google puede usar la conversación para mejorar sus productos y puede haber personas que la lean ([condiciones](https://ai.google.dev/gemini-api/terms)).

**ChatGPT (mediante Codex)**

1. `npx codex login` abre el navegador para entrar con su cuenta de ChatGPT. Solo hace falta una vez.
2. `npm start -- --llm codex`

Gasta el uso de su plan de ChatGPT. OpenAI incluye Codex para terminal en el plan Plus; en Free y Go solo anuncia la aplicación de escritorio, así que puede no funcionar ([planes](https://learn.chatgpt.com/docs/pricing)).

**Cómo saber si responde el modelo:** el indicador ◆ suma tokens con cada respuesta. Si no sube, está hablando el guion, y Terminal muestra el motivo.

## Voces neuronales

Sin instalar nada, los personajes hablan con las voces de su navegador. Con las neuronales, cada personaje tiene su propia voz y la del paciente cambia con su estado.

1. En Terminal, dentro de la carpeta del juego: `npm run voices:install` (unos 440 MB).
2. Reinicie el juego con `npm start` y active 🔊. La primera vez descarga el modelo (326 MB); mientras tanto se oyen las del navegador.

- **Origen:** las voces parten de las tres en español de Kokoro (Dora, Alex y Santa). Conservan su melodía y su acento, y cambian el timbre y el tono. Las recetas están en `SPANISH_VOICES` (`shared/voices.ts`).
- **Dolor:** a partir de 4/10 sube el tono; desde 6/10 hay un quejido al empezar, y desde 8/10 más temblor y pausas más largas.
- **Disnea:** desde 22 respiraciones por minuto se oye tomar aire entre frases; desde 25 las frases son cortas; por encima de 30, o desde 25 con SpO₂ menor de 90 %, dice dos o tres palabras por respiración. Los umbrales son para adultos.
- La voz mejora cuando el tratamiento mejora al paciente. Los criterios y sus fuentes están en `server/tts/strain.ts`.

El quejido, el temblor y el ruido de la respiración son una recreación, no grabaciones de pacientes.

## Cambiar de idioma

En la pantalla de inicio, debajo del título: **Español** / **English**. El juego recuerda la elección.

## Qué está en español

| Parte | Estado |
|---|---|
| Menús, tableta, expediente clínico, indicaciones, exploración, informe final, carteles 3D | En español |
| Casos de Día de orientación y Turno de noche (tobillo, apendicitis, urosepsis, IAMCEST, FA) | En español |
| Motivos de consulta y buscador de los 111 casos | En español |
| Contenido de los otros 106 casos | En español |
| Voces | Las del navegador, o voces neuronales en español latinoamericano ([cómo activarlas](#voces-neuronales)). La megafonía, la televisión y la radio siguen en inglés |
| Conversación con modelo de IA | Se le pide que hable en español; no está probado con un modelo real |

## Cómo funciona y cómo corregir una traducción

La simulación sigue en inglés por dentro y se traduce lo que se lee y se oye. Así se pueden incorporar las mejoras del proyecto original.

- `shared/i18n/es.json`: textos de la interfaz.
- `content/i18n/es.json`: textos de los casos. Se quedan en el servidor para no revelar los diagnósticos en el navegador.
- `content/i18n/dx.es.json`: nombres y sinónimos en español de cada diagnóstico, para calificarlo.
- `shared/i18n/cues.ts` y `shared/i18n/topics.ts`: palabras en español que entienden los personajes con guion.

Los cambios clínicos y sus fuentes están en la [revisión clínica](revision-clinica.md).

Las palabras elegidas están en el [glosario](glosario.md): español latinoamericano. Cada línea es `"inglés": "español"`. Cambie solo la parte española y conserve los huecos: `{}` (cualquier texto) y `{n}` (un número). Lo que no está en el diccionario aparece en inglés. Después ejecute:

```bash
npx vitest run tests/spanish.test.ts
```

Con `?debug=1&lang=es` en la dirección, `window.__acUntranslated` guarda los textos que se han mostrado sin traducir.

## Licencias

El código tiene licencia Apache 2.0 y los casos, CC BY 4.0. Los cambios de esta copia constan en [NOTICE](../../NOTICE) y en [CHANGELOG.md](../../CHANGELOG.md).
