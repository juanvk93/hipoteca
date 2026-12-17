// ============================================================================
//  ui.js · Renderizado (devuelve strings HTML; no toca el DOM)
// ============================================================================

import {
  graficoCapitalPendiente, graficoComposicion, graficoEvolucionCuota, graficoSensibilidad,
  graficoAhorroAcumulado, graficoAmortizarInvertir,
} from './graficos.js';
import {
  euro, euro0, euroSigno, pct, num, num1, esc, nombreTipo, mesLargo, mesMedio, mesCorto, duracion,
} from './formato.js';
import { sumarMeses, normalizarAportaciones } from './calculos.js';
import { ESCALA_AHORRO } from './finanzas.js';
import { TABLAS_REVISADAS } from './impuestos.js';

// Reexporta los formateadores para quien los importaba de ui.js.
export { euro, euro0, pct, num, esc, nombreTipo } from './formato.js';

// ----------------------------------------------------------------------------
//  Iconos (trazo, 24×24, heredan currentColor)
// ----------------------------------------------------------------------------
const svg = (d, w = 20) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONOS = {
  casa: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  euro: svg('<path d="M17 6.5A6.5 6.5 0 1 0 17 17.5"/><path d="M4 10h9M4 14h9"/>'),
  cambio: svg('<path d="M4 7h13l-3-3"/><path d="M20 17H7l3 3"/>'),
  balanza: svg('<path d="M12 4v16M7 20h10"/><path d="M5 8h14"/><path d="M5 8l-3 6a3 3 0 0 0 6 0L5 8zM19 8l-3 6a3 3 0 0 0 6 0l-3-6z"/>'),
  calendario: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  etiqueta: svg('<path d="M20 12l-8 8-9-9V3h8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  tendencia: svg('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
  regalo: svg('<rect x="3" y="8" width="18" height="13" rx="1"/><path d="M12 8v13M3 12h18"/><path d="M12 8S10 3 7.5 4.5 9 8 12 8zM12 8s2-5 4.5-3.5S15 8 12 8z"/>'),
  flecha: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  documento: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>', 18),
  copiar: svg('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>', 16),
  papelera: svg('<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-13M9 7V4h6v3"/>', 16),
  lapiz: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 16),
  descarga: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/>', 16),
  pregunta: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16),
  porcentaje: svg('<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>'),
};

// ----------------------------------------------------------------------------
//  Utilidades de render
// ----------------------------------------------------------------------------

/** Fila clave-valor. */
const kv = (k, v, cls = '') => `<div class="kv ${cls}"><span class="k">${k}</span><span class="v">${v}</span></div>`;

/** Tarjeta con título y contenido. */
const tarjeta = (titulo, cuerpo, { cls = '', sub = '', id = '' } = {}) => `
  <section class="card ${cls}"${id ? ` id="${id}"` : ''}>
    ${titulo ? `<h3 class="card-tit">${titulo}</h3>` : ''}
    ${sub ? `<p class="card-sub">${sub}</p>` : ''}
    ${cuerpo}
  </section>`;

/** Métrica (KPI). */
const metrica = (etq, val, extra = '', cls = '') => `
  <div class="metrica"><span class="m-etq">${etq}</span><span class="m-val ${cls}">${val}</span>${extra ? `<span class="m-extra">${extra}</span>` : ''}</div>`;

/** Etiquetas de fecha de un cálculo (con o sin fecha de firma). */
export function etiquetador(fechaFirma) {
  return {
    mes: (m) => (fechaFirma ? mesMedio(sumarMeses(fechaFirma, m)) : `Mes ${m}`),
    // Punto i del gráfico de capital: 0 = firma; i = final del año i.
    punto: (anual) => (i) => {
      if (i === 0) return fechaFirma ? `Firma · ${mesMedio(fechaFirma)}` : 'Inicio';
      const a = anual[i - 1];
      return a ? (fechaFirma ? `Final de ${a.ano}` : `Año ${a.ano}`) : '';
    },
    ano: (anual) => (i) => (fechaFirma ? String(anual[i].ano) : `Año ${anual[i].ano}`),
    // Versiones cortas para los ejes X.
    ejeMes: (m) => (fechaFirma ? sumarMeses(fechaFirma, m).slice(0, 4) : `Año ${Math.floor((m - 1) / 12) + 1}`),
    ejePunto: (anual) => (i) => {
      if (i === 0) return fechaFirma ? fechaFirma.slice(0, 4) : 'Inicio';
      const a = anual[i - 1];
      return a ? (fechaFirma ? String(a.ano) : `Año ${a.ano}`) : '';
    },
  };
}

/** Describe qué costes incluye la TAE calculada. */
function taeIncluye(res) {
  const c = res.comisionApertura > 0;
  const g = res.gastosVinculados > 0;
  if (c && g) return 'con comisión y productos';
  if (g) return 'con productos vinculados';
  if (c) return 'con comisión de apertura';
  return 'sin comisiones';
}

/**
 * Título y detalle de un tramo para mostrarlo en los resultados.
 * @param {string} tipo  'fija'|'variable'|'mixta'.
 * @param {object} t     Tramo { nombre, tinAnual, anos, meses, anoVariable, euribor }.
 */
export function etiquetaTramo(tipo, t) {
  if (t.nombre === 'inicial') {
    return { tit: `Primeros ${t.meses} meses`, det: `tipo de entrada · TIN ${pct(t.tinAnual)}` };
  }
  // Revisiones reales ya producidas (hipoteca en curso con Euríbor real).
  if (t.revision) {
    const tit = t.fechaRevision ? `Revisión ${mesMedio(t.fechaRevision)}` : `Revisión ${t.revision}`;
    const det = t.tinManual
      ? `TIN de tu carta ${pct(t.tinAnual)}`
      : `Euríbor ${pct(t.euribor, 3)} · TIN ${pct(t.tinAnual)}`;
    return { tit, det };
  }
  // Lo que queda tras las revisiones reales es una previsión.
  if (t.previsto && !t.anoVariable) {
    return { tit: 'Próximas revisiones', det: `Euríbor ${pct(t.euribor, 3)} (previsto) · TIN ${pct(t.tinAnual)}` };
  }
  // Tramos anuales del Euríbor año a año (salvo una trayectoria de un solo valor).
  if (t.anoVariable && !(t.anoVariable === 1 && t.meses > 12)) {
    const tit = t.meses > 12 ? `Desde el año ${t.anoVariable}` : `Año ${t.anoVariable} variable`;
    return { tit, det: `Euríbor ${pct(t.euribor)} · TIN ${pct(t.tinAnual)}` };
  }
  if (tipo === 'mixta') {
    return t.nombre === 'fijo'
      ? { tit: 'Tramo fijo', det: `${num(t.anos)} años · TIN ${pct(t.tinAnual)}` }
      : { tit: 'Tramo variable', det: `${num(t.anos)} años · ${pct(t.tinAnual)} (dif. + Euríbor)` };
  }
  return t.nombre === 'variable'
    ? { tit: 'Resto del plazo', det: `${num(t.anos)} años · ${pct(t.tinAnual)} (variable)` }
    : { tit: 'Resto del plazo', det: `${num(t.anos)} años · TIN ${pct(t.tinAnual)}` };
}

