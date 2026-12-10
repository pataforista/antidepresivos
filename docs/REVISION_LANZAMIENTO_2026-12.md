# Revisión pre-lanzamiento — 2026-12-09

Revisión asistida por IA. Los cambios en datos clínicos requieren validación del Revisor Médico (`docs/GOVERNANCE.md` §3.2).

## 1. Verificaciones automáticas

| Verificación | Resultado |
|---|---|
| `npm test` | 143/143 en verde (10 tests nuevos de paridad clínica, dosificación y ajuste renal/hepático) |
| `npm run lint` | 0 errores, 0 advertencias |
| `npm run build` | OK; service worker con 27 entradas precacheadas |
| Prueba de humo en navegador (build de producción, 10 rutas + 45 monografías) | 0 errores de consola; service worker registrado; Chart.js, ZingTouch y html2pdf cargan con SRI válido |

## 2. Corregido en esta revisión

- **Correo de contacto** → `miniappsminisoluciones@gmail.com` en el modal de créditos, `SECURITY.md` y la licencia del dataset.
- **SRI de Chart.js**: `chart.umd.min.js` no existe en el paquete npm 4.4.0. jsDelivr lo minifica al vuelo, así que el hash puede romperse sin aviso y dejar sin gráficas al comparador y al switching. Se cambia a `chart.umd.js` (ya viene minificado) con un hash verificado contra el tarball de npm.
- **Autorización EMA** (verificada en el EPAR):
  - Esketamina (Spravato): autorizada el 18/12/2019, EMEA/H/C/004535. Figuraba como no autorizada.
  - Zuranolona (Zurzuvae): autorizada el 17/09/2025 para depresión posparto en adultos. Figuraba como no autorizada.
- `sitemap.xml`: se añade la ruta `/glosario`.
- Plantilla de issues: los enlaces `TU-ORG/TU-REPO` pasan a `pataforista/antidepresivos` (rama `main`).

## 3. Paridad clínica ES/EN — resuelta

**Criterio:** el dataset ES es la referencia (SSOT, confirmado por el Owner el 2026-12-09); se corrigió solo donde una fuente primaria lo contradice. EN se alineó a ES en todos los campos que alimentan el comparador.

**Hallazgo técnico:** la interfaz no usa los `*_ord` guardados en el JSON; los recalcula desde la etiqueta (`src/core/normalize.js`). La divergencia real estaba en las etiquetas, y además "Neutro"/"Neutral" se leía como dato ausente (25 casos, p. ej. activación de sertralina, citalopram y escitalopram). Corregido: "Neutro" = nivel 0.

### Correcciones sobre el dataset ES (con evidencia)

| Fármaco | Campo | Antes | Después | Fuente |
|---|---|---|---|---|
| Fenelzina, tranilcipromina, isocarboxazida | Riesgo de abstinencia | Bajo | Alto | Dilsaver 1988, doi:10.1111/j.1600-0447.1988.tb06293.x; Haddad 2001, doi:10.2165/00002018-200124030-00003 |
| Venlafaxina | Disfunción sexual | Moderado | Alto | Serretti & Chiesa 2009, doi:10.1097/JCP.0b013e3181a5233f (2.ª tras sertralina) |
| Selegilina transdérmica | Disfunción sexual | Bajo/Moderado | Bajo | Clayton 2007, doi:10.4088/jcp.v68n1205 |
| Vilazodona | Autorización UE | Sí | No | Sin EPAR ni autorización nacional localizada |
| Imipramina | Uso pediátrico aprobado | No | Sí | Ficha FDA: enuresis ≥ 6 años (mismo criterio que clomipramina) |
| Escitalopram | Fecha FDA | 2002-12-14 | 2002-08-14 | NDA 021323 (Orange Book) |
| Mirtazapina | Fecha FDA | 1996-09-06 | 1996-06-14 | NDA 020415 (Federal Register 1997) |
| Trazodona | Fecha FDA | 1981-02-19 | 1981-12-24 | Drugs@FDA, NDA 018207 (ORIG-1), confirmado por el Owner |
| Brexanolona | Disfunción sexual | (vacío) | No reportado | — |
| 5 fármacos sin autorización UE | Indicaciones EMA | N/D | No autorizado en la UE | — |

### Decisiones del Owner (2026-12-09)

