// ============================================================================
//  calculos.js  ·  Motor de cálculo hipotecario (modelo francés de amortización)
// ----------------------------------------------------------------------------
//  Funciones puras, sin dependencias del DOM. Todo el dinero en euros y los
//  tipos de interés en porcentaje anual (ej. 3.25 == 3,25 %).
// ============================================================================

/**
 * Cuota mensual constante de un préstamo (sistema francés).
 * @param {number} capital  Capital pendiente al inicio del tramo.
 * @param {number} tinAnual  Tipo de interés nominal anual en % (ej. 3.5).
 * @param {number} meses  Número de mensualidades.
 * @returns {number} Cuota mensual.
 */
export function cuotaFrancesa(capital, tinAnual, meses) {
  if (meses <= 0) return 0;
  const i = tinAnual / 100 / 12; // interés mensual
  if (i === 0) return capital / meses;
  return (capital * i) / (1 - Math.pow(1 + i, -meses));
}

/**
 * Saldo pendiente de un préstamo tras pagar `mesesPagados` cuotas.
 * @param {number} capital  Capital inicial.
 * @param {number} tinAnual  TIN anual %.
 * @param {number} cuota  Cuota mensual abonada.
 * @param {number} mesesPagados  Cuotas ya pagadas.
 * @returns {number} Capital vivo restante.
 */
export function saldoPendiente(capital, tinAnual, cuota, mesesPagados) {
  const r = tinAnual / 100 / 12;
  if (r === 0) return Math.max(0, capital - cuota * mesesPagados);
  const factor = Math.pow(1 + r, mesesPagados);
  return capital * factor - cuota * ((factor - 1) / r);
}

/**
 * Genera el cuadro de amortización mensual de un tramo a cuota e interés fijos.
 * Devuelve además el capital pendiente final.
 * @param {object} opts
 * @param {number} opts.capital  Capital inicial del tramo.
 * @param {number} opts.tinAnual  TIN anual %.
 * @param {number} opts.cuota  Cuota mensual.
 * @param {number} opts.meses  Nº de cuotas de este tramo.
 * @param {number} [opts.mesInicial=1]  Índice del primer mes (para tramos encadenados).
 * @param {boolean} [opts.ajustarUltima=true]  Si la última cuota salda el capital
 *        pendiente (solo debe hacerse en el tramo FINAL del préstamo, no en un
 *        tramo intermedio como el fijo de una hipoteca mixta).
 * @returns {{filas: Array, capitalFinal: number, totalIntereses: number, totalPagado: number}}
 */
export function cuadroAmortizacionTramo({ capital, tinAnual, cuota, meses, mesInicial = 1, ajustarUltima = true }) {
  const i = tinAnual / 100 / 12;
  const filas = [];
  let pendiente = capital;
  let totalIntereses = 0;
  let totalPagado = 0;

  for (let m = 0; m < meses; m++) {
    const interes = pendiente * i;
    let amortizado = cuota - interes;
    // Última cuota del préstamo: ajustamos para no dejar residuos por redondeo.
    if (m === meses - 1 && ajustarUltima) {
      amortizado = pendiente;
    }
    pendiente = Math.max(0, pendiente - amortizado);
    const cuotaReal = interes + amortizado;
    totalIntereses += interes;
    totalPagado += cuotaReal;
    filas.push({
      mes: mesInicial + m,
      cuota: cuotaReal,
      interes,
      amortizado,
      pendiente,
    });
  }

  return { filas, capitalFinal: pendiente, totalIntereses, totalPagado };
}

/**
 * Agrupa un cuadro de amortización mensual por años naturales del préstamo.
 * @param {Array} filas  Filas mensuales de cuadroAmortizacionTramo (concatenadas).
 * @returns {Array} Resumen anual.
 */
export function agruparPorAnos(filas) {
  const anos = [];
  for (const fila of filas) {
    const idxAno = Math.floor((fila.mes - 1) / 12);
    if (!anos[idxAno]) {
      anos[idxAno] = {
        ano: idxAno + 1,
        cuota: 0,
        interes: 0,
        amortizado: 0,
        pendiente: 0,
      };
    }
    const a = anos[idxAno];
    a.cuota += fila.cuota;
    a.interes += fila.interes;
    a.amortizado += fila.amortizado;
    a.pendiente = fila.pendiente; // el último mes del año manda
  }
  return anos.filter(Boolean);
}

/**
 * Calcula la TAE (tasa anual equivalente) resolviendo la TIR mensual de los
 * flujos reales del préstamo, incluyendo la comisión de apertura.
 * La TAE iguala: (capital - comisiones) = Σ cuota_t / (1+i)^t
 * @param {number} capital  Capital del préstamo.
 * @param {number} comisionApertura  Comisión de apertura en euros.
 * @param {number[]} cuotas  Flujo de cuotas mensuales (todas las mensualidades).
 * @returns {number} TAE en %.
 */
