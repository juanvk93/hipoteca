// ============================================================================
//  app.js · Controlador principal de la PWA (estado, navegación, formulario,
//  resultados, guardadas, comparador, ajustes). Punto de entrada.
//  Las utilidades (¿cuánto me prestan?, cambio, amortizar vs invertir) están
//  en herramientas.js; el aviso de versión nueva, en actualizaciones.js.
// ============================================================================

import {
  calcularHipoteca, calcularEscenarios, calcularBonificacion, simularAmortizacionAnticipada,
  deducirCosteProductos, agruparPorAnos, agruparPorAnosNaturales, situacionEnCurso, proximaRevision,
  mesActual, parsearMes, sumarMeses, mesesEntre, normalizarAportaciones, revisionesPasadas, tipoAplicado,
} from './calculos.js';
import { CCAA, CCAA_MADRID, getCCAA } from './impuestos.js';
import {
  fetchEuriborBCE, fetchHistoricoEuribor, resolverEuribor, leerEuriborCache,
  leerSerieCache, serieDesactualizada, fetchSerieEuribor,
} from './euribor.js';
import {
  AJUSTES_DEFAULT, cargarAjustes, guardarAjustes,
  guardarHipoteca, actualizarHipoteca, listarHipotecas, obtenerHipoteca, borrarHipoteca,
  solicitarPersistencia, infoAlmacenamiento, exportarTodo, importarHipotecas,
} from './db.js';
import { validarConfig, calcularRegistro, impuestosDe, sanearRegistro, costeEnEurosDeHoy, sanearComprador } from './registro.js';
import {
  renderResultados, renderTarjetaGuardada, estadoVacio, renderPildoras, renderInforme,
  parametrosLegibles, renderNovedades, ICONOS,
} from './ui.js';
import { euro0, pct, num, esc, nombreTipo, mesLargo, mesMedio, mesCorto } from './formato.js';
import { graficoComparadorCoste, graficoComparadorCuotas, graficoHistoricoEuribor } from './graficos.js';
import {
  $, $$, leerNum, ponerValor, marcarError, toast, abrirModal, confirmar, activarGraficos, descargarArchivo,
} from './dom.js';
import { VERSION, CAMBIOS } from './changelog.js';
import { initHerramientas, abrirHerramienta, guardarFormsHerramientas } from './herramientas.js';
import { initActualizaciones } from './actualizaciones.js';

// Colores de acento disponibles.
const ACENTOS = [
  '#3d8bff', '#22c55e', '#a855f7', '#ef4444', '#f59e0b', '#14b8a6', '#ec4899', '#6366f1',
  '#0ea5e9', '#f97316', '#06b6d4', '#d946ef', '#84cc16', '#64748b',
];

const CLAVE_VERSION_VISTA = 'hipoteca_version_vista';
const CLAVE_FORM_PENDIENTE = 'hipoteca_form_pendiente';

// ---------------------------------------------------------------------------
//  Estado de la aplicación
// ---------------------------------------------------------------------------
const estado = {
  ajustes: { ...AJUSTES_DEFAULT },
  tipo: 'fija',
  euribor: null,          // Euríbor a aplicar (BCE o manual)
  vista: 'calcular',
  ultimoResultado: null,  // último cálculo mostrado
  editando: null,         // { id, nombre, banco, notas, creada } de la guardada abierta
  trayectoria: [],        // Euríbor año a año (valores o null)
  seleccionComparar: new Set(),
  comparadorIniciado: false,
  historicoEuribor: null,
  serieEuribor: null,     // Map 'AAAA-MM' → Euríbor medio del mes (BCE, desde 1999)
  seriePuntos: null,
  serieCargando: null,    // promesa de la descarga en curso
  tinRevisiones: {},      // 'AAAA-MM' de la revisión → TIN de la carta del banco
  euriborGuardado: {},    // 'AAAA-MM' de referencia → Euríbor guardado (sin conexión)
  revisionesAbiertas: false,
  aportaciones: [],       // aportaciones extra tal como están en el formulario
  filtroGuardadas: { texto: '', tipo: 'todas' },
};

// ---------------------------------------------------------------------------
//  Tema y acento
// ---------------------------------------------------------------------------
const mqClaro = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

function temaEfectivo() {
  const t = estado.ajustes.tema;
  if (t === 'claro' || t === 'oscuro') return t;
  return mqClaro && mqClaro.matches ? 'claro' : 'oscuro';
}

function aplicarTema() {
  const efectivo = temaEfectivo();
  document.documentElement.setAttribute('data-tema', efectivo);
  $('meta[name="theme-color"]')?.setAttribute('content', efectivo === 'claro' ? '#f4f5f8' : '#0b0d12');
  $$('#segTema .seg').forEach((b) => b.classList.toggle('activa', b.dataset.tema === (estado.ajustes.tema || 'auto')));
  try { localStorage.setItem('hipoteca_tema', estado.ajustes.tema || 'auto'); } catch { /* ignorar */ }
}

function hexARgb(hex) {
  const m = String(hex).replace('#', '').match(/.{2}/g);
  if (!m || m.length < 3) return '61, 139, 255';
  return m.slice(0, 3).map((x) => parseInt(x, 16)).join(', ');
}

function aplicarAcento() {
  const ac = estado.ajustes.acento;
  document.documentElement.style.setProperty('--acento', ac);
  document.documentElement.style.setProperty('--acento-rgb', hexARgb(ac));
  $$('#acentos .acento-opt').forEach((o) => {
    const sel = o.dataset.color === ac;
    o.classList.toggle('sel', sel);
    o.setAttribute('aria-pressed', String(sel));
  });
  try { localStorage.setItem('hipoteca_acento', ac); } catch { /* ignorar */ }
}

async function persistirAjustes() {
  try { await guardarAjustes(estado.ajustes); } catch { /* ignorar */ }
}

// ---------------------------------------------------------------------------
//  Navegación
// ---------------------------------------------------------------------------
const TITULOS = {
  calcular: 'Calcular',
  herramientas: 'Utilidades',
  asequibilidad: '¿Cuánto me prestan?',
  cambio: 'Cambiar de hipoteca',
  invertir: 'Amortizar o invertir',
  guardadas: 'Guardadas',
  comparar: 'Comparar',
  ajustes: 'Ajustes',
};
const SUBVISTAS = { asequibilidad: 'herramientas', cambio: 'herramientas', invertir: 'herramientas' };

let destinoTrasAtras = null;

function navegar(vista, { historial = true } = {}) {
  if (!TITULOS[vista]) vista = 'calcular';
  const anterior = estado.vista;
  // Salir de una subvista a otra pestaña: primero se deshace la entrada que se
  // apiló al entrar (si no, «atrás» volvería a Utilidades en vez de salir).
  if (historial && SUBVISTAS[anterior] && !SUBVISTAS[vista] && history.state?.vista === anterior) {
    destinoTrasAtras = vista;
    history.back();
    return;
  }
  estado.vista = vista;
  const pestana = SUBVISTAS[vista] || vista;
  $$('.vista').forEach((v) => v.classList.toggle('activa', v.id === `vista-${vista}`));
  $$('.nav-item').forEach((n) => {
    const activa = n.dataset.vista === pestana;
    n.classList.toggle('activa', activa);
    if (activa) n.setAttribute('aria-current', 'page'); else n.removeAttribute('aria-current');
  });
  $('#tituloVista').textContent = TITULOS[vista];
  $('#btnAtras').hidden = !SUBVISTAS[vista];
  $('.topbar').classList.toggle('en-subvista', !!SUBVISTAS[vista]);
  window.scrollTo({ top: 0, behavior: 'auto' });

  // Historial: las subvistas se apilan para que el gesto «atrás» vuelva a Herramientas.
  if (historial) {
    if (SUBVISTAS[vista] && !SUBVISTAS[anterior]) history.pushState({ vista }, '');
    else history.replaceState({ vista }, '');
  }

  if (vista === 'guardadas') pintarGuardadas();
  if (vista === 'comparar') pintarComparador();
  if (vista === 'ajustes') { refrescarAlmacenamiento(); cargarGraficoEuribor(); }
  if (SUBVISTAS[vista]) abrirHerramienta(vista);
}

window.addEventListener('popstate', (e) => {
  if (destinoTrasAtras) {
    const d = destinoTrasAtras;
    destinoTrasAtras = null;
    navegar(d, { historial: false });
    history.replaceState({ vista: d }, '');
    return;
  }
  const destino = e.state?.vista || (SUBVISTAS[estado.vista] ? 'herramientas' : 'calcular');
  navegar(destino, { historial: false });
});

// ---------------------------------------------------------------------------
//  Euríbor
// ---------------------------------------------------------------------------
function actualizarChipEuribor() {
  $('#chipEuriborValor').textContent = estado.euribor == null ? 'n/d' : pct(estado.euribor, 3);
}

/**
 * Rellena los campos de Euríbor del formulario. Solo pisa los que están vacíos
 * o que se rellenaron automáticamente (data-auto); nunca lo que escribió el
 * usuario ni el valor de una hipoteca guardada.
 */
function prellenarEuriborEnFormulario() {
  if (estado.euribor == null) return;
  $$('.campo-euribor').forEach((el) => {
    if (el.value === '' || el.dataset.auto === '1') {
      el.value = String(estado.euribor);
      el.dataset.auto = '1';
    }
  });
  actualizarPistaEuribor();
}

/** Aviso cuando el Euríbor del formulario no es el último disponible. */
function actualizarPistaEuribor() {
  const pista = $('#pistaEuribor');
  if (!pista) return;
  const id = estado.tipo === 'mixta' ? 'euriborMixta' : 'euriborVariable';
  const el = document.getElementById(id);
  const v = leerNum(id);
  const mostrar = estado.tipo !== 'fija' && estado.euribor != null && v != null && el?.dataset.auto !== '1' && Math.abs(v - estado.euribor) > 0.0005;
  pista.hidden = !mostrar;
  if (mostrar) {
    pista.innerHTML = `Usas un Euríbor del ${esc(pct(v, 3))}; el último es ${esc(pct(estado.euribor, 3))}. <button type="button" class="btn-enlace" id="btnUsarEuriborActual">Usar el último</button>`;
    $('#btnUsarEuriborActual', pista).addEventListener('click', () => {
      $$('.campo-euribor').forEach((c) => { c.value = String(estado.euribor); c.dataset.auto = '1'; });
      actualizarPistaEuribor();
    });
  }
}

function fijarEuribor(valor, info) {
  estado.euribor = valor;
  estado.euriborInfo = info;
  actualizarChipEuribor();
  prellenarEuriborEnFormulario();
  const auto = $('#ajusteEuriborAuto');
  if (auto) {
    const cache = leerEuriborCache();
    auto.textContent = cache ? `${pct(cache.valor, 3)}${cache.periodo ? ` · ${mesLargo(cache.periodo)}` : ''}` : 'no disponible';
  }
}

