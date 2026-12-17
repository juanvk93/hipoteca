// ============================================================================
//  impuestos.js  ·  Impuestos y gastos de compra de vivienda por CCAA
// ----------------------------------------------------------------------------
//  Tablas revisadas en diciembre de 2026 con los textos consolidados (BOE,
//  boletines autonómicos y normas forales). Cada comunidad tiene:
//   · itp: escala del ITP de segunda mano (progresiva por tramos o «única»:
//     el tipo del tramo del valor se aplica a toda la base).
//   · itpReducidos / ajdReducidos / ivaReducidos: beneficios por colectivo con
//     las condiciones que la app puede comprobar (edad, familia numerosa,
//     monoparental, grado de discapacidad, vivienda protegida, zona rural,
//     precio). Lo que no puede comprobar (renta, superficie, patrimonio,
//     primera vivienda…) va en `requisitos` y se muestra al usuario.
//   · ajd: tipo de la escritura de compraventa de vivienda nueva (la paga el
//     comprador; la del préstamo la paga el banco).
//  Son estimaciones: con varios compradores el beneficio solo se aplica a la
//  parte de quien cumple los requisitos.
// ============================================================================

/**
 * Beneficio fiscal (tipo reducido o bonificación):
 *  colectivo     'habitual' | 'joven' | 'familiaNumerosa' | 'monoparental' |
 *                'discapacidad' | 'viviendaProtegida' | 'rural'
 *  tipo          % que sustituye al general (si no hay bonificación)
 *  bonificacion  % de bonificación sobre la cuota general
 *  edadMax       edad cumplida máxima (joven)
 *  discapacidadMin  grado mínimo (discapacidad)
 *  precioMax     valor máximo de la vivienda
 *  hastaBase     el tipo solo se aplica hasta esta base; el exceso, a tipoExceso
 *  rural         exige vivienda en zona rural o municipio pequeño
 *  soloHabitual  exige vivienda habitual (por defecto, sí)
 *  requisitos    lo que la app no comprueba
 */

/** Una escala con un solo tipo. */
const plano = (tipo) => ({ escala: [{ hasta: null, tipo }] });
const BOE = (id) => `https://www.boe.es/buscar/act.php?id=${id}`;

