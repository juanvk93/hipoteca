// ============================================================================
//  registro.js · Validación, resumen y saneado de hipotecas (puro, sin DOM)
// ----------------------------------------------------------------------------
//  Un "registro" es una hipoteca guardada: { nombre, banco, notas, config,
//  datosVivienda, amort, creada }. El resumen (cuota, coste, TAE…) ya no se
//  congela al guardar: se recalcula siempre con el motor actual, de modo que
//  las correcciones del motor se reflejan en Guardadas y en el Comparador.
// ============================================================================

import { calcularHipoteca, deducirCosteProductos, parsearMes } from './calculos.js';
import { calcularImpuestos, CCAA, CCAA_MADRID } from './impuestos.js';

export const TIPOS = ['fija', 'variable', 'mixta'];
const PLAZO_MAX_ANOS = 50;

const esNum = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * Valida una configuración. Devuelve null si es correcta o { campo, msg } con
 * el primer problema encontrado (campo = clave de la configuración).
 */
export function validarConfig(cfg) {
  const error = (campo, msg) => ({ campo, msg });
  if (!TIPOS.includes(cfg.tipo)) return error('tipo', 'Tipo de hipoteca no válido.');
  if (!esNum(cfg.capital) || cfg.capital <= 0) return error('capital', 'Introduce el capital solicitado.');

  const plazo = (campo, v, msg = 'Introduce el plazo en años.') => {
    if (!esNum(v) || Math.round(v * 12) < 1) return error(campo, msg);
    if (v > PLAZO_MAX_ANOS) return error(campo, `El plazo no puede superar ${PLAZO_MAX_ANOS} años.`);
    return null;
  };
  const tin = (campo, v, msg) => (!esNum(v) || v < 0 ? error(campo, msg) : null);
  const euribor = () => (!esNum(cfg.euribor) ? error('euribor', 'No hay valor de Euríbor: introdúcelo o configúralo en Ajustes.') : null);
  const dif = (campo, v) => (!esNum(v) ? error(campo, 'Introduce el diferencial.') : null);

  let e = null;
  if (cfg.tipo === 'fija') {
    e = tin('tinFija', cfg.tinFija, 'Introduce el TIN.') || plazo('anosFija', cfg.anosFija);
  } else if (cfg.tipo === 'variable') {
    e = dif('diferencialVariable', cfg.diferencialVariable) || euribor() || plazo('anosVariable', cfg.anosVariable);
  } else {
    e = tin('tinMixtaFija', cfg.tinMixtaFija, 'Introduce el TIN del tramo fijo.')
      || plazo('anosMixtaFija', cfg.anosMixtaFija, 'Introduce los años del tramo fijo.')
      || dif('diferencialMixtaVariable', cfg.diferencialMixtaVariable)
      || euribor()
      || plazo('anosMixtaVariable', cfg.anosMixtaVariable, 'Introduce los años del tramo variable.');
    if (!e && cfg.anosMixtaFija + cfg.anosMixtaVariable > PLAZO_MAX_ANOS) {
      e = error('anosMixtaVariable', `El plazo total no puede superar ${PLAZO_MAX_ANOS} años.`);
    }
  }
  if (e) return e;

  // Tramo inicial promocional (fija / variable).
  if (cfg.promoActiva && cfg.tipo !== 'mixta') {
    const totalMeses = Math.round((cfg.tipo === 'fija' ? cfg.anosFija : cfg.anosVariable) * 12);
    if (!esNum(cfg.promoMeses) || cfg.promoMeses <= 0) return error('promoMeses', 'Indica los meses del tramo inicial.');
    if (cfg.promoMeses >= totalMeses) return error('promoMeses', 'Los meses del tramo inicial deben ser menos que el plazo total.');
    if (!esNum(cfg.promoTin) || cfg.promoTin < 0) return error('promoTin', 'Indica el TIN del tramo inicial.');
  }

  // Euríbor año a año.
  if (cfg.euriborAnual != null && cfg.tipo !== 'fija') {
    if (!Array.isArray(cfg.euriborAnual) || !cfg.euriborAnual.length) return error('euriborAnual', 'Indica al menos el Euríbor del año 1.');
    if (cfg.euriborAnual.some((v) => !esNum(v))) return error('euriborAnual', 'Completa el Euríbor de todos los años.');
  }

  if (cfg.fechaFirma != null && !parsearMes(cfg.fechaFirma)) return error('fechaFirma', 'Fecha de firma no válida.');
  if (cfg.taeActiva && (!esNum(cfg.taeObjetivo) || cfg.taeObjetivo <= 0)) return error('taeObjetivo', 'Indica la TAE que anuncia el banco.');
  if (cfg.bonifActiva && (!esNum(cfg.bonifIncremento) || cfg.bonifIncremento < 0)) return error('bonifIncremento', 'Indica cuánto sube el tipo sin bonificar.');
  return null;
}

/**
 * Resumen comparable de una hipoteca (lo que muestran Guardadas y Comparador).
 * Si hay TAE del banco con coste de productos estimado, se usa el mayor entre
 * los gastos vinculados declarados y los estimados (sin duplicar).
 */
