/* humano-shell v1.0.0 — fuente: antipsicoticos-v3
   Shell común del sistema "humano": header, barra lateral (escritorio), barra inferior y hoja
   "Más" (móvil), selector de tema, de idioma y de herramienta. Especificación: §4 y §9 de
   docs/PLAN_UNIFICACION_ESTETICA.md y docs/SHELL_COMPARTIDO.md.

   Sin dependencias ni build: script clásico que expone `window.HumanoShell`. Cada app declara
   sus ítems de navegación y recibe un controlador; el shell no conoce rutas, datos ni vistas.
   Estilos: humano-shell.css (prefijo `hs-`, sólo tokens de humano-tokens.css).

   Cambiar este archivo = PR en antipsicoticos-v3 primero, subir la versión, luego copiar a
   las otras apps (scripts/check-shell.mjs compara los hashes). Ver §8 del plan.

   Uso mínimo:
     const shell = HumanoShell.mount({
       appId: 'antipsicoticos',
       brand: 'Antipsicóticos',
       nav: [{ id:'home', label:'Inicio', icon:'<svg…>', group:'general' }, …],
       groups: [{ id:'general' }, { id:'tools', label:'Herramientas' }],
       active: 'home',
       onSelect(item) { router.go(item.id); },
     });
     shell.setActive('switching');

   Elemento de nav: { id, label, short?, desc?, icon (SVG de trazo), group?, href?, pinnable?,
                      action? }. `action: true` = abre un modal o panel, nunca queda "activo".
   `icon` es marcado SVG de confianza (constante del código de la app, nunca datos de usuario);
   el resto de textos se escapa.
   Apps: la lista de herramientas hermanas vive en HumanoShell.APPS (un solo lugar para
   cambiar las URLs el día que se unan bajo un dominio). */
