// ============================================================================
//  euribor.js  ·  Obtención del Euríbor 12 meses (API del BCE) con caché offline
// ----------------------------------------------------------------------------
//  Fuente: European Central Bank Data Portal (data-api.ecb.europa.eu).
//  Serie FM.M.U2.EUR.RT.MM.EURIBOR1YD_.HSTA → Euríbor a 1 año, media mensual.
//  La API admite CORS (Access-Control-Allow-Origin: *), por lo que puede
//  consultarse directamente desde el navegador.
// ============================================================================

const URL_BCE =
  'https://data-api.ecb.europa.eu/service/data/FM/M.U2.EUR.RT.MM.EURIBOR1YD_.HSTA' +
  '?format=jsondata&lastNObservations=1';

const CACHE_KEY = 'euribor_cache_v1';

/**
 * Lee el último valor del Euríbor cacheado en localStorage (fallback offline).
 * @returns {{valor:number, periodo:string, fuente:string, ts:number}|null}
 */
export function leerEuriborCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function guardarEuriborCache(dato) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(dato));
  } catch {
    /* almacenamiento no disponible: se ignora */
  }
}

/**
 * Formatea un periodo "AAAA-MM" a algo legible: "mayo 2026".
 */
export function formatearPeriodo(periodo) {
  if (!periodo || !/^\d{4}-\d{2}$/.test(periodo)) return periodo || '';
  const meses = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ];
  const [a, m] = periodo.split('-');
  return `${meses[parseInt(m, 10) - 1]} ${a}`;
}

/**
 * Consulta el Euríbor 12 meses más reciente en la API del BCE.
 * @param {number} [timeoutMs=8000]  Tiempo máximo de espera.
 * @returns {Promise<{valor:number, periodo:string, fuente:string, ts:number}>}
 * @throws Si la petición falla, agota el tiempo o el formato es inesperado.
 */
export async function fetchEuriborBCE(timeoutMs = 8000) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(URL_BCE, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();

    const serie = data?.dataSets?.[0]?.series?.['0:0:0:0:0:0:0']?.observations;
    if (!serie) throw new Error('Respuesta del BCE sin observaciones');

    // La clave de cada observación indexa el array de periodos de la estructura.
    const clave = Object.keys(serie)[0];
    const valor = serie[clave]?.[0];
    if (typeof valor !== 'number') throw new Error('Valor de Euríbor no numérico');

    const periodos = data?.structure?.dimensions?.observation?.[0]?.values || [];
    const periodo = periodos[Number(clave)]?.id || '';

    const dato = { valor, periodo, fuente: 'BCE', ts: Date.now() };
    guardarEuriborCache(dato);
    return dato;
  } finally {
    clearTimeout(t);
  }
}

/**
 * Obtiene el histórico del Euríbor 12 meses (últimos N meses) desde el BCE.
 * @param {number} [meses=24]  Número de observaciones mensuales.
 * @param {number} [timeoutMs=8000]
 * @returns {Promise<Array<{periodo:string, valor:number}>>} Puntos ordenados por fecha.
 */
export async function fetchHistoricoEuribor(meses = 24, timeoutMs = 8000) {
  const url =
    'https://data-api.ecb.europa.eu/service/data/FM/M.U2.EUR.RT.MM.EURIBOR1YD_.HSTA' +
    `?format=jsondata&lastNObservations=${meses}`;
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const serie = data?.dataSets?.[0]?.series?.['0:0:0:0:0:0:0']?.observations;
    const periodos = data?.structure?.dimensions?.observation?.[0]?.values || [];
    if (!serie) throw new Error('Respuesta del BCE sin observaciones');
    const puntos = Object.keys(serie)
      .map((k) => ({ periodo: periodos[Number(k)]?.id || '', valor: serie[k]?.[0] }))
      .filter((p) => typeof p.valor === 'number')
      .sort((a, b) => a.periodo.localeCompare(b.periodo));
    return puntos;
  } finally {
    clearTimeout(t);
  }
}

// ----------------------------------------------------------------------------
//  Serie histórica completa (para las revisiones reales de una hipoteca en curso)
// ----------------------------------------------------------------------------

const SERIE_KEY = 'euribor_serie_v1';
const SERIE_DESDE = '1999-01';

/** Serie cacheada: { ts, puntos: [{ periodo:'AAAA-MM', valor }] } o null. */
export function leerSerieCache() {
  try {
    const d = JSON.parse(localStorage.getItem(SERIE_KEY) || 'null');
    return d && Array.isArray(d.puntos) && d.puntos.length ? d : null;
  } catch {
    return null;
  }
}

/**
 * ¿Hay que volver a pedir la serie? Sí si no hay caché, o si le falta el mes
 * anterior al actual (el BCE publica la media de un mes a primeros del
 * siguiente) y hace más de 6 horas que se pidió.
 */
export function serieDesactualizada(cache, ahora = new Date()) {
  if (!cache) return true;
  const ult = cache.puntos[cache.puntos.length - 1]?.periodo || '';
  const prev = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
  const esperado = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
  return ult < esperado && ahora.getTime() - (cache.ts || 0) > 6 * 3600 * 1000;
}

/**
 * Descarga la serie mensual completa del Euríbor 12 meses (desde 1999) y la
 * guarda en caché. Devuelve los puntos ordenados por fecha.
 */
export async function fetchSerieEuribor(timeoutMs = 15000) {
  const url =
    'https://data-api.ecb.europa.eu/service/data/FM/M.U2.EUR.RT.MM.EURIBOR1YD_.HSTA' +
    `?format=jsondata&startPeriod=${SERIE_DESDE}`;
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const serie = data?.dataSets?.[0]?.series?.['0:0:0:0:0:0:0']?.observations;
    const periodos = data?.structure?.dimensions?.observation?.[0]?.values || [];
    if (!serie) throw new Error('Respuesta del BCE sin observaciones');
    const puntos = Object.keys(serie)
      .map((k) => ({ periodo: periodos[Number(k)]?.id || '', valor: serie[k]?.[0] }))
      .filter((p) => typeof p.valor === 'number' && /^\d{4}-\d{2}$/.test(p.periodo))
      .sort((a, b) => a.periodo.localeCompare(b.periodo));
    if (!puntos.length) throw new Error('Serie vacía');
    try { localStorage.setItem(SERIE_KEY, JSON.stringify({ ts: Date.now(), puntos })); } catch { /* sin espacio: se ignora */ }
    return puntos;
  } finally {
    clearTimeout(t);
  }
}

/**
 * Resuelve el valor del Euríbor a aplicar según los ajustes del usuario.
 * Prioridad:
 *   1. Valor manual, si el usuario lo ha fijado en ajustes.
 *   2. Valor cacheado del BCE.
 *   3. null (la UI pedirá introducirlo a mano).
 *
 * @param {object} ajustes  Ajustes de la app (euriborManual, usarEuriborManual).
 * @returns {{valor:number|null, fuente:string, periodo:string}}
 */
export function resolverEuribor(ajustes) {
  if (ajustes?.usarEuriborManual && typeof ajustes.euriborManual === 'number') {
    return { valor: ajustes.euriborManual, fuente: 'manual', periodo: '' };
  }
  const cache = leerEuriborCache();
  if (cache) return { valor: cache.valor, fuente: 'BCE', periodo: cache.periodo };
  return { valor: null, fuente: 'desconocido', periodo: '' };
}
