// ============================================================================
//  graficos.js · Gráficos en SVG inline, sin dependencias (devuelven strings).
// ----------------------------------------------------------------------------
//  · Heredan los colores del tema con variables CSS: --acento para gráficos de
//    una serie y --serie-1…8 (paleta categórica validada para daltonismo, en
//    orden fijo) cuando hay varias series.
//  · Son interactivos: cada gráfico va en un .grafico-wrap con los datos del
//    tooltip en data-tip; dom.js › activarGraficos() añade la guía y el tooltip.
//  · Marcas finas: líneas de 2 px, área al ~12 %, columnas ≤ 24 px con la punta
//    redondeada y 2 px de separación entre segmentos; rejilla de 1 px discreta.
// ============================================================================

import { esc, euroCorto, euro0, euro, pct, mesCorto, num } from './formato.js';

const W = 340;
const SERIE = (k) => `var(--serie-${k})`;

/** Marcas "bonitas" del eje Y (1, 2, 2,5 o 5 × 10^n) que cubren [min, max]. */
export function ticksBonitos(min, max, n = 4) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (max - min < 1e-9) { max = min + (Math.abs(min) || 1); }
  const paso0 = (max - min) / n;
  const mag = Math.pow(10, Math.floor(Math.log10(paso0)));
  const norm = paso0 / mag;
  const paso = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const ini = Math.floor(min / paso + 1e-9) * paso;
  const fin = Math.ceil(max / paso - 1e-9) * paso;
  const ticks = [];
  for (let v = ini; v <= fin + paso * 1e-6; v += paso) ticks.push(Number(v.toFixed(10)));
  return ticks;
}

