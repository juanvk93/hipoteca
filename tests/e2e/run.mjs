// ============================================================================
//  tests/e2e/run.mjs · Pruebas de extremo a extremo en un Chrome headless AISLADO
// ----------------------------------------------------------------------------
//  Uso:  npm run test:e2e
//        CHROME=/ruta/al/chrome      (opcional; por defecto, Google Chrome de macOS)
//        HIPOTECA_V1=/ruta/copia-1.x (opcional; añade la prueba de migración real
//                                     desde una copia de la versión 1.x de la app)
//        E2E_CAPTURAS=/ruta/carpeta  (opcional; guarda capturas de pantalla)
//
//  · Copia la app a una carpeta temporal y la sirve con `python3 -m http.server`.
//  · Arranca SU PROPIO Chrome headless con un perfil temporal y, al terminar, lo
//    cierra matando solo ese proceso hijo (nunca toca el navegador del usuario).
//  · Cada grupo corre en un contexto de navegador nuevo (sin service worker
//    previo), así que también cubre la sesión de la primera instalación.
//  · Para probar actualizaciones, publica versiones nuevas editando el sw.js
//    de la copia temporal.
// ============================================================================

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

// Node 20 necesita --experimental-websocket: si no hay WebSocket, se relanza con él.
if (typeof WebSocket === 'undefined') {
  const r = spawnSync(process.execPath, ['--experimental-websocket', '--no-warnings', fileURLToPath(import.meta.url)], { stdio: 'inherit', env: process.env });
  process.exit(r.status ?? 1);
}
const { conectar } = await import('./cdp.mjs');

const PROYECTO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const V1 = process.env.HIPOTECA_V1 || null;
const CAPTURAS = process.env.E2E_CAPTURAS || null;
const VERSION = fs.readFileSync(path.join(PROYECTO, 'sw.js'), 'utf8').match(/const VERSION = '([^']+)'/)[1];

if (!fs.existsSync(CHROME)) {
  console.error(`No encuentro Chrome en «${CHROME}». Indica la ruta con CHROME=/ruta/al/chrome.`);
  process.exit(2);
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const puertoLibre = () => new Promise((res) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); });
});
const esperarHTTP = async (url, ms = 15000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    try { if ((await fetch(url)).ok) return; } catch { /* aún no */ }
    await dormir(150);
  }
  throw new Error(`No responde ${url}`);
};

