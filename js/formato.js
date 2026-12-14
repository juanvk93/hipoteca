// ============================================================================
//  formato.js · Formateadores compartidos (puros): dinero, %, fechas y escape
// ============================================================================

const fmtEuro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });
const fmtEuro0 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const fmtNum = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const fmtNum1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });

const fin = (n) => (Number.isFinite(n) ? n : 0);

export const euro = (n) => fmtEuro.format(fin(n));
export const euro0 = (n) => fmtEuro0.format(fin(n));
export const pct = (n, d = 2) => `${fin(n).toFixed(d).replace('.', ',')} %`;
export const num = (n) => fmtNum.format(fin(n));
export const num1 = (n) => fmtNum1.format(fin(n));
/** Importe con signo explícito: +120 € / −80 €. */
export const euroSigno = (n) => `${fin(n) > 0 ? '+' : fin(n) < 0 ? '−' : ''}${fmtEuro0.format(Math.abs(fin(n)))}`;

/** Importe compacto para ejes y etiquetas: 950 €, 1100 €, 12,5 k€, 1,2 M€. */
export function euroCorto(n) {
  const v = Math.abs(fin(n));
  const s = n < 0 ? '−' : '';
  if (v >= 1e6) return `${s}${fmtNum1.format(v / 1e6)} M€`;
  if (v >= 10000) return `${s}${fmtNum1.format(v / 1000)} k€`;
  return `${s}${fmtEuro0.format(v)}`;
}

/** Escapa texto para insertarlo de forma segura en HTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

const NOMBRE_TIPO = { fija: 'Fija', variable: 'Variable', mixta: 'Mixta' };
/** Nombre legible de un tipo de hipoteca (nunca devuelve texto sin escapar). */
export const nombreTipo = (t) => NOMBRE_TIPO[t] || esc(t);

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_ABREV = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** 'AAAA-MM' → 'mayo 2026'. */
export function mesLargo(p) {
  if (!/^\d{4}-\d{2}$/.test(p || '')) return p || '';
  const [a, m] = p.split('-');
  return `${MESES[parseInt(m, 10) - 1]} ${a}`;
}

/** 'AAAA-MM' → 'may 26'. */
export function mesCorto(p) {
  if (!/^\d{4}-\d{2}$/.test(p || '')) return p || '';
  const [a, m] = p.split('-');
  return `${MESES_ABREV[parseInt(m, 10) - 1]} ${a.slice(2)}`;
}

/** 'AAAA-MM' → 'may 2026'. */
export function mesMedio(p) {
  if (!/^\d{4}-\d{2}$/.test(p || '')) return p || '';
  const [a, m] = p.split('-');
  return `${MESES_ABREV[parseInt(m, 10) - 1]} ${a}`;
}

/** Meses → "2 años y 3 meses", "11 meses", "5 años". */
export function duracion(meses) {
  const m = Math.max(0, Math.round(fin(meses)));
  const a = Math.floor(m / 12);
  const r = m % 12;
  const ta = a ? `${a} ${a === 1 ? 'año' : 'años'}` : '';
  const tm = r ? `${r} ${r === 1 ? 'mes' : 'meses'}` : '';
  if (ta && tm) return `${ta} y ${tm}`;
  return ta || tm || '0 meses';
}