async function inicializarEuribor() {
  const resuelto = resolverEuribor(estado.ajustes);
  fijarEuribor(resuelto.valor, { fuente: resuelto.fuente, periodo: resuelto.periodo });
  if (!estado.ajustes.usarEuriborManual) {
    try {
      const bce = await fetchEuriborBCE();
      if (!estado.ajustes.usarEuriborManual) fijarEuribor(bce.valor, { fuente: 'BCE', periodo: bce.periodo });
    } catch { /* sin conexión: nos quedamos con la caché */ }
  }
}

function fijarSerie(puntos) {
  estado.seriePuntos = puntos;
  estado.serieEuribor = new Map(puntos.map((p) => [p.periodo, p.valor]));
}

/**
 * Asegura la serie histórica del Euríbor (para las revisiones reales). Usa la
 * caché y solo la descarga si falta o está desactualizada (o si se fuerza).
 * Al llegar datos nuevos repinta las revisiones y, si hay un cálculo que las
 * usa, lo rehace.
 */
function asegurarSerie(forzar = false) {
  if (estado.serieCargando) return estado.serieCargando;
  const cache = leerSerieCache();
  if (cache && !estado.serieEuribor) fijarSerie(cache.puntos);
  if (!forzar && !serieDesactualizada(cache)) return Promise.resolve(true);
  estado.serieCargando = fetchSerieEuribor()
    .then((puntos) => {
      fijarSerie(puntos);
      pintarRevisiones();
      if (estado.ultimoResultado?.cfg.euriborReal) {
        const { cfg, error } = leerFormulario();
        if (!error && !validarConfig(cfg)) calcularYMostrar({ desplazar: false });
      }
      return true;
    })
    .catch(() => false)
    .finally(() => { estado.serieCargando = null; pintarRevisiones(); });
  return estado.serieCargando;
}

async function cargarGraficoEuribor(forzar = false) {
  const cont = $('#graficoEuribor');
  if (!cont) return;
  if (!forzar && !estado.historicoEuribor && estado.seriePuntos?.length >= 36) {
    estado.historicoEuribor = estado.seriePuntos.slice(-36);
  }
  if (estado.historicoEuribor && !forzar) {
    cont.innerHTML = graficoHistoricoEuribor(estado.historicoEuribor);
    activarGraficos(cont);
    return;
  }
  cont.innerHTML = '<p class="muted">Cargando histórico…</p>';
  try {
    estado.historicoEuribor = await fetchHistoricoEuribor(36);
    cont.innerHTML = graficoHistoricoEuribor(estado.historicoEuribor);
    activarGraficos(cont);
  } catch {
    cont.innerHTML = '<p class="muted">No se pudo cargar el histórico (sin conexión).</p>';
  }
}

// ---------------------------------------------------------------------------
//  Formulario: tipo, opciones y Euríbor año a año
// ---------------------------------------------------------------------------
function cambiarTipo(tipo) {
  estado.tipo = tipo;
  $$('#segTipo .seg').forEach((b) => {
    const a = b.dataset.tipo === tipo;
    b.classList.toggle('activa', a);
    b.setAttribute('aria-checked', String(a));
  });
  $$('.grupo-tipo').forEach((g) => g.classList.toggle('oculto', g.dataset.grupo !== tipo));
  $$('.opcion[data-tipos]').forEach((o) => o.classList.toggle('oculto', !o.dataset.tipos.split(' ').includes(tipo)));
  $('.nota-variable').classList.toggle('oculto', tipo === 'fija');
  $('.campo-revision').classList.toggle('oculto', tipo === 'fija');
  $('#promoTitulo').textContent = tipo === 'variable' ? 'Primer periodo a tipo fijo' : 'Tipo de entrada';
  $('#promoDesc').textContent = tipo === 'variable' ? 'Meses a TIN fijo antes de pasar a Euríbor + diferencial' : 'TIN reducido los primeros meses';
  actualizarPistaEuribor();
  pintarRevisiones();
}

/** Muestra u oculta el cuerpo de cada opción según su interruptor. */
function sincronizarOpciones() {
  $$('.opcion').forEach((op) => {
    const chk = $('.opcion-cab input[type="checkbox"]', op);
    const on = !!chk?.checked;
    op.classList.toggle('activa', on);
    const cuerpo = $('.opcion-cuerpo', op);
    if (cuerpo) cuerpo.hidden = !on;
  });
}

function activarSegmentado(contenedor, atributo, valor) {
  $$('.seg', contenedor).forEach((s) => s.classList.toggle('activa', s.dataset[atributo] === String(valor)));
}

// ---------------------------------------------------------------------------
//  Hipoteca en curso: revisiones ya producidas (Euríbor real del BCE)
// ---------------------------------------------------------------------------
const CHEVRON = '<svg class="chevron" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 10l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Fecha de firma si «Hipoteca en curso» está activa y es válida; si no, null. */
function firmaActiva() {
  const f = $('#fechaFirma').value;
  return $('#cursoActiva').checked && parsearMes(f) ? f : null;
}

/** ¿Usa el formulario el Euríbor real en las revisiones pasadas? */
function usaEuriborReal() {
  return estado.tipo !== 'fija' && !!firmaActiva() && $('#euriborRealActiva').checked;
}

/**
 * Revisiones ya producidas según el formulario, con su Euríbor de referencia
 * (BCE, o el guardado si no hay conexión) y el TIN corregido a mano.
 * Devuelve null si no aplica.
 */
function datosRevisiones() {
  if (!usaEuriborReal()) return null;
  const tipo = estado.tipo;
  const cfg = {
    tipo,
    fechaFirma: firmaActiva(),
    revisionMeses: Number($('#segRevision .seg.activa')?.dataset.revision || 12),
    anosVariable: leerNum('anosVariable'),
    anosMixtaFija: leerNum('anosMixtaFija'),
    anosMixtaVariable: leerNum('anosMixtaVariable'),
    promoActiva: tipo === 'variable' && $('#promoActiva').checked,
    promoMeses: leerNum('promoMeses'),
  };
  const desfase = Number($('#desfaseEuribor').value) || 2;
  const dif = leerNum(tipo === 'mixta' ? 'diferencialMixtaVariable' : 'diferencialVariable');
  return revisionesPasadas(cfg, mesActual(), desfase).map((r) => {
    const bce = estado.serieEuribor?.get(r.referencia);
    const guardado = estado.euriborGuardado[r.referencia];
    const euribor = Number.isFinite(bce) ? bce : (Number.isFinite(guardado) ? guardado : null);
    const tin = estado.tinRevisiones[r.fecha];
    return {
      ...r,
      euribor,
      origen: Number.isFinite(bce) ? 'bce' : (euribor != null ? 'guardado' : null),
      tin: Number.isFinite(tin) ? tin : null,
      tinCalculado: euribor != null && dif != null ? tipoAplicado(dif, euribor) : null,
    };
  });
}

const fmtTin = (v) => v.toFixed(2).replace('.', ',');

function pintarRevisiones() {
  const bloque = $('#bloqueRevisiones');
  const cont = $('#listaRevisiones');
  if (!bloque || !cont) return;
  bloque.hidden = !$('#euriborRealActiva').checked;
  // Primero la serie (de la caché, al momento; del BCE, en segundo plano).
  if (usaEuriborReal() && !estado.serieEuribor && !estado.serieCargando) asegurarSerie();
  const revs = datosRevisiones();
  if (!revs) { cont.innerHTML = ''; return; }
  if (!revs.length) {
    cont.innerHTML = '<p class="nota">Todavía no ha habido ninguna revisión del tipo variable.</p>';
    return;
  }
  const faltan = revs.filter((r) => r.euribor == null && r.tin == null).length;
  const manuales = revs.filter((r) => r.tin != null).length;
  const guardados = revs.filter((r) => r.origen === 'guardado').length;
  const estadoSerie = estado.serieCargando ? 'Cargando el histórico del BCE…'
    : faltan ? `${faltan} sin dato: se usa el Euríbor actual`
      : guardados ? 'Euríbor guardado (sin conexión con el BCE)' : 'Euríbor del BCE';
  const filas = revs.map((r) => {
    const sub = r.euribor != null
      ? `Euríbor ${mesCorto(r.referencia)}: ${pct(r.euribor, 3)}`
      : '<span class="rev-falta">Sin dato del BCE</span>';
    return `
      <div class="rev-fila">
        <div class="rev-txt"><strong>${mesMedio(r.fecha)}</strong><small>${sub}</small></div>
        <div class="input-sufijo rev-input ${r.tin != null ? 'manual' : ''}">
          <input id="rev${r.k}" data-fecha="${r.fecha}" type="number" inputmode="decimal" step="0.01" min="0"
            aria-label="TIN aplicado en la revisión de ${mesLargo(r.fecha)}"
            placeholder="${r.tinCalculado != null ? fmtTin(r.tinCalculado) : 'TIN'}" value="${r.tin != null ? String(r.tin) : ''}" />
          <span class="sufijo">%</span>
        </div>
      </div>`;
  }).join('');
  cont.innerHTML = `
    <details class="revisiones" ${estado.revisionesAbiertas ? 'open' : ''}>
      <summary><span>${revs.length} ${revs.length === 1 ? 'revisión pasada' : 'revisiones pasadas'}<small>${estadoSerie}${manuales ? ` · ${manuales} con TIN de tu carta` : ''}</small></span>${CHEVRON}</summary>
      <div class="revisiones-cuerpo">
        ${filas}
        <div class="rev-pie"><span>A la derecha, el TIN aplicado: déjalo vacío para usar diferencial + Euríbor o escribe el de tu carta.</span>
          <button type="button" class="btn-enlace" id="btnSerieBCE">Actualizar del BCE</button></div>
      </div>
    </details>`;
  const det = $('details', cont);
  det.addEventListener('toggle', () => { estado.revisionesAbiertas = det.open; });
  $$('input', cont).forEach((inp) => inp.addEventListener('input', () => {
    const v = parseFloat(inp.value);
    if (Number.isFinite(v)) estado.tinRevisiones[inp.dataset.fecha] = v;
    else delete estado.tinRevisiones[inp.dataset.fecha];
    inp.parentElement.classList.toggle('manual', Number.isFinite(v));
  }));
  $('#btnSerieBCE', cont).addEventListener('click', async () => {
    const descarga = asegurarSerie(true);
    pintarRevisiones(); // «Cargando…»
    const ok = await descarga;
    toast(ok ? 'Histórico del Euríbor actualizado' : 'No se pudo conectar con el BCE');
  });
}

let repintadoPendiente = false;
function pintarRevisionesDiferido() {
  if (repintadoPendiente) return;
  repintadoPendiente = true;
  requestAnimationFrame(() => { repintadoPendiente = false; pintarRevisiones(); });
}