/** Leyenda HTML (≥ 2 series). La identidad la lleva la muestra, no el color del texto. */
function leyenda(series) {
  if (series.length < 2) return '';
  return `<div class="g-leyenda">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.nombre)}</span>`).join('')}</div>`;
}

/** Envuelve el SVG con los datos del tooltip (JSON escapado en un atributo). */
function envolver(svg, puntos, extra = '') {
  return `<div class="grafico-wrap" data-tip="${esc(JSON.stringify(puntos))}">${svg}<div class="grafico-tip" hidden></div></div>${extra}`;
}

/** Rectángulo con las dos esquinas superiores redondeadas (base recta). */
function rectArriba(x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h));
  if (h <= 0) return '';
  return `M${x.toFixed(1)},${(y + h).toFixed(1)}V${(y + rr).toFixed(1)}Q${x.toFixed(1)},${y.toFixed(1)} ${(x + rr).toFixed(1)},${y.toFixed(1)}`
    + `H${(x + w - rr).toFixed(1)}Q${(x + w).toFixed(1)},${y.toFixed(1)} ${(x + w).toFixed(1)},${(y + rr).toFixed(1)}V${(y + h).toFixed(1)}Z`;
}

const f1 = (v) => v.toFixed(1);

/**
 * Gráfico de líneas genérico (un solo eje Y).
 * @param {object} o
 * @param {Array} o.series  [{ nombre, valores:number[], color, area?:boolean, puntos?:boolean }]
 * @param {number[]} [o.xs]  Posiciones X numéricas (si no, equiespaciadas por índice).
 * @param {Array} o.etiquetasX  [{ i, texto }] etiquetas del eje X.
 * @param {function} o.tooltip  (i) → { titulo, filas: [[color|null, etiqueta, valor]] }
 * @param {Array} [o.marcasX]  [{ i, etiqueta }] líneas verticales de referencia.
 * @param {Array} [o.refsY]  [{ valor, etiqueta }] líneas horizontales de referencia.
 * @param {boolean} [o.escalon]  Dibuja la línea en escalones (cuotas).
 * @param {number|null} [o.resaltar]  Índice a destacar con un punto mayor.
 */
export function graficoLineas(o) {
  const alto = o.alto || 190;
  const formatoY = o.formatoY || euroCorto;
  const mIzq = 46;
  const mDer = 12;
  const mSup = 14;
  const mInf = 24;
  const iw = W - mIzq - mDer;
  const ih = alto - mSup - mInf;
  const n = Math.max(...o.series.map((s) => s.valores.length));
  const xs = o.xs || Array.from({ length: n }, (_, i) => i);
  const xMin = xs[0];
  const xMax = xs[xs.length - 1];

  const todos = o.series.flatMap((s) => s.valores.filter(Number.isFinite));
  (o.refsY || []).forEach((r) => todos.push(r.valor));
  const ticks = ticksBonitos(o.yMin ?? Math.min(0, ...todos), o.yMax ?? Math.max(...todos), 4);
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const px = (i) => mIzq + (xMax === xMin ? iw / 2 : ((xs[i] - xMin) / (xMax - xMin)) * iw);
  const py = (v) => mSup + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const base = py(Math.max(lo, Math.min(hi, 0)));

  const rejilla = ticks.map((t) => `
    <line x1="${mIzq}" x2="${W - mDer}" y1="${f1(py(t))}" y2="${f1(py(t))}" class="${t === 0 ? 'g-base' : 'g-grid'}"/>
    <text x="${mIzq - 6}" y="${f1(py(t) + 3.5)}" text-anchor="end" class="g-eje">${esc(formatoY(t))}</text>`).join('');

  const ejeX = (o.etiquetasX || []).map(({ i, texto }, k, arr) => {
    const anchor = k === 0 && arr.length > 1 ? 'start' : (k === arr.length - 1 && arr.length > 1 ? 'end' : 'middle');
    return `<text x="${f1(px(i))}" y="${alto - 6}" text-anchor="${anchor}" class="g-eje">${esc(texto)}</text>`;
  }).join('');

  const trazos = o.series.map((s) => {
    const pts = s.valores.map((v, i) => (Number.isFinite(v) ? [px(i), py(v)] : null)).filter(Boolean);
    if (!pts.length) return '';
    let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
    for (let k = 1; k < pts.length; k++) {
      d += o.escalon ? `H${f1(pts[k][0])}V${f1(pts[k][1])}` : `L${f1(pts[k][0])},${f1(pts[k][1])}`;
    }
    const area = s.area
      ? `<path d="${d}V${f1(base)}H${f1(pts[0][0])}Z" fill="${s.color}" fill-opacity="0.12" stroke="none"/>` : '';
    const puntos = s.puntos
      ? pts.map(([x, y]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="3.5" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>`).join('') : '';
    return `${area}<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${puntos}`;
  }).join('');

  const marcasX = (o.marcasX || []).filter((m) => m.i >= 0 && m.i <= n - 1).map((m) => {
    // Índice fraccionario: interpola la posición.
    const i0 = Math.floor(m.i);
    const x = i0 >= n - 1 ? px(n - 1) : px(i0) + (px(i0 + 1) - px(i0)) * (m.i - i0);
    const anchor = x > W - 60 ? 'end' : 'start';
    return `<line x1="${f1(x)}" x2="${f1(x)}" y1="${mSup}" y2="${mSup + ih}" class="g-ref"/>
      <text x="${f1(anchor === 'end' ? x - 4 : x + 4)}" y="${mSup + 8}" text-anchor="${anchor}" class="g-ref-txt">${esc(m.etiqueta)}</text>`;
  }).join('');

  const refsY = (o.refsY || []).map((r) => `<line x1="${mIzq}" x2="${W - mDer}" y1="${f1(py(r.valor))}" y2="${f1(py(r.valor))}" class="g-ref"/>
      ${r.etiqueta ? `<text x="${W - mDer}" y="${f1(py(r.valor) - 4)}" text-anchor="end" class="g-ref-txt">${esc(r.etiqueta)}</text>` : ''}`).join('');

  const resaltado = o.resaltar != null && o.series[0] && Number.isFinite(o.series[0].valores[o.resaltar])
    ? `<circle cx="${f1(px(o.resaltar))}" cy="${f1(py(o.series[0].valores[o.resaltar]))}" r="5.5" fill="${o.series[0].color}" stroke="var(--surface)" stroke-width="2"/>` : '';

  const puntos = [];
  for (let i = 0; i < n; i++) {
    const tt = o.tooltip(i);
    if (!tt) continue;
    puntos.push({
      x: Number(f1(px(i))),
      t: tt.titulo,
      f: tt.filas,
      y: o.series.filter((s) => Number.isFinite(s.valores[i])).map((s) => [Number(f1(py(s.valores[i]))), s.color]),
    });
  }

  const svg = `
    <svg class="grafico" viewBox="0 0 ${W} ${alto}" role="img" aria-label="${esc(o.aria || '')}">
      ${rejilla}${refsY}${marcasX}${trazos}${resaltado}${ejeX}
      <line class="g-guia" x1="0" x2="0" y1="${mSup}" y2="${mSup + ih}" visibility="hidden"/>
      <g class="g-marcas"></g>
    </svg>`;
  return envolver(svg, puntos, leyenda(o.series));
}

