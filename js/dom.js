// ============================================================================
//  dom.js · Utilidades de DOM compartidas por los controladores
//  (app.js, herramientas.js, actualizaciones.js): selección, lectura de campos,
//  toast, modales, tooltips de los gráficos y descargas.
// ============================================================================

import { esc } from './formato.js';

export const $ = (sel, ctx = document) => ctx.querySelector(sel);
export const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

/** Lee un <input type="number"> como número (null si está vacío o no es válido). */
export function leerNum(id) {
  const el = document.getElementById(id);
  if (!el || el.value === '') return null;
  const n = parseFloat(String(el.value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/**
 * Asigna el valor de un input. Los <input type="number"> exigen punto decimal en
 * .value (con coma lo rechazan y el campo queda vacío): String(n) ya usa punto.
 */
export function ponerValor(id, val) {
  const el = document.getElementById(id);
  if (el) el.value = val == null || val === '' ? '' : String(val);
}

/** Marca un campo con error, lo enfoca y lo desmarca al editarlo. */
export function marcarError(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const campo = el.closest('.campo, .rev-fila') || el;
  campo.classList.add('con-error');
  el.focus({ preventScroll: true });
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const limpiar = () => { campo.classList.remove('con-error'); el.removeEventListener('input', limpiar); };
  el.addEventListener('input', limpiar);
}

// ----------------------------------------------------------------------------
//  Toast
// ----------------------------------------------------------------------------
let toastTimer = null;
export function toast(mensaje) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = mensaje;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

// ----------------------------------------------------------------------------
//  Modales (hoja inferior en móvil, centrado en pantallas anchas)
// ----------------------------------------------------------------------------

/**
 * Abre un modal y devuelve una promesa con el valor del botón pulsado (o null
 * si se cierra con Escape, tocando fuera o con un botón sin valor).
 * @param {object} o
 * @param {string} o.titulo
 * @param {string} o.cuerpo  HTML del cuerpo (ya escapado).
 * @param {Array} o.botones  [{ texto, clase, valor }]; el valor puede ser una
 *        función (fondo) → valor, evaluada al pulsar.
 * @param {string} [o.clase]  Clase extra del modal.
 */
export function abrirModal({ titulo, cuerpo = '', botones = [], clase = '' }) {
  return new Promise((resolve) => {
    const anterior = document.activeElement;
    const fondo = document.createElement('div');
    fondo.className = 'modal-fondo';
    fondo.innerHTML = `
      <div class="modal ${clase}" role="dialog" aria-modal="true" aria-labelledby="modalTitulo">
        <div class="modal-asa" aria-hidden="true"></div>
        <h3 id="modalTitulo">${esc(titulo)}</h3>
        <div class="modal-cuerpo">${cuerpo}</div>
        <div class="modal-botones">
          ${botones.map((b, i) => `<button type="button" class="${b.clase || 'btn-secundario'}" data-i="${i}">${esc(b.texto)}</button>`).join('')}
        </div>
      </div>`;
    document.body.appendChild(fondo);
    document.body.classList.add('modal-abierto');
    requestAnimationFrame(() => fondo.classList.add('show'));

    const cerrar = (valor) => {
      fondo.classList.remove('show');
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-abierto');
      setTimeout(() => fondo.remove(), 220);
      if (anterior && anterior.focus) anterior.focus({ preventScroll: true });
      resolve(valor);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') cerrar(null);
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
        const principal = botones.findIndex((b) => (b.clase || '').includes('btn-principal'));
        if (principal >= 0) { e.preventDefault(); pulsar(principal); }
      }
    };
    const pulsar = (i) => {
      const b = botones[i];
      const v = typeof b.valor === 'function' ? b.valor(fondo) : b.valor;
      if (v === undefined) return; // validación fallida: el modal sigue abierto
      cerrar(v);
    };
    document.addEventListener('keydown', onKey);
    $$('.modal-botones button', fondo).forEach((btn) => btn.addEventListener('click', () => pulsar(Number(btn.dataset.i))));
    fondo.addEventListener('click', (e) => { if (e.target === fondo) cerrar(null); });

    const primerCampo = $('input, textarea', fondo);
    if (primerCampo) { primerCampo.focus(); if (primerCampo.select) primerCampo.select(); }
    else $('.modal-botones button:last-child', fondo)?.focus();
  });
}

/** Confirmación sí/no. */
export function confirmar(titulo, mensaje, { textoSi = 'Aceptar', peligro = false } = {}) {
  return abrirModal({
    titulo,
    cuerpo: `<p class="muted">${esc(mensaje)}</p>`,
    botones: [
      { texto: 'Cancelar', clase: 'btn-secundario', valor: false },
      { texto: textoSi, clase: peligro ? 'btn-principal btn-peligro' : 'btn-principal', valor: true },
    ],
  }).then((v) => v === true);
}

// ----------------------------------------------------------------------------
//  Gráficos interactivos (guía vertical + tooltip)
// ----------------------------------------------------------------------------
let tooltipGlobalListo = false;

/** Activa los tooltips de todos los gráficos dentro de `raiz`. */
export function activarGraficos(raiz = document) {
  if (!tooltipGlobalListo) {
    tooltipGlobalListo = true;
    // Tocar fuera de un gráfico oculta los tooltips abiertos.
    document.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.grafico-wrap')) $$('.grafico-wrap.activo').forEach(ocultarTip);
    });
  }
  $$('.grafico-wrap[data-tip]', raiz).forEach((wrap) => {
    if (wrap.dataset.listo) return;
    wrap.dataset.listo = '1';
    let puntos;
    try { puntos = JSON.parse(wrap.dataset.tip); } catch { return; }
    if (!puntos.length) return;
    const svgEl = $('svg', wrap);
    const mover = (e) => mostrarTip(wrap, svgEl, puntos, e.clientX);
    wrap.addEventListener('pointermove', mover);
    wrap.addEventListener('pointerdown', mover);
    wrap.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') ocultarTip(wrap); });
  });
}

