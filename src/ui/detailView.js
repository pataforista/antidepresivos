import { store } from "../core/store.js";
import { selectItemById } from "../core/selectors.js";
import { escapeHtml, sentenceCase } from "../core/utils.js";
import { i18n } from "../core/i18n.js";
import { riskVariant, sedationLabel, sedationVariant } from "../core/drugNormalization.js";
import { ensurePdfFooter } from "./pdfFooter.js";
import { findCuratedPair } from "../lib/switchingLogic.js";

import { icon } from "./icons.js";
export function renderDetail(view, id) {
   const state = store.getState();
   const item = selectItemById(state, id);

   if (!item) {
      view.innerHTML = `
      <div style="padding:var(--space-8); text-align:center">
        <h1 class="h2">${i18n.t("data_not_found")}</h1>
        <p class="text-muted">${i18n.t("drug_not_found")} <b>${escapeHtml(id)}</b>.</p>
        <a href="/" class="btn btn--primary" style="margin-top:var(--space-6)">${i18n.t("back_to_list")}</a>
      </div>
    `;
      return;
   }

   const hasBBW = isYes(item.black_box_warning);
   const clinicalSummary = buildClinicalSummary(item);

   const contentHTML = `
    <div class="monograph animate-fade-in">
      <!-- Nav Back -->
      <a href="/" class="btn btn--ghost text-sm" style="margin-bottom:var(--space-4); font-weight:700; display:inline-flex; align-items:center; gap:6px;">← ${i18n.t("btn_list")}</a>

      <!-- Header Principal — M3 style -->
      <header class="monograph__header glass-effect" style="border-radius:var(--radius-xl); padding:var(--space-6);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:var(--space-5); flex-wrap:wrap;">
          <div style="flex:1; min-width:200px;">
            ${hasBBW ? `<div class="clinical-chip clinical-chip--danger" style="display:inline-flex; margin-bottom:var(--space-3); font-size:0.7rem;">${icon("warn")} ${i18n.t("bbw_label")}</div>` : ""}
            <h1 class="h1" style="margin:0; letter-spacing:-0.03em;">${escapeHtml(item.nombre_generico)}</h1>
            <div style="font-size:1rem; font-weight:600; font-family:var(--font-headers); color:var(--color-text-muted); margin-top:var(--space-2);">${escapeHtml(item.clase_terapeutica)}</div>
            <div style="display:flex; gap:var(--space-2); margin-top:var(--space-3); flex-wrap:wrap; align-items:center;">
              <span class="chip chip--active" style="font-size:0.75rem; font-weight:700;">${escapeHtml(item.codigo_atc)}</span>
              ${item.mecanismo_principal ? `<span class="text-xs text-muted" style="font-weight:500; font-style:italic; max-width:260px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(item.mecanismo_principal)}">${escapeHtml(item.mecanismo_principal)}</span>` : ""}
            </div>
          </div>
          <div style="display:flex; gap:var(--space-2); align-self:flex-start; flex-shrink:0;">
            <button type="button" id="btnMonoPDF" class="btn btn--outline btn--circle" title="${i18n.t("aria_download_pdf")}" aria-label="${i18n.t("aria_download_pdf")}" style="width: 44px; height: 44px;">
              ↓
            </button>
            <button type="button" id="btnMonoCompare" class="m3-fab">
              ${icon("scale")} ${i18n.t("btn_compare")}
            </button>
          </div>
        </div>

        <!-- Clinical Summary Strip — lectura rápida -->
        ${clinicalSummary}
      </header>

      <!-- Tabs Navigation -->
      <nav class="tabs-nav" style="margin-top:var(--space-6);">
        <button type="button" class="tab-btn tab-btn--active" data-tab="resumen">${i18n.t("tab_summary")}</button>
        <button type="button" class="tab-btn" data-tab="dosis">${i18n.t("tab_dose")}</button>
        <button type="button" class="tab-btn" data-tab="seguridad">${i18n.t("tab_safety")}</button>
        <button type="button" class="tab-btn" data-tab="farmaco">${i18n.t("tab_pharmacology")}</button>
        <button type="button" class="tab-btn" data-tab="switching">${i18n.t("tab_switching")}</button>
      </nav>

      <!-- Tab Content Container -->
      <div id="tabContent" style="padding-top:var(--space-4); min-height:500px">
        ${renderTabResumen(item)}
      </div>

    </div>
  `;

   view.innerHTML = contentHTML;

   // --- Logic ---
   initTabGestures(view);

   // 1. Tab Switching
   view.querySelectorAll(".tab-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
         view.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("tab-btn--active"));
         e.target.classList.add("tab-btn--active");

         const tabKey = e.target.dataset.tab;
         const container = view.querySelector("#tabContent");
         if (!container) return;

         const TAB_RENDERERS = {
           resumen:   () => { container.innerHTML = renderTabResumen(item); },
           dosis:     () => { container.innerHTML = renderTabDosis(item); },
           seguridad: () => { container.innerHTML = renderTabSeguridad(item); },
           farmaco:   () => { container.innerHTML = renderTabFarmaco(item); },
           switching: () => { container.innerHTML = renderTabSwitching(item); setTimeout(() => initTitrationChart(item), 50); },
         };
         TAB_RENDERERS[tabKey]?.();
      });
   });

   // 2. Compare Button
   const btnCmp = view.querySelector("#btnMonoCompare");
   if (btnCmp) {
      btnCmp.addEventListener("click", () => {
         const curr = store.getState().compare?.ids ?? [];
         const set = new Set(curr);
         set.add(String(item.id_farmaco));
         store.setCompareIds([...set], { reason: "ui:detailAddCompare" });
         window.appRouter?.navigate(`/comparador?ids=${encodeURIComponent([...set].join(","))}`);
      });
   }

   // 3. PDF Export
   const btnPdf = view.querySelector("#btnMonoPDF");
   if (btnPdf) {
      btnPdf.addEventListener("click", () => {
         if (typeof html2pdf !== 'function') {
            if (typeof window !== 'undefined' && window.showToast) {
               window.showToast(i18n.getLocale() === 'en' ? 'PDF export module is not ready or offline.' : 'El módulo de exportación PDF no está disponible sin conexión.', 'warning');
            }
            return;
         }
         const element = document.querySelector(".monograph");
         if (!element) return;
         ensurePdfFooter(element);
         const opt = {
            margin: 10,
            filename: `Monografia_${String(item.nombre_generico).replace(/[^\p{L}\p{N}_-]+/gu, "_")}.pdf`,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
         };
         html2pdf().set(opt).from(element).save();
      });
   }
}