/**
 * Columnas apiladas genéricas (un solo eje Y, desde 0).
 * @param {object} o
 * @param {Array} o.capas  [{ nombre, valores:number[], color }] de abajo arriba.
 * @param {Array} o.etiquetasX  [{ i, texto }]
 * @param {function} o.tooltip  (i) → { titulo, filas }
 * @param {function} [o.etiquetaTope]  (i) → texto sobre la columna (un número).
 */
export function graficoColumnas(o) {
  const alto = o.alto || 190;
  const formatoY = o.formatoY || euroCorto;
  const mIzq = 46;
  const mDer = 12;
  const mSup = o.etiquetaTope ? 20 : 12;
  const dosLineas = (o.etiquetasX || []).some((e) => String(e.texto).includes('\n'));
  const mInf = dosLineas ? 36 : 24;
  const iw = W - mIzq - mDer;
  const ih = alto - mSup - mInf;
  const n = Math.max(...o.capas.map((c) => c.valores.length));
  const totales = Array.from({ length: n }, (_, i) => o.capas.reduce((s, c) => s + Math.max(0, c.valores[i] || 0), 0));
  const ticks = ticksBonitos(0, Math.max(...totales, 1), 4);
  const hi = ticks[ticks.length - 1];
  const slot = iw / n;
  const bw = Math.max(2, Math.min(24, slot * 0.66));
  const GAP = n > 40 ? 1 : 2;
  const cx = (i) => mIzq + slot * i + slot / 2;
  const alturaDe = (v) => (Math.max(0, v) / hi) * ih;
  const yBase = mSup + ih;

  const rejilla = ticks.map((t) => `
    <line x1="${mIzq}" x2="${W - mDer}" y1="${f1(yBase - alturaDe(t))}" y2="${f1(yBase - alturaDe(t))}" class="${t === 0 ? 'g-base' : 'g-grid'}"/>
    <text x="${mIzq - 6}" y="${f1(yBase - alturaDe(t) + 3.5)}" text-anchor="end" class="g-eje">${esc(formatoY(t))}</text>`).join('');

  let barras = '';
  for (let i = 0; i < n; i++) {
    const x = cx(i) - bw / 2;
    let y = yBase;
    const visibles = o.capas.map((c, k) => ({ k, v: Math.max(0, c.valores[i] || 0) })).filter((s) => alturaDe(s.v) > 0.3);
    visibles.forEach((s, idx) => {
      const h = alturaDe(s.v);
      const top = idx === visibles.length - 1;
      // 2 px de separación (color de la superficie) entre segmentos apilados.
      const hDibujo = idx > 0 ? Math.max(0.5, h - GAP) : h;
      const yDibujo = y - h;
      barras += top
        ? `<path d="${rectArriba(x, yDibujo, bw, hDibujo, 4)}" fill="${o.capas[s.k].color}"/>`
        : `<rect x="${f1(x)}" y="${f1(yDibujo)}" width="${f1(bw)}" height="${f1(hDibujo)}" fill="${o.capas[s.k].color}"/>`;
      y -= h;
    });
    if (o.etiquetaTope) {
      barras += `<text x="${f1(cx(i))}" y="${f1(y - 5)}" text-anchor="middle" class="g-valor">${esc(o.etiquetaTope(i))}</text>`;
    }
  }

  const ejeX = (o.etiquetasX || []).map(({ i, texto }) => {
    const lineas = String(texto).split('\n');
    const y0 = alto - 6 - (lineas.length - 1) * 12;
    return `<text x="${f1(cx(i))}" y="${y0}" text-anchor="middle" class="g-eje">${lineas.map((l, k) => `<tspan x="${f1(cx(i))}" dy="${k ? 12 : 0}">${esc(l)}</tspan>`).join('')}</text>`;
  }).join('');

  const puntos = [];
  for (let i = 0; i < n; i++) {
    const tt = o.tooltip(i);
    if (tt) puntos.push({ x: Number(f1(cx(i))), t: tt.titulo, f: tt.filas, y: [] });
  }

  const svg = `
    <svg class="grafico" viewBox="0 0 ${W} ${alto}" role="img" aria-label="${esc(o.aria || '')}">
      ${rejilla}
      <line class="g-guia" x1="0" x2="0" y1="${mSup}" y2="${yBase}" visibility="hidden"/>
      ${barras}${ejeX}
      <g class="g-marcas"></g>
    </svg>`;
  return envolver(svg, puntos, leyenda(o.capas));
}