export function calcularTAE(capital, comisionApertura, cuotas) {
  const neto = capital - comisionApertura;
  if (neto <= 0 || cuotas.length === 0) return 0;

  const vp = (i) => cuotas.reduce((acc, c, idx) => acc + c / Math.pow(1 + i, idx + 1), 0);

  // Bisección sobre el interés mensual i ∈ [0, 1] (0 % a 100 % mensual).
  let lo = 0;
  let hi = 1;
  // Si ni con i=0 (suma simple) se alcanza el neto, no hay solución positiva.
  for (let iter = 0; iter < 200; iter++) {
    const mid = (lo + hi) / 2;
    const valor = vp(mid);
    if (valor > neto) {
      lo = mid; // hay que subir el interés para descontar más
    } else {
      hi = mid;
    }
    if (hi - lo < 1e-12) break;
  }
  const iMensual = (lo + hi) / 2;
  return (Math.pow(1 + iMensual, 12) - 1) * 100;
}

/**
 * Número de cuotas necesarias para saldar un capital con una cuota dada
 * (inversa de la cuota francesa). Puede ser fraccionario.
 * @param {number} capital  Capital pendiente.
 * @param {number} tinAnual  TIN anual %.
 * @param {number} cuota  Cuota mensual.
 * @returns {number} Nº de cuotas (Infinity si la cuota no cubre los intereses).
 */
export function numeroCuotas(capital, tinAnual, cuota) {
  if (capital <= 0) return 0;
  if (cuota <= 0) return Infinity;
  const i = tinAnual / 100 / 12;
  if (i === 0) return capital / cuota;
  const x = 1 - (capital * i) / cuota;
  if (x <= 0) return Infinity;
  return -Math.log(x) / Math.log(1 + i);
}

/**
 * TIE / tasa efectiva anual derivada directamente del TIN (sin comisiones).
 * @param {number} tinAnual  TIN anual %.
 * @returns {number} Tasa efectiva anual en %.
 */
export function tinAtae(tinAnual) {
  return (Math.pow(1 + tinAnual / 100 / 12, 12) - 1) * 100;
}

/**
 * Conversión inversa: dada una TAE (sin comisiones) obtiene el TIN equivalente.
 * @param {number} tae  TAE anual %.
 * @returns {number} TIN anual %.
 */
export function taeAtin(tae) {
  return (Math.pow(1 + tae / 100, 1 / 12) - 1) * 12 * 100;
}

// ----------------------------------------------------------------------------
//  Cálculo principal de una hipoteca
// ----------------------------------------------------------------------------

/**
 * Tipo aplicado en un periodo variable: diferencial + Euríbor, con suelo en 0 %.
 * Un préstamo nunca genera intereses a favor del cliente, así que con un
 * Euríbor muy negativo el tipo se queda en 0 % (y no en un valor negativo).
 */
export function tipoAplicado(diferencial, euribor) {
  return Math.max(0, (diferencial || 0) + (euribor || 0));
}

/** Trayectoria del Euríbor año a año (cfg.euriborAnual) saneada, o []. */
function trayectoriaEuribor(cfg) {
  return Array.isArray(cfg.euriborAnual) ? cfg.euriborAnual.filter((v) => Number.isFinite(v)) : [];
}

const esNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Revisiones reales ya producidas (cfg.revisiones) saneadas, o []. */
function revisionesReales(cfg) {
  return Array.isArray(cfg.revisiones) ? cfg.revisiones : [];
}

/**
 * Tramos del periodo variable.
 *  · Euríbor constante: un solo tramo.
 *  · Con trayectoria (`cfg.euriborAnual`, valores para el año 1, 2… del periodo
 *    variable): tramos anuales; el último valor se mantiene hasta el final.
 *  · Con revisiones reales (`cfg.revisiones`, una por periodo de revisión de
 *    `cfg.revisionMeses` meses desde el inicio del variable): cada periodo con
 *    dato usa su Euríbor real (o el TIN que fijó el banco, si se indica); los
 *    periodos sin dato siguen la trayectoria o el Euríbor constante.
 * En cada tramo la cuota se recalcula (revisión).
 */
function tramosVariables(diferencial, cfg, meses) {
  const tray = trayectoriaEuribor(cfg);
  const revs = revisionesReales(cfg);
  if (!tray.length && !revs.length) return [{ nombre: 'variable', tinAnual: tipoAplicado(diferencial, cfg.euribor), euribor: cfg.euribor, meses }];

  const periodo = cfg.revisionMeses === 6 ? 6 : 12;
  const hayReales = revs.some((r) => r && (esNum(r.tin) || esNum(r.euribor)));
  const datoMes = (j) => {
    const k = Math.floor(j / periodo);
    const r = revs[k];
    if (r && (esNum(r.tin) || esNum(r.euribor))) {
      const eur = esNum(r.euribor) ? r.euribor : null;
      return {
        clave: `r${k}`,
        tinAnual: esNum(r.tin) ? r.tin : tipoAplicado(diferencial, eur),
        euribor: eur,
        revision: k + 1,
        fechaRevision: typeof r.fecha === 'string' ? r.fecha : null,
        tinManual: esNum(r.tin),
      };
    }
    if (tray.length) {
      const a = Math.min(Math.floor(j / 12), tray.length - 1);
      return { clave: `a${a}`, tinAnual: tipoAplicado(diferencial, tray[a]), euribor: tray[a], anoVariable: a + 1, previsto: hayReales };
    }
    return { clave: 'c', tinAnual: tipoAplicado(diferencial, cfg.euribor), euribor: cfg.euribor, previsto: hayReales };
  };

  const out = [];
  for (let j = 0; j < meses; j++) {
    const d = datoMes(j);
    const ult = out[out.length - 1];
    if (ult && ult.clave === d.clave) ult.meses++;
    else out.push({ nombre: 'variable', ...d, meses: 1 });
  }
  return out.map(({ clave, ...t }) => t);
}

