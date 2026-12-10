/* ============================================================
   humano-palette.js  v1.0.0
   Paleta de búsqueda rápida (Ctrl+K / Cmd+K) del sistema "humano".
   Fuente de verdad: antipsicoticos-v3/public/shared/. Las demás apps llevan una copia
   idéntica; scripts/check-shell.mjs falla si difieren (docs/SHELL_COMPARTIDO.md).

   Sin dependencias ni conocimiento de rutas o datos: la app entrega los ítems y decide qué
   hacer al elegirlos. Texto de ítems y etiquetas se escapa aquí; sólo `icon` es HTML de
   confianza (constantes SVG de la app).

   Uso:
     const palette = HumanoPalette.mount({
       items: () => [{ id, label, desc, group, icon, searchExtra, onlyOnSearch }],
       onSelect: (item) => {},
       labels: { placeholder, aria, navigate, open, close, empty, trigger },
       trigger: true,            // botón de lupa fijo arriba a la derecha
     });
     palette.open(); palette.close(); palette.toggle();
     palette.update({ labels, items }); palette.destroy();
   ============================================================ */
(function (global) {
  "use strict";

  var VERSION = "1.0.0";
  var MAX_RESULTS = 60;

  var ICON_SEARCH =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>';

  var DEFAULT_LABELS = {
    placeholder: "Buscar…",
    aria: "Navegación rápida",
    navigate: "navegar",
    open: "abrir",
    close: "cerrar",
    empty: "Sin resultados",
    trigger: "Búsqueda rápida (Ctrl+K)",
  };

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* Minúsculas sin acentos: "Fluoxetína" y "fluoxetina" coinciden. */
  function norm(value) {
    return String(value == null ? "" : value)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .trim();
  }

  /* Todas las palabras de la consulta deben aparecer en el texto. */
  function containsAll(words, haystack) {
    return words.every(function (w) { return haystack.indexOf(w) !== -1; });
  }

  /* Subsecuencia sobre el texto corto: "swtch" encuentra "Switching". Sólo se usa si nada
     coincide por palabras, para que no desplace a los resultados exactos. */
  function isSubsequence(q, text) {
    var i = 0;
    for (var k = 0; k < text.length && i < q.length; k++) {
      if (text.charAt(k) === q.charAt(i)) i++;
    }
    return q.length >= 4 && i === q.length;
  }

  function mount(cfg) {
    cfg = cfg || {};
    if (typeof cfg.items !== "function") throw new Error("HumanoPalette.mount: 'items' debe ser una función");
    if (typeof cfg.onSelect !== "function") throw new Error("HumanoPalette.mount: 'onSelect' es obligatorio");
    if (document.getElementById("hp-overlay")) throw new Error("HumanoPalette ya está montada");

    var labels = Object.assign({}, DEFAULT_LABELS, cfg.labels || {});
    var getItems = cfg.items;
    var onSelect = cfg.onSelect;
    var active = 0;
    var shown = [];
    var returnFocus = null;

    var overlay = document.createElement("div");
    overlay.id = "hp-overlay";
    overlay.className = "hp-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-hidden", "true");
    overlay.inert = true;
    document.body.appendChild(overlay);

    var trigger = null;
    if (cfg.trigger !== false) {
      trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "hp-trigger";
      trigger.id = "hp-trigger";
      trigger.innerHTML = ICON_SEARCH;
      trigger.addEventListener("click", function () { open(); });
      document.body.appendChild(trigger);
    }

    function paintShell() {
      overlay.setAttribute("aria-label", labels.aria);
      overlay.innerHTML =
        '<div class="hp-panel" id="hp-panel">' +
          '<div class="hp-header">' +
            '<span class="hp-header__icon">' + ICON_SEARCH + '</span>' +
            '<input type="text" class="hp-input" id="hp-input" autocomplete="off" spellcheck="false"' +
              ' role="combobox" aria-expanded="true" aria-controls="hp-results"' +
              ' placeholder="' + esc(labels.placeholder) + '" aria-label="' + esc(labels.placeholder) + '">' +
            '<kbd class="hp-esc">Esc</kbd>' +
          '</div>' +
          '<div class="hp-results" id="hp-results" role="listbox"></div>' +
          '<div class="hp-footer">' +
            '<span><kbd>↑↓</kbd> ' + esc(labels.navigate) + '</span>' +
            '<span><kbd>↵</kbd> ' + esc(labels.open) + '</span>' +
            '<span><kbd>Esc</kbd> ' + esc(labels.close) + '</span>' +
            '<span class="hp-footer__shortcut"><kbd>Ctrl</kbd>+<kbd>K</kbd></span>' +
          '</div>' +
        '</div>';
      if (trigger) {
        trigger.setAttribute("aria-label", labels.trigger);
        trigger.setAttribute("title", labels.trigger);
      }
      var input = overlay.querySelector("#hp-input");
      input.addEventListener("input", function () { active = 0; render(input.value); });
      input.addEventListener("keydown", onInputKey);
      overlay.querySelector(".hp-esc").addEventListener("click", close);
    }

    function filter(query) {
      var all = getItems() || [];
      var q = norm(query);
      if (!q) return all.filter(function (it) { return !it.onlyOnSearch; }).slice(0, MAX_RESULTS);
      var words = q.split(/\s+/).filter(Boolean);
      var exact = [];
      var fuzzy = [];
      for (var i = 0; i < all.length; i++) {
        var it = all[i];
        var label = norm(it.label);
        var hay = label + " " + norm(it.desc) + " " + norm(it.group) + " " + norm(it.searchExtra);
        if (containsAll(words, hay)) {
          // Rango: etiqueta que empieza por la consulta, luego etiqueta que la contiene, luego el resto.
          var rank = label.indexOf(q) === 0 ? 0 : (containsAll(words, label) ? 1 : 2);
          exact.push({ it: it, rank: rank, pos: i });
        } else if (words.length === 1 && isSubsequence(q, label)) {
          fuzzy.push({ it: it, rank: 3, pos: i });
        }
      }
      var pool = exact.length ? exact : fuzzy;
      pool.sort(function (x, y) { return x.rank - y.rank || x.pos - y.pos; });
      return pool.slice(0, MAX_RESULTS).map(function (r) { return r.it; });
    }

    function render(query) {
      var results = overlay.querySelector("#hp-results");
      shown = filter(query);
      if (shown.length === 0) {
        results.innerHTML = '<div class="hp-empty">' + esc(labels.empty) + "</div>";
        return;
      }
      var html = "";
      var lastGroup = null;
      for (var i = 0; i < shown.length; i++) {
        var it = shown[i];
        if (!norm(query) && it.group && it.group !== lastGroup) {
          html += '<div class="hp-group">' + esc(it.group) + "</div>";
        }
        lastGroup = it.group;
        html +=
          '<div class="hp-item' + (i === active ? " is-active" : "") + '" role="option" id="hp-opt-' + i +
          '" data-idx="' + i + '" aria-selected="' + (i === active) + '">' +
            '<span class="hp-item__icon">' + (it.icon || "") + "</span>" +
            '<span class="hp-item__body">' +
              '<span class="hp-item__label">' + esc(it.label) + "</span>" +
              (it.desc ? '<span class="hp-item__desc">' + esc(it.desc) + "</span>" : "") +
            "</span>" +
          "</div>";
      }
      results.innerHTML = html;
    }

    function paintActive() {
      var nodes = overlay.querySelectorAll(".hp-item");
      for (var i = 0; i < nodes.length; i++) {
        var on = i === active;
        nodes[i].classList.toggle("is-active", on);
        nodes[i].setAttribute("aria-selected", String(on));
        if (on) {
          nodes[i].scrollIntoView({ block: "nearest" });
          overlay.querySelector("#hp-input").setAttribute("aria-activedescendant", nodes[i].id);
        }
      }
    }

    function choose(index) {
      var it = shown[index];
      if (!it) return;
      close();
      onSelect(it);
    }

    function onInputKey(e) {
      if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(active + 1, shown.length - 1); paintActive(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(active - 1, 0); paintActive(); }
      else if (e.key === "Enter") { e.preventDefault(); choose(active); }
    }

    function isOpen() { return overlay.classList.contains("is-open"); }

    function open() {
      if (isOpen()) return;
      returnFocus = document.activeElement;
      overlay.inert = false;
      overlay.setAttribute("aria-hidden", "false");
      overlay.classList.add("is-open");
      document.body.classList.add("hp-open");
      var input = overlay.querySelector("#hp-input");
      input.value = "";
      active = 0;
      render("");
      requestAnimationFrame(function () { input.focus(); });
    }

    function close() {
      if (!isOpen()) return;
      overlay.classList.remove("is-open");
      overlay.setAttribute("aria-hidden", "true");
      overlay.inert = true;
      document.body.classList.remove("hp-open");
      if (returnFocus && typeof returnFocus.focus === "function" && document.contains(returnFocus)) {
        returnFocus.focus();
      }
      returnFocus = null;
    }

    function toggle() { if (isOpen()) close(); else open(); }

    function onDocKey(e) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        toggle();
      } else if (e.key === "Escape" && isOpen()) {
        e.preventDefault();
        e.stopPropagation(); // la paleta se cierra primero; no cierra además la hoja o la barra lateral
        close();
      }
    }

    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) { close(); return; }
      var row = e.target.closest ? e.target.closest(".hp-item") : null;
      if (row) choose(parseInt(row.getAttribute("data-idx"), 10));
    });
    overlay.addEventListener("mousemove", function (e) {
      var row = e.target.closest ? e.target.closest(".hp-item") : null;
      if (!row) return;
      var idx = parseInt(row.getAttribute("data-idx"), 10);
      if (idx !== active) { active = idx; paintActive(); }
    });
    document.addEventListener("keydown", onDocKey, true);

    paintShell();

    return {
      version: VERSION,
      open: open,
      close: close,
      toggle: toggle,
      isOpen: isOpen,
      update: function (next) {
        next = next || {};
        if (next.labels) labels = Object.assign({}, labels, next.labels);
        if (typeof next.items === "function") getItems = next.items;
        var wasOpen = isOpen();
        paintShell();
        if (wasOpen) render("");
      },
      destroy: function () {
        document.removeEventListener("keydown", onDocKey, true);
        if (isOpen()) close();
        overlay.remove();
        if (trigger) trigger.remove();
      },
    };
  }

  global.HumanoPalette = { version: VERSION, mount: mount };
})(window);
