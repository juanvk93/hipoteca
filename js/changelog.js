// ============================================================================
//  changelog.js · Versión de la app e historial de cambios
// ----------------------------------------------------------------------------
//  Al publicar una versión: añade una entrada arriba, actualiza VERSION y sube
//  la versión de caché del service worker (CACHE en sw.js) para forzar la
//  actualización de los recursos en los dispositivos.
// ============================================================================

export const VERSION = '2.1.0';

export const CAMBIOS = [
  {
    version: '2.1.0',
    fecha: '2026-12-17',
    titulo: 'Euríbor real, varias amortizaciones e impuestos revisados',
    cambios: [
      'Hipoteca en curso con el Euríbor real: cada revisión ya pasada usa la media mensual publicada por el BCE (desde 1999) del mes de referencia de tu escritura, y puedes corregirla con el TIN de la carta del banco.',
      'Varias amortizaciones anticipadas, cada una con su fecha (o mes), periodicidad y modo: reducir plazo o cuota.',
      'Impuestos revisados en diciembre de 2026 con la norma de cada comunidad: tipos reducidos por edad, familia numerosa o monoparental, discapacidad, vivienda protegida y zona rural; escalas por tramos; IPSI en Ceuta y Melilla; País Vasco por territorio; y aviso de los cambios previstos para 2027.',
      'La tasación entra en los gastos de compra (la paga el comprador).',
      'Comparador «en euros de hoy»: lo que vale hoy todo lo que pagarás, con la inflación que elijas, además del total pagado.',
      'Buscar y filtrar en Guardadas por nombre, banco, notas, tipo o hipotecas en curso.',
      'Notas de una hipoteca guardada editables desde el aviso «Editando…» (botón Notas), sin tener que recalcularla.',
    ],
  },
  {
    version: '2.0.0',
    fecha: '2026-12-14',
    titulo: 'Herramientas nuevas, diseño renovado y aviso de actualización',
    cambios: [
      'Nueva pestaña Utilidades: «¿Cuánto me prestan?» (hipoteca y precio máximos según ingresos y ahorros), «Cambiar de hipoteca» (¿compensa la oferta con sus costes?) y «Amortizar o invertir» (con el IRPF del ahorro).',
      'Hipoteca en curso: con la fecha de firma ves lo que debes hoy, el cuadro con fechas reales y la cuota estimada en tu próxima revisión del Euríbor.',
      'Euríbor año a año: introduce tu propia previsión en variables y mixtas en vez de suponerlo constante.',
      'Gráficos interactivos (toca para ver los valores): qué pagas cada año, evolución de la cuota, cuota según el Euríbor y cuotas por año en el comparador.',
      'Informe del cálculo listo para imprimir o guardar como PDF.',
      'Guardadas: banco y notas, duplicar, ordenar por coste, cuota o TAE, y progreso de las hipotecas en curso. El comparador se recalcula siempre con el motor actual.',
      'Aviso «Nueva versión disponible · Recargar» cuando hay una actualización (sin perder lo que estabas escribiendo).',
      'Diseño renovado: opciones activables en el formulario, barra de navegación flotante, tema que sigue al del sistema y sin parpadeo al abrir.',
      'Corregido: al amortizar reduciendo plazo en una mixta o con tipo de entrada, el plazo volvía a alargarse al cambiar de tramo.',
      'Corregido: un TIN o un Euríbor vacío se calculaba como 0 % sin avisar.',
      'Corregido: el Euríbor del formulario no se actualizaba al llegar el último valor del BCE.',
      'Corregido: la compra de vivienda de segunda mano ya no suma AJD (tributa solo por ITP).',
      'Corregido: el IGIC de la vivienda nueva en Canarias pasa del 6,5 % al 7 % (tipo general vigente).',
      'Corregido: con un Euríbor negativo el tipo aplicado ya no baja de 0 %.',
      'Corregido: al actualizar una hipoteca guardada se proponía otro nombre y se renombraba sin querer.',
      'Corregido: el service worker podía mezclar archivos de dos versiones tras actualizar.',
    ],
  },
  {
    version: '1.3.0',
    fecha: '2026-06-30',
    titulo: 'Comparador mejorado y valores por defecto',
    cambios: [
      'Comparador: destaca la hipoteca más barata por coste total, resalta su columna y muestra cuánto cuesta de más cada opción frente a la mejor.',
      'Comparador: nuevas filas (cuota con rango por tramos, comisión, gastos vinculados) y gráfico de coste total que incluye comisión y productos.',
      'Comparador: tiene en cuenta el TAE del banco; cuando se ha indicado, el coste total y la TAE reflejan los gastos vinculados estimados a partir de él.',
      'Ajustes: valores por defecto (cantidad a solicitar, precio de la vivienda, comunidad autónoma, obra nueva y vivienda habitual) que se rellenan al iniciar y al pulsar «Nuevo».',
      'Ajustes: 6 colores de acento nuevos y mejor separación en la sección del Euríbor.',
    ],
  },
  {
    version: '1.2.3',
    fecha: '2026-06-30',
    titulo: 'La TAE ahora incluye los productos vinculados',
    cambios: [
      'Corregido: la TAE calculada no tenía en cuenta los gastos vinculados. Ahora los incluye, así que al añadir el coste de los productos la TAE sube y se acerca a la que anuncia el banco.',
    ],
  },
  {
    version: '1.2.2',
    fecha: '2026-06-29',
    titulo: 'Coste de productos desde el TAE',
    cambios: [
      'Nuevo: a partir del TAE que anuncia el banco y tu TIN, la app estima el coste anual de los productos vinculados (seguros, etc.) que explica esa diferencia.',
      'Botón para aplicar ese coste estimado directamente a «Gastos vinculados» y recalcular.',
    ],
  },
  {
    version: '1.2.1',
    fecha: '2026-06-29',
    titulo: 'Corrección',
    cambios: [
      'Corregido: al abrir una hipoteca guardada, los campos con decimales (TIN, comisión, Euríbor) podían quedar vacíos.',
    ],
  },
  {
    version: '1.2.0',
    fecha: '2026-06-28',
    titulo: 'Bonificación, amortización anticipada y gráficos',
    cambios: [
      'Bonificación: compara el coste con y sin los productos vinculados y te dice si compensa contratarlos.',
      'Amortización anticipada: simula aportaciones extra (única, mensual o anual) para reducir cuota o plazo, con comisión, mostrando el ahorro de intereses y tiempo.',
      'Cuadro de amortización mensual completo, además del anual, y exportable a CSV.',
      'Gráficos: evolución del capital pendiente y comparativa de coste entre hipotecas.',
      'Histórico del Euríbor de los últimos meses desde el BCE.',
      'Exportar e importar tus hipotecas en un archivo (copia de seguridad).',
    ],
  },
  {
    version: '1.1.0',
    fecha: '2026-06-28',
    titulo: 'Tramo inicial con TIN especial',
    cambios: [
      'Hipoteca fija: opción de TIN reducido los primeros meses (tipo de entrada).',
      'Hipoteca variable: opción de primer periodo a tipo fijo antes de pasar a Euríbor + diferencial.',
      'Los resultados muestran la cuota de los primeros meses y la del resto del plazo, con su TAE real.',
    ],
  },
  {
    version: '1.0.0',
    fecha: '2026-06-28',
    titulo: 'Primera versión',
    cambios: [
      'Cálculo de hipoteca fija, variable y mixta con el sistema francés de amortización.',
      'Resultados: cuota mensual, intereses totales, total a pagar, coste total y TAE estimada.',
      'Cuadro de amortización con resumen anual.',
      'Escenarios de Euríbor (subidas y bajadas) para hipotecas variables y mixtas.',
      'Impuestos y gastos de compra por comunidad autónoma (ITP/IVA/AJD, notaría, registro y gestoría) y cálculo del ahorro necesario.',
      'Euríbor a 12 meses automático desde el BCE o introducido a mano.',
      'Guardado de hipotecas y comparador lado a lado.',
      'Tema oscuro y claro, con color de acento configurable.',
      'Instalable como app (PWA), funciona sin conexión y guarda los datos de forma persistente.',
    ],
  },
];
