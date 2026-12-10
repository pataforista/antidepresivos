/**
 * Paridad estructural ES/EN del dataset y resolución de nombres entre idiomas.
 *
 * Origen: dataset.en.json tenía los id_farmaco desalineados (p. ej. ADP_SSRI_01
 * era "Vilazodone" en EN y "Sertralina" en ES). Las URLs, el comparador, los
 * recientes y el calculador de switching cambiaban de fármaco al cambiar de idioma.
 */

import fs from 'node:fs';
import path from 'node:path';
import { DRUG_ID_BY_ES_NAME, normalizeDrugName, drugMatchesName } from '../src/core/drugAliases.js';
import { computeSwitchProtocol, findCuratedPair, isNonSwitchable } from '../src/lib/switchingLogic.js';
import { normalizeDatasetItems } from '../src/core/normalize.js';
import { parseCypPotency } from '../src/lib/cypParsing.js';

const load = (f) => JSON.parse(fs.readFileSync(path.resolve('public/data', f), 'utf-8'));
const es = load('dataset.antidepresivos.v1.0.0.json').farmacos;
const en = load('dataset.en.json').farmacos;
const matrix = load('switching_matrix.json');
const synergies = load('synergies.json');
const criteria = load('criterios_inclusion_exclusion.json');

const byId = (list) => Object.fromEntries(list.map(d => [d.id_farmaco, d]));
const esById = byId(es);
const enById = byId(en);

describe('Paridad de identificadores ES/EN', () => {
  test('mismos id_farmaco en ambos idiomas, sin duplicados', () => {
    expect(new Set(es.map(d => d.id_farmaco)).size).toBe(es.length);
    expect(new Set(en.map(d => d.id_farmaco)).size).toBe(en.length);
    expect(Object.keys(enById).sort()).toEqual(Object.keys(esById).sort());
  });

  test('la tabla de alias cubre exactamente el dataset ES', () => {
    const fromDataset = Object.fromEntries(es.map(d => [normalizeDrugName(d.nombre_generico), d.id_farmaco]));
    expect(DRUG_ID_BY_ES_NAME).toEqual(fromDataset);
  });

  test('cada id designa la misma clase farmacológica en ES y EN', () => {
    // Familia por prefijo de id: debe coincidir con la clase declarada en ambos idiomas.
    const family = (d) => {
      const c = `${d.clase_terapeutica} ${d.nombre_generico}`.toLowerCase();
      if (/isrs|ssri/.test(c)) return 'SSRI';
      if (/snri|irsn|dual/.test(c)) return 'SNRI';
      if (/imao|maoi|rima/.test(c)) return 'MAOI';
      if (/tric[ií]clic|tricyclic|tca|tetrac/.test(c)) return 'TCA';
      return 'OTHER';
    };
    for (const id of Object.keys(esById)) {
      expect([id, family(enById[id])]).toEqual([id, family(esById[id])]);
    }
  });
});

describe('Resolución de nombres de la matriz y sinergias con el dataset EN', () => {
  const sertralineEn = en.find(d => d.nombre_generico === 'Sertraline');
  const venlafaxineEn = en.find(d => d.nombre_generico === 'Venlafaxine');

  test('todos los nombres de switching_matrix.json existen en el dataset', () => {
    for (const m of matrix) {
      expect(es.some(d => drugMatchesName(d, m.from))).toBe(true);
      expect(es.some(d => drugMatchesName(d, m.to))).toBe(true);
      expect(en.some(d => drugMatchesName(d, m.from))).toBe(true);
      expect(en.some(d => drugMatchesName(d, m.to))).toBe(true);
    }
  });

  test('el par curado Sertralina → Venlafaxina se encuentra también en inglés', () => {
    const pair = findCuratedPair(sertralineEn, venlafaxineEn, matrix);
    expect(pair).not.toBeNull();
    const protocol = computeSwitchProtocol(sertralineEn, venlafaxineEn, matrix, 'en');
    expect(protocol.source).toBe('matrix');
  });

  test('Sertraline/Fluoxetine/Paroxetine (EN) siguen disponibles en el calculador', () => {
    for (const name of ['Sertraline', 'Fluoxetine', 'Paroxetine']) {
      expect(isNonSwitchable(en.find(d => d.nombre_generico === name))).toBe(false);
    }
  });

  test('los fármacos requeridos de cada sinergia existen en ambos idiomas', () => {
    for (const s of synergies) {
      for (const r of s.require || []) {
        expect(es.some(d => drugMatchesName(d, r))).toBe(true);
        expect(en.some(d => drugMatchesName(d, r))).toBe(true);
      }
    }
  });
});

