# CLAUDE.md

Guía del proyecto para Claude Code. Mantener conciso y actualizado.

## Qué es

PWA móvil (HTML/CSS/JS **vanilla**, sin framework ni build) para calcular y comparar
hipotecas: fija, variable y mixta, con sistema **francés** de amortización, más utilidades
(¿cuánto me prestan?, cambiar de hipoteca, amortizar o invertir). Sustituye a una CLI antigua
en Go que está en `hipoteca_deprecated/` (solo referencia histórica, no se usa ni se modifica).
Versión actual en `js/changelog.js` (`VERSION`).

## Comandos

- **Servir** (la PWA necesita HTTP; los módulos ES y el service worker no funcionan con `file://`):
  `python3 -m http.server 8000` y abrir `http://localhost:8000`.
- **Tests del motor**: `node tests/run.mjs` (o `npm test`).
- **Tests de extremo a extremo**: `npm run test:e2e` (Chrome headless **aislado**, ver abajo).
  Opcional: `HIPOTECA_V1=/ruta/copia-1.x` añade la migración real desde la 1.x;
  `E2E_CAPTURAS=/ruta` guarda capturas; `CHROME=/ruta` cambia el navegador.

> Existe `package.json` con `"type":"module"` para que Node trate los `js/*.js` como ESM al
> testear. No afecta al navegador (no hay paso de build ni `node_modules`).

## Arquitectura

Todo son módulos ES nativos (`<script type="module">`), sin dependencias externas.

- `index.html` — shell: vistas Calcular, Utilidades (+ subvistas `asequibilidad`, `cambio`,
  `invertir`), Guardadas, Comparar y Ajustes, conmutadas por la barra inferior. El formulario de
  Calcular tiene **opciones activables** (`section.opcion` con interruptor): tipo de entrada,
  Euríbor año a año, hipoteca en curso, compra de vivienda, bonificación, amortización y TAE.
- `css/styles.css` — tema oscuro/claro vía `html[data-tema]`; acento con `--acento`/`--acento-rgb`;
  paleta de gráficos `--serie-1…8` (validada para daltonismo en ambos temas: **no reordenar**).
- **Puros (sin DOM, testeados):**
  - `js/calculos.js` — motor: `calcularHipoteca`, `resolverTramos`, `calcularEscenarios`,
    `calcularBonificacion`, `simularAmortizacionAnticipada`, `deducirCosteProductos`,
    `calcularTAE`, `numeroCuotas`, `tipoAplicado`; fechas y en curso: `sumarMeses`, `mesesEntre`,
    `agruparPorAnosNaturales`, `situacionEnCurso`, `proximaRevision`.
  - `js/finanzas.js` — utilidades: `calcularAsequibilidad`, `compararCambioHipoteca`,
    `compararAmortizarInvertir`, `impuestoAhorro` (`ESCALA_AHORRO`).
  - `js/registro.js` — `validarConfig` (devuelve `{campo, msg}`), `construirResumen`,
    `calcularRegistro` (recalcula una guardada), `impuestosDe`, `sanearRegistro` (importación).
  - `js/impuestos.js` — tablas ITP/IVA/AJD por CCAA + gastos fijos + ahorro necesario.
  - `js/formato.js` — `euro`, `euro0`, `euroCorto`, `pct`, `num`, `esc`, `mesLargo`, `duracion`…
  - `js/graficos.js` — gráficos **SVG inline** (strings) con datos de tooltip en `data-tip`.
  - `js/ui.js` — render de todas las vistas (strings HTML).
- **Con DOM (controladores):**
  - `js/app.js` — **punto de entrada**: estado, navegación (subvistas con `history`), formulario,
    resultados, guardadas, comparador, informe, ajustes, novedades.
  - `js/herramientas.js` — vistas de utilidades (recuerdan lo escrito en `localStorage`).
  - `js/dom.js` — `$`, `leerNum`, `ponerValor`, `marcarError`, `toast`, `abrirModal`,
    `confirmar`, `activarGraficos` (guía + tooltip), `descargarArchivo`.
  - `js/actualizaciones.js` — registro del SW y aviso «Nueva versión · Recargar».
  - `js/tema-inicial.js` — script clásico en `<head>`: aplica tema/acento desde `localStorage`
    antes de pintar.
- `js/euribor.js` — Euríbor 12 meses del BCE (`data-api.ecb.europa.eu`, serie
  `FM.M.U2.EUR.RT.MM.EURIBOR1YD_.HSTA`, **admite CORS**), valor manual, caché e histórico.
- `js/db.js` — IndexedDB persistente: CRUD de hipotecas (`{nombre, banco, notas, config,
  datosVivienda, amort, creada}`), ajustes y exportar/importar JSON.
- `sw.js` — service worker (ver «Actualizaciones»).
- `tests/` — `run.mjs` + `harness.mjs` + `*.test.mjs` (motor, impuestos, finanzas, registro).
- `tests/e2e/` — `run.mjs` (escenarios: primera instalación, aviso de versión, formulario,
  guardadas, comparador, utilidades, historial, informe…) + `cdp.mjs` (cliente DevTools mínimo).

## Modelo de cálculo (decisiones importantes)

- **Tramos**: `resolverTramos(cfg)` devuelve tramos consecutivos; la cuota se **recalcula sobre el
  saldo pendiente** al entrar en cada tramo.
