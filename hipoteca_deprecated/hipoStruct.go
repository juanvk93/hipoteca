package hipoteca

type HipotecaConfig struct {
	//Datos hipoteca
	tipoHipoteca     string //Fija, Variable o Mixta
	comisionApertura float64
	euribor          float64
	euriborCalculado bool
	anosTotal        int
	anosFijo         int
	anosVariable     int
	TAE              float64 //Tasa Anual Equivalente
	TIN              float64 //Tipo Interes Nominal (interes simple)
	//TIE                float64 //Tipo de Interes Efectivo (interes compuesto del TIN)
	TINMixto           float64 //Tin de la parte variable en hipo mixta
	cantidadSolicitada float64

	//Datos adicionales
	datosAdicionales         bool
	valorTotalInmueble       float64
	esObraNueva              bool
	esViviendaHabitual       bool
	comunidadAutonoma        int
	gastosAnualesAdicionales float64
}

var CCAA_CANARIAS = 5
var CCAA_MADRID = 13

type HipoResultado struct {
	//Resultados hipoteca
	cuotaMensual          float64
	importeTotal          float64
	importeTotalIntereses float64
	porcentajeIntereses   float64 //Porcentaje de los intereses respecto a la cantidad solicitada
	gastosAdicionales     float64
	importeFinal          float64 //Cantidad solicitada + intereses + gastos adicionales
	porcentajeFinal       float64

	cuotaMensualMixtoFijo float64
	saldoRestante         float64
	//cuotaMensualMixtoFijo float64
	//cuotaMensualMixtoFijo float64

	//Resultados adicionales
	valorInmueble        float64
	impuestosTotales     float64
	porcentajeImpTotales float64
	datosAdicionales     bool
	esObraNueva          bool
	ITP                  float64 // Impuesto sobre Transmisiones Patrimoniales
	IVA                  float64 // Impuesto sobre el Valor Añadido
	AJD                  float64 // Actos Juridicos Documentados
	valorITP             float64
	valorIVA             float64
	valorAJD             float64
	valorGastosFijos     float64
	ahorro               float64

	//Otros datos
	tipoHipoteca       string
	anosFijo           int
	anosVariable       int
	anosTotal          int
	cantidadSolicitada float64
	comisionApertura   float64
	TIE                float64 //Tipo de Interes Efectivo
	TIEMensual         float64
}
