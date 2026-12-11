// src/lib/switchingLogic.js
import { drugMatchesName, normalizeDrugName } from '../core/drugAliases.js';
/**
 * Lógica clínica central para transición (switching) entre antidepresivos.
 * Basado en guías clínicas (NHS SPS, Maudsley, CANMAT, Keks et al., FDA).
 */

export function isMAOI(drug) {
  const cls = (drug?.clase_terapeutica || '').toLowerCase();
  const name = (drug?.nombre_generico || '').toLowerCase();
  return cls.includes('imao') || cls.includes('maoi') || name.includes('moclobemida') || name.includes('moclobemide') || name.includes('selegilina') || name.includes('selegiline') || name.includes('tranilcipromina') || name.includes('fenelzina');
}

export function isRIMA(drug) {
  const cls = (drug?.clase_terapeutica || '').toLowerCase();
  const name = (drug?.nombre_generico || '').toLowerCase();
  return name.includes('moclobemida') || name.includes('moclobemide') || cls.includes('rima');
}

export function isIrreversibleMAOI(drug) {
  return isMAOI(drug) && !isRIMA(drug);
}

export function isFluoxetine(drug) {
  const name = (drug?.nombre_generico || '').toLowerCase();
  return name.includes('fluoxetina') || name.includes('fluoxetine');
}

export function isVortioxetine(drug) {
  const name = (drug?.nombre_generico || '').toLowerCase();
  return name.includes('vortioxetina') || name.includes('vortioxetine');
}

export function isClomipramine(drug) {
  const name = (drug?.nombre_generico || '').toLowerCase();
  return name.includes('clomipramina') || name.includes('clomipramine');
}

export function isSelegiline(drug) {
  const name = (drug?.nombre_generico || '').toLowerCase();
  return name.includes('selegilina') || name.includes('selegiline');
}

export function isSSRI(drug) {
  const cls = (drug?.clase_terapeutica || '').toLowerCase();
  return cls.includes('isrs') || cls.includes('ssri');
}

export function isSNRI(drug) {
  const cls = (drug?.clase_terapeutica || '').toLowerCase();
  return cls.includes('irsn') || cls.includes('snri') || cls.includes('dual');
}

export function isTCA(drug) {
  const cls = (drug?.clase_terapeutica || '').toLowerCase();
  return cls.includes('tricíclico') || cls.includes('triciclico') || cls.includes('tca') || cls.includes('tricyclic');
}

export function isNonSwitchable(drug) {
  if (!drug) return false;
  const id = drug.id_farmaco || '';
  if (id.startsWith('ADP_AUG_') || id.startsWith('ADP_RAPID_')) return true;
  const name = (drug.nombre_generico || '').toLowerCase();
  return /litio|lithium|aripiprazol|aripiprazole|quetiapina|quetiapine|brexpiprazol|brexpiprazole|liotironina|liothyronine|modafinil|lisdexanfetamina|lisdexamfetamine|ketamina|ketamine|esketamina|esketamine|brexanolon|zuranolon/.test(name);
}

/**
 * Busca el par curado de la matriz. La matriz nombra los fármacos en español;
 * drugMatchesName resuelve también el dataset EN a través del id_farmaco.
 */
export function findCuratedPair(fromDrug, toDrug, matrix = []) {
  if (!Array.isArray(matrix) || !fromDrug || !toDrug) return null;
  const entries = matrix.filter(m => m && m.from && m.to);
  // 1) Coincidencia exacta por nombre (dataset ES). 2) Resolución por id (dataset EN).
  const sameName = (drug, name) => normalizeDrugName(drug.nombre_generico) === normalizeDrugName(name);
  return entries.find(m => sameName(fromDrug, m.from) && sameName(toDrug, m.to))
    || entries.find(m => drugMatchesName(fromDrug, m.from) && drugMatchesName(toDrug, m.to))
    || null;
}

/**
 * Calcula el protocolo de switching seguro entre dos fármacos.
 * Retorna { strategy, taper_days, washout_days, isHighRisk, desc, rationale, notes, source }
 */