// ---------------------------------------------------------------------------
//  Amortización anticipada: lista de aportaciones
// ---------------------------------------------------------------------------
const nuevaAportacion = () => ({ importe: null, periodicidad: 'unica', modo: 'plazo', comisionPct: null, cuandoMes: null, cuandoFecha: null });

/** Aportación guardada (motor) → estado del formulario. */
function aportacionAFormulario(a) {
  return {
    importe: a.importe,
    periodicidad: a.periodicidad,
    modo: a.modo,
    comisionPct: a.comisionPct || null,
    cuandoMes: a.periodicidad === 'unica' ? a.mes : a.desde,
    cuandoFecha: a.fecha || null,
  };
}

const PERIODICIDADES = [['unica', 'Única'], ['mensual', 'Mensual'], ['anual', 'Anual']];
const MODOS = [['plazo', 'Plazo'], ['cuota', 'Cuota']];

function pintarAportaciones() {
  const cont = $('#listaAportaciones');
  if (!cont) return;
  if (!estado.aportaciones.length) estado.aportaciones = [nuevaAportacion()];
  const firma = firmaActiva();
  const n = estado.aportaciones.length;
  // Con fecha de firma se trabaja con fechas: se rellenan las que solo tenían mes.
  if (firma) {
    estado.aportaciones.forEach((a) => {
      if (!a.cuandoFecha && a.cuandoMes >= 1) a.cuandoFecha = sumarMeses(firma, a.cuandoMes);
    });
  }
  const seg = (attr, opciones, valor) => `
    <div class="segmented compacto ancho" data-seg="${attr}">
      ${opciones.map(([v, t]) => `<button type="button" class="seg ${v === valor ? 'activa' : ''}" data-valor="${v}">${t}</button>`).join('')}
    </div>`;
  cont.innerHTML = estado.aportaciones.map((a, i) => {
    const unica = a.periodicidad === 'unica';
    const etqCuando = firma ? (unica ? 'Fecha' : 'Desde') : (unica ? 'Mes de la aportación' : 'A partir del mes');
    const cuando = firma
      ? `<input id="apCuando${i}" data-campo="cuandoFecha" class="input-simple" type="month" placeholder="AAAA-MM" value="${esc(a.cuandoFecha || '')}" />`
      : `<div class="input-sufijo"><input id="apCuando${i}" data-campo="cuandoMes" type="number" inputmode="numeric" min="1" step="1" placeholder="${unica ? 12 : 1}" value="${a.cuandoMes ?? ''}" /><span class="sufijo">mes</span></div>`;
    return `
      <div class="aportacion" data-i="${i}">
        <div class="aportacion-cab"><strong>${n > 1 ? `Aportación ${i + 1}` : 'Aportación'}</strong>
          ${n > 1 ? `<button type="button" class="btn-mini btn-quitar" data-quitar="${i}" aria-label="Quitar la aportación ${i + 1}">Quitar</button>` : ''}</div>
        <div class="campo">
          <label for="apImporte${i}">${unica ? 'Importe' : 'Importe de cada aportación'}</label>
          <div class="input-sufijo"><input id="apImporte${i}" data-campo="importe" type="number" inputmode="decimal" min="0" step="500" placeholder="10000" value="${a.importe ?? ''}" /><span class="sufijo">€</span></div>
        </div>
        <div class="campo"><label>Periodicidad</label>${seg('periodicidad', PERIODICIDADES, a.periodicidad)}</div>
        <div class="fila ${firma ? 'fila-fecha' : ''}">
          <div class="campo"><label for="apCuando${i}">${etqCuando}</label>${cuando}</div>
          <div class="campo">
            <label for="apComision${i}">Comisión</label>
            <div class="input-sufijo"><input id="apComision${i}" data-campo="comisionPct" type="number" inputmode="decimal" min="0" step="0.05" placeholder="0" value="${a.comisionPct ?? ''}" /><span class="sufijo">%</span></div>
          </div>
        </div>
        <div class="campo"><label>¿Qué reducir?</label>${seg('modo', MODOS, a.modo)}</div>
      </div>`;
  }).join('');

  $$('.aportacion', cont).forEach((card) => {
    const a = estado.aportaciones[Number(card.dataset.i)];
    $$('input[data-campo]', card).forEach((inp) => inp.addEventListener('input', () => {
      const campo = inp.dataset.campo;
      if (campo === 'cuandoFecha') a.cuandoFecha = inp.value || null;
      else {
        const v = parseFloat(inp.value);
        a[campo] = Number.isFinite(v) ? v : null;
      }
    }));
    $$('[data-seg] .seg', card).forEach((b) => b.addEventListener('click', () => {
      a[b.closest('[data-seg]').dataset.seg] = b.dataset.valor;
      pintarAportaciones();
    }));
    $('[data-quitar]', card)?.addEventListener('click', () => {
      estado.aportaciones.splice(Number(card.dataset.i), 1);
      pintarAportaciones();
    });
  });
}

function pintarTrayectoria() {
  const n = estado.trayectoria.length;
  $('#trayLista').innerHTML = estado.trayectoria.map((v, i) => `
    <div class="campo tray-fila">
      <label for="tray${i}">${i === n - 1 && n > 1 ? `Año ${i + 1} en adelante` : `Año ${i + 1}`}</label>
      <div class="input-sufijo">
        <input id="tray${i}" data-i="${i}" type="number" inputmode="decimal" step="0.01" value="${v == null ? '' : String(v)}" placeholder="2,20" />
        <span class="sufijo">%</span>
      </div>
    </div>`).join('');
  $('#trayQuitar').disabled = n <= 1;
  $$('#trayLista input').forEach((inp) => inp.addEventListener('input', () => {
    const val = parseFloat(inp.value);
    estado.trayectoria[Number(inp.dataset.i)] = Number.isFinite(val) ? val : null;
  }));
}

function euriborDelFormulario() {
  return leerNum(estado.tipo === 'mixta' ? 'euriborMixta' : 'euriborVariable') ?? estado.euribor;
}

// ---------------------------------------------------------------------------
//  Formulario → configuración
// ---------------------------------------------------------------------------
const CAMPO_A_ID = {
  capital: 'capital', tinFija: 'tinFija', anosFija: 'anosFija',
  diferencialVariable: 'diferencialVariable', anosVariable: 'anosVariable',
  tinMixtaFija: 'tinMixtaFija', anosMixtaFija: 'anosMixtaFija',
  diferencialMixtaVariable: 'diferencialMixtaVariable', anosMixtaVariable: 'anosMixtaVariable',
  promoMeses: 'promoMeses', promoTin: 'promoTin', fechaFirma: 'fechaFirma',
  taeObjetivo: 'taeObjetivo', bonifIncremento: 'bonifIncremento',
};

function idDeCampo(campo, err = {}) {
  if (campo === 'euribor') return estado.tipo === 'mixta' ? 'euriborMixta' : 'euriborVariable';
  if (campo === 'revisiones') {
    estado.revisionesAbiertas = true;
    $('#listaRevisiones details')?.setAttribute('open', '');
    return `rev${err.indice ?? 0}`;
  }
  if (campo === 'euriborAnual') {
    const i = estado.trayectoria.findIndex((v) => v == null);
    return `tray${Math.max(0, i)}`;
  }
  return CAMPO_A_ID[campo] || campo;
}

/** Lee el formulario. Los campos vacíos quedan en null para poder validarlos. */
function leerFormulario() {
  const tipo = estado.tipo;
  const cfg = {
    tipo,
    capital: leerNum('capital'),
    comisionAperturaPct: leerNum('comisionApertura') ?? 0,
    gastosVinculadosAnuales: leerNum('gastosVinculados') ?? 0,
  };

  if (tipo === 'fija') {
    cfg.tinFija = leerNum('tinFija');
    cfg.anosFija = leerNum('anosFija');
  } else if (tipo === 'variable') {
    cfg.diferencialVariable = leerNum('diferencialVariable');
    cfg.euribor = leerNum('euriborVariable') ?? estado.euribor;
    cfg.anosVariable = leerNum('anosVariable');
  } else {
    cfg.tinMixtaFija = leerNum('tinMixtaFija');
    cfg.anosMixtaFija = leerNum('anosMixtaFija');
    cfg.diferencialMixtaVariable = leerNum('diferencialMixtaVariable');
    cfg.euribor = leerNum('euriborMixta') ?? estado.euribor;
    cfg.anosMixtaVariable = leerNum('anosMixtaVariable');
  }

  if ($('#promoActiva').checked && tipo !== 'mixta') {
    cfg.promoActiva = true;
    cfg.promoMeses = leerNum('promoMeses');
    cfg.promoTin = leerNum('promoTin');
  }
  if ($('#trayActiva').checked && tipo !== 'fija') cfg.euriborAnual = [...estado.trayectoria];
  let error = null;
  if ($('#cursoActiva').checked) {
    const fecha = $('#fechaFirma').value;
    if (fecha) cfg.fechaFirma = fecha;
    else error = { id: 'fechaFirma', msg: 'Indica el mes de la firma.' };
    if (tipo !== 'fija') {
      cfg.revisionMeses = Number($('#segRevision .seg.activa')?.dataset.revision || 12);
      const revs = datosRevisiones();
      if (revs) {
        cfg.euriborReal = true;
        cfg.desfaseEuribor = Number($('#desfaseEuribor').value) || 2;
        if (revs.length) cfg.revisiones = revs.map((r) => ({ fecha: r.fecha, referencia: r.referencia, euribor: r.euribor, tin: r.tin }));
      }
    }
  }
  if ($('#bonifActiva').checked) {
    cfg.bonifActiva = true;
    cfg.bonifIncremento = leerNum('bonifIncremento');
  }
  if ($('#taeActiva').checked) {
    cfg.taeActiva = true;
    cfg.taeObjetivo = leerNum('taeObjetivo');
  }

  let datosVivienda = null;
  if ($('#viviendaActiva').checked) {
    const valorInmueble = leerNum('valorInmueble');
    if (!(valorInmueble > 0)) error = error || { id: 'valorInmueble', msg: 'Introduce el precio de la vivienda.' };
    else {
      datosVivienda = {
        valorInmueble,
        ccaaId: parseInt($('#ccaa').value, 10) || CCAA_MADRID,
        obraNueva: $('#obraNueva').checked,
        viviendaHabitual: $('#viviendaHabitual').checked,
      };
      const tasacion = leerNum('tasacion');
      if (tasacion != null && tasacion >= 0) datosVivienda.tasacion = tasacion;
      const comprador = sanearComprador({
        edad: leerNum('compEdad'),
        discapacidad: Number($('#compDiscapacidad').value) || 0,
        familiaNumerosa: $('#compFamiliaNumerosa').checked,
        monoparental: $('#compMonoparental').checked,
        viviendaProtegida: $('#compProtegida').checked,
        rural: $('#compRural').checked,
      });
      if (comprador) datosVivienda.comprador = comprador;
    }
  }

  let amort = null;
  if ($('#amortActiva').checked) {
    const firma = firmaActiva();
    amort = [];
    estado.aportaciones.forEach((a, i) => {
      const nombre = estado.aportaciones.length > 1 ? `la aportación ${i + 1}` : 'la aportación';
      if (!(a.importe > 0)) { error = error || { id: `apImporte${i}`, msg: `Introduce el importe de ${nombre}.` }; return; }
      let mes = a.cuandoMes;
      let fecha = null;
      if (firma) {
        if (!parsearMes(a.cuandoFecha)) { error = error || { id: `apCuando${i}`, msg: `Indica la fecha de ${nombre} (AAAA-MM).` }; return; }
        fecha = a.cuandoFecha;
        mes = mesesEntre(firma, fecha);
        if (mes < 1) { error = error || { id: `apCuando${i}`, msg: `La fecha de ${nombre} es anterior a la primera cuota.` }; return; }
      }
      if (!(mes >= 1)) mes = a.periodicidad === 'unica' ? 12 : 1;
      const x = { importe: a.importe, periodicidad: a.periodicidad, modo: a.modo, comisionPct: a.comisionPct ?? 0 };
      if (a.periodicidad === 'unica') x.mes = Math.round(mes); else x.desde = Math.round(mes);
      if (fecha) x.fecha = fecha;
      amort.push(x);
    });
  }

  return { cfg, datosVivienda, amort, error };
}