// ----------------------------------------------------------------------------
//  Resultados de una hipoteca
// ----------------------------------------------------------------------------

/**
 * HTML completo de los resultados.
 * @param {object} d  { cfg, res, imp, escenarios, bonificacion, amortizacion,
 *                      costeProductos, enCurso: { situacion, revision } | null }
 * @param {object} opts  { editando: boolean }
 */
export function renderResultados(d, opts = {}) {
  const { cfg, res, imp, escenarios, bonificacion, amortizacion, costeProductos, enCurso } = d;
  const fechaFirma = cfg.fechaFirma || null;
  const et = etiquetador(fechaFirma);
  const partes = [];

  partes.push(renderHero(res));
  if (enCurso) partes.push(renderEnCurso(enCurso, res, fechaFirma));

  partes.push(`
    <div class="metricas">
      ${metrica('Total intereses', euro0(res.totalIntereses), `${pct(res.porcentajeIntereses, 1)} sobre el capital`, 'neg')}
      ${metrica('Total a pagar', euro0(res.importeTotal), 'capital + intereses')}
      ${metrica('TAE estimada', pct(res.tae), taeIncluye(res))}
      ${metrica('Coste total', euro0(res.importeFinal), 'con comisión y vinculados')}
    </div>`);

  // Cuadro vigente (el de la simulación si hay aportaciones extra).
  const filas = amortizacion ? amortizacion.filas : res.filasAmortizacion;
  const anual = d.anual;
  partes.push(tarjeta('Qué pagas cada año', graficoComposicion(anual, et.ano(anual)), {
    cls: 'card-grafico',
    sub: 'Al principio casi toda la cuota son intereses; con los años, la mayor parte amortiza capital.',
  }));

  const cuotaCambia = res.tramos.length > 1 || !!amortizacion;
  if (cuotaCambia) {
    partes.push(tarjeta('Evolución de la cuota', graficoEvolucionCuota(filas, et.mes, et.ejeMes), { cls: 'card-grafico' }));
  }

  partes.push(tarjeta('Desglose del préstamo', `
    ${kv('Capital solicitado', euro(res.capital))}
    ${kv('Intereses totales', euro(res.totalIntereses))}
    ${kv('Capital + intereses', euro(res.importeTotal))}
    ${res.comisionApertura > 0 ? kv('Comisión de apertura', euro(res.comisionApertura)) : ''}
    ${res.gastosVinculados > 0 ? kv(`Gastos vinculados <small>(${num(res.anosTotal)} años)</small>`, euro(res.gastosVinculados)) : ''}
    ${kv('Coste total a reembolsar', euro(res.importeFinal), 'total')}
    ${d.enEurosDeHoy ? kv(`En euros de hoy <small>(inflación ${pct(d.enEurosDeHoy.inflacion, 1)})</small>`, euro(d.enEurosDeHoy.valor)) : ''}`));

  if (costeProductos) partes.push(renderCosteProductos(costeProductos));
  if (bonificacion) partes.push(renderBonificacion(bonificacion));
  if (amortizacion) partes.push(renderAmortizacionAnticipada(amortizacion, fechaFirma));
  if (escenarios && escenarios.length) partes.push(renderEscenarios(escenarios, res.tipo, cfg));
  if (imp) partes.push(renderImpuestos(imp, res));

  const situacion = enCurso?.situacion;
  const hoyIdx = situacion && !situacion.sinEmpezar && !situacion.terminada ? indiceHoy(anual, situacion.pagadas) : null;
  partes.push(tarjeta('Evolución del capital pendiente', graficoCapitalPendiente({
    anual,
    anualBase: amortizacion ? d.anualBase : null,
    capital: res.capital,
    etiqueta: et.punto(anual.length >= (d.anualBase?.length || 0) ? anual : d.anualBase),
    etiquetaEje: et.ejePunto(anual.length >= (d.anualBase?.length || 0) ? anual : d.anualBase),
    hoy: hoyIdx,
  }), { cls: 'card-grafico' }));

  partes.push(renderCuadro(filas, anual, et, !!amortizacion, situacion));

  partes.push(`
    <div class="acciones-resultado">
      <button type="button" class="btn-secundario" id="btnNuevoCalculo">Nuevo</button>
      <button type="button" class="btn-secundario" id="btnInforme">${ICONOS.documento}Informe</button>
      <button type="button" class="btn-principal" id="btnGuardar">${opts.editando ? 'Actualizar' : 'Guardar'}</button>
    </div>
    ${opts.editando ? '<button type="button" class="btn-enlace" id="btnGuardarComoNueva">Guardar como hipoteca nueva</button>' : ''}`);

  return partes.join('');
}

/** Índice (fraccionario) del mes actual en el gráfico de capital (0 = firma). */
function indiceHoy(anual, pagadas) {
  let acum = 0;
  for (let i = 0; i < anual.length; i++) {
    const m = anual[i].meses || 12;
    if (pagadas <= acum + m) return i + (pagadas - acum) / m;
    acum += m;
  }
  return anual.length;
}

