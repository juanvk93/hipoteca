# Changelog

Todas las versiones notables de la **Calculadora de Hipoteca** se documentan aquí.
El formato sigue, de forma aproximada, [Keep a Changelog](https://keepachangelog.com/es-ES/).

## [2.1.0] — 2026-12-17

### Añadido

- **Euríbor real en las revisiones pasadas** (hipoteca en curso, variable o mixta): serie mensual
  completa del BCE (desde 1999, en caché), mes de referencia configurable (1, 2 o 3 meses antes de
  la revisión) y TIN de la carta del banco para corregir cualquier revisión. Si el Euríbor de la
  próxima revisión ya está publicado, se usa ese en vez del último.
- **Varias amortizaciones anticipadas**, cada una con importe, periodicidad (única, mensual o
  anual), fecha o mes, comisión y modo propio (reducir plazo o cuota).
- **Impuestos revisados (diciembre de 2026)** con el texto consolidado de cada comunidad (BOE,
  boletines autonómicos y normas forales): tipos reducidos por edad, familia numerosa,
  monoparental, discapacidad, vivienda protegida y zona rural (con límites de precio), escalas
  progresivas o de tipo único, bonificaciones, IGIC reducido en Canarias, IPSI en Ceuta y Melilla,
  País Vasco por territorio (Álava, Bizkaia, Gipuzkoa), IVA del 4 % en vivienda protegida y aviso de
  los cambios previstos para 2027. Lo que la app no puede comprobar (renta, superficie, primera
  vivienda…) se muestra como requisito.
- **Tasación** en los gastos de compra (350 € por defecto, editable).
- **Comparador en euros de hoy**: valor actual de cuotas, productos y comisión con la inflación
  elegida (2 % por defecto); se puede decidir la más barata por ese criterio o por el total pagado.
- **Buscar y filtrar en Guardadas** (nombre, banco, notas, tipo, en curso).
- **Notas editables** de una guardada desde el aviso «Editando…» (botón Notas), sin recalcular.

### Interno

- Pruebas E2E de Euríbor real, aportaciones, impuestos y filtros; más de 350 comprobaciones del motor.

## [2.0.0] — 2026-12-14

### Añadido

- **Pestaña Utilidades** con tres herramientas:
  - **¿Cuánto me prestan?**: cuota máxima (ratio de endeudamiento), hipoteca máxima por ingresos
    y precio máximo de vivienda según los ahorros (entrada + impuestos y gastos de la CCAA), con
    qué te limita (ingresos o ahorros), aviso por edad y evaluación de una vivienda concreta.
  - **Cambiar de hipoteca** (subrogación / cambio de banco): coste restante actual frente a la
    oferta, costes del cambio, ahorro total, meses para recuperarlos y gráfico del ahorro acumulado.
  - **Amortizar o invertir**: compara a igualdad de dinero mensual, con el IRPF del ahorro
    (escala 2025 de territorio común) y la rentabilidad a partir de la que compensa invertir.
  - Pueden rellenarse con una hipoteca guardada (con su situación de hoy si tiene fecha de firma).
- **Hipoteca en curso**: con la fecha de firma, capital pendiente hoy, cuotas pagadas, intereses
  pagados y restantes, fecha de fin, cuadro con fechas reales (y agrupado por años naturales) y
  **cuota estimada en la próxima revisión** del Euríbor (anual o semestral) con el último valor.
- **Euríbor año a año** en variable y mixta: trayectoria propia en vez de suponerlo constante; la
  cuota se revisa cada año y el último valor se mantiene. Los escenarios desplazan la trayectoria.
- **Gráficos interactivos** (toca o pasa el ratón para ver los valores): qué pagas cada año
  (capital/intereses), evolución de la cuota, cuota según el Euríbor, capital pendiente con y sin
  aportaciones y marca de «hoy», histórico del Euríbor y, en el comparador, coste total y cuota por
  año de cada hipoteca. Paleta validada para daltonismo en tema claro y oscuro.
- **Informe imprimible / PDF** del cálculo (impresión del navegador, sin librerías).
- **Guardadas**: banco y notas, duplicar, ordenar (recientes, coste, cuota, TAE, nombre), progreso
  de las hipotecas en curso, borrado con confirmación propia y «Guardar como hipoteca nueva».
- **Aviso de nueva versión** («Nueva versión vX disponible · Recargar»), como en Inversion: el
  service worker nuevo espera a que pulses Recargar; el formulario a medio rellenar se conserva y
  tras actualizar se muestran las novedades.
- Tema **Sistema** (sigue al del dispositivo) y sin parpadeo del tema al abrir.

### Cambiado

- **Diseño renovado**: formulario por bloques con opciones activables, tarjeta principal destacada,
  cifras tabulares, barra de navegación flotante, modales como hoja inferior en móvil y avisos de
  campos con error.
- El **comparador y Guardadas se recalculan siempre** con el motor actual (ya no usan un resumen
  congelado al guardar).
- El CSV del cuadro incluye la fecha (con fecha de firma) y la aportación extra.
- Imprimir con Ctrl+P desde Calcular saca el informe; desde otras vistas, la vista tal cual.
- Al recargar (o al actualizar la versión) se vuelve a la misma vista y se conserva lo escrito
  en Calcular y en las utilidades.

### Interno

- Batería de **pruebas de extremo a extremo** (`npm run test:e2e`) en un Chrome headless aislado:
  primera instalación, migración desde la 1.x, aviso de versión, formulario, guardadas,
  comparador, utilidades, historial e informe. Pruebas del motor ampliadas a 221 comprobaciones.

### Corregido

- Abrir una guardada cuya configuración no es válida dejaba en pantalla los resultados de la
  anterior (y «Actualizar» podía guardarlos con el nombre de la otra). Ahora se retiran.
- El aviso de versión nueva no recargaba si la app se había instalado en esa misma sesión, y
  las demás pestañas recargaban sin conservar lo escrito.

- Amortización anticipada en modo **reducir plazo** con mixta o tipo de entrada: al cambiar de
  tramo la cuota se recalculaba sobre el plazo original y se perdía la reducción (0 meses
  ahorrados). Ahora se usa el plazo ya acortado.
- Un **TIN, diferencial o Euríbor vacío** se calculaba como 0 % sin avisar.
- El **Euríbor del formulario** se quedaba con el valor de la caché aunque llegase uno nuevo del BCE.
- **AJD**: ya no se suma en la compra de segunda mano (tributa solo por ITP; el AJD de la
  compraventa solo aplica a obra nueva y el de la escritura de hipoteca lo paga el banco).
- **IGIC** de la vivienda nueva en Canarias: 7 % (tipo general vigente) en vez de 6,5 %.
- Con Euríbor negativo el **tipo aplicado** ya no baja de 0 % (no hay intereses negativos).
- Al **actualizar** una guardada se proponía un nombre genérico y se renombraba sin querer.
- Al quitar la última hipoteca del comparador se volvían a seleccionar dos solas.
- Importar un JSON ya **valida y sanea** cada hipoteca (antes se insertaban campos sin escapar).
- «6.4 años» con punto decimal en la amortización anticipada.
- El **service worker** podía mezclar archivos de dos versiones (revalidaba en segundo plano dentro
  de la caché vieja) y activaba versiones con la caché incompleta.

## [1.3.0] — 2026-06-30

### Añadido

- **Comparador mejorado**:
  - Tarjeta de **veredicto** con la opción más barata por coste total y cuánto ahorra frente a
    la siguiente; se **resalta la columna** de esa hipoteca.
  - **Diferencias (+importe)** en intereses, coste total y ahorro necesario respecto a la mejor.
  - Nuevas filas: **cuota** (con rango por tramos), **comisión de apertura** y **gastos
    vinculados**.
  - Gráfico de **coste total** (capital + intereses + comisión y productos) con el ganador
    destacado.
  - Tiene en cuenta el **TAE del banco**: cuando se ha indicado, el coste total y la TAE de esa
    hipoteca reflejan los gastos vinculados estimados a partir de él (se usa el mayor entre los
    declarados y los estimados, sin duplicar).
- **Valores por defecto** en Ajustes (cantidad a solicitar, precio de la vivienda, comunidad
  autónoma, obra nueva y vivienda habitual) que se rellenan al iniciar la app y al pulsar «Nuevo».

### Cambiado

- **6 colores de acento nuevos** en Ajustes (14 en total).
- Mejor separación visual en la sección del Euríbor de Ajustes.

## [1.2.3] — 2026-06-30

### Corregido

- La **TAE** calculada no incluía los **gastos vinculados** (solo la comisión de apertura), por
  lo que al añadir el coste de los productos la TAE no variaba. Ahora la TAE incorpora la prima
  mensual de los productos, de modo que coincide con la del banco al introducir su coste. La
  deducción del coste desde el TAE se compara siempre contra la TAE limpia (TIN + comisión).

## [1.2.2] — 2026-06-29

### Añadido

- **Coste de productos desde el TAE**: dado el TAE que anuncia el banco y tu TIN, la app estima
  el coste anual de los productos vinculados (seguros, etc.) que explica la diferencia entre
  ambos. La cuota se sigue calculando con el TIN; el TAE solo sirve para revelar ese coste oculto.
  Incluye un botón para aplicar ese coste a «Gastos vinculados» y recalcular automáticamente.

## [1.2.1] — 2026-06-29

### Corregido

- Al abrir una hipoteca guardada (o al prerrellenar el Euríbor), los campos con decimales
  (TIN, comisión de apertura, Euríbor) quedaban vacíos: los `<input type="number">` exigen punto
  como separador decimal en su `.value` y se les estaba asignando con coma.

## [1.2.0] — 2026-06-28

### Añadido

- **Bonificación (¿compensa?)**: compara el coste total contratando los productos vinculados
  (TIN reducido) frente a no contratarlos (TIN + incremento) y muestra el veredicto y el ahorro.
- **Amortización anticipada**: simula aportaciones extra (única, mensual o anual) eligiendo
  *reducir cuota* o *reducir plazo*, con comisión de amortización, y calcula el ahorro de
  intereses y el tiempo ganado. Compatible con tramos (tipo de entrada y mixta).
- **Cuadro de amortización mensual** completo (además del resumen anual) y **exportable a CSV**.
- **Gráficos** (SVG, sin dependencias): evolución del capital pendiente en los resultados y
  comparativa de coste (capital + intereses) en el comparador.
- **Histórico del Euríbor** de los últimos meses desde el BCE, en Ajustes.
- **Exportar / importar** hipotecas en un archivo JSON (copia de seguridad y traspaso entre
  dispositivos).

### Interno

- Batería de tests del motor en `tests/` (ejecutable con `npm test` o `node tests/run.mjs`).

## [1.1.0] — 2026-06-28

### Añadido

- **Tramo inicial con TIN especial (tipo de entrada)**:
  - En hipoteca **fija**, TIN reducido durante los primeros meses (p. ej. 6 meses al 3,48 % y el
    resto al 4,48 %).
  - En hipoteca **variable**, el habitual **primer periodo a tipo fijo** antes de pasar a
    Euríbor + diferencial.
  - Los resultados muestran la cuota de los primeros meses y la del resto del plazo; la cuota del
    resto se **recalcula sobre el saldo pendiente** al acabar la promoción, y la TAE refleja los
    flujos reales.

## [1.0.0] — 2026-06-28

### Primera versión

- Cálculo de hipoteca **fija**, **variable** y **mixta** con el sistema francés de amortización.
- Resultados: cuota mensual, intereses totales, total a pagar, coste total y **TAE estimada**
  (calculada por valor presente, incluyendo la comisión de apertura).
- **Cuadro de amortización** con resumen anual.
- **Escenarios de Euríbor** (subidas y bajadas) para hipotecas variables y mixtas.
- **Impuestos y gastos de compra por comunidad autónoma** (ITP/IVA/AJD, notaría, registro y
  gestoría) y cálculo del **ahorro necesario** para la entrada.
- Euríbor a 12 meses **automático desde el BCE** (API del European Central Bank Data Portal)
  o **introducido a mano** en ajustes.
- **Guardado** de hipotecas y **comparador** lado a lado, con resaltado del mejor valor.
- **Tema oscuro y claro** y **color de acento** configurable.
- **PWA**: instalable, funciona sin conexión (service worker) y guarda los datos de forma
  persistente en IndexedDB.

### Notas técnicas

- Las hipotecas variables/mixtas asumen el Euríbor **constante** durante toda la vida del
  préstamo para el cálculo base; los escenarios muestran el efecto de su variación.
- Los porcentajes de impuestos por CCAA y la TAE son **estimaciones orientativas**; consulta
  siempre las condiciones oficiales de la entidad.