| Fármaco | Campo | Antes | Después | Fuente aportada |
|---|---|---|---|---|
| Fenelzina, tranilcipromina, isocarboxazida, selegilina TDS | Riesgo QT | Moderado | Bajo | Metaanálisis de antidepresivos y QTc (Univ. Groningen, cap. 7): sin evidencia de prolongación con IMAO |
| Venlafaxina, desvenlafaxina, duloxetina | Riesgo de abstinencia | Moderado | Alto | Psychiatric News 2025 (doi:10.1176/appi.pn.2025.09.9.1); Cleveland Clin J Med 2022. Coherente con `switching_matrix.json`, que ya indicaba alto riesgo para venlafaxina |
| Imipramina, amitriptilina, nortriptilina, clomipramina | Fecha FDA | AAAA-01-01 | Sin cambio | Marcador de año; no se muestra en la interfaz |

### Prevención

`tests/datasetParity.test.js` compara ahora los ordinales efectivos, los flags regulatorios y la fecha FDA entre idiomas, y que los `*_ord` guardados coincidan con su etiqueta.

## 4. Observaciones menores (no bloqueantes)

- Esketamina, `restricciones_ue`: menciona "Programa REMS", que es un mecanismo de la FDA, no de la UE.
- Isocarboxazida: `vida_media_parental` = "N/D".
- Nortriptilina: las fuentes discrepan en el año de aprobación FDA (1964 frente a 1992); sin impacto en la interfaz.
- `/farmaco/sertralina` devuelve "No encontrado"; la app solo genera URLs `/farmaco/ADP_*`.
- La CSP de `_headers` está en `Report-Only`; la meta CSP de `index.html` sí se aplica.
- Secrets `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`: confirmarlos en GitHub Actions (no se pueden verificar desde aquí).

## 5. Auditoría de dosificación (2026-12-09)

Revisión de `dosis_inicio_adulto`, `rango_terapeutico_adulto`, `dosis_maxima_autorizada` y `titulacion_paso` de los 45 fármacos contra fichas técnicas FDA. 38 fármacos sin discrepancias. Decisiones del Owner:

| # | Decisión | Cambio |
|---|---|---|
| 1 | Corregir brexanolona | Esquema FDA de 60 h (30→60→90→60→30 mcg/kg/h); el campo de titulación contenía efectos adversos. Estado FDA: retirado, no disponible en EE. UU. desde 01/01/2025 |
| 2 | Ficha + nota de práctica | Fenelzina (45 mg/día), tranilcipromina (30 mg/día), trazodona (150 mg/día), imipramina (75 mg/día), amitriptilina (75 mg/día o 50–100 mg al acostarse), con "en la práctica, inicio prudente con…" |
| 3 | Límite de citalopram | 20 mg/día en > 60 años, insuficiencia hepática o metabolizadores lentos de CYP2C19 (riesgo QT) |
| 4 | Ambulatorio / hospitalizado | Trazodona 400/600, imipramina 200/300, amitriptilina 150/300, venlafaxina 225/375 mg/día |
| 5 | Inglés alineado al español | 52 campos de dosis y 11 rangos; corrige paroxetina (EN 60 → 50 mg), amitriptilina (EN 200 → 150 mg ambulatorio), desvenlafaxina (EN 400 → 100 mg) |

Fuentes: ficha FDA de Zulresso (NDA 211371); ficha Pfizer de Nardil; DailyMed (trazodona); ficha FDA de Celexa. Isocarboxazida sin cambios: las fuentes discrepan (10 mg al acostarse frente a 10 mg dos veces al día).

Sin cambios, a criterio del Owner: rango de trazodona 100–300 mg/día (práctica) frente a 150–400 mg/día (ficha).

`datasetParity.test.js` compara ahora las cifras de dosis, rango, máxima y titulación entre idiomas, y fija las decisiones de seguridad.

## 6. Auditoría de ajuste renal y hepático (2026-12-09)

Revisión de `ajuste_insuficiencia_renal` y `ajuste_insuficiencia_hepatica` de los 45 fármacos. 30 sin discrepancias. Opción A aprobada por el Owner, con verificación propia de las filas no confirmadas en sesión.

