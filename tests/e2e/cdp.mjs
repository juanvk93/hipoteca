// ============================================================================
//  cdp.mjs · Cliente mínimo del protocolo de DevTools de Chrome (sin dependencias)
//  Usa el WebSocket global de Node (Node 22+, o Node 20 con --experimental-websocket).
// ============================================================================

import fs from 'node:fs';

/** Abre un WebSocket de DevTools y devuelve { send, oyentes, cerrar }. */
async function abrirWS(url) {
  const ws = new WebSocket(url);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pend = new Map();
  const oyentes = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const { res, rej } = pend.get(m.id);
      pend.delete(m.id);
      if (m.error) rej(new Error(m.error.message)); else res(m.result);
    } else if (m.method) oyentes.forEach((f) => f(m));
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id;
    pend.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  return { send, oyentes, cerrar: () => ws.close() };
}

/**
 * Abre una pestaña nueva en el Chrome de pruebas y devuelve utilidades para
 * controlarla. Recoge todas las excepciones y errores de consola en `errores`.
 * @param {number} puerto  Puerto de --remote-debugging-port.
 * @param {object} [opts]
 * @param {boolean} [opts.aislado]  Pestaña en un contexto de navegador nuevo
 *        (almacenamiento y service workers propios, como una ventana privada).
 */
export async function conectar(puerto, { aislado = false } = {}) {
  let wsUrl;
  if (aislado) {
    const ver = await (await fetch(`http://127.0.0.1:${puerto}/json/version`)).json();
    const b = await abrirWS(ver.webSocketDebuggerUrl);
    const { browserContextId } = await b.send('Target.createBrowserContext', { disposeOnDetach: false });
    const { targetId } = await b.send('Target.createTarget', { url: 'about:blank', browserContextId });
    b.cerrar();
    const lista = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json();
    wsUrl = lista.find((x) => x.id === targetId).webSocketDebuggerUrl;
  } else {
    wsUrl = (await (await fetch(`http://127.0.0.1:${puerto}/json/new?about:blank`, { method: 'PUT' })).json()).webSocketDebuggerUrl;
  }
  const { send, oyentes, cerrar } = await abrirWS(wsUrl);

  const errores = [];
  oyentes.push((m) => {
    if (m.method === 'Runtime.exceptionThrown') {
      errores.push(`EXCEPCIÓN: ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errores.push(`console.error: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
    }
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || '')) {
      errores.push(`log: ${m.params.entry.text} ${m.params.entry.url || ''}`);
    }
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');
  // Móvil de 390 × 844 (iPhone 12-15) y pestaña al frente: en segundo plano
  // Chrome pausa animaciones y frena temporizadores.
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.bringToFront');

  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const evaluar = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`evaluate: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  };
  const esperar = async (expr, ms = 8000, desc = expr) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      try { if (await evaluar(expr)) return true; } catch { /* página recargando */ }
      await dormir(120);
    }
    throw new Error(`Tiempo agotado esperando: ${desc}`);
  };
  const trasCarga = () => new Promise((res) => {
    const f = (m) => { if (m.method === 'Page.loadEventFired') { oyentes.splice(oyentes.indexOf(f), 1); res(); } };
    oyentes.push(f);
  });
  const ir = async (url) => { const carga = trasCarga(); await send('Page.navigate', { url }); await carga; await dormir(300); };
  const captura = async (ruta, paginaCompleta = false) => {
    const opts = { format: 'png' };
    if (paginaCompleta) {
      const { cssContentSize } = await send('Page.getLayoutMetrics');
      Object.assign(opts, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: 390, height: Math.min(cssContentSize.height, 6000), scale: 1 } });
    }
    const { data } = await send('Page.captureScreenshot', opts);
    fs.writeFileSync(ruta, Buffer.from(data, 'base64'));
  };
  return { send, evaluar, esperar, ir, captura, dormir, errores, cerrar };
}
