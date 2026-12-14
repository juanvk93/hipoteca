// Tests de las herramientas: asequibilidad, cambio de hipoteca, amortizar vs
// invertir e IRPF del ahorro; y del módulo de registro (validación y saneado).
import { seccion, ok, aprox } from './harness.mjs';
import {
  impuestoAhorro, capitalParaCuota, calcularAsequibilidad, compararCambioHipoteca, compararAmortizarInvertir,
} from '../js/finanzas.js';
import { cuotaFrancesa, calcularHipoteca } from '../js/calculos.js';
import { calcularImpuestos } from '../js/impuestos.js';
import { validarConfig, sanearRegistro, calcularRegistro } from '../js/registro.js';

const EPS = 0.01;

seccion('IRPF del ahorro (escala 19/21/23/27/30)');
{
  aprox(impuestoAhorro(0), 0, EPS, '0 → 0');
  aprox(impuestoAhorro(-500), 0, EPS, 'pérdida → 0');
  aprox(impuestoAhorro(6000), 1140, EPS, '6.000 → 19 %');
  aprox(impuestoAhorro(10000), 1140 + 840, EPS, '10.000 → 1.140 + 4.000 × 21 %');
  aprox(impuestoAhorro(350000), 1140 + 44000 * 0.21 + 150000 * 0.23 + 100000 * 0.27 + 50000 * 0.30, EPS, '350.000 → todos los tramos');
}

seccion('capitalParaCuota (inversa de la cuota)');
{
  for (const [P, tin, n] of [[200000, 3, 360], [80000, 0, 120], [150000, 4.2, 300]]) {
    aprox(capitalParaCuota(cuotaFrancesa(P, tin, n), tin, n), P, 1e-6, `P=${P} @${tin}%`);
  }
}

seccion('¿Cuánto me prestan?');
{
  const base = { ingresosNetos: 3500, otrasDeudas: 200, ratioMax: 35, tin: 3, anos: 30, ahorros: 60000, financiacionPct: 80, ccaaId: 13, obraNueva: false, viviendaHabitual: true };
  const a = calcularAsequibilidad(base);
  aprox(a.cuotaMax, 3500 * 0.35 - 200, EPS, 'cuota máxima = ingresos × ratio − deudas');
  aprox(a.capitalMaxIngresos, capitalParaCuota(a.cuotaMax, 3, 360), EPS, 'capital máximo por ingresos');
  aprox(a.ahorroNecesario, 60000, 1, 'en el precio máximo se usan todos los ahorros');
  const imp = calcularImpuestos({ valorInmueble: a.precioMax, capital: a.capital, ccaaId: 13, obraNueva: false, viviendaHabitual: true });
  aprox(a.entrada + imp.impuestosTotales, 60000, 1, 'entrada + gastos = ahorros');
  ok(a.capital <= a.capitalMaxIngresos + EPS && a.capital <= a.precioMax * 0.8 + EPS, 'respeta los dos límites de capital');
  ok(a.limitante === 'ahorros', `con 60.000 € manda el ahorro (${a.limitante})`);
  ok(a.ratio <= 35 + EPS, 'ratio resultante ≤ 35 %');

  const rico = calcularAsequibilidad({ ...base, ahorros: 400000 });
  ok(rico.limitante === 'ingresos', 'con muchos ahorros manda el ingreso');
  aprox(rico.capital, rico.capitalMaxIngresos, 1, 'usa el capital máximo por ingresos');

  const pobre = calcularAsequibilidad({ ...base, ahorros: 100 });
  ok(pobre.precioMax === 0, 'ahorros < gastos fijos → precio 0');

  const obj = calcularAsequibilidad({ ...base, precioObjetivo: 250000 });
  ok(obj.objetivo && obj.objetivo.capitalNecesario > 0, 'precio objetivo evaluado');
  aprox(obj.objetivo.capitalNecesario, 250000 + calcularImpuestos({ valorInmueble: 250000, capital: 0, ccaaId: 13, viviendaHabitual: true }).impuestosTotales - 60000, EPS, 'capital necesario = precio + gastos − ahorros');
  ok(obj.objetivo.viable === (obj.objetivo.faltaAhorro < 0.5 && obj.objetivo.excesoCuota < 0.5), 'viabilidad coherente');
}

seccion('Cambiar de hipoteca');
{
  const igual = compararCambioHipoteca({ capital: 150000, tinActual: 3, mesesActual: 300, tinNueva: 3 });
  aprox(igual.ahorroTotal, 0, EPS, 'misma oferta sin costes → ahorro 0');
  const mejor = compararCambioHipoteca({ capital: 150000, tinActual: 4, mesesActual: 300, tinNueva: 2.8, comisionCancelacionPct: 0.25, otrosGastos: 600 });
  ok(mejor.compensa && mejor.ahorroTotal > 0, `bajar 1,2 puntos compensa (${mejor.ahorroTotal.toFixed(0)} €)`);
  aprox(mejor.costesCambio, 150000 * 0.0025 + 600, EPS, 'costes del cambio');
  ok(mejor.mesesEquilibrio > 0 && mejor.mesesEquilibrio < 24, `se recupera en ${mejor.mesesEquilibrio} meses`);
  aprox(mejor.serie.at(-1).acumulado, mejor.ahorroTotal, 0.5, 'ahorro acumulado final = ahorro total');
  const vinc = compararCambioHipoteca({ capital: 150000, tinActual: 3, mesesActual: 300, tinNueva: 2.5, vinculadosNueva: 900 });
  ok(!vinc.compensa, 'TIN menor pero con 900 €/año de productos → no compensa');
  const largo = compararCambioHipoteca({ capital: 150000, tinActual: 3, mesesActual: 240, tinNueva: 3, mesesNueva: 360 });
  ok(largo.ahorroMensual > 0 && largo.ahorroTotal < 0, 'alargar el plazo baja la cuota pero cuesta más');
}

