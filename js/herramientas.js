// ============================================================================
//  herramientas.js · Controlador de la vista Herramientas y sus subvistas:
//  ¿Cuánto me prestan?, Cambiar de hipoteca y Amortizar o invertir.
//  Los cálculos están en finanzas.js (puros) y el render en ui.js.
// ============================================================================

import { calcularAsequibilidad, compararCambioHipoteca, compararAmortizarInvertir } from './finanzas.js';
import { calcularHipoteca, simularAmortizacionAnticipada, situacionEnCurso, mesActual } from './calculos.js';
import { CCAA_MADRID } from './impuestos.js';
import { listarHipotecas } from './db.js';
import { renderTarjetasHerramientas, renderAsequibilidad, renderCambio, renderAmortizarInvertir, estadoVacio } from './ui.js';
import { esc, mesMedio, euro0 } from './formato.js';
import { $, $$, leerNum, ponerValor, marcarError, toast, activarGraficos } from './dom.js';

const FORMS = { asequibilidad: '#formAsequibilidad', cambio: '#formCambio', invertir: '#formInvertir' };
const CLAVE = (id) => `hipoteca_herr_${id}`;

let ctx = null;
let guardadas = [];

/**
 * @param {object} c  { navegar(vista), obtenerEuribor(), ajustes() }
 */
export function initHerramientas(c) {
  ctx = c;
  $('#listaHerramientas').innerHTML = renderTarjetasHerramientas();
  $$('.tool-card').forEach((b) => b.addEventListener('click', () => ctx.navegar(b.dataset.herramienta)));

  $$('#invPeriodicidad .seg, #invModo .seg').forEach((b) => b.addEventListener('click', () => {
    $$('.seg', b.parentElement).forEach((s) => s.classList.toggle('activa', s === b));
  }));

  $('#formAsequibilidad').addEventListener('submit', (e) => { e.preventDefault(); calcAsequibilidad(); });
  $('#formCambio').addEventListener('submit', (e) => { e.preventDefault(); calcCambio(); });
  $('#formInvertir').addEventListener('submit', (e) => { e.preventDefault(); calcInvertir(); });
  $('#camCargar').addEventListener('change', (e) => cargarDesdeGuardada(e.target, 'cam'));
  $('#invCargar').addEventListener('change', (e) => cargarDesdeGuardada(e.target, 'inv'));

  Object.keys(FORMS).forEach(restaurarForm);
}

/** Se llama al entrar en una subvista de herramienta. */
export async function abrirHerramienta(id) {
  if (id === 'asequibilidad' && !localStorage.getItem(CLAVE(id))) {
    const d = ctx.ajustes()?.defaults || {};
    $('#aseCcaa').value = String(d.ccaaId ?? CCAA_MADRID);
    $('#aseObraNueva').checked = !!d.obraNueva;
  }
  if (id === 'cambio' || id === 'invertir') await poblarSelects();
}

// ----------------------------------------------------------------------------
//  Persistencia de lo escrito en cada herramienta (localStorage)
// ----------------------------------------------------------------------------
function guardarForm(id) {
  const f = $(FORMS[id]);
  const datos = {};
  $$('input, select', f).forEach((el) => {
    if (!el.id || el.classList.contains('select-cargar')) return;
    datos[el.id] = el.type === 'checkbox' ? el.checked : el.value;
  });
  $$('.segmented', f).forEach((s) => {
    datos[`seg:${s.id}`] = $$('.seg', s).findIndex((b) => b.classList.contains('activa'));
  });
  try { localStorage.setItem(CLAVE(id), JSON.stringify(datos)); } catch { /* ignorar */ }
}

/** Guarda lo escrito en todas las utilidades (antes de recargar por versión nueva). */
export function guardarFormsHerramientas() {
  Object.keys(FORMS).forEach(guardarForm);
}

function restaurarForm(id) {
  let datos = null;
  try { datos = JSON.parse(localStorage.getItem(CLAVE(id)) || 'null'); } catch { return; }
  if (!datos) return;
  const f = $(FORMS[id]);
  Object.entries(datos).forEach(([k, v]) => {
    if (k.startsWith('seg:')) {
      const s = $(`#${k.slice(4)}`, f);
      if (s && Number.isInteger(v) && v >= 0) $$('.seg', s).forEach((b, i) => b.classList.toggle('activa', i === v));
      return;
    }
    const el = $(`#${k}`, f);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  });
}