function renderHero(res) {
  const t0 = res.tramos[0];
  if (res.tramos.length === 1) {
    return `
      <section class="card hero">
        <span class="hero-etq">Cuota mensual</span>
        <div class="hero-valor">${euro(res.cuotaPrimera)}<span>/mes</span></div>
        <div class="hero-sub">${num(res.anosTotal)} años · ${res.mesesTotal} cuotas · TIN ${pct(t0.tinAnual)}</div>
      </section>`;
  }
  const muchos = res.tramos.length > 3;
  const filas = res.tramos.map((t) => {
    const { tit, det } = etiquetaTramo(res.tipo, t);
    return muchos
      ? `<tr><td>${tit}</td><td>${t.euribor != null ? pct(t.euribor) : '—'}</td><td>${pct(t.tinAnual)}</td><td>${euro0(t.cuota)}</td></tr>`
      : `<div class="tramo"><div><div class="t-tit">${tit}</div><div class="t-det">${det}</div></div><div class="t-cuota">${euro(t.cuota)}</div></div>`;
  }).join('');
  const ultima = res.tramos[res.tramos.length - 1].cuota;
  return `
    <section class="card hero">
      <span class="hero-etq">Cuota inicial</span>
      <div class="hero-valor">${euro(res.cuotaPrimera)}<span>/mes</span></div>
      <div class="hero-sub">${num(res.anosTotal)} años · ${res.mesesTotal} cuotas · después ${euro0(ultima)}/mes</div>
      ${muchos
        ? `<div class="tabla-scroll hero-tabla"><table class="tabla"><thead><tr><th>Periodo</th><th>Euríbor</th><th>TIN</th><th>Cuota</th></tr></thead><tbody>${filas}</tbody></table></div>`
        : `<div class="tramos">${filas}</div>`}
    </section>`;
}

function renderEnCurso({ situacion: s, revision }, res, fechaFirma) {
  let cuerpo;
  if (s.sinEmpezar) {
    cuerpo = `<p class="muted">Aún no has empezado a pagar. La primera cuota será en <strong>${mesLargo(sumarMeses(fechaFirma, 1))}</strong>.</p>`;
  } else if (s.terminada) {
    cuerpo = `<p class="muted">Según el cuadro, esta hipoteca quedó pagada en <strong>${mesLargo(s.fechaFin)}</strong>.</p>`;
  } else {
    cuerpo = `
      <div class="progreso" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(s.porcentajeAmortizado)}">
        <div class="progreso-barra" style="width:${Math.min(100, s.porcentajeAmortizado).toFixed(1)}%"></div>
      </div>
      <div class="progreso-txt"><span>${pct(s.porcentajeAmortizado, 1)} del capital amortizado</span><span>${s.pagadas} de ${s.pagadas + s.restantes} cuotas</span></div>
      <div class="metricas metricas-planas">
        ${metrica('Capital pendiente', euro0(s.pendiente))}
        ${metrica('Próxima cuota', euro(s.cuotaSiguiente))}
        ${metrica('Intereses pagados', euro0(s.interesesPagados), `quedan ${euro0(s.interesesRestantes)}`)}
        ${metrica('Fin del préstamo', mesMedio(s.fechaFin), `quedan ${duracion(s.restantes)}`)}
      </div>`;
    if (revision) {
      const sube = revision.diferencia > 0.5;
      const baja = revision.diferencia < -0.5;
      cuerpo += `
        <div class="aviso-revision ${sube ? 'sube' : baja ? 'baja' : ''}">
          <div class="ar-tit">${revision.esInicioVariable ? 'Empieza el tramo variable' : 'Próxima revisión'} · ${mesLargo(sumarMeses(fechaFirma, revision.mes))}</div>
          <div class="ar-txt">${revision.referencia
            ? `Con el Euríbor de ${mesLargo(revision.referencia)} (${pct(revision.euriborNuevo, 3)}), que ya está publicado, tu cuota pasará de`
            : `Con el último Euríbor publicado (${pct(revision.euriborNuevo, 3)}), tu cuota pasaría de`}
            <strong>${euro(revision.cuotaActual)}</strong> a <strong>${euro(revision.cuotaNueva)}</strong>
            ${Math.abs(revision.diferencia) >= 0.5 ? `(${euroSigno(revision.diferencia)}/mes)` : '(sin cambios)'}.</div>
          <div class="ar-nota">${revision.referencia
            ? 'Estimación con el mes de referencia que has indicado; confírmalo con la carta del banco.'
            : 'Estimación: el banco aplica el Euríbor de referencia que fije tu escritura (normalmente el publicado uno o dos meses antes).'}</div>
        </div>`;
    }
  }
  return tarjeta(`Tu hipoteca hoy · ${mesMedio(s.hoy)}`, cuerpo, { cls: 'card-encurso' });
}

function renderEscenarios(escenarios, tipo, cfg) {
  const filas = escenarios.map((e) => {
    const esBase = e.delta === 0;
    const deltaTxt = esBase ? 'Actual' : (e.delta > 0 ? `+${num(e.delta)}` : num(e.delta));
    const deltaCls = e.delta > 0 ? 'delta-pos' : (e.delta < 0 ? 'delta-neg' : 'escenario-base');
    return `
      <tr class="${esBase ? 'destacado' : ''}">
        <td><span class="${deltaCls}">${deltaTxt}</span></td>
        <td>${pct(e.euribor)}</td>
        <td>${euro0(e.cuotaVariable)}</td>
        <td>${euro0(e.totalIntereses)}</td>
      </tr>`;
  }).join('');
  const tray = Array.isArray(cfg.euriborAnual) && cfg.euriborAnual.length;
  const sub = tipo === 'mixta'
    ? 'Cuota del tramo variable e intereses totales según evolucione el Euríbor.'
    : 'Cuota e intereses totales según evolucione el Euríbor.';
  return tarjeta('Escenarios de Euríbor', `
    ${graficoSensibilidad(escenarios)}
    <div class="tabla-scroll">
      <table class="tabla">
        <thead><tr><th>Var.</th><th>Euríbor${tray ? ' año 1' : ''}</th><th>Cuota</th><th>Intereses</th></tr></thead>
        <tbody>${filas}</tbody>
      </table>
    </div>
    ${tray ? '<p class="nota">Con Euríbor año a año, cada escenario desplaza toda la trayectoria.</p>' : ''}`,
  { sub, cls: 'card-grafico' });
}