function mostrarError(e) {
  toast(e.msg);
  marcarError(e.id);
}

// ---------------------------------------------------------------------------
//  Cálculo y resultados
// ---------------------------------------------------------------------------
/**
 * Quita los resultados mostrados. Se usa cuando el formulario deja de ser
 * válido: así nunca quedan en pantalla (ni se pueden guardar o imprimir)
 * resultados que no corresponden a lo que hay escrito.
 */
function limpiarResultados() {
  estado.ultimoResultado = null;
  $('#resultados').innerHTML = '';
  quitarInforme();
}

function calcularYMostrar({ desplazar = true } = {}) {
  const { cfg, datosVivienda, amort, error } = leerFormulario();
  const errCfg = validarConfig(cfg);
  if (errCfg || error) {
    limpiarResultados();
    mostrarError(errCfg ? { id: idDeCampo(errCfg.campo, errCfg), msg: errCfg.msg } : error);
    return;
  }

  const res = calcularHipoteca(cfg);
  const fueraDePlazo = (amort || []).findIndex((a) => (a.periodicidad === 'unica' ? a.mes : a.desde) > res.mesesTotal);
  if (fueraDePlazo >= 0) {
    limpiarResultados();
    const a = amort[fueraDePlazo];
    const limite = cfg.fechaFirma ? mesLargo(sumarMeses(cfg.fechaFirma, res.mesesTotal)) : `el mes ${res.mesesTotal}`;
    mostrarError({ id: `apCuando${fueraDePlazo}`, msg: `${a.periodicidad === 'unica' ? 'La aportación' : 'El inicio de las aportaciones'} no puede ser después de ${limite}.` });
    return;
  }

  const escenarios = calcularEscenarios(cfg);
  const imp = impuestosDe(cfg, datosVivienda, res.comisionApertura);
  const bonificacion = cfg.bonifActiva ? calcularBonificacion(cfg) : null;
  const amortizacion = amort && amort.length ? simularAmortizacionAnticipada(cfg, amort) : null;
  const costeProductos = cfg.taeActiva ? deducirCosteProductos(cfg, cfg.taeObjetivo) : null;

  const filas = amortizacion ? amortizacion.filas : res.filasAmortizacion;
  const agrupar = (f) => (cfg.fechaFirma ? agruparPorAnosNaturales(f, cfg.fechaFirma) : agruparPorAnos(f));
  const anual = agrupar(filas);
  const anualBase = amortizacion ? agrupar(res.filasAmortizacion) : null;

  let enCurso = null;
  if (cfg.fechaFirma && parsearMes(cfg.fechaFirma)) {
    const situacion = situacionEnCurso(filas, cfg.capital, cfg.fechaFirma, mesActual());
    let revision = !situacion.sinEmpezar && !situacion.terminada && estado.euribor != null
      ? proximaRevision(cfg, filas, res.tramos, situacion.pagadas, estado.euribor, cfg.revisionMeses)
      : null;
    // Si el Euríbor de referencia de esa revisión ya está publicado, se usa ese.
    if (revision && cfg.euriborReal) {
      const referencia = sumarMeses(sumarMeses(cfg.fechaFirma, revision.mes - 1), -(cfg.desfaseEuribor || 2));
      const valor = estado.serieEuribor?.get(referencia);
      if (Number.isFinite(valor)) {
        revision = { ...proximaRevision(cfg, filas, res.tramos, situacion.pagadas, valor, cfg.revisionMeses), referencia };
      }
    }
    enCurso = { situacion, revision };
  }

  const inflacion = estado.ajustes.inflacion ?? AJUSTES_DEFAULT.inflacion;
  const enEurosDeHoy = { inflacion, valor: costeEnEurosDeHoy({ res, resumen: { gastosVinculados: res.gastosVinculados } }, inflacion) };

  estado.ultimoResultado = { cfg, res, imp, escenarios, bonificacion, amortizacion, costeProductos, enCurso, anual, anualBase, datosVivienda, amort, enEurosDeHoy };
  pintarResultados({ desplazar });
}