// ----------------------------------------------------------------------------
//  Rellenar con una hipoteca guardada
// ----------------------------------------------------------------------------
async function poblarSelects() {
  try { guardadas = await listarHipotecas(); } catch { guardadas = []; }
  const opciones = `<option value="">${guardadas.length ? '— Elige una hipoteca —' : 'No hay hipotecas guardadas'}</option>`
    + guardadas.map((h) => `<option value="${Number(h.id)}">${esc(h.nombre)}${h.config?.fechaFirma ? ' · en curso' : ''}</option>`).join('');
  ['#camCargar', '#invCargar'].forEach((sel) => {
    const el = $(sel);
    el.innerHTML = opciones;
    el.disabled = !guardadas.length;
  });
}

function cargarDesdeGuardada(select, prefijo) {
  const h = guardadas.find((x) => String(x.id) === select.value);
  select.value = '';
  if (!h) return;
  let res;
  let filas;
  try {
    res = calcularHipoteca(h.config);
    // Mismo cuadro que en Guardadas: con las aportaciones extra si las tiene.
    filas = h.amort ? simularAmortizacionAnticipada(h.config, h.amort).filas : res.filasAmortizacion;
  } catch { res = null; }
  if (!res || !res.tramos.length || !filas.length) { toast('No se pudo leer esa hipoteca'); return; }
  let capital = h.config.capital;
  let meses = filas.length;
  let tin = res.tramos[0].tinAnual;
  let nota = 'desde el inicio';
  if (h.config.fechaFirma) {
    const s = situacionEnCurso(filas, h.config.capital, h.config.fechaFirma, mesActual());
    if (s.terminada) { toast(`«${h.nombre}» ya está pagada según su cuadro`); return; }
    if (!s.sinEmpezar) {
      capital = s.pendiente;
      meses = s.restantes;
      const m = s.pagadas + 1;
      const tramo = res.tramos.find((t) => m >= t.mesInicio && m < t.mesInicio + t.meses) || res.tramos[res.tramos.length - 1];
      tin = tramo.tinAnual;
      nota = `situación a ${mesMedio(s.hoy)}`;
    }
  }
  ponerValor(`${prefijo}Capital`, Math.round(capital));
  ponerValor(`${prefijo}Anos`, Number((meses / 12).toFixed(2)));
  ponerValor(`${prefijo}Tin`, Number(tin.toFixed(3)));
  if (prefijo === 'cam') ponerValor('camVinc', h.config.gastosVinculadosAnuales || '');
  const variosTipos = res.tramos.length > 1 ? ' (TIN del tramo actual)' : '';
  toast(`Datos de «${h.nombre}»: ${nota}${variosTipos}`);
}

// ----------------------------------------------------------------------------
//  Cálculos
// ----------------------------------------------------------------------------
function error(id, msg) {
  toast(msg);
  marcarError(id);
  return null;
}