seccion('Amortizar vs invertir');
{
  const base = { capital: 150000, tin: 3, meses: 300, importe: 20000, periodicidad: 'unica', mes: 1, modo: 'plazo', rentabilidad: 0, aplicarIRPF: true };
  const r0 = compararAmortizarInvertir(base);
  ok(r0.ganador === 'amortizar', 'rentabilidad 0 % → gana amortizar');
  aprox(r0.diferencia, r0.interesesAhorrados, 1, 'con 0 %, la ventaja = intereses ahorrados');
  const r10 = compararAmortizarInvertir({ ...base, rentabilidad: 10 });
  ok(r10.ganador === 'invertir', 'rentabilidad 10 % → gana invertir');
  ok(r0.rentabilidadEquilibrio > 3 && r0.rentabilidadEquilibrio < 6, `equilibrio entre 3 y 6 % (${r0.rentabilidadEquilibrio.toFixed(2)} %)`);
  const req = compararAmortizarInvertir({ ...base, rentabilidad: r0.rentabilidadEquilibrio });
  aprox(req.diferencia, 0, 2, 'en la rentabilidad de equilibrio, empate');
  const sinIRPF = compararAmortizarInvertir({ ...base, aplicarIRPF: false });
  ok(sinIRPF.rentabilidadEquilibrio < r0.rentabilidadEquilibrio, 'sin IRPF, invertir compensa antes');
  const cuota = compararAmortizarInvertir({ ...base, modo: 'cuota', rentabilidad: 2 });
  ok(Number.isFinite(cuota.diferencia), 'modo cuota calcula');
  const mensual = compararAmortizarInvertir({ ...base, importe: 200, periodicidad: 'mensual', rentabilidad: 4 });
  aprox(mensual.invertir.aportado, 200 * 300, EPS, 'invertir: aporta 200 € × 300 meses');
  ok(mensual.serie.length === 26, `serie anual (26 puntos): ${mensual.serie.length}`);
  const com = compararAmortizarInvertir({ ...base, comisionPct: 1 });
  aprox(com.comisiones, 20000 / 1.01 * 0.01, EPS, 'la comisión sale de la aportación');
}

seccion('Registro: validación');
{
  ok(validarConfig({ tipo: 'fija', capital: 100000, tinFija: null, anosFija: 30 })?.campo === 'tinFija', 'TIN vacío → error en tinFija');
  ok(validarConfig({ tipo: 'fija', capital: 100000, tinFija: 0, anosFija: 30 }) === null, 'TIN 0 explícito es válido');
  ok(validarConfig({ tipo: 'variable', capital: 100000, diferencialVariable: 0.8, euribor: null, anosVariable: 30 })?.campo === 'euribor', 'sin Euríbor → error');
  ok(validarConfig({ tipo: 'fija', capital: 100000, tinFija: 3, anosFija: 30, promoActiva: true, promoMeses: 6, promoTin: null })?.campo === 'promoTin', 'TIN inicial vacío → error');
  ok(validarConfig({ tipo: 'mixta', capital: 100000, tinMixtaFija: 2, anosMixtaFija: 5, diferencialMixtaVariable: 0.5, euribor: 2, anosMixtaVariable: 20, euriborAnual: [2, null] })?.campo === 'euriborAnual', 'trayectoria incompleta → error');
  ok(validarConfig({ tipo: 'fija', capital: 100000, tinFija: 3, anosFija: 60 })?.campo === 'anosFija', 'plazo > 50 años → error');
}

seccion('Registro: saneado de importaciones');
{
  ok(sanearRegistro({ nombre: 'x', config: { tipo: '<img src=x onerror=alert(1)>', capital: 1 } }) === null, 'tipo desconocido → rechazado');
  ok(sanearRegistro({ nombre: 'x' }) === null, 'sin config → rechazado');
  const s = sanearRegistro({ nombre: 'BBVA', banco: 'BBVA', config: { tipo: 'fija', capital: 150000, tinFija: 2.9, anosFija: 30, malicioso: '<b>' }, datosVivienda: { valorInmueble: 'mucho' }, resumen: { tipo: '<script>' } });
  ok(s && s.config.malicioso === undefined && s.resumen === undefined, 'descarta campos desconocidos');
  ok(s.datosVivienda === null, 'datos de vivienda inválidos → null');
  ok(s.banco === 'BBVA', 'conserva el banco');
  const { resumen, res } = calcularRegistro(s);
  aprox(resumen.importeFinal, res.importeFinal, EPS, 'resumen recalculado coherente');
  aprox(resumen.cuotaPrimera, calcularHipoteca(s.config).cuotaPrimera, EPS, 'cuota recalculada con el motor');
}
