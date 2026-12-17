// Tests de la v2 (segunda tanda): revisiones con Euríbor real en hipotecas en
// curso, varias aportaciones extra con su propio modo y coste en euros de hoy.
import { seccion, ok, aprox } from './harness.mjs';
import {
  calcularHipoteca, calcularEscenarios, simularAmortizacionAnticipada, revisionesPasadas,
  inicioVariable, normalizarAportaciones, valorActual, tipoAplicado, cuotaFrancesa,
} from '../js/calculos.js';
import { validarConfig, sanearRegistro, costeEnEurosDeHoy, calcularRegistro } from '../js/registro.js';

const EPS = 0.01;
const sum = (arr, k) => arr.reduce((s, f) => s + f[k], 0);
const invariantes = (r, capital, msg) => {
  aprox(sum(r.filasAmortizacion || r.filas, 'amortizado'), capital, EPS, `${msg}: Σ amortizado = capital`);
  const filas = r.filasAmortizacion || r.filas;
  aprox(filas[filas.length - 1].pendiente, 0, EPS, `${msg}: pendiente final 0`);
};

seccion('Fechas de las revisiones pasadas');
{
  const base = { tipo: 'variable', capital: 150000, diferencialVariable: 1, euribor: 3, anosVariable: 20, fechaFirma: '2021-03' };
  ok(inicioVariable(base) === 1, 'variable sin tipo de entrada: empieza en la cuota 1');
  ok(inicioVariable({ ...base, promoActiva: true, promoMeses: 12 }) === 13, 'con 12 meses de entrada: cuota 13');
  ok(inicioVariable({ ...base, promoActiva: true, promoMeses: 240 }) === 1, 'entrada que no cabe en el plazo: se ignora');
  ok(inicioVariable({ tipo: 'mixta', anosMixtaFija: 5, anosMixtaVariable: 20 }) === 61, 'mixta 5 años fijos: cuota 61');
  ok(inicioVariable({ tipo: 'fija' }) === null, 'fija: sin periodo variable');

  const anual = revisionesPasadas({ ...base, revisionMeses: 12 }, '2026-12', 2);
  ok(anual.length === 6, `anual desde 2021-03 hasta 2026-12: 6 revisiones (${anual.length})`);
  ok(anual[0].fecha === '2021-03' && anual[0].mes === 1 && anual[0].referencia === '2021-01', 'la primera es la de la firma (referencia 2 meses antes)');
  ok(anual[5].fecha === '2026-03' && anual[5].mes === 61, 'la última, marzo de 2026 (cuota 61)');

  const sem = revisionesPasadas({ ...base, revisionMeses: 6, promoActiva: true, promoMeses: 6 }, '2022-09', 1);
  ok(sem.map((r) => r.fecha).join() === '2021-09,2022-03,2022-09', `semestral tras 6 meses de entrada: ${sem.map((r) => r.fecha)}`);
  ok(sem[0].referencia === '2021-08', 'desfase de 1 mes');

  const mixta = revisionesPasadas({ tipo: 'mixta', anosMixtaFija: 3, anosMixtaVariable: 22, fechaFirma: '2020-01', revisionMeses: 12 }, '2024-06');
  ok(mixta.map((r) => r.fecha).join() === '2023-01,2024-01', `mixta: revisiones tras el tramo fijo (${mixta.map((r) => r.fecha)})`);
  ok(revisionesPasadas({ ...base, fechaFirma: null }).length === 0, 'sin fecha de firma: ninguna');
  ok(revisionesPasadas({ ...base, revisionMeses: 12 }, '2021-02').length === 0, 'antes de la firma: ninguna');
}