/** Etiquetas X espaciadas: primera, intermedias y última (máx. `max`). */
function etiquetasEspaciadas(n, texto, max = 5) {
  if (n <= 0) return [];
  if (n === 1) return [{ i: 0, texto: texto(0) }];
  const paso = Math.max(1, Math.ceil((n - 1) / (max - 1)));
  const out = [];
  for (let i = 0; i < n - 1; i += paso) out.push({ i, texto: texto(i) });
  // Evita que la penúltima etiqueta pise a la última.
  if (out.length > 1 && (n - 1) - out[out.length - 1].i < paso * 0.75) out.pop();
  out.push({ i: n - 1, texto: texto(n - 1) });
  return out;
}

// ----------------------------------------------------------------------------
//  Gráficos concretos
// ----------------------------------------------------------------------------

/**
 * Evolución del capital pendiente. Con aportaciones extra se compara con el
 * escenario sin ellas.
 * @param {object} o
 * @param {Array} o.anual  Resumen anual vigente ({ pendiente }).
 * @param {Array} [o.anualBase]  Resumen anual sin aportaciones (para comparar).
 * @param {number} o.capital
 * @param {function} o.etiqueta  (i) → texto del punto i (0 = firma), para el tooltip.
 * @param {function} [o.etiquetaEje]  (i) → texto corto para el eje X.
 * @param {number|null} [o.hoy]  Índice (fraccionario) del mes actual.
 */
export function graficoCapitalPendiente(o) {
  const conBase = !!o.anualBase;
  const n = 1 + Math.max(o.anual.length, conBase ? o.anualBase.length : 0);
  const serieDe = (anual) => Array.from({ length: n }, (_, i) => (i === 0 ? o.capital : (anual[i - 1] ? anual[i - 1].pendiente : 0)));
  const vigente = serieDe(o.anual);
  const series = conBase
    ? [
      { nombre: 'Sin aportaciones', valores: serieDe(o.anualBase), color: SERIE(1) },
      { nombre: 'Con aportaciones', valores: vigente, color: SERIE(2), area: true },
    ]
    : [{ nombre: 'Capital pendiente', valores: vigente, color: 'var(--acento)', area: true }];
  return graficoLineas({
    series,
    aria: 'Evolución del capital pendiente',
    etiquetasX: etiquetasEspaciadas(n, o.etiquetaEje || o.etiqueta),
    marcasX: o.hoy != null ? [{ i: o.hoy, etiqueta: 'Hoy' }] : [],
    tooltip: (i) => ({
      titulo: o.etiqueta(i),
      filas: series.map((s) => [s.color, s.nombre, euro0(s.valores[i])]),
    }),
  });
}

/** Columnas por año: capital amortizado + intereses pagados. */
export function graficoComposicion(anual, etiqueta) {
  const capas = [
    { nombre: 'Capital amortizado', valores: anual.map((a) => a.amortizado), color: SERIE(1) },
    { nombre: 'Intereses', valores: anual.map((a) => a.interes), color: SERIE(2) },
  ];
  return graficoColumnas({
    capas,
    aria: 'Composición de lo pagado cada año',
    etiquetasX: etiquetasEspaciadas(anual.length, etiqueta),
    tooltip: (i) => ({
      titulo: etiqueta(i),
      filas: [
        [SERIE(1), 'Capital', euro0(anual[i].amortizado)],
        [SERIE(2), 'Intereses', euro0(anual[i].interes)],
        [null, 'Total pagado', euro0(anual[i].amortizado + anual[i].interes)],
        [null, '% intereses', pct(((anual[i].interes) * 100) / ((anual[i].amortizado + anual[i].interes) || 1), 0)],
      ],
    }),
  });
}