describe('Normalización ordinal bilingüe (radar del comparador)', () => {
  const keys = ['perfil_impacto_peso_ord', 'riesgo_prolongacion_qt_ord'];

  test('el dataset EN produce ordinales (antes todos null → radar vacío)', () => {
    const n = normalizeDatasetItems(en);
    for (const k of keys) {
      expect(n.filter(d => d[k] === null)).toHaveLength(0);
    }
  });

  test('mismos ordinales de peso en ES y EN para cada fármaco', () => {
    const nes = byId(normalizeDatasetItems(es));
    const nen = byId(normalizeDatasetItems(en));
    for (const id of Object.keys(nes)) {
      expect([id, nen[id].perfil_impacto_peso_ord]).toEqual([id, nes[id].perfil_impacto_peso_ord]);
    }
  });

  test('flags booleanos JSON se interpretan', () => {
    const [d] = normalizeDatasetItems([{ black_box_warning: true, aprobado_uso_pediatrico: false, autorizado_ema: 'Sí' }]);
    expect(d._norm.flags).toEqual({ black_box_warning: true, aprobado_uso_pediatrico: false, autorizado_ema: true });
  });
});

describe('Parser de inhibición CYP (Interaccionómetro)', () => {
  const D6 = /CYP2D6/i, A2 = /CYP1A2/i, C19 = /CYP2C19/i, A4 = /CYP3A4/i;

  test('potencia antes de la enzima (formato ES más común)', () => {
    expect(parseCypPotency('Inhibidor potente CYP2D6', D6)).toBe('+++');
    expect(parseCypPotency('Inhibidor moderado CYP2D6', D6)).toBe('++');
  });
  test('potencia tras dos puntos y varias enzimas', () => {
    const s = 'CYP2C19: inhibidor potente; CYP2D6: inhibidor; CYP1A2: inhibidor';
    expect(parseCypPotency(s, C19)).toBe('+++');
    expect(parseCypPotency(s, D6)).toBe('+');
    expect(parseCypPotency('CYP2D6: inhibidor débil', D6)).toBe('+');
  });
  test('dos enzimas en una frase con "y"', () => {
    const s = 'Inhibidor potente CYP1A2 y moderado CYP2C19';
    expect(parseCypPotency(s, A2)).toBe('+++');
    expect(parseCypPotency(s, C19)).toBe('++');
  });
  test('inducción y sustrato no cuentan como inhibición', () => {
    expect(parseCypPotency('Cyp2C19 (Inhibidor); Cyp3A4 (Inductor débil)', A4)).toBe('-');
    expect(parseCypPotency('Ninguna reportada (sustrato de CYP3A4)', A4)).toBe('-');
    expect(parseCypPotency('Nula', D6)).toBe('-');
  });
  test('formato EN', () => {
    expect(parseCypPotency('Strong CYP2D6; Moderate CYP3A4', D6)).toBe('+++');
    expect(parseCypPotency('Strong CYP2D6; Moderate CYP3A4', A4)).toBe('++');
    expect(parseCypPotency('Weak CYP2D6 inhibitor', D6)).toBe('+');
  });
  test('Fluoxetina y Paroxetina salen como inhibidores potentes de CYP2D6 con el dataset real', () => {
    for (const name of ['Fluoxetina', 'Paroxetina']) {
      const d = es.find(x => x.nombre_generico === name);
      expect(parseCypPotency(d.inhibicion_enzimatica_relevante, D6)).toBe('+++');
    }
  });
});

