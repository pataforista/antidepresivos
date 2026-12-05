// src/lib/cypParsing.js
/**
 * Extrae la potencia de inhibición de una isoenzima CYP a partir del texto libre
 * de `inhibicion_enzimatica_relevante`. El dataset usa varios formatos:
 *   "Inhibidor potente CYP2D6"                    (potencia antes de la enzima)
 *   "CYP2C19: inhibidor potente; CYP2D6: inhibidor" (potencia tras dos puntos)
 *   "Inhibidor potente CYP1A2 y moderado CYP2C19"  (dos enzimas en una frase)
 *   "Cyp3A4 (Inductor débil)"                      (inducción: no es inhibición)
 *   "Strong CYP2D6; Moderate CYP3A4"               (dataset EN)
 *
 * Devuelve "+++" (potente), "++" (moderado), "+" (débil o sin grado indicado)
 * o "-" (sin inhibición de esa enzima).
 */

const NO_INHIBITION = /^(no|n\/d|nula|ninguna.*|none.*|minima|mínima)$/i;

export function parseCypPotency(rawStr, enzymePattern) {
  if (!rawStr || typeof rawStr !== 'string') return '-';
  const text = rawStr.trim();
  if (!text || NO_INHIBITION.test(text)) return '-';

  // Cada fragmento describe, como mucho, una enzima.
  const segments = text.split(/;|\s+y\s+|\s+and\s+/i).map(s => s.trim()).filter(Boolean);

  let best = '-';
  for (const seg of segments) {
    if (!enzymePattern.test(seg)) continue;
    // Sustrato o inductor no es inhibición.
    if (/induct|inductor|inducer|sustrato|substrate/i.test(seg)) continue;

    const grade = /potente|fuerte|strong|potent/i.test(seg) ? '+++'
      : /moderad|moderate/i.test(seg) ? '++'
      : '+';
    if (rank(grade) > rank(best)) best = grade;
  }
  return best;
}

function rank(v) {
  return v === '+++' ? 3 : v === '++' ? 2 : v === '+' ? 1 : 0;
}