/** Pinta estado.ultimoResultado (sin volver a leer el formulario). */
function pintarResultados({ desplazar = false } = {}) {
  const datos = estado.ultimoResultado;
  if (!datos) return;
  quitarInforme();
  const cont = $('#resultados');
  cont.innerHTML = renderResultados(datos, { editando: !!estado.editando });
  $('#btnGuardar').addEventListener('click', () => guardarResultado(false));
  $('#btnGuardarComoNueva')?.addEventListener('click', () => guardarResultado(true));
  $('#btnNuevoCalculo').addEventListener('click', nuevoCalculo);
  $('#btnInforme').addEventListener('click', imprimirInforme);
  $('#btnUsarCoste')?.addEventListener('click', usarCosteEnGastosVinculados);
  bindControlesCuadro(cont);
  activarGraficos(cont);
  if (desplazar) cont.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function usarCosteEnGastosVinculados() {
  const cp = estado.ultimoResultado?.costeProductos;
  if (!cp || !cp.hayProductos) return;
  ponerValor('gastosVinculados', Math.round(cp.costeAnual));
  toast('Coste aplicado a productos vinculados');
  calcularYMostrar();
}

function bindControlesCuadro(cont) {
  $$('#cuadroVista .seg', cont).forEach((b) => b.addEventListener('click', () => {
    $$('#cuadroVista .seg', cont).forEach((s) => s.classList.toggle('activa', s === b));
    const mensual = b.dataset.cuadro === 'mensual';
    $('#cuadroAnual', cont).hidden = mensual;
    $('#cuadroMensual', cont).hidden = !mensual;
    if (mensual) $('#cuadroMensual .fila-hoy', cont)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }));
  $('#btnExportCuadro', cont)?.addEventListener('click', exportarCuadroCSV);
}

function exportarCuadroCSV() {
  const r = estado.ultimoResultado;
  if (!r) return;
  const filas = r.amortizacion ? r.amortizacion.filas : r.res.filasAmortizacion;
  const conExtra = !!r.amortizacion;
  const cab = ['Mes', ...(r.cfg.fechaFirma ? ['Fecha'] : []), 'Cuota', 'Intereses', 'Amortizado', ...(conExtra ? ['Aportación extra'] : []), 'Pendiente'];
  const n2 = (v) => (v || 0).toFixed(2).replace('.', ',');
  const lineas = [cab.join(';')];
  for (const f of filas) {
    const fecha = r.cfg.fechaFirma ? [sumarMesesCSV(r.cfg.fechaFirma, f.mes)] : [];
    lineas.push([f.mes, ...fecha, n2(f.cuota), n2(f.interes), n2(f.amortizado), ...(conExtra ? [n2(f.extra)] : []), n2(f.pendiente)].join(';'));
  }
  // BOM para que Excel detecte UTF-8; separador ; y coma decimal (formato español).
  descargarArchivo(`﻿${lineas.join('\n')}`, 'amortizacion.csv', 'text/csv;charset=utf-8;');
  toast('Cuadro exportado (CSV)');
}

function sumarMesesCSV(fecha, n) {
  const p = parsearMes(fecha);
  const total = p.a * 12 + (p.m - 1) + n;
  return `${String((total % 12) + 1).padStart(2, '0')}/${Math.floor(total / 12)}`;
}

function nuevoCalculo() {
  estado.editando = null;
  estado.ultimoResultado = null;
  $('#formHipoteca').reset();
  $$('.campo-euribor').forEach((el) => { delete el.dataset.auto; });
  $('#resultados').innerHTML = '';
  estado.trayectoria = [];
  pintarTrayectoria();
  estado.tinRevisiones = {};
  estado.euriborGuardado = {};
  estado.aportaciones = [nuevaAportacion()];
  activarSegmentado($('#segRevision'), 'revision', 12);
  cambiarTipo('fija');
  pintarAportaciones();
  aplicarDefaults();
  sincronizarOpciones();
  prellenarEuriborEnFormulario();
  actualizarBannerEdicion();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------------------------------------------------------------------------
//  Informe imprimible / PDF
// ---------------------------------------------------------------------------
// Mientras body tenga .con-informe, imprimir saca solo el informe (ver CSS).
// No se vacía en «afterprint»: en móvil puede dispararse antes de generar el PDF.
function quitarInforme() {
  document.body.classList.remove('con-informe');
  $('#informe').innerHTML = '';
}

function prepararInforme() {
  const r = estado.ultimoResultado;
  if (!r) return false;
  const ccaa = r.datosVivienda ? getCCAA(r.datosVivienda.ccaaId).nombre : '';
  const informe = $('#informe');
  informe.innerHTML = renderInforme({
    titulo: estado.editando ? estado.editando.nombre : `Hipoteca ${nombreTipo(r.cfg.tipo).toLowerCase()}`,
    subtitulo: estado.editando?.banco || 'Simulación',
    parametros: parametrosLegibles(r.cfg, r.datosVivienda, r.amort, ccaa),
    resultadosHTML: renderResultados(r, {}),
    version: VERSION,
  });
  $$('details', informe).forEach((d) => { d.open = true; });
  document.body.classList.add('con-informe');
  return true;
}

function imprimirInforme() {
  if (prepararInforme()) window.print();
}

// Ctrl+P o «Imprimir» del navegador: en Calcular con resultados, el informe;
// en cualquier otro caso, la vista actual tal cual.
window.addEventListener('beforeprint', () => {
  if (estado.vista === 'calcular' && estado.ultimoResultado) prepararInforme();
  else quitarInforme();
});

// ---------------------------------------------------------------------------
//  Guardar / editar
// ---------------------------------------------------------------------------
function pedirDatosGuardado(titulo, inicial, textoBoton) {
  return abrirModal({
    titulo,
    cuerpo: `
      <div class="campo"><label for="mNombre">Nombre</label>
        <input id="mNombre" class="input-simple" maxlength="80" value="${esc(inicial.nombre)}" placeholder="Ej.: BBVA fija 30 años" /></div>
      <div class="campo"><label for="mBanco">Banco <em>(opcional)</em></label>
        <input id="mBanco" class="input-simple" maxlength="60" value="${esc(inicial.banco || '')}" placeholder="Ej.: BBVA" /></div>
      <div class="campo"><label for="mNotas">Notas <em>(opcional)</em></label>
        <textarea id="mNotas" class="input-simple" rows="3" maxlength="500" placeholder="Condiciones, productos, contacto…">${esc(inicial.notas || '')}</textarea></div>`,
    botones: [
      { texto: 'Cancelar', valor: null },
      {
        texto: textoBoton,
        clase: 'btn-principal',
        valor: (f) => ({
          nombre: $('#mNombre', f).value.trim() || inicial.nombre,
          banco: $('#mBanco', f).value.trim(),
          notas: $('#mNotas', f).value.trim(),
        }),
      },
    ],
  });
}

async function guardarResultado(comoNueva) {
  const r = estado.ultimoResultado;
  if (!r) return;
  const sugerido = `Hipoteca ${nombreTipo(r.cfg.tipo).toLowerCase()} ${num(r.res.anosTotal)} años`;
  const actualizar = !!estado.editando && !comoNueva;
  const inicial = estado.editando
    ? { ...estado.editando, nombre: comoNueva ? `${estado.editando.nombre} (copia)` : estado.editando.nombre }
    : { nombre: sugerido, banco: '', notas: '' };
  const datos = await pedirDatosGuardado(actualizar ? 'Actualizar hipoteca' : 'Guardar hipoteca', inicial, actualizar ? 'Actualizar' : 'Guardar');
  if (!datos) return;

  const registro = {
    ...datos,
    config: r.cfg,
    datosVivienda: r.datosVivienda || null,
    amort: r.amort || null,
    creada: actualizar ? (estado.editando.creada || Date.now()) : Date.now(),
  };
  try {
    if (actualizar) {
      registro.id = estado.editando.id;
      await actualizarHipoteca(registro);
      toast('Hipoteca actualizada');
    } else {
      registro.id = await guardarHipoteca(registro);
      toast('Hipoteca guardada');
    }
    // Tras guardar, se sigue editando esa hipoteca (así «Actualizar» no duplica).
    estado.editando = { id: registro.id, nombre: registro.nombre, banco: registro.banco, notas: registro.notas, creada: registro.creada };
    actualizarBannerEdicion();
    pintarResultados();
  } catch {
    toast('No se pudo guardar');
  }
}

function actualizarBannerEdicion() {
  const b = $('#bannerEdicion');
  if (!b) return;
  b.hidden = !estado.editando;
  if (estado.editando) {
    $('#bannerEdicionNombre').textContent = estado.editando.nombre;
  }
  const notas = $('#bannerEdicionNotas');
  notas.textContent = estado.editando?.notas || '';
  notas.hidden = !estado.editando?.notas;
}

/** Edita nombre, banco y notas de la guardada abierta sin tocar su configuración. */
async function editarNotasGuardada() {
  const e = estado.editando;
  if (!e) return;
  const datos = await pedirDatosGuardado('Notas de la hipoteca', e, 'Guardar');
  if (!datos) return;
  try {
    const h = await obtenerHipoteca(e.id);
    if (!h) { toast('Esta hipoteca ya no existe'); return; }
    await actualizarHipoteca({ ...h, ...datos });
    estado.editando = { ...e, ...datos };
    actualizarBannerEdicion();
    toast('Notas guardadas');
  } catch {
    toast('No se pudieron guardar las notas');
  }
}

// ---------------------------------------------------------------------------
//  Cargar una configuración en el formulario
// ---------------------------------------------------------------------------
function aplicarConfigAlFormulario(cfg, datosVivienda, amort) {
  cambiarTipo(cfg.tipo);
  ponerValor('capital', cfg.capital);
  ponerValor('comisionApertura', cfg.comisionAperturaPct || '');
  ponerValor('gastosVinculados', cfg.gastosVinculadosAnuales || '');

  if (cfg.tipo === 'fija') {
    ponerValor('tinFija', cfg.tinFija); ponerValor('anosFija', cfg.anosFija);
  } else if (cfg.tipo === 'variable') {
    ponerValor('diferencialVariable', cfg.diferencialVariable);
    ponerValor('euriborVariable', cfg.euribor);
    ponerValor('anosVariable', cfg.anosVariable);
  } else {
    ponerValor('tinMixtaFija', cfg.tinMixtaFija); ponerValor('anosMixtaFija', cfg.anosMixtaFija);
    ponerValor('diferencialMixtaVariable', cfg.diferencialMixtaVariable);
    ponerValor('euriborMixta', cfg.euribor); ponerValor('anosMixtaVariable', cfg.anosMixtaVariable);
  }
  // El Euríbor de una guardada es un dato suyo: ese campo deja de rellenarse solo.
  const campoEur = cfg.tipo === 'variable' ? 'euriborVariable' : cfg.tipo === 'mixta' ? 'euriborMixta' : null;
  if (campoEur) delete document.getElementById(campoEur).dataset.auto;

  $('#promoActiva').checked = !!cfg.promoActiva && cfg.tipo !== 'mixta';
  ponerValor('promoMeses', cfg.promoActiva ? cfg.promoMeses : '');
  ponerValor('promoTin', cfg.promoActiva ? cfg.promoTin : '');

  const tray = Array.isArray(cfg.euriborAnual) ? cfg.euriborAnual : [];
  $('#trayActiva').checked = tray.length > 0 && cfg.tipo !== 'fija';
  estado.trayectoria = [...tray];
  pintarTrayectoria();

  $('#cursoActiva').checked = !!cfg.fechaFirma;
  $('#fechaFirma').value = cfg.fechaFirma || '';
  activarSegmentado($('#segRevision'), 'revision', cfg.revisionMeses === 6 ? 6 : 12);
  // Las guardadas en curso de antes de esta opción siguen como estaban (sin Euríbor real).
  $('#euriborRealActiva').checked = cfg.fechaFirma ? !!cfg.euriborReal : true;
  $('#desfaseEuribor').value = String([1, 2, 3].includes(cfg.desfaseEuribor) ? cfg.desfaseEuribor : 2);
  estado.tinRevisiones = {};
  estado.euriborGuardado = {};
  (Array.isArray(cfg.revisiones) ? cfg.revisiones : []).forEach((r) => {
    if (!r) return;
    if (Number.isFinite(r.tin) && r.fecha) estado.tinRevisiones[r.fecha] = r.tin;
    if (Number.isFinite(r.euribor) && r.referencia) estado.euriborGuardado[r.referencia] = r.euribor;
  });

  $('#viviendaActiva').checked = !!datosVivienda;
  if (datosVivienda) {
    ponerValor('valorInmueble', datosVivienda.valorInmueble);
    $('#ccaa').value = String(datosVivienda.ccaaId);
    $('#obraNueva').checked = !!datosVivienda.obraNueva;
    $('#viviendaHabitual').checked = !!datosVivienda.viviendaHabitual;
    ponerValor('tasacion', datosVivienda.tasacion ?? '');
    const c = datosVivienda.comprador || {};
    ponerValor('compEdad', c.edad ?? '');
    $('#compDiscapacidad').value = c.discapacidad >= 65 ? '65' : (c.discapacidad >= 33 ? '33' : '0');
    $('#compFamiliaNumerosa').checked = !!c.familiaNumerosa;
    $('#compMonoparental').checked = !!c.monoparental;
    $('#compProtegida').checked = !!c.viviendaProtegida;
    $('#compRural').checked = !!c.rural;
    $('#bloqueComprador').open = !!datosVivienda.comprador;
  }

  $('#bonifActiva').checked = !!cfg.bonifActiva;
  ponerValor('bonifIncremento', cfg.bonifActiva ? cfg.bonifIncremento : '');
  $('#taeActiva').checked = !!cfg.taeActiva;
  ponerValor('taeObjetivo', cfg.taeActiva ? cfg.taeObjetivo : '');

  const aportaciones = normalizarAportaciones(amort);
  $('#amortActiva').checked = aportaciones.length > 0;
  estado.aportaciones = aportaciones.map(aportacionAFormulario);

  sincronizarOpciones();
  actualizarPistaEuribor();
  pintarRevisiones();
  pintarAportaciones();
}

// ---------------------------------------------------------------------------
//  Vista: Guardadas
// ---------------------------------------------------------------------------
/** Recalcula una guardada (con su situación de hoy si tiene fecha de firma). */
function calcularGuardada(h) {
  try {
    const c = calcularRegistro(h);
    let situacion = null;
    if (h.config.fechaFirma) {
      const filas = normalizarAportaciones(h.amort).length ? simularAmortizacionAnticipada(h.config, h.amort).filas : c.res.filasAmortizacion;
      situacion = situacionEnCurso(filas, h.config.capital, h.config.fechaFirma, mesActual());
    }
    return { ...c, situacion };
  } catch {
    return null;
  }
}

const ORDENES = {
  reciente: (a, b) => (b.h.creada || 0) - (a.h.creada || 0),
  coste: (a, b) => a.c.resumen.importeFinal - b.c.resumen.importeFinal,
  cuota: (a, b) => a.c.resumen.cuotaPrimera - b.c.resumen.cuotaPrimera,
  tae: (a, b) => a.c.resumen.tae - b.c.resumen.tae,
  nombre: (a, b) => a.h.nombre.localeCompare(b.h.nombre, 'es'),
};

const normalizar = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

async function pintarGuardadas() {
  let lista;
  try { lista = await listarHipotecas(); } catch { lista = []; }
  estado.itemsGuardadas = lista.map((h) => ({ h, c: calcularGuardada(h) })).filter((x) => x.c);
  pintarListaGuardadas();
}

/** Pinta la lista con la búsqueda, el filtro y el orden actuales (sin recalcular). */
function pintarListaGuardadas() {
  const cont = $('#listaGuardadas');
  const items = estado.itemsGuardadas || [];
  $('#barraGuardadas').hidden = items.length < 2;
  $('#filtrosGuardadas').hidden = items.length < 3;
  if (!items.length) {
    cont.innerHTML = estadoVacio('Aún no tienes hipotecas guardadas. Calcula una y pulsa «Guardar» para tenerla aquí y compararla.',
      `<span class="vacio-icono">${ICONOS.casa}</span>`,
      '<button type="button" class="btn-secundario btn-auto" id="btnIrCalcular">Calcular una hipoteca</button>');
    $('#btnIrCalcular')?.addEventListener('click', () => navegar('calcular'));
    return;
  }
  const orden = estado.ajustes.ordenGuardadas || 'reciente';
  $('#ordenGuardadas').value = orden;

  const f = estado.filtroGuardadas;
  const q = normalizar(f.texto.trim());
  const visibles = items.filter(({ h }) => {
    if (f.tipo === 'curso' ? !h.config.fechaFirma : (f.tipo !== 'todas' && h.config.tipo !== f.tipo)) return false;
    return !q || normalizar(`${h.nombre} ${h.banco || ''} ${h.notas || ''}`).includes(q);
  }).sort(ORDENES[orden] || ORDENES.reciente);
  const filtrando = !!q || f.tipo !== 'todas';
  $('#cuentaGuardadas').textContent = filtrando ? `${visibles.length} de ${items.length}` : `${items.length} hipotecas`;

  if (!visibles.length) {
    cont.innerHTML = estadoVacio('Ninguna hipoteca coincide con la búsqueda.', '',
      '<button type="button" class="btn-secundario btn-auto" id="btnQuitarFiltros">Quitar filtros</button>');
    $('#btnQuitarFiltros').addEventListener('click', () => {
      estado.filtroGuardadas = { texto: '', tipo: 'todas' };
      $('#buscarGuardadas').value = '';
      sincronizarChipsFiltro();
      pintarListaGuardadas();
    });
    return;
  }
  cont.innerHTML = visibles.map(({ h, c }) => renderTarjetaGuardada(h, c)).join('');
  $$('.tarjeta-hipo', cont).forEach((tarjeta) => {
    const id = Number(tarjeta.dataset.id);
    $('[data-accion="ver"]', tarjeta).addEventListener('click', () => abrirGuardada(id));
    $('[data-accion="duplicar"]', tarjeta).addEventListener('click', () => duplicarGuardada(id));
    $('[data-accion="borrar"]', tarjeta).addEventListener('click', () => borrarGuardada(id));
  });
}

function sincronizarChipsFiltro() {
  $$('#filtroTipoGuardadas .filtro-chip').forEach((b) => {
    const activa = b.dataset.filtro === estado.filtroGuardadas.tipo;
    b.classList.toggle('activa', activa);
    b.setAttribute('aria-pressed', String(activa));
  });
}

async function abrirGuardada(id) {
  const h = await obtenerHipoteca(id);
  if (!h) return;
  aplicarConfigAlFormulario(h.config, h.datosVivienda, h.amort);
  estado.editando = { id, nombre: h.nombre, banco: h.banco || '', notas: h.notas || '', creada: h.creada };
  actualizarBannerEdicion();
  navegar('calcular');
  calcularYMostrar({ desplazar: false });
}

async function duplicarGuardada(id) {
  const h = await obtenerHipoteca(id);
  if (!h) return;
  const copia = { ...h, nombre: `${h.nombre} (copia)`, creada: Date.now() };
  delete copia.id;
  await guardarHipoteca(copia);
  toast('Hipoteca duplicada');
  pintarGuardadas();
}

async function borrarGuardada(id) {
  const h = await obtenerHipoteca(id);
  const ok = await confirmar('Borrar hipoteca', `¿Seguro que quieres borrar «${h?.nombre || 'esta hipoteca'}»? No se puede deshacer.`, { textoSi: 'Borrar', peligro: true });
  if (!ok) return;
  await borrarHipoteca(id);
  estado.seleccionComparar.delete(id);
  if (estado.editando?.id === id) { estado.editando = null; actualizarBannerEdicion(); pintarResultados(); }
  toast('Hipoteca borrada');
  pintarGuardadas();
}

// ---------------------------------------------------------------------------
//  Vista: Comparar (recalculado siempre con el motor actual)
// ---------------------------------------------------------------------------
async function pintarComparador() {
  const cont = $('#comparador');
  let lista;
  try { lista = await listarHipotecas(); } catch { lista = []; }
  lista = lista.filter((h) => calcularGuardada(h));

  if (lista.length < 2) {
    cont.innerHTML = estadoVacio(lista.length ? 'Guarda al menos otra hipoteca para poder compararlas.' : 'Guarda al menos dos hipotecas para compararlas.',
      `<span class="vacio-icono">${ICONOS.balanza}</span>`);
    return;
  }

  const ids = new Set(lista.map((h) => h.id));
  estado.seleccionComparar.forEach((id) => { if (!ids.has(id)) estado.seleccionComparar.delete(id); });
  if (!estado.comparadorIniciado) {
    estado.comparadorIniciado = true;
    if (!estado.seleccionComparar.size) lista.slice(0, 2).forEach((h) => estado.seleccionComparar.add(h.id));
  }

  // Color por entidad: posición en la lista completa (estable al filtrar).
  const ordenAlta = [...lista].sort((a, b) => (a.creada || 0) - (b.creada || 0));
  const slotDe = new Map();
  ordenAlta.forEach((h, i) => { if (i < 8) slotDe.set(h.id, i + 1); });

  const seleccionadas = lista.filter((h) => estado.seleccionComparar.has(h.id));
  // Más de 8 guardadas: las que no tienen color propio toman uno libre.
  const usados = new Set(seleccionadas.map((h) => slotDe.get(h.id)).filter(Boolean));
  seleccionadas.forEach((h) => {
    if (!slotDe.has(h.id)) {
      for (let s = 1; s <= 8; s++) if (!usados.has(s)) { slotDe.set(h.id, s); usados.add(s); break; }
    }
  });

  const contenido = seleccionadas.length >= 2
    ? controlesCriterio() + tablaComparativa(seleccionadas.map((h) => ({ h, c: calcularRegistro(h), slot: slotDe.get(h.id) || 1 })))
    : estadoVacio('Elige al menos dos hipotecas para compararlas.');

  cont.innerHTML = `
    <p class="muted ayuda-sel">Toca para elegir qué hipotecas comparar.</p>
    <div class="comparador-acciones">${renderPildoras(lista, estado.seleccionComparar)}</div>
    ${contenido}`;
  $$('.pildora-sel', cont).forEach((p) => p.addEventListener('click', () => {
    const id = Number(p.dataset.id);
    if (estado.seleccionComparar.has(id)) estado.seleccionComparar.delete(id);
    else estado.seleccionComparar.add(id);
    pintarComparador();
  }));
  $$('#segCriterio .seg', cont).forEach((b) => b.addEventListener('click', async () => {
    estado.ajustes.criterioComparar = b.dataset.criterio;
    await persistirAjustes();
    pintarComparador();
  }));
  $('#inflacionComparar', cont)?.addEventListener('change', async (e) => {
    const v = parseFloat(e.target.value);
    if (!Number.isFinite(v) || v < -5 || v > 20) { toast('Indica una inflación entre −5 % y 20 %'); return; }
    estado.ajustes.inflacion = v;
    await persistirAjustes();
    pintarComparador();
  });
  activarGraficos(cont);
}

const criterioComparar = () => (estado.ajustes.criterioComparar === 'hoy' ? 'hoy' : 'total');
const inflacionAjustes = () => (Number.isFinite(estado.ajustes.inflacion) ? estado.ajustes.inflacion : AJUSTES_DEFAULT.inflacion);

/** Selector del criterio del ganador (coste total o en euros de hoy). */
function controlesCriterio() {
  const hoy = criterioComparar() === 'hoy';
  return `
    <div class="criterio-comparar">
      <div class="segmented compacto ancho" id="segCriterio" role="radiogroup" aria-label="Decidir la más barata por">
        <button type="button" class="seg ${hoy ? '' : 'activa'}" data-criterio="total" role="radio" aria-checked="${!hoy}">Total pagado</button>
        <button type="button" class="seg ${hoy ? 'activa' : ''}" data-criterio="hoy" role="radio" aria-checked="${hoy}">En euros de hoy</button>
      </div>
      ${hoy ? `
      <div class="campo campo-inflacion">
        <label for="inflacionComparar">Inflación prevista</label>
        <div class="input-sufijo"><input id="inflacionComparar" type="number" inputmode="decimal" step="0.1" min="-5" max="20" value="${String(inflacionAjustes())}" /><span class="sufijo">%/año</span></div>
      </div>` : ''}
    </div>`;
}

function tablaComparativa(items) {
  const inflacion = inflacionAjustes();
  const r = items.map((x) => ({ ...x.c.resumen, enHoy: costeEnEurosDeHoy(x.c, inflacion) }));
  const n = items.length;
  const hoy = criterioComparar() === 'hoy';
  const minIdx = (vals) => {
    let mi = -1;
    let mv = Infinity;
    vals.forEach((v, i) => { if (Number.isFinite(v) && v < mv) { mv = v; mi = i; } });
    return mi;
  };
  const costes = r.map((x) => (hoy ? x.enHoy : x.importeFinal));
  const idxGanador = minIdx(costes);
  const ordenados = [...costes].sort((a, b) => a - b);
  const ahorro = ordenados[1] - ordenados[0];
  // ¿Cambia el ganador con el otro criterio? Se avisa (sin cambiar la elección).
  const idxOtro = minIdx(r.map((x) => (hoy ? x.importeFinal : x.enHoy)));
  const otroGana = idxOtro !== idxGanador && idxOtro >= 0;

  const veredicto = `
    <section class="card hero hero-si veredicto-comp">
      <span class="hero-etq">${hoy ? `Más barata en euros de hoy (inflación ${pct(inflacion, 1)})` : 'Más barata por coste total'}</span>
      <div class="hero-valor hero-nombre">${esc(items[idxGanador].h.nombre)}</div>
      <div class="hero-sub">${ahorro > 0.5 ? `${euro0(ahorro)} menos que la siguiente` : 'prácticamente empatada con la siguiente'}</div>
      ${otroGana ? `<div class="hero-sub">${hoy ? 'Por total pagado' : `En euros de hoy (inflación ${pct(inflacion, 1)})`} ganaría <strong>${esc(items[idxOtro].h.nombre)}</strong>.</div>` : ''}
    </section>`;

  const cls = (i, esMejor) => [esMejor ? 'mejor' : '', i === idxGanador ? 'col-ganador' : ''].filter(Boolean).join(' ');
  const fila = (etq, fmt, getter, { resaltar = false, delta = false } = {}) => {
    const vals = r.map(getter);
    const mejor = resaltar ? minIdx(vals) : -1;
    const minVal = mejor >= 0 ? vals[mejor] : null;
    const celdas = vals.map((v, i) => {
      if (v == null || !Number.isFinite(v)) return `<td class="${cls(i, false)}">—</td>`;
      const esMejor = i === mejor;
      const d = delta && minVal != null && !esMejor && v - minVal > 0.5 ? `<span class="cmp-delta">+${euro0(v - minVal)}</span>` : '';
      return `<td class="${cls(i, esMejor)}">${fmt(v)}${d}</td>`;
    }).join('');
    return `<tr><td>${etq}</td>${celdas}</tr>`;
  };
  const filaCuota = () => {
    const mejor = minIdx(r.map((x) => x.cuotaPrimera));
    return `<tr><td>Cuota</td>${r.map((x, i) => `<td class="${cls(i, i === mejor)}">${x.numTramos > 1 ? `${euro0(x.cuotaPrimera)}→${euro0(x.cuotaSegunda)}` : euro0(x.cuotaPrimera)}</td>`).join('')}</tr>`;
  };
  const filaTae = () => {
    const mejor = minIdx(r.map((x) => x.tae));
    return `<tr><td>TAE</td>${r.map((x, i) => `<td class="${cls(i, i === mejor)}">${pct(x.tae)}${x.productosDesdeTae ? '*' : ''}</td>`).join('')}</tr>`;
  };

  const hayComision = r.some((x) => x.comisionApertura > 0);
  const hayVinculados = r.some((x) => x.gastosVinculados > 0);
  const hayAhorro = r.some((x) => x.ahorroNecesario != null);
  const hayTae = r.some((x) => x.productosDesdeTae);
  const hayBanco = items.some((x) => x.h.banco);

  const cabecera = items.map(({ h, slot }, i) => `<th class="${i === idxGanador ? 'col-ganador' : ''}"><span class="cmp-muestra" style="background:var(--serie-${slot})"></span>${esc(h.nombre)}</th>`).join('');

  const datosCoste = items.map(({ h }, i) => ({
    nombre: h.nombre,
    capital: r[i].capital,
    totalIntereses: r[i].totalIntereses,
    extras: r[i].comisionApertura + r[i].gastosVinculados,
    costeTotal: r[i].importeFinal,
  }));
  const datosCuotas = items.map(({ h, c, slot }) => ({
    nombre: h.nombre,
    slot,
    cuotasAnuales: c.res.filasAmortizacion.filter((f) => (f.mes - 1) % 12 === 0).map((f) => f.cuota),
  }));

  return `
    ${n >= 2 ? veredicto : ''}
    <section class="card card-grafico">
      <h3 class="card-tit">Coste total</h3>
      ${graficoComparadorCoste(datosCoste)}
    </section>
    <section class="card card-grafico">
      <h3 class="card-tit">Cuota mensual por año</h3>
      ${graficoComparadorCuotas(datosCuotas)}
    </section>
    <div class="tabla-scroll tabla-comparar-wrap">
      <table class="tabla tabla-comparar">
        <thead><tr><th>Concepto</th>${cabecera}</tr></thead>
        <tbody>
          ${hayBanco ? `<tr><td>Banco</td>${items.map(({ h }, i) => `<td class="${cls(i, false)}">${esc(h.banco || '—')}</td>`).join('')}</tr>` : ''}
          <tr class="fila-tipo"><td>Tipo</td>${r.map((x, i) => `<td class="${cls(i, false)}">${nombreTipo(x.tipo)}</td>`).join('')}</tr>
          ${fila('Capital', euro0, (x) => x.capital)}
          ${fila('Plazo', (v) => `${num(v)} años`, (x) => x.anosTotal)}
          ${filaCuota()}
          ${hayComision ? fila('Comisión apertura', euro0, (x) => x.comisionApertura, { resaltar: true }) : ''}
          ${hayVinculados ? fila('Productos vinculados', euro0, (x) => x.gastosVinculados, { resaltar: true }) : ''}
          ${fila('Intereses', euro0, (x) => x.totalIntereses, { resaltar: true, delta: true })}
          ${fila('Coste total', euro0, (x) => x.importeFinal, { resaltar: true, delta: true })}
          ${fila(`En euros de hoy <small>(${pct(inflacion, 1)})</small>`, euro0, (x) => x.enHoy, { resaltar: true, delta: true })}
          ${filaTae()}
          ${hayAhorro ? fila('Ahorro necesario', euro0, (x) => x.ahorroNecesario, { resaltar: true, delta: true }) : ''}
        </tbody>
      </table>
    </div>
    <p class="muted nota-tabla">En verde, el mejor valor de cada fila; la columna resaltada es la de menor ${hoy ? 'coste en euros de hoy' : 'coste total'}. El <strong>+importe</strong> es lo que cuesta de más frente a la mejor.</p>
    <p class="muted nota-tabla"><strong>En euros de hoy</strong>: lo que vale hoy todo lo que pagarás (cuotas, productos y comisión), descontando una inflación del ${pct(inflacion, 1)} anual. Un euro dentro de 25 años vale menos que hoy, así que este criterio penaliza menos los plazos largos que el total pagado.</p>
    ${hayTae ? '<p class="muted nota-tabla">* El coste total y la TAE incluyen los productos estimados a partir de la TAE del banco.</p>' : ''}`;
}

// ---------------------------------------------------------------------------
//  Novedades
// ---------------------------------------------------------------------------
function compararVersiones(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

function mostrarNovedades(cambios = CAMBIOS, titulo = 'Novedades') {
  abrirModal({
    titulo,
    cuerpo: `<div class="cl-cuerpo">${renderNovedades(cambios)}</div>`,
    botones: [{ texto: 'Cerrar', clase: 'btn-principal', valor: true }],
    clase: 'modal-cl',
  });
}

/** Tras actualizar, muestra una vez las novedades de las versiones nuevas. */
function novedadesTrasActualizar(habiaVersion) {
  let vista = null;
  try { vista = localStorage.getItem(CLAVE_VERSION_VISTA); } catch { return; }
  if (vista === VERSION) return;
  try { localStorage.setItem(CLAVE_VERSION_VISTA, VERSION); } catch { /* ignorar */ }
  // Primera instalación: nada que contar. Usuario de la 1.x (sin marca guardada
  // pero con la app ya instalada): se le enseña la versión actual.
  if (!vista && !habiaVersion) return;
  const nuevas = vista ? CAMBIOS.filter((c) => compararVersiones(c.version, vista) > 0) : CAMBIOS.slice(0, 1);
  if (nuevas.length) mostrarNovedades(nuevas, `¡Actualizada a la v${VERSION}!`);
}

// ---------------------------------------------------------------------------
//  Conservar el formulario al recargar por una versión nueva
// ---------------------------------------------------------------------------
function guardarFormularioPendiente() {
  guardarFormsHerramientas();
  try {
    const { cfg, datosVivienda, amort } = leerFormulario();
    const hayDatos = cfg.capital != null || !!estado.ultimoResultado;
    // La vista se guarda siempre; el formulario de Calcular, solo si tiene algo.
    sessionStorage.setItem(CLAVE_FORM_PENDIENTE, JSON.stringify(hayDatos
      ? { cfg, datosVivienda, amort, aportaciones: estado.aportaciones, tinRevisiones: estado.tinRevisiones, editando: estado.editando, calculado: !!estado.ultimoResultado, vista: estado.vista }
      : { vista: estado.vista }));
  } catch { /* ignorar */ }
}

function restaurarFormularioPendiente() {
  let p = null;
  try {
    p = JSON.parse(sessionStorage.getItem(CLAVE_FORM_PENDIENTE) || 'null');
    sessionStorage.removeItem(CLAVE_FORM_PENDIENTE);
  } catch { return; }
  if (!p) return;
  if (p.cfg) {
    aplicarConfigAlFormulario(p.cfg, p.datosVivienda, p.amort);
    // Lo escrito aunque no fuera válido todavía (aportaciones a medias, TIN de revisiones).
    if (Array.isArray(p.aportaciones) && p.aportaciones.length) { estado.aportaciones = p.aportaciones; pintarAportaciones(); }
    if (p.tinRevisiones && typeof p.tinRevisiones === 'object') { estado.tinRevisiones = p.tinRevisiones; pintarRevisiones(); }
    estado.editando = p.editando || null;
    actualizarBannerEdicion();
    if (p.calculado && !validarConfig(p.cfg)) calcularYMostrar({ desplazar: false });
  }
  // Normalmente la vista ya se ha recuperado del historial (vistaInicial);
  // esto cubre el caso de que el navegador no conserve el estado.
  if (p.vista && TITULOS[p.vista] && p.vista !== estado.vista) {
    if (SUBVISTAS[p.vista] && estado.vista !== SUBVISTAS[p.vista]) navegar(SUBVISTAS[p.vista]);
    navegar(p.vista);
  }
}

// ---------------------------------------------------------------------------
//  Vista: Ajustes
// ---------------------------------------------------------------------------
function pintarAcentos() {
  const cont = $('#acentos');
  cont.innerHTML = ACENTOS.map((c) => `<button type="button" class="acento-opt" data-color="${c}" style="background:${c}" aria-label="Acento ${c}"></button>`).join('');
  $$('.acento-opt', cont).forEach((o) => o.addEventListener('click', async () => {
    estado.ajustes.acento = o.dataset.color;
    aplicarAcento();
    await persistirAjustes();
  }));
}

async function refrescarAlmacenamiento() {
  const el = $('#infoAlmacenamiento');
  const info = await infoAlmacenamiento();
  if (!info) { el.textContent = 'Información de almacenamiento no disponible en este navegador.'; return; }
  const mb = (b) => `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  el.innerHTML = `Almacenamiento ${info.persistente ? '<strong class="txt-pos">persistente</strong>' : 'no persistente'} · usado ${mb(info.uso)}${info.cuota ? ` de ${mb(info.cuota)}` : ''}.`;
}

function bindAjustes() {
  $$('#segTema .seg').forEach((b) => b.addEventListener('click', async () => {
    estado.ajustes.tema = b.dataset.tema;
    aplicarTema();
    await persistirAjustes();
  }));
  mqClaro?.addEventListener?.('change', () => { if ((estado.ajustes.tema || 'auto') === 'auto') aplicarTema(); });

  // Euríbor manual
  const toggleManual = $('#usarEuriborManual');
  const campoManual = $('#campoEuriborManual');
  toggleManual.checked = !!estado.ajustes.usarEuriborManual;
  campoManual.classList.toggle('oculto', !toggleManual.checked);
  if (estado.ajustes.euriborManual != null) ponerValor('euriborManual', estado.ajustes.euriborManual);

  toggleManual.addEventListener('change', async () => {
    estado.ajustes.usarEuriborManual = toggleManual.checked;
    campoManual.classList.toggle('oculto', !toggleManual.checked);
    if (toggleManual.checked) {
      const v = leerNum('euriborManual');
      if (v != null) { estado.ajustes.euriborManual = v; fijarEuribor(v, { fuente: 'manual', periodo: '' }); }
      else $('#euriborManual').focus();
    }
    await persistirAjustes();
    if (!toggleManual.checked) await inicializarEuribor();
  });
  $('#euriborManual').addEventListener('change', async () => {
    const v = leerNum('euriborManual');
    estado.ajustes.euriborManual = v;
    await persistirAjustes();
    if (estado.ajustes.usarEuriborManual && v != null) fijarEuribor(v, { fuente: 'manual', periodo: '' });
  });

  $('#btnActualizarEuribor').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.textContent = 'Actualizando…';
    btn.disabled = true;
    try {
      const bce = await fetchEuriborBCE();
      if (!estado.ajustes.usarEuriborManual) fijarEuribor(bce.valor, { fuente: 'BCE', periodo: bce.periodo });
      else $('#ajusteEuriborAuto').textContent = `${pct(bce.valor, 3)}${bce.periodo ? ` · ${mesLargo(bce.periodo)}` : ''}`;
      toast(`Euríbor actualizado: ${pct(bce.valor, 3)}`);
      cargarGraficoEuribor(true);
    } catch {
      toast('No se pudo conectar con el BCE');
    } finally {
      btn.textContent = 'Actualizar desde el BCE';
      btn.disabled = false;
    }
  });

  // Valores por defecto
  const setDefUI = () => {
    const d = estado.ajustes.defaults || {};
    ponerValor('defCapital', d.capital);
    ponerValor('defValorInmueble', d.valorInmueble);
    $('#defCcaa').value = String(d.ccaaId ?? CCAA_MADRID);
    $('#defObraNueva').checked = !!d.obraNueva;
    $('#defViviendaHabitual').checked = !!d.viviendaHabitual;
  };
  setDefUI();
  const guardarDefaults = async () => {
    estado.ajustes.defaults = {
      capital: leerNum('defCapital'),
      valorInmueble: leerNum('defValorInmueble'),
      ccaaId: parseInt($('#defCcaa').value, 10) || CCAA_MADRID,
      obraNueva: $('#defObraNueva').checked,
      viviendaHabitual: $('#defViviendaHabitual').checked,
    };
    await persistirAjustes();
  };
  ['defCapital', 'defValorInmueble', 'defCcaa', 'defObraNueva', 'defViviendaHabitual'].forEach((id) => {
    $(`#${id}`).addEventListener('change', guardarDefaults);
  });
  $('#btnLimpiarDefaults').addEventListener('click', async () => {
    estado.ajustes.defaults = { ...AJUSTES_DEFAULT.defaults };
    await persistirAjustes();
    setDefUI();
    toast('Valores por defecto borrados');
  });

  // Copia de seguridad
  $('#btnExportarDatos').addEventListener('click', async () => {
    try {
      const datos = await exportarTodo();
      if (!datos.hipotecas.length) { toast('No hay hipotecas que exportar'); return; }
      const fecha = new Date(datos.exportado).toISOString().slice(0, 10);
      descargarArchivo(JSON.stringify(datos, null, 2), `hipotecas-${fecha}.json`, 'application/json');
      toast(`${datos.hipotecas.length} hipotecas exportadas`);
    } catch { toast('No se pudo exportar'); }
  });
  $('#btnImportarDatos').addEventListener('click', () => $('#inputImportar').click());
  $('#inputImportar').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const datos = JSON.parse(await file.text());
      const bruta = Array.isArray(datos) ? datos : datos?.hipotecas;
      if (!Array.isArray(bruta)) throw new Error('formato');
      const limpias = bruta.map(sanearRegistro).filter(Boolean);
      const n = await importarHipotecas(limpias);
      const descartadas = bruta.length - limpias.length;
      toast(n > 0 ? `${n} hipotecas importadas${descartadas ? ` (${descartadas} no válidas)` : ''}` : 'No había hipotecas válidas');
    } catch {
      toast('Archivo no válido');
    } finally {
      e.target.value = '';
    }
  });

  $('#appVersion').textContent = `v${VERSION}`;
  $('#btnNovedades').addEventListener('click', () => mostrarNovedades());
}

