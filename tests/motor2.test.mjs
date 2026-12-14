// Tests de las ampliaciones del motor (v2): suelo del tipo, Euríbor año a año,
// corrección de la amortización en modo plazo con tramos, fechas y revisión.
import { seccion, ok, aprox } from './harness.mjs';
import {
  calcularHipoteca, calcularEscenarios, simularAmortizacionAnticipada, cuotaFrancesa,
  numeroCuotas, tipoAplicado, sumarMeses, mesesEntre, parsearMes,
  agruparPorAnosNaturales, situacionEnCurso, proximaRevision,
} from '../js/calculos.js';

const EPS = 0.01;
const sum = (arr, k) => arr.reduce((s, f) => s + f[k], 0);

seccion('Suelo del tipo aplicado en 0 %');
{
  ok(tipoAplicado(0.3, -0.5) === 0, 'dif 0,3 + Euríbor -0,5 → 0 %');
  aprox(tipoAplicado(0.99, 2.8), 3.79, 1e-9, 'dif + Euríbor normal');
  const r = calcularHipoteca({ tipo: 'variable', capital: 150000, diferencialVariable: 0.3, euribor: -0.5, anosVariable: 25 });
  ok(r.tramos[0].tinAnual === 0, 'TIN aplicado 0');
  aprox(r.totalIntereses, 0, EPS, 'sin intereses negativos');
  const esc = calcularEscenarios({ tipo: 'variable', capital: 150000, diferencialVariable: 0.5, euribor: 0.2, anosVariable: 20 });
  ok(esc.every((e) => e.totalIntereses >= -EPS), 'escenarios a la baja nunca dan intereses negativos');
}

seccion('numeroCuotas (inversa de la cuota)');
{
  for (const [P, tin, n] of [[200000, 3, 360], [90000, 1.2, 180], [50000, 0, 120]]) {
    aprox(numeroCuotas(P, tin, cuotaFrancesa(P, tin, n)), n, 1e-6, `n=${n} @${tin}%`);
  }
  ok(numeroCuotas(100000, 5, 100) === Infinity, 'cuota que no cubre intereses → Infinity');
}

seccion('Euríbor año a año');
{
  const cfg = { tipo: 'variable', capital: 200000, diferencialVariable: 0.8, euribor: 2.2, anosVariable: 25, euriborAnual: [2.2, 2.6, 3.0] };
  const r = calcularHipoteca(cfg);
  ok(r.tramos.length === 3, `3 tramos (año 1, año 2, resto): ${r.tramos.length}`);
  ok(r.tramos[0].meses === 12 && r.tramos[1].meses === 12 && r.tramos[2].meses === 276, 'meses 12/12/276');
  aprox(r.tramos[1].tinAnual, 3.4, 1e-9, 'TIN año 2 = 0,8 + 2,6');
  ok(r.tramos[1].cuota > r.tramos[0].cuota && r.tramos[2].cuota > r.tramos[1].cuota, 'la cuota sube con el Euríbor');
  aprox(sum(r.filasAmortizacion, 'amortizado'), 200000, EPS, 'Σ amortización = capital');
  aprox(r.filasAmortizacion.at(-1).pendiente, 0, EPS, 'pendiente final = 0');
  aprox(sum(r.filasAmortizacion, 'cuota'), r.importeTotal, EPS, 'Σ cuotas = importe total');

  // Trayectoria constante = Euríbor constante.
  const plano = calcularHipoteca({ ...cfg, euriborAnual: [2.2, 2.2, 2.2] });
  const sinTray = calcularHipoteca({ ...cfg, euriborAnual: undefined });
  aprox(plano.totalIntereses, sinTray.totalIntereses, EPS, 'trayectoria plana = constante');

  // Mixta: la trayectoria empieza en el tramo variable.
  const m = calcularHipoteca({ tipo: 'mixta', capital: 200000, tinMixtaFija: 2.5, anosMixtaFija: 5, diferencialMixtaVariable: 0.6, euribor: 2.2, anosMixtaVariable: 20, euriborAnual: [2.0, 3.0] });
  ok(m.tramos[0].nombre === 'fijo' && m.tramos[1].mesInicio === 61 && m.tramos[1].anoVariable === 1, 'mixta: año 1 variable empieza en el mes 61');
  aprox(m.tramos[2].tinAnual, 3.6, 1e-9, 'mixta: TIN año 2+ = 0,6 + 3,0');
  aprox(m.filasAmortizacion.at(-1).pendiente, 0, EPS, 'mixta con trayectoria: pendiente final 0');

  // Escenarios desplazan toda la trayectoria.
  const esc = calcularEscenarios(cfg, [0, 1]);
  const mas1 = calcularHipoteca({ ...cfg, euriborAnual: [3.2, 3.6, 4.0] });
  aprox(esc[1].totalIntereses, mas1.totalIntereses, EPS, 'escenario +1 = trayectoria +1');
  ok(esc[0].cuotasAnuales.length === 25, 'cuotasAnuales: una por año');
}

