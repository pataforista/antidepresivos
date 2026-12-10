# Convención de rutas e idioma

Decisión D1/D1.1 de `PLAN_UNIFICACION_ESTETICA.md`: un solo origen con una ruta por app; cada app sigue siendo
un proyecto independiente construido con su ruta base. Este documento fija cómo se escriben las URL dentro de
cada app. Es idéntico en `antipsicoticos-v3` y `antidepresivos`.

## Forma de la URL

| | Español | Inglés |
|---|---|---|
| Hoy (dominios propios) | `https://<dominio>/<ruta>` | `https://<dominio>/en/<ruta>` |
| Origen único (D1) | `drcelada.com/<app>/<ruta>` | `drcelada.com/<app>/en/<ruta>` |

- `<app>` es `antipsicoticos`, `antidepresivos` o `examen-mental`.
- El español no lleva prefijo. El inglés lleva `/en/` justo después de la base.
- `<html lang>` siempre coincide con la URL.
- Ejemplos: `/antidepresivos/farmaco/ADP_SSRI_01`, `/antidepresivos/en/switching`, `/antipsicoticos/en/`.

## Cómo la cumple cada app

| | `antidepresivos` | `antipsicoticos-v3` |
|---|---|---|
| Enrutado interno | History API (`/switching`, `/farmaco/:id`) | Hash (`#/switching`) dentro de cada página |
| Idioma | Prefijo `/en/` en la misma SPA; el cambio reemplaza la URL | Dos páginas: `index.html` y `en/index.html` (+ `hreflang`) |
| Base | `base` de Vite (`--base=/antidepresivos/`); el código la lee de `import.meta.env.BASE_URL` | Rutas relativas: funciona bajo cualquier prefijo sin cambios |
| Estado | Cumple; verificado con base `/` y `/antidepresivos/` | Cumple en la forma de la URL (`/` y `/en/`); no he probado el sitio bajo un prefijo |

Que el enrutado interno sea distinto (History API frente a hash) no rompe la convención: lo que ve el exterior
es `<base>/` y `<base>/en/`. Unificarlo sería una decisión aparte, porque el enrutado por hash de antipsicoticos
no necesita reescrituras del servidor.

## Reglas de idioma al abrir una URL (antidepresivos)

1. URL con `/en/`: inglés, y se guarda como preferencia.
2. URL profunda sin prefijo (`/guias`, `/farmaco/x`): español. Un enlace compartido abre igual para todos.
3. Raíz sin prefijo (`/`): la preferencia guardada y, si no hay, el idioma del navegador; si resulta inglés,
   la URL pasa a `/en/`.
4. Cambiar de idioma desde la interfaz reemplaza la URL (no apila historial): "atrás" sale a la página anterior.
5. Atrás/adelante entre una URL `/en/...` y otra sin prefijo cambia el idioma con la URL.

## Piezas de código (antidepresivos)

- `src/core/urlConvention.js`: funciones puras (`stripBase`, `withBase`, `splitLocale`, `withLocale`); con pruebas en `tests/urlConvention.test.js`.
- `src/core/router.js`: lee y escribe la URL con base e idioma.
- `src/core/links.js`: los enlaces internos se escriben como rutas de la app (`/farmaco/x`) y se reescriben a URL reales
  (con base y `/en`), de modo que abrir en pestaña nueva y copiar el enlace funcionan.
- `index.html` usa `<base href="%BASE_URL%">`; `manifest.webmanifest` usa rutas relativas; el service worker se registra en `BASE_URL`.

## Pendiente para el despliegue bajo un origen único

- Un Worker en `drcelada.com` que reenvíe cada prefijo a su proyecto de Pages (D1.1) y los 301 desde los dominios actuales.
- Compilar antidepresivos con `--base=/antidepresivos/` en ese despliegue.
- Encabezados `Content-Security-Policy` (en `public/_headers`) con `img-src` actualizado al nuevo origen.
- `canonical` y `hreflang` por URL: hoy `index.html` lleva un canonical fijo; para SEO bilingüe habría que generarlos por ruta.