/** Cuota mes a mes en escalones (útil con tramos, revisiones o aportaciones). */
export function graficoEvolucionCuota(filas, etiquetaMes, etiquetaEje = etiquetaMes) {
  const valores = filas.map((f) => f.cuota);
  return graficoLineas({
    series: [{ nombre: 'Cuota', valores, color: 'var(--acento)' }],
    escalon: true,
    aria: 'Evolución de la cuota mensual',
    yMin: 0,
    etiquetasX: etiquetasEspaciadas(filas.length, (i) => etiquetaEje(filas[i].mes)),
    tooltip: (i) => ({ titulo: etiquetaMes(filas[i].mes), filas: [[null, 'Cuota', euro(filas[i].cuota)], [null, 'Intereses', euro(filas[i].interes)]] }),
  });
}

/** Sensibilidad de la cuota al Euríbor (escenarios). */
export function graficoSensibilidad(escenarios) {
  const xs = escenarios.map((e) => e.euribor);
  const idxBase = escenarios.findIndex((e) => e.delta === 0);
  return graficoLineas({
    series: [{ nombre: 'Cuota', valores: escenarios.map((e) => e.cuotaVariable), color: 'var(--acento)', puntos: true }],
    xs,
    resaltar: idxBase >= 0 ? idxBase : null,
    aria: 'Cuota según el Euríbor',
    yMin: Math.min(...escenarios.map((e) => e.cuotaVariable)) * 0.9,
    etiquetasX: escenarios.map((e, i) => ({ i, texto: pct(e.euribor, 1) })).filter((_, i, arr) => i === 0 || i === arr.length - 1 || i === idxBase),
    tooltip: (i) => ({
      titulo: `Euríbor ${pct(escenarios[i].euribor)}${escenarios[i].delta === 0 ? ' (actual)' : ''}`,
      filas: [[null, 'Cuota', euro(escenarios[i].cuotaVariable)], [null, 'Intereses totales', euro0(escenarios[i].totalIntereses)]],
    }),
  });
}

/** Histórico del Euríbor 12 meses. */
export function graficoHistoricoEuribor(puntos) {
  if (!puntos || puntos.length < 2) return '<p class="muted">Histórico no disponible.</p>';
  const valores = puntos.map((p) => p.valor);
  return graficoLineas({
    series: [{ nombre: 'Euríbor', valores, color: 'var(--acento)' }],
    formatoY: (v) => pct(v, 1),
    yMin: Math.min(...valores) - 0.1,
    yMax: Math.max(...valores) + 0.1,
    resaltar: puntos.length - 1,
    alto: 170,
    aria: 'Histórico del Euríbor a 12 meses',
    etiquetasX: etiquetasEspaciadas(puntos.length, (i) => mesCorto(puntos[i].periodo), 4),
    tooltip: (i) => ({ titulo: mesCorto(puntos[i].periodo), filas: [[null, 'Euríbor 12 m', pct(puntos[i].valor, 3)]] }),
  });
}

/** Comparador: coste total apilado (capital + intereses + comisión y productos). */
/** Parte un nombre en hasta dos líneas de ~`max` caracteres (con … si no cabe). */
function dosLineasDe(nombre, max) {
  const palabras = String(nombre).split(/\s+/).filter(Boolean);
  const lineas = [''];
  for (const p of palabras) {
    const actual = lineas[lineas.length - 1];
    if (!actual) lineas[lineas.length - 1] = p;
    else if ((actual + ' ' + p).length <= max) lineas[lineas.length - 1] = `${actual} ${p}`;
    else if (lineas.length < 2) lineas.push(p);
    else { lineas[1] = `${lineas[1]} ${p}`; }
  }
  return lineas.map((l) => (l.length > max ? `${l.slice(0, max - 1)}…` : l)).join('\n');
}

