// src/ui/interactView.js
import { store } from "../core/store.js";
import { escapeHtml } from "../core/utils.js";
import { i18n } from "../core/i18n.js";
import { parseCypPotency } from "../lib/cypParsing.js";

/* ── Columnas CYP a mostrar ──────────────────────────────────────── */
const CYP_COLS = [
    { key: "d6",  name: "CYP2D6",  pattern: /CYP2D6/i },
    { key: "a2",  name: "CYP1A2",  pattern: /CYP1A2/i },
    { key: "a4",  name: "CYP3A4",  pattern: /CYP3A4/i },
    { key: "c19", name: "CYP2C19", pattern: /CYP2C19/i },
    { key: "c9",  name: "CYP2C9",  pattern: /CYP2C9(?!9)/i }, // evita coincidir con CYP2C19
];

/* ── Parser de potencia desde texto libre ────────────────────────── */
// Ver src/lib/cypParsing.js: el parser anterior solo leía la potencia entre
// paréntesis tras la enzima y degradaba a "débil" a Fluoxetina/Paroxetina (CYP2D6).
function parsePotency(rawStr, col) {
    return parseCypPotency(rawStr, col.pattern);
}

function potencyScore(val) {
    return val === "+++" ? 3 : val === "++" ? 2 : val === "+" ? 1 : 0;
}

function drugTotalScore(row) {
    return CYP_COLS.reduce((sum, col) => sum + potencyScore(row[col.key]), 0);
}

/* ── Helpers visuales ────────────────────────────────────────────── */
const BADGE_CLASS = { "+++": "badge--red", "++": "badge--yellow", "+": "badge--gray" };
const BADGE_LABEL = {
    es: { "+++": "POTENTE", "++": "MODERADO", "+": "DÉBIL" },
    en: { "+++": "STRONG", "++": "MODERATE", "+": "WEAK" },
};

function renderBadge(val, en) {
    if (val === "-") return `<span style="color:var(--color-text-dim); font-weight:600; font-size:0.9rem">—</span>`;
    return `<span class="badge ${BADGE_CLASS[val]}" style="font-size:0.6rem;">${BADGE_LABEL[en ? "en" : "es"][val]}</span>`;
}

