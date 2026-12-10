/* ============================================================
   src/ui/appShell.js
   Integra el shell común (public/shared/humano-shell.js) con el router,
   el store y los modales de esta app. El shell no conoce rutas ni datos:
   aquí se declaran los ítems y se conectan los eventos.
   Especificación: docs/SHELL_COMPARTIDO.md
   ============================================================ */

import { i18n } from "../core/i18n.js";
import { store } from "../core/store.js";
import { escapeHtml } from "../core/utils.js";

const svg = (inner) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;

/* Íconos de trazo (regla del sistema "humano": nada de glifos Unicode ni emoji). */
const ICONS = {
  list: svg('<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>'),
  compare: svg('<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>'),
  guias: svg('<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>'),
  glosario: svg('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>'),
  switching: svg('<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>'),
  ajuste: svg('<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>'),
  combo: svg('<circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/>'),
  interact: svg('<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'),
  quiz: svg('<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  info: svg('<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'),
  drug: svg('<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>'),
  legal: svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'),
};

/* Ítems: `path` = ruta del router (enlace real); `action` = abre un modal o panel.
   Los textos salen de locales.json (claves `label` y `desc`). */
const ITEMS = [
  { id: "list",      path: "/",              group: "general",   label: "nav_home",     desc: "nav_desc_list" },
  { id: "compare",   path: "/comparador",    group: "library",   label: "btn_compare",  desc: "nav_desc_compare" },
  { id: "guias",     path: "/guias",         group: "library",   label: "btn_guias",    desc: "nav_desc_guias" },
  { id: "glosario",  path: "/glosario",      group: "library",   label: "btn_glosario", desc: "nav_desc_glosario" },
  { id: "switching", path: "/switching",     group: "tools",     label: "btn_switching", desc: "nav_desc_switching" },
  { id: "ajuste",    path: "/ajuste",        group: "tools",     label: "btn_ajuste",   desc: "nav_desc_ajuste" },
  { id: "combo",     path: "/combinaciones", group: "tools",     label: "btn_combo",    desc: "nav_desc_combo" },
  { id: "interact",  path: "/interacciones", group: "safety",    label: "btn_interact", desc: "nav_desc_interact" },
  { id: "quiz",      path: "/quiz",          group: "education", label: "btn_quiz",     desc: "nav_desc_quiz" },
  { id: "settings",  action: "settings",     group: "app",       label: "btn_settings", desc: "nav_desc_settings" },
  { id: "info",      action: "info",         group: "app",       label: "nav_credits",  desc: "nav_desc_credits" },
  { id: "legal",     action: "legal",        group: "app",       label: "nav_legal",    desc: "nav_desc_legal" },
];

/* Barra inferior (móvil): primeros fijados; la persona los cambia desde "Más". */
const PINNED = ["list", "compare", "switching", "ajuste"];

/* La ficha de un fármaco cuelga del listado. El resto de rutas coincide con el id. */
const ROUTE_TO_ITEM = { detail: "list" };

const SUPPORT_URL = "https://buymeacoffee.com/herramente";

let shell = null;
let palette = null;
let handlers = null;

const t = (key) => i18n.t(key);

function buildNav() {
  return ITEMS.map((it) => ({
    id: it.id,
    label: t(it.label),
    desc: t(it.desc),
    icon: ICONS[it.id],
    group: it.group,
    href: it.path,
    action: Boolean(it.action),
  }));
}

function buildGroups() {
  return [
    { id: "general" },
    { id: "library", label: t("nav_group_library") },
    { id: "tools", label: t("nav_group_tools"), break: true },
    { id: "safety", label: t("nav_group_safety") },
    { id: "education", label: t("nav_group_education") },
    { id: "app", label: t("nav_group_app") },
  ];
}

function brandTitle() {
  if (i18n.getLocale() === "en") return "Antidepressants";
  return store.getState().data?.schema?.meta?.appTitle ?? "Antidepresivos";
}

/* Contador y botón "limpiar" de la comparación: viven en el header, a la izquierda del tema.
   Se conservan los ids porque updateCompareCount() (app.js) los actualiza por id. */
function renderExtras() {
  const host = shell.els.extras;
  host.innerHTML = `
    <button id="btnClearCompare" type="button" class="btn btn--ghost text-xs" aria-label="${escapeHtml(t("aria_clear_compare"))}" style="display:none;">
      ${escapeHtml(t("clear_compare"))}
    </button>
    <div id="compareCount" class="chip chip--active text-xs" aria-label="${escapeHtml(t("aria_compare_count"))}" role="status" style="display:none;"></div>`;
  host.querySelector("#btnClearCompare").addEventListener("click", () => handlers.onClearCompare());
}

function onSelect(item) {
  handlers.haptic();
  const def = ITEMS.find((it) => it.id === item.id);
  if (!def) return;
  if (def.action) handlers.openAction(def.action);
  else handlers.navigate(def.path);
}

/* Paleta Ctrl+K: secciones de la app y, al buscar, los fármacos del dataset activo. */
function paletteItems() {
  const sections = ITEMS.map((it) => ({
    id: `nav:${it.id}`,
    navId: it.id,
    label: t(it.label),
    desc: t(it.desc),
    group: it.group === "general" ? "" : t(`nav_group_${it.group}`),
    icon: ICONS[it.id],
  }));
  const drugs = (store.getState().data?.dataset?.farmacos ?? []).map((d) => ({
    id: `drug:${d.id_farmaco}`,
    drugId: d.id_farmaco,
    label: d.nombre_generico ?? String(d.id_farmaco),
    desc: d.clase_terapeutica ?? "",
    group: t("palette_group_drugs"),
    icon: ICONS.drug,
    searchExtra: [d.codigo_atc, d._search].filter(Boolean).join(" "),
    onlyOnSearch: true,
  }));
  return [...sections, ...drugs];
}

function paletteLabels() {
  return {
    placeholder: t("palette_placeholder"),
    aria: t("palette_aria"),
    navigate: t("palette_navigate"),
    open: t("palette_open"),
    close: t("palette_close"),
    empty: t("palette_empty"),
    trigger: t("palette_trigger"),
  };
}

function onPaletteSelect(item) {
  handlers.haptic();
  if (item.drugId != null) handlers.navigate(`/farmaco/${encodeURIComponent(item.drugId)}`);
  else onSelect({ id: item.navId });
}

/**
 * Monta el shell una sola vez; las llamadas siguientes (cambio de idioma) sólo lo actualizan.
 * @param {{ navigate: (path: string) => void, openAction: (id: string) => void,
 *           setTheme: (theme: string) => void, setLocale: (code: string) => void,
 *           onClearCompare: () => void, haptic: () => void }} h
 */
export function mountAppShell(h) {
  handlers = h;
  if (shell) {
    refreshAppShell();
    return shell;
  }
  if (!window.HumanoShell) {
    throw new Error("El shell común no cargó (/shared/humano-shell.js).");
  }
  shell = window.HumanoShell.mount({
    appId: "antidepresivos",
    brand: brandTitle(),
    nav: buildNav(),
    groups: buildGroups(),
    pinned: PINNED,
    pinKey: "antidep_nav_pins_v1",
    support: { href: SUPPORT_URL, label: t("aria_support_project") },
    lang: {
      current: i18n.getLocale(),
      options: [
        { code: "es", label: "ES", title: "Español" },
        { code: "en", label: "EN", title: "English" },
      ],
      onSelect: (code) => handlers.setLocale(code),
    },
    theme: { toggle: (next) => handlers.setTheme(next) },
    onSelect,
    onBrand: () => handlers.navigate("/"),
  });
  renderExtras();

  if (!window.HumanoPalette) {
    throw new Error("La paleta común no cargó (/shared/humano-palette.js).");
  }
  palette = window.HumanoPalette.mount({
    items: paletteItems,
    onSelect: onPaletteSelect,
    labels: paletteLabels(),
  });
  return shell;
}

/** Repinta textos tras un cambio de idioma. */
export function refreshAppShell() {
  if (!shell) return;
  shell.update({
    nav: buildNav(),
    groups: buildGroups(),
    lang: i18n.getLocale(),
    brand: brandTitle(),
    support: { href: SUPPORT_URL, label: t("aria_support_project") },
  });
  renderExtras();
  palette?.update({ labels: paletteLabels() });
}

/** Marca como activo el ítem de la ruta actual. */
export function setAppShellActive(route) {
  if (!shell) return;
  const name = route?.name ?? "";
  shell.setActive(ROUTE_TO_ITEM[name] ?? name);
}

/** Insignia con el número de fármacos en comparación. */
export function setAppShellBadge(count) {
  if (shell) shell.setBadge("compare", count || 0);
}