/**
 * Normaliza la configuración y resuelve el tipo aplicado y los plazos en meses
 * para cada tipo de hipoteca. Devuelve una lista de tramos consecutivos.
 *
 * Tramo inicial promocional ("tipo de entrada"): en fija y variable se puede
 * definir un tramo inicial de `promoMeses` meses a un TIN distinto (`promoTin`).
 * En la fija es un TIN reducido de entrada; en la variable es el habitual
 * "primer periodo a tipo fijo" antes de pasar a Euríbor + diferencial.
 */
export function resolverTramos(cfg) {
  const tramos = [];
  const promoMeses = cfg.promoActiva ? Math.max(0, Math.round(cfg.promoMeses || 0)) : 0;
  const promoTin = cfg.promoTin || 0;

  const conPromo = (totalMeses, tramosResto) => {
    // El tramo promocional solo se aplica si cabe dentro del plazo total.
    if (promoMeses > 0 && promoMeses < totalMeses) {
      tramos.push({ nombre: 'inicial', tinAnual: promoTin, meses: promoMeses });
      tramos.push(...tramosResto(totalMeses - promoMeses));
    } else {
      tramos.push(...tramosResto(totalMeses));
    }
  };

  if (cfg.tipo === 'fija') {
    conPromo(Math.round(cfg.anosFija * 12), (meses) => [{ nombre: 'fijo', tinAnual: cfg.tinFija, meses }]);
  } else if (cfg.tipo === 'variable') {
    conPromo(Math.round(cfg.anosVariable * 12), (meses) => tramosVariables(cfg.diferencialVariable, cfg, meses));
  } else if (cfg.tipo === 'mixta') {
    tramos.push({ nombre: 'fijo', tinAnual: cfg.tinMixtaFija, meses: Math.round(cfg.anosMixtaFija * 12) });
    tramos.push(...tramosVariables(cfg.diferencialMixtaVariable, cfg, Math.round(cfg.anosMixtaVariable * 12)));
  }
  return tramos.filter((t) => t.meses > 0);
}

/**
 * Calcula una hipoteca completa.
 *
 * @param {object} cfg  Configuración de la hipoteca:
 *   tipo: 'fija'|'variable'|'mixta'
 *   capital: number
 *   comisionAperturaPct: number  (% sobre el capital)
 *   gastosVinculadosAnuales: number  (euros/año)
 *   --- fija ---            tinFija, anosFija
 *   --- variable ---        diferencialVariable, euribor, anosVariable
 *   --- mixta ---           tinMixtaFija, anosMixtaFija,
 *                           diferencialMixtaVariable, anosMixtaVariable, euribor
 * @returns {object} Resultado detallado.
 */