/* ── Perlas clínicas (texto estático, HTML de confianza) ─────────── */
const CLINICAL_PEARLS = [
    {
        tone: "danger",
        title: { es: "Tamoxifeno &amp; CYP2D6", en: "Tamoxifen &amp; CYP2D6" },
        es: "Fluoxetina y Paroxetina inhiben <strong>potentemente</strong> la conversión de tamoxifeno a endoxifeno (metabolito activo). <strong>Contraindicado en cáncer de mama en tratamiento activo.</strong> Alternativas: Venlafaxina, Sertralina (inhibición débil o mínima).",
        en: "Fluoxetine and Paroxetine <strong>potently</strong> inhibit the conversion of tamoxifen to endoxifen (active metabolite). <strong>Contraindicated in breast cancer under active treatment.</strong> Alternatives: Venlafaxine, Sertraline (weak or minimal inhibition)."
    },
    {
        tone: "danger",
        title: { es: "Clozapina &amp; CYP1A2", en: "Clozapine &amp; CYP1A2" },
        es: "Fluvoxamina eleva los niveles de clozapina hasta 5-10 veces por inhibición de CYP1A2. <strong>Riesgo de convulsiones, agranulocitosis y cardiotoxicidad.</strong> Si se requiere combinación, reducir dosis de clozapina hasta 1/3 y monitorizar estrechamente.",
        en: "Fluvoxamine raises clozapine levels up to 5-10 fold through CYP1A2 inhibition. <strong>Risk of seizures, agranulocytosis and cardiotoxicity.</strong> If the combination is required, reduce the clozapine dose to 1/3 and monitor closely."
    },
    {
        tone: "warning",
        title: { es: "Warfarina &amp; CYP2C9 / 3A4", en: "Warfarin &amp; CYP2C9 / 3A4" },
        es: "Fluvoxamina inhibe CYP2C9 y CYP3A4. Puede elevar el INR con warfarina y aumentar niveles de anticoagulantes NOAC metabolizados por 3A4. <strong>Controlar INR 3-5 días tras inicio o suspensión.</strong>",
        en: "Fluvoxamine inhibits CYP2C9 and CYP3A4. It can raise the INR with warfarin and increase levels of NOAC anticoagulants metabolized by 3A4. <strong>Check INR 3-5 days after starting or stopping.</strong>"
    },
    {
        tone: "warning",
        title: { es: "Nefazodona &amp; CYP3A4", en: "Nefazodone &amp; CYP3A4" },
        es: "Inhibidor potente de CYP3A4. Eleva significativamente niveles de benzodiacepinas (triazolam, alprazolam), estatinas (simvastatina), y ciclosporina. <strong>Revisar todo el régimen concomitante antes de prescribir.</strong>",
        en: "Potent CYP3A4 inhibitor. Significantly raises levels of benzodiazepines (triazolam, alprazolam), statins (simvastatin) and cyclosporine. <strong>Review the whole concomitant regimen before prescribing.</strong>"
    },
    {
        tone: "primary",
        title: { es: "Codeína &amp; CYP2D6", en: "Codeine &amp; CYP2D6" },
        es: "Los inhibidores potentes de CYP2D6 (Fluoxetina, Paroxetina, Bupropión) bloquean la conversión de codeína a morfina, reduciendo eficacia analgésica. <strong>Evaluar eficacia del analgésico en pacientes con estos antidepresivos.</strong>",
        en: "Strong CYP2D6 inhibitors (Fluoxetine, Paroxetine, Bupropion) block the conversion of codeine to morphine, reducing analgesic efficacy. <strong>Assess analgesic efficacy in patients on these antidepressants.</strong>"
    },
    {
        tone: "primary",
        title: { es: "Antipsicóticos &amp; CYP2D6", en: "Antipsychotics &amp; CYP2D6" },
        es: "Varios antipsicóticos (haloperidol, risperidona, aripiprazol) son sustratos de CYP2D6. La inhibición potente puede aumentar sus niveles y el riesgo de efectos extrapiramidales y QT prolongado. <strong>Monitorizar y reducir dosis del antipsicótico.</strong>",
        en: "Several antipsychotics (haloperidol, risperidone, aripiprazole) are CYP2D6 substrates. Potent inhibition can raise their levels and the risk of extrapyramidal effects and QT prolongation. <strong>Monitor and reduce the antipsychotic dose.</strong>"
    }
];