// Los flags llegan como booleanos (JSON) o como texto ("Sí"/"Yes") según la fuente.
function isYes(v) {
   if (v === true) return true;
   if (typeof v !== "string") return false;
   return /^(s[ií]|yes|true)$/i.test(v.trim());
}

function isNo(v) {
   if (v === false) return true;
   if (typeof v !== "string") return false;
   return /^(no|false)$/i.test(v.trim());
}

// Convierte "a; b; c" en [{ nombre }] cuando la relación normalizada viene vacía.
function withFlatFallback(relList, flat) {
   if (relList.length) return relList;
   if (typeof flat !== "string" || !flat.trim()) return [];
   return flat.split(";").map(x => x.trim()).filter(Boolean).map(nombre => ({ nombre }));
}

// --- Clinical Summary Strip builder ---

function buildClinicalSummary(item) {
   const sedLabel = sedationLabel(item.nivel_sedacion);
   const sedVariant = sedationVariant(item.nivel_sedacion);

   const items = [
      { label: i18n.t("sedation"), value: sedLabel, variant: sedVariant },
      { label: i18n.t("weight_impact"), value: item.perfil_impacto_peso || "N/D", variant: riskVariant(item.perfil_impacto_peso) },
      { label: i18n.t("sexual_dys"), value: item.perfil_disfuncion_sexual || "N/D", variant: riskVariant(item.perfil_disfuncion_sexual) },
      { label: i18n.t("qt_risk"), value: item.riesgo_prolongacion_qt || "N/D", variant: riskVariant(item.riesgo_prolongacion_qt) },
      { label: i18n.t("withdrawal_risk"), value: item.riesgo_sindrome_abstinencia || "N/D", variant: riskVariant(item.riesgo_sindrome_abstinencia) },
      { label: i18n.t("half_life"), value: item.vida_media_parental || "N/D", variant: "neutral" },
   ];

   const variantClass = { danger: "value--danger", warning: "value--warning", success: "value--success", neutral: "" };

   return `
     <div class="clinical-summary-strip">
       ${items.map(i => `
         <div class="clinical-summary-item">
           <span class="clinical-summary-item__label">${escapeHtml(i.label)}</span>
           <span class="clinical-summary-item__value clinical-summary-item__${variantClass[i.variant] || ""}">${escapeHtml(String(i.value))}</span>
         </div>
       `).join("")}
     </div>
   `;
}

// --- Renderers de Tabs ---

