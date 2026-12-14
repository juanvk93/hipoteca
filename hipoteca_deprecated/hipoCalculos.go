package hipoteca

import (
	"fmt"
	"golang.org/x/text/language"
	"golang.org/x/text/message"
	"math"
	"strings"
)

func calculoDatosPrestamo(hipo *HipotecaConfig, result *HipoResultado) {

	result.cantidadSolicitada = hipo.cantidadSolicitada

	if hipo.tipoHipoteca == "f" {
		calculoDatosPrestamoEstandar(hipo, result, hipo.TIN, hipo.anosFijo)
	} else if hipo.tipoHipoteca == "v" {
		calculoDatosPrestamoEstandar(hipo, result, hipo.TIN+hipo.euribor, hipo.anosVariable)
	} else if hipo.tipoHipoteca == "m" {
		calculoDatosPrestamoMixto(hipo, result)
	}

	result.tipoHipoteca = hipo.tipoHipoteca
	result.anosFijo = hipo.anosFijo
	result.anosVariable = hipo.anosVariable
	result.comisionApertura = hipo.comisionApertura
	result.anosTotal = hipo.anosTotal

	//Calculo datos finales
	if hipo.gastosAnualesAdicionales > 0 {
		//Calculamos los gastos adicionales por otros productos ligados a la hipoteca
		result.gastosAdicionales = hipo.gastosAnualesAdicionales * float64(hipo.anosTotal)
		result.importeFinal = result.importeTotal + result.gastosAdicionales + result.comisionApertura
		result.porcentajeFinal = (result.importeFinal - hipo.cantidadSolicitada) * 100.0 / hipo.cantidadSolicitada
	}

	calcularTIE(hipo, result)
}

func calculoDatosPrestamoEstandar(hipo *HipotecaConfig, result *HipoResultado, TIN float64, anos int) {

	//Calculamos importe total del prestamo
	n := float64(anos * 12.0) //300.0    // Número de meses (25 años * 12 meses)

	// Calcular el tipo de interés mensual
	i := (TIN / 100) / 12

	// Calcular la cuota mensual
	result.cuotaMensual = (hipo.cantidadSolicitada * i) / (1 - math.Pow(1+i, -n))

	//Calculamos total a pagar
	result.importeTotal = result.cuotaMensual * n

	//Calculamos total de interes a pagar y el porrcentaje respecto al total
	result.importeTotalIntereses = result.importeTotal - hipo.cantidadSolicitada
	result.porcentajeIntereses = result.importeTotalIntereses * 100.0 / hipo.cantidadSolicitada
}

func calculoDatosPrestamoMixto(hipo *HipotecaConfig, result *HipoResultado) {

	//Calculamos el resultado de la parte fija
	resultFija := &HipoResultado{}
	calculoDatosPrestamoEstandar(hipo, resultFija, hipo.TIN, hipo.anosTotal)

	//Calculamos el saldo restante (cantidad del prestamo que queda por pagar sin tener en cuenta intereses)
	calculoSaldoRestante(hipo, resultFija)

	//Calculamos el resultado de la parte variable (se reduce el numero de años y la cantidad solicitada)
	calculoDatosPrestamoEstandar(hipo, result, hipo.TINMixto+hipo.euribor, hipo.anosVariable)

	//Obtenemos la cuota mensual de la parte fija
	result.cuotaMensualMixtoFijo = resultFija.cuotaMensual
	result.saldoRestante = resultFija.saldoRestante

	//Hacemos los calculos necesarios
	result.importeTotal = (result.cuotaMensualMixtoFijo * float64(hipo.anosFijo) * 12) + (result.cuotaMensual * float64(hipo.anosVariable) * 12)
	result.importeTotalIntereses = result.importeTotal - result.cantidadSolicitada
	result.porcentajeIntereses = result.importeTotalIntereses * 100.0 / result.cantidadSolicitada
}

func calculoSaldoRestante(hipo *HipotecaConfig, result *HipoResultado) {
	P := hipo.cantidadSolicitada //Total solicitado
	r := (hipo.TIN / 100) / 12   //Tipo interes mensual de la parte fija
	n := float64(hipo.anosFijo * 12.0)
	M := result.cuotaMensual //Cuota mensual fija

	saldoRestante := (P * math.Pow(1+r, n)) - (M * (((math.Pow(1+r, n)) - 1) / r))
	hipo.cantidadSolicitada = saldoRestante
	//fmt.Printf("Saldo restante %f \n", hipo.cantidadSolicitada)

	result.saldoRestante = saldoRestante
}