function renderCosteProductos(c) {
  if (!c.hayProductos) {
    return tarjeta('Coste de productos según la TAE', `<p class="muted">La TAE indicada (${pct(c.taeObjetivo)}) no supera la calculada con tu TIN (${pct(c.taeBase)}), así que no hay coste de productos vinculados que deducir.</p>`);
  }
  return tarjeta('Coste de productos según la TAE', `
    <div class="comparativa2">
      <div class="alternativa"><span class="o-tit">TAE del banco</span><span class="o-val">${pct(c.taeObjetivo)}</span></div>
      <div class="alternativa"><span class="o-tit">TAE solo con tu TIN</span><span class="o-val">${pct(c.taeBase)}</span></div>
    </div>
    <div class="metricas metricas-planas">
      ${metrica('Coste estimado', `${euro0(c.costeAnual)}<small>/año</small>`, `≈ ${euro(c.costeMensual)}/mes`)}
      ${metrica('En todo el préstamo', euro0(c.costeTotal))}
    </div>
    <button type="button" class="btn-secundario" id="btnUsarCoste">Usar en «Gastos vinculados» y recalcular</button>`,
  { sub: 'La TAE del banco es mayor que la de tu TIN; la diferencia equivale a este coste de productos (seguros, etc.).' });
}

function renderBonificacion(b) {
  const bon = b.bonificado;
  const sin = b.sinBonificar;
  return tarjeta('¿Compensa la bonificación?', `
    <div class="comparativa2">
      <div class="alternativa ${b.compensa ? 'mejor-opcion' : ''}">
        <span class="o-tit">Con productos</span>
        <span class="o-val">${euro0(bon.importeFinal)}</span>
        <div class="o-sub">cuota ${euro0(bon.cuotaPrimera)} · TIN reducido</div>
      </div>
      <div class="alternativa ${!b.compensa ? 'mejor-opcion' : ''}">
        <span class="o-tit">Sin productos</span>
        <span class="o-val">${euro0(sin.importeFinal)}</span>
        <div class="o-sub">cuota ${euro0(sin.cuotaPrimera)} · TIN +${pct(b.incremento)}</div>
      </div>
    </div>
    <div class="veredicto ${b.compensa ? 'si' : 'no'}">
      ${b.compensa ? `Compensa bonificar: ahorras ${euro0(b.diferencia)}` : `No compensa: bonificar cuesta ${euro0(b.diferencia)} más`}
    </div>`, { sub: 'Coste total contratando los productos vinculados frente a no contratarlos.' });
}

/** Texto de una aportación extra («10.000 € en may 2025 · reduce plazo»). */
export function describirAportacion(a, fechaFirma) {
  const cuando = (m) => (fechaFirma ? mesMedio(a.fecha || sumarMeses(fechaFirma, m)) : `el mes ${m}`);
  const que = a.periodicidad === 'unica'
    ? `${euro0(a.importe)} en ${cuando(a.mes)}`
    : `${euro0(a.importe)} ${a.periodicidad === 'mensual' ? 'al mes' : 'al año'} desde ${cuando(a.desde)}`;
  return `${que} · reduce ${a.modo}${a.comisionPct ? ` · comisión ${pct(a.comisionPct)}` : ''}`;
}

function renderAmortizacionAnticipada(a, fechaFirma) {
  const modoTxt = a.modo === 'mixto' ? 'plazo y cuota' : (a.modo === 'plazo' ? 'reducir plazo' : 'reducir cuota');
  const lista = a.aportaciones.length > 1
    ? `<ul class="lista-aport">${a.aportaciones.map((x) => `<li>${describirAportacion(x, fechaFirma)}</li>`).join('')}</ul>`
    : '';
  return tarjeta(`Amortización anticipada · ${modoTxt}`, `${lista}
    <div class="metricas metricas-planas">
      ${metrica('Ahorro en intereses', euro0(a.ahorroIntereses), '', 'pos')}
      ${a.mesesAhorrados > 0
        ? metrica('Terminas antes', duracion(a.mesesAhorrados), `${a.mesesReales} cuotas en total`)
        : metrica('Cuota nueva', euro0(a.cuotaFinal), `antes ${euro0(a.cuotaInicial)}`)}
    </div>
    ${kv('Aportado de más (capital)', euro(a.totalExtra))}
    ${a.totalComisiones > 0 ? kv('Comisión por amortizar', euro(a.totalComisiones)) : ''}
    ${kv('Intereses totales con aportaciones', euro(a.totalIntereses))}
    ${kv('Ahorro neto <small>(intereses + vinculados − comisiones)</small>', euro(a.ahorroNeto), 'total')}`);
}

/** Tipo con los decimales justos («5,4 %», «7,75 %»). */
const pctTipo = (v) => `${Number((v || 0).toFixed(3)).toLocaleString('es-ES', { maximumFractionDigits: 3 })} %`;

/** Detalle del tipo reducido aplicado (y qué se pagaría sin él). */
function lineaBeneficio(b) {
  if (!b) return '';
  return `
    <div class="imp-benef">
      <span class="imp-benef-tit">${ICONOS.check}${esc(b.etiqueta)}</span>
      ${b.requisitos ? `<small>Requisitos que no comprueba la app: ${esc(b.requisitos)}</small>` : ''}
      <small>Sin la reducción: ${pctTipo(b.pctGeneral)} → ${euro(b.valorGeneral)}</small>
    </div>`;
}

