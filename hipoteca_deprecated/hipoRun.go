package hipoteca

func iniciarCalculoHipoteca() {

	hipo := &HipotecaConfig{}
	resultadoFinal := &HipoResultado{}

	pedirDatosPrestamo(hipo)

	calculoDatosPrestamo(hipo, resultadoFinal)

	if hipo.datosAdicionales {
		calculoDatosAdicionales(hipo, resultadoFinal)
	}

	mostrarResultado(resultadoFinal)

}

/*
prueba1(150000, 3, 30)
	prueba1(150000, 1.35, 20)
	prueba1(150000, 1.35, 30)

	prueba2(150000, 3, 30)
	prueba2(150000, 1.35, 20)
	prueba2(150000, 1.35, 30)

	return

*/