function renderTabResumen(item) {
   // El dataset EN no trae tablas puente: se usa el campo plano como respaldo.
   const rels = (item.rel_indicaciones || []).filter(ind => ind && ind.nombre);
   const fromRel = (fuente) => rels.filter(ind => ind.fuente === fuente);
   const fdaInds = withFlatFallback(fromRel("FDA"), item.indicaciones_aprobadas_fda);
   const emaInds = withFlatFallback(fromRel("EMA"), item.indicaciones_aprobadas_ema);
   const offInds = withFlatFallback(fromRel("Off-label"), item.indicaciones_off_label);

   return `
    <div class="animate-fade-in" style="display:grid; gap:var(--space-4);">

      ${item.utilidad_sintomatica_clave ? `
      <div class="alert alert--info">
         <div style="font-size:1.4rem">${icon("sun")}</div>
         <div>
           <strong style="display:block; margin-bottom:var(--space-1)">${i18n.t("clinical_pearl")}</strong>
           <span class="text-body">${escapeHtml(item.utilidad_sintomatica_clave)}</span>
         </div>
      </div>
      ` : ""}

      <details class="detail-section" open>
        <summary class="detail-section__summary">
          <span>${i18n.t("mechanism_action")}</span>
          <span class="detail-section__chevron">▼</span>
        </summary>
        <div class="detail-section__body">
          <p class="text-body">${escapeHtml(item.mecanismo_principal || "N/D")}</p>
        </div>
      </details>

      <details class="detail-section" open>
        <summary class="detail-section__summary">
          <span>${i18n.t("approved_indications")}</span>
          <span class="detail-section__chevron">▼</span>
        </summary>
        <div class="detail-section__body">
          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap:var(--space-5);">
            <div>
              <div class="text-xs" style="font-weight:600; color:var(--color-primary); letter-spacing:normal; margin-bottom:var(--space-2)">FDA</div>
              <ul class="list-disc" style="padding-left:18px; margin:0;">
                ${fdaInds.map(ind => `<li class="text-body">${escapeHtml(ind.nombre)}</li>`).join("") || "<li class='text-muted'>N/D</li>"}
              </ul>
            </div>
            <div>
              <div class="text-xs" style="font-weight:600; color:var(--accent); letter-spacing:normal; margin-bottom:var(--space-2)">EMA</div>
              <ul class="list-disc" style="padding-left:18px; margin:0;">
                ${emaInds.map(ind => `<li class="text-body">${escapeHtml(ind.nombre)}</li>`).join("") || "<li class='text-muted'>N/D</li>"}
              </ul>
            </div>
          </div>
        </div>
      </details>

      ${offInds.length ? `
      <details class="detail-section">
        <summary class="detail-section__summary">
          <span>${i18n.t("off_label_uses")}</span>
          <span class="detail-section__chevron">▼</span>
        </summary>
        <div class="detail-section__body">
          <ul class="list-disc" style="padding-left:18px; margin:0;">
            ${offInds.map(ind => `<li class="text-body text-muted">${escapeHtml(ind.nombre)}</li>`).join("")}
          </ul>
        </div>
      </details>
      ` : ""}

      <!-- Nueva Sección: Evidencia y Guías -->
      ${item.evidence && item.evidence.perlas_clinicas ? `
      <div class="evidence-container animate-fade-in">
        <div style="display:flex; align-items:center; gap:var(--space-2); margin-bottom:var(--space-4);">
          <span style="font-size:1.2rem;">≡</span>
          <h3 class="h4" style="margin:0;">${i18n.t("evidence_guides")}</h3>
        </div>
        ${item.evidence.perlas_clinicas.map(ev => `
          <div class="evidence-item" style="margin-bottom:var(--space-4);">
            <blockquote class="evidence-quote">
              "${escapeHtml(ev.quote)}"
            </blockquote>
            <div class="evidence-source">
              — ${escapeHtml(ev.source)} ${ev.section ? `<span class="text-xs">(${escapeHtml(ev.section)})</span>` : ""}
            </div>
          </div>
        `).join("")}
      </div>
      ` : ""}

      <!-- Monograph Footer -->
      <footer class="monograph-footer" style="margin-top:var(--space-8); padding-top:var(--space-6); border-top:1px solid var(--color-border); text-align:center;">
        <p class="text-xs text-muted" style="margin-bottom:var(--space-3)">
          ${i18n.t("monograph_footer_note")}
        </p>
        <div style="display:flex; justify-content:center; gap:var(--space-4);">
           ${item.fecha_aprobacion_fda ? `<a href="https://www.accessdata.fda.gov/scripts/cder/daf/index.cfm?event=BasicSearch.process" target="_blank" rel="noopener noreferrer" class="text-xs link" style="font-weight:700">FDA Label Reference</a>` : ""}
           <a href="https://www.ema.europa.eu/en/medicines" target="_blank" rel="noopener noreferrer" class="text-xs link" style="font-weight:700">EMA SMPC</a>
           <a href="https://academic.oup.com/book/43977" target="_blank" rel="noopener noreferrer" class="text-xs link" style="font-weight:700">Maudsley P.G.</a>
        </div>
      </footer>

    </div>
  `;
}

