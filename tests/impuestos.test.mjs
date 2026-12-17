// Tests de impuestos y gastos de compra por CCAA (tablas revisadas en dic-2026).
// Los casos con cifra concreta salen de ejemplos de las normas o de las webs
// oficiales de cada comunidad (ver js/impuestos.js, campo `fuente`).
import { seccion, ok, aprox } from './harness.mjs';
import { calcularImpuestos, cuotaEscala, TASACION_EUR, CCAA } from '../js/impuestos.js';

const EPS = 0.01;
const imp = (o) => calcularImpuestos({ capital: 0, comisionApertura: 0, ...o });

seccion('Gastos, entrada y ahorro necesario');
{
  const r = calcularImpuestos({ valorInmueble: 200000, capital: 150000, comisionApertura: 1000, ccaaId: 13, obraNueva: false, viviendaHabitual: false });
  aprox(r.valorITP, 200000 * 0.06, EPS, 'ITP Madrid 6 % (no habitual)');
  aprox(r.valorIVA, 0, EPS, 'sin IVA en 2ª mano');
  aprox(r.valorAJD, 0, EPS, 'sin AJD en 2ª mano (tributa por ITP)');
  ok(r.ajdPct === 0, 'ajdPct = 0 en 2ª mano');
  aprox(r.gastosFijos, 200000 * 0.005 + 200000 * 0.0025 + 300 + TASACION_EUR, EPS, 'gastos fijos (con tasación por defecto)');
  aprox(r.valorTasacion, TASACION_EUR, EPS, 'tasación por defecto');
  const conTas = calcularImpuestos({ valorInmueble: 200000, capital: 150000, ccaaId: 13, tasacion: 550 });
  aprox(conTas.valorTasacion, 550, EPS, 'tasación indicada');
  aprox(conTas.impuestosTotales - r.impuestosTotales, 550 - TASACION_EUR, EPS, 'la tasación suma a los gastos');
  aprox(r.impuestosTotales, r.valorITP + r.valorAJD + r.gastosFijos, EPS, 'total impuestos');
  aprox(r.entrada, 50000, EPS, 'entrada = precio - hipoteca');
  aprox(r.ahorroNecesario, r.entrada + r.impuestosTotales + 1000, EPS, 'ahorro = entrada + impuestos + comisión');
}

seccion('Escalas: progresiva, única y con corrección de umbral');
{
  const aragon = CCAA.find((c) => c.id === 2).itp;
  aprox(cuotaEscala(480000, aragon), 38950, EPS, 'Aragón: ejemplo oficial 480.000 € → 38.950 €');
  aprox(cuotaEscala(400000, aragon), 32000, EPS, 'Aragón: 400.000 € → 32.000 €');
  aprox(cuotaEscala(500000, CCAA.find((c) => c.id === 4).itp), 41000, EPS, 'Baleares: 500.000 € → 41.000 €');
  aprox(cuotaEscala(480000, CCAA.find((c) => c.id === 3).itp), 480000 * 0.09, EPS, 'Asturias: 480.000 € → 9 % sobre todo (consulta 1/2018)');
  aprox(cuotaEscala(1200000, CCAA.find((c) => c.id === 10).itp), 1200000 * 0.11, EPS, 'Valencia: > 1 M€ → 11 % sobre todo');
  aprox(cuotaEscala(300000, CCAA.find((c) => c.id === 7).itp), 250000 * 0.08 + 50000 * 0.1, EPS, 'Castilla y León: 8 % hasta 250.000 € y 10 % el resto');
  const ajdMadrid = CCAA.find((c) => c.id === 13).ajd;
  aprox(cuotaEscala(100000, ajdMadrid), 400, EPS, 'AJD Madrid ≤ 120.000 € → 0,4 %');
  aprox(cuotaEscala(150000, ajdMadrid), 750, EPS, 'AJD Madrid ≤ 180.000 € → 0,5 % sobre todo');
  aprox(cuotaEscala(120100, ajdMadrid), 480 + 100, EPS, 'AJD Madrid: al pasar el umbral la cuota no sube más que la base');
  aprox(cuotaEscala(0, ajdMadrid), 0, EPS, 'base 0 → 0');
}