export const CCAA = [
  {
    id: 1,
    nombre: 'Andalucía',
    itp: plano(7),
    itpReducidos: [
      { colectivo: 'habitual', tipo: 6, precioMax: 150000 },
      { colectivo: 'joven', tipo: 3.5, edadMax: 34, precioMax: 150000 },
      { colectivo: 'discapacidad', tipo: 3.5, discapacidadMin: 33, precioMax: 250000, requisitos: 'La discapacidad puede ser del comprador o de alguien de su núcleo familiar.' },
      { colectivo: 'familiaNumerosa', tipo: 3.5, precioMax: 250000 },
      { colectivo: 'rural', tipo: 3.5, precioMax: 150000, requisitos: 'Municipio de menos de 3.000 habitantes.' },
    ],
    ajd: plano(1.2),
    ajdReducidos: [
      { colectivo: 'habitual', tipo: 1, precioMax: 150000 },
      { colectivo: 'joven', tipo: 0.3, edadMax: 34, precioMax: 150000 },
      { colectivo: 'discapacidad', tipo: 0.1, discapacidadMin: 33, precioMax: 250000 },
      { colectivo: 'familiaNumerosa', tipo: 0.1, precioMax: 250000 },
      { colectivo: 'rural', tipo: 0.3, precioMax: 150000, requisitos: 'Municipio de menos de 3.000 habitantes.' },
    ],
    aviso2027: 'Proyecto de presupuestos 2027, pendiente de aprobación: ITP general del 6,75 % y límites de los tipos reducidos de 150.000 € a 200.000 € (de 250.000 € a 300.000 € para discapacidad y familia numerosa).',
    fuente: BOE('BOE-A-2021-17915'),
  },
  {
    id: 2,
    nombre: 'Aragón',
    itp: { escala: [{ hasta: 400000, tipo: 8 }, { hasta: 450000, tipo: 8.5 }, { hasta: 500000, tipo: 9 }, { hasta: 750000, tipo: 9.5 }, { hasta: null, tipo: 10 }] },
    itpReducidos: [
      { colectivo: 'joven', bonificacion: 12.5, edadMax: 34, precioMax: 100000 },
      { colectivo: 'discapacidad', bonificacion: 12.5, discapacidadMin: 65, precioMax: 100000 },
      { colectivo: 'familiaNumerosa', bonificacion: 50, requisitos: 'Renta (base general + capital mobiliario − mínimos) ≤ 35.000 € (+6.000 € por hijo extra); vender la vivienda anterior y que la nueva sea un 10 % mayor, salvo que sea la primera.' },
      { colectivo: 'familiaNumerosa', bonificacion: 60, rural: true, requisitos: 'Familia numerosa en el medio rural (asentamientos de rango VIII-X); mismos límites de renta.' },
    ],
    ajd: plano(1.5),
    ajdReducidos: [
      { colectivo: 'joven', bonificacion: 30, edadMax: 34, precioMax: 100000 },
      { colectivo: 'discapacidad', bonificacion: 30, discapacidadMin: 65, precioMax: 100000 },
      { colectivo: 'familiaNumerosa', bonificacion: 60, requisitos: 'Renta ≤ 35.000 € (+6.000 € por hijo extra).' },
      { colectivo: 'familiaNumerosa', bonificacion: 70, rural: true, requisitos: 'Familia numerosa en el medio rural.' },
    ],
    aviso2027: 'Proyecto de presupuestos 2027 (votación prevista el 22-12-2026): AJD del 1,45 % y bonificación del 50 % hasta 225.000 € para menores de 36 años en primera vivienda habitual.',
    fuente: BOE('BOA-d-2005-90006'),
  },
  {
    id: 3,
    nombre: 'Asturias',
    // El tipo del tramo que corresponde al valor se aplica a toda la base.
    itp: { escala: [{ hasta: 300000, tipo: 8 }, { hasta: 500000, tipo: 9 }, { hasta: null, tipo: 10 }], unica: true },
    itpReducidos: [
      { colectivo: 'joven', tipo: 4, edadMax: 35, precioMax: 150000 },
      { colectivo: 'joven', tipo: 6, edadMax: 35, requisitos: 'Por encima de 150.000 € el tipo es el 6 % (se aplica a todo el valor).' },
      { colectivo: 'familiaNumerosa', tipo: 4, precioMax: 150000 },
      { colectivo: 'familiaNumerosa', tipo: 6, requisitos: 'Por encima de 150.000 €, 6 %.' },
      { colectivo: 'monoparental', tipo: 4, precioMax: 150000 },
      { colectivo: 'monoparental', tipo: 6, requisitos: 'Por encima de 150.000 €, 6 %.' },
      { colectivo: 'rural', tipo: 4, precioMax: 150000, requisitos: 'Zona rural de un concejo en riesgo de despoblamiento (Decreto 83/2025).' },
      { colectivo: 'viviendaProtegida', tipo: 3, requisitos: 'Vivienda protegida por el Principado que siga siéndolo; no tener otra vivienda.' },
    ],
    ajd: plano(1.2),
    ajdReducidos: [
      { colectivo: 'viviendaProtegida', tipo: 0.3, requisitos: 'Con ayudas públicas para comprar la vivienda protegida.' },
    ],
    aviso2027: 'Presupuestos 2027 en tramitación (votación prevista el 28-12-2026): según la prensa, cambiaría la tributación de la vivienda habitual. Sin texto oficial verificado.',
    fuente: BOE('BOE-A-2015-945'),
  },
  {
    id: 4,
    nombre: 'Baleares',
    itp: { escala: [{ hasta: 400000, tipo: 8 }, { hasta: 600000, tipo: 9 }, { hasta: 1000000, tipo: 10 }, { hasta: 2000000, tipo: 12 }, { hasta: null, tipo: 13 }] },
    itpReducidos: [
      { colectivo: 'habitual', tipo: 4, precioMax: 331859.70, hastaBase: 270151.20, tipoExceso: 8, requisitos: 'Límite de 331.859,70 € en Mallorca y Menorca (378.211,68 € en Ibiza y Formentera); el exceso sobre 270.151,20 € paga el 8 %. No tener el 50 % o más de otra vivienda.' },
      { colectivo: 'joven', tipo: 2, edadMax: 35, precioMax: 331859.70, hastaBase: 270151.20, tipoExceso: 8, requisitos: 'Primera vivienda; el exceso sobre 270.151,20 € paga el 8 %.' },
      { colectivo: 'discapacidad', tipo: 2, discapacidadMin: 33, precioMax: 331859.70, hastaBase: 270151.20, tipoExceso: 8, requisitos: 'Tener derecho al mínimo por discapacidad de ascendientes o descendientes en el IRPF.' },
      { colectivo: 'familiaNumerosa', tipo: 2, precioMax: 381638.66, hastaBase: 270151.20, tipoExceso: 8, requisitos: 'Límite de la isla + 15 % (434.943,43 € en Ibiza y Formentera).' },
      { colectivo: 'monoparental', tipo: 2, precioMax: 331859.70, hastaBase: 270151.20, tipoExceso: 8 },
      { colectivo: 'joven', tipo: 0, edadMax: 29, precioMax: 270151.20, requisitos: 'Renta ≤ 52.800 € (84.480 € conjunta); residir 3 años en Baleares; primera vivienda; hipoteca de al menos el 60 % de la tasación.' },
      { colectivo: 'discapacidad', tipo: 0, discapacidadMin: 33, precioMax: 270151.20, requisitos: 'Renta ≤ 52.800 € (84.480 € conjunta); residir 3 años en Baleares; primera vivienda; hipoteca de al menos el 60 % de la tasación.' },
      { colectivo: 'viviendaProtegida', bonificacion: 50, soloHabitual: false, requisitos: 'Vivienda de precio limitado (Ley 3/2024).' },
    ],
    // 2 % desde 1.000.000 € (tipo único sobre todo el valor).
    ajd: { escala: [{ hasta: 999999.99, tipo: 1.5 }, { hasta: null, tipo: 2 }], unica: true },
    ajdReducidos: [
      { colectivo: 'habitual', tipo: 1, precioMax: 331859.70, hastaBase: 270151.20, tipoExceso: 1.5, requisitos: 'Primera vivienda; el exceso sobre 270.151,20 € paga el 1,5 %.' },
      { colectivo: 'joven', tipo: 0.5, edadMax: 35, precioMax: 331859.70, hastaBase: 270151.20, tipoExceso: 1.5 },
      { colectivo: 'discapacidad', tipo: 0.5, discapacidadMin: 33, precioMax: 331859.70, hastaBase: 270151.20, tipoExceso: 1.5 },
      { colectivo: 'familiaNumerosa', tipo: 0.5, precioMax: 381638.66, hastaBase: 270151.20, tipoExceso: 1.5 },
      { colectivo: 'monoparental', tipo: 0.5, precioMax: 331859.70, hastaBase: 270151.20, tipoExceso: 1.5 },
      { colectivo: 'joven', tipo: 0, edadMax: 29, precioMax: 270151.20, requisitos: 'Mismos requisitos que en el ITP (renta, residencia, hipoteca ≥ 60 %).' },
      { colectivo: 'discapacidad', tipo: 0, discapacidadMin: 33, precioMax: 270151.20, requisitos: 'Mismos requisitos que en el ITP (renta, residencia, hipoteca ≥ 60 %).' },
      { colectivo: 'viviendaProtegida', bonificacion: 50, soloHabitual: false, requisitos: 'Vivienda de precio tasado o de precio limitado.' },
    ],
    aviso2027: 'Anuncio del Govern (sin texto legal todavía): supresión del ITP y el AJD en la primera vivienda para menores de 36 años.',
    fuente: BOE('BOE-A-2014-6925'),
  },
  {
    id: 5,
    nombre: 'Canarias',
    itp: plano(6.5),
    itpReducidos: [
      { colectivo: 'habitual', tipo: 5, precioMax: 200000, requisitos: 'No tener otra vivienda (o venderla en 2 años).' },
      { colectivo: 'joven', tipo: 4, edadMax: 40, precioMax: 200000, requisitos: 'Primera vivienda y no haber tenido ningún inmueble; renta ≤ 46.455 € (+6.825 € por persona del mínimo familiar).' },
      { colectivo: 'familiaNumerosa', tipo: 1, requisitos: 'Renta ≤ 46.455 € (+18.200 € por hijo extra); no tener otra vivienda.' },
      { colectivo: 'discapacidad', tipo: 1, discapacidadMin: 65, requisitos: 'Renta ≤ 46.455 € (+6.825 € por persona del mínimo familiar).' },
      { colectivo: 'monoparental', tipo: 1, requisitos: 'Renta ≤ 46.455 € (+6.825 € por persona del mínimo familiar).' },
      { colectivo: 'viviendaProtegida', tipo: 0, requisitos: 'Primera vivienda habitual protegida.' },
    ],
    ajd: plano(1),
    ajdReducidos: [
      { colectivo: 'joven', tipo: 0.4, edadMax: 40, precioMax: 200000, requisitos: 'Primera vivienda y no haber tenido ningún inmueble; límites de renta.' },
      { colectivo: 'familiaNumerosa', tipo: 0.4, requisitos: 'Límites de renta.' },
      { colectivo: 'discapacidad', tipo: 0.4, discapacidadMin: 65, requisitos: 'Límites de renta.' },
      { colectivo: 'monoparental', tipo: 0.4, requisitos: 'Límites de renta.' },
      { colectivo: 'viviendaProtegida', tipo: 0.4, requisitos: 'Primera vivienda habitual protegida.' },
    ],
    // Obra nueva: IGIC en lugar de IVA.
    iva: {
      nombre: 'IGIC',
      general: 7,
      reducidos: [
        { colectivo: 'viviendaProtegida', tipo: 0, soloHabitual: false, requisitos: 'Entrega por el promotor de una vivienda de protección oficial o de promoción pública.' },
        { colectivo: 'joven', tipo: 3, edadMax: 40, precioMax: 200000, requisitos: 'No tener otra vivienda (o venderla en 2 años).' },
        { colectivo: 'familiaNumerosa', tipo: 3, precioMax: 300000, requisitos: 'Límite de 300.000 € (400.000 € si es de categoría especial).' },
        { colectivo: 'discapacidad', tipo: 3, discapacidadMin: 65, precioMax: 200000 },
        { colectivo: 'monoparental', tipo: 3, precioMax: 200000 },
        { colectivo: 'habitual', tipo: 5, precioMax: 200000, requisitos: 'No tener otra vivienda (o venderla en 2 años). Es el 3 % si la renta de la unidad familiar es ≤ 46.455 € (+15.315 € en conjunta).' },
      ],
    },
    fuente: 'https://www.boe.es/buscar/pdf/2009/BOC-j-2009-90008-consolidado.pdf',
  },
  {
    id: 6,
    nombre: 'Cantabria',
    itp: plano(9),
    // Los tipos reducidos se aplican a los primeros 300.000 €; el exceso, al 9 %.
    itpReducidos: [
      { colectivo: 'habitual', tipo: 7, hastaBase: 300000, tipoExceso: 9, requisitos: 'Para cualquier comprador; hay que pedir el tipo reducido en la escritura. El exceso sobre 300.000 € paga el 9 %.' },
      { colectivo: 'familiaNumerosa', tipo: 4, hastaBase: 300000, tipoExceso: 9 },
      { colectivo: 'monoparental', tipo: 4, hastaBase: 300000, tipoExceso: 9 },
      { colectivo: 'discapacidad', tipo: 4, discapacidadMin: 33, hastaBase: 300000, tipoExceso: 9 },
      { colectivo: 'discapacidad', tipo: 3, discapacidadMin: 65, hastaBase: 300000, tipoExceso: 9 },
      { colectivo: 'joven', tipo: 4, edadMax: 39, hastaBase: 300000, tipoExceso: 9 },
      { colectivo: 'viviendaProtegida', tipo: 4, hastaBase: 300000, tipoExceso: 9, requisitos: 'Vivienda de protección pública no exenta.' },
      { colectivo: 'rural', tipo: 4, hastaBase: 300000, tipoExceso: 9, requisitos: 'Municipio en riesgo de despoblamiento (orden de delimitación de Cantabria).' },
    ],
    ajd: plano(1.5),
    ajdReducidos: [
      { colectivo: 'habitual', tipo: 1, hastaBase: 300000, tipoExceso: 1.5, requisitos: 'Para cualquier comprador; el exceso sobre 300.000 € paga el 1,5 %.' },
      { colectivo: 'familiaNumerosa', tipo: 0.1, hastaBase: 300000, tipoExceso: 1.5 },
      { colectivo: 'monoparental', tipo: 0.1, hastaBase: 300000, tipoExceso: 1.5 },
      { colectivo: 'discapacidad', tipo: 0.1, discapacidadMin: 33, hastaBase: 300000, tipoExceso: 1.5 },
      { colectivo: 'discapacidad', tipo: 0.05, discapacidadMin: 65, hastaBase: 300000, tipoExceso: 1.5 },
      { colectivo: 'joven', tipo: 0.1, edadMax: 39, hastaBase: 300000, tipoExceso: 1.5 },
      { colectivo: 'viviendaProtegida', tipo: 0.1, hastaBase: 300000, tipoExceso: 1.5 },
      { colectivo: 'rural', tipo: 0.1, hastaBase: 300000, tipoExceso: 1.5, requisitos: 'Municipio en riesgo de despoblamiento.' },
    ],
    fuente: BOE('BOCT-c-2008-90028'),
  },
  {
    id: 7,
    nombre: 'Castilla y León',
    itp: { escala: [{ hasta: 250000, tipo: 8 }, { hasta: null, tipo: 10 }] },
    itpReducidos: [
      { colectivo: 'familiaNumerosa', tipo: 4, requisitos: 'Renta (bases imponibles − mínimos de quienes vayan a vivir en ella) ≤ 37.800 € (+6.000 € por miembro extra); vender la otra vivienda en un año.' },
      { colectivo: 'discapacidad', tipo: 4, discapacidadMin: 65, requisitos: 'Renta ≤ 31.500 €; vale si la discapacidad es de un miembro de la unidad familiar.' },
      { colectivo: 'joven', tipo: 4, edadMax: 35, requisitos: 'Todos los compradores menores de 36 años; primera vivienda; renta ≤ 31.500 €.' },
      { colectivo: 'viviendaProtegida', tipo: 4, requisitos: 'Primera vivienda; renta ≤ 31.500 €.' },
      { colectivo: 'joven', tipo: 0.01, edadMax: 35, precioMax: 149999.99, rural: true, requisitos: 'Valor menor de 150.000 €; municipio de hasta 10.000 habitantes (3.000 si está a menos de 30 km de la capital); primera vivienda; renta ≤ 31.500 €.' },
    ],
    ajd: plano(1.5),
    ajdReducidos: [
      { colectivo: 'familiaNumerosa', tipo: 0.5, requisitos: 'Renta ≤ 37.800 € (+6.000 € por miembro extra).' },
      { colectivo: 'discapacidad', tipo: 0.5, discapacidadMin: 65, requisitos: 'Renta ≤ 31.500 €.' },
      { colectivo: 'joven', tipo: 0.5, edadMax: 35, requisitos: 'Todos los compradores menores de 36 años; primera vivienda; renta ≤ 31.500 €.' },
      { colectivo: 'viviendaProtegida', tipo: 0.5, requisitos: 'Primera vivienda; renta ≤ 31.500 €.' },
      { colectivo: 'joven', tipo: 0.01, edadMax: 35, precioMax: 149999.99, rural: true, requisitos: 'Mismos requisitos rurales que en el ITP.' },
    ],
    aviso2027: 'Proyecto de ley de medidas 2027 en tramitación: según fuentes secundarias, el 4 % de los colectivos bajaría al 3,75 % y el AJD de obra nueva al 1,25 %.',
    fuente: BOE('BOCL-h-2013-90254'),
  },
  {
    id: 8,
    nombre: 'Castilla-La Mancha',
    itp: plano(9),
    itpReducidos: [
      { colectivo: 'habitual', tipo: 6, precioMax: 240000, requisitos: REQ_CLM },
      { colectivo: 'discapacidad', tipo: 5, discapacidadMin: 65, precioMax: 240000, requisitos: REQ_CLM },
      { colectivo: 'familiaNumerosa', tipo: 5, precioMax: 240000, requisitos: REQ_CLM },
      { colectivo: 'monoparental', tipo: 5, precioMax: 240000, requisitos: REQ_CLM },
      { colectivo: 'joven', tipo: 3, edadMax: 35, precioMax: 240000, requisitos: REQ_CLM },
      { colectivo: 'rural', tipo: 5, precioMax: 240000, requisitos: `Zona en riesgo de despoblación (4 % en intensa y 3 % en extrema despoblación). ${REQ_CLM}` },
    ],
    ajd: plano(1.5),
    ajdReducidos: [
      { colectivo: 'habitual', tipo: 0.75, precioMax: 240000, requisitos: REQ_CLM },
      { colectivo: 'discapacidad', tipo: 0.5, discapacidadMin: 65, precioMax: 240000, requisitos: REQ_CLM },
      { colectivo: 'familiaNumerosa', tipo: 0.5, precioMax: 240000, requisitos: REQ_CLM },
      { colectivo: 'monoparental', tipo: 0.5, precioMax: 240000, requisitos: REQ_CLM },
      { colectivo: 'joven', tipo: 0.25, edadMax: 35, precioMax: 240000, requisitos: REQ_CLM },
      { colectivo: 'rural', tipo: 0.5, precioMax: 240000, requisitos: `Zona en riesgo de despoblación (0,25 % en intensa y 0,15 % en extrema). ${REQ_CLM}` },
    ],
    fuente: 'https://www.boe.es/ccaa/docm/2026/061/q10660-10683.pdf',
  },
  {
    id: 9,
    nombre: 'Cataluña',
    itp: { escala: [{ hasta: 600000, tipo: 10 }, { hasta: 900000, tipo: 11 }, { hasta: 1500000, tipo: 12 }, { hasta: null, tipo: 13 }] },
    itpReducidos: [
      { colectivo: 'viviendaProtegida', tipo: 7, soloHabitual: false, requisitos: 'Cualquier transmisión de vivienda de protección oficial.' },
      { colectivo: 'familiaNumerosa', tipo: 5, requisitos: 'Renta (bases − mínimos) ≤ 36.000 € (+14.000 € por hijo extra); habitarla en 12 meses y residir 3 años.' },
      { colectivo: 'monoparental', tipo: 5, requisitos: 'Renta ≤ 36.000 € (+14.000 € por hijo extra); habitarla en 12 meses y residir 3 años.' },
      { colectivo: 'discapacidad', tipo: 5, discapacidadMin: 65, requisitos: 'Renta de la unidad familiar ≤ 36.000 €; vale si la discapacidad es de un miembro de la unidad familiar.' },
      { colectivo: 'joven', tipo: 5, edadMax: 35, requisitos: 'Renta ≤ 36.000 €; habitarla en 12 meses y residir 3 años.' },
      { colectivo: 'rural', tipo: 4, requisitos: 'Municipio rural (hasta 2.000 habitantes, lista del DOGC) con hijos escolarizados en él; 3 % en municipios rurales de atención especial. Renta ≤ 36.000 €.' },
    ],
    ajd: plano(1.5),
    ajdReducidos: [
      { colectivo: 'joven', bonificacion: 100, edadMax: 35, requisitos: 'Renta ≤ 36.000 €; mismos requisitos que en el ITP.' },
      { colectivo: 'viviendaProtegida', tipo: 0.1, soloHabitual: false, requisitos: 'Viviendas declaradas protegidas.' },
    ],
    fuente: BOE('BOE-A-2024-6951'),
  },
  {
    id: 10,
    nombre: 'Comunidad Valenciana',
    // 11 % sobre todo el valor si supera 1.000.000 €.
    itp: { escala: [{ hasta: 1000000, tipo: 9 }, { hasta: null, tipo: 11 }], unica: true },
    itpReducidos: [
      { colectivo: 'joven', tipo: 6, edadMax: 34, precioMax: 180000, requisitos: 'Primera vivienda habitual; renta (base general + ahorro) ≤ 30.000 € (47.000 € conjunta).' },
      { colectivo: 'joven', tipo: 8, edadMax: 34, requisitos: 'Por encima de 180.000 €; primera vivienda habitual; renta ≤ 30.000 € (47.000 € conjunta).' },
      { colectivo: 'viviendaProtegida', tipo: 6, precioMax: 180000, requisitos: 'Primera vivienda habitual de protección oficial de régimen general (régimen especial: 3 %).' },
      { colectivo: 'viviendaProtegida', tipo: 8, requisitos: 'Por encima de 180.000 €, régimen general (régimen especial: 4 %).' },
      { colectivo: 'familiaNumerosa', tipo: 3, precioMax: 180000, requisitos: RENTA_CV },
      { colectivo: 'familiaNumerosa', tipo: 4, requisitos: `Por encima de 180.000 €. ${RENTA_CV}` },
      { colectivo: 'monoparental', tipo: 3, precioMax: 180000, requisitos: RENTA_CV },
      { colectivo: 'monoparental', tipo: 4, requisitos: `Por encima de 180.000 €. ${RENTA_CV}` },
      { colectivo: 'discapacidad', tipo: 3, discapacidadMin: 65, precioMax: 180000, requisitos: 'Desde el 33 % si es discapacidad intelectual o mental permanente.' },
      { colectivo: 'discapacidad', tipo: 4, discapacidadMin: 65, requisitos: 'Por encima de 180.000 €.' },
    ],
    ajd: plano(1.4),
    ajdReducidos: [
      { colectivo: 'habitual', tipo: 0.1, requisitos: 'Primera copia de la escritura de compra de la vivienda habitual (cualquier comprador).' },
    ],
    fuente: 'https://www.boe.es/eli/es-vc/l/1997/12/23/13/con',
  },
  {
    id: 11,
    nombre: 'Extremadura',
    itp: { escala: [{ hasta: 360000, tipo: 8 }, { hasta: 600000, tipo: 10 }, { hasta: null, tipo: 11 }] },
    itpReducidos: [
      { colectivo: 'habitual', tipo: 7, precioMax: 200000, requisitos: RENTA_EXT() },
      { colectivo: 'joven', tipo: 4, edadMax: 35, precioMax: 200000, requisitos: RENTA_EXT() },
      { colectivo: 'familiaNumerosa', tipo: 4, precioMax: 200000, requisitos: RENTA_EXT() },
      { colectivo: 'monoparental', tipo: 4, precioMax: 200000, requisitos: `Solo con dos hijos a cargo. ${RENTA_EXT()}` },
      { colectivo: 'discapacidad', tipo: 4, discapacidadMin: 65, precioMax: 200000, requisitos: RENTA_EXT() },
      { colectivo: 'viviendaProtegida', tipo: 4, precioMax: 200000, requisitos: RENTA_EXT() },
      { colectivo: 'rural', tipo: 4, precioMax: 200000, requisitos: `Municipio de menos de 3.000 habitantes. ${RENTA_EXT()}` },
    ],
    ajd: plano(1.5),
    ajdReducidos: [
      { colectivo: 'habitual', tipo: 0.5, precioMax: 200000, requisitos: RENTA_EXT() },
      { colectivo: 'viviendaProtegida', tipo: 0.1, precioMax: 200000, requisitos: RENTA_EXT() },
    ],
    aviso2027: 'Proyecto de presupuestos 2027 (votación prevista el 22 y 23-12-2026): el 4 % de jóvenes, familia numerosa o monoparental y discapacidad bajaría al 3,5 %.',
    fuente: 'https://www.boe.es/eli/es-ex/dlg/2018/04/10/1/con',
  },
  {
    id: 12,
    nombre: 'Galicia',
    itp: plano(8),
    itpReducidos: [
      { colectivo: 'habitual', tipo: 7, precioMax: 240000, requisitos: MIEMBROS_GAL },
      { colectivo: 'discapacidad', tipo: 3, discapacidadMin: 65 },
      { colectivo: 'familiaNumerosa', tipo: 3, precioMax: 400000, requisitos: '+50.000 € de límite por cada miembro por encima del mínimo de familia numerosa; el mismo límite se aplica al patrimonio.' },
      { colectivo: 'joven', tipo: 3, edadMax: 35, precioMax: 240000, requisitos: MIEMBROS_GAL },
      { colectivo: 'monoparental', tipo: 3, precioMax: 240000, requisitos: `Inscrita en el Registro de Familias Monoparentales de Galicia. ${MIEMBROS_GAL}` },
      { colectivo: 'rural', tipo: 6, soloHabitual: false, requisitos: 'Parroquia declarada zona poco poblada o área rural.' },
      { colectivo: 'rural', tipo: 5, precioMax: 240000, requisitos: `Parroquia poco poblada o rural. ${MIEMBROS_GAL}` },
      { colectivo: 'joven', tipo: 0, edadMax: 35, precioMax: 240000, rural: true, requisitos: 'Deducción del 100 % en parroquias poco pobladas o rurales.' },
      { colectivo: 'familiaNumerosa', tipo: 0, precioMax: 400000, rural: true, requisitos: 'Deducción del 100 % en parroquias poco pobladas o rurales.' },
      { colectivo: 'discapacidad', tipo: 0, discapacidadMin: 65, rural: true, requisitos: 'Deducción del 100 % en parroquias poco pobladas o rurales.' },
      { colectivo: 'monoparental', tipo: 0, precioMax: 240000, rural: true, requisitos: 'Deducción del 100 % en parroquias poco pobladas o rurales.' },
    ],
    ajd: plano(1.5),
    ajdReducidos: [
      { colectivo: 'habitual', tipo: 1, precioMax: 240000, requisitos: MIEMBROS_GAL },
      { colectivo: 'discapacidad', tipo: 0.5, discapacidadMin: 65 },
      { colectivo: 'familiaNumerosa', tipo: 0.5, precioMax: 400000 },
      { colectivo: 'joven', tipo: 0.5, edadMax: 35, precioMax: 240000, requisitos: MIEMBROS_GAL },
      { colectivo: 'monoparental', tipo: 0.5, precioMax: 240000, requisitos: MIEMBROS_GAL },
      { colectivo: 'joven', tipo: 0, edadMax: 35, precioMax: 240000, rural: true, requisitos: 'Deducción del 100 % en parroquias poco pobladas o rurales.' },
      { colectivo: 'familiaNumerosa', tipo: 0, precioMax: 400000, rural: true, requisitos: 'Deducción del 100 % en parroquias poco pobladas o rurales.' },
      { colectivo: 'discapacidad', tipo: 0, discapacidadMin: 65, rural: true, requisitos: 'Deducción del 100 % en parroquias poco pobladas o rurales.' },
      { colectivo: 'monoparental', tipo: 0, precioMax: 240000, rural: true, requisitos: 'Deducción del 100 % en parroquias poco pobladas o rurales.' },
    ],
    aviso2027: 'Ley de medidas 2027 aprobada el 14-12-2026 (pendiente de publicar en el DOG): AJD general del 1,2 % (1,5 % si la vivienda supera 350.000 € o el comprador ya tiene otra).',
    fuente: 'https://www.boe.es/eli/es-ga/dlg/2011/07/28/1/con',
  },
  {
    id: 13,
    nombre: 'Madrid',
    itp: plano(6),
    itpReducidos: [
      { colectivo: 'habitual', bonificacion: 10, precioMax: 250000, requisitos: 'Habitarla en 12 meses y mantenerla 3 años.' },
      { colectivo: 'joven', bonificacion: 100, edadMax: 34, precioMax: 250000, rural: true, requisitos: 'Municipio de menos de 2.500 habitantes.' },
      { colectivo: 'familiaNumerosa', tipo: 4, requisitos: 'Vender la vivienda habitual anterior en los 2 años anteriores o posteriores.' },
    ],
    // Tipo único según el valor, con la corrección del art. 37 en los umbrales.
    ajd: { escala: [{ hasta: 120000, tipo: 0.4 }, { hasta: 180000, tipo: 0.5 }, { hasta: null, tipo: 0.75 }], unica: true, correccionUmbral: true },
    ajdReducidos: [
      { colectivo: 'viviendaProtegida', tipo: 0.2, soloHabitual: false, requisitos: 'Vivienda de protección pública de hasta 90 m² útiles.' },
      { colectivo: 'habitual', bonificacion: 10, precioMax: 250000 },
      { colectivo: 'joven', bonificacion: 100, edadMax: 34, precioMax: 250000, rural: true, requisitos: 'Municipio de menos de 2.500 habitantes.' },
      { colectivo: 'familiaNumerosa', bonificacion: 95 },
    ],
    aviso2027: 'Proyecto de presupuestos 2027 (en tramitación): ITP del 4 % y AJD del 0,4 % para menores de 40 años en vivienda habitual de hasta 450.000 €.',
    fuente: BOE('BOCM-m-2010-90068'),
  },
  {
    id: 14,
    nombre: 'Murcia',
    itp: plano(7.75),
    itpReducidos: [
      { colectivo: 'joven', tipo: 3, edadMax: 40, requisitos: RENTA_MUR },
      { colectivo: 'familiaNumerosa', tipo: 3, requisitos: 'Renta conjunta < 44.000 € (+6.000 € por hijo extra); primera vivienda habitual o sustituir la anterior por una un 10 % mayor.' },
      { colectivo: 'discapacidad', tipo: 3, discapacidadMin: 65, requisitos: RENTA_MUR },
      { colectivo: 'viviendaProtegida', tipo: 4, soloHabitual: false, requisitos: 'VPO de régimen especial.' },
    ],
    ajd: plano(1.5),
    ajdReducidos: [
      { colectivo: 'joven', tipo: 0.1, edadMax: 40, requisitos: RENTA_MUR },
      { colectivo: 'familiaNumerosa', tipo: 0.1, requisitos: 'Renta conjunta < 44.000 € (+6.000 € por hijo extra).' },
      { colectivo: 'discapacidad', tipo: 0.1, discapacidadMin: 65, requisitos: RENTA_MUR },
    ],
    fuente: 'https://www.boe.es/eli/es-mc/dlg/2010/11/05/1/con',
  },
  {
    id: 15,
    nombre: 'Navarra',
    itp: plano(6),
    itpReducidos: [
      { colectivo: 'familiaNumerosa', tipo: 5, hastaBase: 180304, tipoExceso: 6, requisitos: 'Basta con 2 o más hijos en la unidad familiar (no hace falta el título de familia numerosa). El 5 % solo se aplica a los primeros 180.304 €.' },
      { colectivo: 'rural', tipo: 4, requisitos: 'Municipio declarado en riesgo de despoblación.' },
    ],
    ajd: plano(0.5),
    ajdReducidos: [],
    aviso2027: 'Aprobado el 17-12-2026, pendiente de publicar en el BON: desde 2027, 3 % para vivienda habitual de hasta 250.000 € (350.000 € en zona tensionada) y 2 % en municipios en riesgo de despoblación; desaparecen el 5 % y el 4 %.',
    fuente: BOE('BON-n-1999-90001'),
  },
  {
    id: 16,
    nombre: 'País Vasco · Bizkaia',
    itp: plano(4),
    itpReducidos: [
      { colectivo: 'habitual', tipo: 2.5, requisitos: SUPERFICIE_PV },
      { colectivo: 'familiaNumerosa', tipo: 2.5, requisitos: 'Sin límite de superficie.' },
    ],
    ajd: plano(0),
    ajdReducidos: [],
    notaAjd: 'La primera transmisión de una vivienda está exenta de AJD.',
    fuente: 'https://www.bizkaia.eus/documents/880307/15187815/ca_1_2011.pdf',
  },
  {
    id: 20,
    nombre: 'País Vasco · Álava',
    itp: plano(4),
    itpReducidos: [
      { colectivo: 'habitual', tipo: 2.5, requisitos: SUPERFICIE_PV },
      { colectivo: 'familiaNumerosa', tipo: 2.5, requisitos: 'Sin límite de superficie.' },
      { colectivo: 'rural', tipo: 1.5, requisitos: 'Núcleo en riesgo de despoblación (DA 34.ª de la norma foral del IRPF).' },
    ],
    ajd: plano(0),
    ajdReducidos: [],
    notaAjd: 'La primera transmisión de una vivienda está exenta de AJD.',
    aviso2027: 'Proyecto de norma foral 2027 (en Juntas Generales): 3 % y 1,75 % para menores de 36 años.',
    fuente: 'https://web.araba.eus/documents/d/araba/indice_norma-foral-itp-ajd-cas-2-pdf',
  },
  {
    id: 21,
    nombre: 'País Vasco · Gipuzkoa',
    itp: plano(4),
    itpReducidos: [
      { colectivo: 'habitual', tipo: 2.5, requisitos: 'Hasta 120 m² construidos o 96 m² útiles; no tener más del 25 % de otra vivienda en el municipio.' },
      { colectivo: 'familiaNumerosa', tipo: 2.5, requisitos: 'Sin límite de superficie.' },
    ],
    ajd: plano(0),
    ajdReducidos: [],
    notaAjd: 'La primera transmisión de una vivienda está exenta de AJD.',
    fuente: 'https://www.gipuzkoa.eus/documents/2456431/2854433/NF+18-1987+(2025).pdf/fd85880e-c8c0-641d-eead-3869889f88ad',
  },
  {
    id: 17,
    nombre: 'La Rioja',
    itp: plano(7),
    itpReducidos: [
      { colectivo: 'joven', tipo: 4, edadMax: 39, requisitos: 'Primera vivienda habitual.' },
      { colectivo: 'joven', tipo: 3, edadMax: 39, rural: true, requisitos: 'Primera vivienda habitual en un municipio del anexo I de la Ley 10/2017.' },
      { colectivo: 'familiaNumerosa', tipo: 5, requisitos: 'Es el 3 % si se compra en los 5 años siguientes a ser familia numerosa o a un nacimiento, se vende la anterior, la nueva es un 10 % mayor y la renta es ≤ 30.600 €.' },
      { colectivo: 'discapacidad', tipo: 5, discapacidadMin: 33 },
      { colectivo: 'viviendaProtegida', tipo: 5, requisitos: 'Primera vivienda habitual; base liquidable ≤ 18.030 € (30.050 € conjunta) y del ahorro ≤ 1.800 €.' },
    ],
    ajd: plano(1),
    ajdReducidos: [
      { colectivo: 'familiaNumerosa', tipo: 0.1 },
      { colectivo: 'discapacidad', tipo: 0.1, discapacidadMin: 33 },
    ],
    fuente: 'https://www.boe.es/eli/es-ri/l/2017/10/27/10/con',
  },
  {
    id: 18,
    nombre: 'Ceuta',
    itp: { ...plano(6), bonificacion: 50 },
    itpReducidos: [],
    ajd: { ...plano(0.5), bonificacion: 50 },
    ajdReducidos: [{ colectivo: 'viviendaProtegida', tipo: 0, soloHabitual: false, requisitos: 'Primera transmisión de una VPO con calificación definitiva.' }],
    notaItp: 'Bonificación del 50 % de la cuota para inmuebles situados en Ceuta.',
    // Obra nueva: IPSI (no IVA). Ordenanza fiscal, art. 33.Tres (BOCCE extra 16/2025).
    iva: { nombre: 'IPSI', general: 0.5, reducidos: [] },
    notaIva: 'IPSI del 0,5 % para operaciones relacionadas con la construcción de viviendas nuevas (si no, 4 %).',
    fuente: BOE('BOE-A-1993-25359'),
  },
  {
    id: 19,
    nombre: 'Melilla',
    itp: { ...plano(6), bonificacion: 50 },
    itpReducidos: [],
    ajd: { ...plano(0.5), bonificacion: 50 },
    ajdReducidos: [{ colectivo: 'viviendaProtegida', tipo: 0, soloHabitual: false, requisitos: 'Primera transmisión de una VPO con calificación definitiva.' }],
    notaItp: 'Bonificación del 50 % de la cuota para inmuebles situados en Melilla.',
    // Obra nueva: IPSI (no IVA). Ordenanza fiscal, anexo 1 (BOME 5857, 2021).
    iva: {
      nombre: 'IPSI',
      general: 4,
      reducidos: [{ colectivo: 'viviendaProtegida', tipo: 0.5, soloHabitual: false, requisitos: 'Primera transmisión por el promotor de una vivienda de protección oficial.' }],
    },
    fuente: BOE('BOE-A-1993-25359'),
  },
];