function renderImpuestos(imp, res) {
  const lineaImpuesto = imp.obraNueva
    ? kv(`${esc(imp.ivaNombre)} <small>(${pctTipo(imp.ivaPct)})</small>`, euro(imp.valorIVA)) + lineaBeneficio(imp.ivaBeneficio)
    : kv(`ITP <small>(${pctTipo(imp.itpPct)})</small>`, euro(imp.valorITP)) + lineaBeneficio(imp.itpBeneficio);
  const costeTotalReal = imp.valorInmueble + imp.impuestosTotales + res.totalIntereses + res.comisionApertura + res.gastosVinculados;
  return tarjeta(`Impuestos y gastos de compra · ${esc(imp.ccaa)}`, `
    ${lineaImpuesto}
    ${imp.obraNueva ? kv(`AJD <small>(${pctTipo(imp.ajdPct)})</small>`, euro(imp.valorAJD)) + lineaBeneficio(imp.ajdBeneficio) : ''}
    ${kv('Notaría, registro y gestoría', euro(imp.valorNotaria + imp.valorRegistro + imp.valorGestoria))}
    ${imp.valorTasacion > 0 ? kv('Tasación', euro(imp.valorTasacion)) : ''}
    ${kv(`Total impuestos y gastos <small>(${pct(imp.porcentaje, 1)})</small>`, euro(imp.impuestosTotales), 'total')}
    <div class="separador"></div>
    ${kv('Entrada <small>(precio − hipoteca)</small>', euro(imp.entrada))}
    ${kv('Ahorro necesario <small>(entrada + gastos + comisión)</small>', `<span class="txt-aviso">${euro(imp.ahorroNecesario)}</span>`)}
    ${kv('Coste total real <small>(vivienda + gastos + intereses)</small>', euro(costeTotalReal), 'total')}
    ${imp.notas.map((n) => `<p class="nota">${esc(n)}</p>`).join('')}
    ${imp.obraNueva ? '' : '<p class="nota">Segunda mano: la compraventa tributa por ITP y no paga AJD. El AJD de la escritura de hipoteca lo paga el banco.</p>'}
    ${imp.aviso2027 ? `<p class="nota nota-aviso"><strong>Cambios para 2027:</strong> ${esc(imp.aviso2027)}</p>` : ''}
    <p class="nota-fuente">Tablas revisadas en ${esc(TABLAS_REVISADAS)}${imp.fuente ? ` · <a href="${esc(imp.fuente)}" target="_blank" rel="noopener">norma de ${esc(imp.ccaa)}</a>` : ''}. La base del impuesto puede ser el valor de referencia del Catastro si es mayor que el precio.</p>`,
  { sub: 'Estimación con las tablas de tu comunidad. Indica tu situación en «Compra de vivienda» para aplicar los tipos reducidos.' });
}

function renderCuadro(filas, anual, et, conExtra, situacion) {
  const hoyMes = situacion && !situacion.sinEmpezar && !situacion.terminada ? situacion.pagadas : null;
  const etAno = et.ano(anual);
  const filasAnual = anual.map((a, i) => `
    <tr>
      <td>${etAno(i)}</td>
      <td>${euro0(a.cuota)}</td>
      <td>${euro0(a.interes)}</td>
      <td>${euro0(a.amortizado)}</td>
      <td>${euro0(a.pendiente)}</td>
    </tr>`).join('');

  const filasMes = filas.map((f) => `
    <tr class="${f.extra > 0 ? 'destacado' : ''}${f.mes === hoyMes ? ' fila-hoy' : ''}">
      <td>${et.mes(f.mes)}</td>
      <td>${euro0(f.cuota)}</td>
      <td>${euro0(f.interes)}</td>
      <td>${euro0(f.amortizado)}</td>
      <td>${euro0(f.pendiente)}</td>
    </tr>`).join('');

  return `
    <details class="acordeon">
      <summary>
        <span>Cuadro de amortización <em>(francés${conExtra ? ', con aportaciones' : ''})</em></span>
        <svg class="chevron" viewBox="0 0 24 24" width="20" height="20"><path d="M8 10l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </summary>
      <div class="acordeon-cuerpo">
        <div class="cuadro-acciones">
          <div class="segmented compacto" id="cuadroVista">
            <button type="button" class="seg activa" data-cuadro="anual">Anual</button>
            <button type="button" class="seg" data-cuadro="mensual">Mensual</button>
          </div>
          <button type="button" class="btn-mini" id="btnExportCuadro">${ICONOS.descarga} CSV</button>
        </div>
        <div class="tabla-scroll" id="cuadroAnual">
          <table class="tabla">
            <thead><tr><th>Periodo</th><th>Cuota</th><th>Intereses</th><th>Amortizado</th><th>Pendiente</th></tr></thead>
            <tbody>${filasAnual}</tbody>
          </table>
        </div>
        <div class="tabla-scroll" id="cuadroMensual" hidden>
          <table class="tabla">
            <thead><tr><th>Mes</th><th>Cuota</th><th>Intereses</th><th>Amortizado</th><th>Pendiente</th></tr></thead>
            <tbody>${filasMes}</tbody>
          </table>
        </div>
      </div>
    </details>`;
}

// ----------------------------------------------------------------------------
//  Guardadas
// ----------------------------------------------------------------------------

/**
 * Tarjeta de una hipoteca guardada.
 * @param {object} h  Registro guardado.
 * @param {object} calc  { resumen, situacion } recalculado (situacion si en curso).
 */
export function renderTarjetaGuardada(h, calc) {
  const r = calc.resumen;
  const fecha = h.creada ? new Date(h.creada).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
  const multi = r.numTramos > 1;
  const cuotaTxt = multi ? `${euro0(r.cuotaPrimera)} → ${euro0(r.cuotaSegunda)}` : euro0(r.cuotaPrimera);
  const s = calc.situacion;
  const enCurso = s && !s.sinEmpezar && !s.terminada
    ? `<div class="th-curso"><div class="progreso mini"><div class="progreso-barra" style="width:${Math.min(100, s.porcentajeAmortizado).toFixed(1)}%"></div></div><span>Hoy debes ${euro0(s.pendiente)} · quedan ${duracion(s.restantes)}</span></div>` : '';
  const tipo = TIPO_CLASE[r.tipo] || '';
  return `
    <article class="tarjeta-hipo" data-id="${Number(h.id)}">
      <div class="th-top">
        <div class="th-titulos">
          <div class="th-nombre">${esc(h.nombre)}</div>
          <div class="th-meta">${h.banco ? `${esc(h.banco)} · ` : ''}${euro0(r.capital)} · ${num(r.anosTotal)} años · ${esc(fecha)}</div>
        </div>
        <span class="th-badge ${tipo}">${nombreTipo(r.tipo)}</span>
      </div>
      ${enCurso}
      <div class="th-grid">
        <div><span class="e">Cuota</span><span class="v">${cuotaTxt}</span></div>
        <div><span class="e">Coste total</span><span class="v">${euro0(r.importeFinal)}</span></div>
        <div><span class="e">TAE</span><span class="v">${pct(r.tae)}${r.productosDesdeTae ? '*' : ''}</span></div>
      </div>
      ${h.notas ? `<p class="th-notas">${esc(h.notas)}</p>` : ''}
      <div class="th-acciones">
        <button type="button" data-accion="ver">${ICONOS.lapiz}Abrir</button>
        <button type="button" data-accion="duplicar">${ICONOS.copiar}Duplicar</button>
        <button type="button" data-accion="borrar" class="peligro" aria-label="Borrar «${esc(h.nombre)}»">${ICONOS.papelera}</button>
      </div>
    </article>`;
}
const TIPO_CLASE = { fija: 'fija', variable: 'variable', mixta: 'mixta' };