describe('Traducciones paralelas (*_en) de los JSON de contenido', () => {
  const sameShape = (obj, keys) => {
    for (const k of keys) {
      if (!(k in obj)) continue;
      const en = obj[`${k}_en`];
      expect([obj.id || `${obj.from}->${obj.to}`, k, typeof en]).toEqual([obj.id || `${obj.from}->${obj.to}`, k, typeof obj[k]]);
      if (Array.isArray(obj[k])) expect(en).toHaveLength(obj[k].length);
    }
  };

  test('cada sinergia tiene su versión inglesa con la misma estructura', () => {
    for (const s of synergies) sameShape(s, ['name', 'description', 'mechanism', 'clinical_benefits', 'warnings', 'sources']);
  });

  test('cada par de switching tiene notas y contraindicaciones en inglés', () => {
    for (const m of matrix) sameShape(m, ['notes', 'contraindications']);
  });

  test('el curado en inglés devuelve las notas en inglés', () => {
    const from = en.find(d => d.nombre_generico === 'Sertraline');
    const to = en.find(d => d.nombre_generico === 'Venlafaxine');
    expect(computeSwitchProtocol(from, to, matrix, 'en').notes).toEqual(['monitor BP', 'activation risk']);
    expect(computeSwitchProtocol(from, to, matrix, 'es').notes).toEqual(['vigilar PA', 'riesgo activación']);
  });

  test('las listas de criterios de inclusión tienen versión inglesa', () => {
    for (const c of criteria.inclusion_criteria) sameShape(c, ['molecules', 'classes_included']);
  });
});

describe('Correcciones clínicas verificadas con literatura (2026-12-05)', () => {
  const D6 = /CYP2D6/i, A2 = /CYP1A2/i, C19 = /CYP2C19/i, C9 = /CYP2C9/i, A4 = /CYP3A4/i;
  const pair = (esName) => {
    const d = es.find(x => x.nombre_generico === esName);
    return [d, enById[d.id_farmaco]];
  };

  test('Bupropión: inhibidor potente de CYP2D6 en ambos idiomas', () => {
    for (const d of pair('Bupropión')) expect(parseCypPotency(d.inhibicion_enzimatica_relevante, D6)).toBe('+++');
  });

  test('Fluvoxamina: potente 1A2/2C19, moderada 2C9/3A4, igual en ES y EN', () => {
    for (const d of pair('Fluvoxamina')) {
      const s = d.inhibicion_enzimatica_relevante;
      expect([parseCypPotency(s, A2), parseCypPotency(s, C19), parseCypPotency(s, C9), parseCypPotency(s, A4)])
        .toEqual(['+++', '+++', '++', '++']);
    }
  });

  test('perfil_activacion usa la escala de activación (no valores de peso)', () => {
    for (const d of es) expect([d.nombre_generico, /aumento|p[ée]rdida/i.test(d.perfil_activacion)]).toEqual([d.nombre_generico, false]);
    const [fluoxEs] = pair('Fluoxetina');
    const [paroxEs] = pair('Paroxetina');
    expect(fluoxEs.perfil_activacion).toBe('Alto');
    expect(paroxEs.perfil_activacion).toBe('Bajo');
  });
});

