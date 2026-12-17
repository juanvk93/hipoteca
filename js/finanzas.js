// ============================================================================
//  finanzas.js · Herramientas financieras (funciones puras, sin DOM)
// ----------------------------------------------------------------------------
//  · ¿Cuánto me prestan?  (calcularAsequibilidad)
//  · Cambiar de hipoteca  (compararCambioHipoteca)
//  · Amortizar vs invertir (compararAmortizarInvertir)
//  · IRPF del ahorro       (impuestoAhorro)
//  Dinero en euros y tipos en % anual, como en calculos.js.
// ============================================================================

import { cuotaFrancesa, calcularHipoteca, simularAmortizacionAnticipada } from './calculos.js';
import { calcularImpuestos } from './impuestos.js';

// ----------------------------------------------------------------------------
//  IRPF: escala de la base del ahorro (territorio común, desde 2025)
// ----------------------------------------------------------------------------

/**
 * Escala estatal + autonómica de la base liquidable del ahorro en territorio
 * común (vigente desde 1-1-2025). Navarra y el País Vasco tienen escalas propias.
 */
export const ESCALA_AHORRO = [
  { hasta: 6000, tipo: 19 },
  { hasta: 50000, tipo: 21 },
  { hasta: 200000, tipo: 23 },
  { hasta: 300000, tipo: 27 },
  { hasta: Infinity, tipo: 30 },
];

/** Cuota del IRPF sobre una ganancia de la base del ahorro (escala progresiva). */
export function impuestoAhorro(base) {
  if (!(base > 0)) return 0;
  let resto = base;
  let desde = 0;
  let total = 0;
  for (const t of ESCALA_AHORRO) {
    const enTramo = Math.min(resto, t.hasta - desde);
    total += (enTramo * t.tipo) / 100;
    resto -= enTramo;
    desde = t.hasta;
    if (resto <= 0) break;
  }
  return total;
}

/** Capital que se amortiza con una cuota dada (valor actual de una renta). */
export function capitalParaCuota(cuota, tinAnual, meses) {
  if (cuota <= 0 || meses <= 0) return 0;
  const i = tinAnual / 100 / 12;
  if (i === 0) return cuota * meses;
  return (cuota * (1 - Math.pow(1 + i, -meses))) / i;
}

// ----------------------------------------------------------------------------
//  ¿Cuánto me prestan?
// ----------------------------------------------------------------------------

/**
 * Estima la hipoteca y el precio de vivienda máximos según ingresos y ahorros.
 *
 * Límites que se aplican:
 *  · Cuota máxima = ingresos netos × ratio de endeudamiento − otras deudas.
 *  · Capital máximo por ingresos = el que se paga con esa cuota (TIN y plazo).
 *  · Financiación máxima = % del precio de la vivienda (habitualmente 80 %).
 *  · Los ahorros deben cubrir la entrada + impuestos y gastos de compra.
 *
 * @param {object} o
 * @param {number} o.ingresosNetos  Ingresos netos mensuales de todos los titulares.
 * @param {number} [o.otrasDeudas=0]  Cuotas mensuales de otros préstamos.
 * @param {number} [o.ratioMax=35]  Ratio de endeudamiento máximo (%).
 * @param {number} o.tin  TIN anual estimado (%).
 * @param {number} o.anos  Plazo en años.
 * @param {number} [o.ahorros=0]  Ahorros disponibles para la compra.
 * @param {number} [o.financiacionPct=80]  % máximo del precio que financia el banco.
 * @param {number} [o.ccaaId]  Comunidad autónoma (impuestos).
 * @param {boolean} [o.obraNueva=false]
 * @param {boolean} [o.viviendaHabitual=true]
 * @param {number|null} [o.precioObjetivo]  Precio de una vivienda concreta a evaluar.
 */