// Textos de requisitos repetidos (funciones/constantes declaradas con hoisting).
function RENTA_EXT() { return 'Renta (bases imponibles del IRPF) ≤ 30.000 € individual o 55.000 € conjunta; pago por medios trazables.'; }
var MIEMBROS_GAL = '+30.000 € de límite por cada miembro de la unidad familiar a partir del segundo; el mismo límite se aplica al patrimonio.'; // eslint-disable-line no-var
var RENTA_MUR = 'Base imponible general menos mínimo personal y familiar < 40.000 € y base del ahorro ≤ 1.800 €.'; // eslint-disable-line no-var
var REQ_CLM = 'Primera vivienda habitual; hipoteca de más del 50 % del precio; si compran varios, todos deben cumplir.'; // eslint-disable-line no-var
var RENTA_CV = 'Límites de renta de la ley valenciana (30.000 € individual o 47.000 € conjunta; algo más en categoría especial).'; // eslint-disable-line no-var
var SUPERFICIE_PV = 'Hasta 120 m² construidos (unifamiliar: parcela de hasta 300 m²); no tener más del 25 % de otra vivienda en el municipio.'; // eslint-disable-line no-var

export const CCAA_MADRID = 13;
/** Mes de la última revisión de las tablas. */
export const TABLAS_REVISADAS = 'diciembre de 2026';