function mostrarTip(wrap, svgEl, puntos, clientX) {
  const r = svgEl.getBoundingClientRect();
  if (!r.width) return;
  const vb = svgEl.viewBox.baseVal;
  const x = ((clientX - r.left) / r.width) * vb.width;
  let p = puntos[0];
  for (const q of puntos) if (Math.abs(q.x - x) < Math.abs(p.x - x)) p = q;

  const guia = $('.g-guia', svgEl);
  if (guia) { guia.setAttribute('x1', p.x); guia.setAttribute('x2', p.x); guia.setAttribute('visibility', 'visible'); }
  const capa = $('.g-marcas', svgEl);
  if (capa) {
    capa.innerHTML = (p.y || []).map(([y, color]) => `<circle cx="${p.x}" cy="${y}" r="4.5" fill="${color}" stroke="var(--surface)" stroke-width="2"/>`).join('');
  }

  const tip = $('.grafico-tip', wrap);
  tip.replaceChildren();
  const t = document.createElement('div');
  t.className = 'gt-tit';
  t.textContent = p.t;
  tip.appendChild(t);
  for (const [color, etq, valor] of p.f || []) {
    const fila = document.createElement('div');
    fila.className = 'gt-fila';
    const muestra = document.createElement('i');
    if (color) muestra.style.background = color; else muestra.className = 'vacia';
    const e = document.createElement('span');
    e.textContent = etq;
    const v = document.createElement('b');
    v.textContent = valor;
    fila.append(muestra, e, v);
    tip.appendChild(fila);
  }
  tip.hidden = false;
  // Posición: junto a la guía, del lado con más espacio.
  const xPx = (p.x / vb.width) * r.width;
  const ancho = tip.offsetWidth;
  const izquierda = xPx > r.width / 2 ? xPx - ancho - 10 : xPx + 10;
  tip.style.left = `${Math.max(0, Math.min(r.width - ancho, izquierda))}px`;
  wrap.classList.add('activo');
}

function ocultarTip(wrap) {
  wrap.classList.remove('activo');
  const tip = $('.grafico-tip', wrap);
  if (tip) tip.hidden = true;
  const guia = $('.g-guia', wrap);
  if (guia) guia.setAttribute('visibility', 'hidden');
  const capa = $('.g-marcas', wrap);
  if (capa) capa.innerHTML = '';
}

// ----------------------------------------------------------------------------
//  Descargas
// ----------------------------------------------------------------------------

/** Descarga un contenido como archivo (CSV, JSON…). */
export function descargarArchivo(contenido, nombre, tipo) {
  const blob = new Blob([contenido], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