seccion('Tipos reducidos (2ª mano, ITP)');
{
  aprox(imp({ valorInmueble: 200000, ccaaId: 13, viviendaHabitual: true }).itpPct, 5.4, 1e-9, 'Madrid: bonificación del 10 % hasta 250.000 € → 5,4 %');
  aprox(imp({ valorInmueble: 260000, ccaaId: 13, viviendaHabitual: true }).itpPct, 6, 1e-9, 'Madrid: por encima de 250.000 € → 6 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 13, viviendaHabitual: true, comprador: { familiaNumerosa: true } }).itpPct, 4, 1e-9, 'Madrid: familia numerosa 4 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 13, viviendaHabitual: true, comprador: { edad: 30, rural: true } }).valorITP, 0, EPS, 'Madrid: joven en municipio < 2.500 hab. → 100 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 13, viviendaHabitual: true, comprador: { edad: 30 } }).itpPct, 5.4, 1e-9, 'Madrid: joven fuera de zona rural → solo el 10 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 13, viviendaHabitual: false, comprador: { familiaNumerosa: true } }).itpPct, 6, 1e-9, 'sin vivienda habitual no hay reducido');

  aprox(imp({ valorInmueble: 140000, ccaaId: 1, viviendaHabitual: true, comprador: { edad: 34 } }).itpPct, 3.5, 1e-9, 'Andalucía: menor de 35 → 3,5 %');
  aprox(imp({ valorInmueble: 140000, ccaaId: 1, viviendaHabitual: true, comprador: { edad: 35 } }).itpPct, 6, 1e-9, 'Andalucía: con 35 años ya no (6 % habitual ≤ 150.000 €)');
  aprox(imp({ valorInmueble: 200000, ccaaId: 1, viviendaHabitual: true, comprador: { discapacidad: 33 } }).itpPct, 3.5, 1e-9, 'Andalucía: discapacidad ≥ 33 % hasta 250.000 €');

  const cant = imp({ valorInmueble: 400000, ccaaId: 6, viviendaHabitual: true });
  aprox(cant.valorITP, 300000 * 0.07 + 100000 * 0.09, EPS, 'Cantabria: 7 % hasta 300.000 € y 9 % el exceso');
  const bal = imp({ valorInmueble: 300000, ccaaId: 4, viviendaHabitual: true, comprador: { edad: 30 } });
  aprox(bal.valorITP, 270151.2 * 0.02 + (300000 - 270151.2) * 0.08, EPS, 'Baleares: joven 2 % hasta 270.151,20 € y 8 % el exceso');
  aprox(imp({ valorInmueble: 340000, ccaaId: 4, viviendaHabitual: true }).valorITP, cuotaEscala(340000, CCAA.find((c) => c.id === 4).itp), EPS, 'Baleares: por encima del límite de la isla, escala general');
  aprox(imp({ valorInmueble: 100000, ccaaId: 2, viviendaHabitual: true, comprador: { edad: 30 } }).itpPct, 7, 1e-9, 'Aragón: joven ≤ 100.000 € → bonificación del 12,5 % (7 %)');
  aprox(imp({ valorInmueble: 180000, ccaaId: 15, viviendaHabitual: true, comprador: { familiaNumerosa: true } }).valorITP, 180000 * 0.05, EPS, 'Navarra: 5 % hasta 180.304 €');
  aprox(imp({ valorInmueble: 200000, ccaaId: 15, viviendaHabitual: true, comprador: { familiaNumerosa: true } }).valorITP, 180304 * 0.05 + 19696 * 0.06, EPS, 'Navarra: el exceso sobre 180.304 € al 6 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 16, viviendaHabitual: true }).itpPct, 2.5, 1e-9, 'Bizkaia: vivienda habitual 2,5 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 18 }).itpPct, 3, 1e-9, 'Ceuta: 6 % con bonificación del 50 % → 3 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 14 }).itpPct, 7.75, 1e-9, 'Murcia: 7,75 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 14, viviendaHabitual: true, comprador: { edad: 40 } }).itpPct, 3, 1e-9, 'Murcia: hasta 40 años incluidos → 3 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 10, viviendaHabitual: true, comprador: { edad: 30 } }).itpPct, 8, 1e-9, 'Valencia: joven por encima de 180.000 € → 8 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 10 }).itpPct, 9, 1e-9, 'Valencia: general 9 % (desde junio de 2026)');
  aprox(imp({ valorInmueble: 700000, ccaaId: 9 }).valorITP, 600000 * 0.1 + 100000 * 0.11, EPS, 'Cataluña: escala 10 % / 11 %');
  aprox(imp({ valorInmueble: 230000, ccaaId: 8, viviendaHabitual: true, comprador: { edad: 30 } }).itpPct, 3, 1e-9, 'Castilla-La Mancha: joven ≤ 240.000 € → 3 %');
  aprox(imp({ valorInmueble: 250000, ccaaId: 8, viviendaHabitual: true, comprador: { edad: 30 } }).itpPct, 9, 1e-9, 'Castilla-La Mancha: por encima de 240.000 € no hay reducido');
  aprox(imp({ valorInmueble: 200000, ccaaId: 11 }).itpPct, 8, 1e-9, 'Extremadura: 8 % hasta 360.000 €');

  const ben = imp({ valorInmueble: 140000, ccaaId: 1, viviendaHabitual: true, comprador: { edad: 30 } }).itpBeneficio;
  ok(ben && ben.etiqueta.includes('Jóvenes hasta 34 años') && Math.abs(ben.pctGeneral - 7) < 1e-9, `beneficio descrito con el tipo sin reducir (${ben?.etiqueta})`);
  ok(imp({ valorInmueble: 300000, ccaaId: 1, viviendaHabitual: true }).itpBeneficio === null, 'sin beneficio → null');
}

