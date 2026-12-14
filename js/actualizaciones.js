// ============================================================================
//  actualizaciones.js · Registro del Service Worker y aviso "Nueva versión"
// ----------------------------------------------------------------------------
//  Mismo patrón que ../Inversion (js/version.js): el SW nuevo se instala en
//  segundo plano y queda EN ESPERA (sw.js no hace skipWaiting). Se muestra un
//  aviso "Nueva versión disponible · Recargar"; al pulsarlo se pide al SW en
//  espera que se active y, cuando toma el control, la página se recarga una
//  sola vez. Así nunca se mezclan archivos de dos versiones.
//  Se busca versión nueva al abrir la app y cada vez que vuelve a primer plano
//  (una PWA puede quedarse abierta días en segundo plano).
// ============================================================================

import { $ } from './dom.js';

/**
 * @param {object} [opts]
 * @param {function} [opts.antesDeRecargar]  Se llama justo antes de activar la
 *        versión nueva (p. ej. para conservar el formulario a medio rellenar).
 */
export function initActualizaciones({ antesDeRecargar } = {}) {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const sw = navigator.serviceWorker;

  sw.register('./sw.js').then((reg) => {
    if (reg.waiting && sw.controller) mostrarAviso(reg.waiting, antesDeRecargar);
    reg.addEventListener('updatefound', () => {
      const nuevo = reg.installing;
      nuevo?.addEventListener('statechange', () => {
        if (nuevo.state === 'installed' && sw.controller) mostrarAviso(nuevo, antesDeRecargar);
      });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => { /* sin SW: la app funciona igual, solo sin modo offline */ });

  // El primer controllerchange de una página que arrancó sin SW es la primera
  // instalación (clients.claim): no hay nada que recargar. Cualquier cambio
  // posterior es una versión nueva activada (desde esta pestaña o desde otra):
  // se guarda lo escrito y se recarga una sola vez.
  let controlada = !!sw.controller;
  let recargando = false;
  sw.addEventListener('controllerchange', () => {
    if (!controlada) { controlada = true; return; }
    if (recargando) return;
    recargando = true;
    try { antesDeRecargar?.(); } catch { /* que no bloquee la recarga */ }
    location.reload();
  });
}

/** Pregunta al SW en espera qué versión trae (null si no responde). */
function pedirVersion(worker) {
  return new Promise((resolve) => {
    try {
      const canal = new MessageChannel();
      const t = setTimeout(() => resolve(null), 1500);
      canal.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data?.version || null); };
      worker.postMessage({ tipo: 'version' }, [canal.port2]);
    } catch {
      resolve(null);
    }
  });
}

async function mostrarAviso(nuevo, antesDeRecargar) {
  const aviso = $('#avisoVersion');
  if (!aviso) return;
  const btn = $('#avisoVersionBtn');
  btn.disabled = false;
  btn.textContent = 'Recargar';
  btn.onclick = () => {
    btn.disabled = true;
    btn.textContent = 'Actualizando…';
    // Lo escrito se guarda en el controllerchange (vale para todas las pestañas).
    nuevo.postMessage({ tipo: 'activar' });
  };
  $('#avisoVersionCerrar').onclick = () => { aviso.hidden = true; };
  aviso.hidden = false;

  const version = await pedirVersion(nuevo);
  if (version) $('#avisoVersionTit').textContent = `Versión ${version} disponible`;
}
