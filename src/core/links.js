/* ============================================================
   src/core/links.js
   Los enlaces internos se escriben como rutas de la app ("/farmaco/x", "/") y aquí se
   convierten en URLs reales: con la base del despliegue y el prefijo /en del idioma activo.
   Así "abrir en pestaña nueva" y copiar el enlace funcionan bajo /antidepresivos/ y en inglés.
   Convención: docs/CONVENCION_URL.md
   ============================================================ */

import { withBase, withLocale, stripBase } from "./urlConvention.js";

/** Ruta interna (no recurso estático): empieza por "/", no por "//", y el último tramo no lleva extensión. */
function isAppPath(href) {
  if (!href || !href.startsWith("/") || href.startsWith("//")) return false;
  const last = href.split(/[?#]/)[0].split("/").pop() || "";
  return !last.includes(".");
}

/** URL real de una ruta de la app para el idioma dado. Idempotente. */
export function toRealHref(href, locale) {
  return withBase(withLocale(stripBase(href), locale));
}

function rewrite(a, locale) {
  const href = a.getAttribute("href");
  if (!isAppPath(href)) return;
  const real = toRealHref(href, locale);
  if (real !== href) a.setAttribute("href", real);
}

/**
 * Reescribe los enlaces presentes y los que se añadan después (vistas, modales, shell).
 * @param {() => string} getLocale  idioma activo ("es" | "en")
 */
export function initLinkRebase(getLocale) {
  const fix = (node) => {
    if (node.nodeType !== 1) return;
    const locale = getLocale();
    if (node.tagName === "A") rewrite(node, locale);
    node.querySelectorAll?.("a[href^='/']").forEach((a) => rewrite(a, locale));
  };
  fix(document.body);
  new MutationObserver((records) => {
    for (const r of records) r.addedNodes.forEach(fix);
  }).observe(document.body, { childList: true, subtree: true });
}