function renderTabDosis(item) {
   return `
    <div class="animate-fade-in" style="display:grid; gap:var(--space-4);">

      <!-- Quick-read dose chips -->
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap:var(--space-3);">
        ${infoBox(i18n.t("dose_start"), item.dosis_inicio_adulto)}
        ${infoBox(i18n.t("therapeutic_range"), item.rango_terapeutico_adulto)}
        ${infoBox(i18n.t("max_dose"), item.dosis_maxima_autorizada)}
      </div>

      <details class="detail-section" open>
        <summary class="detail-section__summary">
          <span>${i18n.t("titration_administration")}</span>
          <span class="detail-section__chevron">▼</span>
        </summary>
        <div class="detail-section__body">
          <div style="display:grid; gap:var(--space-3);">
            ${rowDetail(i18n.t("frequency"), item.frecuencia_administracion)}
            ${rowDetail(i18n.t("titration_step"), item.titulacion_paso)}
            ${rowDetail(i18n.t("steady_state"), item.tiempo_estado_estacionario)}
          </div>
        </div>
      </details>

      <details class="detail-section">
        <summary class="detail-section__summary">
          <span>${i18n.t("special_populations")}</span>
          <span class="detail-section__chevron">▼</span>
        </summary>
        <div class="detail-section__body">
          <div style="display:grid; gap:var(--space-3);">
            ${rowDetail(i18n.t("renal_impairment"), item.ajuste_insuficiencia_renal)}
            ${rowDetail(i18n.t("hepatic_impairment"), item.ajuste_insuficiencia_hepatica)}
            ${rowDetail(i18n.t("pediatric_use"), isYes(item.aprobado_uso_pediatrico) ? "✓" : isNo(item.aprobado_uso_pediatrico) ? "✗" : `✗ (${item.aprobado_uso_pediatrico || "N/D"})`)}
          </div>
        </div>
      </details>

      <details class="detail-section">
        <summary class="detail-section__summary">
          <span>${i18n.t("therapeutic_equivalence")}</span>
          <span class="detail-section__chevron">▼</span>
        </summary>
        <div class="detail-section__body" style="display:flex; align-items:center; gap:var(--space-5); flex-wrap:wrap;">
          <div class="field-box" style="flex:0 0 auto">
            <div class="field-box__label">${i18n.t("fluoxetine_parity")}</div>
            <div class="field-box__value">${escapeHtml(item.equiv_fluoxetina || "N/D")}</div>
          </div>
          <p class="text-xs text-muted" style="flex:1; line-height:1.5;">${isEn() ? "Based on the standard minimum effective dose (Maudsley Guidelines). Useful to estimate the starting dose when switching." : "Basado en dosis mínima efectiva estándar (Maudsley Guidelines). Útil para estimar dosis inicial al rotar."}</p>
        </div>
      </details>

    </div>
   `;
}