seccion('Hipoteca variable con Euríbor real en las revisiones pasadas');
{
  const cfg = { tipo: 'variable', capital: 180000, diferencialVariable: 0.9, euribor: 2.5, anosVariable: 25, fechaFirma: '2021-01', revisionMeses: 12 };
  const constante = calcularHipoteca(cfg);

  // Revisiones con el mismo Euríbor que el constante → mismo cuadro.
  const iguales = calcularHipoteca({ ...cfg, revisiones: [0, 1, 2].map(() => ({ euribor: 2.5, tin: null })) });
  aprox(iguales.totalIntereses, constante.totalIntereses, EPS, 'revisiones = Euríbor constante → mismos intereses');
  ok(iguales.tramos.length === 4, `3 revisiones reales + resto (${iguales.tramos.length} tramos)`);

  const revs = [
    { fecha: '2021-01', euribor: -0.5, tin: null },
    { fecha: '2022-01', euribor: -0.48, tin: null },
    { fecha: '2023-01', euribor: 3.0, tin: null },
    { fecha: '2024-01', euribor: 3.6, tin: 4.25 }, // TIN de la carta del banco
  ];
  const r = calcularHipoteca({ ...cfg, revisiones: revs });
  invariantes(r, cfg.capital, 'con revisiones reales');
  ok(r.tramos[0].revision === 1 && r.tramos[0].fechaRevision === '2021-01', 'el primer tramo es la revisión 1');
  aprox(r.tramos[0].tinAnual, tipoAplicado(0.9, -0.5), 1e-9, 'revisión 1: dif + Euríbor real');
  aprox(r.tramos[3].tinAnual, 4.25, 1e-9, 'revisión 4: TIN manual');
  ok(r.tramos[3].tinManual === true, 'marcada como TIN manual');
  ok(r.tramos[4].previsto === true && r.tramos[4].revision === null, 'el resto es previsión');
  aprox(r.tramos[4].tinAnual, 3.4, 1e-9, 'el resto usa el Euríbor actual');
  aprox(r.tramos[0].cuota, cuotaFrancesa(180000, 0.4, 300), EPS, 'cuota inicial con el Euríbor de la firma');

  // Una revisión sin dato (ni Euríbor ni TIN) cae al Euríbor constante.
  const hueco = calcularHipoteca({ ...cfg, revisiones: [{ euribor: 1, tin: null }, { euribor: null, tin: null }, { euribor: 1, tin: null }] });
  aprox(hueco.tramos[1].tinAnual, 3.4, 1e-9, 'revisión sin dato → Euríbor actual');
  invariantes(hueco, cfg.capital, 'con un hueco');

  // Semestral: los tramos reales duran 6 meses.
  const sem = calcularHipoteca({ ...cfg, revisionMeses: 6, revisiones: [{ euribor: 1 }, { euribor: 2 }, { euribor: 3 }] });
  ok(sem.tramos.slice(0, 3).every((t) => t.meses === 6), 'revisión semestral: tramos de 6 meses');

  // Con trayectoria año a año: lo real manda en su periodo; el resto sigue la trayectoria.
  const tray = calcularHipoteca({ ...cfg, euriborAnual: [5, 5, 5, 2], revisiones: [{ euribor: 1 }] });
  aprox(tray.tramos[0].tinAnual, 1.9, 1e-9, 'año 1 real (no el de la trayectoria)');
  ok(tray.tramos[1].anoVariable === 2 && Math.abs(tray.tramos[1].tinAnual - 5.9) < 1e-9, 'año 2 sigue la trayectoria');
  invariantes(tray, cfg.capital, 'trayectoria + reales');

  // Mixta: las revisiones empiezan tras el tramo fijo.
  const mix = calcularHipoteca({ tipo: 'mixta', capital: 150000, tinMixtaFija: 2, anosMixtaFija: 3, diferencialMixtaVariable: 1, anosMixtaVariable: 22, euribor: 3, revisiones: [{ euribor: 3.5 }] });
  ok(mix.tramos[0].nombre === 'fijo' && mix.tramos[1].revision === 1 && mix.tramos[1].mesInicio === 37, 'mixta: revisión 1 en la cuota 37');
  invariantes(mix, 150000, 'mixta con revisiones');

  // Escenarios: las revisiones pasadas no se mueven; la cuota de referencia es la futura.
  const esc = calcularEscenarios({ ...cfg, revisiones: revs });
  const futuraBase = r.tramos.find((t) => t.nombre === 'variable' && !t.revision).cuota;
  aprox(esc.find((e) => e.delta === 0).cuotaVariable, futuraBase, EPS, 'escenario actual = cuota del tramo futuro');
  const masUno = calcularHipoteca({ ...cfg, revisiones: revs, euribor: 3.5 });
  aprox(esc.find((e) => e.delta === 1).totalIntereses, masUno.totalIntereses, EPS, '+1 solo mueve el Euríbor futuro');
}