seccion('Obra nueva: IVA / IGIC / IPSI y AJD');
{
  const on = imp({ valorInmueble: 300000, ccaaId: 13, obraNueva: true, viviendaHabitual: true });
  aprox(on.valorIVA, 30000, EPS, 'IVA 10 % obra nueva');
  aprox(on.valorITP, 0, EPS, 'sin ITP en obra nueva');
  aprox(on.ajdPct, 0.75, 1e-9, 'AJD Madrid 0,75 % por encima de 250.000 € (sin bonificación)');
  aprox(imp({ valorInmueble: 200000, ccaaId: 13, obraNueva: true, viviendaHabitual: true }).ajdPct, 0.675, 1e-9, 'AJD Madrid habitual ≤ 250.000 € → 0,75 % − 10 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 13, obraNueva: true, viviendaHabitual: true, comprador: { viviendaProtegida: true } }).ivaPct, 4, 1e-9, 'IVA 4 % en vivienda protegida');
  ok(on.ivaNombre === 'IVA', 'nombre IVA');

  const can = imp({ valorInmueble: 300000, ccaaId: 5, obraNueva: true });
  aprox(can.ivaPct, 7, 1e-9, 'IGIC 7 % en Canarias (no habitual)');
  ok(can.ivaNombre === 'IGIC', 'nombre IGIC');
  aprox(imp({ valorInmueble: 180000, ccaaId: 5, obraNueva: true, viviendaHabitual: true }).ivaPct, 5, 1e-9, 'IGIC 5 % vivienda habitual ≤ 200.000 €');
  aprox(imp({ valorInmueble: 180000, ccaaId: 5, obraNueva: true, viviendaHabitual: true, comprador: { edad: 40 } }).ivaPct, 3, 1e-9, 'IGIC 3 % hasta 40 años');
  aprox(imp({ valorInmueble: 180000, ccaaId: 5, obraNueva: true, viviendaHabitual: true }).ajdPct, 1, 1e-9, 'Canarias: la vivienda habitual sin colectivo no reduce el AJD');

  ok(imp({ valorInmueble: 200000, ccaaId: 18, obraNueva: true }).ivaNombre === 'IPSI', 'Ceuta: IPSI en lugar de IVA');
  aprox(imp({ valorInmueble: 200000, ccaaId: 18, obraNueva: true }).ivaPct, 0.5, 1e-9, 'Ceuta: IPSI 0,5 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 18, obraNueva: true }).ajdPct, 0.25, 1e-9, 'Ceuta: AJD 0,5 % con bonificación del 50 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 19, obraNueva: true }).ivaPct, 4, 1e-9, 'Melilla: IPSI 4 %');
  aprox(imp({ valorInmueble: 200000, ccaaId: 19, obraNueva: true, comprador: { viviendaProtegida: true } }).ivaPct, 0.5, 1e-9, 'Melilla: IPSI 0,5 % en VPO');

  aprox(imp({ valorInmueble: 200000, ccaaId: 10, obraNueva: true, viviendaHabitual: true }).ajdPct, 0.1, 1e-9, 'Valencia: AJD 0,1 % en vivienda habitual');
  aprox(imp({ valorInmueble: 200000, ccaaId: 10, obraNueva: true }).ajdPct, 1.4, 1e-9, 'Valencia: AJD 1,4 % si no es habitual');
  aprox(imp({ valorInmueble: 200000, ccaaId: 9, obraNueva: true, viviendaHabitual: true, comprador: { edad: 35 } }).valorAJD, 0, EPS, 'Cataluña: AJD bonificado al 100 % hasta 35 años');
  aprox(imp({ valorInmueble: 200000, ccaaId: 16, obraNueva: true }).valorAJD, 0, EPS, 'País Vasco: primera transmisión exenta de AJD');
  aprox(imp({ valorInmueble: 200000, ccaaId: 1, obraNueva: true }).ajdPct, 1.2, 1e-9, 'Andalucía: AJD 1,2 %');
}