| # | Fármaco | Cambio | Fuente |
|---|---|---|---|
| 1 | Zuranolona | Renal: 30 mg/día si TFGe <60. Hepática: 30 mg/día en Child-Pugh C | EPAR Zurzuvae |
| 2 | Fenelzina | Contraindicada con hepatopatía o PFH alteradas y en IR grave | Ficha Pfizer Nardil |
| 3 | Isocarboxazida | Contraindicada con hepatopatía o PFH alteradas y en IR grave | DailyMed Marplan |
| 4 | Venlafaxina | Renal: −25–50% leve/moderada, ≥50% grave/diálisis. Hepática: −50%, >50% en grave/cirrosis | DailyMed / Effexor XR |
| 5 | Desvenlafaxina | Renal: ClCr 30–50 máx. 50 mg; <30 o diálisis 25 mg/día o 50 mg días alternos. Hepática: 50 mg/día, máx. 100 | Ficha FDA |
| 6 | Levomilnacipran | ClCr 30–59 máx. 80 mg; 15–29 máx. 40 mg; no recomendado en ERC terminal | Ficha Fetzima |
| 7 | Bupropión | IH moderada/grave: máx. 150 mg en días alternos (no contraindicado) | Ficha Wellbutrin XL |
| 8 | Paroxetina | IR o IH grave: inicio 10 mg, máx. 40 mg | Ficha Paxil |
| 9 | Citalopram / escitalopram | IH: máx. 20 mg / 10 mg | Fichas FDA |
| 10 | Vortioxetina | Sin ajuste, incluida IH grave | Ficha Trintellix |
| 11 | Vilazodona / selegilina TDS | Sin ajuste (Child-Pugh 5–15 / 5–9) | Fichas FDA |
| 12 | Brexanolona | Evitar en ERC terminal (TFGe <15), por acumulación de excipiente | DailyMed Zulresso |
| 13 | Lofepramina | Precaución; contraindicada en IR grave según algunas fichas | SmPC (emc), discrepantes |

**Código:** `ajusteView.js` mostraba "No requiere ajuste significativo" cuando faltaba el dato renal. Ahora muestra "Consultar ficha técnica" para ambos campos. El test exige además que ningún fármaco tenga estos campos vacíos.

**Inglés:** alineado al español en ambos campos (antes, 19 discrepancias; p. ej., EN decía "No adjustment required" en tricíclicos y trazodona).


## 7. Auditoría de interacciones y CYP450 (2026-12-09)

Revisión de `inhibicion_enzimatica_relevante`, `interacciones_contraindicadas`, el catálogo `interacciones`, la tabla `bridge_farmaco_interaccion` y las perlas clínicas del Interacciómetro. Opción A (corrección completa) aprobada por el Owner, que verificó las filas no confirmadas y matizó la de los tricíclicos.

### Inhibición CYP

| # | Fármaco | Antes (ES) | Ahora | Fuente |
|---|---|---|---|---|
| C1 | Imipramina, amitriptilina, clomipramina | "CYP2C19: inhibidor potente" + 2D6/1A2/3A4 | Inhibidor **débil** de CYP2C19 y CYP1A2; sustrato de CYP2D6/2C19 | Ki in vitro ~38–57 μM, muy por encima de las concentraciones terapéuticas (verificación del Owner) |
| C2 | Doxepina | Inhibidor de las 5 enzimas | Igual que C1 (amina terciaria) | Ídem |
| C3 | Fluoxetina | Solo 2D6 (EN: + "Moderate 3A4") | Potente 2D6 y potente 2C19 (norfluoxetina); sin 3A4 | Sager 2014, AUC de omeprazol ×7,1 y midazolam sin cambio, doi:10.1038/clpt.2014.50 |
| C4 | Citalopram, escitalopram | "Mínima" | CYP2D6: inhibidor débil | Spina 2008, doi:10.1016/s0149-2918(08)80047-1 |
| C5 | Sertralina | Moderado 2D6 (EN: débil 2D6 + 2C19) | Moderado 2D6, dependiente de dosis | Hemeryck 2002, doi:10.2174/1389200023338017; Ereshefsky 1995 |
| C6 | Desvenlafaxina, levomilnacipran, nortriptilina | Débil 2D6 (EN: None) | Nula relevante (vía principal UGT / sustrato de CYP3A4 / sustrato de CYP2D6) | Verificación del Owner |
| C7 | Vilazodona | EN: None | EN alineado: inhibidor de CYP2C8 (sin columna en la matriz) | DailyMed Viibryd |
| C8 | Liotironina | Campo ausente | Nula | — |

