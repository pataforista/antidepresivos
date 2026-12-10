#!/usr/bin/env node
/**
 * Candado de sincronía de los archivos compartidos del sistema "humano".
 * Especificación: docs/SHELL_COMPARTIDO.md (y PLAN_UNIFICACION_ESTETICA.md §8).
 *
 * Archivos vigilados (misma copia byte a byte en antipsicoticos-v3 y antidepresivos):
 *   humano-shell.js / .css      header, barra lateral, barra inferior, selector de apps
 *   humano-palette.js / .css    paleta Ctrl+K
 *   humano-tokens.css           tokens de diseño
 *
 * El archivo de hashes public/shared/humano-shared.sha256 es idéntico en ambos repos. Si alguien
 * edita una copia y no la otra, el hash de uno de los dos repos deja de coincidir con el lock
 * que el otro ya tiene, y la prueba falla en el repo desactualizado.
 *
 * Además comprueba que cada var(--x) usada en el CSS compartido esté definida en algún CSS del
 * repo (detecta erratas que de otro modo fallan en silencio).
 *
 * Uso:
 *   node scripts/check-shell.mjs           # verifica
 *   node scripts/check-shell.mjs --update  # reescribe el lock tras un cambio intencional
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LOCK_REL = 'public/shared/humano-shared.sha256';

/** Nombre lógico → rutas posibles (cada repo guarda los tokens en un sitio distinto). */
const SHARED = {
  'humano-shell.js': ['public/shared/humano-shell.js'],
  'humano-shell.css': ['public/shared/humano-shell.css'],
  'humano-palette.js': ['public/shared/humano-palette.js'],
  'humano-palette.css': ['public/shared/humano-palette.css'],
  'humano-tokens.css': ['public/humano-tokens.css', 'public/shared/humano-tokens.css'],
};
const SHARED_CSS = ['humano-shell.css', 'humano-palette.css'];

export function sha256(text) {
  // Normaliza CRLF para que Windows y Linux produzcan el mismo hash.
  return createHash('sha256').update(text.replace(/\r\n/g, '\n'), 'utf8').digest('hex');
}

function locate(root, name) {
  const found = SHARED[name].map((p) => join(root, p)).find((p) => existsSync(p));
  return found ?? null;
}

export function computeHashes(root = DEFAULT_ROOT) {
  const out = {};
  for (const name of Object.keys(SHARED)) {
    const path = locate(root, name);
    out[name] = path ? sha256(readFileSync(path, 'utf8')) : null;
  }
  return out;
}

export function readLock(root = DEFAULT_ROOT) {
  const path = join(root, LOCK_REL);
  if (!existsSync(path)) return null;
  const lock = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = line.match(/^([0-9a-f]{64})\s+(\S+)\s*$/);
    if (m) lock[m[2]] = m[1];
  }
  return lock;
}

export function writeLock(root = DEFAULT_ROOT) {
  const hashes = computeHashes(root);
  const missing = Object.keys(hashes).filter((n) => !hashes[n]);
  if (missing.length) throw new Error(`Faltan archivos compartidos: ${missing.join(', ')}`);
  const body = Object.keys(SHARED).map((n) => `${hashes[n]}  ${n}`).join('\n') + '\n';
  writeFileSync(join(root, LOCK_REL), body, 'utf8');
  return hashes;
}

function walkCss(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkCss(full, acc);
    else if (entry.name.endsWith('.css')) acc.push(full);
  }
  return acc;
}

const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** var(--x) sin valor de reserva que no está declarada (`--x:`) en ningún CSS del repo. */
export function findUndefinedVars(root = DEFAULT_ROOT) {
  const declared = new Set();
  const cssFiles = [...walkCss(join(root, 'public')), ...walkCss(join(root, 'src'))];
  for (const file of cssFiles) {
    for (const m of stripComments(readFileSync(file, 'utf8')).matchAll(/(--[\w-]+)\s*:/g)) declared.add(m[1]);
  }
  const problems = [];
  for (const name of SHARED_CSS) {
    const path = locate(root, name);
    if (!path) continue;
    const css = stripComments(readFileSync(path, 'utf8'));
    const used = new Set();
    for (const m of css.matchAll(/var\(\s*(--[\w-]+)\s*([,)])/g)) {
      if (m[2] === ')') used.add(m[1]); // con coma hay valor de reserva: no es un error
    }
    for (const v of used) {
      if (!declared.has(v)) problems.push(`${name}: var(${v}) no está definida en ningún CSS del repo`);
    }
  }
  return problems;
}

export function checkShared(root = DEFAULT_ROOT) {
  const problems = [];
  const actual = computeHashes(root);
  for (const [name, hash] of Object.entries(actual)) {
    if (!hash) problems.push(`${name}: archivo no encontrado`);
  }
  const lock = readLock(root);
  if (!lock) {
    problems.push(`Falta ${LOCK_REL}. Créalo con: npm run shell:update`);
  } else {
    for (const name of Object.keys(SHARED)) {
      if (!actual[name]) continue;
      if (!lock[name]) problems.push(`${name}: sin entrada en el lock`);
      else if (lock[name] !== actual[name]) {
        problems.push(
          `${name}: el contenido no coincide con el lock (${actual[name].slice(0, 12)} ≠ ${lock[name].slice(0, 12)}). ` +
          'Copia la versión de antipsicoticos-v3/public/shared/ o, si el cambio es intencional, ' +
          'cámbialo en los dos repos y ejecuta npm run shell:update en ambos.'
        );
      }
    }
  }
  problems.push(...findUndefinedVars(root));
  return { ok: problems.length === 0, problems };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--update')) {
    const hashes = writeLock();
    console.log(`[shell] Lock actualizado en ${LOCK_REL}`);
    for (const [n, h] of Object.entries(hashes)) console.log(`  ${h.slice(0, 12)}  ${n}`);
    process.exit(0);
  }
  const { ok, problems } = checkShared();
  if (ok) {
    console.log('[shell] OK — archivos compartidos coinciden con el lock y todas las variables CSS existen');
    process.exit(0);
  }
  console.error(`[shell] ERROR en ${relative(process.cwd(), DEFAULT_ROOT) || '.'}:`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