- **Tipo de entrada** (fija y variable): tramo `'inicial'` de `promoMeses` a `promoTin`. Cuota
  inicial = amortizar el **capital total** en el **plazo total** al TIN promocional (verificado:
  249.609 €, 30 años, 6 meses al 3,48 % → 1.118,07 €; resto al 4,48 % → 1.259,80 €).
- **Variable/mixta**: tipo aplicado = `max(0, diferencial + Euríbor)` (suelo 0 %). Por defecto el
  Euríbor es **constante**; con `cfg.euriborAnual` (año 1, 2… del periodo variable) el tramo se
  parte en tramos anuales y el último valor se mantiene. Los escenarios desplazan la trayectoria.
- **TAE**: TIR de los flujos reales, incluyendo comisión de apertura **y prima mensual de los
  gastos vinculados**. `deducirCosteProductos` hace el inverso contra la TAE limpia.
- **Amortización anticipada**: modo `'cuota'` (mantiene plazo) o `'plazo'` (mantiene cuota). En
  modo plazo se lleva el último mes vigente (`mesFin`): al cambiar de tramo la cuota se recalcula
  sobre el plazo **ya acortado**.
- **Hipoteca en curso** (`cfg.fechaFirma` 'AAAA-MM'): la cuota k vence k meses después de la
  firma. `proximaRevision` usa el último Euríbor (`estado.euribor`) y `cfg.revisionMeses` (6/12).
- **Impuestos**: ITP en segunda mano; IVA (IGIC en Canarias) **+ AJD** solo en obra nueva. El AJD
  de la escritura de hipoteca lo paga el banco (desde nov-2018), no se suma. Decisión del usuario
  (dic-2026): corregir el AJD y el IGIC de Canarias (7 %), pero **no tocar el resto de tablas**
  sin pedírselo.
- **Utilidades**: modelan préstamos a tipo constante. Amortizar vs invertir compara a igualdad de
  dinero mensual (cuota original + aportación) e IRPF del ahorro al final sobre la ganancia.
- **Comparador / Guardadas**: se recalculan siempre con `calcularRegistro` (no hay resumen
  guardado). Si hay TAE del banco, coste y TAE usan el mayor entre vinculados declarados y
  estimados. Ganador = menor `importeFinal`.
- Invariantes (tests): Σ amortizaciones = capital; pendiente final = 0; Σ cuotas = importe total.

## Actualizaciones (patrón de ../Inversion)

- `sw.js` precarga el `APP_SHELL` con `cache: 'reload'` y `addAll` (**atómico**: si falta un
  archivo, la versión nueva no se instala). No hace `skipWaiting` automático: espera al aviso.
- Sirve los archivos propios **solo desde la caché de su versión** (nunca revalida en 2º plano).
- `actualizaciones.js` muestra el aviso cuando hay un SW en espera; «Recargar» guarda el formulario
  en `sessionStorage`, envía `{tipo:'activar'}` y recarga en `controllerchange`. El SW responde a
  `{tipo:'version'}` con su versión. Tras recargar, `app.js` muestra las novedades nuevas.
- Migración: si existen cachés `hipoteca-v1.*`, el SW nuevo se activa sin esperar (la 1.x no
  sabía mostrar el aviso).

## Convenciones

- Todo en **español** (UI, comentarios, nombres). Dinero en €, tipos en % anual.
- Sin dependencias ni build. Cualquier librería debe ir **inline** (CSP/offline).
- `ui.js`/`graficos.js` devuelven strings; el DOM solo se toca desde los controladores.
- Escapar texto de usuario con `esc()`; los tooltips de gráficos se pintan con `textContent`.
- **Inputs `type="number"`**: asignar `.value` con **punto** decimal (`ponerValor` usa `String`).
- Gráficos: líneas de 2 px, área ~12 %, columnas ≤ 24 px, una serie → `--acento`; varias →
  `--serie-N` en orden fijo por entidad + leyenda; un solo eje Y; etiquetas de eje cortas.

## Publicar una versión nueva

1. Añadir entrada en `js/changelog.js` (arriba) y subir `VERSION`.
2. Actualizar `CHANGELOG.md`.
3. Subir `VERSION` en `sw.js` (la caché se llama `hipoteca-v<VERSION>`) y añadir al
   `APP_SHELL` cualquier archivo nuevo (comprobar que todas las rutas existen).
4. Subir `version` en `package.json`.

## Entorno de verificación (esta máquina, darwin)

- **No hay `curl` ni `timeout`**: usar `python3 -m http.server` + `urllib`; esperar con
  `python3 -c "import time; time.sleep(N)"`.
- **Chrome**: nunca `pkill -f "Google Chrome"` (cierra el navegador real del usuario). El usuario
  autorizó (dic-2026) un headless **aislado**: perfil temporal propio y cerrarlo solo por su PID.
  `npm run test:e2e` ya lo hace así (proceso hijo, `--disable-crash-reporter`, limpia al acabar).
- **Capturas sin navegador**: generar HTML estático con el render real (`ui.js` en Node) + el CSS y
  rasterizarlo con Quick Look: `qlmanage -t -s 2400 -o . pagina.html` (WebKit; sin JS y ventana
  ~800 px; desactivar animaciones, que salen en opacidad 0).
- Iconos: `qlmanage -t -s 512 -o . icon.svg` y `sips -z H W`.
