import { describe, it, expect } from '@jest/globals';
import {
  normalizeBase, stripBase, withBase, splitLocale, withLocale, localeFromPathname,
} from '../src/core/urlConvention.js';

describe('convención de URL (docs/CONVENCION_URL.md)', () => {
  it('normalizeBase', () => {
    expect(normalizeBase('/')).toBe('');
    expect(normalizeBase('')).toBe('');
    expect(normalizeBase(undefined)).toBe('');
    expect(normalizeBase('/antidepresivos/')).toBe('/antidepresivos');
    expect(normalizeBase('antidepresivos')).toBe('/antidepresivos');
  });

  it('stripBase / withBase son inversas dentro de la base', () => {
    const base = '/antidepresivos';
    expect(stripBase('/antidepresivos', base)).toBe('/');
    expect(stripBase('/antidepresivos/', base)).toBe('/');
    expect(stripBase('/antidepresivos/farmaco/x', base)).toBe('/farmaco/x');
    expect(stripBase('/antidepresivosX/quiz', base)).toBe('/antidepresivosX/quiz');
    expect(withBase('/en/quiz', base)).toBe('/antidepresivos/en/quiz');
    expect(withBase('/', base)).toBe('/antidepresivos/');
    expect(stripBase('/quiz', '')).toBe('/quiz');
    expect(withBase('/quiz', '')).toBe('/quiz');
  });

  it('splitLocale reconoce /en solo como segmento completo', () => {
    expect(splitLocale('/en')).toEqual({ locale: 'en', path: '/' });
    expect(splitLocale('/en/')).toEqual({ locale: 'en', path: '/' });
    expect(splitLocale('/en/quiz')).toEqual({ locale: 'en', path: '/quiz' });
    expect(splitLocale('/en/comparador?ids=a,b')).toEqual({ locale: 'en', path: '/comparador?ids=a,b' });
    expect(splitLocale('/en?x=1')).toEqual({ locale: 'en', path: '/?x=1' });
    expect(splitLocale('/enfermedad')).toEqual({ locale: null, path: '/enfermedad' });
    expect(splitLocale('/quiz')).toEqual({ locale: null, path: '/quiz' });
  });

  it('withLocale es idempotente', () => {
    expect(withLocale('/', 'en')).toBe('/en/');
    expect(withLocale('/quiz', 'en')).toBe('/en/quiz');
    expect(withLocale('/en/quiz', 'en')).toBe('/en/quiz');
    expect(withLocale('/en/quiz', 'es')).toBe('/quiz');
    expect(withLocale('/quiz', 'es')).toBe('/quiz');
    expect(withLocale('/farmaco/a%20b?z=1', 'en')).toBe('/en/farmaco/a%20b?z=1');
  });

  it('localeFromPathname', () => {
    expect(localeFromPathname('/en/quiz', '')).toBe('en');
    expect(localeFromPathname('/quiz', '')).toBeNull();
    expect(localeFromPathname('/antidepresivos/en/', '/antidepresivos')).toBe('en');
    expect(localeFromPathname('/antidepresivos/quiz', '/antidepresivos')).toBeNull();
  });
});
