package hipoteca

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
)

type EuriborResponse struct {
	Header struct {
		Id       string `json:"id"`
		Test     bool   `json:"test"`
		Prepared string `json:"prepared"`
		Sender   struct {
			IdSender string `json:"id"`
		} `json:"sender"`
	}
	DataSets []struct {
		Action    string `json:"action"`
		ValidFrom string `json:"validFrom"`
		Series    struct {
			Calculation struct {
				Observations struct {
					Meditions []float64 `json:"0"`
				} `json:"observations"`
			} `json:"0:0:0:0:0:0:0"`
		} `json:"series"`
	} `json:"dataSets"`
}

/*
"dataSets": [
        {
            "action": "Replace",
            "validFrom": "2024-07-27T16:57:20.490+02:00",
            "series": {
                "0:0:0:0:0:0:0": {
                    "observations": {
                        "0": [
                            3.6347
                        ]
                    }
                }
            }
        }
    ]
*/

func pedirDatosPrestamo(hipo *HipotecaConfig) {

	fmt.Println("====== DATOS DEL PRESTAMO ======")
	//Iniciamos algunos campos
	inicializarHipoteca(hipo)

	//Pedimos resto de datos de hipoteca
	pedirRestoDatosHipoteca(hipo)

	//Una vez pedidos todos los datos confirmamos el valor del euribor
	if hipo.tipoHipoteca != "f" {
		confirmarValorEuribor(hipo)
	}

	//Solicitamos los datos adiconales
	pedirDatosAdicionales(hipo)

	//fmt.Printf("Ha elegido hipoteca de tipo %s", hipo.tipoHipoteca)
}

func pedirTipoHipoteca(hipo *HipotecaConfig) {

	fmt.Println("¿Qué tipo de hipoteca es? (fija = f | variable = v | mixta = m)")
	hipo.tipoHipoteca = strings.ToLower(leerString())

	switch hipo.tipoHipoteca {
	case "f", "fija", "fijo":
		flujoTipoFijo(hipo)
	case "v", "variable":
		flujoTipoVariable(hipo)
	case "m", "mixta", "mixto":
		flujoTipoMixto(hipo)
	}
}

func pedirRestoDatosHipoteca(hipo *HipotecaConfig) {

	fmt.Println("¿Cantidad solitada?")
	hipo.cantidadSolicitada, _ = leerFloat64()

	//Pasamos al flujo de variable, fija o mixta y años de prestamo
	pedirTipoHipoteca(hipo)

	//Calculamos euribor
	if hipo.tipoHipoteca != "f" {
		calcularEuribor(hipo)
	}

	/*fmt.Println("¿TAE? (Con punto decimal, ej 3.5)")
	hipo.TAE, _ = leerFloat64()*/

	if hipo.tipoHipoteca != "m" {
		fmt.Println("¿TIN? (Con punto decimal, ej 3.5)")
		hipo.TIN, _ = leerFloat64()
	}

	fmt.Println("¿Comisión de apertura? (0 = si no hay comisión)")
	hipo.comisionApertura, _ = leerFloat64()

	//fmt.Printf("Datos hipoteca %v", hipo)
}

func calcularEuribor(hipo *HipotecaConfig) {

	go func() {
		euriborActualizado := true
		euriborApiResponse, errGet := http.Get("https://data-api.ecb.europa.eu/service/data/FM/M.U2.EUR.RT.MM.EURIBOR1MD_.HSTA?format=jsondata&frequency=year&lastNObservations=1&detail=dataonly")
		if errGet != nil {
			euriborActualizado = false
		}

		if euriborActualizado {
			responseData, err := io.ReadAll(euriborApiResponse.Body)
			if err != nil {
				euriborActualizado = false
			}

			var responseObject EuriborResponse
			json.Unmarshal(responseData, &responseObject)
			hipo.euribor = responseObject.DataSets[0].Series.Calculation.Observations.Meditions[0]
			hipo.euriborCalculado = true
		}
	}()
}