export function calcularAsequibilidad(o) {
  const ingresos = Math.max(0, o.ingresosNetos || 0);
  const otrasDeudas = Math.max(0, o.otrasDeudas || 0);
  const ratioMax = o.ratioMax ?? 35;
  const tin = o.tin || 0;
  const meses = Math.max(1, Math.round((o.anos || 0) * 12));
  const ahorros = Math.max(0, o.ahorros || 0);
  const ltv = Math.max(0, Math.min(100, o.financiacionPct ?? 80)) / 100;
  const optsImp = {
    ccaaId: o.ccaaId,
    obraNueva: !!o.obraNueva,
    viviendaHabitual: o.viviendaHabitual !== false,
    // La edad permite aplicar los tipos reducidos para jóvenes de cada comunidad.
    comprador: Number.isFinite(o.edad) ? { edad: o.edad } : null,
  };

  const cuotaMax = Math.max(0, (ingresos * ratioMax) / 100 - otrasDeudas);
  const capitalMaxIngresos = capitalParaCuota(cuotaMax, tin, meses);

  const capitalPara = (precio) => Math.min(capitalMaxIngresos, ltv * precio);
  const necesarioPara = (precio) => {
    const capital = capitalPara(precio);
    const imp = calcularImpuestos({ valorInmueble: precio, capital, ...optsImp });
    return { capital, imp, necesario: precio - capital + imp.impuestosTotales };
  };

  // El ahorro necesario crece con el precio: bisección del precio máximo.
  let precioMax = 0;
  if (necesarioPara(0).necesario <= ahorros) {
    let lo = 0;
    let hi = 1e6;
    while (necesarioPara(hi).necesario <= ahorros && hi < 1e10) hi *= 2;
    for (let k = 0; k < 100; k++) {
      const mid = (lo + hi) / 2;
      if (necesarioPara(mid).necesario <= ahorros) lo = mid; else hi = mid;
    }
    precioMax = lo;
  }

  const fin = necesarioPara(precioMax);
  const capital = fin.capital;
  const cuota = cuotaFrancesa(capital, tin, meses);
  // Si la financiación (% del precio) no llega al tope por ingresos, lo que
  // limita el precio son los ahorros; si no, los ingresos.
  const limitante = capital < capitalMaxIngresos - 1 ? 'ahorros' : 'ingresos';

  let objetivo = null;
  if (o.precioObjetivo > 0) {
    const P = o.precioObjetivo;
    const imp = calcularImpuestos({ valorInmueble: P, capital: 0, ...optsImp });
    const capitalNecesario = Math.max(0, P + imp.impuestosTotales - ahorros);
    const cuotaObj = cuotaFrancesa(capitalNecesario, tin, meses);
    const faltaAhorro = Math.max(0, capitalNecesario - ltv * P);
    const excesoCuota = Math.max(0, cuotaObj - cuotaMax);
    objetivo = {
      precio: P,
      impuestos: imp.impuestosTotales,
      capitalNecesario,
      financiacionPct: P > 0 ? (capitalNecesario * 100) / P : 0,
      cuota: cuotaObj,
      ratio: ingresos > 0 ? ((cuotaObj + otrasDeudas) * 100) / ingresos : Infinity,
      faltaAhorro,
      excesoCuota,
      viable: faltaAhorro < 0.5 && excesoCuota < 0.5,
    };
  }

  return {
    meses,
    cuotaMax,
    capitalMaxIngresos,
    precioMax,
    capital,
    entrada: precioMax - capital,
    impuestos: fin.imp,
    ahorroNecesario: fin.necesario,
    cuota,
    ratio: ingresos > 0 ? ((cuota + otrasDeudas) * 100) / ingresos : 0,
    financiacionPct: precioMax > 0 ? (capital * 100) / precioMax : 0,
    limitante,
    objetivo,
  };
}

// ----------------------------------------------------------------------------
//  Cambiar de hipoteca (subrogación / cambio de banco)
// ----------------------------------------------------------------------------

/**
 * Compara seguir con la hipoteca actual frente a cambiarla por una oferta nueva.
 * Ambos préstamos se modelan a tipo constante sobre el capital pendiente de hoy.
 *
 * @param {object} o
 * @param {number} o.capital  Capital pendiente hoy.
 * @param {number} o.tinActual  TIN actual (%). En variable: diferencial + Euríbor.
 * @param {number} o.mesesActual  Cuotas que quedan.
 * @param {number} [o.vinculadosActual=0]  Coste anual de productos vinculados actuales.
 * @param {number} o.tinNueva  TIN de la oferta (%).
 * @param {number} [o.mesesNueva]  Plazo de la oferta en meses (por defecto, el mismo).
 * @param {number} [o.vinculadosNueva=0]  Coste anual de productos de la oferta.
 * @param {number} [o.comisionAperturaPct=0]  Comisión de apertura de la oferta (%).
 * @param {number} [o.comisionCancelacionPct=0]  Comisión del banco actual por cancelar o subrogar (%).
 * @param {number} [o.otrosGastos=0]  Otros gastos del cambio (tasación, etc.).
 */
