# Página para practicar los casos, sin 3D

Los 111 casos y las guardias de varios pacientes, en español, en computadora o celular. Usa la misma simulación, los mismos casos y la misma calificación que el juego.

> **Solo para practicar.** Ninguno de los 111 casos tiene una revisión médica registrada. No use la página para atender pacientes ni para exámenes: las respuestas viajan al navegador y alguien con conocimientos técnicos puede verlas. No escriba datos de pacientes reales.

## Abrirla

En Terminal, dentro de la carpeta del juego:

```bash
npm install
npm run web
```

Abra `http://127.0.0.1:7320`. Para cerrarla, presione Control + C. Puede estar abierta a la vez que el juego.

## Modos

| | Aprendizaje | Evaluación |
|---|---|---|
| Pausa | Sí | No |
| Pistas (tres grados) | Sí | No |
| Buscar casos por diagnóstico | Sí | No |
| Diferencial, reflexión y comparación de ruta | Sí | Sí |

- **Pistas:** van de lo general a lo concreto y salen de las acciones que el caso califica. No dicen el diagnóstico ni restan puntos; el resultado muestra cuántas usó.
- **Diferencial:** anote hipótesis y confianza. Al final ve cómo cambiaron.
- **Reflexión:** tres preguntas antes de la nota. No suma ni resta puntos.
- **Su ruta y las acciones clave:** qué hizo, a qué minuto y cuál era la meta.

## Partidas guardadas

Se guardan en este navegador, sin cuenta. Si cierra la página a mitad de un caso, al volver puede continuarlo. Borrar los datos del navegador borra las partidas.

## Límites actuales

- Los personajes siguen un guion; todavía no usan un modelo de IA.
- El visor de radiología muestra informes, no imágenes.
- No están el mundo 3D, la ambulancia, la cafetería ni el médico de IA.
- Las guías, los fármacos y las unidades son sobre todo de Estados Unidos.

## Para quien desarrolla

- `web/engine/`: la simulación en un Web Worker. `web/src/`: la página. `web/shims/`: sustitutos de los módulos que solo existen en Node.
- `npm run build:web` crea la página estática en `dist/web`; `npm run preview:web` la sirve en el puerto 7321.
- `npx tsx tests/web-parity-e2e.ts` juega los cinco casos principales en la página y en el servidor del juego y compara la evaluación completa; con `--all`, los 111 en la página y en Node. `npx tsx tests/web-e2e.ts` juega un caso en tamaño de computadora y de celular.