seccion('Amortización en modo plazo con cambio de tramo (corrección)');
{
  const mixta = { tipo: 'mixta', capital: 200000, tinMixtaFija: 2.5, anosMixtaFija: 5, diferencialMixtaVariable: 0.6, euribor: 2.8, anosMixtaVariable: 20 };
  const r = simularAmortizacionAnticipada(mixta, { importe: 15000, periodicidad: 'unica', mes: 24, modo: 'plazo' });
  ok(r.mesesAhorrados > 0, `mixta modo plazo acorta el plazo (${r.mesesAhorrados} meses)`);
  aprox(sum(r.filas, 'amortizado'), 200000, 0.5, 'Σ capital = capital');
  aprox(r.filas.at(-1).pendiente, 0, EPS, 'pendiente final 0');
  const rc = simularAmortizacionAnticipada(mixta, { importe: 15000, periodicidad: 'unica', mes: 24, modo: 'cuota' });
  ok(r.ahorroIntereses > rc.ahorroIntereses, 'reducir plazo ahorra más intereses que reducir cuota');
  // Tras el cambio a variable, la cuota se mantiene estable hasta el final (salvo la última).
  aprox(r.filas[70].cuota, r.filas[200].cuota, 0.01, 'cuota constante dentro del tramo variable');

  const fp = { tipo: 'fija', capital: 200000, tinFija: 3, anosFija: 30, promoActiva: true, promoMeses: 12, promoTin: 2 };
  const r2 = simularAmortizacionAnticipada(fp, { importe: 20000, periodicidad: 'unica', mes: 6, modo: 'plazo' });
  ok(r2.mesesAhorrados > 0, `fija con tipo de entrada: amortizar en la promo acorta (${r2.mesesAhorrados} meses)`);
  aprox(r2.filas.at(-1).pendiente, 0, EPS, 'pendiente final 0');

  // Plazo con aportación mensual sobre una variable con trayectoria.
  const v = { tipo: 'variable', capital: 180000, diferencialVariable: 0.7, euribor: 2.2, anosVariable: 25, euriborAnual: [2.2, 2.8, 3.2] };
  const r3 = simularAmortizacionAnticipada(v, { importe: 200, periodicidad: 'mensual', desde: 1, modo: 'plazo' });
  ok(r3.mesesAhorrados > 0, `variable con trayectoria + 200 €/mes acorta (${r3.mesesAhorrados} meses)`);
  aprox(sum(r3.filas, 'amortizado'), 180000, 0.5, 'Σ capital = capital');

  const base = calcularHipoteca(mixta);
  aprox(r.ahorroNeto, base.importeFinal - r.importeFinal, EPS, 'ahorro neto coherente');
}

seccion('Fechas');
{
  ok(sumarMeses('2025-11', 3) === '2026-02', 'sumarMeses cruza el año');
  ok(sumarMeses('2025-01', -1) === '2024-12', 'sumarMeses negativo');
  ok(mesesEntre('2024-06', '2026-12') === 30, 'mesesEntre');
  ok(parsearMes('2025-13') === null && parsearMes('abc') === null, 'parsearMes rechaza inválidos');

  const r = calcularHipoteca({ tipo: 'fija', capital: 120000, tinFija: 3, anosFija: 10 });
  const anos = agruparPorAnosNaturales(r.filasAmortizacion, '2025-09');
  ok(anos[0].ano === 2025 && anos[0].meses === 3, 'firma en sep-2025: 2025 tiene 3 cuotas (oct-dic)');
  ok(anos.at(-1).ano === 2035 && anos.at(-1).meses === 9, 'última anualidad 2035 con 9 cuotas');
  aprox(anos.reduce((s, a) => s + a.amortizado, 0), 120000, EPS, 'Σ amortizado por años naturales = capital');
}

seccion('Hipoteca en curso: situación a una fecha');
{
  const r = calcularHipoteca({ tipo: 'fija', capital: 150000, tinFija: 3, anosFija: 25 });
  const s = situacionEnCurso(r.filasAmortizacion, 150000, '2024-01', '2026-01');
  ok(s.pagadas === 24, '24 cuotas pagadas');
  aprox(s.pendiente, r.filasAmortizacion[23].pendiente, EPS, 'pendiente = el del mes 24');
  aprox(s.capitalAmortizado + s.pendiente, 150000, EPS, 'amortizado + pendiente = capital');
  aprox(s.interesesPagados + s.interesesRestantes, r.totalIntereses, EPS, 'intereses pagados + restantes = total');
  ok(s.fechaFin === '2049-01', `fecha fin ${s.fechaFin}`);
  ok(situacionEnCurso(r.filasAmortizacion, 150000, '2027-01', '2026-01').sinEmpezar, 'firma futura → sin empezar');
  ok(situacionEnCurso(r.filasAmortizacion, 150000, '1990-01', '2026-01').terminada, 'firma muy antigua → terminada');
}

seccion('Próxima revisión del Euríbor');
{
  const cfg = { tipo: 'mixta', capital: 200000, tinMixtaFija: 2.5, anosMixtaFija: 5, diferencialMixtaVariable: 0.6, euribor: 2.8, anosMixtaVariable: 20 };
  const r = calcularHipoteca(cfg);
  const rev = proximaRevision(cfg, r.filasAmortizacion, r.tramos, 30, 2.8, 12);
  ok(rev.mes === 61 && rev.esInicioVariable, 'en el tramo fijo, la próxima revisión es el inicio del variable (mes 61)');
  aprox(rev.cuotaNueva, rev.cuotaPrevista, EPS, 'con el mismo Euríbor, la cuota coincide con la prevista');
  const rev2 = proximaRevision(cfg, r.filasAmortizacion, r.tramos, 70, 3.8, 12);
  ok(rev2.mes === 73, `año 2 del variable: revisión en el mes 73 (${rev2.mes})`);
  ok(rev2.diferencia > 0, 'Euríbor +1 → la cuota sube');
  const rev6 = proximaRevision(cfg, r.filasAmortizacion, r.tramos, 62, 2.8, 6);
  ok(rev6.mes === 67, `revisión semestral: mes 67 (${rev6.mes})`);
  ok(proximaRevision({ tipo: 'fija' }, r.filasAmortizacion, r.tramos, 10, 2.8) === null, 'fija → sin revisión');
}