seccion('Varias aportaciones extra');
{
  const cfg = { tipo: 'fija', capital: 200000, tinFija: 3, anosFija: 25 };
  const unica = { importe: 15000, periodicidad: 'unica', mes: 36, modo: 'plazo', comisionPct: 0.5 };
  const a = simularAmortizacionAnticipada(cfg, unica);
  const b = simularAmortizacionAnticipada(cfg, [unica]);
  aprox(a.totalIntereses, b.totalIntereses, 1e-9, 'objeto único (formato antiguo) = lista de uno');
  ok(a.modo === 'plazo' && a.aportaciones.length === 1, 'modo y lista normalizada');

  const norm = normalizarAportaciones([{ importe: 0 }, null, { importe: 100, periodicidad: 'rara', modo: 'x' }, { importe: 50, periodicidad: 'anual', desde: 0.4, fecha: '2025-13' }]);
  ok(norm.length === 2, 'descarta las de importe 0 y las nulas');
  ok(norm[0].periodicidad === 'unica' && norm[0].modo === 'plazo' && norm[0].mes === 12, 'valores por defecto');
  ok(norm[1].desde === 1 && norm[1].fecha === undefined, 'desde mínimo 1 y fecha inválida descartada');

  // Dos aportaciones únicas en meses distintos, ambas en plazo.
  const dos = simularAmortizacionAnticipada(cfg, [
    { importe: 10000, periodicidad: 'unica', mes: 24, modo: 'plazo' },
    { importe: 10000, periodicidad: 'unica', mes: 60, modo: 'plazo' },
  ]);
  aprox(dos.totalExtra, 20000, EPS, 'aporta las dos');
  ok(dos.filas[23].extra === 10000 && dos.filas[59].extra === 10000, 'cada una en su mes');
  ok(dos.mesesAhorrados > a.mesesAhorrados, 'dos aportaciones acortan más que una');
  aprox(sum(dos.filas, 'amortizado'), cfg.capital, EPS, 'Σ amortizado (con extras) = capital');
  aprox(dos.filas[dos.filas.length - 1].pendiente, 0, EPS, 'pendiente final 0');

  // Modo mixto: una reduce plazo y otra cuota.
  const mixto = simularAmortizacionAnticipada(cfg, [
    { importe: 20000, periodicidad: 'unica', mes: 24, modo: 'plazo' },
    { importe: 20000, periodicidad: 'unica', mes: 120, modo: 'cuota' },
  ]);
  ok(mixto.modo === 'mixto', 'modo mixto');
  const cuotaAntes = mixto.filas[118].cuota;
  const cuotaDespues = mixto.filas[121].cuota;
  ok(cuotaDespues < cuotaAntes - 1, `la de cuota baja la cuota (${cuotaAntes.toFixed(2)} → ${cuotaDespues.toFixed(2)})`);
  ok(mixto.mesesReales < 300, 'la de plazo acorta el préstamo');
  aprox(sum(mixto.filas, 'amortizado'), cfg.capital, EPS, 'mixto: Σ amortizado = capital');

  // Mismo mes, dos modos: primero se acorta el plazo y luego baja la cuota.
  const mismoMes = simularAmortizacionAnticipada(cfg, [
    { importe: 10000, periodicidad: 'unica', mes: 12, modo: 'cuota' },
    { importe: 10000, periodicidad: 'unica', mes: 12, modo: 'plazo' },
  ]);
  aprox(mismoMes.filas[11].extra, 20000, EPS, 'mismo mes: se suman');
  aprox(sum(mismoMes.filas, 'amortizado'), cfg.capital, EPS, 'mismo mes: Σ amortizado = capital');

  // Comisiones por aportación.
  const com = simularAmortizacionAnticipada(cfg, [
    { importe: 10000, periodicidad: 'unica', mes: 12, modo: 'plazo', comisionPct: 1 },
    { importe: 1000, periodicidad: 'anual', desde: 24, modo: 'cuota', comisionPct: 0 },
  ]);
  aprox(com.totalComisiones, 100, EPS, 'comisión solo en la que la tiene');

  // Aportación mayor que lo pendiente: se limita y el préstamo termina.
  const todo = simularAmortizacionAnticipada(cfg, [{ importe: 500000, periodicidad: 'unica', mes: 10, modo: 'plazo' }]);
  ok(todo.mesesReales === 10, 'cancelación total en el mes 10');
  aprox(todo.totalExtra, todo.filas[8].pendiente - todo.filas[9].amortizacionOrdinaria, EPS, 'la aportación se limita a lo pendiente tras la cuota del mes');
}