function renderTabSeguridad(item) {
   const hasBBW = isYes(item.black_box_warning);
   const eas = (item.rel_efectos_adversos || []).filter(ea => ea && ea.nombre);
   const byFreq = (freq, flat) => withFlatFallback(eas.filter(ea => ea.frecuencia === freq), flat)
      .map(ea => escapeHtml(ea.nombre)).join("; ") || "N/D";
   const interacciones = withFlatFallback((item.rel_interacciones || []).filter(i => i && i.nombre), item.interacciones_contraindicadas);

   return `
     <div class="animate-fade-in" style="display:grid; gap:var(--space-4);">

        ${hasBBW ? `
        <div class="alert alert--danger">
           <div style="font-size:1.4rem">${icon("warn")}</div>
           <div>
             <strong style="display:block; margin-bottom:var(--space-1)">Black Box Warning (FDA)</strong>
             <span class="text-body">${isEn() ? "This drug carries major safety warnings that require close clinical monitoring." : "Este fármaco tiene advertencias de seguridad importantes que requieren vigilancia clínica estrecha."}</span>
           </div>
        </div>
        ` : ""}

        <details class="detail-section" open>
          <summary class="detail-section__summary">
            <span>${i18n.t("risk_profile")}</span>
            <span class="detail-section__chevron">▼</span>
          </summary>
          <div class="detail-section__body">
            <div style="display:grid; gap:var(--space-3)">
              ${rowRisk(i18n.t("sedation"), sedationLabel(item.nivel_sedacion), parseInt(item.nivel_sedacion, 10) >= 2)}
              ${rowRisk(i18n.t("weight_impact"), item.perfil_impacto_peso)}
              ${rowRisk(i18n.t("sexual_dys"), item.perfil_disfuncion_sexual)}
              ${rowRisk(i18n.t("qt_risk"), item.riesgo_prolongacion_qt)}
              ${rowRisk(i18n.t("withdrawal_risk"), item.riesgo_sindrome_abstinencia)}
              ${rowRisk(i18n.t("anticholinergic_load"), item.carga_aec)}
              ${rowRisk(i18n.t("siadh_risk"), item.riesgo_siadh)}
            </div>
          </div>
        </details>

        <details class="detail-section" open>
          <summary class="detail-section__summary">
            <span>${i18n.t("adverse_effects")}</span>
            <span class="detail-section__chevron">▼</span>
          </summary>
          <div class="detail-section__body" style="display:grid; gap:var(--space-5);">
            <div>
              <div class="clinical-chip clinical-chip--danger" style="display:inline-flex; margin-bottom:var(--space-3);">${i18n.t("very_frequent")}</div>
              <p class="text-sm" style="line-height:1.6; color:var(--color-text-muted);">
                ${byFreq("muy frecuente", item.efectos_muy_frecuentes)}
              </p>
            </div>
            <div>
              <div class="clinical-chip clinical-chip--warning" style="display:inline-flex; margin-bottom:var(--space-3);">${i18n.t("frequent")}</div>
              <p class="text-sm" style="line-height:1.6; color:var(--color-text-muted);">
                ${byFreq("frecuente", item.efectos_frecuentes)}
              </p>
            </div>
            <div>
              <div class="clinical-chip clinical-chip--neutral" style="display:inline-flex; margin-bottom:var(--space-3);">${i18n.t("infrequent")}</div>
              <p class="text-sm" style="line-height:1.6; color:var(--color-text-muted);">
                ${byFreq("poco frecuente", item.efectos_poco_frecuentes)}
              </p>
            </div>
            <div>
              <div class="clinical-chip clinical-chip--danger" style="display:inline-flex; margin-bottom:var(--space-3);">${i18n.t("serious_rare")}</div>
              <p class="text-sm" style="line-height:1.6; color:var(--color-text-muted);">
                ${byFreq("raro grave", item.efectos_raros_graves)}
              </p>
            </div>
          </div>
        </details>

        ${interacciones.length ? `
        <details class="detail-section">
          <summary class="detail-section__summary">
            <span style="color:var(--color-danger);">${icon("warn")} ${i18n.t("contraindicated_interactions")}</span>
            <span class="detail-section__chevron">▼</span>
          </summary>
          <div class="detail-section__body">
            <p class="text-body" style="color:var(--color-danger); font-weight:600; line-height:1.6;">
              ${interacciones.filter(Boolean).map(i => escapeHtml(i.nombre)).join("; ")}
            </p>
          </div>
        </details>
        ` : ""}

        <details class="detail-section">
          <summary class="detail-section__summary">
            <span>${i18n.t("pregnancy_lactation")}</span>
            <span class="detail-section__chevron">▼</span>
          </summary>
          <div class="detail-section__body">
            <p class="text-body text-muted">${escapeHtml(item.riesgo_embarazo_multifuente || "N/D")}</p>
          </div>
        </details>

     </div>
    `;
}