func calculoDatosAdicionales(hipo *HipotecaConfig, result *HipoResultado) {
	//Calculamos los impuestos de la casa
	result.valorInmueble = hipo.valorTotalInmueble
	result.datosAdicionales = true
	result.esObraNueva = hipo.esObraNueva
	IVA := 10.0
	if hipo.comunidadAutonoma == CCAA_CANARIAS {
		IVA = 6.5
	}

	//IVA/ITP
	ITPSegunda, ITPhabitual, AJDSegunda, AJDHabitual := calcularITPyAJD(hipo.comunidadAutonoma)
	if hipo.esObraNueva {
		result.valorIVA = IVA * hipo.valorTotalInmueble / 100
		result.IVA = IVA
	} else {
		if hipo.esViviendaHabitual {
			result.valorITP = ITPhabitual * hipo.valorTotalInmueble / 100
			result.ITP = ITPhabitual
		} else {
			result.valorITP = ITPSegunda * hipo.valorTotalInmueble / 100
			result.ITP = ITPSegunda
		}
	}

	//AJD
	if hipo.esViviendaHabitual {
		result.valorAJD = AJDHabitual * hipo.valorTotalInmueble / 100
		result.AJD = AJDHabitual
	} else {
		result.valorAJD = AJDSegunda * hipo.valorTotalInmueble / 100
		result.AJD = AJDSegunda
	}

	//Gastos fijos (aplicamos gastos máximos)
	notaria := 0.5   //Entre 0.2 y 0.5
	registro := 0.25 //Entre 0.1 y 0.25

	valorGestoria := 300.0
	valorNotaria := notaria * hipo.valorTotalInmueble / 100
	valorRegistro := registro * hipo.valorTotalInmueble / 100

	result.valorGastosFijos = valorNotaria + valorRegistro + valorGestoria

	//Sumamos todos los impuestos y gastos
	result.impuestosTotales = result.valorIVA + result.valorITP + result.valorAJD + result.valorGastosFijos
	result.porcentajeImpTotales = result.impuestosTotales * 100 / hipo.valorTotalInmueble

	//Calculamos el ahorro necesario
	result.ahorro = (result.valorInmueble - result.cantidadSolicitada) + result.impuestosTotales + result.comisionApertura
}

func calcularTIE(hipo *HipotecaConfig, result *HipoResultado) {
	i := hipo.TIN / 100
	result.TIE = (math.Pow(1+i/12, 12) - 1) * 100 //*100 para tener el porcentaje
	//result.TIEMensual = math.Pow(1+result.TIE, 1.0/12.0) - 1 //Forma de calcularlo exacto
	result.TIEMensual = hipo.TIN / 12.0
}