export function calcularHipoteca(cfg) {
  const capital = cfg.capital;
  const tramos = resolverTramos(cfg);
  const mesesTotal = tramos.reduce((s, t) => s + t.meses, 0);

  // Para la mixta la cuota del tramo fijo se calcula amortizando el capital
  // total en el plazo TOTAL al tipo fijo (igual que un banco), y al entrar el
  // tramo variable se recalcula la cuota sobre el saldo pendiente.
  let filas = [];
  let pendiente = capital;
  let totalIntereses = 0;
  let totalPagado = 0;
  const cuotasFlujo = [];
  const detalleTramos = [];
  let mesCursor = 1;

  tramos.forEach((tramo, idx) => {
    const esUltimo = idx === tramos.length - 1;
    // Para calcular la cuota, el plazo de referencia es el que queda hasta el
    // final del préstamo (capital pendiente repartido en las cuotas restantes).
    const mesesRestantesTotales = mesesTotal - (mesCursor - 1);
    const cuota = cuotaFrancesa(pendiente, tramo.tinAnual, mesesRestantesTotales);

    const cuadro = cuadroAmortizacionTramo({
      capital: pendiente,
      tinAnual: tramo.tinAnual,
      cuota,
      // En el último tramo agotamos todas las mensualidades restantes.
      meses: esUltimo ? mesesRestantesTotales : tramo.meses,
      mesInicial: mesCursor,
      ajustarUltima: esUltimo,
    });

    filas = filas.concat(cuadro.filas);
    cuadro.filas.forEach((f) => cuotasFlujo.push(f.cuota));
    totalIntereses += cuadro.totalIntereses;
    totalPagado += cuadro.totalPagado;

    detalleTramos.push({
      nombre: tramo.nombre,
      tinAnual: tramo.tinAnual,
      anoVariable: tramo.anoVariable || null,
      euribor: Number.isFinite(tramo.euribor) ? tramo.euribor : null,
      revision: tramo.revision || null,
      fechaRevision: tramo.fechaRevision || null,
      tinManual: !!tramo.tinManual,
      previsto: !!tramo.previsto,
      mesInicio: mesCursor,
      meses: cuadro.filas.length,
      anos: cuadro.filas.length / 12,
      cuota,
      capitalInicio: pendiente,
      intereses: cuadro.totalIntereses,
      pagado: cuadro.totalPagado,
    });

    pendiente = cuadro.capitalFinal;
    mesCursor += cuadro.filas.length;
  });

  const comisionApertura = (capital * (cfg.comisionAperturaPct || 0)) / 100;
  const anosTotal = mesesTotal / 12;
  const gastosVinculados = (cfg.gastosVinculadosAnuales || 0) * anosTotal;

  const importeTotal = totalPagado; // capital + intereses
  const importeFinal = importeTotal + comisionApertura + gastosVinculados;
  // La TAE incluye comisión de apertura y la prima mensual de los productos
  // vinculados (la TAE oficial los incorpora como pagos del préstamo).
  const primaMensual = (cfg.gastosVinculadosAnuales || 0) / 12;
  const flujoTAE = primaMensual > 0 ? cuotasFlujo.map((c) => c + primaMensual) : cuotasFlujo;
  const tae = calcularTAE(capital, comisionApertura, flujoTAE);

  return {
    tipo: cfg.tipo,
    capital,
    mesesTotal,
    anosTotal,
    cuotaPrimera: detalleTramos[0]?.cuota || 0,
    tramos: detalleTramos,
    totalIntereses,
    importeTotal,
    porcentajeIntereses: capital > 0 ? (totalIntereses * 100) / capital : 0,
    comisionApertura,
    gastosVinculados,
    importeFinal,
    porcentajeFinal: capital > 0 ? ((importeFinal - capital) * 100) / capital : 0,
    tae,
    filasAmortizacion: filas,
    resumenAnual: agruparPorAnos(filas),
  };
}

/**
 * Compara una hipoteca CON bonificación frente a SIN bonificación.
 *
 * La opción bonificada aplica el TIN/diferencial reducido que ya contiene `cfg`
 * y asume el coste anual de los productos vinculados (cfg.gastosVinculadosAnuales).
 * La opción sin bonificar incrementa el tipo en `cfg.bonifIncremento` puntos y
 * elimina el coste de los productos. Se comparan los costes totales para decidir
 * si compensa contratar la bonificación.
 *
 * El tramo inicial promocional (tipo de entrada) no se ve afectado por la
 * bonificación.
 *
 * @param {object} cfg  Configuración con `bonifIncremento` (puntos %).
 * @returns {{incremento:number, bonificado:object, sinBonificar:object, compensa:boolean, diferencia:number}}
 */
export function calcularBonificacion(cfg) {
  const bonificado = calcularHipoteca(cfg);

  const inc = cfg.bonifIncremento || 0;
  const cfgSin = { ...cfg, gastosVinculadosAnuales: 0 };
  if (cfg.tipo === 'fija') {
    cfgSin.tinFija = (cfg.tinFija || 0) + inc;
  } else if (cfg.tipo === 'variable') {
    cfgSin.diferencialVariable = (cfg.diferencialVariable || 0) + inc;
  } else if (cfg.tipo === 'mixta') {
    cfgSin.tinMixtaFija = (cfg.tinMixtaFija || 0) + inc;
    cfgSin.diferencialMixtaVariable = (cfg.diferencialMixtaVariable || 0) + inc;
  }
  const sinBonificar = calcularHipoteca(cfgSin);

  // Si la opción sin bonificar cuesta más, compensa bonificar.
  const difFinal = sinBonificar.importeFinal - bonificado.importeFinal;
  return {
    incremento: inc,
    bonificado,
    sinBonificar,
    compensa: difFinal > 0,
    diferencia: Math.abs(difFinal),
  };
}

/**
 * Deduce el coste anual de los productos vinculados que explica una TAE objetivo.
 *
 * La cuota se calcula con el TIN; el TAE que anuncia el banco suele ser mayor por
 * comisiones y productos vinculados (seguros, etc.) que se pagan aparte. Dada la
 * TAE objetivo del banco, se resuelve qué prima anual de productos (pagada
 * mensualmente) iguala la TAE de los flujos a esa TAE objetivo:
 *
 *   capital = comisión + Σ (cuota_t + prima/12) / (1 + i)^t
 *
 * donde i es la tasa mensual equivalente a la TAE objetivo. Como la ecuación es
 * lineal en la prima, se despeja directamente.
 *
 * @param {object} cfg  Configuración de la hipoteca (define el TIN/cuotas).
 * @param {number} taeObjetivo  TAE anual en % que anuncia el banco.
 * @returns {object} { taeObjetivo, taeBase, costeAnual, costeMensual, costeTotal, hayProductos }
 */