seccion('Tablas completas y coherentes');
{
  ok(CCAA.length === 21 && new Set(CCAA.map((c) => c.id)).size === 21, '21 territorios con id único');
  ok(CCAA.every((c) => !c.pendiente), 'ninguna comunidad pendiente de revisar');
  ok(CCAA.every((c) => typeof c.fuente === 'string' && c.fuente.startsWith('https://')), 'todas tienen fuente');
  const colectivos = new Set(['habitual', 'joven', 'familiaNumerosa', 'monoparental', 'discapacidad', 'viviendaProtegida', 'rural']);
  const todos = CCAA.flatMap((c) => [...c.itpReducidos, ...c.ajdReducidos, ...(c.iva?.reducidos || [])]);
  ok(todos.every((b) => colectivos.has(b.colectivo)), 'colectivos conocidos');
  ok(todos.every((b) => b.colectivo !== 'joven' || Number.isFinite(b.edadMax)), 'los de jóvenes tienen edad máxima');
  ok(todos.every((b) => Number.isFinite(b.tipo) || Number.isFinite(b.bonificacion)), 'cada beneficio tiene tipo o bonificación');
  // Ningún beneficio sube el impuesto respecto al general a ningún precio.
  let peor = null;
  for (const c of CCAA) {
    for (const v of [90000, 150000, 250000, 400000, 800000]) {
      for (const obraNueva of [false, true]) {
        const comprador = { edad: 25, familiaNumerosa: true, monoparental: true, discapacidad: 70, viviendaProtegida: true, rural: true };
        const con = imp({ valorInmueble: v, ccaaId: c.id, obraNueva, viviendaHabitual: true, comprador });
        const sin = imp({ valorInmueble: v, ccaaId: c.id, obraNueva, viviendaHabitual: false });
        if (con.impuestosTotales > sin.impuestosTotales + EPS) peor = `${c.nombre} ${v} ${obraNueva}`;
      }
    }
  }
  ok(peor === null, `con todos los beneficios nunca se paga más que sin ellos (${peor})`);
}
