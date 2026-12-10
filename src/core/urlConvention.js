/* ============================================================
   src/core/urlConvention.js
   Convención de URL común a las apps del proyecto (docs/CONVENCION_URL.md):

     <base>/...       español     (sin prefijo de idioma)
     <base>/en/...    inglés

   <base> es "" en un dominio propio y "/antidepresivos" cuando la app vive bajo el
   origen único (docs/PLAN_UNIFICACION_ESTETICA.md D1/D1.1). Sale de `base` de Vite.
   Funciones puras: sin DOM, para poder probarlas en Node.
   ============================================================ */

export const LANG_SEGMENT = "en";

/** "/", "" → ""; "/antidepresivos/" → "/antidepresivos". */
export function normalizeBase(raw) {
  let b = String(raw ?? "/").trim();
  if (!b.startsWith("/")) b = `/${b}`;
  return b.replace(/\/+$/, "");
}

/** Base de la compilación actual (Vite expone BASE_URL; en Node/Jest no existe y vale ""). */
export const BASE = normalizeBase(import.meta.env?.BASE_URL);

/** Quita la base: ("/antidepresivos/en/quiz", "/antidepresivos") → "/en/quiz". */
export function stripBase(pathname, base = BASE) {
  const p = String(pathname || "/");
  if (!base) return p || "/";
  if (p === base) return "/";
  if (p.startsWith(`${base}/`)) return p.slice(base.length);
  return p; // fuera de la base: se deja tal cual
}

/** Antepone la base a una ruta de la app: ("/en/quiz", "/antidepresivos") → "/antidepresivos/en/quiz". */
export function withBase(appPath, base = BASE) {
  const p = appPath.startsWith("/") ? appPath : `/${appPath}`;
  return `${base}${p}`;
}

/** Separa el idioma de una ruta de la app: "/en/quiz?x=1" → { locale: "en", path: "/quiz?x=1" }. */
export function splitLocale(appPath) {
  const m = String(appPath).match(/^\/en(?=\/|\?|#|$)(\/?)(.*)$/);
  if (!m) return { locale: null, path: appPath };
  return { locale: LANG_SEGMENT, path: `/${m[2]}` };
}

/** Aplica el idioma a una ruta de la app. Idempotente: no duplica el prefijo. */
export function withLocale(appPath, locale) {
  const { path } = splitLocale(appPath);
  if (locale !== LANG_SEGMENT) return path;
  return path === "/" ? "/en/" : `/en${path}`;
}

/** Idioma declarado por la URL (pathname completo con base) o null si no hay prefijo. */
export function localeFromPathname(pathname, base = BASE) {
  return splitLocale(stripBase(pathname, base)).locale;
}