// ---------------------------------------------------------------------------
//  Entorno: copia temporal, servidor y Chrome propios
// ---------------------------------------------------------------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hipoteca-e2e-'));
const SITIO = path.join(tmp, 'sitio');
const EXCLUIR = /(^|[\\/])(hipoteca_deprecated|\.claude|\.git|node_modules|\.DS_Store)([\\/]|$)/;
const copiar = (origen) => fs.cpSync(origen, SITIO, {
  recursive: true, force: true, filter: (src) => !EXCLUIR.test(path.relative(origen, src)),
});
/** Marca sw.js como recién modificado (el servidor responde 304 si la fecha no avanza). */
const tocarSW = () => { const t = Date.now() / 1000 + 5; fs.utimesSync(path.join(SITIO, 'sw.js'), t, t); };
/** Publica una versión nueva cambiando VERSION en el sw.js servido. */
const publicar = (v) => {
  const ruta = path.join(SITIO, 'sw.js');
  fs.writeFileSync(ruta, fs.readFileSync(ruta, 'utf8').replace(/const VERSION = '[^']+';/, `const VERSION = '${v}';`));
  tocarSW();
};

copiar(V1 || PROYECTO);
const puertoWeb = await puertoLibre();
const puertoCdp = await puertoLibre();
const URL = `http://127.0.0.1:${puertoWeb}/`;
const servidor = spawn('python3', ['-m', 'http.server', String(puertoWeb), '--bind', '127.0.0.1', '--directory', SITIO], { stdio: 'ignore' });
const chrome = spawn(CHROME, [
  '--headless=new', `--user-data-dir=${path.join(tmp, 'perfil')}`, `--remote-debugging-port=${puertoCdp}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
  '--disable-crash-reporter', '--disable-breakpad', 'about:blank',
], { stdio: 'ignore' });

let limpio = false;
const limpiar = async () => {
  if (limpio) return;
  limpio = true;
  chrome.kill('SIGTERM');   // solo el Chrome que hemos arrancado
  servidor.kill('SIGTERM');
  await dormir(1000);
  fs.rmSync(tmp, { recursive: true, force: true });
};
process.on('SIGINT', async () => { await limpiar(); process.exit(130); });

// ---------------------------------------------------------------------------
//  Utilidades de prueba
// ---------------------------------------------------------------------------
const resultados = [];
let c = null;
const paso = async (nombre, fn) => {
  const antes = c.errores.length;
  try {
    const detalle = await fn();
    resultados.push({ ok: true, nombre, detalle: detalle || '' });
  } catch (e) {
    resultados.push({ ok: false, nombre, detalle: e.message });
  }
  if (c.errores.length > antes) resultados.push({ ok: false, nombre: `${nombre} · errores de JavaScript`, detalle: c.errores.slice(antes).join(' | ') });
};
const asegurar = (cond, msg) => { if (!cond) throw new Error(msg); };

// Ayudantes inyectados en la página (se reinyectan solos tras cada recarga).
const OBJ = `{
  click(s) { const e = document.querySelector(s); if (!e) throw new Error('no existe ' + s); e.click(); return true; },
  val(id, v) { const e = document.getElementById(id); if (!e) throw new Error('no existe #' + id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true; },
  chk(id, on) { const e = document.getElementById(id); if (!e) throw new Error('no existe #' + id); if (e.checked !== on) e.click(); return e.checked; },
  txt(s) { const e = document.querySelector(s); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; },
  vis(s) { const e = document.querySelector(s); return !!e && !e.closest('[hidden]') && e.getClientRects().length > 0; },
  submit(s) { document.querySelector(s).requestSubmit(); return true; },
  activa() { return document.querySelector('.vista.activa')?.id; },
  tarjeta(nombre) { return [...document.querySelectorAll('.tarjeta-hipo')].find((x) => x.querySelector('.th-nombre').textContent === nombre); },
}`;
const t = (expr) => c.evaluar(`(window.__t || (window.__t = ${OBJ})); ${expr}`);
const esperar = (cond, ms, desc) => c.esperar(`((window.__t || (window.__t = ${OBJ})), (${cond}))`, ms, desc || cond);
const toast = () => c.evaluar(`document.getElementById('toast').textContent`);
const cerrarModal = async () => { await t(`__t.click('.modal-fondo.show .modal-botones button:last-child')`); await c.dormir(300); };
const captura = async (nombre) => { if (CAPTURAS) await c.captura(path.join(CAPTURAS, `${nombre}.png`)); };
const actualizarSW = () => c.evaluar('navigator.serviceWorker.getRegistration().then((r) => r.update()).then(() => true)');
/** Pulsa «Recargar» en el aviso y espera a que la página se recargue. */
const recargarPorAviso = async () => {
  await c.evaluar(`window.__marca = 1; document.getElementById('avisoVersionBtn').click(); true`);
  await esperar(`!window.__marca && document.readyState === 'complete' && !!document.getElementById('resultados')`, 15000, 'recarga tras «Recargar»');
  await c.dormir(800);
};
const guardarComo = async (nombre, extra = '') => {
  await t(`__t.click('#btnGuardar')`);
  await esperar(`!!document.querySelector('.modal-fondo.show #mNombre')`, 3000, 'modal de guardar');
  await t(`__t.val('mNombre', ${JSON.stringify(nombre)}); ${extra} __t.click('.modal-fondo.show .btn-principal')`);
  await c.dormir(500);
};

// ---------------------------------------------------------------------------
//  Escenarios
// ---------------------------------------------------------------------------
try {
  await esperarHTTP(`${URL}sw.js`);
  await esperarHTTP(`http://127.0.0.1:${puertoCdp}/json/version`);

  // ======== Migración real desde la 1.x (opcional) ========
  if (V1) {
    c = await conectar(puertoCdp, { aislado: true });
    await paso('1.x: carga con su service worker', async () => {
      await c.ir(URL);
      await c.esperar('!!navigator.serviceWorker.controller', 12000, 'SW 1.x controlando');
      const claves = await c.evaluar('caches.keys()');
      asegurar(claves.some((k) => /^hipoteca-v1\./.test(k)), `sin caché 1.x: ${claves}`);
      await c.evaluar(`new Promise((res, rej) => { const r = indexedDB.open('hipotecaDB', 1); r.onsuccess = () => { const tx = r.result.transaction('hipotecas', 'readwrite'); tx.objectStore('hipotecas').add({ nombre: 'Antigua 1.x', config: { tipo: 'fija', capital: 180000, comisionAperturaPct: 0, gastosVinculadosAnuales: 0, tinFija: 2.75, anosFija: 25 }, datosVivienda: null, resumen: { tipo: 'fija', capital: 180000, tae: 99 }, creada: Date.now() - 86400000 }); tx.oncomplete = () => { r.result.close(); res(true); }; tx.onerror = () => rej(tx.error); }; r.onerror = () => rej(r.error); })`);
      return claves.join(',');
    });
    await paso(`Publicar la ${VERSION} encima: se activa sin esperar (migración)`, async () => {
      copiar(PROYECTO);
      tocarSW();
      await actualizarSW();
      await c.esperar(`caches.keys().then((k) => k.includes('hipoteca-v${VERSION}') && !k.some((x) => /^hipoteca-v1\\./.test(x)))`, 15000, `caché ${VERSION} activa y 1.x borrada`);
    });
    await paso('Al reabrir: versión nueva y sus novedades', async () => {
      await c.ir(URL);
      await esperar(`document.getElementById('appVersion')?.textContent === 'v${VERSION}'`, 8000, `appVersion v${VERSION}`);
      await esperar(`!!document.querySelector('.modal-fondo.show')`, 5000, 'modal de novedades');
      const tit = await t(`__t.txt('.modal-fondo.show #modalTitulo')`);
      asegurar(tit.includes(VERSION), `título: ${tit}`);
      await cerrarModal();
      return tit;
    });
    await paso('La hipoteca guardada en la 1.x se lee y se recalcula', async () => {
      await t(`__t.click('.nav-item[data-vista="guardadas"]')`);
      await esperar(`!!__t.tarjeta('Antigua 1.x')`, 5000, 'tarjeta 1.x');
      const txt = await t(`__t.tarjeta('Antigua 1.x').textContent`);
      asegurar(!/NaN|undefined/.test(txt) && !txt.includes('99,00 %'), `tarjeta: ${txt}`);
    });
    c.cerrar();
  }

  // ======== Suite principal (contexto nuevo: primera instalación) ========
  c = await conectar(puertoCdp, { aislado: true });
  let version = VERSION;
  const siguiente = () => { const n = Number(version.split('-e2e.')[1] || 0) + 1; version = `${VERSION}-e2e.${n}`; return version; };

  await paso('Primera instalación: el SW toma el control sin recargar', async () => {
    await c.ir(URL);
    await c.esperar('!!navigator.serviceWorker.controller', 12000, 'SW controlando');
    return (await c.evaluar('caches.keys()')).join(',');
  });

  await paso('Versión nueva en la sesión de la primera instalación (dentro de una utilidad)', async () => {
    await t(`__t.click('.nav-item[data-vista="herramientas"]')`);
    await t(`__t.click('.tool-card[data-herramienta="asequibilidad"]')`);
    await c.dormir(300);
    await t(`__t.val('aseIngresos', '4100')`);
    const v = siguiente();
    publicar(v);
    await actualizarSW();
    await esperar(`__t.vis('#avisoVersion') && __t.txt('#avisoVersionTit') === 'Versión ${v} disponible'`, 15000, `aviso de la ${v}`);
    await t(`__t.submit('#formAsequibilidad')`); // provoca un toast de error (falta el TIN)
    await c.dormir(400);
    const solape = await c.evaluar(`(() => { const a = document.getElementById('avisoVersion').getBoundingClientRect(); const t = document.getElementById('toast').getBoundingClientRect(); return !(t.bottom <= a.top || t.top >= a.bottom); })()`);
    asegurar(!solape, 'el toast tapa el aviso de versión');
    await captura('aviso-version');
    await recargarPorAviso();
    const claves = await c.evaluar('caches.keys()');
    asegurar(claves.join() === `hipoteca-v${v}`, `cachés: ${claves}`);
    asegurar(await t(`__t.activa() === 'vista-asequibilidad'`), 'no vuelve a la utilidad');
    asegurar((await c.evaluar(`document.getElementById('aseIngresos').value`)) === '4100', 'pierde lo escrito en la utilidad');
    await t(`__t.click('#btnAtras')`);
    await esperar(`__t.activa() === 'vista-herramientas'`, 3000, '«atrás» a Utilidades');
    // El «atrás» va diferido: si sale de la app, la evaluación ya ha respondido.
    await c.evaluar(`window.__fuera = 1; setTimeout(() => history.back(), 50); true`);
    await c.dormir(1000);
    const sigue = await c.evaluar(`window.__fuera === 1`).catch(() => false);
    asegurar(!sigue, 'un segundo «atrás» no sale de la app (historial con entradas de más)');
    await c.ir(URL);
    return `actualizada a ${v}`;
  });

  await paso('Validación: capital vacío y TIN vacío', async () => {
    await t(`__t.val('capital', ''); __t.submit('#formHipoteca')`);
    await c.dormir(200);
    asegurar((await toast()) === 'Introduce el capital solicitado.', `toast: ${await toast()}`);
    asegurar(await c.evaluar(`document.getElementById('capital').closest('.campo').classList.contains('con-error')`), 'capital sin marca de error');
    await t(`__t.val('capital', '200000'); __t.val('tinFija', ''); __t.val('anosFija', '30'); __t.submit('#formHipoteca')`);
    await c.dormir(200);
    asegurar((await toast()) === 'Introduce el TIN.', `toast: ${await toast()}`);
    asegurar(!(await t(`__t.vis('#resultados .hero')`)), 'no debería haber resultados');
  });

  await paso('Fija: cuota, tooltip y cuadro mensual', async () => {
    await t(`__t.val('tinFija', '2.9'); __t.submit('#formHipoteca')`);
    await esperar(`__t.vis('#resultados .hero')`, 4000, 'resultados');
    const hero = await t(`__t.txt('#resultados .hero')`);
    asegurar(hero.includes('832,46'), `cuota (esperada 832,46): ${hero}`);
    await c.evaluar(`(() => { const w = document.querySelector('#resultados .grafico-wrap'); const r = w.getBoundingClientRect(); w.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + 40, pointerType: 'touch' })); return true; })()`);
    asegurar(await t(`__t.vis('#resultados .grafico-tip') && __t.txt('#resultados .grafico-tip').length > 5`), 'tooltip no visible');
    await t(`document.querySelector('#resultados details.acordeon').open = true; __t.click('#cuadroVista [data-cuadro="mensual"]')`);
    asegurar(await t(`__t.vis('#cuadroMensual') && !__t.vis('#cuadroAnual')`), 'cuadro mensual no visible');
    asegurar((await c.evaluar(`document.querySelectorAll('#cuadroMensual tbody tr').length`)) === 360, 'filas mensuales ≠ 360');
  });

  await paso('Todas las opciones activadas', async () => {
    await t(`__t.chk('promoActiva', true); __t.val('promoMeses', '6'); __t.val('promoTin', '2.5');
      __t.chk('cursoActiva', true); __t.val('fechaFirma', '2023-05');
      __t.chk('viviendaActiva', true); __t.val('valorInmueble', '250000');
      __t.chk('amortActiva', true); __t.val('apImporte0', '10000'); __t.val('apCuando0', '2025-05');
      __t.chk('bonifActiva', true); __t.val('bonifIncremento', '1');
      __t.chk('taeActiva', true); __t.val('taeObjetivo', '3.5');
      __t.submit('#formHipoteca')`);
    await c.dormir(400);
    const txt = await t(`__t.txt('#resultados')`);
    const faltan = ['Tu hipoteca hoy', 'Impuestos y gastos de compra', 'Amortización anticipada', '¿Compensa la bonificación?',
      'Coste de productos según la TAE', 'Primeros 6 meses', 'Evolución de la cuota'].filter((s) => !txt.includes(s));
    asegurar(!faltan.length, `faltan: ${faltan.join(', ')}`);
    asegurar(!/NaN|undefined|Infinity/.test(txt), 'texto con NaN/undefined');
    asegurar(await c.evaluar(`!!document.querySelector('#cuadroMensual .fila-hoy')`), 'sin la fila de hoy en el cuadro');
    await captura('resultados');
  });

  await paso('Guardar, actualizar (conserva el nombre) y guardar como nueva', async () => {
    await guardarComo('Prueba fija', `__t.val('mBanco', 'BBVA'); __t.val('mNotas', 'Con seguro <b>hogar</b>');`);
    asegurar((await toast()) === 'Hipoteca guardada', `toast: ${await toast()}`);
    asegurar(await t(`__t.vis('#bannerEdicion') && __t.txt('#bannerEdicionNombre') === 'Prueba fija'`), 'sin aviso de edición');
    asegurar((await t(`__t.txt('#btnGuardar')`)) === 'Actualizar', 'el botón no dice Actualizar');
    await t(`__t.click('#btnGuardar')`);
    await esperar(`!!document.querySelector('.modal-fondo.show #mNombre')`, 3000, 'modal');
    const propuesto = await c.evaluar(`document.getElementById('mNombre').value`);
    asegurar(propuesto === 'Prueba fija', `nombre propuesto al actualizar: ${propuesto}`);
    await t(`__t.click('.modal-fondo.show .btn-principal')`);
    await c.dormir(500);
    asegurar((await toast()) === 'Hipoteca actualizada', `toast: ${await toast()}`);
    await t(`__t.click('#btnGuardarComoNueva')`);
    await esperar(`!!document.querySelector('.modal-fondo.show #mNombre')`, 3000, 'modal como nueva');
    const copia = await c.evaluar(`document.getElementById('mNombre').value`);
    asegurar(copia === 'Prueba fija (copia)', `como nueva propone: ${copia}`);
    await t(`__t.click('.modal-fondo.show .btn-principal')`);
    await c.dormir(500);
  });

  await paso('Variable con Euríbor año a año (y escenarios sobre el año 1)', async () => {
    await t(`__t.click('#btnNuevoCalculo')`);
    await c.dormir(200);
    asegurar(await t(`!__t.vis('#bannerEdicion') && document.getElementById('resultados').innerHTML === ''`), '«Nuevo» no limpia');
    await t(`__t.click('#segTipo [data-tipo="variable"]'); __t.val('capital', '200000'); __t.val('diferencialVariable', '0.8'); __t.val('euriborVariable', '2.2'); __t.val('anosVariable', '25')`);
    await t(`__t.chk('trayActiva', true)`);
    await esperar(`!!document.getElementById('tray0')`, 2000, 'fila del año 1');
    await t(`__t.click('#trayAnadir'); __t.click('#trayAnadir'); __t.val('tray0', '3'); __t.val('tray1', '3.5'); __t.val('tray2', '3.2'); __t.submit('#formHipoteca')`);
    await esperar(`__t.vis('#resultados .hero')`, 4000, 'resultados');
    const hero = await t(`__t.txt('#resultados .hero')`);
    asegurar(hero.includes('Año 1 variable') && hero.includes('Año 2 variable'), `hero: ${hero}`);
    const actual = await c.evaluar(`[...document.querySelectorAll('#resultados tr.destacado td')].map((x) => x.textContent.trim()).join(' ')`);
    asegurar(actual.includes('3,00 %'), `escenario «Actual» debería usar el Euríbor del año 1: ${actual}`);
    await guardarComo('Prueba variable');
  });

  await paso('Guardadas: ordenar, duplicar, borrar con confirmación y abrir', async () => {
    await t(`__t.click('.nav-item[data-vista="guardadas"]')`);
    await esperar(`document.querySelectorAll('.tarjeta-hipo').length >= 3`, 4000, 'tarjetas');
    const n0 = await c.evaluar(`document.querySelectorAll('.tarjeta-hipo').length`);
    asegurar(!(await c.evaluar(`document.getElementById('listaGuardadas').innerHTML.includes('<b>hogar</b>')`)), 'notas sin escapar');
    await t(`__t.val('ordenGuardadas', 'coste')`);
    await c.dormir(400);
    await t(`__t.tarjeta('Prueba variable').querySelector('[data-accion="duplicar"]').click()`);
    await esperar(`!!__t.tarjeta('Prueba variable (copia)')`, 3000, 'duplicada');
    await t(`__t.tarjeta('Prueba variable (copia)').querySelector('[data-accion="borrar"]').click()`);
    await esperar(`!!document.querySelector('.modal-fondo.show .btn-peligro')`, 3000, 'confirmación');
    await t(`__t.click('.modal-fondo.show .btn-peligro')`);
    await esperar(`document.querySelectorAll('.tarjeta-hipo').length === ${n0}`, 3000, 'borrada');
    await captura('guardadas');
    await t(`__t.tarjeta('Prueba fija').querySelector('[data-accion="ver"]').click()`);
    await esperar(`__t.activa() === 'vista-calcular' && __t.vis('#resultados .hero')`, 4000, 'abrir guardada');
    asegurar(await t(`__t.txt('#bannerEdicionNombre') === 'Prueba fija'`), 'aviso de edición');
    asegurar(await c.evaluar(`document.getElementById('promoActiva').checked && document.getElementById('fechaFirma').value === '2023-05' && document.getElementById('amortActiva').checked`), 'opciones no restauradas');
    // Editar las notas desde el aviso de edición: solo cambian nombre/banco/notas, no la configuración.
    await t(`__t.click('#btnEditarNotas')`);
    await esperar(`!!document.querySelector('.modal-fondo.show #mNotas')`, 3000, 'ventana de notas');
    await c.evaluar(`document.querySelector('.modal-fondo.show #mNotas').value = 'Llamar al gestor\\nOferta hasta enero'; true`);
    await t(`__t.click('.modal-fondo.show .btn-principal')`);
    await esperar(`__t.vis('#bannerEdicionNotas') && __t.txt('#bannerEdicionNotas').includes('Oferta hasta enero')`, 3000, 'notas en el aviso');
    const guardada = await c.evaluar(`new Promise((res) => { const r = indexedDB.open('hipotecaDB'); r.onsuccess = () => { const q = r.result.transaction('hipotecas').objectStore('hipotecas').getAll(); q.onsuccess = () => { const h = q.result.find((x) => x.nombre === 'Prueba fija'); r.result.close(); res(JSON.stringify({ notas: h.notas, capital: h.config.capital, firma: h.config.fechaFirma })); }; }; })`);
    const g = JSON.parse(guardada);
    asegurar(g.notas === 'Llamar al gestor\nOferta hasta enero' && g.capital > 0 && g.firma === '2023-05', `notas mal guardadas: ${guardada}`);
    return `${n0} guardadas`;
  });

  await paso('Abrir una guardada que no valida retira los resultados anteriores', async () => {
    await c.evaluar(`new Promise((res) => { const r = indexedDB.open('hipotecaDB'); r.onsuccess = () => { const tx = r.result.transaction('hipotecas', 'readwrite'); tx.objectStore('hipotecas').add({ nombre: 'TAE vacía', config: { tipo: 'fija', capital: 150000, tinFija: 3, anosFija: 20, comisionAperturaPct: 0, gastosVinculadosAnuales: 0, taeActiva: true, taeObjetivo: 0 }, datosVivienda: null, creada: Date.now() }); tx.oncomplete = () => { r.result.close(); res(true); }; }; })`);
    asegurar(await t(`__t.vis('#resultados .hero')`), 'debería haber resultados en pantalla');
    await t(`__t.click('.nav-item[data-vista="guardadas"]')`);
    await esperar(`!!__t.tarjeta('TAE vacía')`, 3000, 'tarjeta');
    await t(`__t.tarjeta('TAE vacía').querySelector('[data-accion="ver"]').click()`);
    await c.dormir(500);
    asegurar(await c.evaluar(`document.getElementById('resultados').innerHTML === '' && !document.getElementById('btnGuardar')`), 'quedan resultados de otra hipoteca (se podrían guardar encima)');
    asegurar((await toast()) === 'Indica la TAE que anuncia el banco.', `toast: ${await toast()}`);
    await t(`__t.click('#btnCerrarEdicion')`);
  });

  await paso('Guardadas: buscar y filtrar', async () => {
    await t(`__t.click('.nav-item[data-vista="guardadas"]')`);
    await esperar(`__t.vis('#filtrosGuardadas') && document.querySelectorAll('.tarjeta-hipo').length >= 3`, 4000, 'filtros visibles');
    const total = await c.evaluar(`document.querySelectorAll('.tarjeta-hipo').length`);
    await t(`__t.val('buscarGuardadas', 'bbva')`);
    await captura('guardadas-filtro');
    const nombres = await c.evaluar(`[...document.querySelectorAll('.th-nombre')].map((x) => x.textContent).join('|')`);
    asegurar(nombres.includes('Prueba fija') && !nombres.includes('Prueba variable'), `búsqueda por banco: ${nombres}`);
    asegurar(/^\d+ de \d+$/.test(await t(`__t.txt('#cuentaGuardadas')`)), 'cuenta «x de y»');
    await t(`__t.val('buscarGuardadas', 'HOGAR')`); // notas, sin distinguir mayúsculas
    asegurar((await c.evaluar(`document.querySelectorAll('.tarjeta-hipo').length`)) >= 1, 'búsqueda en notas');
    await t(`__t.val('buscarGuardadas', ''); __t.click('#filtroTipoGuardadas [data-filtro="variable"]')`);
    const tipos = await c.evaluar(`[...document.querySelectorAll('.th-badge')].map((x) => x.textContent.trim()).join('|')`);
    asegurar(tipos && tipos.split('|').every((x) => x === 'Variable'), `filtro por tipo: ${tipos}`);
    await t(`__t.val('buscarGuardadas', 'zzzz')`);
    asegurar(await t(`__t.vis('#btnQuitarFiltros')`), 'estado vacío con «Quitar filtros»');
    await t(`__t.click('#btnQuitarFiltros')`);
    asegurar((await c.evaluar(`document.querySelectorAll('.tarjeta-hipo').length`)) === total, 'quitar filtros devuelve todas');
    return `${total} guardadas`;
  });

  await paso('Hipoteca en curso con el Euríbor real en las revisiones pasadas', async () => {
    // Serie del BCE simulada (año − 2020 + mes/100), reciente para que no se descargue.
    await c.evaluar(`(() => {
      const puntos = []; const hoy = new Date();
      for (let d = new Date(2019, 0, 1); d < new Date(hoy.getFullYear(), hoy.getMonth(), 1); d.setMonth(d.getMonth() + 1)) {
        puntos.push({ periodo: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), valor: d.getFullYear() - 2020 + (d.getMonth() + 1) / 100 });
      }
      localStorage.setItem('euribor_serie_v1', JSON.stringify({ ts: Date.now(), puntos }));
      return true;
    })()`);
    await t(`__t.click('.nav-item[data-vista="calcular"]')`);
    await t(`__t.click('#btnCerrarEdicion')`).catch(() => {});
    await t(`__t.click('#segTipo [data-tipo="variable"]'); __t.val('capital', '200000'); __t.val('diferencialVariable', '1'); __t.val('euriborVariable', '3'); __t.val('anosVariable', '25')`);
    await t(`__t.chk('cursoActiva', true); __t.val('fechaFirma', '2021-03')`);
    await esperar(`!!document.querySelector('#listaRevisiones details')`, 3000, 'lista de revisiones');
    const filas = await c.evaluar(`document.querySelectorAll('#listaRevisiones .rev-fila').length`);
    asegurar(filas >= 5, `revisiones pasadas: ${filas}`);
    const primera = await t(`__t.txt('#listaRevisiones .rev-fila')`);
    asegurar(primera.includes('2021') && primera.includes('1,010 %'), `primera revisión (Euríbor de ene 2021): ${primera}`);
    await t(`__t.submit('#formHipoteca')`);
    await esperar(`__t.vis('#resultados .hero')`, 4000, 'resultados');
    let hero = await t(`__t.txt('#resultados .hero')`);
    asegurar(hero.includes('Revisión') && hero.includes('Próximas revisiones') && hero.includes('2,01 %'), `hero con revisiones reales: ${hero.slice(0, 300)}`);
    // TIN de la carta del banco en la segunda revisión.
    await t(`document.querySelector('#listaRevisiones details').open = true; __t.val('rev1', '4.5'); __t.submit('#formHipoteca')`);
    await c.dormir(300);
    await c.evaluar(`document.getElementById('listaRevisiones').scrollIntoView({ block: 'start' }); window.scrollBy(0, -120); true`);
    await captura('revisiones');
    await c.evaluar(`document.querySelector('#resultados .hero').scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); true`);
    await captura('hero-revisiones');
    hero = await t(`__t.txt('#resultados .hero')`);
    asegurar(hero.includes('4,50 %'), 'el TIN manual no se aplica');
    await t(`__t.val('rev1', '50'); __t.submit('#formHipoteca')`);
    await c.dormir(200);
    asegurar((await toast()) === 'El TIN de una revisión debe estar entre 0 % y 30 %.', `toast: ${await toast()}`);
    asegurar(await c.evaluar(`document.getElementById('rev1').closest('.rev-fila').classList.contains('con-error')`), 'sin marca de error en la revisión');
    await t(`__t.val('rev1', '4.5'); __t.submit('#formHipoteca')`);
    await esperar(`__t.vis('#resultados .hero')`, 4000, 'resultados corregidos');
    asegurar((await t(`__t.txt('#resultados')`)).includes('Tu hipoteca hoy'), 'sin situación de hoy');
    await guardarComo('Variable en curso');
    await t(`__t.click('#btnNuevoCalculo')`);
    await t(`__t.click('.nav-item[data-vista="guardadas"]')`);
    await esperar(`!!__t.tarjeta('Variable en curso')`, 4000, 'guardada');
    await t(`__t.tarjeta('Variable en curso').querySelector('[data-accion="ver"]').click()`);
    await esperar(`__t.vis('#resultados .hero') && !!document.getElementById('rev1')`, 4000, 'abrir guardada');
    asegurar((await c.evaluar(`document.getElementById('rev1').value`)) === '4.5' && (await c.evaluar(`document.getElementById('euriborRealActiva').checked`)), 'no conserva el TIN manual');
    return `${filas} revisiones`;
  });

  await paso('Varias aportaciones con fecha (plazo y cuota)', async () => {
    await t(`__t.chk('amortActiva', true); __t.val('apImporte0', '10000'); __t.val('apCuando0', '2023-06')`);
    await t(`__t.click('#btnAnadirAportacion')`);
    await esperar(`!!document.getElementById('apImporte1')`, 2000, 'segunda aportación');
    await t(`document.querySelectorAll('.aportacion')[1].querySelector('[data-seg="periodicidad"] [data-valor="mensual"]').click(); true`);
    await t(`document.querySelectorAll('.aportacion')[1].querySelector('[data-seg="modo"] [data-valor="cuota"]').click(); true`);
    await t(`__t.val('apImporte1', '200'); __t.val('apCuando1', '2024-01'); __t.submit('#formHipoteca')`);
    await c.dormir(400);
    const txt = await t(`__t.txt('#resultados')`);
    asegurar(txt.includes('Amortización anticipada · plazo y cuota'), 'sin la tarjeta de modo mixto');
    asegurar((await c.evaluar(`document.querySelectorAll('#resultados .lista-aport li').length`)) === 2, 'no lista las dos aportaciones');
    await c.evaluar(`document.querySelectorAll('.aportacion')[1].scrollIntoView({ block: 'center' }); true`);
    await captura('aportaciones');
    await c.evaluar(`[...document.querySelectorAll('#resultados .card')].find((x) => x.textContent.includes('Amortización anticipada')).scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); true`);
    await captura('amortizacion-resultado');
    asegurar(!/NaN|undefined|Infinity/.test(txt), 'texto con NaN/undefined');
    await t(`__t.val('apCuando0', '2020-01'); __t.submit('#formHipoteca')`);
    await c.dormir(200);
    asegurar((await toast()).includes('anterior a la primera cuota'), `toast: ${await toast()}`);
    await t(`__t.val('apCuando0', '2023-06'); __t.submit('#formHipoteca')`);
    await c.dormir(300);
  });

  await paso('Impuestos: tipo reducido, tasación e IPSI', async () => {
    await t(`__t.click('#btnNuevoCalculo')`);
    await c.dormir(200);
    await t(`__t.val('capital', '160000'); __t.val('tinFija', '3'); __t.val('anosFija', '25');
      __t.chk('viviendaActiva', true); __t.val('valorInmueble', '200000'); __t.val('ccaa', '13'); __t.chk('viviendaHabitual', true);
      document.getElementById('bloqueComprador').open = true; __t.val('compEdad', '30'); __t.chk('compRural', true);
      __t.submit('#formHipoteca')`);
    await esperar(`!!document.querySelector('#resultados .imp-benef')`, 4000, 'tipo reducido aplicado');
    await c.evaluar(`document.querySelector('#resultados .imp-benef').closest('.card').scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); true`);
    await captura('impuestos-reducido');
    await c.evaluar(`document.getElementById('bloqueComprador').scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); true`);
    await captura('comprador');
    let txt = await t(`__t.txt('#resultados')`);
    asegurar(txt.includes('ITP (0 %)') && txt.includes('Jóvenes hasta 34 años') && txt.includes('Sin la reducción: 6 %'), 'joven en municipio pequeño de Madrid: ITP 0 %');
    asegurar(txt.includes('Tasación') && txt.includes('350'), 'sin la línea de tasación');
    await t(`__t.val('ccaa', '18'); __t.chk('obraNueva', true); __t.submit('#formHipoteca')`);
    await c.dormir(300);
    txt = await t(`__t.txt('#resultados')`);
    asegurar(txt.includes('IPSI (0,5 %)') && txt.includes('AJD (0,25 %)'), 'Ceuta obra nueva: IPSI 0,5 % y AJD 0,25 %');
    await captura('impuestos');
  });

  await paso('Comparador: veredicto, gráficos y selección', async () => {
    await t(`__t.click('.nav-item[data-vista="comparar"]')`);
    await esperar(`!!document.querySelector('.veredicto-comp')`, 4000, 'veredicto');
    asegurar((await c.evaluar(`document.querySelectorAll('#comparador .grafico-wrap').length`)) === 2, 'faltan gráficos');
    await t(`document.querySelectorAll('.pildora-sel.sel').forEach((p) => p.click())`);
    await c.dormir(300);
    asegurar((await c.evaluar(`document.querySelectorAll('.pildora-sel.sel').length`)) === 0, 'al quitar todas se vuelven a seleccionar solas');
    await t(`document.querySelectorAll('.pildora-sel').forEach((p) => p.click())`);
    await esperar(`!!document.querySelector('.veredicto-comp')`, 3000, 'veredicto con todas');
    await captura('comparador');
    // Criterio «en euros de hoy» con la inflación configurable.
    asegurar((await t(`__t.txt('.tabla-comparar')`)).includes('En euros de hoy'), 'falta la fila en euros de hoy');
    await t(`__t.click('#segCriterio [data-criterio="hoy"]')`);
    await esperar(`__t.txt('.veredicto-comp .hero-etq')?.includes('euros de hoy') && !!document.getElementById('inflacionComparar')`, 3000, 'criterio euros de hoy');
    await t(`__t.val('inflacionComparar', '3')`);
    await c.dormir(300);
    await c.evaluar(`window.scrollTo(0, 0); true`);
    await captura('comparador-hoy');
    await esperar(`__t.txt('.veredicto-comp .hero-etq')?.includes('3,0 %')`, 3000, 'inflación 3 %');
    await t(`__t.click('#segCriterio [data-criterio="total"]')`);
    await esperar(`__t.txt('.veredicto-comp .hero-etq') === 'Más barata por coste total'`, 3000, 'vuelta a coste total');
  });

  await paso('Utilidades: ¿cuánto me prestan?, cambio e invertir', async () => {
    await t(`__t.click('.nav-item[data-vista="herramientas"]')`);
    asegurar((await c.evaluar(`document.querySelectorAll('.tool-card').length`)) === 3, 'tarjetas de utilidades');
    await t(`__t.click('.tool-card[data-herramienta="asequibilidad"]')`);
    await c.dormir(300);
    await t(`__t.val('aseIngresos', '3500'); __t.val('aseDeudas', '200'); __t.val('aseAhorros', '60000'); __t.val('aseTin', '3'); __t.val('aseAnos', '30'); __t.submit('#formAsequibilidad')`);
    await c.dormir(400);
    asegurar((await t(`__t.txt('#resAsequibilidad .hero')`))?.includes('226.960'), 'precio máximo esperado 226.960 € (Madrid, habitual: ITP 5,4 % y tasación)');
    await t(`__t.click('#btnAtras')`);
    await esperar(`__t.activa() === 'vista-herramientas' && !__t.vis('#btnAtras')`, 3000, 'volver con la flecha');

    await t(`__t.click('.tool-card[data-herramienta="cambio"]')`);
    await esperar(`document.querySelectorAll('#camCargar option').length > 1`, 3000, 'guardadas en el selector');
    await t(`(() => { const s = document.getElementById('camCargar'); s.value = [...s.options].find((o) => o.textContent.startsWith('Prueba fija ·') || o.textContent === 'Prueba fija').value; s.dispatchEvent(new Event('change')); return true; })()`);
    await c.dormir(200);
    asegurar(await c.evaluar(`['camCapital', 'camAnos', 'camTin'].every((i) => document.getElementById(i).value !== '')`), 'no se rellenó con la guardada');
    await t(`__t.val('camTinN', '2.2'); __t.val('camOtros', '500'); __t.submit('#formCambio')`);
    await c.dormir(400);
    asegurar(await t(`__t.vis('#resCambio .hero')`), 'sin resultado de cambio');

    await c.evaluar('history.back(); true');
    await esperar(`__t.activa() === 'vista-herramientas'`, 3000, '«atrás» del sistema');
    await t(`__t.click('.tool-card[data-herramienta="invertir"]')`);
    await t(`__t.val('invCapital', '150000'); __t.val('invAnos', '25'); __t.val('invTin', '3'); __t.val('invImporte', '20000'); __t.val('invRent', '5'); __t.submit('#formInvertir')`);
    await c.dormir(400);
    asegurar((await t(`__t.txt('#resInvertir .hero')`))?.includes('14.408'), 'diferencia esperada 14.408 €');
  });

  await paso('Historial: de una utilidad a Calcular por la barra y «atrás» sale de la app', async () => {
    await t(`__t.click('.nav-item[data-vista="calcular"]')`);
    await esperar(`__t.activa() === 'vista-calcular' && history.state?.vista === 'calcular'`, 3000, 'en Calcular');
    // El «atrás» va diferido: si sale de la app, la evaluación ya ha respondido.
    await c.evaluar(`window.__fuera = 1; setTimeout(() => history.back(), 50); true`);
    await c.dormir(1000);
    const vista = await c.evaluar(`window.__fuera === 1 ? document.querySelector('.vista.activa').id : 'fuera'`).catch(() => 'fuera');
    asegurar(vista === 'fuera', `«atrás» llevó a ${vista}`);
    await c.ir(URL);
  });

  await paso('Ajustes: tema, acento y novedades', async () => {
    await t(`__t.click('.nav-item[data-vista="ajustes"]')`);
    await t(`__t.click('#segTema [data-tema="claro"]')`);
    asegurar((await c.evaluar(`document.documentElement.dataset.tema + '/' + localStorage.getItem('hipoteca_tema')`)) === 'claro/claro', 'tema claro');
    await t(`__t.click('#acentos .acento-opt:nth-child(2)')`);
    asegurar((await c.evaluar(`getComputedStyle(document.documentElement).getPropertyValue('--acento').trim()`)) === '#22c55e', 'acento');
    await captura('ajustes-claro');
    await t(`__t.click('#btnNovedades')`);
    await esperar(`!!document.querySelector('.modal-fondo.show .cl-version')`, 3000, 'novedades');
    await cerrarModal();
    await t(`__t.click('#segTema [data-tema="oscuro"]'); __t.click('#acentos .acento-opt:nth-child(1)')`);
  });

  await paso('Informe: botón y Ctrl+P', async () => {
    await t(`__t.click('.nav-item[data-vista="guardadas"]')`);
    await esperar(`!!__t.tarjeta('Prueba fija')`, 3000, 'tarjeta');
    await t(`__t.tarjeta('Prueba fija').querySelector('[data-accion="ver"]').click()`);
    await esperar(`__t.vis('#resultados .hero')`, 4000, 'resultados');
    await c.evaluar(`window.print = () => { window.__inf = document.getElementById('informe').innerHTML; }; true`);
    await t(`__t.click('#btnInforme')`);
    const inf = await c.evaluar(`window.__inf || ''`);
    asegurar(inf.includes('Datos de la hipoteca') && inf.includes('Prueba fija'), 'informe vacío o incompleto');
    await c.evaluar(`window.dispatchEvent(new Event('beforeprint')); true`);
    asegurar(await c.evaluar(`document.body.classList.contains('con-informe')`), 'Ctrl+P en Calcular no prepara el informe');
    await t(`__t.click('.nav-item[data-vista="ajustes"]')`);
    await c.evaluar(`window.dispatchEvent(new Event('beforeprint')); true`);
    asegurar(await c.evaluar(`!document.body.classList.contains('con-informe')`), 'Ctrl+P en otra vista imprime el informe');
    return `${inf.length} caracteres`;
  });

  await paso('Versión nueva con un cálculo en pantalla: se conserva', async () => {
    await t(`__t.click('.nav-item[data-vista="calcular"]'); __t.click('#btnNuevoCalculo'); __t.val('capital', '123456'); __t.val('tinFija', '3.1'); __t.val('anosFija', '25'); __t.submit('#formHipoteca')`);
    await c.dormir(300);
    const v = siguiente();
    publicar(v);
    await actualizarSW();
    await esperar(`__t.vis('#avisoVersion') && __t.txt('#avisoVersionTit') === 'Versión ${v} disponible'`, 15000, `aviso de la ${v}`);
    await recargarPorAviso();
    asegurar((await c.evaluar('caches.keys()')).join() === `hipoteca-v${v}`, 'caché no actualizada');
    asegurar((await c.evaluar(`document.getElementById('capital').value`)) === '123456', 'formulario no conservado');
    asegurar(await t(`__t.vis('#resultados .hero')`), 'cálculo no restaurado');
    return `actualizada a ${v}`;
  });
} catch (e) {
  resultados.push({ ok: false, nombre: 'Error del arnés', detalle: e.stack || e.message });
} finally {
  c?.cerrar();
  await limpiar();
}

// ---------------------------------------------------------------------------
//  Informe
// ---------------------------------------------------------------------------
for (const r of resultados) console.log(`${r.ok ? '✅' : '❌'} ${r.nombre}${r.detalle ? ` — ${r.detalle}` : ''}`);
const fallos = resultados.filter((r) => !r.ok).length;
console.log(`\n=================  ${resultados.length - fallos} OK · ${fallos} FALLOS  (e2e${V1 ? ' + migración 1.x' : ''})  =================`);
process.exit(fallos ? 1 : 0);