export function estadoVacio(titulo, icono = '', accion = '') {
  return `<div class="vacio">${icono}<p>${esc(titulo)}</p>${accion}</div>`;
}

// ----------------------------------------------------------------------------
//  Herramientas
// ----------------------------------------------------------------------------

export const HERRAMIENTAS = [
  { id: 'asequibilidad', icono: 'casa', titulo: '¿Cuánto me prestan?', desc: 'Hipoteca y precio de vivienda máximos según tus ingresos y ahorros.' },
  { id: 'cambio', icono: 'cambio', titulo: 'Cambiar de hipoteca', desc: 'Subrogación o cambio de banco: ¿compensa la oferta con sus costes?' },
  { id: 'invertir', icono: 'balanza', titulo: 'Amortizar o invertir', desc: '¿Mejor adelantar dinero a la hipoteca o invertirlo?' },
];

export function renderTarjetasHerramientas() {
  return HERRAMIENTAS.map((h) => `
    <button type="button" class="tool-card" data-herramienta="${h.id}">
      <span class="tool-icono">${ICONOS[h.icono]}</span>
      <span class="tool-txt"><strong>${h.titulo}</strong><small>${h.desc}</small></span>
      <span class="tool-flecha">${ICONOS.flecha}</span>
    </button>`).join('') + `
    <div class="tool-pista">
      <span class="tool-icono">${ICONOS.calendario}</span>
      <span class="tool-txt"><strong>¿Ya tienes hipoteca?</strong><small>En <em>Calcular</em>, activa «Hipoteca en curso» con tu fecha de firma: verás lo que debes hoy, el cuadro con fechas reales y tu próxima revisión del Euríbor.</small></span>
    </div>`;
}

/** Barra segmentada (HTML) con leyenda de valores. */
function barraSegmentada(partes) {
  const total = partes.reduce((s, p) => s + Math.max(0, p.valor), 0) || 1;
  return `
    <div class="barra-seg" role="img" aria-label="${esc(partes.map((p) => `${p.nombre}: ${euro0(p.valor)}`).join(', '))}">
      ${partes.filter((p) => p.valor > 0).map((p) => `<span style="flex:${(p.valor / total).toFixed(4)};background:${p.color}"></span>`).join('')}
    </div>
    <div class="g-leyenda g-leyenda-valores">
      ${partes.map((p) => `<span><i style="background:${p.color}"></i>${esc(p.nombre)} <b>${euro0(p.valor)}</b></span>`).join('')}
    </div>`;
}

export function renderAsequibilidad(a, entrada) {
  const limiteTxt = a.limitante === 'ahorros'
    ? 'Lo que te limita son los <strong>ahorros</strong>: el banco financia como máximo el ' + pct(entrada.financiacionPct, 0) + ' del precio y el resto, más los gastos, sale de tu bolsillo.'
    : 'Lo que te limita son los <strong>ingresos</strong>: con más hipoteca la cuota superaría el ' + pct(entrada.ratioMax, 0) + ' de tus ingresos.';
  let objetivo = '';
  if (a.objetivo) {
    const o = a.objetivo;
    const problemas = [];
    if (o.faltaAhorro > 0.5) problemas.push(`te faltan unos <strong>${euro0(o.faltaAhorro)}</strong> de ahorro (el banco no suele financiar más del ${pct(entrada.financiacionPct, 0)})`);
    if (o.excesoCuota > 0.5) problemas.push(`la cuota (${euro0(o.cuota)}) supera en <strong>${euro0(o.excesoCuota)}</strong> tu máximo`);
    objetivo = tarjeta(`Vivienda de ${euro0(o.precio)}`, `
      <div class="veredicto ${o.viable ? 'si' : 'no'}">${o.viable ? 'Te llega' : 'No te llega'}</div>
      ${kv('Hipoteca necesaria', `${euro0(o.capitalNecesario)} <small>(${pct(o.financiacionPct, 0)} del precio)</small>`)}
      ${kv('Impuestos y gastos de compra', euro0(o.impuestos))}
      ${kv('Cuota', `${euro0(o.cuota)}/mes`)}
      ${kv('Endeudamiento', pct(o.ratio, 1), 'total')}
      ${problemas.length ? `<p class="nota">Para que encaje: ${problemas.join(' y ')}.</p>` : ''}`);
  }
  const avisoEdad = entrada.edad > 0 && entrada.edad + entrada.anos > 75
    ? `<p class="nota nota-aviso">Terminarías de pagar con ${entrada.edad + entrada.anos} años. Muchas entidades no conceden hipotecas que acaben después de los 70-75 años: quizá tengas que acortar el plazo.</p>` : '';

  return `
    <section class="card hero">
      <span class="hero-etq">Precio máximo de vivienda</span>
      <div class="hero-valor">${euro0(a.precioMax)}</div>
      <div class="hero-sub">con una hipoteca de ${euro0(a.capital)} · cuota ${euro0(a.cuota)}/mes</div>
      <div class="hero-barra">${barraSegmentada([
        { nombre: 'Hipoteca', valor: a.capital, color: 'var(--serie-1)' },
        { nombre: 'Entrada', valor: a.entrada, color: 'var(--serie-2)' },
        { nombre: 'Impuestos y gastos', valor: a.impuestos.impuestosTotales, color: 'var(--serie-3)' },
      ])}</div>
    </section>
    <p class="explica">${limiteTxt}</p>
    ${avisoEdad}
    <div class="metricas">
      ${metrica('Cuota máxima', `${euro0(a.cuotaMax)}<small>/mes</small>`, `${pct(entrada.ratioMax, 0)} de ingresos − deudas`)}
      ${metrica('Hipoteca máx. por ingresos', euro0(a.capitalMaxIngresos), `a ${num(entrada.anos)} años al ${pct(entrada.tin)}`)}
      ${metrica('Ahorro necesario', euro0(a.ahorroNecesario), 'entrada + gastos')}
      ${metrica('Endeudamiento', pct(a.ratio, 1), 'con la hipoteca propuesta')}
    </div>
    ${objetivo}
    <p class="nota">Orientativo. Cada banco aplica sus propios criterios (estabilidad laboral, tasación, edad…). Los gastos usan las tablas de impuestos de la app.</p>`;
}