function renderTabFarmaco(item) {
   const enzimas = item.rel_enzimas || [];
   return `
     <div class="animate-fade-in" style="display:grid; gap:var(--space-4);">

       <details class="detail-section" open>
         <summary class="detail-section__summary">
           <span>${i18n.t("pharmacokinetics")}</span>
           <span class="detail-section__chevron">▼</span>
         </summary>
         <div class="detail-section__body">
           <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap:var(--space-4);">
             ${infoBoxClean(i18n.t("half_life"), item.vida_media_parental)}
             ${infoBoxClean(i18n.t("t_max"), item.t_max)}
             ${infoBoxClean(i18n.t("oral_biodisp"), item.biodisponibilidad_oral || "N/D")}
             ${infoBoxClean(i18n.t("prot_binding"), item.union_proteinas_plasmaticas || "N/D")}
           </div>
         </div>
       </details>

       <details class="detail-section" open>
         <summary class="detail-section__summary">
           <span>${i18n.t("metabolism_cyp450")}</span>
           <span class="detail-section__chevron">▼</span>
         </summary>
         <div class="detail-section__body">
           <div style="display:grid; gap:var(--space-3)">
             ${rowDetail(i18n.t("substrate_of"), enzimas.filter(e => e.rol === "sustrato").map(e => e.nombre).join(", ") || item.sustrato_enzimatico_principal || "N/D")}
             ${rowDetail(i18n.t("inhibits"), enzimas.filter(e => e.rol === "inhibidor").map(e => e.nombre).join(", ") || item.inhibicion_enzimatica_relevante || "-")}
             ${rowDetail(i18n.t("induces"), enzimas.filter(e => e.rol === "inductor").map(e => e.nombre).join(", ") || item.induccion_enzimatica || "-")}
             ${rowDetail(i18n.t("active_metabolite"), item.metabolito_activo_nombre || "N/D")}
           </div>
         </div>
       </details>

     </div>
    `;
}

function renderTabSwitching(item) {
   const vidaMedia = item.vida_media_parental || "N/D";
   const availableTargets = curatedTargetsFor(item);

   return `
    <div class="animate-fade-in" style="display:grid; gap:var(--space-6);">
        <section class="card bg-soft glass-effect">
            <h3 class="h3">${i18n.t("switching_strategy")}</h3>
            <p class="text-body" style="margin-top:var(--space-2)">
                ${i18n.getLocale() === 'en' ? 'Considerations for switching from' : 'Consideraciones para el cambio desde'} <strong>${escapeHtml(item.nombre_generico)}</strong>.
            </p>
            
            <div style="margin-top:var(--space-4); display:flex; gap:var(--space-3); align-items:center; flex-wrap:wrap;">
               <span class="text-sm" style="font-weight:700">${i18n.t("change_to")}:</span>
               <select id="selSwitchTarget" class="btn btn--outline btn--sm" style="min-width:150px">
                  <option value="">${i18n.t("select_target")}</option>
                  ${availableTargets.map(t => `<option value="${escapeHtml(t.id_farmaco)}">${escapeHtml(t.nombre_generico)}</option>`).join("")}
               </select>
            </div>

            <div id="switchingDetails" style="margin-top:var(--space-6);">
               <div class="alert alert--info">
                  <div style="font-size:1.2rem">•</div>
                  <div class="text-sm">
                    ${availableTargets.length
                      ? (isEn() ? "Select a target drug to see the suggested titration protocol." : "Seleccione un fármaco destino para ver el protocolo de titulación sugerido.")
                      : (isEn() ? "There are no curated switching pairs from this drug. Use the Switching calculator for a guideline-based plan." : "No hay pares de switching curados desde este fármaco. Use el calculador de Switching para un plan basado en guías.")}
                  </div>
               </div>
            </div>
        </section>

        <div id="chartContainer" class="card glass-effect" style="display:none; padding:var(--space-6);">
            <h4 class="h4" style="margin-bottom:var(--space-4)">${i18n.t("titration_chart_title")}</h4>
            <div style="height:300px; width:100%;">
               <canvas id="titrationChart"></canvas>
            </div>
            <p class="text-xs text-muted" style="margin-top:var(--space-4)">* ${i18n.getLocale() === 'en' ? 'This chart is a schematic representation. Adjust based on clinical response.' : 'Este gráfico es una representación esquemática del protocolo. Ajuste según respuesta clínica.'}</p>
        </div>

        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap:var(--space-4);">
            ${infoBox(i18n.t("half_life"), vidaMedia)}
            ${infoBox(i18n.t("withdrawal_risk"), item.riesgo_sindrome_abstinencia || "N/D")}
            ${infoBox(i18n.t("qt_risk"), item.riesgo_prolongacion_qt || "N/D")}
            ${infoBox(i18n.t("weight_impact"), item.perfil_impacto_peso || "N/D")}
        </div>
    </div>
    `;
}

