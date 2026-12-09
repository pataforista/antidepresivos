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

