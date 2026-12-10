// Lista negra del sistema visual "humano" (docs/PLAN_UNIFICACION_ESTETICA.md §5) como prueba.
// Es la misma que usa antipsicoticos-v3 (__tests__/design/blacklist.test.js), adaptada a esta app.
// Una excepción se acepta sólo si la línea lleva el comentario "lista negra: <motivo>".
import { describe, it, expect } from '@jest/globals';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function walk(dir, ext, acc = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, ext, acc);
    else if (ext.some((e) => name.endsWith(e))) acc.push(full);
  }
  return acc;
}

const CSS_FILES = walk(resolve(ROOT, 'src/styles'), ['.css']).filter((f) => !f.endsWith('print.css'));
// Vistas e interfaz. Quedan fuera los datos clínicos (src/data) y la lógica sin interfaz.
const JS_FILES = [resolve(ROOT, 'src/app.js'), ...walk(resolve(ROOT, 'src/ui'), ['.js'])];

const CSS_RULES = [
  ['sombra desplazada', /box-shadow:[^;]*\b[1-9]\d*px [1-9]\d*px 0(px)? [^0-9]/],
  ['borde de 2 px o más (salvo borde izquierdo de alerta)', /(?<!-left|outline):\s*[2-9](\.\d+)?px (solid|dashed)/],
  ['mayúsculas forzadas', /text-transform:\s*uppercase/],
  ['peso 800/900', /font-weight:\s*(800|900)/],
];

// Emojis en la interfaz (regla 11 de AGENTS.md de antipsicoticos). Flechas, ✓, ✕, ✗ y ★ son tipografía.
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{2604}\u{2607}-\u{26FF}\u{2B00}-\u{2BFF}\u{2728}\u{25B6}]/u;
const SHOUT = /\.toUpperCase\(\)/;
const WEIGHT_ATTR = /font-weight="(800|900)"/;

const sourceLines = (file) => readFileSync(file, 'utf8').split('\n')
  .map((line, i) => [i + 1, line])
  .filter(([, line]) => !/lista negra:/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line));

const offenders = (files, re) => files.flatMap((f) =>
  sourceLines(f).filter(([, line]) => re.test(line)).map(([n, line]) => `${relative(ROOT, f)}:${n}: ${line.trim().slice(0, 100)}`));

describe('lista negra en CSS', () => {
  for (const [label, re] of CSS_RULES) {
    it(`sin ${label}`, () => expect(offenders(CSS_FILES, re)).toEqual([]));
  }
});

describe('lista negra en vistas', () => {
  it('sin emojis decorativos', () => expect(offenders(JS_FILES, EMOJI)).toEqual([]));
  it('sin mayúsculas forzadas con toUpperCase()', () => expect(offenders(JS_FILES, SHOUT)).toEqual([]));
  it('sin font-weight 800/900 en atributos SVG', () => expect(offenders(JS_FILES, WEIGHT_ATTR)).toEqual([]));
});

describe('textos de interfaz', () => {
  const locales = JSON.parse(readFileSync(resolve(ROOT, 'public/data/locales.json'), 'utf8'));
  for (const lang of Object.keys(locales)) {
    it(`${lang}: ningún texto en MAYÚSCULAS fijas`, () => {
      const shouting = Object.entries(locales[lang]).filter(([, v]) =>
        typeof v === 'string' && /[A-ZÁÉÍÓÚÑ]{4}/.test(v) && v === v.toUpperCase());
      // Siglas cortas (QT, ISRS…) no cuentan: sólo frases en mayúsculas.
      const phrases = shouting.filter(([, v]) => v.trim().split(/\s+/).length >= 2 || v.length >= 8);
      expect(phrases.map(([k]) => k)).toEqual([]);
    });
  }
});