function initTitrationChart(item) {
   const sel = document.getElementById("selSwitchTarget");
   if (!sel) return;

   sel.addEventListener("change", (e) => {
      const targetId = e.target.value;
      const container = document.getElementById("chartContainer");
      const details = document.getElementById("switchingDetails");

      const target = curatedTargetsFor(item).find(t => String(t.id_farmaco) === String(targetId));
      if (!target) {
         if (container) container.style.display = "none";
         return;
      }

      const matrix = store.getState().data?.switchingMatrix || [];
      const entry = findCuratedPair(item, target, matrix);
      if (!entry) return;

      const en = isEn();
      // Notas traducidas (`*_en`) con respaldo al texto original en español.
      const pick = (key) => (en && Array.isArray(entry[`${key}_en`]) ? entry[`${key}_en`] : entry[key]);
      const notes = Array.isArray(pick("notes")) ? pick("notes") : [];
      const contra = Array.isArray(pick("contraindications")) ? pick("contraindications") : [];
      const taper = Number(entry.taper_days) || 0;
      const washout = Number(entry.washout_days) || 0;

      if (container) container.style.display = "block";
      renderTitrationChart(entry, item.nombre_generico, target.nombre_generico);

      if (details) {
         details.innerHTML = `
            <div class="card" style="border-left:4px solid var(--color-primary); background:hsla(var(--color-primary-h), var(--color-primary-s), var(--color-primary-l), 0.05)">
               <h5 class="h5" style="margin-bottom:var(--space-2)">${en ? "Protocol" : "Protocolo"}: ${escapeHtml(sentenceCase(entry.strategy))}</h5>
               <ul class="list-disc" style="padding-left:var(--space-5); margin-bottom:var(--space-3)">
                  <li><b>${en ? "Switch period" : "Periodo de cambio"}:</b> ${taper} ${en ? "days" : "días"}</li>
                  ${washout > 0 ? `<li><b>Washout:</b> ${washout} ${en ? "days required" : "días requeridos"}</li>` : ""}
                  ${notes.map(n => `<li>${escapeHtml(n)}</li>`).join("")}
               </ul>
               ${contra.length ? `<p class="text-xs color-danger"><b>${en ? "Contraindications" : "Contraindicaciones"}:</b> ${escapeHtml(contra.join(", "))}</p>` : ""}
            </div>
         `;
      }
   });
}

let titrationChartInstance = null;

function isEn() {
   return i18n.getLocale() === "en";
}

/** Fármacos destino con par curado en la matriz desde `item` (independiente del idioma). */
function curatedTargetsFor(item) {
   const state = store.getState();
   const matrix = state.data?.switchingMatrix || [];
   const all = state.data?.dataset?.farmacos || [];
   return all.filter(d => String(d.id_farmaco) !== String(item.id_farmaco) && findCuratedPair(item, d, matrix));
}

function renderTitrationChart(entry, fromName, toName) {
   const ctx = document.getElementById('titrationChart');
   if (!ctx) return;

   // Chart.js llega por CDN: si no cargó (offline/bloqueado), degradar sin romper
   if (typeof Chart === "undefined") {
      const box = ctx.parentElement;
      if (box) box.innerHTML = `<p class="text-sm text-muted" style="padding:var(--space-4)">${isEn() ? "Chart unavailable offline. The protocol is described above." : "Gráfico no disponible sin conexión. El protocolo se describe arriba."}</p>`;
      return;
   }

   if (titrationChartInstance) {
      titrationChartInstance.destroy();
   }

   const taperDays = entry.taper_days || 7;
   const washoutDays = entry.washout_days || 0;
   const totalDays = taperDays + washoutDays + 7; // Mostrar 7 días adicionales de dosis plena

   const labels = Array.from({ length: totalDays + 1 }, (_, i) => `${isEn() ? "Day" : "Día"} ${i}`);

   // Datos fármaco origen (descenso)
   const fromData = [];
   for (let i = 0; i <= totalDays; i++) {
      if (i <= taperDays) {
         fromData.push(100 - (i * (100 / taperDays)));
      } else {
         fromData.push(0);
      }
   }

   // Datos fármaco destino (ascenso)
   const toData = [];
   for (let i = 0; i <= totalDays; i++) {
      if (i < taperDays + washoutDays) {
         toData.push(0);
      } else if (i <= taperDays + washoutDays + 7) {
         const daysSinceStart = i - (taperDays + washoutDays);
         toData.push(Math.min(daysSinceStart * (100 / 7), 100)); // Ascenso en 7 días
      } else {
         toData.push(100);
      }
   }

   titrationChartInstance = new Chart(ctx, {
      type: 'line',
      data: {
         labels: labels,
         datasets: [
            {
               label: fromName,
               data: fromData,
               borderColor: 'rgba(239, 68, 68, 1)',
               backgroundColor: 'rgba(239, 68, 68, 0.1)',
               fill: true,
               tension: 0.3
            },
            {
               label: toName,
               data: toData,
               borderColor: 'rgba(16, 185, 129, 1)',
               backgroundColor: 'rgba(16, 185, 129, 0.1)',
               fill: true,
               tension: 0.3
            }
         ]
      },
      options: {
         responsive: true,
         maintainAspectRatio: false,
         scales: {
            y: {
               beginAtZero: true,
               max: 110,
               title: {
                  display: true,
                  text: isEn() ? 'Relative dose (%)' : 'Dosis relativa (%)'
               }
            },
            x: {
               title: {
                  display: true,
                  text: isEn() ? 'Time' : 'Tiempo'
               }
            }
         },
         plugins: {
            legend: {
               position: 'top',
               labels: {
                  font: {
                     family: 'Poppins',
                     weight: '600'
                  }
               }
            }
         }
      }
   });
}