function mostrar(contenedor, html) {
  const cont = $(contenedor);
  cont.innerHTML = html;
  activarGraficos(cont);
  cont.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function calcAsequibilidad() {
  const ingresos = leerNum('aseIngresos');
  if (!(ingresos > 0)) return error('aseIngresos', 'Indica tus ingresos netos mensuales.');
  const tin = leerNum('aseTin');
  if (tin == null || tin < 0) return error('aseTin', 'Indica un TIN estimado.');
  const anos = leerNum('aseAnos');
  if (!(anos > 0) || anos > 50) return error('aseAnos', 'Indica el plazo en años (hasta 50).');
  const ratioMax = leerNum('aseRatio') ?? 35;
  if (!(ratioMax > 0) || ratioMax > 100) return error('aseRatio', 'El endeudamiento máximo debe estar entre 1 y 100 %.');
  const financiacionPct = leerNum('aseFinanciacion') ?? 80;
  if (!(financiacionPct > 0) || financiacionPct > 100) return error('aseFinanciacion', 'La financiación máxima debe estar entre 1 y 100 %.');

  const entrada = {
    ingresosNetos: ingresos,
    otrasDeudas: leerNum('aseDeudas') ?? 0,
    ahorros: leerNum('aseAhorros') ?? 0,
    tin,
    anos,
    ratioMax,
    financiacionPct,
    edad: leerNum('aseEdad'),
    ccaaId: parseInt($('#aseCcaa').value, 10) || CCAA_MADRID,
    obraNueva: $('#aseObraNueva').checked,
    viviendaHabitual: $('#aseHabitual').checked,
    precioObjetivo: leerNum('asePrecio'),
  };
  guardarForm('asequibilidad');
  const r = calcularAsequibilidad(entrada);
  if (r.cuotaMax <= 0) {
    mostrar('#resAsequibilidad', estadoVacio(`Con ${euro0(entrada.otrasDeudas)} al mes de otras deudas no queda margen dentro del ${ratioMax} % de endeudamiento.`));
    return;
  }
  if (r.precioMax <= 0) {
    mostrar('#resAsequibilidad', estadoVacio('Los ahorros no llegan para cubrir los gastos mínimos de compra. Revisa la cifra de ahorros.'));
    return;
  }
  mostrar('#resAsequibilidad', renderAsequibilidad(r, entrada));
}

function calcCambio() {
  const capital = leerNum('camCapital');
  if (!(capital > 0)) return error('camCapital', 'Indica el capital pendiente.');
  const anos = leerNum('camAnos');
  if (!(anos > 0) || anos > 50) return error('camAnos', 'Indica el plazo restante en años.');
  const tinActual = leerNum('camTin');
  if (tinActual == null || tinActual < 0) return error('camTin', 'Indica el TIN actual.');
  const tinNueva = leerNum('camTinN');
  if (tinNueva == null || tinNueva < 0) return error('camTinN', 'Indica el TIN de la oferta.');
  const anosN = leerNum('camAnosN');
  if (anosN != null && (!(anosN > 0) || anosN > 50)) return error('camAnosN', 'El plazo de la oferta no es válido.');

  guardarForm('cambio');
  const r = compararCambioHipoteca({
    capital,
    tinActual,
    mesesActual: Math.round(anos * 12),
    vinculadosActual: leerNum('camVinc') ?? 0,
    tinNueva,
    mesesNueva: Math.round((anosN ?? anos) * 12),
    vinculadosNueva: leerNum('camVincN') ?? 0,
    comisionAperturaPct: leerNum('camApertura') ?? 0,
    comisionCancelacionPct: leerNum('camCancel') ?? 0,
    otrosGastos: leerNum('camOtros') ?? 0,
  });
  mostrar('#resCambio', renderCambio(r));
}

function calcInvertir() {
  const capital = leerNum('invCapital');
  if (!(capital > 0)) return error('invCapital', 'Indica el capital pendiente.');
  const anos = leerNum('invAnos');
  if (!(anos > 0) || anos > 50) return error('invAnos', 'Indica el plazo restante en años.');
  const tin = leerNum('invTin');
  if (tin == null || tin < 0) return error('invTin', 'Indica el TIN de tu hipoteca.');
  const importe = leerNum('invImporte');
  if (!(importe > 0)) return error('invImporte', 'Indica el dinero que quieres destinar.');
  const rentabilidad = leerNum('invRent');
  if (rentabilidad == null || rentabilidad < -50 || rentabilidad > 50) return error('invRent', 'Indica la rentabilidad anual esperada.');

  const entrada = {
    capital,
    tin,
    meses: Math.round(anos * 12),
    importe,
    periodicidad: $('#invPeriodicidad .seg.activa')?.dataset.period || 'unica',
    mes: 1,
    modo: $('#invModo .seg.activa')?.dataset.modo || 'plazo',
    comisionPct: leerNum('invComision') ?? 0,
    rentabilidad,
    aplicarIRPF: $('#invIrpf').checked,
  };
  guardarForm('invertir');
  mostrar('#resInvertir', renderAmortizarInvertir(compararAmortizarInvertir(entrada), entrada));
}
