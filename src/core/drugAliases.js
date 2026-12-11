/* ============================================================
   src/core/drugAliases.js
   Identidad estable de fármacos entre idiomas.

   switching_matrix.json y synergies.json nombran los fármacos por su
   nombre genérico en español. Con el dataset EN cargado esos nombres no
   coinciden ("sertralina" ≠ "Sertraline"), así que se resuelven a su
   id_farmaco, que es el mismo en ambos datasets (ver tests/datasetParity).
   ============================================================ */

export const DRUG_ID_BY_ES_NAME = Object.freeze({
  "ketamina": "ADP_RAPID_01",
  "esketamina (intranasal)": "ADP_RAPID_02",
  "brexanolona": "ADP_RAPID_03",
  "zuranolona": "ADP_RAPID_04",
  "bupropion": "ADP_ATYP_01",
  "mirtazapina": "ADP_ATYP_02",
  "trazodona": "ADP_ATYP_03",
  "vortioxetina": "ADP_ATYP_04",
  "vilazodona": "ADP_ATYP_05",
  "agomelatina": "ADP_ATYP_06",
  "mianserina": "ADP_ATYP_07",
  "tianeptina": "ADP_ATYP_08",
  "reboxetina": "ADP_NRI_01",
  "fenelzina": "ADP_MAOI_01",
  "tranilcipromina": "ADP_MAOI_02",
  "isocarboxazida": "ADP_MAOI_03",
  "selegilina (parche transdermico)": "ADP_MAOI_04",
  "moclobemida": "ADP_MAOI_05",
  "sertralina": "ADP_SSRI_01",
  "fluoxetina": "ADP_SSRI_02",
  "paroxetina": "ADP_SSRI_03",
  "citalopram": "ADP_SSRI_04",
  "escitalopram": "ADP_SSRI_05",
  "fluvoxamina": "ADP_SSRI_06",
  "venlafaxina": "ADP_SNRI_01",
  "desvenlafaxina": "ADP_SNRI_02",
  "duloxetina": "ADP_SNRI_03",
  "levomilnacipran": "ADP_SNRI_04",
  "imipramina": "ADP_TCA_01",
  "amitriptilina": "ADP_TCA_02",
  "nortriptilina": "ADP_TCA_03",
  "desipramina": "ADP_TCA_04",
  "doxepina": "ADP_TCA_05",
  "clomipramina": "ADP_TCA_06",
  "maprotilina": "ADP_TCA_07",
  "amoxapina": "ADP_TCA_08",
  "dosulepina": "ADP_TCA_09",
  "lofepramina": "ADP_TCA_10",
  "aripiprazol": "ADP_AUG_01",
  "quetiapina": "ADP_AUG_02",
  "brexpiprazol": "ADP_AUG_03",
  "litio (carbonato)": "ADP_AUG_04",
  "liotironina (t3)": "ADP_AUG_05",
  "modafinilo": "ADP_AUG_06",
  "lisdexanfetamina": "ADP_AUG_07",
});

/** Minúsculas y sin acentos, para comparar nombres de forma estable. */
export function normalizeDrugName(s) {
  return String(s ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Resuelve lo que llega en una URL (id interno, nombre genérico en español o
 * inglés, con o sin acentos, con guiones o espacios) al id_farmaco del dataset.
 * Devuelve null si no corresponde a ningún fármaco.
 * @param {string} raw
 * @param {Array<{id_farmaco: string, nombre_generico?: string}>} farmacos
 */
export function resolveDrugRef(raw, farmacos = []) {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  const exact = farmacos.find(f => String(f.id_farmaco) === value);
  if (exact) return String(exact.id_farmaco);
  const slug = s => normalizeDrugName(s).replace(/[^a-z0-9]+/g, " ").trim();
  const wanted = slug(value);
  if (!wanted) return null;
  const byName = farmacos.find(f => slug(f.nombre_generico) === wanted);
  if (byName) return String(byName.id_farmaco);
  const aliasKey = Object.keys(DRUG_ID_BY_ES_NAME).find(k => slug(k) === wanted);
  const aliasId = aliasKey ? DRUG_ID_BY_ES_NAME[aliasKey] : null;
  return aliasId && farmacos.some(f => String(f.id_farmaco) === aliasId) ? aliasId : null;
}

/**
 * ¿El nombre (en español, tal como aparece en los JSON clínicos) designa a
 * este fármaco? Compara por nombre normalizado y, si no coincide, por id.
 */
export function drugMatchesName(drug, esName) {
  if (!drug || !esName) return false;
  const n = normalizeDrugName(esName);
  if (normalizeDrugName(drug.nombre_generico) === n) return true;
  const id = DRUG_ID_BY_ES_NAME[n];
  return !!id && String(drug.id_farmaco) === id;
}

/**
 * Variante tolerante para listas de sinergias: el nombre del fármaco
 * contiene al nombre de referencia (p. ej. "Litio (Carbonato)"), o el id coincide.
 */
export function drugIncludesName(drug, esName) {
  if (!drug || !esName) return false;
  const n = normalizeDrugName(esName);
  if (normalizeDrugName(drug.nombre_generico).includes(n)) return true;
  const id = DRUG_ID_BY_ES_NAME[n];
  return !!id && String(drug.id_farmaco) === id;
}