export function construirResumen(res, imp, costeProductos) {
  const variable = res.tramos.find((t) => t.nombre === 'variable');
  const ultimo = res.tramos[res.tramos.length - 1];

  const gastosDeclarados = res.gastosVinculados || 0;
  const costeProdTotal = costeProductos && costeProductos.hayProductos ? costeProductos.costeTotal : 0;
  const gastosVinculados = Math.max(gastosDeclarados, costeProdTotal);
  const productosDesdeTae = costeProdTotal > gastosDeclarados + 0.5;
  const importeFinal = res.importeTotal + res.comisionApertura + gastosVinculados;
  // Si manda el TAE del banco, la TAE efectiva es la suya.
  const tae = productosDesdeTae ? costeProductos.taeObjetivo : res.tae;

  return {
    tipo: res.tipo,
    capital: res.capital,
    anosTotal: res.anosTotal,
    cuotaPrimera: res.cuotaPrimera,
    numTramos: res.tramos.length,
    cuotaSegunda: ultimo ? ultimo.cuota : res.cuotaPrimera,
    cuotaVariable: variable ? variable.cuota : res.cuotaPrimera,
    cuotaMax: Math.max(...res.tramos.map((t) => t.cuota)),
    totalIntereses: res.totalIntereses,
    importeTotal: res.importeTotal,
    importeFinal,
    comisionApertura: res.comisionApertura,
    gastosVinculados,
    productosDesdeTae,
    tae,
    ahorroNecesario: imp ? imp.ahorroNecesario : null,
    impuestosTotales: imp ? imp.impuestosTotales : null,
  };
}

/** Impuestos de compra de un registro (o null si no tiene datos de vivienda). */
export function impuestosDe(cfg, datosVivienda, comisionApertura) {
  if (!datosVivienda || !(datosVivienda.valorInmueble > 0)) return null;
  return calcularImpuestos({
    valorInmueble: datosVivienda.valorInmueble,
    capital: cfg.capital,
    comisionApertura,
    ccaaId: datosVivienda.ccaaId,
    obraNueva: datosVivienda.obraNueva,
    viviendaHabitual: datosVivienda.viviendaHabitual,
  });
}

/** Recalcula una hipoteca guardada con el motor actual. */
export function calcularRegistro(h) {
  const cfg = h.config;
  const res = calcularHipoteca(cfg);
  const imp = impuestosDe(cfg, h.datosVivienda, res.comisionApertura);
  const costeProductos = cfg.taeActiva && cfg.taeObjetivo > 0 ? deducirCosteProductos(cfg, cfg.taeObjetivo) : null;
  return { res, imp, costeProductos, resumen: construirResumen(res, imp, costeProductos) };
}

// ----------------------------------------------------------------------------
//  Saneado (importación de copias de seguridad)
// ----------------------------------------------------------------------------

const CAMPOS_NUM = [
  'capital', 'comisionAperturaPct', 'gastosVinculadosAnuales', 'tinFija', 'anosFija',
  'diferencialVariable', 'euribor', 'anosVariable', 'tinMixtaFija', 'anosMixtaFija',
  'diferencialMixtaVariable', 'anosMixtaVariable', 'promoMeses', 'promoTin',
  'bonifIncremento', 'taeObjetivo', 'revisionMeses',
];
const CAMPOS_BOOL = ['promoActiva', 'bonifActiva', 'taeActiva'];
const texto = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * Devuelve una copia limpia de un registro importado (solo campos conocidos,
 * con su tipo correcto) o null si no es una hipoteca válida.
 */
export function sanearRegistro(h) {
  if (!h || typeof h !== 'object' || !h.config || typeof h.config !== 'object') return null;
  const c = h.config;
  if (!TIPOS.includes(c.tipo)) return null;

  const config = { tipo: c.tipo };
  for (const k of CAMPOS_NUM) if (esNum(c[k])) config[k] = c[k];
  for (const k of CAMPOS_BOOL) if (c[k] === true) config[k] = true;
  if (Array.isArray(c.euriborAnual) && c.euriborAnual.length) {
    config.euriborAnual = c.euriborAnual.filter(esNum).slice(0, PLAZO_MAX_ANOS);
  }
  if (parsearMes(c.fechaFirma)) config.fechaFirma = c.fechaFirma;
  if (validarConfig(config)) return null;

  let datosVivienda = null;
  const v = h.datosVivienda;
  if (v && esNum(v.valorInmueble) && v.valorInmueble > 0) {
    const ccaaId = CCAA.some((x) => x.id === v.ccaaId) ? v.ccaaId : CCAA_MADRID;
    datosVivienda = { valorInmueble: v.valorInmueble, ccaaId, obraNueva: v.obraNueva === true, viviendaHabitual: v.viviendaHabitual === true };
  }

  let amort = null;
  const a = h.amort;
  if (a && esNum(a.importe) && a.importe > 0) {
    amort = {
      importe: a.importe,
      periodicidad: ['unica', 'mensual', 'anual'].includes(a.periodicidad) ? a.periodicidad : 'unica',
      modo: a.modo === 'cuota' ? 'cuota' : 'plazo',
      comisionPct: esNum(a.comisionPct) ? a.comisionPct : 0,
    };
    if (esNum(a.mes)) amort.mes = a.mes;
    if (esNum(a.desde)) amort.desde = a.desde;
  }

  return {
    nombre: texto(h.nombre, 80).trim() || 'Hipoteca importada',
    banco: texto(h.banco, 60).trim(),
    notas: texto(h.notas, 500).trim(),
    config,
    datosVivienda,
    amort,
    creada: esNum(h.creada) ? h.creada : Date.now(),
  };
}