export function renderCambio(c) {
  const eq = c.mesesEquilibrio;
  const eqTxt = c.costesCambio <= 0.5
    ? 'El cambio no tiene costes.'
    : eq == null ? 'Con el ahorro mensual no llegas a recuperar los costes del cambio.'
      : eq === 0 ? 'Los costes se recuperan desde el primer mes.'
        : `Recuperas los costes del cambio en <strong>${duracion(eq)}</strong>.`;
  const avisoPlazo = c.nueva.mesesTotal > c.actual.mesesTotal && c.ahorroMensual > 0 && !c.compensa
    ? '<p class="nota nota-aviso">La cuota baja porque alargas el plazo, pero en total pagas más.</p>' : '';
  return `
    <section class="card hero ${c.compensa ? 'hero-si' : 'hero-no'}">
      <span class="hero-etq">${c.compensa ? 'Cambiar te ahorra' : 'Cambiar te cuesta'}</span>
      <div class="hero-valor">${euro0(Math.abs(c.ahorroTotal))}</div>
      <div class="hero-sub">en total, ya descontados ${euro0(c.costesCambio)} de costes del cambio</div>
    </section>
    <div class="comparativa2">
      <div class="alternativa ${!c.compensa ? 'mejor-opcion' : ''}">
        <span class="o-tit">Seguir como estás</span>
        <span class="o-val">${euro0(c.pagoActual)}<small>/mes</small></span>
        <div class="o-sub">intereses ${euro0(c.actual.totalIntereses)}</div>
      </div>
      <div class="alternativa ${c.compensa ? 'mejor-opcion' : ''}">
        <span class="o-tit">Cambiar</span>
        <span class="o-val">${euro0(c.pagoNueva)}<small>/mes</small></span>
        <div class="o-sub">intereses ${euro0(c.nueva.totalIntereses)}</div>
      </div>
    </div>
    <p class="explica">${eqTxt} ${c.ahorroMensual > 0.5 ? `Pagas ${euro0(c.ahorroMensual)} menos al mes (cuota + productos).` : c.ahorroMensual < -0.5 ? `Pagas ${euro0(-c.ahorroMensual)} más al mes (cuota + productos).` : ''}</p>
    ${avisoPlazo}
    ${tarjeta('Ahorro acumulado', graficoAhorroAcumulado(c.serie, c.mesesEquilibrio), { cls: 'card-grafico', sub: 'Lo que llevas ahorrado en pagos menos lo que costó cambiar.' })}
    ${tarjeta('Detalle', `
      ${kv('Coste restante actual <small>(intereses + productos)</small>', euro0(c.costeActual))}
      ${kv('Coste con la oferta <small>(intereses + productos + cambio)</small>', euro0(c.costeNueva))}
      ${c.comisionCancelacion > 0 ? kv('Comisión del banco actual', euro0(c.comisionCancelacion)) : ''}
      ${c.nueva.comisionApertura > 0 ? kv('Comisión de apertura nueva', euro0(c.nueva.comisionApertura)) : ''}
      ${kv('TAE actual / oferta', `${pct(c.actual.tae)} → ${pct(c.nueva.tae)}`)}
      ${kv(c.compensa ? 'Ahorro total' : 'Sobrecoste total', euro0(Math.abs(c.ahorroTotal)), 'total')}`)}
    <p class="nota">Ambos préstamos se calculan a tipo constante. Si alguno es variable, usa diferencial + Euríbor actual como TIN.</p>`;
}

export function renderAmortizarInvertir(r, entrada) {
  const ganaA = r.ganador === 'amortizar';
  const titulo = r.ganador === 'empate' ? 'Prácticamente empatados' : (ganaA ? 'Mejor amortizar' : 'Mejor invertir');
  const eq = r.rentabilidadEquilibrio;
  const eqTxt = eq == null
    ? ''
    : eq === 0
      ? 'Invertir compensa con cualquier rentabilidad positiva (amortizar apenas ahorra intereses).'
      : `Invertir solo compensa si consigues más de un <strong>${pct(eq)}</strong> anual bruto${entrada.aplicarIRPF ? ' (ya contando el IRPF)' : ''}. Amortizar es un rendimiento seguro; la inversión tiene riesgo.`;
  return `
    <section class="card hero ${r.ganador === 'empate' ? '' : 'hero-si'}">
      <span class="hero-etq">${titulo}</span>
      <div class="hero-valor">${euro0(Math.abs(r.diferencia))}</div>
      <div class="hero-sub">más de patrimonio al final del plazo (${duracion(r.base.mesesTotal)})</div>
    </section>
    <p class="explica">${eqTxt}</p>
    <div class="comparativa2">
      <div class="alternativa ${ganaA ? 'mejor-opcion' : ''}">
        <span class="o-tit">Amortizar</span>
        <span class="o-val">${euro0(r.amortizar.final)}</span>
        <div class="o-sub">${r.mesesAhorrados > 0 ? `acabas ${duracion(r.mesesAhorrados)} antes` : 'cuota más baja'} · ${euro0(r.interesesAhorrados)} menos de intereses</div>
      </div>
      <div class="alternativa ${r.ganador === 'invertir' ? 'mejor-opcion' : ''}">
        <span class="o-tit">Invertir</span>
        <span class="o-val">${euro0(r.invertir.final)}</span>
        <div class="o-sub">al ${pct(entrada.rentabilidad, 1)} anual${entrada.aplicarIRPF ? `, tras ${euro0(r.invertir.impuesto)} de IRPF` : ''}</div>
      </div>
    </div>
    ${tarjeta('Patrimonio neto', graficoAmortizarInvertir(r.serie), { cls: 'card-grafico', sub: 'Lo invertido menos lo que aún debes, en cada escenario.' })}
    ${tarjeta('Detalle', `
      ${kv('Amortizar · invertido después', euro0(r.amortizar.aportado))}
      ${kv('Amortizar · ganancia (IRPF)', `${euro0(r.amortizar.ganancia)} <small>(${euro0(r.amortizar.impuesto)})</small>`)}
      ${kv('Invertir · aportado', euro0(r.invertir.aportado))}
      ${kv('Invertir · ganancia (IRPF)', `${euro0(r.invertir.ganancia)} <small>(${euro0(r.invertir.impuesto)})</small>`)}
      ${r.comisiones > 0 ? kv('Comisiones por amortizar', euro0(r.comisiones)) : ''}
      ${kv('Diferencia final', `${ganaA ? 'Amortizar' : 'Invertir'} +${euro0(Math.abs(r.diferencia))}`, 'total')}`)}
    <p class="nota">Cada mes sale el mismo dinero en los dos escenarios (cuota + aportación). Al amortizar, lo que se libera (cuota más baja o cuotas que ya no pagas) se invierte a la misma rentabilidad. IRPF del ahorro al final sobre la ganancia: ${ESCALA_AHORRO.map((t) => `${t.tipo} %${Number.isFinite(t.hasta) ? ` hasta ${num(t.hasta)} €` : ' después'}`).join(', ')} (territorio común; Navarra y País Vasco tienen escala propia).</p>`;
}