export function compararCambioHipoteca(o) {
  const capital = o.capital || 0;
  const mesesActual = Math.max(1, Math.round(o.mesesActual || 0));
  const mesesNueva = Math.max(1, Math.round(o.mesesNueva || mesesActual));
  const vincA = o.vinculadosActual || 0;
  const vincN = o.vinculadosNueva || 0;

  const actual = calcularHipoteca({ tipo: 'fija', capital, tinFija: o.tinActual || 0, anosFija: mesesActual / 12, comisionAperturaPct: 0, gastosVinculadosAnuales: vincA });
  const nueva = calcularHipoteca({ tipo: 'fija', capital, tinFija: o.tinNueva || 0, anosFija: mesesNueva / 12, comisionAperturaPct: o.comisionAperturaPct || 0, gastosVinculadosAnuales: vincN });

  const comisionCancelacion = (capital * (o.comisionCancelacionPct || 0)) / 100;
  const costesCambio = comisionCancelacion + nueva.comisionApertura + (o.otrosGastos || 0);

  const costeActual = actual.totalIntereses + actual.gastosVinculados;
  const costeNueva = nueva.totalIntereses + nueva.gastosVinculados + costesCambio;
  const ahorroTotal = costeActual - costeNueva;

  const pagoActual = actual.cuotaPrimera + vincA / 12;
  const pagoNueva = nueva.cuotaPrimera + vincN / 12;

  // Ahorro acumulado mes a mes (pagos que te ahorras − costes del cambio).
  const T = Math.max(actual.mesesTotal, nueva.mesesTotal);
  let acumulado = -costesCambio;
  let equilibrio = acumulado >= 0 ? 0 : null;
  const serie = [{ mes: 0, acumulado }];
  for (let t = 1; t <= T; t++) {
    const pa = t <= actual.mesesTotal ? actual.filasAmortizacion[t - 1].cuota + vincA / 12 : 0;
    const pn = t <= nueva.mesesTotal ? nueva.filasAmortizacion[t - 1].cuota + vincN / 12 : 0;
    acumulado += pa - pn;
    if (equilibrio == null && acumulado >= 0) equilibrio = t;
    if (t % 12 === 0 || t === T) serie.push({ mes: t, acumulado });
  }

  return {
    actual,
    nueva,
    comisionCancelacion,
    costesCambio,
    costeActual,
    costeNueva,
    ahorroTotal,
    pagoActual,
    pagoNueva,
    ahorroMensual: pagoActual - pagoNueva,
    mesesEquilibrio: equilibrio,
    compensa: ahorroTotal > 0,
    serie,
  };
}

// ----------------------------------------------------------------------------
//  Amortizar vs invertir
// ----------------------------------------------------------------------------

/**
 * Compara destinar un dinero a amortizar la hipoteca frente a invertirlo.
 *
 * Para que la comparación sea justa, en ambos escenarios sale cada mes el mismo
 * dinero: la cuota original + la aportación prevista. Lo que no se destina al
 * préstamo se invierte a la rentabilidad indicada:
 *  · Amortizar: la aportación va al préstamo (la comisión sale de ella). Lo que
 *    baja la cuota (modo cuota) o lo que se libera al acabar antes (modo plazo)
 *    se invierte.
 *  · Invertir: se paga la cuota original y la aportación se invierte.
 * Al final del plazo original no queda deuda en ninguno; se compara el valor de
 * la inversión neta del IRPF del ahorro (tributando al final por la ganancia).
 *
 * @param {object} o
 * @param {number} o.capital  Capital pendiente.
 * @param {number} o.tin  TIN del préstamo (%).
 * @param {number} o.meses  Cuotas que quedan.
 * @param {number} o.importe  Aportación (única o periódica).
 * @param {string} [o.periodicidad='unica']  'unica' | 'mensual' | 'anual'.
 * @param {number} [o.mes=1]  Mes de la aportación única / primer mes de las periódicas.
 * @param {string} [o.modo='plazo']  'plazo' | 'cuota'.
 * @param {number} [o.comisionPct=0]  Comisión de amortización anticipada (%).
 * @param {number} o.rentabilidad  Rentabilidad anual bruta esperada de la inversión (%).
 * @param {boolean} [o.aplicarIRPF=true]  Restar el IRPF del ahorro a las ganancias.
 */