func mostrarResultado(result *HipoResultado) {

	printer := message.NewPrinter(language.Spanish)

	// Imprimir el resultado
	fmt.Println("\n\n------------- RESULTADOS HIPOTECA --------------------")
	if result.tipoHipoteca != "m" {
		fmt.Printf("Cuota mensual: %s €/mes \n", printer.Sprintf("%.2f", result.cuotaMensual))
		fmt.Printf("Importe total: %s € (Cantidad solicitada + Intereses) \n", printer.Sprintf("%.2f", result.importeTotal))
		fmt.Printf("Total intereses: %s € (Incremento del %s%s sobre la cantidad solicitada) \n", printer.Sprintf("%.2f", result.importeTotalIntereses), printer.Sprintf("%.2f", result.porcentajeIntereses), "%")
	} else {
		fmt.Printf(">>> TRAMO FIJO     >>> (%d años)\n", result.anosFijo)
		fmt.Printf("Cuota mensual: %s €/mes\n", printer.Sprintf("%.2f", result.cuotaMensualMixtoFijo))
		fmt.Printf("Pasados los %d años se habrá pagado %s € del pretamos, el resto (%s €) son intereses\n", result.anosFijo, printer.Sprintf("%.2f", result.cantidadSolicitada-result.saldoRestante), printer.Sprintf("%.2f", (result.cuotaMensualMixtoFijo*float64(result.anosFijo)*12)-(result.cantidadSolicitada-result.saldoRestante)))
		fmt.Printf("\n>>> TRAMO VARIABLE >>> (%d años)\n", result.anosVariable)
		fmt.Printf("Cuota mensual: %s €/mes\n", printer.Sprintf("%.2f", result.cuotaMensual))
		fmt.Printf("Importe total: %s € (Cantidad solicitada + Intereses) \n", printer.Sprintf("%.2f", result.importeTotal))
		fmt.Printf("Total intereses: %s € (Incremento del %s%s sobre la cantidad solicitada)\n", printer.Sprintf("%.2f", result.importeTotalIntereses), printer.Sprintf("%.2f", result.porcentajeIntereses), "%")
	}

	if result.importeFinal > 0 {
		fmt.Printf("Importe total a reembolsar: %s € (Incremento del %s%s sobre la cantidad solicitada) (Cantidad solicitada + intereses + gastos adicionales)\n", printer.Sprintf("%.2f", result.importeFinal), printer.Sprintf("%.2f", result.porcentajeFinal), "%")
	}

	if result.datosAdicionales {
		fmt.Println("\n------------- DATOS ADICIONALES ----------------------")
		fmt.Printf("Valor inmueble: %s €\n", printer.Sprintf("%.2f", result.valorInmueble))
		fmt.Printf("Valor inmueble mas Impuestos y Gastos: %s €\n", printer.Sprintf("%.2f", result.valorInmueble+result.impuestosTotales))
		fmt.Printf("Total a pagar: %s € (Valor del inmueble + intereses hipoteca + impuestos + gastos adicionales)\n\n", printer.Sprintf("%.2f", result.valorInmueble+result.impuestosTotales+result.importeTotalIntereses+result.comisionApertura+(result.importeFinal-result.importeTotal)))
		fmt.Printf("Impuestos y Gastos: %s € (Incremento del %s %s respecto al valor del inmueble)\n", printer.Sprintf("%.2f", result.impuestosTotales), printer.Sprintf("%.2f", result.porcentajeImpTotales), "%")
		fmt.Println("Desglose de Impuestos y Gastos:")
		if result.esObraNueva {
			fmt.Printf("- IVA: %s € (%s %s)\n", printer.Sprintf("%.2f", result.valorIVA), printer.Sprintf("%.2f", result.IVA), "%")
		} else {
			fmt.Printf("- ITP: %s € (%s %s Impuesto sobre Transmisiones Patrimoniales)\n", printer.Sprintf("%.2f", result.valorITP), printer.Sprintf("%.2f", result.ITP), "%")
		}
		fmt.Printf("- AJD: %s € (%s %s Actos Juridicos Documentados)\n", printer.Sprintf("%.2f", result.valorAJD), printer.Sprintf("%.2f", result.AJD), "%")
		fmt.Printf("- Otros: %s € (Notaria 0.5%s + Gestoria 0.25%s + Registro)\n", printer.Sprintf("%.2f", result.valorGastosFijos), "%", "%")

		fmt.Printf("\n>>> Se recomienda tener %s € para solicitar hipoteca (Diferencia entre hipoteca y valor inmueble + impuestos y gastos + comision apertura)\n\n", printer.Sprintf("%.2f", result.ahorro))
	}

	fmt.Println("\n¿Quiere saber la amortización anual de la hipoteca? s/n")
	respuesta := strings.ToLower(leerString())

	if respuesta == "s" || respuesta == "si" || respuesta == "y" || respuesta == "yes" {
		calcularAmortizacion(result.cantidadSolicitada, result.cuotaMensual, result.TIEMensual, result.anosTotal)
	}
}

func calcularAmortizacion(capitalVivo float64, cuotaMensual float64, TIE float64, anosTotal int) {
	//Se aplica el modelo Francés de Amortización
	n := anosTotal * 12
	TIE = TIE / 100.0
	totalPagado := 0.0

	fmt.Println("\n------------------------------------- PRIMER AÑO -----------------------------------------------")
	fmt.Printf("0 | Capital restante %.2f - Total pagado %.2f\n", capitalVivo, totalPagado)
	i := 1
	for i <= n {
		intereses := capitalVivo * TIE           //Interes pagado
		amortizacion := cuotaMensual - intereses //Cuanto descontamos del capital vivo
		capitalVivo -= amortizacion
		totalPagado += amortizacion

		if i <= 12 {
			fmt.Printf("%d | Capital restante %.2f - Intereses %.2f - Amortizacion %.2f - Total pagado %.2f\n", i, capitalVivo, intereses, amortizacion, totalPagado)
			if i == 12 {
				fmt.Println("\n-------------------------------------- POR AÑO -------------------------------------------------")
			}
		} else if i%12 == 0 {
			fmt.Printf("%d | Capital restante %.2f - Intereses %.2f - Amortizacion %.2f - Total pagado %.2f\n", i/12, capitalVivo, intereses, amortizacion, totalPagado)
		}
		i++
	}

}