(function (global) {
  'use strict';
  if (global.HumanoShell) return;

  var VERSION = '1.0.0';
  var MOBILE_QUERY = '(max-width: 768px)';
  var MAX_PINS = 4;

  /* ---- Herramientas hermanas (selector de app) ------------------------------------ */
  var APPS = [
    { id: 'antipsicoticos', name: { es: 'Antipsicóticos', en: 'Antipsychotics' }, href: 'https://antipsicoticos.pages.dev/', hrefEn: 'https://antipsicoticos.pages.dev/en/' },
    { id: 'antidepresivos', name: { es: 'Antidepresivos', en: 'Antidepressants' }, href: 'https://antidepresivos.drcelada.com/', hrefEn: 'https://antidepresivos.drcelada.com/' }
  ];

  /* ---- Textos del propio shell ---------------------------------------------------- */
  var STR = {
    es: {
      toggleSidebar: 'Mostrar u ocultar el menú', back: 'Volver', mainNav: 'Navegación principal',
      sidebarNav: 'Secciones', more: 'Más', moreSections: 'Más secciones',
      pin: 'Fijar a la barra', unpin: 'Quitar de la barra', pinMin: 'Mínimo 1 elemento',
      themeToLight: 'Cambiar a tema claro', themeToDark: 'Cambiar a tema oscuro',
      themeLight: 'Tema claro', themeDark: 'Tema oscuro', lang: 'Seleccionar idioma',
      apps: 'Otras herramientas', appsMenu: 'Cambiar de herramienta', support: 'Apoyar el proyecto', close: 'Cerrar'
    },
    en: {
      toggleSidebar: 'Show or hide the menu', back: 'Back', mainNav: 'Main navigation',
      sidebarNav: 'Sections', more: 'More', moreSections: 'More sections',
      pin: 'Pin to bar', unpin: 'Unpin', pinMin: 'Minimum 1 item',
      themeToLight: 'Switch to light mode', themeToDark: 'Switch to dark mode',
      themeLight: 'Light mode', themeDark: 'Dark mode', lang: 'Select language',
      apps: 'Other tools', appsMenu: 'Switch tool', support: 'Support this project', close: 'Close'
    }
  };

  /* ---- Íconos de trazo (regla 11 de AGENTS.md: nada de emoji ni glifos) ----------- */
  function svg(inner) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  var ICON = {
    menu: svg('<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>'),
    back: svg('<path d="M19 12H5M12 19l-7-7 7-7"/>'),
    moon: svg('<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'),
    more: svg('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'),
    pin: svg('<path d="M12 2L15 8L22 9L17 14L18.5 21L12 17.5L5.5 21L7 14L2 9L9 8L12 2Z"/>'),
    grid: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
    cup: svg('<path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/>'),
    external: svg('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>')
  };

  /* ---- Utilidades ----------------------------------------------------------------- */
  function warn(msg, err) {
    if (global.console && console.warn) console.warn('[humano-shell] ' + msg, err);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(tag, cls, attrs) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }
  /* Tema por defecto: contrato §9 (data-theme en <html>, localStorage["theme"]). Una app con
     lógica propia (p. ej. avisar a un iframe) pasa `theme.toggle` y el shell sólo la invoca. */
  function applyTheme(theme) {
    var dark = theme === 'dark';
    [document.documentElement, document.body].forEach(function (n) {
      if (!n) return;
      n.classList.toggle('theme-dark', dark);
      n.classList.toggle('theme-light', !dark);
      n.setAttribute('data-theme', dark ? 'dark' : 'light');
    });
    var meta = document.querySelector('meta[name="theme-color"]:not([media])');
    var color = getComputedStyle(document.documentElement).getPropertyValue('--theme-color').trim();
    if (meta && color) meta.setAttribute('content', color);
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) { warn('no se pudo guardar el tema', e); }
  }

  /* ---- Montaje -------------------------------------------------------------------- */
  var current = null;

  function mount(cfg) {
    if (current) current.destroy();
    cfg = cfg || {};

    var state = {
      nav: cfg.nav || [],
      groups: cfg.groups || [{ id: 'general' }],
      active: cfg.active || null,
      lang: (cfg.lang && cfg.lang.current) || document.documentElement.lang || 'es',
      labels: cfg.labels || {},
      brand: cfg.brand == null ? '' : cfg.brand,
      support: cfg.support || null,
      badges: {},
      pins: []
    };
    var mq = global.matchMedia ? global.matchMedia(MOBILE_QUERY) : { matches: false, addEventListener: function () {} };
    var body = document.body;
    var pinKey = cfg.pinKey || ('hs-pins-' + (cfg.appId || 'app'));
    var returnFocus = null;
    var disposers = [];

    function T(key) {
      var lang = state.lang === 'en' ? 'en' : 'es';
      return state.labels[key] || STR[lang][key] || key;
    }
    function isMobile() { return mq.matches; }
    function on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      disposers.push(function () { target.removeEventListener(type, fn, opts); });
    }
    function itemById(id) {
      for (var i = 0; i < state.nav.length; i++) if (state.nav[i].id === id) return state.nav[i];
      return null;
    }
    function pinnable(item) { return item.pinnable !== false && !item.action; }

    /* ---- Fijados de la barra inferior ---- */
    function defaultPins() {
      var wanted = cfg.pinned || [];
      var ids = wanted.filter(function (id) { var it = itemById(id); return it && pinnable(it); });
      if (!ids.length) ids = state.nav.filter(pinnable).slice(0, MAX_PINS).map(function (it) { return it.id; });
      return ids.slice(0, MAX_PINS);
    }
    function loadPins() {
      try {
        var raw = JSON.parse(localStorage.getItem(pinKey));
        if (Array.isArray(raw)) {
          var ok = raw.filter(function (id) { var it = itemById(id); return it && pinnable(it); }).slice(0, MAX_PINS);
          if (ok.length) return ok;
        }
      } catch (e) { warn('fijados ilegibles; se usan los predeterminados', e); }
      return defaultPins();
    }
    function savePins() {
      try { localStorage.setItem(pinKey, JSON.stringify(state.pins)); } catch (e) { warn('no se pudieron guardar los fijados', e); }
    }

    /* ---- Estructura estática ---- */
    var header = el('header', 'hs-header', { role: 'banner' });
    var sidebar = el('nav', 'hs-sidebar', { id: 'hs-sidebar' });
    var backdrop = el('div', 'hs-backdrop', { 'aria-hidden': 'true' });
    var bottom = el('nav', 'hs-bottomnav');
    var overlay = el('div', 'hs-sheet-overlay', { 'aria-hidden': 'true' });
    var sheet = el('div', 'hs-sheet', { role: 'dialog', 'aria-modal': 'true', tabindex: '-1' });

    header.innerHTML =
      '<div class="hs-header__left">' +
        '<button type="button" class="hs-toggle" aria-controls="hs-sidebar"></button>' +
        '<button type="button" class="hs-back" hidden></button>' +
        '<div class="hs-brand" role="button" tabindex="0"></div>' +
      '</div>' +
      '<div class="hs-header__right">' +
        '<div class="hs-extras"></div>' +
        '<div class="hs-apps"></div>' +
        '<button type="button" class="hs-theme"></button>' +
        '<div class="hs-lang" role="group"></div>' +
      '</div>';

    var q = function (s) { return header.querySelector(s); };
    var toggleBtn = q('.hs-toggle');
    var backBtn = q('.hs-back');
    var brandEl = q('.hs-brand');
    var extrasEl = q('.hs-extras');
    var appsEl = q('.hs-apps');
    var themeBtn = q('.hs-theme');
    var langEl = q('.hs-lang');

    /* ---- Render por zonas ---- */
    function renderHeaderText() {
      toggleBtn.innerHTML = ICON.menu;
      backBtn.innerHTML = ICON.back;
      backBtn.setAttribute('aria-label', T('back'));
      themeBtn.innerHTML = '<span class="hs-theme__moon">' + ICON.moon + '</span><span class="hs-theme__sun">' + ICON.sun + '</span>';
      langEl.setAttribute('aria-label', T('lang'));
      sidebar.setAttribute('aria-label', T('sidebarNav'));
      bottom.setAttribute('aria-label', T('mainNav'));
      sheet.setAttribute('aria-label', T('moreSections'));
      syncToggleLabel();
      syncThemeLabel();
    }
    function syncToggleLabel() {
      toggleBtn.setAttribute('aria-label', T('toggleSidebar'));
      var expanded = isMobile() ? body.classList.contains('hs-side-open') : !body.classList.contains('hs-collapsed');
      toggleBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    }
    function syncThemeLabel() {
      var dark = currentTheme() === 'dark';
      themeBtn.setAttribute('aria-label', dark ? T('themeToLight') : T('themeToDark'));
      var row = sheet.querySelector('.hs-sheet__theme');
      if (row) {
        row.querySelector('.hs-sheet__theme-icon').innerHTML = dark ? ICON.sun : ICON.moon;
        row.querySelector('.hs-sheet__theme-text').textContent = dark ? T('themeLight') : T('themeDark');
      }
    }
    function renderBrand() {
      if (typeof state.brand === 'string') brandEl.textContent = state.brand;
    }
    function renderLang() {
      var l = cfg.lang;
      if (!l || !l.options || !l.options.length) { langEl.hidden = true; return; }
      langEl.hidden = false;
      langEl.innerHTML = l.options.map(function (o) {
        var active = o.code === state.lang;
        var attrs = ' class="hs-lang__btn' + (active ? ' is-active' : '') + '" lang="' + esc(o.code) + '" data-lang="' + esc(o.code) + '"' +
          (o.title ? ' title="' + esc(o.title) + '"' : '') + (active ? ' aria-current="true"' : '');
        return o.href
          ? '<a href="' + esc(o.href) + '" hreflang="' + esc(o.code) + '"' + attrs + '>' + esc(o.label || o.code.toUpperCase()) + '</a>'
          : '<button type="button"' + attrs + '>' + esc(o.label || o.code.toUpperCase()) + '</button>';
      }).join('');
    }
    function appList() {
      var apps = cfg.apps || APPS;
      return apps.length > 1 ? apps : [];
    }
    function appName(a) { return typeof a.name === 'string' ? a.name : (a.name[state.lang === 'en' ? 'en' : 'es'] || a.name.es); }
    function appHref(a) { return (state.lang === 'en' && a.hrefEn) ? a.hrefEn : a.href; }
    function renderApps() {
      var apps = appList();
      if (!apps.length) { appsEl.hidden = true; return; }
      appsEl.hidden = false;
      appsEl.innerHTML =
        '<button type="button" class="hs-apps__btn" aria-haspopup="true" aria-expanded="false" aria-label="' + esc(T('appsMenu')) + '" title="' + esc(T('appsMenu')) + '">' + ICON.grid + '</button>' +
        '<div class="hs-apps__menu" role="menu" hidden>' +
          apps.map(function (a) {
            var here = a.id === cfg.appId;
            return '<a class="hs-apps__item' + (here ? ' is-current' : '') + '" role="menuitem" href="' + esc(appHref(a)) + '"' + (here ? ' aria-current="true"' : '') + '>' +
              '<span>' + esc(appName(a)) + '</span></a>';
          }).join('') +
        '</div>';
    }

    function itemHtml(item, cls) {
      var label = esc(item.label);
      var inner =
        '<span class="hs-side__icon">' + (item.icon || '') + '</span>' +
        '<span class="hs-side__text-wrap"><span class="hs-side__text">' + label + '</span>' +
        (item.desc ? '<span class="hs-side__desc">' + esc(item.desc) + '</span>' : '') + '</span>';
      var data = ' data-id="' + esc(item.id) + '" title="' + label + '"';
      return item.href
        ? '<a class="' + cls + '" href="' + esc(item.href) + '"' + data + '>' + inner + '</a>'
        : '<button type="button" class="' + cls + '"' + data + '>' + inner + '</button>';
    }
    function renderSidebar() {
      var html = '';
      state.groups.forEach(function (g) {
        var items = state.nav.filter(function (it) { return (it.group || 'general') === g.id; });
        if (!items.length) return;
        html += '<div class="hs-group' + (g.break ? ' hs-group--break' : '') + '">' +
          (g.label ? '<div class="hs-group__label">' + esc(g.label) + '</div>' : '') +
          items.map(function (it) { return itemHtml(it, 'hs-side__item'); }).join('') +
        '</div>';
      });
      if (state.support) {
        html += '<div class="hs-support"><a class="hs-support__link" href="' + esc(state.support.href) + '" target="_blank" rel="noopener noreferrer">' +
          ICON.cup + '<span>' + esc(state.support.label || T('support')) + '</span></a></div>';
      }
      sidebar.innerHTML = html;
      syncActive();
    }
    function renderBottom() {
      var items = state.pins.map(itemById).filter(Boolean);
      bottom.innerHTML = items.map(function (it) {
        return '<button type="button" class="hs-nav__item" data-id="' + esc(it.id) + '" aria-label="' + esc(it.label) + '">' +
          '<span class="hs-nav__indicator"></span><span class="hs-nav__icon">' + (it.icon || '') + '</span>' +
          '<span class="hs-nav__label">' + esc(it.short || it.label) + '</span></button>';
      }).join('') +
        '<button type="button" class="hs-nav__item hs-nav__more" aria-haspopup="dialog" aria-label="' + esc(T('moreSections')) + '">' +
          '<span class="hs-nav__indicator"></span><span class="hs-nav__icon">' + ICON.more + '</span>' +
          '<span class="hs-nav__label">' + esc(T('more')) + '</span></button>';
      syncActive();
    }
    function renderSheet() {
      var canPin = state.pins.length < MAX_PINS;
      var apps = appList().filter(function (a) { return a.id !== cfg.appId; });
      var dark = currentTheme() === 'dark';
      sheet.innerHTML =
        '<div class="hs-sheet__handle"></div>' +
        '<div class="hs-sheet__title">' + esc(T('moreSections')) + '</div>' +
        '<div class="hs-sheet__grid">' +
          state.nav.map(function (it) {
            var pinned = state.pins.indexOf(it.id) !== -1;
            var pin = pinnable(it)
              ? '<button type="button" class="hs-pin' + (pinned ? ' is-pinned' : '') + '" data-pin="' + esc(it.id) + '"' +
                ' aria-pressed="' + pinned + '" aria-label="' + esc((pinned ? T('unpin') : T('pin')) + ': ' + it.label) + '"' +
                (!pinned && !canPin ? ' disabled' : '') + '>' +
                svg('<path d="M12 2L15 8L22 9L17 14L18.5 21L12 17.5L5.5 21L7 14L2 9L9 8L12 2Z"' + (pinned ? ' fill="currentColor"' : '') + '/>') + '</button>'
              : '';
            return '<div class="hs-sheet__cell">' +
              '<button type="button" class="hs-sheet__item" data-id="' + esc(it.id) + '"><span class="hs-sheet__icon">' + (it.icon || '') + '</span>' +
              '<span class="hs-sheet__label">' + esc(it.label) + '</span></button>' + pin + '</div>';
          }).join('') +
        '</div>' +
        '<div class="hs-sheet__divider"></div>' +
        (apps.length
          ? '<div class="hs-sheet__apps"><div class="hs-sheet__sub">' + esc(T('apps')) + '</div>' +
              apps.map(function (a) {
                return '<a class="hs-sheet__app" href="' + esc(appHref(a)) + '"><span>' + esc(appName(a)) + '</span>' + ICON.external + '</a>';
              }).join('') + '</div>'
          : '') +
        '<button type="button" class="hs-sheet__theme"><span class="hs-sheet__theme-icon">' + (dark ? ICON.sun : ICON.moon) + '</span>' +
          '<span class="hs-sheet__theme-text">' + esc(dark ? T('themeLight') : T('themeDark')) + '</span></button>' +
        (state.support
          ? '<a class="hs-sheet__support" href="' + esc(state.support.href) + '" target="_blank" rel="noopener noreferrer">' + ICON.cup + '<span>' + esc(state.support.label || T('support')) + '</span></a>'
          : '');
      syncActive();
    }

    /* ---- Estado activo ---- */
    function syncActive() {
      var id = state.active;
      var it = itemById(id);
      var activeId = it && !it.action ? id : null;
      [sidebar, bottom, sheet].forEach(function (root) {
        root.querySelectorAll('[data-id]').forEach(function (n) {
          var is = activeId !== null && n.getAttribute('data-id') === activeId;
          n.classList.toggle('is-active', is);
          if (is) n.setAttribute('aria-current', 'page'); else n.removeAttribute('aria-current');
        });
      });
      var more = bottom.querySelector('.hs-nav__more');
      if (more) more.classList.toggle('is-active', activeId !== null && state.pins.indexOf(activeId) === -1);
      syncBadges();
    }

    /* Insignias numéricas (p. ej. fármacos en comparación). Se pintan en sitio para no
       perder el foco del teclado al repintar las listas. */
    function syncBadges() {
      [sidebar, bottom, sheet].forEach(function (root) {
        root.querySelectorAll('[data-id]').forEach(function (n) {
          var host = n.querySelector('.hs-side__icon, .hs-nav__icon, .hs-sheet__icon');
          if (!host) return;
          var value = state.badges[n.getAttribute('data-id')];
          var badge = host.querySelector('.hs-badge');
          if (!value) { if (badge) badge.remove(); return; }
          if (!badge) { badge = el('span', 'hs-badge'); host.appendChild(badge); }
          badge.textContent = String(value);
        });
      });
    }

    /* ---- Apertura y cierre ---- */
    function setSide(open) {
      body.classList.toggle('hs-side-open', !!open);
      backdrop.classList.toggle('is-open', !!open);
      syncToggleLabel();
    }
    function openSheet() {
      renderSheet();
      returnFocus = document.activeElement;
      body.classList.add('hs-sheet-open');
      overlay.classList.add('is-open');
      sheet.classList.add('is-open');
      var first = sheet.querySelector('.hs-sheet__item');
      if (first) first.focus({ preventScroll: true }); else sheet.focus();
    }
    function closeSheet(restore) {
      if (!sheet.classList.contains('is-open')) return;
      body.classList.remove('hs-sheet-open');
      overlay.classList.remove('is-open');
      sheet.classList.remove('is-open');
      if (restore !== false && returnFocus && returnFocus.focus) returnFocus.focus({ preventScroll: true });
      returnFocus = null;
    }
    function closeApps() {
      var menu = appsEl.querySelector('.hs-apps__menu');
      var btn = appsEl.querySelector('.hs-apps__btn');
      if (menu) menu.hidden = true;
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }
    function closeAll() { setSide(false); closeSheet(false); closeApps(); }

    function select(id, source, ev) {
      var item = itemById(id);
      if (!item) return;
      if (source !== 'sidebar' || isMobile()) setSide(false);
      closeSheet(false);
      if (!item.action) state.active = id;
      syncActive();
      if (typeof cfg.onSelect === 'function') cfg.onSelect(item, { source: source, event: ev });
    }
    /* Un clic normal en un enlace lo gestiona la app; Ctrl/⌘/botón central siguen al navegador. */
    function isPlainClick(ev) {
      return ev.button === 0 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey;
    }

    /* ---- Eventos ---- */
    on(toggleBtn, 'click', function () {
      if (isMobile()) { setSide(!body.classList.contains('hs-side-open')); return; }
      body.classList.toggle('hs-collapsed');
      syncToggleLabel();
    });
    on(backdrop, 'click', function () { setSide(false); });
    on(backBtn, 'click', function (ev) { if (typeof cfg.onBack === 'function') cfg.onBack(ev); });
    on(brandEl, 'click', function (ev) { if (typeof cfg.onBrand === 'function') cfg.onBrand(ev); });
    on(brandEl, 'keydown', function (ev) {
      if ((ev.key === 'Enter' || ev.key === ' ') && typeof cfg.onBrand === 'function') { ev.preventDefault(); cfg.onBrand(ev); }
    });

    on(sidebar, 'click', function (ev) {
      var n = ev.target.closest('[data-id]');
      if (!n || !sidebar.contains(n)) return;
      if (n.tagName === 'A') {
        if (!isPlainClick(ev) || typeof cfg.onSelect !== 'function') return;
        ev.preventDefault();
      }
      select(n.getAttribute('data-id'), 'sidebar', ev);
    });
    on(bottom, 'click', function (ev) {
      var more = ev.target.closest('.hs-nav__more');
      if (more) { openSheet(); return; }
      var n = ev.target.closest('[data-id]');
      if (n) select(n.getAttribute('data-id'), 'bottom', ev);
    });
    on(overlay, 'click', function () { closeSheet(); });
    on(sheet, 'click', function (ev) {
      var pin = ev.target.closest('[data-pin]');
      if (pin) { togglePin(pin.getAttribute('data-pin')); return; }
      if (ev.target.closest('.hs-sheet__theme')) { toggleTheme(); closeSheet(false); return; }
      var n = ev.target.closest('.hs-sheet__item[data-id]');
      if (n) select(n.getAttribute('data-id'), 'sheet', ev);
    });

    function togglePin(id) {
      var at = state.pins.indexOf(id);
      if (at !== -1) {
        if (state.pins.length <= 1) { if (typeof cfg.notify === 'function') cfg.notify(T('pinMin'), 'error'); return; }
        state.pins.splice(at, 1);
      } else {
        if (state.pins.length >= MAX_PINS) return;
        state.pins.push(id);
      }
      savePins();
      renderBottom();
      renderSheet();
      var again = sheet.querySelector('[data-pin="' + id + '"]');
      if (again) again.focus({ preventScroll: true });
    }

    function toggleTheme() {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      if (cfg.theme && typeof cfg.theme.toggle === 'function') cfg.theme.toggle(next);
      else applyTheme(next);
      syncThemeLabel();
    }
    on(themeBtn, 'click', toggleTheme);

    on(langEl, 'click', function (ev) {
      var b = ev.target.closest('button[data-lang]');
      if (!b || !cfg.lang || typeof cfg.lang.onSelect !== 'function') return;
      cfg.lang.onSelect(b.getAttribute('data-lang'), ev);
    });

    on(appsEl, 'click', function (ev) {
      var btn = ev.target.closest('.hs-apps__btn');
      if (!btn) return;
      var menu = appsEl.querySelector('.hs-apps__menu');
      var open = menu.hidden;
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { var first = menu.querySelector('a'); if (first) first.focus({ preventScroll: true }); }
    });
    on(document, 'click', function (ev) { if (!appsEl.contains(ev.target)) closeApps(); });
    on(document, 'keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      if (sheet.classList.contains('is-open')) { closeSheet(); return; }
      if (!appsEl.querySelector('.hs-apps__menu[hidden]') && appsEl.querySelector('.hs-apps__menu')) {
        closeApps();
        var b = appsEl.querySelector('.hs-apps__btn'); if (b) b.focus({ preventScroll: true });
        return;
      }
      if (isMobile() && body.classList.contains('hs-side-open')) { setSide(false); toggleBtn.focus({ preventScroll: true }); }
    });

    function onViewportChange() {
      // Al cruzar el punto de corte se descartan los estados propios de la otra disposición.
      setSide(false);
      closeSheet(false);
      syncToggleLabel();
    }
    if (mq.addEventListener) mq.addEventListener('change', onViewportChange);
    else if (mq.addListener) mq.addListener(onViewportChange);
    disposers.push(function () {
      if (mq.removeEventListener) mq.removeEventListener('change', onViewportChange);
      else if (mq.removeListener) mq.removeListener(onViewportChange);
    });

    // Cualquier cambio de tema (botón, hoja, ajustes de la app) refresca etiquetas e ícono.
    var themeObserver = new MutationObserver(function () { syncThemeLabel(); });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    disposers.push(function () { themeObserver.disconnect(); });

    /* ---- Montaje en el DOM ---- */
    state.pins = loadPins();
    body.classList.add('hs-shell');
    var anchor = body.firstChild;
    var skip = body.querySelector('.skip-link');
    var before = skip ? skip.nextSibling : anchor;
    [header, sidebar, backdrop].forEach(function (n) { body.insertBefore(n, before); });
    [bottom, overlay, sheet].forEach(function (n) { body.appendChild(n); });

    renderHeaderText();
    renderBrand();
    renderLang();
    renderApps();
    renderSidebar();
    renderBottom();
    syncToggleLabel();

    /* ---- Controlador ---- */
    var api = {
      version: VERSION,
      els: { header: header, brand: brandEl, extras: extrasEl, sidebar: sidebar, bottomnav: bottom, sheet: sheet, back: backBtn },
      setActive: function (id) { state.active = id; syncActive(); },
      setBrand: function (content) {
        if (content instanceof Node) { brandEl.textContent = ''; brandEl.classList.add('hs-brand--rich'); brandEl.appendChild(content); }
        else { state.brand = content; brandEl.classList.remove('hs-brand--rich'); brandEl.textContent = content; }
      },
      setBack: function (visible) { backBtn.hidden = !visible; },
      setBadge: function (id, value) { state.badges[id] = value; syncBadges(); },
      /* Actualiza ítems, grupos, idioma o textos y repinta (cambio de idioma sin recargar). */
      update: function (next) {
        next = next || {};
        if (next.nav) { state.nav = next.nav; state.pins = loadPins(); }
        if (next.groups) state.groups = next.groups;
        if (next.labels) state.labels = next.labels;
        if (next.support !== undefined) state.support = next.support;
        if (next.lang) state.lang = next.lang;
        if (next.brand !== undefined) { state.brand = next.brand; renderBrand(); }
        if (next.langOptions) cfg.lang = { current: state.lang, options: next.langOptions, onSelect: cfg.lang && cfg.lang.onSelect };
        if (next.active !== undefined) state.active = next.active;
        renderHeaderText(); renderLang(); renderApps(); renderSidebar(); renderBottom();
        if (sheet.classList.contains('is-open')) renderSheet();
      },
      closeAll: closeAll,
      openMore: openSheet,
      destroy: function () {
        disposers.forEach(function (d) { d(); });
        [header, sidebar, backdrop, bottom, overlay, sheet].forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
        body.classList.remove('hs-shell', 'hs-collapsed', 'hs-side-open', 'hs-sheet-open');
        if (current === api) current = null;
      }
    };
    current = api;
    return api;
  }

  global.HumanoShell = { version: VERSION, mount: mount, APPS: APPS, applyTheme: applyTheme };
})(window);