// ----------------------------------------------------------------------------
//  Comparador
// ----------------------------------------------------------------------------

/** Pastillas de selección del comparador. */
export function renderPildoras(lista, seleccion) {
  return lista.map((h) => `
    <button type="button" class="pildora-sel ${seleccion.has(h.id) ? 'sel' : ''}" data-id="${Number(h.id)}" aria-pressed="${seleccion.has(h.id)}">
      ${esc(h.nombre)}
    </button>`).join('');
}

// ----------------------------------------------------------------------------
//  Informe imprimible
// ----------------------------------------------------------------------------

/** Parámetros legibles de una configuración (para el informe). */
export function parametrosLegibles(cfg, datosVivienda, amort, ccaaNombre) {
  const p = [['Tipo de hipoteca', nombreTipo(cfg.tipo)], ['Capital', euro(cfg.capital)]];
  if (cfg.tipo === 'fija') {
    p.push(['TIN', pct(cfg.tinFija)], ['Plazo', `${num(cfg.anosFija)} años`]);
  } else if (cfg.tipo === 'variable') {
    p.push(['Diferencial', pct(cfg.diferencialVariable)], ['Euríbor', pct(cfg.euribor, 3)], ['Plazo', `${num(cfg.anosVariable)} años`]);
  } else {
    p.push(['Tramo fijo', `${num(cfg.anosMixtaFija)} años al ${pct(cfg.tinMixtaFija)}`],
      ['Tramo variable', `${num(cfg.anosMixtaVariable)} años · dif. ${pct(cfg.diferencialMixtaVariable)} + Euríbor ${pct(cfg.euribor, 3)}`]);
  }
  if (cfg.promoActiva && cfg.tipo !== 'mixta') p.push(['Tipo de entrada', `${cfg.promoMeses} meses al ${pct(cfg.promoTin)}`]);
  if (Array.isArray(cfg.euriborAnual) && cfg.euriborAnual.length) p.push(['Euríbor año a año', cfg.euriborAnual.map((v) => pct(v)).join(' → ')]);
  if (cfg.comisionAperturaPct) p.push(['Comisión de apertura', pct(cfg.comisionAperturaPct)]);
  if (cfg.gastosVinculadosAnuales) p.push(['Gastos vinculados', `${euro0(cfg.gastosVinculadosAnuales)}/año`]);
  if (cfg.fechaFirma) p.push(['Fecha de firma', mesLargo(cfg.fechaFirma)]);
  if (datosVivienda) {
    p.push(['Vivienda', `${euro0(datosVivienda.valorInmueble)} · ${esc(ccaaNombre)} · ${datosVivienda.obraNueva ? 'obra nueva' : 'segunda mano'}${datosVivienda.viviendaHabitual ? ', habitual' : ''}`]);
    const c = datosVivienda.comprador;
    if (c) {
      const sit = [
        c.edad ? `${c.edad} años` : '',
        c.familiaNumerosa ? 'familia numerosa' : '',
        c.monoparental ? 'familia monoparental' : '',
        c.discapacidad ? `discapacidad ≥ ${c.discapacidad} %` : '',
        c.viviendaProtegida ? 'vivienda protegida' : '',
        c.rural ? 'zona rural' : '',
      ].filter(Boolean).join(', ');
      if (sit) p.push(['Situación del comprador', sit]);
    }
    if (Number.isFinite(datosVivienda.tasacion)) p.push(['Tasación', euro0(datosVivienda.tasacion)]);
  }
  const aportaciones = normalizarAportaciones(amort);
  if (aportaciones.length) p.push(['Amortización anticipada', aportaciones.map((a) => describirAportacion(a, cfg.fechaFirma)).join('<br>')]);
  if (Array.isArray(cfg.revisiones) && cfg.revisiones.length) {
    const manuales = cfg.revisiones.filter((r) => r && Number.isFinite(r.tin)).length;
    p.push(['Revisiones pasadas', `${cfg.revisiones.length} con Euríbor real (BCE, ${cfg.desfaseEuribor || 2} ${(cfg.desfaseEuribor || 2) === 1 ? 'mes' : 'meses'} antes)${manuales ? ` · ${manuales} con TIN de la carta` : ''}`]);
  }
  return p;
}

/**
 * Informe imprimible (se muestra solo al imprimir).
 * @param {object} o  { titulo, subtitulo, parametros:[[k,v]], resultadosHTML, version }
 */
export function renderInforme(o) {
  const fecha = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  return `
    <header class="inf-cab">
      <div>
        <h1>${esc(o.titulo)}</h1>
        ${o.subtitulo ? `<p>${esc(o.subtitulo)}</p>` : ''}
      </div>
      <div class="inf-fecha">${esc(fecha)}</div>
    </header>
    <section class="inf-params">
      <h2>Datos de la hipoteca</h2>
      <table>${o.parametros.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`).join('')}</table>
    </section>
    <section class="inf-resultados">${o.resultadosHTML}</section>
    <footer class="inf-pie">Calculadora de Hipoteca v${esc(o.version)} · Sistema francés de amortización. Cálculos orientativos: impuestos y TAE son estimaciones; consulta las condiciones oficiales de tu entidad.</footer>`;
}

// ----------------------------------------------------------------------------
//  Novedades (changelog)
// ----------------------------------------------------------------------------

export function renderNovedades(cambios) {
  return cambios.map((v) => `
    <div class="cl-version">
      <div class="cl-cab"><span class="cl-num">v${esc(v.version)}</span><span class="cl-fecha">${esc(v.fecha)}</span></div>
      ${v.titulo ? `<div class="cl-titulo">${esc(v.titulo)}</div>` : ''}
      <ul class="cl-lista">${v.cambios.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
    </div>`).join('');
}

export { num1 };