La matriz pasa a mostrar 16 fármacos con inhibición relevante.

### Interacciones contraindicadas

- **S1. Seguridad.** Se añadieron linezolid y azul de metileno IV a sertralina, fluoxetina, paroxetina, escitalopram, fluvoxamina, venlafaxina, desvenlafaxina y duloxetina. Fuente: comunicación de seguridad de la FDA de 2011.
- **S2. Seguridad (EN).** Los IMAO en inglés omitían linezolid, azul de metileno, tramadol, dextrometorfano y meperidina. El texto EN se genera ahora desde el mismo catálogo que el ES.
- **S3. Tabla relacional.** La ficha de esketamina mostraba "Bajo" como su única interacción porque su enlace apuntaba a una entrada basura del catálogo. Varios fármacos tenían la tabla relacional vacía o desalineada del texto. La tabla se regenera ahora desde el texto ES: 41 entradas y 157 enlaces.
- **S4. Catálogo.**
  - Se fusionaron los duplicados (IMAO ×4, linezolid ×2, azul de metileno ×2).
  - Cada entrada lleva ahora un `tipo`: `farmaco_o_sustancia` o `condicion_clinica`. Arritmia, HTA no controlada, glaucoma, IAM reciente y hepatopatía se marcan como condición; no se eliminaron.
- **S5. Paridad.** El inglés es ahora una traducción uno a uno del español. Del contenido que solo estaba en EN:
  - Se incorporaron al ES dos contraindicaciones de ficha: ciclobenzaprina en la selegilina transdérmica (Emsam) y la fase de recuperación del IAM en la amitriptilina.
  - Se descartaron "CYP3A4 strong inhibitors" en la trazodona (es una advertencia, no una contraindicación) y la guanetidina en la clomipramina (fármaco en desuso).
- **S6. Agomelatina.** Se quitó "IMAO". La SmPC contraindica los inhibidores potentes de CYP1A2 y la insuficiencia hepática, no los IMAO.
- **Aripiprazol.** "Nula absoluta (precaución…)" pasa a "Sin contraindicaciones absolutas (precaución con inhibidores de CYP)".
- **Mianserina.** Su tabla relacional incluía linezolid y azul de metileno, que no figuraban en su texto ni en su SmPC. Al regenerar la tabla desde el texto, esos enlaces desaparecen.

### Perlas clínicas (`interactView.js`)

- **Tamoxifeno.** Decía "contraindicado" y proponía sertralina como alternativa. Ahora dice: evitar los inhibidores potentes y moderados de CYP2D6, incluidas sertralina y duloxetina; alternativas preferidas: venlafaxina, desvenlafaxina, mirtazapina o (es)citalopram. Fuente: guía CPIC para CYP2D6 y tamoxifeno.
- **Nefazodona.** Se eliminó. El fármaco no está en el dataset; se excluyó por hepatotoxicidad según `criterios_inclusion_exclusion.json`.

### Prevención

Nuevo bloque de tests "Interacciones y CYP450":
- potencia CYP por enzima idéntica en ES y EN;
- ningún campo CYP ausente;
- mismo número de contraindicaciones en ES y EN;
- la tabla relacional coincide con el texto, sin duplicados ni entradas huérfanas;
- las decisiones del Owner (S1, S2, S6, C1–C3).

### Pendientes de S1, resueltos (Opción B del Owner)

Criterio: añadir solo lo que respalda la ficha técnica o fuentes que la resumen de forma uniforme.

| Fármaco | Cambio | Fuente |
|---|---|---|
| Moclobemida | Añadidos selegilina, linezolid, meperidina, tramadol y dextrometorfano. Sin azul de metileno IV (no figura en ninguna ficha consultada) | CIMA/AEMPS y Medsafe (verificación del Owner); SmPC de la HPRA (2026); monografía canadiense de Manerix (meperidina) |
| Maprotilina, amoxapina | Añadidos linezolid y azul de metileno IV | Mayo Clinic, MSKCC, Cleveland Clinic y Drugs.com, que resumen la ficha de EE. UU. de forma uniforme |
| Dosulepina, lofepramina | Sin cambio | Sus SmPC británicas solo contraindican los IMAO como clase. La FDA (2011) califica de incierto el riesgo con tricíclicos distintos de la clomipramina |

