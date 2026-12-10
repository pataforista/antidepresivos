// public/src/ui/gatekeeperDisclaimer.js
// Gatekeeper: muestra disclaimer hasta que policy permita acceso.
// Importante: re-evalúa al cambiar store.

import { store } from "../core/store.js";
import * as policy from "../core/policy.js";
import { i18n } from "../core/i18n.js";

import { icon } from "./icons.js";
const isEn = () => i18n.getLocale() === "en";

/** Texto del aviso de uso, compartido por la puerta de entrada y el modal legal. */
export function disclaimerBodyHtml() {
  if (isEn()) {
    return `This application is intended exclusively for mental health professionals as clinical support. It does not replace clinical judgment, in-person assessment, official guidelines or the current Summary of Product Characteristics of each medication.<br><br>
            Doses, renal and hepatic adjustments, switching strategies, washout periods and interactions are educational approximations for quick reference. They must be verified and individualized for each patient according to comorbidities, interactions, age, clinical status and local regulations.<br><br>
            This tool is not designed for self-medication or for therapeutic decisions without professional supervision.`;
  }
  return `Esta aplicación está dirigida exclusivamente a profesionales de salud mental como apoyo clínico. No sustituye el juicio clínico, la valoración presencial, las guías oficiales ni la ficha técnica vigente de cada medicamento.<br><br>
            Las dosis, ajustes renales y hepáticos, estrategias de switching, periodos de lavado e interacciones son aproximaciones educativas para consulta rápida. Deben verificarse y personalizarse en cada paciente según comorbilidades, interacciones, edad, estado clínico y normativas locales.<br><br>
            Esta herramienta no está diseñada para automedicación ni para decisiones terapéuticas sin supervisión profesional.`;
}


export function mountLegalModal() {
  const en = isEn();
  const modal = document.createElement("div");
  modal.className = "gatekeeper animate-fade-in";
  modal.style.zIndex = "3000";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "legalModalTitle");
  modal.innerHTML = `
    <div class="gatekeeper__card" style="position:relative; padding:0; overflow:hidden;">
      <div class="gatekeeper__card-header">
        <span>${icon("scale")} ${en ? "Legal notice" : "Aviso legal"}</span>
        <button type="button" class="btn btn--circle btn--ghost legalModalClose" aria-label="${en ? "Close legal notice" : "Cerrar aviso legal"}" style="width:24px; height:24px; font-size:0.75rem; border:none; box-shadow:none; color:var(--text-main); background:none; margin:0; padding:0; min-width:auto; cursor:pointer;">✕</button>
      </div>
      <div class="gatekeeper__card-body" style="padding:20px;">
        <h2 id="legalModalTitle" class="h2" style="margin-top:0; font-size:1.5rem;">${en ? "Legal Notice" : "Aviso Legal"}</h2>
        <div class="alert alert--warning" style="margin-bottom: 24px; text-align: left; font-size: 0.85rem; line-height: 1.5;">
            ${disclaimerBodyHtml()}
        </div>
      </div>
    </div>
  `;

  // Cierre sin manejadores inline (la CSP bloquea onclick=""): botón ✕,
  // clic en el fondo o tecla Escape.
  const opener = document.activeElement;
  function closeModal() {
    document.removeEventListener("keydown", onKeydown);
    modal.remove();
    // Devuelve el foco al control que abrió el aviso
    if (opener && typeof opener.focus === "function" && document.contains(opener)) opener.focus();
  }
  function onKeydown(e) {
    if (e.key === "Escape") closeModal();
  }
  modal.querySelector(".legalModalClose").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener("keydown", onKeydown);

  document.body.appendChild(modal);
  modal.querySelector(".legalModalClose").focus();
}

export function mountDisclaimerGate({ rootEl, onAllow }) {
  if (!rootEl) throw new Error("mountDisclaimerGate: rootEl requerido");
  if (typeof onAllow !== "function") throw new Error("mountDisclaimerGate: onAllow debe ser función");

  let mounted = false;
  let unsub = null;

  function renderDisclaimer() {
    const en = isEn();
    rootEl.innerHTML = `
      <div class="gatekeeper" role="dialog" aria-modal="true" aria-labelledby="gateTitle" aria-describedby="gateBody">
        <div class="gatekeeper__card" tabindex="-1" style="padding:0; overflow:hidden;">
          <div class="gatekeeper__card-header">
            <span>${icon("warn")} ${en ? "Clinical support notice" : "Aviso de soporte clínico"}</span>
          </div>
          <div class="gatekeeper__card-body" style="padding:20px;">
            <h2 id="gateTitle" class="h2" style="margin-top:0; font-size:1.5rem;">${en ? "Notice and limitations of use" : "Aviso y limitaciones de uso"}</h2>
            <div id="gateBody" class="alert alert--warning" style="margin-bottom: 24px; text-align: left; font-size: 0.85rem; line-height: 1.5;">
               ${disclaimerBodyHtml()}
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px">
              <button type="button" id="btnAcceptDisclaimer" class="btn btn--primary">
                ${en ? "I Understand and Accept" : "Comprendo y Acepto"}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    // El foco entra en el aviso (en la tarjeta, no en el botón, para que la
    // lectura empiece por el título y no salte al final en pantallas pequeñas)
    rootEl.querySelector(".gatekeeper__card")?.focus({ preventScroll: true });

    const btn = document.getElementById("btnAcceptDisclaimer");
    if (btn) {
      btn.addEventListener("click", () => {
        // Acepta y re-evalúa (NO cierres “a ciegas”)
        policy.acceptDisclaimer();
        evaluateGate();
      });
    }
  }

  function clearGate() {
    // Limpia siempre. El shell real se montará después.
    rootEl.innerHTML = "";
  }

  function evaluateGate() {
    const ok = policy.isDisclaimerSatisfied();

    if (ok) {
      if (!mounted) {
        mounted = true;
        clearGate();
        onAllow();
      }
      return;
    }

    mounted = false;
    renderDisclaimer();
  }

  unsub = store.subscribe(() => {
    evaluateGate();
  });

  evaluateGate();

  return () => {
    try {
      if (typeof unsub === "function") unsub();
    } catch (err) {
      console.warn('[gatekeeper] Error al cancelar la suscripción:', err);
    }
  };
}