seccion('Coste en euros de hoy (valor actual)');
{
  aprox(valorActual([100, 100, 100], 0, 50), 350, 1e-9, 'inflación 0 → suma');
  const vaExacto = new Array(12).fill(100).reduce((s, p, i) => s + p / Math.pow(1.02, (i + 1) / 12), 0);
  aprox(valorActual(new Array(12).fill(100), 2), vaExacto, 1e-9, 'descuento mensual equivalente al 2 % anual');
  ok(valorActual([100], 5) < valorActual([100], 1), 'más inflación → menos valor hoy');

  const h = { config: { tipo: 'fija', capital: 150000, tinFija: 3, anosFija: 20, comisionAperturaPct: 0.5, gastosVinculadosAnuales: 300 } };
  const c = calcularRegistro(h);
  aprox(costeEnEurosDeHoy(c, 0), c.resumen.importeFinal, EPS, 'inflación 0 → coste total');
  ok(costeEnEurosDeHoy(c, 2) < c.resumen.importeFinal, 'con inflación, menos que el coste total');

  // A igual TIN, el plazo largo paga más en total pero menos «en euros de hoy»
  // cuando la inflación supera al TIN.
  const corta = calcularRegistro({ config: { tipo: 'fija', capital: 200000, tinFija: 1.5, anosFija: 15 } });
  const larga = calcularRegistro({ config: { tipo: 'fija', capital: 200000, tinFija: 1.5, anosFija: 30 } });
  ok(larga.resumen.importeFinal > corta.resumen.importeFinal, 'total pagado: gana la corta');
  ok(costeEnEurosDeHoy(larga, 3) < costeEnEurosDeHoy(corta, 3), 'en euros de hoy al 3 %: gana la larga');
}

seccion('Validación y saneado de lo nuevo');
{
  const cfg = { tipo: 'variable', capital: 150000, diferencialVariable: 1, euribor: 2, anosVariable: 20, fechaFirma: '2022-01', revisionMeses: 12 };
  ok(validarConfig({ ...cfg, revisiones: [{ euribor: 1, tin: null }, { euribor: 2, tin: 3.1 }] }) === null, 'revisiones válidas');
  const e = validarConfig({ ...cfg, revisiones: [{ euribor: 1, tin: null }, { euribor: 2, tin: 50 }] });
  ok(e && e.campo === 'revisiones' && e.indice === 1, 'TIN de revisión fuera de rango → error con índice');

  const viejo = sanearRegistro({ nombre: 'x', config: cfg, amort: { importe: 5000, periodicidad: 'unica', mes: 20, modo: 'cuota' } });
  ok(Array.isArray(viejo.amort) && viejo.amort.length === 1 && viejo.amort[0].modo === 'cuota', 'amortización antigua → lista');
  const nuevo = sanearRegistro({
    nombre: 'y',
    config: { ...cfg, euriborReal: true, desfaseEuribor: 1, revisiones: [{ fecha: '2022-01', referencia: '2021-12', euribor: -0.5, tin: 'x' }, { fecha: 'mal', euribor: 'no' }] },
    datosVivienda: { valorInmueble: 200000, ccaaId: 13, tasacion: 450, comprador: { edad: 30, familiaNumerosa: true, raro: 1 } },
    amort: [{ importe: 1000, periodicidad: 'mensual', desde: 3, fecha: '2022-04' }, { importe: -5 }],
  });
  ok(nuevo.config.euriborReal === true && nuevo.config.desfaseEuribor === 1, 'conserva Euríbor real y desfase');
  ok(nuevo.config.revisiones.length === 2 && nuevo.config.revisiones[0].tin === null && nuevo.config.revisiones[1].fecha === null && nuevo.config.revisiones[1].euribor === null, 'revisiones saneadas');
  ok(nuevo.datosVivienda.tasacion === 450, 'conserva la tasación');
  ok(nuevo.datosVivienda.comprador.edad === 30 && nuevo.datosVivienda.comprador.familiaNumerosa === true && !('raro' in nuevo.datosVivienda.comprador), 'comprador saneado');
  ok(nuevo.amort.length === 1 && nuevo.amort[0].fecha === '2022-04', 'aportaciones saneadas (con fecha)');
}