**Asimetría documentada.** Nortriptilina y desipramina sí conservan linezolid y azul de metileno IV, porque sus fichas de la FDA los contraindican expresamente (Pamelor, Norpramin 2018: "Starting … in a patient who is being treated with MAOIs such as linezolid or intravenous methylene blue"). Dosulepina y lofepramina solo se comercializan en el Reino Unido y su ficha no nombra estos agentes. La diferencia refleja las fichas, no un criterio clínico distinto. Conviene revisarla si cambia el etiquetado británico.

**Moclobemida: bupropión y triptanes.** Se añadieron tras confirmarlos el Owner en la sección 4.3 de la ficha española (CIMA/AEMPS). Coinciden con la ficha francesa (ANSM) y con la lista británica (emc) de "no coadministrar".

**Moclobemida: azul de metileno IV (no añadido).** No figura en ninguna ficha de moclobemida consultada (española, irlandesa ni canadiense), así que queda fuera por el criterio "solo ficha técnica". El riesgo farmacológico, sin embargo, es real: el azul de metileno es un inhibidor potente de la MAO-A (Ki ≈ 27 nM), y su combinación con un IMAO-A puede precipitar toxicidad serotoninérgica grave. Pendiente de reevaluar si el etiquetado cambia o si se adopta un criterio farmacológico.

## 8. Auditoría de la matriz de cambio (switching) (2026-12-10)

Revisión de los 21 pares curados de `switching_matrix.json` y de las reglas de `switchingLogic.js`. Ya eran correctos:
- 14 días de lavado con IMAO irreversibles;
- 35 días desde fluoxetina hacia IMAO o moclobemida;
- 21 días desde vortioxetina hacia IMAO irreversible;
- nota de 21 días para clomipramina;
- 24 h tras moclobemida;
- vigilancia hepática con agomelatina.

Opción A aprobada por el Owner.

| # | Cambio | Fuente |
|---|---|---|
| W1 | **Bug de interfaz.** Todos los pares curados salían como alerta roja, porque la lista `contraindications` del par incluía "IMAO". Ahora la alerta roja solo aparece si hay lavado obligatorio o interviene un IMAO. | Código |
| W2 | Vortioxetina → moclobemida: 21 días (antes 14). | Ficha Trintellix (FDA/DailyMed): "within 21 days of stopping" para todo IMAO de uso psiquiátrico |
| W3 | Moclobemida → IMAO irreversible: 24 h, alerta roja, plazo final a criterio del especialista. Con tranilcipromina, mitad de dosis la primera semana. | NHS SPS |
| W4 | Tras suspender fenelzina, tranilcipromina o isocarboxazida: mantener la dieta sin tiramina 14 días. Antes solo se avisaba para la selegilina. | Queensland Health; fichas de IMAO |
| W5 | Par sertralina → bupropión: "TCA" (ambiguo, porque se lee "tricíclico") pasa a "trastornos de la conducta alimentaria". | Ficha Wellbutrin (bulimia/anorexia) |
| W6 | ISRS → moclobemida: se mantienen 14 días (opción conservadora). | El SPS y NHS GG&C indican 7 días (sertralina 7–14). La opción B (7/14/21/35 días) queda como posible ajuste futuro. |

**Prevención:** el bloque 7 de `tests/switchingMatrix.test.js` fija W1–W6.

## 9. Auditoría de embarazo y sedación (2026-12-10)

Revisión de `riesgo_embarazo_multifuente` y `nivel_sedacion` de los 45 fármacos. Opción A aprobada por el Owner, que verificó las filas no confirmadas.