describe('Paridad clínica ES/EN (revisión pre-lanzamiento 2026-12)', () => {
  // La interfaz recalcula los ordinales desde la etiqueta de texto: el mismo
  // fármaco no puede mostrar un perfil de riesgo distinto según el idioma.
  const ORD = [
    'perfil_impacto_peso_ord',
    'perfil_disfuncion_sexual_ord',
    'riesgo_prolongacion_qt_ord',
    'riesgo_sindrome_abstinencia_ord',
    'perfil_activacion_ord',
  ];
  const esN = byId(normalizeDatasetItems(es));
  const enN = byId(normalizeDatasetItems(en));

  test('ordinales efectivos idénticos en ambos idiomas', () => {
    for (const id of Object.keys(esN)) {
      for (const k of ORD) expect([id, k, enN[id][k]]).toEqual([id, k, esN[id][k]]);
    }
  });

  test('"Neutro"/"Neutral" se interpreta como nivel 0, no como dato ausente', () => {
    const [n] = normalizeDatasetItems([{ perfil_activacion: 'Neutro', perfil_disfuncion_sexual: 'Neutral' }]);
    expect(n.perfil_activacion_ord).toBe(0);
    expect(n.perfil_disfuncion_sexual_ord).toBe(0);
  });

  test('los ordinales guardados en el JSON coinciden con su etiqueta', () => {
    for (const [raw, norm] of [[es, esN], [en, enN]]) {
      for (const d of raw) {
        for (const k of ORD) if (k in d) expect([d.id_farmaco, k, d[k]]).toEqual([d.id_farmaco, k, norm[d.id_farmaco][k]]);
      }
    }
  });

  test('flags regulatorios y fecha FDA idénticos en ambos idiomas', () => {
    for (const id of Object.keys(esById)) {
      const a = esById[id], b = enById[id];
      for (const k of ['autorizado_ema', 'aprobado_uso_pediatrico', 'black_box_warning']) {
        expect([id, k, b[k]]).toEqual([id, k, a[k]]);
      }
      const fa = String(a.fecha_aprobacion_fda), fb = String(b.fecha_aprobacion_fda);
      if (/^\d{4}-\d{2}-\d{2}/.test(fa)) expect([id, fb.slice(0, 10)]).toEqual([id, fa.slice(0, 10)]);
    }
  });

  test('autorizaciones EMA verificadas en EPAR', () => {
    expect(esById.ADP_RAPID_02.autorizado_ema).toBe(true); // Spravato, 18/12/2019
    expect(esById.ADP_RAPID_04.autorizado_ema).toBe(true); // Zurzuvae, 17/09/2025
    expect(esById.ADP_ATYP_05.autorizado_ema).toBe(false); // vilazodona: sin autorización UE
  });

  test('decisiones clínicas del Owner (2026-12-09)', () => {
    // IMAO irreversibles y selegilina TDS: sin señal QT publicada.
    for (const id of ['ADP_MAOI_01', 'ADP_MAOI_02', 'ADP_MAOI_03', 'ADP_MAOI_04']) {
      expect([id, esById[id].riesgo_prolongacion_qt]).toEqual([id, 'Bajo']);
    }
    // IRSN de vida media corta: abstinencia alta, como paroxetina.
    for (const id of ['ADP_SNRI_01', 'ADP_SNRI_02', 'ADP_SNRI_03', 'ADP_SSRI_03']) {
      expect([id, esById[id].riesgo_sindrome_abstinencia]).toEqual([id, 'Alto']);
    }
    expect(esById.ADP_ATYP_03.fecha_aprobacion_fda).toBe('1981-12-24'); // Drugs@FDA NDA 018207
  });

  test('cifras de dosis idénticas en ambos idiomas', () => {
    const nums = (v) => String(v ?? '').match(/\d+(?:\.\d+)?/g) ?? [];
    for (const id of Object.keys(esById)) {
      for (const k of ['dosis_inicio_adulto', 'rango_terapeutico_adulto', 'dosis_maxima_autorizada', 'titulacion_paso']) {
        expect([id, k, nums(enById[id][k])]).toEqual([id, k, nums(esById[id][k])]);
      }
    }
  });

  test('decisiones de dosificación del Owner (2026-12-09)', () => {
    expect(esById.ADP_SSRI_04.dosis_maxima_autorizada).toMatch(/20 mg\/día en mayores de 60 años/); // FDA, riesgo QT
    for (const id of ['ADP_ATYP_03', 'ADP_TCA_01', 'ADP_TCA_02', 'ADP_SNRI_01']) {
      expect([id, /ambulatorio.*hospitalizado/.test(esById[id].dosis_maxima_autorizada)]).toEqual([id, true]);
    }
    expect(esById.ADP_RAPID_03.titulacion_paso).toMatch(/^Infusión continua de 60 h/);
  });

  test('ajuste renal y hepático: cifras idénticas en ambos idiomas y sin campos vacíos', () => {
    const nums = (v) => String(v ?? '').match(/\d+(?:\.\d+)?/g) ?? [];
    for (const id of Object.keys(esById)) {
      for (const k of ['ajuste_insuficiencia_renal', 'ajuste_insuficiencia_hepatica']) {
        expect([id, k, Boolean(String(esById[id][k] ?? '').trim())]).toEqual([id, k, true]);
        expect([id, k, nums(enById[id][k])]).toEqual([id, k, nums(esById[id][k])]);
      }
    }
  });

  test('decisiones de ajuste renal/hepático del Owner (2026-12-09)', () => {
    expect(esById.ADP_RAPID_04.ajuste_insuficiencia_renal).toMatch(/30 mg\/día .*TFGe <60/);
    for (const id of ['ADP_MAOI_01', 'ADP_MAOI_03']) {
      expect([id, esById[id].ajuste_insuficiencia_hepatica]).toEqual([id, expect.stringMatching(/^Contraindicada/)]);
      expect([id, esById[id].ajuste_insuficiencia_renal]).toEqual([id, expect.stringMatching(/^Contraindicada/)]);
    }
    expect(esById.ADP_ATYP_01.ajuste_insuficiencia_hepatica).toMatch(/150 mg en días alternos/);
    expect(esById.ADP_SSRI_04.ajuste_insuficiencia_hepatica).toMatch(/20 mg/);
    expect(esById.ADP_SSRI_05.ajuste_insuficiencia_hepatica).toMatch(/10 mg/);
  });
});