export function deducirCosteProductos(cfg, taeObjetivo) {
  // Se compara siempre contra la TAE "limpia" (TIN + comisión, sin productos),
  // para que el coste deducido no dependa de lo que ya haya en gastos vinculados.
  const res = calcularHipoteca({ ...cfg, gastosVinculadosAnuales: 0 });
  const cuotas = res.filasAmortizacion.map((f) => f.cuota);
  const comision = res.comisionApertura;
  const iObj = Math.pow(1 + taeObjetivo / 100, 1 / 12) - 1;

  let vpCuotas = 0;
  let vpFactor = 0;
  for (let t = 1; t <= cuotas.length; t++) {
    const d = Math.pow(1 + iObj, t);
    vpCuotas += cuotas[t - 1] / d;
    vpFactor += 1 / d;
  }

  const costeMensual = vpFactor > 0 ? (res.capital - comision - vpCuotas) / vpFactor : 0;
  const costeAnual = costeMensual * 12;
  return {
    taeObjetivo,
    taeBase: res.tae,
    costeAnual: Math.max(0, costeAnual),
    costeMensual: Math.max(0, costeMensual),
    costeTotal: Math.max(0, costeAnual) * res.anosTotal,
    hayProductos: costeAnual > 0.5,
  };
}

/**
 * Genera escenarios de Euríbor para hipotecas variables y mixtas.
 * Recalcula la hipoteca aplicando distintos incrementos al Euríbor.
 * @param {object} cfg  Configuración base.
 * @param {number[]} [deltas]  Incrementos del Euríbor en puntos (ej. [-1,0,1,2]).
 * @returns {Array|null} Lista de escenarios, o null si la hipoteca es fija.
 */
export function calcularEscenarios(cfg, deltas = [-1, -0.5, 0, 0.5, 1, 2]) {
  if (cfg.tipo === 'fija') return null;
  const tray = trayectoriaEuribor(cfg);
  // Con trayectoria, el Euríbor de referencia del escenario es el del año 1.
  const base = tray.length ? tray[0] : (cfg.euribor || 0);
  return deltas.map((delta) => {
    const euriborEsc = base + delta;
    const cfgEsc = { ...cfg, euribor: euriborEsc };
    // Con trayectoria año a año, el escenario desplaza toda la trayectoria.
    if (tray.length) cfgEsc.euriborAnual = tray.map((v) => v + delta);
    const res = calcularHipoteca(cfgEsc);
    // Para variable, la cuota relevante es la única; para mixta, la del tramo variable.
    // Las revisiones reales ya pasadas no cambian con el escenario: la cuota de
    // referencia es la del primer tramo variable futuro.
    const tramoVar = res.tramos.find((t) => t.nombre === 'variable' && !t.revision)
      || res.tramos.find((t) => t.nombre === 'variable');
    return {
      delta,
      euribor: euriborEsc,
      cuotaVariable: tramoVar ? tramoVar.cuota : res.cuotaPrimera,
      cuotaPrimera: res.cuotaPrimera,
      totalIntereses: res.totalIntereses,
      importeTotal: res.importeTotal,
      importeFinal: res.importeFinal,
      // Cuota del primer mes de cada año del préstamo (para el gráfico).
      cuotasAnuales: res.filasAmortizacion.filter((f) => (f.mes - 1) % 12 === 0).map((f) => f.cuota),
    };
  });
}

/**
 * Normaliza las aportaciones extra a una lista. Admite el formato antiguo (un
 * solo objeto) y el actual (array). Descarta las que no tienen importe.
 * Cada aportación: { importe, periodicidad: 'unica'|'mensual'|'anual',
 *   mes (única) | desde (periódicas), modo: 'plazo'|'cuota', comisionPct, fecha? }
 */
export function normalizarAportaciones(amort) {
  if (!amort) return [];
  const lista = Array.isArray(amort) ? amort : [amort];
  return lista
    .filter((a) => a && esNum(a.importe) && a.importe > 0)
    .map((a) => {
      const periodicidad = ['unica', 'mensual', 'anual'].includes(a.periodicidad) ? a.periodicidad : 'unica';
      const n = {
        importe: a.importe,
        periodicidad,
        modo: a.modo === 'cuota' ? 'cuota' : 'plazo',
        comisionPct: esNum(a.comisionPct) && a.comisionPct > 0 ? a.comisionPct : 0,
      };
      if (periodicidad === 'unica') n.mes = Math.max(1, Math.round(esNum(a.mes) ? a.mes : 12));
      else n.desde = Math.max(1, Math.round(esNum(a.desde) ? a.desde : 1));
      if (parsearMes(a.fecha)) n.fecha = a.fecha;
      return n;
    });
}

/** ¿Hay aportación de `a` en el mes `m`? */
function aportaEnMes(a, m) {
  if (a.periodicidad === 'unica') return m === a.mes;
  if (a.periodicidad === 'mensual') return m >= a.desde;
  return m >= a.desde && (m - a.desde) % 12 === 0; // anual
}