/** IVA de la vivienda nueva en territorio común y foral. */
const IVA = {
  nombre: 'IVA',
  general: 10,
  reducidos: [
    { colectivo: 'viviendaProtegida', tipo: 4, soloHabitual: false, requisitos: 'VPO de régimen especial o de promoción pública, o vivienda protegida con calificación permanente (desde el 1-12-2026), entregada por el promotor.' },
  ],
};

/** Gastos fijos estimados (tipos máximos habituales). */
const NOTARIA_PCT = 0.5; // 0,2 % - 0,5 %
const REGISTRO_PCT = 0.25; // 0,1 % - 0,25 %
const GESTORIA_EUR = 300; // tarifa aproximada
/** Tasación de la vivienda: la paga el comprador (Ley 5/2019, art. 14.1.e). Habitual: 250-450 €. */
export const TASACION_EUR = 350;

/**
 * Devuelve la configuración de una CCAA por su id (o Madrid por defecto).
 */
export function getCCAA(id) {
  return CCAA.find((c) => c.id === id) || CCAA.find((c) => c.id === CCAA_MADRID);
}

// ----------------------------------------------------------------------------
//  Cálculo de cuotas
// ----------------------------------------------------------------------------

/**
 * Cuota de una escala. Progresiva (por defecto): cada porción de la base paga
 * su tipo. Única (`unica`): el tipo del tramo en que cae la base se aplica a
 * toda la base; con `correccionUmbral`, al pasar un umbral la cuota no sube
 * más que la base (Madrid, AJD).
 */