export function compararAmortizarInvertir(o) {
  const capital = o.capital || 0;
  const meses = Math.max(1, Math.round(o.meses || 0));
  const importe = Math.max(0, o.importe || 0);
  const periodicidad = ['unica', 'mensual', 'anual'].includes(o.periodicidad) ? o.periodicidad : 'unica';
  const mesInicio = Math.max(1, Math.round(o.mes || 1));
  const comisionPct = Math.max(0, o.comisionPct || 0);
  const aplicarIRPF = o.aplicarIRPF !== false;

  const cfg = { tipo: 'fija', capital, tinFija: o.tin || 0, anosFija: meses / 12, comisionAperturaPct: 0, gastosVinculadosAnuales: 0 };
  const base = calcularHipoteca(cfg);
  const T = base.mesesTotal;

  // La comisión sale de la propia aportación: se amortiza importe / (1 + c).
  const sim = simularAmortizacionAnticipada(cfg, {
    importe: importe / (1 + comisionPct / 100),
    periodicidad,
    mes: mesInicio,
    desde: mesInicio,
    modo: o.modo === 'cuota' ? 'cuota' : 'plazo',
    comisionPct,
  });

  const extraPrevisto = (t) => {
    if (importe <= 0) return 0;
    if (periodicidad === 'unica') return t === mesInicio ? importe : 0;
    if (periodicidad === 'mensual') return t >= mesInicio ? importe : 0;
    return t >= mesInicio && (t - mesInicio) % 12 === 0 ? importe : 0;
  };

  const simular = (rentabilidad, conSerie) => {
    const rm = Math.pow(1 + rentabilidad / 100, 1 / 12) - 1;
    let saldoA = 0;
    let aportA = 0;
    let saldoB = 0;
    let aportB = 0;
    const serie = conSerie ? [{ mes: 0, netoA: -capital, netoB: -capital }] : null;
    for (let t = 1; t <= T; t++) {
      const presupuesto = base.filasAmortizacion[t - 1].cuota + extraPrevisto(t);
      const f = sim.filas[t - 1];
      const pagoA = f ? f.cuota + f.extra + f.comision : 0;
      const invA = presupuesto - pagoA;
      saldoA = saldoA * (1 + rm) + invA;
      aportA += invA;
      const invB = extraPrevisto(t);
      saldoB = saldoB * (1 + rm) + invB;
      aportB += invB;
      if (conSerie && (t % 12 === 0 || t === T)) {
        const deudaA = f ? f.pendiente : 0;
        const deudaB = base.filasAmortizacion[t - 1].pendiente;
        serie.push({ mes: t, netoA: saldoA - deudaA, netoB: saldoB - deudaB });
      }
    }
    const ganA = saldoA - aportA;
    const ganB = saldoB - aportB;
    const impA = aplicarIRPF ? impuestoAhorro(ganA) : 0;
    const impB = aplicarIRPF ? impuestoAhorro(ganB) : 0;
    return {
      amortizar: { saldo: saldoA, aportado: aportA, ganancia: ganA, impuesto: impA, final: saldoA - impA },
      invertir: { saldo: saldoB, aportado: aportB, ganancia: ganB, impuesto: impB, final: saldoB - impB },
      serie,
    };
  };

  const r = simular(o.rentabilidad || 0, true);
  const diferencia = r.amortizar.final - r.invertir.final;

  // Rentabilidad bruta a partir de la cual invertir supera a amortizar.
  const dif = (x) => { const s = simular(x, false); return s.amortizar.final - s.invertir.final; };
  let equilibrio = null;
  if (importe > 0) {
    if (dif(0) <= 0) equilibrio = 0;
    else if (dif(50) < 0) {
      let lo = 0;
      let hi = 50;
      for (let k = 0; k < 60; k++) {
        const mid = (lo + hi) / 2;
        if (dif(mid) > 0) lo = mid; else hi = mid;
      }
      equilibrio = (lo + hi) / 2;
    }
  }

  return {
    base,
    sim,
    interesesAhorrados: sim.ahorroIntereses,
    mesesAhorrados: sim.mesesAhorrados,
    comisiones: sim.totalComisiones,
    amortizar: r.amortizar,
    invertir: r.invertir,
    diferencia,
    ganador: Math.abs(diferencia) < 1 ? 'empate' : (diferencia > 0 ? 'amortizar' : 'invertir'),
    rentabilidadEquilibrio: equilibrio,
    serie: r.serie,
  };
}