| # | Fármaco | Cambio | Fuente |
|---|---|---|---|
| P1 | Paroxetina | ↑ malformaciones cardiovasculares con exposición en el 1.er trimestre; ACOG: evitar si se planea embarazo | Ficha FDA de Paxil; ACOG 2006 |
| P2 | Esketamina | Antes vacío en ES. Ahora: no recomendada en embarazo; anticoncepción eficaz | Ficha Spravato |
| P3 | Brexanolona | Antes N/D. Ahora: indicada en el posparto; datos insuficientes en embarazo; posible daño fetal (estudios en animales) | Ficha Zulresso |
| P4 | Agomelatina | El texto hablaba de ALT/AST (contraindicación hepática). Ahora: preferible evitar durante el embarazo | Ficha técnica de Valdoxan (CIMA/EMA) |
| P5 | Modafinilo | Decía "riesgo bajo". Ahora: ↑ malformaciones congénitas mayores en el registro de embarazo; EMA: no usar en embarazo | Registro de embarazo; EMA/Health Canada |
| P6 | Zuranolona | Puede causar daño fetal; anticoncepción eficaz durante el tratamiento y 1 semana después | Ficha Zurzuvae |
| P7 | Fenelzina, tranilcipromina, isocarboxazida, selegilina TDS | ES decía "individualizar" y EN "avoid". Ahora ambos: evitar (crisis hipertensiva; anestesia y vasopresores obstétricos); reservar para depresión resistente | StatPearls; práctica estándar |
| P8 | Mirtazapina, trazodona, vortioxetina, vilazodona, tricíclicos 01–03 y 06 | EN alineado al ES | — |
| P9 | Liotironina | Se quitó "categoría A". Las categorías A/B/C/D/X de la FDA desaparecieron con la regla PLLR (2015) | FDA PLLR |
| Z1 | Zuranolona | Sedación de 2 a 3 | Ficha Zurzuvae: advertencia destacada por depresión del SNC y conducción |

Sedación: el resto de los niveles no presenta discrepancias.

Lactancia: **Insufficient data**. El dataset no tiene un campo de lactancia.

**Prevención:** nuevo bloque de tests "Embarazo y sedación":
- campos no vacíos;
- misma estructura en ES y EN;
- ninguna categoría FDA A/B/C/D/X;
- las decisiones P1–P7 y Z1.

## 10. Contenido estático y quiz (2026-12-10)

Revisión de `synergies.json` (8 combinaciones), `guias_clinicas.json` (7 condiciones), las perlas del Interacciómetro y la lógica del quiz. Opción A aprobada por el Owner.

| # | Dónde | Cambio | Fuente |
|---|---|---|---|
| G1 | Guía perinatal | Se recomendaba la brexanolona. Ahora: zuranolona; la brexanolona se retiró del mercado estadounidense en 2025 | NDA de Zulresso retirada (decisión del Owner, §5) |
| SY1 | Sertralina + bupropión | "TCA" (ambiguo) pasa a "trastornos de la conducta alimentaria" | Ficha Wellbutrin |
| SY2 | ISRS/IRSN + litio | Decía "Nivel 1 (CANMAT 2023)". Ahora: Nivel 2 y segunda línea en CANMAT; primera línea en Maudsley/NICE. Se corrigió también la comparación en la tarjeta de T3 | CANMAT 2016/2023 |
| SY3 | ISRS/IRSN + litio | Añadido: riesgo (raro) de síndrome serotoninérgico; vigilar al iniciar el litio | Ficha FDA del litio |
| SY4 | ISRS/IRSN + aripiprazol | Decía "máximo 10 mg/día". Ahora: inicio 2–5, recomendado 5–10, máximo 15 mg/día | Ficha Abilify |
| SY5 | Combinaciones ISRS/IRSN | "Milnacipran" (no está en el dataset) pasa a "Levomilnacipran" | Dataset |
| Q1 | Quiz | Se descartan los distractores cuyos elementos están todos en la respuesta correcta (p. ej., "IMAO" frente a "IMAO; Linezolid; …"). Nueva función `isSubsetList` en `src/lib/quizUtils.js` | Código |

`missing_pearls.json` no lo usa el código; no tiene impacto.

**Prevención:**
- tests de las decisiones G1, SY1–SY5 y Q1;
- un test que exige que toda combinación nombre solo fármacos del dataset.

**Comprobación en navegador:** 16 preguntas de quiz generadas (modos especialista y clínico) sin errores; la guía perinatal muestra el texto nuevo.

## 11. Farmacogenómica y boxed warning (2026-12-10)

Decisiones del Owner. Fuente farmacogenómica: Bousman CA et al. CPIC Guideline for CYP2D6, CYP2C19, CYP2B6, SLC6A4 and HTR2A and serotonin reuptake inhibitor antidepressants. *Clin Pharmacol Ther* 2023;114(1):51-68. PMID 37032427, doi:10.1002/cpt.2903.