export function cuotaEscala(base, def) {
  const escala = def.escala;
  if (!(base > 0)) return 0;
  if (def.unica) {
    const tramo = escala.find((t) => t.hasta == null || base <= t.hasta) || escala[escala.length - 1];
    let cuota = (base * tramo.tipo) / 100;
    if (def.correccionUmbral) {
      for (const t of escala) {
        if (t.hasta != null && base > t.hasta) cuota = Math.min(cuota, (t.hasta * t.tipo) / 100 + (base - t.hasta));
      }
    }
    return cuota;
  }
  let cuota = 0;
  let desde = 0;
  for (const t of escala) {
    const hasta = t.hasta == null ? Infinity : t.hasta;
    if (base > desde) cuota += ((Math.min(base, hasta) - desde) * t.tipo) / 100;
    desde = hasta;
  }
  return cuota;
}

/** ¿Cumple el comprador las condiciones (comprobables) de un beneficio? */
function cumple(b, ctx) {
  const c = ctx.comprador;
  if (b.soloHabitual !== false && !ctx.viviendaHabitual) return false;
  if (b.precioMax != null && ctx.valor > b.precioMax) return false;
  if ((b.rural || b.colectivo === 'rural') && !c.rural) return false;
  switch (b.colectivo) {
    case 'joven': return Number.isFinite(c.edad) && c.edad <= b.edadMax;
    case 'familiaNumerosa': return !!c.familiaNumerosa;
    case 'monoparental': return !!c.monoparental;
    case 'discapacidad': return (c.discapacidad || 0) >= (b.discapacidadMin || 33);
    case 'viviendaProtegida': return !!c.viviendaProtegida;
    default: return true; // habitual, rural
  }
}

