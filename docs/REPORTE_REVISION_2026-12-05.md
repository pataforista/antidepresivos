# Revisión integral — 2026-12-05

Revisión de extremo a extremo de la SPA: build de producción, Service Worker,
router, store, normalización de datos, todas las vistas en español e inglés y
funcionamiento offline. Verificación con `npm run lint`, `npm test` y un recorrido
automatizado en Chromium (Playwright) sobre `vite preview`.

## 1. Defectos corregidos (código)

| # | Severidad | Defecto | Corrección |
|---|-----------|---------|------------|
| 1 | Crítica | La monografía fallaba (`toLowerCase is not a function`) en los 38/45 fármacos cuyo `black_box_warning` es booleano `true`: la vista principal no abría. | `isYes()/isNo()` toleran booleanos y texto (`detailView.js`). |
| 2 | Crítica | El Service Worker no se registraba en producción: `offline.html` entraba dos veces en el precache (por glob y por `additionalManifestEntries` con `revision:null`) y Workbox abortaba. La app nunca funcionó offline. | Eliminada la entrada duplicada (`vite.config.js`). |
| 3 | Alta | Rutas profundas offline (`/farmaco/:id`, `/switching`…) mostraban "Sin conexión" aunque el shell y los datos estaban en caché. | El `catchHandler` del SW sirve `index.html` precacheado antes que `offline.html`; `clientsClaim()` cachea los datos desde la primera visita. |
| 4 | Alta | Doble registro del SW; el primero enviaba `SKIP_WAITING` automáticamente y forzaba recarga, anulando el banner "Nueva versión" (ADR-006: nunca auto-reload). | Un único registro con banner; comprobación horaria de actualizaciones; sin recarga en la primera instalación. |
| 5 | Alta | Interaccionómetro CYP450: el parser solo leía la potencia entre paréntesis tras la enzima. Fluoxetina y Paroxetina aparecían como inhibidores **débiles** de CYP2D6; Modafinilo (inductor de 3A4) como inhibidor. | Parser puro `src/lib/cypParsing.js` con tests; los datos no cambian. |
| 6 | Alta | Radar del comparador vacío en inglés: el normalizador solo reconocía "Alto/Moderado/Bajo/Aumento/Neutro". | Ordinales bilingües en `normalize.js`; flags booleanos JSON interpretados. |
| 7 | Alta | En inglés, switching (pares curados) y combinaciones no reconocían ningún fármaco (`switching_matrix.json` y `synergies.json` usan nombres en español). | `src/core/drugAliases.js` resuelve nombre ES → `id_farmaco`; búsqueda por nombre exacto primero. |
| 8 | Media | Monografía en inglés: indicaciones, efectos adversos e interacciones en "N/D" (el dataset EN no trae tablas puente). Efectos "poco frecuentes" nunca se mostraban. Respaldo CYP leía campos inexistentes. | Respaldo a los campos planos; sección "Poco frecuentes"; campos `inhibicion_enzimatica_relevante`/`induccion_enzimatica`. |
| 9 | Media | Cada monografía visitada añadía otra región de gestos ZingTouch a `#appView`: un swipe saltaba varias pestañas. | Un solo enlace por elemento (`WeakSet`). |
| 10 | Media | `print.css` (link `media="print"`) se incrustaba como `data:` URI y la CSP lo bloqueaba: impresión sin estilos. | Se empaqueta con el resto del CSS (solo contiene `@page`/`@media print`). |
| 11 | Media | La detección de idioma del navegador nunca se activaba (`ui.locale` arrancaba en `"es"`). `<html lang>` no cambiaba con el idioma. | `locale: null` por defecto; `lang` sincronizado. |
| 12 | Media | Un fallo al cargar el dataset al cambiar de idioma dejaba la pantalla de carga indefinidamente. | `try/catch` con aviso y datos previos. |
| 13 | Media | Créditos y Ajustes no se cerraban con Escape ni devolvían el foco; reabrir Ajustes apilaba hojas. | `role="dialog"`, Escape, foco y una hoja a la vez. |
| 14 | Baja | URLs malformadas (`%E0`) lanzaban `URIError` en el router. Persistencia de `ui` reemplazaba el objeto entero (ajustes nuevos quedaban `undefined`). Meta `theme-color` quedaba oscura al volver a claro. | `safeDecode`, fusión de un nivel, metas alineadas. |
| 15 | Baja | Restos de depuración (`#debug-error`, `console.log` de analítica), `<link rel="manifest">` y metas Apple duplicados, emoji en el dock, textos fijos en español en switching/monografía/CYP. | Limpieza y traducción. |

## 2. Corrección de datos (estructural, sin contenido clínico)

`public/data/dataset.en.json` tenía los `id_farmaco` **desalineados** respecto del
dataset ES (p. ej. `ADP_SSRI_01` = "Vilazodone" en EN y "Sertralina" en ES;
`ADP_RAPID_02` = "Sertraline"). Efectos: enlaces, recientes y comparador cambiaban de
fármaco al cambiar de idioma, y Sertraline/Fluoxetine/Paroxetine quedaban excluidos
del calculador de switching por el prefijo `ADP_RAPID_`.

Se reasignó cada `id_farmaco` según la identidad del fármaco y se reordenó como el
dataset ES. Verificado: los registros son idénticos salvo el id
(`tests/datasetParity.test.js` impide la regresión). **Ningún valor clínico cambió.**