| # | Campo | Cambio |
|---|---|---|
| PG1 | Paroxetina, `polimorfismos_relevantes` | Decía "No" (ES). Ahora (ES/EN): CYP2D6; en metabolizador lento, CPIC 2023 sugiere dosis inicial más baja y titulación lenta, o una alternativa que no dependa de CYP2D6 |
| PG2 | Liotironina, `polimorfismos_relevantes` | Campo vacío. Ahora: "Sin guía CPIC aplicable" / "No applicable CPIC guideline" |
| BB1 | `black_box_warning` | **Definición:** ¿tiene la ficha técnica estadounidense (FDA) una *boxed warning*? Tres estados: `true`, `false`, o `null` cuando el fármaco no tiene ficha FDA y la pregunta no aplica |
| BB2 | Agomelatina, mianserina, tianeptina, reboxetina, moclobemida, dosulepina, lofepramina | Pasan a `null` (ES/EN). Antes, mianserina y reboxetina mostraban la alerta (`true`) y los otros cinco decían `false`. Ketamina y modafinilo siguen en `false`: tienen ficha FDA sin boxed warning |

La interfaz ya trataba `null` como "sin alerta" (`parseSiNoDesconocido`). Comprobado en el navegador: el distintivo desaparece en mianserina, reboxetina y agomelatina, y sigue apareciendo en paroxetina. 0 errores de página.

**Prevención:**
- los fármacos sin ficha FDA deben tener `null`, y el resto un booleano;
- `polimorfismos_relevantes` no puede quedar vacío en ningún idioma;
- test de la decisión PG1.

**Barrido final: sedación, activación y farmacogenómica (opción A del Owner)**

| # | Campo | Cambio | Fuente |
|---|---|---|---|
| SD1 | `nivel_sedacion`: sertralina, citalopram, escitalopram, venlafaxina, desvenlafaxina, duloxetina | EN decía 0. Ahora 1 en ambos idiomas | Somnolencia en fichas FDA: sertralina 13 % frente a 6–7 % con placebo; citalopram 18 % frente a 10 %; venlafaxina 17–20 % frente a 8 %; duloxetina 10 % frente a 3 % |
| SD2 | `nivel_sedacion`: imipramina 2, nortriptilina 1, fenelzina 1, isocarboxazida 1 | EN valía un punto más. Se adopta el valor ES | Maudsley (imipramina ++, nortriptilina +); sin fuente que respalde un 2 para los IMAO |
| SD3 | `nivel_sedacion`: clomipramina | Valía 2 (ES) y 3 (EN). Ahora **3** en ambos | Ficha FDA en TOC: somnolencia del 54 % frente a 16 % con placebo. Maudsley la sitúa en "++"; el Owner prioriza el dato de la ficha |
| AC1 | `perfil_activacion`: vortioxetina | Ahora Neutro / Neutral | Ficha EMA: efecto nulo o insignificante sobre la conducción |
| AC2 | `perfil_activacion`: fluvoxamina | Ahora Bajo / Low, coherente con su sedación de 2 | Farmaco-EEG; comparaciones con amitriptilina y fluoxetina |
| PG3 | Fluvoxamina | Decía CYP1A2 en ES; eso describe la inhibición y el efecto del tabaco, no un polimorfismo. Ahora: CYP2D6, con la recomendación CPIC para metabolizador lento | CPIC 2023 |
| PG4 | Sertralina | Ahora CYP2C19 y CYP2B6; para CYP2B6 la recomendación es opcional | CPIC 2023 |
| PG5 | Levomilnacipran, fenelzina, tranilcipromina, isocarboxazida, selegilina, mirtazapina, trazodona | Ahora "Sin guía CPIC" / "No CPIC guideline". Resuelve la contradicción en los IMAO: ES decía "alta variabilidad" y EN "Low variability" | CPIC 2023 |
| PG6 | Vortioxetina y clomipramina (EN) | Se completa la traducción para igualarla al texto ES | Paridad |

La moclobemida conserva "Variabilidad CYP2C19 / CYP2C19 variability": ES y EN coinciden y CPIC no la cubre.

**Prevención:**
- tests que exigen el mismo `nivel_sedacion` y los mismos ordinales en ES y EN;
- tests de los valores SD1–SD3, AC1–AC2 y PG3–PG5.

**Comprobación en navegador:** en la ficha de clomipramina, sertralina y fluvoxamina, ES y EN muestran el mismo nivel de sedación. 0 errores de página.

La interfaz no muestra el volumen de distribución ni la excreción renal o fecal de la liotironina (campos vacíos), así que no hay impacto visible.