/** Cuota con un beneficio aplicado. */
function cuotaConBeneficio(b, base, cuotaGeneral) {
  if (b.bonificacion != null) return cuotaGeneral * (1 - b.bonificacion / 100);
  if (b.hastaBase != null) {
    return (Math.min(base, b.hastaBase) * b.tipo) / 100 + (Math.max(0, base - b.hastaBase) * (b.tipoExceso ?? 0)) / 100;
  }
  return (base * b.tipo) / 100;
}

const fmtEur = (n) => `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(n)} €`;
const NOMBRES = {
  habitual: 'Vivienda habitual',
  joven: 'Jóvenes',
  familiaNumerosa: 'Familia numerosa',
  monoparental: 'Familia monoparental',
  discapacidad: 'Discapacidad',
  viviendaProtegida: 'Vivienda protegida',
  rural: 'Zona rural o municipio pequeño',
};

/** Texto corto de un beneficio («Jóvenes hasta 35 años · hasta 150.000 €»). */
export function etiquetaBeneficio(b) {
  let t = NOMBRES[b.colectivo] || 'Tipo reducido';
  if (b.colectivo === 'joven') t += ` hasta ${b.edadMax} años`;
  if (b.colectivo === 'discapacidad') t += ` (≥ ${b.discapacidadMin || 33} %)`;
  if (b.rural && b.colectivo !== 'rural') t += ' en zona rural';
  const partes = [t];
  if (b.bonificacion != null) partes.push(`bonificación del ${String(b.bonificacion).replace('.', ',')} %`);
  if (b.precioMax != null) partes.push(`hasta ${fmtEur(b.precioMax)}`);
  return partes.join(' · ');
}