func confirmarValorEuribor(hipo *HipotecaConfig) {
	if !hipo.euriborCalculado {
		fmt.Println("No se ha podido cargar el euribor, por favor indica el valor actual del euribor.")
		hipo.euribor, _ = leerFloat64()
	} else {
		fmt.Printf("El euribor calculado es %f ¿desea cambiarlo? s/n", hipo.euribor)
		fmt.Println("")
		respuesta := strings.ToLower(leerString())

		if respuesta == "s" || respuesta == "si" || respuesta == "y" || respuesta == "yes" {
			fmt.Println("¿Nuevo valor Euribor?")
			hipo.euribor, _ = leerFloat64()
		} else {
			fmt.Println("")
			return //Para que no salga mensaje de euribor cambiado
		}
	}

	fmt.Printf("Euribor cambiado a %.2f\n", hipo.euribor)
	fmt.Println("")
}

func pedirDatosAdicionales(hipo *HipotecaConfig) {
	fmt.Println("¿Quiere aportar datos adicionales para que el proceso calcule gastos totales? s/n")
	respuesta := strings.ToLower(leerString())

	if respuesta == "s" || respuesta == "si" || respuesta == "y" || respuesta == "yes" {
		hipo.datosAdicionales = true
	}

	if !hipo.datosAdicionales { //Si no se quieren dar mas datos salimos
		fmt.Println("")
		return
	}

	fmt.Println("¿Precio total de la vivienda?")
	hipo.valorTotalInmueble, _ = leerFloat64()

	fmt.Println("¿Será la vivienda habitual? s/n")
	respuesta = strings.ToLower(leerString())
	if respuesta == "s" || respuesta == "si" || respuesta == "y" || respuesta == "yes" {
		hipo.esViviendaHabitual = true
	}

	fmt.Println("¿Es obra nueva? s/n")
	respuesta = strings.ToLower(leerString())
	if respuesta == "s" || respuesta == "si" || respuesta == "y" || respuesta == "yes" {
		hipo.esObraNueva = true
	}

	fmt.Println("La CCAA por defecto es Madrid, ¿desea cambiar la comunidad? s/n")
	respuesta = strings.ToLower(leerString())
	if respuesta == "s" || respuesta == "si" || respuesta == "y" || respuesta == "yes" {
		fmt.Println("Selecciona la comunidad indicando el número de esta:")
		fmt.Println("1.- Andalucía")
		fmt.Println("2.- Aragón")
		fmt.Println("3.- Asturias")
		fmt.Println("4.- Baleares")
		fmt.Println("5.- Canarias")
		fmt.Println("6.- Cantabria")
		fmt.Println("7.- Castilla y Leon")
		fmt.Println("8.- Castilla y la Mancha")
		fmt.Println("9.- Cataluña")
		fmt.Println("10.- Comunidad Valenciana")
		fmt.Println("11.- Extremadura")
		fmt.Println("12.- Galicia")
		fmt.Println("13.- Madrid")
		fmt.Println("14.- Murcia")
		fmt.Println("15.- Navarra")
		fmt.Println("16.- Pais Vasco")
		fmt.Println("17.- La Rioja")
		fmt.Println("18.- Ceuta")
		fmt.Println("19.- Melilla")
		ccaaSeleccionada, _ := leerEntero()

		if ccaaSeleccionada > 0 && ccaaSeleccionada < 20 {
			hipo.comunidadAutonoma = ccaaSeleccionada
		}
	}

	fmt.Println("¿La hipoteca incluye otros gastos mensuales? Incluye el importe total anual (0 en caso de no haber otros gastos añadidos)")
	hipo.gastosAnualesAdicionales, _ = leerFloat64()
}

func inicializarHipoteca(hipo *HipotecaConfig) {
	hipo.esObraNueva = false
	hipo.euriborCalculado = false
	hipo.esObraNueva = false
	hipo.esViviendaHabitual = false
	hipo.comunidadAutonoma = CCAA_MADRID
}