export function computeSwitchProtocol(fromDrug, toDrug, matrix = [], locale = 'es') {
  const isEn = locale === 'en';

  if (!fromDrug || !toDrug) {
    return null;
  }

  // 1. Agentes especiales no intercambiables
  if (isNonSwitchable(fromDrug) || isNonSwitchable(toDrug)) {
    const target = isNonSwitchable(fromDrug) ? fromDrug : toDrug;
    const name = target.nombre_generico || (isEn ? 'This drug' : 'Este fármaco');
    return {
      strategy: 'not_applicable',
      taper_days: 0,
      washout_days: 0,
      isHighRisk: true,
      source: 'clinical_restriction',
      desc: isEn
        ? `${name} is an augmenting agent or an acute/infusion therapy; cross-tapering is not applicable.`
        : `${name} es un agente de potenciación o un esquema agudo/de infusión; no debe usarse el módulo de cross-tapering.`,
      rationale: isEn
        ? "Augmenting drugs are added to baseline therapy, and rapid-acting agents have specific clinical protocols."
        : "Los fármacos coadyuvantes se añaden al tratamiento existente y los de acción rápida siguen protocolos especializados independientes.",
      notes: [
        isEn
          ? `${name} is an augmenting agent or acute/infusion therapy; do NOT use the cross-tapering module to substitute current therapy. It should be added to existing treatment or follow an independent specialized plan.`
          : `${name} es un agente de potenciación o un esquema agudo/de infusión; NO debe usarse el módulo de cross-tapering para sustituir el antidepresivo actual. Se añade al tratamiento existente o requiere un plan especializado independiente.`
      ]
    };
  }

  // 2. Revisar si existe un par curado en la matriz
  const curated = findCuratedPair(fromDrug, toDrug, matrix);

  if (curated) {
    // La lista "contraindications" del par (p. ej. "IMAO") describe con qué NO combinar,
    // no el riesgo del cambio. La alerta roja se reserva para lavados obligatorios
    // o transiciones en las que interviene un IMAO.
    const isHighRisk = curated.strategy === 'washout' || isMAOI(fromDrug) || isMAOI(toDrug);

    return {
      strategy: curated.strategy,
      taper_days: curated.taper_days || 0,
      washout_days: curated.washout_days || 0,
      isHighRisk,
      source: 'matrix',
      desc: isEn
        ? `Curated guideline protocol: ${curated.taper_days || 0} days reduction, ${curated.washout_days || 0} days washout.`
        : `Protocolo curado por guías: ${curated.taper_days || 0} días de reducción, ${curated.washout_days || 0} días de lavado.`,
      rationale: isEn
        ? "Protocol verified in international clinical guidelines (Maudsley, CANMAT, NICE)."
        : "Protocolo verificado en guías clínicas internacionales (Maudsley, CANMAT, NICE).",
      notes: (isEn && Array.isArray(curated.notes_en) ? curated.notes_en : curated.notes) || []
    };
  }

  // 3. Reglas clínicas basadas en evidencia (Fallback)

  // Caso 3.1a: Moclobemida -> IMAO irreversible (NHS SPS: 24 h, plazo final a criterio del especialista)
  if (isRIMA(fromDrug) && isIrreversibleMAOI(toDrug)) {
    const notes = [
      isEn
        ? "Gradually reduce and stop moclobemide; wait at least 24 hours before starting the MAOI. The specialist decides the final washout case by case, depending on the MAOI being started (NHS Specialist Pharmacy Service)."
        : "Reducir moclobemida gradualmente y suspender; esperar al menos 24 horas antes de iniciar el IMAO. El especialista decide el lavado definitivo caso por caso según el IMAO que se inicia (NHS Specialist Pharmacy Service).",
      isEn
        ? "Do NOT cross-taper: high risk of serotonin syndrome and hypertensive crisis."
        : "NO realizar reducción cruzada: riesgo alto de síndrome serotoninérgico y crisis hipertensiva.",
      isEn
        ? "Start the dietary tyramine restriction before the first dose of the irreversible MAOI."
        : "Iniciar la restricción dietética de tiramina antes de la primera dosis del IMAO irreversible."
    ];
    if (/tranilcipromina|tranylcypromine/i.test(toDrug.nombre_generico || '')) {
      notes.push(isEn
        ? "Tranylcypromine: consider starting at half the usual dose during the first week (NHS SPS)."
        : "Tranilcipromina: considerar iniciar a la mitad de la dosis habitual durante la primera semana (NHS SPS).");
    }
    return {
      strategy: 'washout',
      taper_days: 0,
      washout_days: 1,
      isHighRisk: true,
      source: 'clinical_rule',
      desc: isEn
        ? "Specialist switch: stop moclobemide and wait at least 24 hours before starting the irreversible MAOI; the specialist sets the final washout."
        : "Cambio con supervisión del especialista: suspender moclobemida y esperar al menos 24 horas antes de iniciar el IMAO irreversible; el especialista fija el lavado definitivo.",
      rationale: isEn
        ? "Moclobemide is short-acting and reversible, but adding an irreversible MAOI combines two MAO inhibitors; timing must be individualized."
        : "Moclobemida es reversible y de acción corta, pero al iniciar un IMAO irreversible se suman dos inhibidores de la MAO; el plazo debe individualizarse.",
      notes
    };
  }

  // Caso 3.1b: Moclobemida (RIMA) de origen (Moclobemida -> antidepresivo no IMAO)
  if (isRIMA(fromDrug)) {
    return {
      strategy: 'washout',
      taper_days: 0,
      washout_days: 1,
      isHighRisk: false,
      source: 'clinical_rule',
      desc: isEn
        ? "Requires gradually stopping moclobemide and a 24-hour drug-free washout before starting the new antidepressant. Cross-tapering is contraindicated."
        : "Requiere retirar moclobemida gradualmente y esperar un lavado de 24 horas antes de iniciar el nuevo antidepresivo. La reducción cruzada está contraindicada.",
      rationale: isEn
        ? "Moclobemide is a reversible inhibitor of MAO-A (RIMA) with a short half-life (1–4 h). Enzymatic function recovers rapidly, allowing transition after 24 hours without cross-tapering."
        : "Moclobemida es un inhibidor reversible de la MAO-A (RIMA) con semivida corta (1–4 h). La actividad enzimática se recupera rápidamente, permitiendo la rotación tras 24 horas sin reducción cruzada.",
      notes: [
        isEn
          ? "Moclobemide → Serotonergic antidepressant: Wait 24 hours after discontinuation before starting the new drug (NHS Specialist Pharmacy Service, PsychDB)."
          : "Moclobemida → Antidepresivo serotoninérgico: Esperar 24 horas tras suspender antes de iniciar el nuevo fármaco (NHS Specialist Pharmacy Service, PsychDB).",
        isEn
          ? "Do NOT cross-taper: concurrent administration causes risk of serotonin syndrome."
          : "NO realizar reducción cruzada: la administración concurrente acarrea riesgo de síndrome serotoninérgico."
      ]
    };
  }

  // Caso 3.2: Entrada a Moclobemida (Cualquier serotoninérgico -> Moclobemida)
  if (isRIMA(toDrug)) {
    const isFluox = isFluoxetine(fromDrug);
    const isVortiox = isVortioxetine(fromDrug);
    const washoutDays = isFluox ? 35 : isVortiox ? 21 : 14;
    const extraNotes = [];
    if (isVortiox) {
      extraNotes.push(isEn
        ? "Vortioxetine → moclobemide: at least 21 days after the last vortioxetine dose; the label applies to every MAOI used in psychiatry, including moclobemide (FDA labeling)."
        : "Vortioxetina → moclobemida: al menos 21 días tras la última dosis de vortioxetina; la ficha aplica a todo IMAO de uso psiquiátrico, incluida la moclobemida (Ficha técnica FDA).");
    }
    if (isClomipramine(fromDrug)) {
      extraNotes.push(isEn
        ? "Clomipramine → moclobemide: at least 14 days (Medsafe label). The clomipramine manufacturer suggests 21 days and the NHS Specialist Pharmacy Service gives a range of 7 to 21 days; individualize."
        : "Clomipramina → moclobemida: al menos 14 días (ficha técnica Medsafe). El fabricante de clomipramina sugiere 21 días y el NHS Specialist Pharmacy Service da un rango de 7 a 21 días; individualizar.");
    }
    if (isIrreversibleMAOI(fromDrug)) {
      extraNotes.push(isEn
        ? "Continue the dietary tyramine restriction for 14 days after stopping the irreversible MAOI."
        : "Mantener la restricción dietética de tiramina durante 14 días tras suspender el IMAO irreversible.");
    }
    return {
      strategy: 'washout',
      taper_days: 0,
      washout_days: washoutDays,
      isHighRisk: true,
      source: 'clinical_rule',
      desc: isEn
        ? (isFluox
            ? "Requires a 5-week (35 days) drug-free washout period due to long norfluoxetine half-life."
            : `Requires a strict drug-free washout period of at least ${washoutDays} days before starting moclobemide.`)
        : (isFluox
            ? "Requiere un periodo de lavado libre de fármaco de 5 semanas (35 días) por la vida media prolongada de la norfluoxetina."
            : `Requiere un periodo de lavado estricto de al menos ${washoutDays} días antes de iniciar moclobemida.`),
      rationale: isEn
        ? "Transitioning to any MAO inhibitor (including RIMA) requires clearing circulating serotonin reuptake inhibitors to avoid serotonin toxicity."
        : "La transición hacia cualquier inhibidor de la MAO (incluyendo RIMA) exige eliminar los fármacos serotoninérgicos previos para prevenir el síndrome serotoninérgico.",
      notes: [
        isEn
          ? `Strict washout of ${washoutDays} days required before starting moclobemide.`
          : `Lavado estricto de ${washoutDays} días requerido antes de iniciar moclobemida.`,
        isEn
          ? "Monitor closely for emerging depressive symptoms or withdrawal during washout."
          : "Vigilar estrechamente la reaparición de síntomas depresivos o de discontinuación durante el lavado.",
        ...extraNotes
      ]
    };
  }

  // Caso 3.3: Involucra IMAO irreversible (Fenelzina, Tranilcipromina, Selegilina, etc.)
  if (isIrreversibleMAOI(fromDrug) || isIrreversibleMAOI(toDrug)) {
    let washoutDays = 14;
    const notes = [];
    // Denominación común en minúscula dentro de la frase («Suspender fluoxetina…»)
    const fromName = (fromDrug.nombre_generico || (isEn ? 'the current drug' : 'el fármaco actual')).toLocaleLowerCase();
    const toName = (toDrug.nombre_generico || (isEn ? 'the new drug' : 'el nuevo fármaco')).toLocaleLowerCase();
    // Dirección del cambio: con el IMAO como origen, el plazo lo fija la resíntesis de la MAO;
    // con el IMAO como destino, la eliminación del fármaco previo según su vida media.
    const maoiIsOrigin = isIrreversibleMAOI(fromDrug);

    if (isFluoxetine(fromDrug) && isIrreversibleMAOI(toDrug)) {
      washoutDays = 35;
      notes.push(
        isEn
          ? "Fluoxetine → MAOI: a 5-week (35-day) washout is MANDATORY due to the long half-life of norfluoxetine (~7–15 days)."
          : "Fluoxetina → IMAO: el lavado obligatorio es de 5 semanas (35 días) por la vida media prolongada de la norfluoxetina (~7–15 días)."
      );
    } else if (isVortioxetine(fromDrug) && isIrreversibleMAOI(toDrug)) {
      washoutDays = 21;
      notes.push(
        isEn
          ? "Vortioxetine → MAOI: at least 21 days (3 weeks) must elapse after stopping vortioxetine before starting an MAOI (FDA labeling, half-life ~66 h)."
          : "Vortioxetina → IMAO: deben transcurrir al menos 21 días (3 semanas) tras suspender vortioxetina antes de iniciar un IMAO (Ficha técnica FDA, semivida ~66 h)."
      );
    } else {
      notes.push(
        isEn
          ? "GOLDEN RULE: 14 mandatory waiting days to avoid hypertensive or serotonergic crises."
          : "REGLA DE ORO: 14 días de espera obligatorios para evitar crisis hipertensivas o serotoninérgicas."
      );
    }

    if (isClomipramine(fromDrug) && isIrreversibleMAOI(toDrug)) {
      washoutDays = 21;
      notes.length = 0;
      notes.push(
        isEn
          ? "Clomipramine → MAOI: 21 days by default (clinical guidelines: NHS, Keks et al.); some sources, such as the FDA label, accept 14 days. Individualize carefully."
          : "Clomipramina → IMAO: 21 días por defecto (guías clínicas: NHS, Keks et al.); algunas fuentes, como la ficha técnica FDA, aceptan 14 días. Individualizar cuidadosamente."
      );
    }

    if (isIrreversibleMAOI(fromDrug) && !isSelegiline(fromDrug)) {
      notes.push(
        isEn
          ? "Continue the dietary tyramine restriction for 14 days after stopping the MAOI."
          : "Mantener la restricción dietética de tiramina durante 14 días tras suspender el IMAO."
      );
    }

    if (isSelegiline(fromDrug)) {
      notes.push(
        isEn
          ? "Selegiline patch: with 9 mg or 12 mg doses, maintain dietary tyramine restrictions for 2 weeks after stopping."
          : "Selegilina parche: con dosis de 9 mg o 12 mg, mantener la restricción dietética de tiramina durante 2 semanas tras la suspensión."
      );
    }

    return {
      strategy: 'washout',
      taper_days: 0,
      washout_days: washoutDays,
      isHighRisk: true,
      source: 'clinical_rule',
      desc: isEn
        ? `Stop ${fromName} and wait ${washoutDays} days${washoutDays % 7 === 0 ? ` (${washoutDays / 7} weeks)` : ''} before the first dose of ${toName}.`
        : `Suspender ${fromName} y esperar ${washoutDays} días${washoutDays % 7 === 0 ? ` (${washoutDays / 7} semanas)` : ''} antes de la primera dosis de ${toName}.`,
      rationale: maoiIsOrigin
        ? (isEn
            ? "Irreversible MAOIs require a strict washout to permit synthesis of new MAO enzymes and prevent fatal serotonin syndrome or hypertensive crises."
            : "Los IMAO irreversibles requieren un lavado estricto para permitir la síntesis de nuevas enzimas MAO y prevenir el síndrome serotoninérgico o crisis hipertensivas.")
        : isFluoxetine(fromDrug)
          ? (isEn
              ? "Norfluoxetine, the active metabolite of fluoxetine, has a half-life of 7 to 15 days; starting the MAOI before it is eliminated exposes the patient to serotonin syndrome."
              : "La norfluoxetina, metabolito activo de la fluoxetina, tiene una vida media de 7 a 15 días; iniciar el IMAO antes de su eliminación expone a síndrome serotoninérgico.")
          : (isEn
              ? "Before starting an irreversible MAOI, the previous drug must be eliminated according to its half-life; starting the MAOI while it persists exposes the patient to serotonin syndrome."
              : "Antes de iniciar un IMAO irreversible hay que eliminar el fármaco previo según su vida media; iniciar el IMAO mientras persiste expone a síndrome serotoninérgico."),
      notes
    };
  }

  // Caso 3.4: Salida de Fluoxetina hacia antidepresivo NO-IMAO
  if (isFluoxetine(fromDrug)) {
    return {
      strategy: 'fluoxetine_switch',
      taper_days: 0,
      washout_days: 7,
      isHighRisk: false,
      source: 'clinical_rule',
      desc: isEn
        ? "Fluoxetine has an exceptionally long half-life. Stop fluoxetine, wait 7 days, then initiate new drug at the lowest therapeutic dose."
        : "Fluoxetina tiene una semivida excepcionalmente larga. Suspender fluoxetina, esperar 7 días e iniciar el nuevo fármaco a dosis terapéutica baja.",
      rationale: isEn
        ? "Because active metabolite norfluoxetine and CYP2D6 inhibition persist for weeks, initiating the next antidepressant at low doses after a 7-day interval minimizes cumulative serotonergic and metabolic toxicity."
        : "Dado que el metabolito activo norfluoxetina y la inhibición de CYP2D6 persisten semanas, iniciar el siguiente fármaco a dosis baja tras un intervalo de 7 días minimiza la toxicidad serotoninérgica y metabólica acumulativa.",
      notes: [
        isEn
          ? "Norfluoxetine active metabolite half-life is 7–15 days; CYP2D6 inhibition persists for several weeks."
          : "La semivida de la norfluoxetina es de 7–15 días; la inhibición de CYP2D6 persiste varias semanas.",
        isEn
          ? "Start the new antidepressant at low doses and titrate slowly (Keks et al., Aust Prescr 2016)."
          : "Iniciar el nuevo antidepresivo a dosis bajas y titular lentamente (Keks et al., Aust Prescr 2016).",
        isEn
          ? "If switching to TCA or CYP2D6-dependent drugs, monitor drug levels and anticholinergic/cardiac side effects."
          : "Si se rota a ATC o fármacos dependientes de CYP2D6, monitorizar niveles plasmáticos y efectos anticolinérgicos/cardíacos."
      ]
    };
  }

  // Caso 3.5: ISRS <-> IRSN
  if ((isSSRI(fromDrug) && isSNRI(toDrug)) || (isSNRI(fromDrug) && isSSRI(toDrug))) {
    return {
      strategy: 'cross_taper',
      taper_days: 14,
      washout_days: 0,
      isHighRisk: false,
      source: 'clinical_rule',
      desc: isEn
        ? "Standard cross-taper: reduce current medication while gradually introducing the new SNRI/SSRI."
        : "Reducción cruzada estándar: reducir el fármaco actual mientras se introduce gradualmente el nuevo IRSN/ISRS.",
      rationale: isEn
        ? "Switching between SSRI and SNRI usually allows cross-tapering as they share mechanisms, but monitor for cumulative serotonergic effects."
        : "El cambio entre ISRS e IRSN suele permitir una reducción cruzada ya que comparten mecanismos, pero vigile efectos serotoninérgicos acumulativos.",
      notes: [
        isEn ? "Monitor for discontinuation symptoms." : "Vigilar síntomas de discontinuación.",
        isEn ? "Titrate new drug based on clinical tolerance." : "Titular el nuevo fármaco según tolerancia clínica.",
        isEn ? "Monitor for cumulative serotonergic or adrenergic effects." : "Monitorizar efectos serotoninérgicos o adrenérgicos acumulativos."
      ]
    };
  }

  // Caso 3.6: Fallback estándar entre antidepresivos convencionales
  return {
    strategy: 'cross_taper',
    taper_days: 14,
    washout_days: 0,
    isHighRisk: false,
    source: 'fallback',
    desc: isEn
      ? "Standard strategy: decrease current drug while introducing new one at low doses."
      : "Estrategia estándar: disminuir el fármaco actual mientras se introduce el nuevo a dosis bajas.",
    rationale: isEn
      ? "A standard cross-taper minimizes withdrawal symptoms while allowing the new medication to reach therapeutic levels."
      : "Una reducción cruzada estándar minimiza los síntomas de abstinencia mientras permite que el nuevo medicamento alcance niveles terapéuticos.",
    notes: [
      isEn ? "Monitor for discontinuation symptoms." : "Vigilar síntomas de discontinuación.",
      isEn ? "Titrate new drug based on clinical tolerance." : "Titular el nuevo fármaco según tolerancia clínica.",
      isEn ? "Risk of persistent pharmacodynamic interaction." : "Riesgo de interacción farmacodinámica persistente."
    ]
  };
}