/**
 * Aplica el mejor beneficio que cumple el comprador.
 * @returns {{cuota:number, general:number, beneficio:object|null}}
 */
function mejorCuota(base, cuotaGeneral, beneficios, ctx) {
  let mejor = { cuota: cuotaGeneral, general: cuotaGeneral, beneficio: null };
  for (const b of beneficios || []) {
    if (!cumple(b, ctx)) continue;
    const cuota = cuotaConBeneficio(b, base, cuotaGeneral);
    if (cuota < mejor.cuota - 1e-9) mejor = { cuota, general: cuotaGeneral, beneficio: b };
  }
  return mejor;
}

const describir = (r, base) => (r.beneficio
  ? { etiqueta: etiquetaBeneficio(r.beneficio), requisitos: r.beneficio.requisitos || null, pctGeneral: base > 0 ? (r.general * 100) / base : 0, valorGeneral: r.general }
  : null);

/**
 * Calcula los impuestos y gastos de compra de una vivienda.
 *
 * @param {object} opts
 * @param {number} opts.valorInmueble  Precio de compra de la vivienda.
 * @param {number} opts.capital  Importe financiado por la hipoteca.
 * @param {number} [opts.comisionApertura=0]  Comisión de apertura en euros.
 * @param {number} [opts.ccaaId=13]  Id de la comunidad autónoma.
 * @param {boolean} [opts.obraNueva=false]  Obra nueva (IVA/IGIC + AJD) vs 2ª mano (ITP).
 * @param {boolean} [opts.viviendaHabitual=false]  Habilita los tipos reducidos.
 * @param {number} [opts.tasacion]  Coste de la tasación (por defecto TASACION_EUR).
 * @param {object} [opts.comprador]  { edad, familiaNumerosa, monoparental,
 *        discapacidad (grado %), viviendaProtegida, rural }.
 * @returns {object} Desglose de impuestos, gastos fijos y ahorro necesario.
 */