export function graficoComparadorCoste(hipos) {
  if (!hipos.length) return '';
  const maxCar = Math.max(6, Math.floor(280 / hipos.length / 6.2));
  const corto = (s) => dosLineasDe(s, maxCar);
  const capas = [
    { nombre: 'Capital', valores: hipos.map((h) => h.capital), color: SERIE(1) },
    { nombre: 'Intereses', valores: hipos.map((h) => h.totalIntereses), color: SERIE(2) },
    { nombre: 'Comisión y productos', valores: hipos.map((h) => h.extras), color: SERIE(3) },
  ];
  return graficoColumnas({
    capas,
    alto: 210,
    aria: 'Coste total de cada hipoteca',
    etiquetasX: hipos.map((h, i) => ({ i, texto: corto(h.nombre) })),
    etiquetaTope: (i) => euroCorto(hipos[i].costeTotal),
    tooltip: (i) => ({
      titulo: hipos[i].nombre,
      filas: [
        [SERIE(1), 'Capital', euro0(hipos[i].capital)],
        [SERIE(2), 'Intereses', euro0(hipos[i].totalIntereses)],
        [SERIE(3), 'Comisión y productos', euro0(hipos[i].extras)],
        [null, 'Coste total', euro0(hipos[i].costeTotal)],
      ],
    }),
  });
}

/**
 * Comparador: cuota de cada hipoteca a lo largo de los años (máx. 8 series,
 * colores en orden fijo por posición en la lista de guardadas).
 * @param {Array} hipos  [{ nombre, cuotasAnuales:number[], slot:number }]
 */
export function graficoComparadorCuotas(hipos) {
  const lista = hipos.slice(0, 8);
  const n = Math.max(...lista.map((h) => h.cuotasAnuales.length));
  const series = lista.map((h) => ({
    nombre: h.nombre,
    valores: Array.from({ length: n }, (_, i) => (i < h.cuotasAnuales.length ? h.cuotasAnuales[i] : null)),
    color: SERIE(h.slot),
  }));
  return graficoLineas({
    series,
    escalon: true,
    yMin: 0,
    aria: 'Cuota mensual de cada hipoteca por año',
    etiquetasX: etiquetasEspaciadas(n, (i) => `Año ${i + 1}`),
    tooltip: (i) => ({
      titulo: `Año ${i + 1}`,
      filas: series.map((s) => [s.color, s.nombre, Number.isFinite(s.valores[i]) ? euro0(s.valores[i]) : 'pagada']),
    }),
  });
}

/** Cambio de hipoteca: ahorro acumulado (pagos ahorrados − costes del cambio). */
export function graficoAhorroAcumulado(serie, mesesEquilibrio) {
  const valores = serie.map((p) => p.acumulado);
  const idxEq = mesesEquilibrio != null && mesesEquilibrio > 0
    ? serie.findIndex((p) => p.mes >= mesesEquilibrio) : -1;
  return graficoLineas({
    series: [{ nombre: 'Ahorro acumulado', valores, color: 'var(--acento)', area: true }],
    aria: 'Ahorro acumulado del cambio de hipoteca',
    refsY: [{ valor: 0, etiqueta: '' }],
    marcasX: idxEq > 0 ? [{ i: idxEq, etiqueta: 'Recuperado' }] : [],
    etiquetasX: etiquetasEspaciadas(serie.length, (i) => (serie[i].mes === 0 ? 'Hoy' : `Año ${num(serie[i].mes / 12)}`)),
    tooltip: (i) => ({
      titulo: serie[i].mes === 0 ? 'Al cambiar' : `Mes ${serie[i].mes}`,
      filas: [[null, valores[i] >= 0 ? 'Ahorro acumulado' : 'Pendiente de recuperar', euro0(Math.abs(valores[i]))]],
    }),
  });
}

/** Amortizar vs invertir: patrimonio neto (inversión − deuda) en cada escenario. */
export function graficoAmortizarInvertir(serie) {
  const series = [
    { nombre: 'Amortizar', valores: serie.map((p) => p.netoA), color: SERIE(1) },
    { nombre: 'Invertir', valores: serie.map((p) => p.netoB), color: SERIE(2) },
  ];
  return graficoLineas({
    series,
    aria: 'Patrimonio neto: amortizar frente a invertir',
    refsY: [{ valor: 0, etiqueta: '' }],
    etiquetasX: etiquetasEspaciadas(serie.length, (i) => (serie[i].mes === 0 ? 'Hoy' : `Año ${num(serie[i].mes / 12)}`)),
    tooltip: (i) => ({
      titulo: serie[i].mes === 0 ? 'Hoy' : `Mes ${serie[i].mes}`,
      filas: series.map((s) => [s.color, s.nombre, euro0(s.valores[i])]),
    }),
  });
}