## 3. Pendiente de revisión clínica (no modificado — AGENTS.md §1)

Con los ids ya alineados, persisten discrepancias reales ES/EN que un revisor
clínico debe resolver (la app muestra un valor distinto según el idioma):

- **Sedación (11):** Sertralina, Citalopram, Escitalopram, Venlafaxina, Desvenlafaxina, Duloxetina (ES 1 / EN 0); Fenelzina, Isocarboxazida, Nortriptilina (1/2); Imipramina, Clomipramina (2/3).
- **QT (4):** IMAO irreversibles y Selegilina — ES "Moderado" / EN "Low".
- **Abstinencia (9):** IMAO (ES "Bajo" / EN "High"), tricíclicos (Moderado/High), Mirtazapina, Agomelatina.
- **Disfunción sexual (14)** y **activación (11)**: p. ej. IRSN ES "Moderado" / EN "High".
- **Regulatorio:** `autorizado_ema` de Vilazodona e Isocarboxazida (ES `true`, EN `false`); `aprobado_uso_pediatrico` de Imipramina (ES `false`, EN `true`). Sin cambios: la búsqueda bibliográfica (Consensus) no cubre registros regulatorios; deben zanjarlo las fichas de EMA/FDA.
- **CYP:** la perla de Nefazodona cita un fármaco ausente del dataset.
- **Combinaciones:** la alerta IMAO solo cubre serotoninérgicos (ISRS/IRSN/tricíclicos/SARI); IMAO + bupropión u otros noradrenérgicos no dispara alerta.

### 3.1 Errores pequeños corregidos con verificación bibliográfica (Consensus)

A petición del autor, cuatro valores se corrigieron tras contrastarlos con literatura
indexada. Solo cambian esos campos; los `*_ord` ya materializados no varían.

| Fármaco | Campo | Antes | Después | Evidencia |
|---|---|---|---|---|
| Fluoxetina (ES) | `perfil_activacion` | "Neutro / Pérdida" (valor de peso) | "Alto" | Stahl 2004 (doi:10.1080/13651500410005487); Wichniak 2017 (doi:10.1007/s11920-017-0816-4) |
| Paroxetina (ES) | `perfil_activacion` | "Aumento" (valor de peso) | "Bajo" | Stahl 2004; Lappas 2023 (doi:10.2174/1570159x21666230801144328) |
| Bupropión (ES; tabla puente CYP_003) | `inhibicion_enzimatica_relevante` | "Inhibidor CYP2D6" | "Inhibidor potente CYP2D6" | Kotlyar 2005, ECA n=21 (doi:10.1097/01.jcp.0000162805.46453.e3); Sager 2016 (doi:10.1016/j.bcp.2016.11.007) |
| Fluvoxamina (ES; tabla puente CYP_017; EN) | `inhibicion_enzimatica_relevante` | ES "potente 1A2 y moderado 2C19"; EN "Strong 1A2; Strong 3A4" | potente 1A2 y 2C19; moderado 2C9 y 3A4 (ambos idiomas) | Hemeryck 2002 (doi:10.2174/1389200023338017); Isoherranen 2012 (doi:10.1021/tx300192g) |

Con la corrección de Fluvoxamina, la perla de Warfarina (CYP2C9/3A4) queda respaldada
por el dataset. `tests/datasetParity.test.js` fija los cuatro valores.

## 4. Traducción al inglés (completada)

Con la interfaz en inglés ya no quedan textos en español salvo nombres propios
(autor, "🇪🇸 Español" en el selector de idioma). Se tradujeron:

- Aviso de entrada, aviso legal y créditos (texto del aviso compartido en
  `disclaimerBodyHtml()`), pie "Clinical support", título de cabecera.
- Comparador: ejes del radar, tabla de respaldo y `aria-label`.
- Chips de filtro "SSRI" / "Dual (SNRI)". **Defecto funcional corregido:** el filtro
  ISRS no encontraba ningún fármaco en inglés (`/isrs/` frente a "SSRI").
- Interaccionómetro: seis perlas clínicas y nota de fuentes.
- Datos: campos paralelos `*_en` en `synergies.json` (8 entradas),
  `switching_matrix.json` (`notes_en`, `contraindications_en`, 21 pares) y
  `criterios_inclusion_exclusion.json` (listas de clases y moléculas). El código
  usa el texto español si falta la traducción. Son traducciones literales: ningún
  valor clínico cambió, pero conviene una lectura clínica de la versión inglesa.
- Banner de actualización del SW, enlace "Skip to main content" y `offline.html`
  (lee el idioma guardado o el del navegador).

## 5. Verificación

- `npm run lint`: 0 problemas. `npm test`: 133/133 (23 nuevos).
- `npm run build`: sin errores; SW registrado y activo.
- Volcado del texto visible en inglés de todas las vistas y modales: sin cadenas en español.
- Recorrido Playwright ES/EN por lista, búsqueda, filtros, comparador, 5 monografías (todas las pestañas), switching, combinaciones, ajuste, CYP, guías, glosario, quiz, modales y tema: 0 errores de página.
- Offline tras primera visita: `/`, `/farmaco/ADP_SSRI_02` y `/switching` cargan.
- No verificado: exportación PDF y gráficos Chart.js (los CDN no son accesibles desde el entorno de prueba; el código degrada con aviso).