export function calcularImpuestos({
  valorInmueble,
  capital,
  comisionApertura = 0,
  ccaaId = CCAA_MADRID,
  obraNueva = false,
  viviendaHabitual = false,
  tasacion,
  comprador = null,
}) {
  const ccaa = getCCAA(ccaaId);
  const v = valorInmueble;
  const ctx = { valor: v, viviendaHabitual, comprador: comprador || {} };

  const pct = (cuota) => (v > 0 ? (cuota * 100) / v : 0);
  let iva = { cuota: 0, general: 0, beneficio: null };
  let itp = { cuota: 0, general: 0, beneficio: null };
  let ajd = { cuota: 0, general: 0, beneficio: null };
  const impIva = ccaa.iva || IVA;

  if (obraNueva) {
    // Obra nueva: IVA (IGIC en Canarias) + AJD de la escritura de compraventa.
    iva = mejorCuota(v, (v * impIva.general) / 100, impIva.reducidos, ctx);
    const ajdGeneral = cuotaEscala(v, ccaa.ajd) * (1 - (ccaa.ajd.bonificacion || 0) / 100);
    ajd = mejorCuota(v, ajdGeneral, ccaa.ajdReducidos, ctx);
  } else {
    // Segunda mano: ITP. No paga AJD (TRLITPAJD, art. 31.2: incompatible con ITP).
    const itpGeneral = cuotaEscala(v, ccaa.itp) * (1 - (ccaa.itp.bonificacion || 0) / 100);
    itp = mejorCuota(v, itpGeneral, ccaa.itpReducidos, ctx);
  }
  // El AJD de la escritura del préstamo hipotecario lo paga el banco desde
  // noviembre de 2018 (art. 29 TRLITPAJD), así que no se incluye.

  // Gastos fijos.
  const valorNotaria = (NOTARIA_PCT * v) / 100;
  const valorRegistro = (REGISTRO_PCT * v) / 100;
  const valorGestoria = GESTORIA_EUR;
  const valorTasacion = Number.isFinite(tasacion) && tasacion >= 0 ? tasacion : TASACION_EUR;
  const gastosFijos = valorNotaria + valorRegistro + valorGestoria + valorTasacion;

  const impuestosTotales = iva.cuota + itp.cuota + ajd.cuota + gastosFijos;
  const porcentaje = v > 0 ? (impuestosTotales * 100) / v : 0;

  // Ahorro necesario = entrada (precio - hipoteca) + impuestos/gastos + comisión.
  const entrada = Math.max(0, v - capital);
  const ahorroNecesario = entrada + impuestosTotales + comisionApertura;

  return {
    ccaa: ccaa.nombre,
    ccaaId: ccaa.id,
    valorInmueble: v,
    obraNueva,
    viviendaHabitual,
    ivaNombre: impIva.nombre,
    ivaPct: pct(iva.cuota),
    valorIVA: iva.cuota,
    ivaBeneficio: describir(iva, v),
    itpPct: pct(itp.cuota),
    valorITP: itp.cuota,
    itpBeneficio: describir(itp, v),
    ajdPct: pct(ajd.cuota),
    valorAJD: ajd.cuota,
    ajdBeneficio: describir(ajd, v),
    valorNotaria,
    valorRegistro,
    valorGestoria,
    valorTasacion,
    gastosFijos,
    impuestosTotales,
    porcentaje,
    entrada,
    ahorroNecesario,
    notas: (obraNueva ? [ccaa.notaIva, ccaa.notaAjd] : [ccaa.notaItp]).filter(Boolean),
    aviso2027: ccaa.aviso2027 || null,
    pendienteRevision: !!ccaa.pendiente,
    fuente: ccaa.fuente || null,
    // Coste total real de la operación = precio + impuestos/gastos + intereses
    // (los intereses se suman fuera, en la capa de UI, con el resultado de la hipoteca).
  };
}
