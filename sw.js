// ============================================================================
//  sw.js · Service Worker — offline y actualizaciones controladas
// ----------------------------------------------------------------------------
//  · Instalación: precarga TODO el app shell de esta versión saltándose la
//    caché HTTP (cache: 'reload'). Es atómico: si falla un archivo, la
//    instalación falla y sigue la versión anterior con su caché completa.
//  · Sin skipWaiting automático: la versión nueva queda en espera hasta que el
//    usuario pulsa «Recargar» en el aviso (js/actualizaciones.js).
//  · Archivos propios: se sirven SOLO desde la caché de esta versión (nada de
//    revalidar en segundo plano, que mezclaba archivos de dos versiones).
//  · API del BCE: no se intercepta (la app cachea el último valor del Euríbor).
//
//  Al publicar: sube VERSION (= la de js/changelog.js) y añade a APP_SHELL los
//  archivos nuevos.
// ============================================================================

const VERSION = '2.0.0';
const CACHE = `hipoteca-v${VERSION}`;

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/tema-inicial.js',
  './js/app.js',
  './js/herramientas.js',
  './js/actualizaciones.js',
  './js/dom.js',
  './js/ui.js',
  './js/formato.js',
  './js/graficos.js',
  './js/calculos.js',
  './js/finanzas.js',
  './js/registro.js',
  './js/impuestos.js',
  './js/euribor.js',
  './js/db.js',
  './js/changelog.js',
  './icons/favicon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // Todo o nada: primero se descargan todos los archivos (saltándose la caché
    // HTTP) y solo si todos responden bien se guardan.
    const respuestas = await Promise.all(APP_SHELL.map(async (url) => {
      const resp = await fetch(new Request(url, { cache: 'reload' }));
      if (!resp.ok) throw new Error(`${url}: HTTP ${resp.status}`);
      // Algunos hostings redirigen /index.html → /. Una respuesta redirigida no
      // sirve para una navegación: se guarda una copia limpia.
      const limpia = resp.redirected
        ? new Response(await resp.blob(), { status: resp.status, statusText: resp.statusText, headers: resp.headers })
        : resp;
      return [url, limpia];
    }));
    const cache = await caches.open(CACHE);
    await Promise.all(respuestas.map(([url, resp]) => cache.put(url, resp)));

    // Migración desde la 1.x: aquel SW no sabía mostrar el aviso de versión
    // nueva, así que esta vez se activa sin esperar (como hacía la 1.x). Solo
    // si no hay ya una 2.x o posterior instalada (la 1.x podría recrear su caché).
    const claves = await caches.keys();
    const hayLegado = claves.some((c) => /^hipoteca-v1\./.test(c));
    const hayModerna = claves.some((c) => c !== CACHE && /^hipoteca-v(?!1\.)/.test(c));
    if (hayLegado && !hayModerna) await self.skipWaiting();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.tipo === 'activar') self.skipWaiting();
  if (event.data?.tipo === 'version') event.ports?.[0]?.postMessage({ version: VERSION });
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((c) => c.startsWith('hipoteca-') && c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Solo archivos propios; la API del BCE y cualquier otro origen van a la red.
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const navegacion = request.mode === 'navigate';
    const cacheada = await cache.match(request, { ignoreSearch: navegacion })
      || (navegacion ? (await cache.match('./index.html')) || (await cache.match('./')) : undefined);
    return cacheada || fetch(request);
  })());
});