describe('Interacciones y CYP450 (revisión pre-lanzamiento 2026-12)', () => {
  const esFull = load('dataset.antidepresivos.v1.0.0.json');
  const esById = Object.fromEntries(es.map(f => [f.id_farmaco, f]));
  const enById = Object.fromEntries(en.map(f => [f.id_farmaco, f]));
  const ENZ = { '2D6': /CYP2D6/i, '1A2': /CYP1A2/i, '3A4': /CYP3A4/i, '2C19': /CYP2C19/i, '2C9': /CYP2C9(?!9)/i, '2C8': /CYP2C8/i };
  const items = (v) => String(v ?? '').split(';').map(s => s.trim()).filter(Boolean);

  test('potencia CYP por enzima idéntica en ambos idiomas', () => {
    for (const id of Object.keys(esById)) {
      for (const [k, re] of Object.entries(ENZ)) {
        const a = parseCypPotency(esById[id].inhibicion_enzimatica_relevante, re);
        const b = parseCypPotency(enById[id].inhibicion_enzimatica_relevante, re);
        expect([id, k, b]).toEqual([id, k, a]);
      }
    }
  });

  test('ningún fármaco sin dato de inhibición enzimática', () => {
    for (const f of [...es, ...en]) expect([f.id_farmaco, typeof f.inhibicion_enzimatica_relevante]).toEqual([f.id_farmaco, 'string']);
  });

  test('contraindicaciones: mismo número de elementos en ES y EN', () => {
    for (const id of Object.keys(esById)) {
      expect([id, items(enById[id].interacciones_contraindicadas).length])
        .toEqual([id, items(esById[id].interacciones_contraindicadas).length]);
    }
  });

  test('tabla relacional = texto ES, sin duplicados ni entradas huérfanas', () => {
    const cat = new Map(esFull.interacciones.map(i => [i.id, i]));
    const names = esFull.interacciones.map(i => i.nombre.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    for (const i of esFull.interacciones) expect(['farmaco_o_sustancia', 'condicion_clinica']).toContain(i.tipo);
    const byDrug = {};
    for (const b of esFull.bridge_farmaco_interaccion) {
      expect(cat.has(b.interaccion_id)).toBe(true);
      (byDrug[b.farmaco_id] ??= []).push(cat.get(b.interaccion_id).nombre);
    }
    for (const f of es) {
      const txt = items(f.interacciones_contraindicadas);
      const expected = /^Sin contraindicaciones absolutas/.test(f.interacciones_contraindicadas) ? [] : txt;
      expect([f.id_farmaco, byDrug[f.id_farmaco] ?? []]).toEqual([f.id_farmaco, expected]);
    }
  });

  test('decisiones de interacciones del Owner (2026-12-09)', () => {
    // S1: linezolid y azul de metileno IV en todos los ISRS/IRSN
    for (const id of ['ADP_SSRI_01', 'ADP_SSRI_02', 'ADP_SSRI_03', 'ADP_SSRI_04', 'ADP_SSRI_05', 'ADP_SSRI_06',
      'ADP_SNRI_01', 'ADP_SNRI_02', 'ADP_SNRI_03', 'ADP_SNRI_04']) {
      expect([id, items(esById[id].interacciones_contraindicadas)]).toEqual([id, expect.arrayContaining(['IMAO', 'Linezolid', 'Azul de metileno IV'])]);
    }
    // S2: los IMAO en inglés incluyen las contraindicaciones graves
    for (const id of ['ADP_MAOI_01', 'ADP_MAOI_02', 'ADP_MAOI_03', 'ADP_MAOI_04']) {
      expect([id, items(enById[id].interacciones_contraindicadas)])
        .toEqual([id, expect.arrayContaining(['Linezolid', 'IV methylene blue', 'Tramadol', 'Dextromethorphan', 'Meperidine (pethidine)'])]);
    }
    // Pendientes S1 (Opción B): moclobemida según SmPC; maprotilina y amoxapina; dosulepina y lofepramina sin cambio
    expect(items(esById.ADP_MAOI_05.interacciones_contraindicadas))
      .toEqual(expect.arrayContaining(['Selegilina', 'Linezolid', 'Bupropión', 'Triptanes', 'Meperidina', 'Tramadol', 'Dextrometorfano']));
    expect(esById.ADP_MAOI_05.interacciones_contraindicadas).not.toMatch(/Azul de metileno/);
    for (const id of ['ADP_TCA_07', 'ADP_TCA_08']) {
      expect([id, items(esById[id].interacciones_contraindicadas)]).toEqual([id, expect.arrayContaining(['Linezolid', 'Azul de metileno IV'])]);
    }
    for (const id of ['ADP_TCA_09', 'ADP_TCA_10']) {
      expect([id, esById[id].interacciones_contraindicadas]).toEqual([id, expect.not.stringMatching(/Linezolid|Azul de metileno/)]);
    }
    // S6: agomelatina sin IMAO
    expect(esById.ADP_ATYP_06.interacciones_contraindicadas).not.toMatch(/IMAO/);
    // C1/C2: aminas terciarias, inhibición débil (no potente) de CYP2C19
    for (const id of ['ADP_TCA_01', 'ADP_TCA_02', 'ADP_TCA_05', 'ADP_TCA_06']) {
      expect([id, parseCypPotency(esById[id].inhibicion_enzimatica_relevante, ENZ['2C19'])]).toEqual([id, '+']);
      expect([id, parseCypPotency(esById[id].inhibicion_enzimatica_relevante, ENZ['2D6'])]).toEqual([id, '-']);
    }
    // C3: fluoxetina inhibe CYP2C19 y no CYP3A4 in vivo
    expect(parseCypPotency(esById.ADP_SSRI_02.inhibicion_enzimatica_relevante, ENZ['2C19'])).toBe('+++');
    expect(parseCypPotency(enById.ADP_SSRI_02.inhibicion_enzimatica_relevante, ENZ['3A4'])).toBe('-');
  });
});

describe('Embarazo y sedación (revisión pre-lanzamiento 2026-12)', () => {
  const esById = Object.fromEntries(es.map(f => [f.id_farmaco, f]));
  const enById = Object.fromEntries(en.map(f => [f.id_farmaco, f]));
  const K = 'riesgo_embarazo_multifuente';
  const seg = (v) => String(v ?? '').split(/;| \| /).length;

  test('embarazo: sin campos vacíos y misma estructura en ES y EN', () => {
    for (const id of Object.keys(esById)) {
      expect([id, /^(undefined|N\/D|N\/A|)$/.test(String(esById[id][K] ?? '').trim())]).toEqual([id, false]);
      expect([id, seg(enById[id][K])]).toEqual([id, seg(esById[id][K])]);
    }
  });

  test('embarazo: sin categorías FDA A/B/C/D/X (abolidas por la PLLR en 2015)', () => {
    for (const f of [...es, ...en]) expect([f.id_farmaco, /categor(í|i)a [ABCDX]\b|category [ABCDX]\b/i.test(f[K])]).toEqual([f.id_farmaco, false]);
  });

  test('decisiones de embarazo y sedación del Owner (2026-12-10)', () => {
    expect(esById.ADP_SSRI_03[K]).toMatch(/malformaciones cardiovasculares/);          // P1
    expect(enById.ADP_SSRI_03[K]).toMatch(/cardiovascular malformations/);
    expect(esById.ADP_RAPID_02[K]).toMatch(/no recomendada/);                          // P2
    expect(esById.ADP_RAPID_03[K]).toMatch(/posparto/);                                // P3
    expect(esById.ADP_ATYP_06[K]).toMatch(/preferible evitar/);                        // P4
    expect(esById.ADP_ATYP_06[K]).not.toMatch(/ALT|AST/);
    expect(esById.ADP_AUG_06[K]).toMatch(/malformaciones congénitas mayores/);          // P5
    expect(esById.ADP_AUG_06[K]).not.toMatch(/Riesgo bajo/i);
    expect(esById.ADP_RAPID_04[K]).toMatch(/daño fetal/);                              // P6
    for (const id of ['ADP_MAOI_01', 'ADP_MAOI_02', 'ADP_MAOI_03', 'ADP_MAOI_04']) {   // P7
      expect([id, esById[id][K]]).toEqual([id, expect.stringMatching(/^FDA\/EMA: evitar/)]);
      expect([id, enById[id][K]]).toEqual([id, expect.stringMatching(/^FDA\/EMA: avoid/)]);
    }
    expect([esById.ADP_RAPID_04.nivel_sedacion, enById.ADP_RAPID_04.nivel_sedacion]).toEqual(['3', '3']); // Z1
  });
});

describe('Contenido estático y quiz (revisión pre-lanzamiento 2026-12)', () => {
  const guias = load('guias_clinicas.json');
  const byId = Object.fromEntries(synergies.map(s => [s.id, s]));
  const allText = (o) => JSON.stringify(o);

  test('decisiones del Owner sobre combinaciones y guías (2026-12-10)', async () => {
    const { isSubsetList } = await import('../src/lib/quizUtils.js');
    const peri = guias.conditions.find(c => c.id === 'perinatal');                 // G1
    expect(allText(peri)).toMatch(/brexanolona se retiró/);
    expect(allText(peri)).toMatch(/brexanolone was withdrawn/);
    expect(byId.welloft_heroic.warnings.join(' ')).not.toMatch(/\bTCA\b/);         // SY1
    expect(byId.ssri_snri_lithium.description).toMatch(/Nivel 2/);                 // SY2
    expect(allText(byId.ssri_snri_lithium)).not.toMatch(/Nivel (de Evidencia )?1|Level 1/i);
    expect(byId.ssri_snri_lithium.warnings.join(' ')).toMatch(/síndrome serotoninérgico/); // SY3
    expect(byId.ssri_snri_lithium.warnings_en.join(' ')).toMatch(/serotonin syndrome/);
    expect(byId.ssri_snri_aripiprazole.warnings[0]).toMatch(/máximo 15 mg\/día/);  // SY4
    expect(allText(synergies)).not.toMatch(/"Milnacipran"/);                       // SY5
    expect(isSubsetList('IMAO', 'IMAO; Linezolid; Azul de metileno IV')).toBe(true); // Q1
    expect(isSubsetList('IMAO; Pimozida', 'IMAO; Linezolid; Azul de metileno IV')).toBe(false);
    expect(isSubsetList('Alto', 'Moderado')).toBe(false);
  });

  test('las combinaciones solo nombran fármacos del dataset', () => {
    const names = new Set(es.map(f => f.nombre_generico));
    for (const s of synergies) for (const d of s.drugs ?? []) expect([s.id, d, names.has(d)]).toEqual([s.id, d, true]);
  });
});

describe('Farmacogenómica y boxed warning (revisión pre-lanzamiento 2026-12)', () => {
  // black_box_warning = «¿tiene boxed warning en su ficha técnica estadounidense (FDA)?»
  // true / false / null (sin ficha FDA: el campo no aplica).
  const SIN_FICHA_FDA = ['ADP_ATYP_06', 'ADP_ATYP_07', 'ADP_ATYP_08', 'ADP_NRI_01', 'ADP_MAOI_05', 'ADP_TCA_09', 'ADP_TCA_10'];

  test('fármacos sin ficha FDA tienen black_box_warning null en ambos idiomas', () => {
    for (const id of SIN_FICHA_FDA) {
      expect([id, esById[id].black_box_warning, enById[id].black_box_warning]).toEqual([id, null, null]);
      expect(esById[id].fecha_aprobacion_fda).toBe('Nunca_aprobado');
    }
  });

  test('fármacos con ficha FDA tienen black_box_warning booleano', () => {
    for (const d of es) {
      if (SIN_FICHA_FDA.includes(d.id_farmaco)) continue;
      expect([d.id_farmaco, typeof d.black_box_warning]).toEqual([d.id_farmaco, 'boolean']);
    }
    expect(esById.ADP_RAPID_01.black_box_warning).toBe(false); // ketamina: ficha FDA sin boxed warning
    expect(esById.ADP_AUG_06.black_box_warning).toBe(false);   // modafinilo
  });

  test('null no muestra la alerta de caja negra', () => {
    const [d] = normalizeDatasetItems([{ black_box_warning: null }]);
    expect(d._norm.flags.black_box_warning).toBeNull();
  });

  test('paroxetina: CYP2D6 con recomendación CPIC 2023 (PMID 37032427)', () => {
    expect(esById.ADP_SSRI_03.polimorfismos_relevantes).toMatch(/^CYP2D6 \(CPIC 2023/);
    expect(enById.ADP_SSRI_03.polimorfismos_relevantes).toMatch(/^CYP2D6 \(CPIC 2023/);
  });

  test('ningún fármaco deja vacío el campo de farmacogenómica', () => {
    for (const d of [...es, ...en]) {
      expect([d.id_farmaco, String(d.polimorfismos_relevantes ?? '').trim().length > 0]).toEqual([d.id_farmaco, true]);
    }
    expect(esById.ADP_AUG_05.polimorfismos_relevantes).toBe('Sin guía CPIC aplicable');
  });
});

describe('Sedación, activación y farmacogenómica alineadas ES/EN (decisión del Owner 2026-12-10)', () => {
  test('nivel_sedacion y perfil_activacion_ord idénticos en ambos idiomas', () => {
    for (const d of es) {
      const n = enById[d.id_farmaco];
      expect([d.id_farmaco, String(n.nivel_sedacion)]).toEqual([d.id_farmaco, String(d.nivel_sedacion)]);
    }
    const esN = Object.fromEntries(normalizeDatasetItems(es).map(d => [d.id_farmaco, d._norm.ord]));
    for (const d of normalizeDatasetItems(en)) expect([d.id_farmaco, d._norm.ord]).toEqual([d.id_farmaco, esN[d.id_farmaco]]);
  });

  test('valores de sedación decididos (fichas FDA / Maudsley)', () => {
    const exp = { ADP_SSRI_01: '1', ADP_SSRI_04: '1', ADP_SSRI_05: '1', ADP_SNRI_01: '1', ADP_SNRI_02: '1', ADP_SNRI_03: '1',
      ADP_TCA_01: '2', ADP_TCA_03: '1', ADP_TCA_06: '3', ADP_MAOI_01: '1', ADP_MAOI_03: '1' };
    for (const [id, v] of Object.entries(exp)) expect([id, String(esById[id].nivel_sedacion)]).toEqual([id, v]);
  });

  test('activación: vortioxetina neutra, fluvoxamina baja', () => {
    expect([esById.ADP_ATYP_04.perfil_activacion, enById.ADP_ATYP_04.perfil_activacion]).toEqual(['Neutro', 'Neutral']);
    expect([esById.ADP_SSRI_06.perfil_activacion, enById.ADP_SSRI_06.perfil_activacion]).toEqual(['Bajo', 'Low']);
  });

  test('farmacogenómica según CPIC 2023', () => {
    expect(esById.ADP_SSRI_06.polimorfismos_relevantes).toMatch(/^CYP2D6/);
    expect(enById.ADP_SSRI_06.polimorfismos_relevantes).toMatch(/^CYP2D6/);
    expect(esById.ADP_SSRI_01.polimorfismos_relevantes).toMatch(/CYP2C19 y CYP2B6/);
    expect(enById.ADP_SSRI_01.polimorfismos_relevantes).toMatch(/CYP2C19 and CYP2B6/);
    for (const id of ['ADP_SNRI_04', 'ADP_MAOI_01', 'ADP_MAOI_02', 'ADP_MAOI_03', 'ADP_MAOI_04', 'ADP_ATYP_02', 'ADP_ATYP_03']) {
      expect([id, esById[id].polimorfismos_relevantes]).toEqual([id, expect.stringMatching(/^Sin guía CPIC/)]);
      expect([id, enById[id].polimorfismos_relevantes]).toEqual([id, expect.stringMatching(/^No CPIC guideline/)]);
    }
  });
});
