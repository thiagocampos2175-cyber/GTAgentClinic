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

## Voces latinoamericanas

Sin instalar nada, los personajes hablan con las voces en español de su navegador. En una Mac con Apple Silicon (M1 o posterior) y macOS 15 o más nuevo puede darle a cada personaje una voz propia, que además cambia con el estado del paciente.

1. En Terminal, dentro de la carpeta del juego: `npm run voices:es` (descarga unos 3 GB).
2. Reinicie el juego con `npm start` y active 🔊. El motor tarda un poco en cargar; mientras tanto se oye la voz del navegador.

Otros comandos: `npm run voices:es:test` mide la velocidad en su Mac y `npm run voices:es:remove` lo quita todo.

- **Origen:** 26 voces, 14 de mujer y 12 de hombre. Cada una imita la grabación de una persona de Colombia o de Chile (colección de Google, OpenSLR 72 y 71, CC BY-SA 4.0). Las genera [Chatterbox para español latinoamericano](https://huggingface.co/ResembleAI/Chatterbox-Multilingual-es-mx-latam) (Resemble AI, MIT) en su computadora: el texto no sale de ella.
- **Dolor:** la voz gana intensidad a partir de 4/10, y más desde 6/10 y 8/10.
- **Disnea:** desde 22 respiraciones por minuto se oye tomar aire entre frases; desde 25 las frases son cortas; por encima de 30, o desde 25 con SpO₂ menor de 90 %, dice dos o tres palabras por respiración. Los umbrales son para adultos.
- La voz mejora cuando el tratamiento mejora al paciente. Los criterios y sus fuentes están en `server/tts/strain.ts`.
- **Velocidad:** es un modelo grande. La primera versión tardaba 2.5 segundos por cada segundo de voz en una Mac M1 de 8 GB; la actual usa un decodificador de sonido más corto, todavía sin medir en una Mac. Si instaló la primera, repita `npm run voices:es`: solo descarga lo que falta. El juego mide cuánto tarda y, si una frase fuera a empezar más de 10 segundos tarde, la dice el navegador. Lo ya generado se guarda (hasta 500 MB) y la próxima vez suena sin espera.
- **Final de las frases:** el modelo a veces sigue hablando después de la última palabra, con ruido o palabras inventadas. El motor sigue la lectura del texto, lo detiene ahí y recorta lo que sobra. Si una frase no sale completa en tres intentos, la dice el navegador.

La intensidad del dolor y el ruido de la respiración son una recreación, no grabaciones de pacientes.

## Cambiar de idioma

En la pantalla de inicio, debajo del título: **Español** / **English**. El juego recuerda la elección.

## Qué está en español

| Parte | Estado |
|---|---|
| Menús, tableta, expediente clínico, indicaciones, exploración, informe final, carteles 3D | En español |
| Casos de Día de orientación y Turno de noche (tobillo, apendicitis, urosepsis, IAMCEST, FA) | En español |
| Motivos de consulta y buscador de los 111 casos | En español |
| Contenido de los otros 106 casos | En español |
| Voces | Las del navegador o, en Mac con Apple Silicon, voces latinoamericanas propias ([cómo activarlas](#voces-latinoamericanas)). La megafonía, la televisión y la radio siguen en inglés |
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
