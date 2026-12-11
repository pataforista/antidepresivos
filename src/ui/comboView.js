// src/ui/comboView.js
import { store } from "../core/store.js";
import { escapeHtml } from "../core/utils.js";
import { i18n } from "../core/i18n.js";
import { drugIncludesName } from "../core/drugAliases.js";

import { icon } from "./icons.js";
export function renderCombo(view) {
    const state = store.getState();
    const dataset = state.data?.dataset?.farmacos ?? [];
    const synergies = state.data?.synergies ?? [];

    // Sort alphabetically
    const farmacos = [...dataset].sort((a, b) => a.nombre_generico.localeCompare(b.nombre_generico));

    view.innerHTML = `
        <div class="animate-fade-in">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--space-6); gap:var(--space-4); flex-wrap:wrap;">
                <div>
                    <h1 class="h2" style="margin:0">${i18n.t("combo_title")}</h1>
                    <p class="text-sm text-muted">${i18n.t("combo_subtitle")}</p>
                </div>
                <a href="/" class="btn btn--outline text-xs" style="font-weight:700">← ${i18n.t("btn_back")} ${i18n.t("btn_list")}</a>
            </div>

            <div class="card glass-effect" style="padding: var(--space-6); border-radius: var(--radius-2xl); margin-bottom: var(--space-8);">
                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px;">
                    <div class="field-box" style="background: var(--color-bg); border-radius: var(--radius-xl);">
                        <label class="field-box__label" for="comboPrimary">${i18n.t("combo_select_primary")}</label>
                        <select id="comboPrimary" class="btn btn--ghost" style="width:100%; text-align:left; padding: 8px 0; font-size: 1.1rem; border: none; box-shadow: none;">
                            <option value="">${i18n.t("select")}</option>
                            ${farmacos.map(f => `<option value="${escapeHtml(f.id_farmaco)}">${escapeHtml(f.nombre_generico)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="field-box" style="background: var(--color-bg); border-radius: var(--radius-xl);">
                        <label class="field-box__label" for="comboSecondary">${i18n.t("combo_select_secondary")}</label>
                        <select id="comboSecondary" class="btn btn--ghost" style="width:100%; text-align:left; padding: 8px 0; font-size: 1.1rem; border: none; box-shadow: none;">
                            <option value="">${i18n.t("select")}</option>
                            ${farmacos.map(f => `<option value="${escapeHtml(f.id_farmaco)}">${escapeHtml(f.nombre_generico)}</option>`).join('')}
                        </select>
                    </div>
                </div>
                
                <div id="comboResultContainer" style="margin-top: 40px; display:none;">
                    <!-- Result will be injected here -->
                </div>

                <div id="comboEmpty" style="text-align:center; padding: 60px; color: var(--color-text-muted);">
                    <div style="font-size:4rem; margin-bottom:var(--space-4); opacity:0.2">${icon("flask")}</div>
                    <p style="font-weight:600; max-width: 300px; margin: 0 auto;">${i18n.t("combo_empty_state")}</p>
                </div>
            </div>

            <div class="alert alert--info" style="margin-top: var(--space-8); border-radius: var(--radius-xl);">
                <div class="text-xs" style="line-height:1.6">
                    ${i18n.getLocale() === "en"
                        ? "<strong>Note for clinicians:</strong> The synergies shown are based on known pharmacodynamic mechanisms (e.g. Stahl, CANMAT). Always assess individual tolerability and the risk of cumulative adverse effects."
                        : "<strong>Nota para el clínico:</strong> Las sinergias presentadas se basan en mecanismos farmacodinámicos conocidos (ej. Stahl, CANMAT). Evalúe siempre la tolerancia individual y el riesgo de efectos adversos acumulativos."}
                </div>
            </div>
        </div>
    `;

    const primSel = view.querySelector('#comboPrimary');
    const secSel = view.querySelector('#comboSecondary');

    const update = () => {
        const id1 = primSel.value;
        const id2 = secSel.value;
        renderResult(id1, id2, view, synergies, dataset);
    };

    primSel.addEventListener('change', update);
    secSel.addEventListener('change', update);
}

function renderResult(id1, id2, view, synergies, dataset) {
    const container = view.querySelector('#comboResultContainer');
    const empty = view.querySelector('#comboEmpty');

    if (!id1 || !id2) {
        if (container) container.style.display = 'none';
        if (empty) empty.style.display = 'block';
        return;
    }

    if (container) container.style.display = 'block';
    if (empty) empty.style.display = 'none';

    const drug1 = dataset.find(f => String(f.id_farmaco) === String(id1));
    const drug2 = dataset.find(f => String(f.id_farmaco) === String(id2));

    if (!drug1 || !drug2) return;

    if (String(id1) === String(id2)) {
        container.innerHTML = `
            <div class="animate-fade-in card" style="text-align:center; padding: 32px; background: var(--color-surface-raised); border-radius: var(--radius-2xl);">
                <div style="font-size: 2rem; margin-bottom: 12px;">↶</div>
                <p class="text-sm" style="max-width: 400px; margin: 0 auto; color: var(--color-text-muted);">
                    ${i18n.getLocale() === 'en' ? 'Select two different drugs to evaluate a combination.' : 'Selecciona dos fármacos distintos para evaluar una combinación.'}
                </p>
            </div>`;
        return;
    }

    // Comprobación de seguridad IMAO: detecta de forma robusta (insensible a acentos)
    // las combinaciones contraindicadas IMAO + serotoninérgico (ISRS/IRSN/tricíclicos),
    // que la búsqueda por clases no captaba por desajustes de acento/abreviatura.
    const maoiDanger =
        (isMAOIDrug(drug1) && isSerotonergicDrug(drug2)) ||
        (isMAOIDrug(drug2) && isSerotonergicDrug(drug1)) ||
        (isMAOIDrug(drug1) && isMAOIDrug(drug2));
    const dangerEntry = synergies.find(s => s.type === "danger");

    const found = (maoiDanger && dangerEntry) ? dangerEntry : findSynergy(drug1, drug2, synergies);

    if (found) {
        // Campos traducidos (`*_en`) con respaldo al texto original en español.
        const en = i18n.getLocale() === "en";
        const tr = (key) => (en && found[`${key}_en`] != null ? found[`${key}_en`] : found[key]);
        container.innerHTML = `
            <div class="animate-fade-in">
                <div class="card ${found.type === 'danger' ? 'alert--danger' : 'card--tonal'}" style="margin-bottom: 24px; padding: 24px; border-radius: var(--radius-2xl);">
                    <div style="display:flex; align-items:center; gap:16px; margin-bottom: 16px;">
                        <div style="font-size: 2.5rem;">${found.type === 'danger' ? icon("warn") : icon("sparkle")}</div>
                        <div>
                            <h3 style="margin:0; font-family:var(--font-headers); font-weight:600; font-size: 1.5rem;">${escapeHtml(tr("name"))}</h3>
                            <p style="margin:0; font-size: 0.9rem; opacity: 0.8;">${escapeHtml(tr("description"))}</p>
                        </div>
                    </div>
                    
                    <div style="display:grid; grid-template-columns: 1fr; gap: 20px;">
                        <div class="field-box" style="background: rgba(255,255,255,0.3); padding: 20px; border-radius: var(--radius-xl);">
                             <label class="field-box__label" style="color: inherit; opacity: 0.7;">${i18n.t("combo_mechanism")}</label>
                             <p style="margin: 8px 0 0; line-height: 1.6; font-weight: 500;">${escapeHtml(tr("mechanism"))}</p>
                        </div>

                        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px;">
                            <div class="card" style="background: rgba(255,255,255,0.4); border:none; padding: 20px; border-radius: var(--radius-xl);">
                                <label class="field-box__label">${i18n.t("combo_benefits")}</label>
                                <ul style="margin: 8px 0 0; padding-left: 20px; font-size: 0.85rem; line-height: 1.5;">
                                    ${(tr("clinical_benefits") || []).map(b => `<li>${escapeHtml(b)}</li>`).join('')}
                                </ul>
                            </div>
                            <div class="card" style="background: rgba(255,255,255,0.4); border:none; padding: 20px; border-radius: var(--radius-xl);">
                                <label class="field-box__label">${i18n.t("combo_warnings")}</label>
                                <ul style="margin: 8px 0 0; padding-left: 20px; font-size: 0.85rem; line-height: 1.5;">
                                    ${(tr("warnings") || []).map(w => `<li>${escapeHtml(w)}</li>`).join('')}
                                </ul>
                            </div>
                        </div>
                    </div>

                    <div style="margin-top: 20px; border-top: 1px solid rgba(0,0,0,0.1); padding-top: 12px; font-size: 0.75rem; opacity: 0.6;">
                        <strong>${en ? 'Sources' : 'Fuentes'}:</strong> ${escapeHtml((tr("sources") || []).join(', '))}
                    </div>
                </div>
            </div>
        `;
    } else {
        container.innerHTML = `
            <div class="animate-fade-in card" style="text-align:center; padding: 40px; background: var(--color-surface-raised); border-radius: var(--radius-2xl);">
                <div style="font-size: 2.5rem; margin-bottom: 16px;">${icon("help")}</div>
                <p class="text-sm" style="max-width: 400px; margin: 0 auto; color: var(--color-text-muted);">
                    ${i18n.t("combo_not_found")}
                </p>
                <div style="margin-top: 20px; display:flex; gap: 8px; justify-content: center;">
                    <span class="chip">${escapeHtml(drug1.clase_terapeutica)}</span>
                    <span style="font-size: 1.4rem;">+</span>
                    <span class="chip">${escapeHtml(drug2.clase_terapeutica)}</span>
                </div>
            </div>
        `;
    }
}

/* ── Detección de clase insensible a acentos/abreviaturas ─────────── */
function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function isMAOIDrug(d) {
    const s = norm(d.clase_terapeutica) + " " + norm(d.mecanismo_principal);
    return /\bimao\b|maoi|\brima\b|monoaminooxidasa|monoamine oxidase|\bmao-?[ab]\b/.test(s);
}

function isSerotonergicDrug(d) {
    const s = norm(d.clase_terapeutica) + " " + norm(d.mecanismo_principal) + " " + norm(d.nombre_generico);
    return /isrs|ssri|irsn|snri|dual|triciclico|tricyclic|\bsari\b|vortioxetina|vilazodona|trazodona|clomipramina|imipramina/.test(s);
}

function findSynergy(d1, d2, synergies) {
    const c1 = d1.clase_terapeutica?.toLowerCase() || "";
    const c2 = d2.clase_terapeutica?.toLowerCase() || "";

    // 1. Coincidencia por nombres de fármaco. Admite un campo opcional `require`
    //    (todos sus nombres deben estar presentes) para combinaciones del tipo
    //    "cualquier ISRS + Trazodona" y evitar falsos positivos (p. ej. ISRS+ISRS).
    const exact = synergies.find(s => {
        if (!Array.isArray(s.drugs) || s.drugs.length < 2) return false;
        // drugIncludesName resuelve también el dataset EN (nombres en inglés) por id.
        const hit1 = s.drugs.some(d => drugIncludesName(d1, d));
        const hit2 = s.drugs.some(d => drugIncludesName(d2, d));
        if (!hit1 || !hit2) return false;
        if (Array.isArray(s.require) &&
            !s.require.every(r => drugIncludesName(d1, r) || drugIncludesName(d2, r))) {
            return false;
        }
        return true;
    });
    if (exact) return exact;

    // 2. Coincidencia por clases. Exige DOS clases distintas (una por fármaco) para no
    //    marcar como sinergia una pareja de la misma clase (p. ej. ISRS + ISRS).
    //    La alerta IMAO se gestiona aparte en renderResult.
    const classMatch = synergies.find(s => {
        if (s.type === "danger" || !Array.isArray(s.drug_classes)) return false;
        const cls = s.drug_classes.map(c => c.toLowerCase());
        for (let i = 0; i < cls.length; i++) {
            for (let j = 0; j < cls.length; j++) {
                if (i !== j && c1.includes(cls[i]) && c2.includes(cls[j])) return true;
            }
        }
        return false;
    });
    return classMatch;
}