// ---------------------------------------------------------------------------
//  Inicialización
// ---------------------------------------------------------------------------
function poblarCCAA() {
  const opciones = CCAA.map((c) => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('');
  ['#ccaa', '#defCcaa', '#aseCcaa'].forEach((sel) => {
    const el = $(sel);
    if (el) { el.innerHTML = opciones; el.value = String(CCAA_MADRID); }
  });
}

/** Rellena el formulario con los valores por defecto de Ajustes. */
function aplicarDefaults() {
  const d = estado.ajustes.defaults || {};
  if (d.capital != null) ponerValor('capital', d.capital);
  if (d.valorInmueble != null) {
    ponerValor('valorInmueble', d.valorInmueble);
    $('#viviendaActiva').checked = true;
  }
  $('#ccaa').value = String(d.ccaaId ?? CCAA_MADRID);
  $('#obraNueva').checked = !!d.obraNueva;
  $('#viviendaHabitual').checked = !!d.viviendaHabitual;
  sincronizarOpciones();
}

function bindEventos() {
  $$('.nav-item').forEach((n) => n.addEventListener('click', () => navegar(n.dataset.vista)));
  $('#btnAtras').addEventListener('click', () => {
    if (history.state?.vista && SUBVISTAS[history.state.vista]) history.back();
    else navegar('herramientas');
  });
  $('#chipEuribor').addEventListener('click', () => {
    navegar('ajustes');
    $('#bloqueEuribor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $$('#segTipo .seg').forEach((b) => b.addEventListener('click', () => cambiarTipo(b.dataset.tipo)));
  $$('.opcion-cab input[type="checkbox"]').forEach((chk) => chk.addEventListener('change', () => {
    sincronizarOpciones();
    if (chk.checked) {
      const op = chk.closest('.opcion');
      setTimeout(() => op.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
    }
  }));

  // Euríbor año a año
  $('#trayActiva').addEventListener('change', () => {
    if ($('#trayActiva').checked && !estado.trayectoria.length) {
      const e = euriborDelFormulario();
      estado.trayectoria = [e != null ? Number(e.toFixed(3)) : null];
      pintarTrayectoria();
    }
  });
  $('#trayAnadir').addEventListener('click', () => {
    const ult = estado.trayectoria[estado.trayectoria.length - 1];
    estado.trayectoria.push(ult ?? euriborDelFormulario() ?? null);
    pintarTrayectoria();
    $(`#tray${estado.trayectoria.length - 1}`)?.focus();
  });
  $('#trayQuitar').addEventListener('click', () => {
    if (estado.trayectoria.length > 1) { estado.trayectoria.pop(); pintarTrayectoria(); }
  });

  // Campos de Euríbor: lo que escribe el usuario deja de ser automático.
  $$('.campo-euribor').forEach((el) => el.addEventListener('input', () => { delete el.dataset.auto; actualizarPistaEuribor(); }));

  // Revisión del tipo y Euríbor real (hipoteca en curso)
  $$('#segRevision .seg').forEach((b) => b.addEventListener('click', () => {
    activarSegmentado($('#segRevision'), 'revision', b.dataset.revision);
    pintarRevisiones();
  }));
  // Cualquier cambio del formulario puede mover las fechas de las revisiones o
  // pasar las aportaciones de «mes» a «fecha» (salvo lo que se escribe dentro).
  const alCambiar = (e) => {
    if (e.target.closest('#listaRevisiones, #listaAportaciones')) return;
    pintarRevisionesDiferido();
    if (['cursoActiva', 'fechaFirma'].includes(e.target.id)) pintarAportaciones();
  };
  $('#formHipoteca').addEventListener('input', alCambiar);
  $('#formHipoteca').addEventListener('change', alCambiar);

  // Aportaciones
  $('#btnAnadirAportacion').addEventListener('click', () => {
    const ult = estado.aportaciones[estado.aportaciones.length - 1];
    estado.aportaciones.push({ ...nuevaAportacion(), modo: ult?.modo || 'plazo' });
    pintarAportaciones();
    $(`#apImporte${estado.aportaciones.length - 1}`)?.focus();
  });

  $('#formHipoteca').addEventListener('submit', (e) => { e.preventDefault(); calcularYMostrar(); });
  $('#btnCerrarEdicion').addEventListener('click', nuevoCalculo);
  $('#btnEditarNotas').addEventListener('click', editarNotasGuardada);

  $('#ordenGuardadas').addEventListener('change', async (e) => {
    estado.ajustes.ordenGuardadas = e.target.value;
    await persistirAjustes();
    pintarListaGuardadas();
  });
  $('#buscarGuardadas').addEventListener('input', (e) => {
    estado.filtroGuardadas.texto = e.target.value;
    pintarListaGuardadas();
  });
  $$('#filtroTipoGuardadas .filtro-chip').forEach((b) => b.addEventListener('click', () => {
    estado.filtroGuardadas.tipo = b.dataset.filtro;
    sincronizarChipsFiltro();
    pintarListaGuardadas();
  }));
}

async function init() {
  const habiaVersion = !!navigator.serviceWorker?.controller;
  try { estado.ajustes = await cargarAjustes(); } catch { estado.ajustes = { ...AJUSTES_DEFAULT }; }
  pintarAcentos();
  aplicarTema();
  aplicarAcento();

  poblarCCAA();
  bindEventos();
  bindAjustes();
  const serie = leerSerieCache();
  if (serie) fijarSerie(serie.puntos);
  cambiarTipo('fija');
  aplicarDefaults();
  pintarTrayectoria();
  pintarAportaciones();
  sincronizarOpciones();
  initHerramientas({ navegar, obtenerEuribor: () => estado.euribor, ajustes: () => estado.ajustes });
  // Al recargar, el navegador conserva el historial: se arranca en la vista de
  // la entrada actual (así una utilidad sigue encima de Utilidades y «atrás»
  // funciona igual que antes de recargar).
  const vistaInicial = TITULOS[history.state?.vista] ? history.state.vista : 'calcular';
  if (vistaInicial === 'calcular') history.replaceState({ vista: 'calcular' }, '');
  else navegar(vistaInicial, { historial: false });

  // Euríbor: el valor manual o de la caché se fija ya (síncrono, lo necesita la
  // próxima revisión al restaurar); el del BCE llega después en segundo plano.
  inicializarEuribor();
  restaurarFormularioPendiente();
  initActualizaciones({ antesDeRecargar: guardarFormularioPendiente });
  novedadesTrasActualizar(habiaVersion);
  solicitarPersistencia();
}

document.addEventListener('DOMContentLoaded', init);