/**
 * Simula amortizaciones anticipadas (aportaciones extra de capital) sobre una
 * hipoteca y las compara con el escenario base (sin amortizar).
 *
 * @param {object} cfg  Configuración de la hipoteca.
 * @param {object|object[]} amort  Una aportación o una lista (ver
 *   normalizarAportaciones). Cada una elige su modo: 'plazo' (mantener cuota,
 *   acortar plazo) o 'cuota' (mantener plazo, bajar cuota). Si en un mismo mes
 *   coinciden las dos, primero se acorta el plazo y luego se baja la cuota.
 * @returns {object} Resultado con cuadro, ahorros y comparación con la base.
 */
export function simularAmortizacionAnticipada(cfg, amort) {
  const base = calcularHipoteca(cfg);
  const tramos = resolverTramos(cfg);
  const mesesTotal = tramos.reduce((s, t) => s + t.meses, 0);

  // Tipo anual de cada mes (1-based) y meses donde empieza un tramo.
  const tipoDeMes = new Array(mesesTotal + 1);
  const inicios = new Set();
  let cursor = 1;
  for (const t of tramos) {
    inicios.add(cursor);
    for (let k = 0; k < t.meses; k++) tipoDeMes[cursor + k] = t.tinAnual;
    cursor += t.meses;
  }

  const aportaciones = normalizarAportaciones(amort);
  const enPlazo = aportaciones.filter((a) => a.modo === 'plazo');
  const enCuota = aportaciones.filter((a) => a.modo === 'cuota');
  const modos = new Set(aportaciones.map((a) => a.modo));
  const modo = modos.size > 1 ? 'mixto' : (modos.has('cuota') ? 'cuota' : 'plazo');

  const filas = [];
  let pendiente = cfg.capital;
  let totalIntereses = 0;
  let totalExtra = 0;
  let totalComisiones = 0;
  let cuota = cuotaFrancesa(pendiente, tipoDeMes[1], mesesTotal);
  // Último mes del préstamo en las condiciones vigentes. En modo 'plazo' cada
  // aportación lo adelanta; en modo 'cuota' se mantiene el plazo original.
  let mesFin = mesesTotal;

  const MAX = mesesTotal + 2;
  for (let m = 1; m <= MAX && pendiente > 0.005; m++) {
    const tin = tipoDeMes[Math.min(m, mesesTotal)];
    const iMes = tin / 100 / 12;

    // Cambio de tramo: la cuota se recalcula por el nuevo tipo sobre el plazo que
    // quede EN ESE MOMENTO (el ya acortado si se redujo plazo), como hace el banco.
    if (inicios.has(m) && m > 1) {
      const restantes = mesFin - (m - 1);
      if (restantes > 0) cuota = cuotaFrancesa(pendiente, tin, restantes);
    }

    let interes = pendiente * iMes;
    let amortizado = cuota - interes;
    if (amortizado > pendiente) amortizado = pendiente; // última cuota
    pendiente -= amortizado;
    totalIntereses += interes;

    let extra = 0;
    let comision = 0;
    // Aporta las de un modo en este mes; devuelve lo aportado.
    const aportar = (lista) => {
      let suma = 0;
      for (const a of lista) {
        if (pendiente <= 0 || !aportaEnMes(a, m)) continue;
        const x = Math.min(a.importe, pendiente);
        pendiente -= x;
        suma += x;
        comision += (x * a.comisionPct) / 100;
      }
      extra += suma;
      return suma;
    };
    // Reducir plazo: misma cuota; el préstamo termina antes.
    if (aportar(enPlazo) > 0 && pendiente > 0) {
      const n = numeroCuotas(pendiente, tin, cuota);
      if (Number.isFinite(n)) mesFin = Math.min(mesFin, m + Math.ceil(n - 1e-9));
    }
    // Reducir cuota: se recalcula para el plazo que quede.
    if (aportar(enCuota) > 0 && pendiente > 0) {
      const restantes = mesFin - m;
      if (restantes > 0) cuota = cuotaFrancesa(pendiente, tin, restantes);
    }
    totalExtra += extra;
    totalComisiones += comision;

    filas.push({
      mes: m,
      cuota: interes + amortizado,
      interes,
      // En el cuadro, el capital amortizado del mes incluye la aportación extra.
      amortizado: amortizado + extra,
      amortizacionOrdinaria: amortizado,
      extra,
      comision,
      pendiente,
    });
  }

  const mesesReales = filas.length;
  const comisionApertura = (cfg.capital * (cfg.comisionAperturaPct || 0)) / 100;
  const gastosVinculados = (cfg.gastosVinculadosAnuales || 0) * (mesesReales / 12);
  const importeTotal = cfg.capital + totalIntereses;
  const importeFinal = importeTotal + comisionApertura + gastosVinculados + totalComisiones;

  // Cuota "de régimen" tras la última aportación (la última fila puede ser una
  // cuota residual más pequeña, que no es representativa).
  const filaRegimen = filas.length > 1 ? filas[filas.length - 2] : filas[0];

  return {
    base,
    modo,
    aportaciones,
    filas,
    resumenAnual: agruparPorAnos(filas),
    mesesReales,
    mesesAhorrados: base.mesesTotal - mesesReales,
    totalIntereses,
    totalExtra,
    totalComisiones,
    ahorroIntereses: base.totalIntereses - totalIntereses,
    // Ahorro neto: intereses + productos vinculados que ya no se pagan − comisiones.
    ahorroNeto: base.importeFinal - importeFinal,
    importeTotal,
    importeFinal,
    gastosVinculados,
    cuotaInicial: filas[0]?.cuota || 0,
    cuotaFinal: filaRegimen?.cuota || 0,
  };
}

