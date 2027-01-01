# Revisión clínica de los casos

Registro de lo que se cambió por motivos clínicos, con su fuente, para que lo revise una persona médica. Fecha: 26 de diciembre de 2026.

La hizo un modelo de IA (Claude), no un médico. **No sustituye la revisión por especialistas**: los casos siguen marcados como "unreviewed" (sin revisar) en el proyecto.

## Qué se revisó

- Los 111 casos: enseñanzas, criterios de puntuación, destino, signos vitales y laboratorio.
- El catálogo: dosis, vías, rangos de referencia y conversión de unidades.
- Solo se cambió lo que se pudo comprobar con una fuente. Los puntos sin sospecha de error se leyeron, pero no se buscó una fuente para cada uno.

## Errores corregidos

| N.º | Dónde | Antes | Ahora | Fuente |
|---|---|---|---|---|
| 1 | HbA1c en unidades SI (todos los casos) | Se multiplicaba por 10.93 sin restar 23.5: 8.4% se mostraba como 92 mmol/mol | 8.4% = 68 mmol/mol; rango normal 20–38 | [1] |
| 2 | Urosepsis: alergia a penicilina | Reactividad cruzada "< 1%" para cefalosporinas y carbapenémicos | < 1% solo con carbapenémicos (0.87%). Cefalosporinas: 2.11% si la cadena lateral es distinta (ceftriaxona) y 16.45% con aminocefalosporinas (cefalexina) | [2], [3] |
| 3 | Glaucoma por cierre angular bilateral: timolol | Contraindicado en el asma | Contraindicado en el asma **y en la EPOC grave**; se evita en general en la EPOC leve o moderada. La paciente tiene asma y EPOC | [4] |
| 4 | Hipoglucemia por insulina en diabetes tipo 1 | CIE-10-CM E16.0, hipoglucemia por fármacos sin diabetes | E10.649, diabetes tipo 1 con hipoglucemia sin coma | [5] |
| 5 | Otitis externa del nadador | CIE-10-CM H60.501, otitis externa aguda **no infecciosa** | H60.331, oído de nadador, derecho | [6] |

**1 de enero de 2027: intervalos de referencia, valores críticos y signos vitales.** Ocho intervalos corregidos, con antes, ahora y fuente, en [intervalos.md](intervalos.md).

## Actualizaciones por guías nuevas

No eran errores cuando se escribieron, pero hay una guía más reciente.

| N.º | Dónde | Antes | Ahora | Fuente |
|---|---|---|---|---|
| 6 | Urosepsis: qSOFA | Señala riesgo | Se añade que la guía de 2026 prefiere NEWS, NEWS2, MEWS o SIRS como herramienta única de tamizaje | [7] |
| 7 | Urosepsis: meta de PAM | 65 mm Hg | Se añade que, desde los 65 años, la guía de 2026 sugiere una meta inicial de 60–65 mm Hg (condicional, certeza baja) | [7] |
| 8 | Monóxido de carbono: oxígeno hiperbárico | ACEP 2017: hiperbárico o normobárico de alto flujo | ACEP 2025: algunos pacientes sintomáticos pueden beneficiarse, según gravedad y disponibilidad (nivel C) | [8] |

La puntuación no cambió: en urosepsis se sigue premiando la norepinefrina con PAM < 65 pese a los líquidos.

## Sospechas comprobadas que se dejaron igual

| Punto | Resultado | Fuente |
|---|---|---|
| Pericarditis que empeora al inclinarse hacia adelante (cetoacidosis euglucémica) | Es atípico, porque suele aliviar, pero así lo describe el reporte original. Se conserva | [9] |
| Pie diabético clasificado como infección grave con FC > 90 y leucocitos > 12 000 | Correcto: bastan dos criterios de respuesta inflamatoria sistémica | [10] |
| Enfermedad pélvica inflamatoria y absceso tuboovárico: esquemas, dosis y revisión a las 72 horas | Correctos | [11] |
| Norovirus: 48 horas sin manipular alimentos tras el fin de los síntomas | Correcto | [12] |
| Cristaloides 30 mL/kg en las primeras 3 horas | Se mantiene en la guía de 2026 (sugerencia, certeza baja) | [7] |

## Pendiente de decisión médica

- **Meta de PAM en la puntuación.** ¿Debe el caso de urosepsis, de 81 años, exigir norepinefrina con PAM < 65 o aceptar 60–65?
- **Embolia pulmonar.** El caso cita la guía ESC 2019. En 2026 se publicó una guía AHA/ACC sobre embolia pulmonar aguda; no se ha comparado todavía.
- **País.** Las guías, los nombres de fármacos y la CIE-10-CM son sobre todo de Estados Unidos.

## Referencias

1. NGSP. IFCC Standardization of HbA1c. Ecuación: NGSP = 0.09148 × IFCC + 2.152. <https://ngsp.org/ifcc.asp>
2. Picard M, et al. Cross-reactivity to cephalosporins and carbapenems in penicillin-allergic patients: two systematic reviews and meta-analyses. J Allergy Clin Immunol Pract. 2019;7(8):2722-2738.e5. <https://doi.org/10.1016/j.jaip.2019.05.038>
3. Khan DA, et al. Drug allergy: a 2022 practice parameter update. J Allergy Clin Immunol. 2022;150(6):1333-1393. <https://doi.org/10.1016/j.jaci.2022.08.028>
4. DailyMed. Timolol maleate, solución oftálmica: ficha técnica, contraindicaciones y advertencias. <https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=16323b0e-78ae-40e5-be93-04f698dd672b>
5. ICD-10-CM E10.649 y E16.0. <https://www.2minutemedicine.com/icd-10/E10.649/> y <https://icdlist.com/icd-10/E160>
6. ICD-10-CM H60. <https://icdlist.com/icd-10/codes/otitis-externa-h60>
7. Prescott HC, et al. Surviving Sepsis Campaign: international guidelines for management of sepsis and septic shock 2026. Crit Care Med. 2026;54(4):725-812. <https://doi.org/10.1097/CCM.0000000000007075>
8. American College of Emergency Physicians. A critical issue in the management of adult patients presenting to the emergency department with acute carbon monoxide poisoning. Ann Emerg Med. 2025;85(4):e45-e59. <https://doi.org/10.1016/j.annemergmed.2024.12.005>
9. Euglycemic diabetic ketoacidosis precipitated by SGLT-2 inhibitor use, pericarditis, and fasting: a case report. Clin Pract Cases Emerg Med. 2020. <https://doi.org/10.5811/cpcem.2020.4.46056>
10. IWGDF/IDSA. Guidelines on the diagnosis and treatment of diabetes-related foot infections. 2023. <https://iwgdfguidelines.org/wp-content/uploads/2023/07/IWGDF-2023-04-Infection-Guideline.pdf>
11. CDC. STI Treatment Guidelines: pelvic inflammatory disease. <https://www.cdc.gov/std/treatment-guidelines/pid.htm>
12. CDC. Norovirus: facts for food workers. <https://cdc.gov/norovirus/communication-resources/facts-for-food-workers.html>

Las referencias 2, 3, 7, 8 y 9 se consultaron en PubMed. De la 7 se leyó el resumen de recomendaciones de la Society of Critical Care Medicine, no el artículo completo.
