# Shell compartido (`public/shared/humano-{shell,palette}.{js,css}`)

Fuente de verdad del header, la barra lateral, la barra inferior, la hoja "Más" y el selector de apps.
`antidepresivos` mantiene una copia idéntica en `public/shared/` (comparar con `cmp` o `sha256sum`).

## Estado
- antidepresivos: usa el módulo (commit en la rama `claude/loving-gates-m4eqn2`).
- antipsicoticos-v3: **todavía no** lo usa. Conserva su shell propio (`sidebar-nav.js`, `app.js`, `styles.css`),
  visualmente equivalente. La migración queda pendiente (ver abajo). Por eso los archivos nuevos
  no están en `CORE_ASSETS` de `sw.js`: al migrar, agregarlos y subir `CACHE_NAME`.

## Contrato
`HumanoShell.mount({ appId, brand, nav[], groups[], pinned, pinKey, active, onSelect, onBrand, onBack,
lang{current,options[],onSelect}, theme{toggle}, support{href,label}, apps, labels })` devuelve
`{ setActive, setBrand, setBack, setBadge, update, closeAll, openMore, destroy, els }`.
Prefijo de clases `hs-`; sólo consume tokens de `humano-tokens.css`. El contenedor principal lleva `.hs-content`.
`--hs-header-end-gap` reserva espacio a la derecha del header (p. ej. el botón de búsqueda: 48px).

## Migración pendiente de antipsicoticos-v3
1. Cargar el CSS/JS en `index.html` y `en/index.html`; `#main-content` recibe `hs-content`.
2. Construir `nav`/`groups` desde `getAllNavViews()` y `SIDEBAR_TRANSLATIONS` (grupo `calculos` con `break: true`).
3. Retirar `sidebar-nav.js`, el código de bottom-nav/hoja en `app.js` y las reglas de shell en `styles.css`/`humano.css`.
4. Actualizar tests (`modals`, `blacklist`, `css-vars`, `e2e/critical-paths`), `sw.js` y verificar claro/oscuro, 1280 y 390 px.

## Paleta Ctrl+K (`humano-palette.{js,css}`, prefijo `hp-`)
`HumanoPalette.mount({ items: () => [...], onSelect, labels, trigger })`. La app entrega los ítems
(`{ id, label, desc, group, icon, searchExtra, onlyOnSearch }`) y decide qué hacer al elegirlos; la paleta
sólo busca (sin acentos, por palabras; subsecuencia únicamente si nada coincide), navega con flechas y
cierra con Esc. Los ítems con `onlyOnSearch` (p. ej. fármacos) no aparecen con la consulta vacía.
El botón de lupa es fijo arriba a la derecha; el header reserva su espacio con `--hs-header-end-gap: 48px`.
Hoy la usa antidepresivos; antipsicoticos-v3 conserva su paleta propia (`app.js`, `.cmd-palette*`), con el mismo aspecto.

## Candado de sincronía
`public/shared/humano-shared.sha256` guarda el SHA-256 de los cinco archivos compartidos (shell js/css,
paleta js/css y `humano-tokens.css`) y es idéntico en ambos repos.

```bash
npm run shell:check    # verifica hashes y que cada var(--x) del CSS compartido exista
npm run shell:update   # tras un cambio intencional: ejecutar en los DOS repos
```

Se ejecuta también como prueba (`__tests__/design/shared-shell.test.js`, `tests/sharedShell.test.js`).
Flujo para cambiar algo compartido: editar en antipsicoticos-v3, copiar a antidepresivos, `shell:update` en ambos.
Límite: el lock sólo prueba que cada repo coincide consigo mismo; que los dos locks sean el mismo archivo
se comprueba con `cmp` entre repos (o en CI cuando se unan en un monorepo).
