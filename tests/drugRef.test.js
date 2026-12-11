import { describe, it, expect } from '@jest/globals';
import { resolveDrugRef } from '../src/core/drugAliases.js';

const farmacos = [
  { id_farmaco: 'ADP_SSRI_01', nombre_generico: 'Sertralina' },
  { id_farmaco: 'ADP_SSRI_02', nombre_generico: 'Fluoxetina' },
  { id_farmaco: 'ADP_ATYP_01', nombre_generico: 'Bupropión' },
  { id_farmaco: 'ADP_RAPID_02', nombre_generico: 'Esketamina (intranasal)' },
];

describe('resolveDrugRef: referencias de fármaco en URLs', () => {
  it('acepta el id interno tal cual', () => {
    expect(resolveDrugRef('ADP_SSRI_02', farmacos)).toBe('ADP_SSRI_02');
  });

  it('resuelve el nombre genérico sin importar mayúsculas, acentos ni guiones', () => {
    expect(resolveDrugRef('sertralina', farmacos)).toBe('ADP_SSRI_01');
    expect(resolveDrugRef('Bupropion', farmacos)).toBe('ADP_ATYP_01');
    expect(resolveDrugRef('esketamina-intranasal', farmacos)).toBe('ADP_RAPID_02');
  });

  it('resuelve nombres del dataset inglés cargado', () => {
    expect(resolveDrugRef('sertraline', [{ id_farmaco: 'ADP_SSRI_01', nombre_generico: 'Sertraline' }])).toBe('ADP_SSRI_01');
  });

  it('usa el alias en español aunque el dataset cargado esté en inglés', () => {
    expect(resolveDrugRef('fluoxetina', [{ id_farmaco: 'ADP_SSRI_02', nombre_generico: 'Fluoxetine' }])).toBe('ADP_SSRI_02');
  });

  it('devuelve null para lo que no es un fármaco del dataset', () => {
    expect(resolveDrugRef('no-existe', farmacos)).toBeNull();
    expect(resolveDrugRef('', farmacos)).toBeNull();
    // alias conocido, pero ausente del dataset cargado
    expect(resolveDrugRef('venlafaxina', farmacos)).toBeNull();
  });
});
