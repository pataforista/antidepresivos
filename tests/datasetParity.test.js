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