// ----------------------------------------------------------------------------
//  Hipoteca en curso: fechas, situación a hoy y próxima revisión
// ----------------------------------------------------------------------------

/** Convierte 'AAAA-MM' en { a, m } (m de 1 a 12), o null si no es válido. */
export function parsearMes(s) {
  const r = /^(\d{4})-(\d{2})$/.exec(String(s || ''));
  if (!r) return null;
  const a = Number(r[1]);
  const m = Number(r[2]);
  return m >= 1 && m <= 12 ? { a, m } : null;
}

/** Suma n meses a 'AAAA-MM' y devuelve 'AAAA-MM'. */
export function sumarMeses(fecha, n) {
  const p = parsearMes(fecha);
  if (!p) return '';
  const total = p.a * 12 + (p.m - 1) + n;
  const a = Math.floor(total / 12);
  const m = total - a * 12 + 1;
  return `${a}-${String(m).padStart(2, '0')}`;
}

/** Meses transcurridos de `desde` a `hasta` (ambos 'AAAA-MM'). */
export function mesesEntre(desde, hasta) {
  const d = parsearMes(desde);
  const h = parsearMes(hasta);
  if (!d || !h) return 0;
  return (h.a - d.a) * 12 + (h.m - d.m);
}

/** Mes actual como 'AAAA-MM'. */
export function mesActual(fecha = new Date()) {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Agrupa el cuadro mensual por años naturales a partir de la fecha de firma.
 * La primera cuota se paga el mes siguiente a la firma.
 * @returns {Array} [{ ano: 2025, cuota, interes, amortizado, pendiente, meses }]
 */
export function agruparPorAnosNaturales(filas, fechaFirma) {
  const p = parsearMes(fechaFirma);
  if (!p) return agruparPorAnos(filas);
  const mapa = new Map();
  for (const f of filas) {
    const ano = Number(sumarMeses(fechaFirma, f.mes).slice(0, 4));
    if (!mapa.has(ano)) mapa.set(ano, { ano, cuota: 0, interes: 0, amortizado: 0, pendiente: 0, meses: 0 });
    const a = mapa.get(ano);
    a.cuota += f.cuota;
    a.interes += f.interes;
    a.amortizado += f.amortizado;
    a.pendiente = f.pendiente;
    a.meses++;
  }
  return [...mapa.values()];
}

/**
 * Situación de una hipoteca en curso a una fecha dada.
 * La cuota del mes `k` vence `k` meses después de la firma; se considera pagada
 * si su mes es anterior o igual al mes de referencia.
 *
 * @param {Array} filas  Cuadro mensual (con o sin aportaciones extra).
 * @param {number} capital  Capital inicial del préstamo.
 * @param {string} fechaFirma  'AAAA-MM'.
 * @param {string} [hoy]  'AAAA-MM' de referencia (por defecto, el mes actual).
 */
export function situacionEnCurso(filas, capital, fechaFirma, hoy = mesActual()) {
  const total = filas.length;
  const transcurridos = mesesEntre(fechaFirma, hoy);
  const pagadas = Math.max(0, Math.min(total, transcurridos));
  let interesesPagados = 0;
  let capitalAmortizado = 0;
  let pagado = 0;
  for (let k = 0; k < pagadas; k++) {
    interesesPagados += filas[k].interes;
    capitalAmortizado += filas[k].amortizado;
    pagado += filas[k].cuota + (filas[k].extra || 0);
  }
  const pendiente = pagadas > 0 ? filas[pagadas - 1].pendiente : capital;
  const siguiente = filas[pagadas] || null;
  let interesesRestantes = 0;
  for (let k = pagadas; k < total; k++) interesesRestantes += filas[k].interes;
  return {
    hoy,
    sinEmpezar: transcurridos < 1,
    terminada: pagadas >= total,
    pagadas,
    restantes: total - pagadas,
    pendiente,
    capitalAmortizado,
    interesesPagados,
    interesesRestantes,
    pagado,
    porcentajeAmortizado: capital > 0 ? (capitalAmortizado * 100) / capital : 0,
    cuotaSiguiente: siguiente ? siguiente.cuota : 0,
    mesSiguiente: siguiente ? siguiente.mes : null,
    fechaFin: sumarMeses(fechaFirma, total),
  };
}

/**
 * Próxima revisión del tipo de una hipoteca variable o mixta en curso.
 * Las revisiones se producen al empezar el periodo variable y luego cada
 * `revisionMeses`. Calcula la cuota que saldría aplicando `euriborNuevo` al
 * capital pendiente y al plazo que quede en ese momento.
 *
 * @param {object} cfg  Configuración de la hipoteca.
 * @param {Array} filas  Cuadro mensual vigente (con o sin aportaciones).
 * @param {Array} tramos  Detalle de tramos de calcularHipoteca (mesInicio).
 * @param {number} pagadas  Cuotas ya pagadas.
 * @param {number} euriborNuevo  Euríbor a aplicar en la revisión.
 * @param {number} [revisionMeses=12]  Periodicidad de revisión (6 o 12).
 * @returns {object|null} null si es fija o no quedan revisiones.
 */
export function proximaRevision(cfg, filas, tramos, pagadas, euriborNuevo, revisionMeses = 12) {
  if (cfg.tipo === 'fija' || !Number.isFinite(euriborNuevo)) return null;
  const tramoVar = tramos.find((t) => t.nombre === 'variable');
  if (!tramoVar) return null;
  const inicio = tramoVar.mesInicio;
  const periodo = revisionMeses === 6 ? 6 : 12;
  const siguienteMes = pagadas + 1;
  const k = Math.max(0, Math.ceil((siguienteMes - inicio) / periodo));
  const mes = inicio + k * periodo;
  if (mes > filas.length) return null;

  const pendiente = mes > 1 ? filas[mes - 2].pendiente : cfg.capital;
  const mesesRestantes = filas.length - (mes - 1);
  const diferencial = cfg.tipo === 'mixta' ? cfg.diferencialMixtaVariable : cfg.diferencialVariable;
  const tinNuevo = tipoAplicado(diferencial, euriborNuevo);
  const cuotaNueva = cuotaFrancesa(pendiente, tinNuevo, mesesRestantes);
  const cuotaActual = pagadas >= 1 ? filas[pagadas - 1].cuota : filas[0].cuota;
  return {
    mes,
    esInicioVariable: mes === inicio,
    pendiente,
    mesesRestantes,
    euriborNuevo,
    tinNuevo,
    cuotaNueva,
    cuotaActual,
    diferencia: cuotaNueva - cuotaActual,
    cuotaPrevista: filas[mes - 1].cuota,
  };
}

/**
 * Cuota (1-based) en la que empieza el periodo variable, o null si es fija.
 * Sigue las mismas reglas que resolverTramos (el tipo de entrada solo cuenta si
 * cabe en el plazo).
 */
export function inicioVariable(cfg) {
  if (cfg.tipo === 'mixta') return Math.max(0, Math.round((cfg.anosMixtaFija || 0) * 12)) + 1;
  if (cfg.tipo !== 'variable') return null;
  const total = Math.round((cfg.anosVariable || 0) * 12);
  const promo = cfg.promoActiva ? Math.max(0, Math.round(cfg.promoMeses || 0)) : 0;
  return promo > 0 && promo < total ? promo + 1 : 1;
}

/** Número total de cuotas según la configuración (sin calcular el cuadro). */
function mesesDeConfig(cfg) {
  if (cfg.tipo === 'fija') return Math.round((cfg.anosFija || 0) * 12);
  if (cfg.tipo === 'variable') return Math.round((cfg.anosVariable || 0) * 12);
  return Math.round((cfg.anosMixtaFija || 0) * 12) + Math.round((cfg.anosMixtaVariable || 0) * 12);
}

/**
 * Revisiones del tipo que ya se han producido en una hipoteca en curso
 * (variable o mixta). La revisión k (0 = inicio del periodo variable) se aplica
 * desde la cuota `inicio + k·periodo`, y su fecha es la del mes anterior a esa
 * cuota (la cuota n vence n meses después de la firma).
 *
 * @param {object} cfg  Configuración con fechaFirma y revisionMeses (6 o 12).
 * @param {string} [hoy]  'AAAA-MM' de referencia.
 * @param {number} [desfase=2]  Meses entre el Euríbor de referencia y la revisión.
 * @returns {Array<{k:number, mes:number, fecha:string, referencia:string}>}
 */
export function revisionesPasadas(cfg, hoy = mesActual(), desfase = 2) {
  if (!parsearMes(cfg.fechaFirma) || !parsearMes(hoy)) return [];
  const inicio = inicioVariable(cfg);
  if (inicio == null) return [];
  const total = mesesDeConfig(cfg);
  const periodo = cfg.revisionMeses === 6 ? 6 : 12;
  const out = [];
  for (let k = 0; ; k++) {
    const mes = inicio + k * periodo;
    if (mes > total) break;
    const fecha = sumarMeses(cfg.fechaFirma, mes - 1);
    if (fecha > hoy) break;
    out.push({ k, mes, fecha, referencia: sumarMeses(fecha, -Math.max(0, Math.round(desfase || 0))) });
  }
  return out;
}

/**
 * Valor actual («en euros de hoy») de una serie de pagos mensuales descontados
 * a una inflación anual constante. El pago i (0-based) se hace i+1 meses
 * después de la fecha de referencia; `inicial` se paga en esa fecha.
 */
export function valorActual(pagos, inflacionAnual, inicial = 0) {
  const i = Math.pow(1 + (inflacionAnual || 0) / 100, 1 / 12) - 1;
  let va = inicial;
  let f = 1;
  for (const p of pagos) {
    f *= 1 + i;
    va += p / f;
  }
  return va;
}