func flujoTipoFijo(hipo *HipotecaConfig) {
	hipo.tipoHipoteca = "f"
	fmt.Println("¿Cuantos años?")
	hipo.anosFijo, _ = leerEntero()
	hipo.anosTotal = hipo.anosFijo
}

func flujoTipoVariable(hipo *HipotecaConfig) {
	hipo.tipoHipoteca = "v"
	fmt.Println("¿Cuantos años?")
	hipo.anosVariable, _ = leerEntero()
	hipo.anosTotal = hipo.anosVariable
}

func flujoTipoMixto(hipo *HipotecaConfig) {
	hipo.tipoHipoteca = "m"

	fmt.Println("¿TIN parte fija? (Con punto decimal, ej 3.5)")
	hipo.TIN, _ = leerFloat64()

	fmt.Println("¿Cuantos años fijo?")
	hipo.anosFijo, _ = leerEntero()

	fmt.Println("¿TIN parte variable? (Con punto decimal, ej 3.5)")
	hipo.TINMixto, _ = leerFloat64()

	fmt.Println("¿Cuantos años variable?")
	hipo.anosVariable, _ = leerEntero()

	hipo.anosTotal = hipo.anosFijo + hipo.anosVariable
}

func calcularITPyAJD(CCAA int) (float64, float64, float64, float64) {
	switch CCAA {
	case 1:
		return 7.0, 6.0, 1.2, 1.0 //1.- Andalucía
	case 2:
		return 8.0, 8.0, 1.5, 1.5 //2.- Aragón
	case 3:
		return 8.0, 8.0, 1.2, 1.2 //3.- Asturias
	case 4:
		return 8.0, 4.0, 1.5, 1.2 //4.- Baleares
	case CCAA_CANARIAS:
		return 6.5, 5.0, 1.0, 0.4 //5.- Canarias
	case 6:
		return 10.0, 8.0, 2.0, 1.5 //6.- Cantabria
	case 7:
		return 8.0, 8.0, 1.5, 1.5 //7.- Castilla y Leon
	case 8:
		return 9.0, 6.0, 1.5, 0.75 //8.- Castilla y la Mancha
	case 9:
		return 10.0, 10.0, 2.0, 2.0 //9.- Cataluña
	case 10:
		return 10.0, 10.0, 2.0, 2.0 //10.- Comunidad Valenciana
	case 11:
		return 8.0, 7.0, 2.0, 1.0 //11.- Extremadura
	case 12:
		return 9.0, 7.0, 1.5, 1.0 //12.- Galicia
	case CCAA_MADRID:
		return 6.0, 6.0, 0.75, 0.75 //13.- Madrid
	case 14:
		return 8.0, 8.0, 1.5, 1.5 //14.- Murcia
	case 15:
		return 6.0, 5.0, 0.5, 0.5 //15.- Navarra
	case 16:
		return 7.0, 4.0, 0.5, 0.5 //16.- Pais Vasco
	case 17:
		return 7.0, 7.0, 1.0, 1.0 //17.- La Rioja
	case 18:
		return 6.0, 6.0, 0.5, 0.5 //18.- Ceuta
	case 19:
		return 6.0, 6.0, 0.5, 0.5 //19.- Melilla
	default:
		return 6.0, 6.0, 1.5, 1.5
	}
}

func leerString() string {
	input := bufio.NewScanner(os.Stdin)
	fmt.Print(">> ")

	if input.Scan() {
		return input.Text()
	}
	return ""
}

func leerEntero() (int, error) { //TODO -- Controlar errores
	input := bufio.NewScanner(os.Stdin)
	fmt.Print(">> ")

	if input.Scan() {
		return strconv.Atoi(input.Text())
	}
	return 0, nil
}

func leerFloat64() (float64, error) { //TODO -- Controlar errores
	input := bufio.NewScanner(os.Stdin)
	fmt.Print(">> ")

	if input.Scan() {
		return strconv.ParseFloat(input.Text(), 64)
	}
	return 0.0, nil
}
