// src/lib/quizUtils.js
/**
 * Anti-ambigüedad del quiz para respuestas en forma de lista ("A; B; C").
 * Un distractor cuyos elementos estén todos contenidos en la respuesta correcta
 * también sería verdadero, así que no puede ofrecerse como opción incorrecta.
 */
const listItems = (v) => String(v ?? '').split(';').map(x => x.trim().toLowerCase()).filter(Boolean);

export function isSubsetList(candidate, correct) {
  const c = new Set(listItems(correct));
  const items = listItems(candidate);
  return c.size > 1 && items.length > 0 && items.every(x => c.has(x));
}