// --- Helpers UI ---

function infoBox(label, val) {
   return `
      <div class="field-box">
        <div class="field-box__label">${escapeHtml(label)}</div>
        <div class="field-box__value">${escapeHtml(val)}</div>
      </div>
    `;
}

function infoBoxClean(label, val) {
   return `
      <div style="padding:var(--space-2) 0">
        <div class="text-xs text-muted" style="letter-spacing:normal; font-weight:600; margin-bottom:4px">${escapeHtml(label)}</div>
        <div style="font-weight:700; font-size:1.15rem; color:var(--color-primary-dark)">${escapeHtml(val)}</div>
      </div>
    `;
}

function rowDetail(label, val) {
   return `
      <div style="display:flex; justify-content:space-between; border-bottom:1px solid var(--color-border); padding-bottom:var(--space-2); align-items:flex-start; gap:var(--space-4)">
         <span class="text-muted text-sm" style="font-weight:600">${escapeHtml(label)}</span>
         <span style="font-weight:600; text-align:right">${escapeHtml(val)}</span>
      </div>
    `;
}

function rowRisk(label, val, forceHigh = false) {
   // val puede llegar como número (nivel_sedacion normalizado): convertir siempre
   const s = String(val ?? "").toLowerCase();
   const isHigh = forceHigh || s.includes("alto") || s === "3" || s === "2";
   const style = isHigh ? "color:var(--color-danger); font-weight:600" : "font-weight:600";
   return `
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--color-border); padding-bottom:var(--space-2);">
         <span class="text-sm" style="font-weight:600">${escapeHtml(label)}</span>
         <span style="${style}">${escapeHtml(String(val ?? "N/D"))}</span>
      </div>
    `;
}

// --- Helpers UI ---
// (No change to infoBox/rowDetail/etc as they already used escapeHtml)

// --- Gesture Logic ---
// #appView persiste entre rutas: crear una región por render acumulaba handlers
// y un solo swipe saltaba varias pestañas tras visitar varias monografías.
// Se enlaza una sola vez por elemento; el handler lee el DOM vigente.
const gestureBoundViews = new WeakSet();

function initTabGestures(view) {
   if (!window.ZingTouch || gestureBoundViews.has(view)) return;
   gestureBoundViews.add(view);

   const zr = new ZingTouch.Region(view);
   const tabs = ["resumen", "dosis", "seguridad", "farmaco", "switching"];

   zr.bind(view, 'swipe', (e) => {
      // El gesto solo aplica mientras la monografía está montada.
      if (!view.querySelector(".tab-btn")) return;
      const angle = e.detail.data[0].currentDirection;
      // Swipe direction logic: 
      // 180 is Left, 0/360 is Right
      const activeBtn = view.querySelector(".tab-btn--active");
      if (!activeBtn) return;

      const currentTab = activeBtn.dataset.tab;
      const currentIndex = tabs.indexOf(currentTab);

      let nextIndex = currentIndex;

      // ZingTouch angles: 0 (right), 90 (up), 180 (left), 270 (down)
      if (angle >= 135 && angle <= 225) { // Swipe Left -> Next Tab
         nextIndex = Math.min(currentIndex + 1, tabs.length - 1);
      } else if ((angle >= 0 && angle <= 45) || (angle >= 315 && angle <= 360)) { // Swipe Right -> Prev Tab
         nextIndex = Math.max(currentIndex - 1, 0);
      }

      if (nextIndex !== currentIndex) {
         const nextTab = tabs[nextIndex];
         const nextBtn = view.querySelector(`.tab-btn[data-tab="${nextTab}"]`);
         if (nextBtn) nextBtn.click();
      }
   });
}