/* ── Render principal ────────────────────────────────────────────── */
export function renderInteract(view) {
    const state  = store.getState();
    const dataset = state.data?.dataset?.farmacos ?? [];
    const en = i18n.getLocale() === "en";
    const t = (es, enTxt) => (en ? enTxt : es);

    // Construir la tabla desde el dataset real
    const cypData = dataset
        .map(drug => {
            const raw = drug.inhibicion_enzimatica_relevante || "";
            const row = {
                name:  drug.nombre_generico,
                clase: drug.clase_terapeutica || "",
            };
            CYP_COLS.forEach(col => { row[col.key] = parsePotency(raw, col); });
            return row;
        })
        .filter(row => CYP_COLS.some(col => row[col.key] !== "-")) // Solo los que inhiben algo
        .sort((a, b) => drugTotalScore(b) - drugTotalScore(a));    // Más inhibidores primero

    view.innerHTML = `
        <div class="animate-fade-in">
            <!-- Cabecera -->
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--space-6); gap:var(--space-4); flex-wrap:wrap;">
                <div>
                    <h2 class="h2" style="margin:0">${t("Interaccionómetro CYP450", "CYP450 Interaction Map")}</h2>
                    <p class="text-muted" style="margin-top:var(--space-2); margin-bottom:0;">
                        ${t("Inhibición enzimática por antidepresivos", "Enzyme inhibition by antidepressants")} · <strong>${cypData.length}</strong> ${t("fármacos con inhibición relevante", "drugs with relevant inhibition")}
                    </p>
                </div>
                <a href="/" class="btn btn--outline text-xs" style="font-weight:700">← ${i18n.t("btn_back")} ${i18n.t("btn_list")}</a>
            </div>

            <!-- Leyenda -->
            <div style="display:flex; gap:var(--space-4); flex-wrap:wrap; margin-bottom:var(--space-6); align-items:center; padding:var(--space-4); background:var(--color-surface-raised); border-radius:var(--radius-md);">
                <span class="text-xs" style="font-weight:600; color:var(--color-text-muted); letter-spacing:normal;">${t("INTENSIDAD", "STRENGTH")}:</span>
                <span class="badge badge--red"    style="font-size:0.65rem;">${t("POTENTE — inhibe significativamente el metabolismo", "STRONG — markedly inhibits metabolism")}</span>
                <span class="badge badge--yellow" style="font-size:0.65rem;">${t("MODERADO — monitorizar", "MODERATE — monitor")}</span>
                <span class="badge badge--gray"   style="font-size:0.65rem;">${t("DÉBIL (o grado no especificado) — riesgo bajo en monoterapia", "WEAK (or unspecified) — low risk in monotherapy")}</span>
                <span style="color:var(--color-text-dim); font-size:0.85rem; font-weight:600">— = ${t("sin inhibición relevante", "no relevant inhibition")}</span>
            </div>

            <!-- Tabla CYP -->
            <div class="card glass-effect" style="padding:0; overflow:hidden;">
                <div class="compare-container" style="overflow-x:auto;">
                    <table class="compare-table" style="width:100%; border-collapse:collapse; min-width:600px;">
                        <thead>
                            <tr style="text-align:left;">
                                <th style="padding:var(--space-4) var(--space-5); background:var(--color-bg); font-family:var(--font-headers); font-size:0.7rem; letter-spacing:0.1em; border-bottom:2px solid var(--color-border); min-width:160px;">${t("FÁRMACO", "DRUG")}</th>
                                ${CYP_COLS.map(col => `
                                    <th style="padding:var(--space-4) var(--space-5); background:var(--color-bg); font-family:var(--font-headers); font-size:0.7rem; letter-spacing:0.1em; border-bottom:2px solid var(--color-border); text-align:center; white-space:nowrap;">${escapeHtml(col.name)}</th>
                                `).join("")}
                            </tr>
                        </thead>
                        <tbody>
                            ${cypData.map((row, i) => `
                                <tr style="${i % 2 === 1 ? "background:hsla(var(--color-primary-h),var(--color-primary-s),var(--color-primary-l),0.02);" : ""}">
                                    <td style="padding:var(--space-4) var(--space-5); border-bottom:1px solid var(--color-border);">
                                        <span style="font-weight:700;">${escapeHtml(row.name)}</span>
                                        <div class="text-xs text-muted" style="font-weight:600; margin-top:2px;">${escapeHtml(row.clase)}</div>
                                    </td>
                                    ${CYP_COLS.map(col => `
                                        <td style="padding:var(--space-4) var(--space-5); border-bottom:1px solid var(--color-border); text-align:center;">
                                            ${renderBadge(row[col.key], en)}
                                        </td>
                                    `).join("")}
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Perlas Clínicas -->
            <h3 class="h3" style="margin-top:var(--space-8); margin-bottom:var(--space-4);">${t("Perlas Clínicas Clave", "Key Clinical Pearls")}</h3>
            <div class="grid-cards" style="margin-bottom: var(--space-6);">
                ${CLINICAL_PEARLS.map(p => `
                <div class="card card--spotlight" style="padding:var(--space-5); border-left:4px solid var(--color-${p.tone});">
                    <h4 class="h4" style="color:var(--color-${p.tone}); margin-bottom:8px;">${en ? p.title.en : p.title.es}</h4>
                    <p class="text-sm" style="line-height:1.6">${en ? p.en : p.es}</p>
                </div>`).join("")}
            </div>

            <div class="alert alert--info">
                <div class="text-xs" style="line-height:1.7">
                    ${t(
                        "<strong>Fuente y limitaciones:</strong> Datos derivados del dataset clínico validado a partir de fichas técnicas FDA/EMA y Guías Maudsley. La inhibición enzimática puede variar por polimorfismos genéticos (CYP2D6 PM/UM), dosis y formulación. Para decisiones de alto riesgo, consultar siempre bases de datos especializadas (Lexicomp®, Micromedex®, Drugs.com) e individualizar según el paciente.",
                        "<strong>Source and limitations:</strong> Data derived from the clinical dataset validated against FDA/EMA labels and the Maudsley Guidelines. Enzyme inhibition may vary with genetic polymorphisms (CYP2D6 PM/UM), dose and formulation. For high-risk decisions, always consult specialized databases (Lexicomp®, Micromedex®, Drugs.com) and individualize for the patient."
                    )}
                </div>
            </div>
        </div>
    `;
}
