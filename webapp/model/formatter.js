sap.ui.define(["sap/ui/core/format/DateFormat",
	"sap/ui/core/CalendarType",
	"sap/ui/unified/library",
	"../utils/Utils"
], function (DateFormat, CalendarType, unifiedLibrary,Utils) {
	"use strict";
	
	var logedUser = sap.ui.getCore().getModel("CurrentUser").getData().user;
	
	var that;

	return {
		setContext: function(oContext){
			that = oContext;
		},

		/**** TRATAMIENTO DE FECHAS ****/
		dateToString: function (sDate, sFormat) {
			var oDate;
			// si sFormat no viene informado se establece el formato por defecto
			var formato = sFormat ? sFormat : "yyyyMMddHHmmss";
			if (sDate) {
				oDate = DateFormat.getDateTimeInstance({
					pattern: formato
				}).format(sDate);
			}
			return oDate;
		},

		dateSAPtoString: function (sDate) {
			var sRet = "";

			if (sDate !== null && sDate !== undefined && sDate !== "" && sDate !== "00000000") {
				//Formamos fecha a partir del formato SAP: AAAAMMDD --> dd/mm/aaaa
				sRet = sDate.substr(6, 2) + "/" + sDate.substr(4, 2) + "/" + sDate.substr(0, 4);
			}

			return sRet;
		},

		timeSAPtoString: function (sTime) {
			var sRet = "";

			if (sTime !== null && sTime !== undefined && sTime !== "") {
				//Formamos hora a partir del formato SAP: HHMMSS --> hh:mm:ss
				sRet = sTime.substr(0, 2) + ":" + sTime.substr(2, 2) + ":" + sTime.substr(4, 2);
			}

			return (sRet);
		},
		
		newDateAndTimeFormatToSAP: function(type){
			var now = new Date();
			var year = now.getFullYear();
			var month = (now.getMonth() + 1).toString().padStart(2, '0');
			var day = now.getDate().toString().padStart(2, '0');
			var hours = now.getHours().toString().padStart(2, '0');
			var minutes = now.getMinutes().toString().padStart(2, '0');
			var seconds = now.getSeconds().toString().padStart(2, '0');
			var date;
			switch(type){
				case "time":
					var sTimeZone = sap.ui.core.format.DateFormat.getDateTimeInstance({pattern: "yyyy/MM/dd HH:mm:ss"}).oLocale.sZone;
					if(sTimeZone === undefined || sTimeZone === ""){
						date  = "PT" + hours + 'H' + minutes+ 'M' + seconds  + 'S';	
					} else{
						date  = sTimeZone + hours + 'H' + minutes+ 'M' + seconds  + 'S';		
					}
					break;
				case "date":
					date  = year + '-' + month + '-' + day+ 'T' + hours  + ':' + minutes + ':' + seconds;
					break;
				default:
					break;
			}
			return date;
		},
		
		dateAndTimeFormatToDisplay: function(data, type){
			var value = "";
			if(data !== undefined && data !== "" && data !== null){
				var splitData = data.toString().split(" ");
				switch(type){
					case "time":
						// if(splitData[4] === undefined){
						// 	var hour = data.toString().split("H")[0].substr(-2);
						// 	var min = data.toString().split("H")[1].split("M")[0];
						// 	var sec = data.toString().split("H")[1].split("M")[0].split("S")[0];
						// 	value = hour + ":" + min + ":" + sec;
						// }
						if(data.ms !== undefined && splitData[4] === undefined){
							var seconds = Math.floor((data.ms / 1000) % 60),
						    minutes = Math.floor((data.ms / (1000 * 60)) % 60),
						    hours = Math.floor((data.ms / (1000 * 60 * 60)) % 24);
						
							hours = (hours < 10) ? "0" + hours : hours;
							minutes = (minutes < 10) ? "0" + minutes : minutes;
							seconds = (seconds < 10) ? "0" + seconds : seconds;	
							value = hours + ":" + minutes + ":" + seconds;
						}else{
							value = splitData[4];	
						}
						break;
					case "date":
						// if(splitData[2] !== undefined && splitData[1] !== undefined && splitData[3] !== undefined){
							var monthDictionary = {
								"Jan": "01",
								"Feb": "02",
								"Mar": "03",
								"Apr": "04",
								"May": "05",
								"Jun": "06",
								"Jul": "07",
								"Ago": "08",
								"Sep": "09",
								"Oct": "10",
								"Nov": "11",
								"Dec": "12"
							};
							
							value = splitData[2] + "/" + monthDictionary[splitData[1]] + "/" + splitData[3];
						// } else{
						// 	var date = new Date(data.toString().split("(")[1].split(")")[0]);
						// 	var year = date.getFullYear();
						// 	var month = (date.getMonth() + 1).toString().padStart(2, '0');
						// 	var day = date.getDate().toString().padStart(2, '0');
						// 	value = day + '/' + month + '/' + year;
						// }
						break;
					default:
						break;
				}
			}
			return value;
		},

		dateToDateSAP: function (date) {
			var sRet = "";

			if (date !== null && date !== undefined) {
				//Formamos fecha a partir del formato JS y lo transformamos en fecha SAP: AAAAMMDD
				var sYear = date.getFullYear().toString();
				var sMounth = (date.getMonth() + 1).toString();
				if (sMounth.length === 1) {
					sMounth = "0" + sMounth;
				}
				var sDay = date.getDate().toString();
				if (sDay.length === 1) {
					sDay = "0" + sDay;
				}

				sRet = sYear + sMounth + sDay;
			}
			return (sRet);
		},

		timeToTimeSAP: function (time) {
			var sRet = "";

			if (time !== null && time !== undefined) {
				//Formamos fecha a partir del formato JS y lo transformamos en fecha SAP: AAAAMMDD
				var sHour = time.getHours().toString();

				if (sHour.length === 1) {
					sHour = "0" + sHour;
				}

				var sMinutes = time.getMinutes().toString();
				if (sMinutes.length === 1) {
					sMinutes = "0" + sMinutes;
				}

				var sSeconds = time.getSeconds().toString();
				if (sSeconds.length === 1) {
					sSeconds = "0" + sSeconds;
				}

				sRet = sHour + sMinutes + sSeconds;
			}
			return (sRet);
		},

		/**
		 * Funcion que devuelve en formato dd/MM/YYYY una fecha desde formato js
		 **/
		dateToText: function (date) {
			if (date != undefined) {
				var day = date.getDate()
				if (day.toString().length === 1){
					day = 0 + day.toString();
				}
				var month = date.getMonth() + 1
				var year = date.getFullYear()

				if (month < 10) {
					return (`${day}/0${month}/${year}`);
				} else {
					return (`${day}/${month}/${year}`);
				}
			} else {
				return ("");
			}
		},

		/**
		 * Funcion que devuelve en formato hh:mm una hora desde formato js
		 **/
		timeToText: function (time) {
			if (time != undefined) {
				var sTime = time.toLocaleTimeString();
				return (sTime.substr(0, 5));
			} else {
				return "";
			}
		},

		/**
		 * A partir de dos campos con formato SAP (fecha por un lado y hora por otro), lo tranformamos a un objeto date de js
		 **/
		dateTimeSAPToObjectDate: function (sDateSAP, sTimeSAP) {
			if (sDateSAP != undefined && sTimeSAP != undefined) {
				var calcDate = new Date();
				//Seteamos fecha 
				var sYear = sDateSAP.substring(0, 4);
				var sMouth = sDateSAP.substring(4, 6);
				var sDate = sDateSAP.substring(6, 8);
				calcDate.setDate(sDate);
				calcDate.setMonth(parseInt(sMouth) - 1);
				calcDate.setFullYear(sYear);
				//Seteamos hora
				var sHours = sTimeSAP.substring(0, 2);
				var sMin = sTimeSAP.substring(2, 4);
				var sSec = sTimeSAP.substring(4, 6);
				calcDate.setHours(sHours);
				calcDate.setMinutes(sMin)
				calcDate.setSeconds(sSec);
				return (calcDate);
			}
		},

		/**TRATAMIENTO DE NUMEROS**/
		/**
		 * Funcion para agregar ceros a la izquierda. El resultado sera un string con longitud al numerico pasado como paremtro en la funcion
		 * @sValue: valor al que se agregaran
		 * @length: longitud final del string
		 **/
		addZeros: function (sValue, length) {
			var newValue = sValue;
			for (var i = sValue.length; i <= length; i++) {
				newValue = "0" + newValue;
			}
			return (newValue);
		},

		/**** ALERT DETAIL ****/
		editionMode: function (sMode) {
			if (sMode === "display")
				return false;
			else if (sMode === "edition" || sMode === "new")
				return true;
		},

		showEditButton: function (sMode) {
			if (sMode === "display")
				return true;
			else if (sMode === "edition")
				return false;
		},

		/**  ALERT CREATION  */
		showCreationStop: function (sAlertType) {
			if (sAlertType === "R1")
				return true;
			else
				return false;
		},

		/**  ALERT LIST  */
		formatAlertStatusRow: function (job,Qmnam) {
			//Recogemos las ubicaciones del usuario
			var aLocation = sap.ui.getCore().getModel("CurrentUser").getData().workspace;
			var rol = sap.ui.getCore().getModel("CurrentUser").getData().jobfunction;
			var aResults = [];
			//FJGS si el rol es SP o TP y ha creado el aviso se le marca como naranja
			if( (rol === "SP" || rol === "TP") && aLocation.filter(function(o){return o === Qmnam;}).length>0 ){
				return "Warning";
			}
			if (job == undefined || job === "00000000") {
				//Ubicación en blanco
				return "None";
			} else {
				//Verificamos si la la ubicacion pertenece a las del usuario
				var aResults = aLocation.filter(element => {
					return element === job;
				});
				if (aResults.length > 0) {
					//Coinciden las localizaciones
					return "Warning";
				} else {
					//No coinciden las localizaciones
					return "Indication01";
				}
			}
		},

		/**
		 * TODO: se puede borrar, el backend ya devuelve un true/false (booleano)
		 **/
		formatStopIcon: function (sStop) {
			if (sStop === "")
				return false;
			else if (sStop === "X")
				return true;
		},

		/**  ORDER LIST  */
		//@todo: borrar funcion, se calcula en el controlador
		formatOrderStatusRow: function (job, notified) {
			// if (job === "" && notified === "")
			// 	return "None";
			// else if (job !== "" && notified === "Yes")
			// 	return "Success";
			// else if (job !== logedUser)
			// 	return "Indication01";
			// else if (job === logedUser)
			// 	return "Warning";
		},

		/**  ORDER DETAIL - Header  */

		showOrderDetailNavToAlert: function (sAlertNum) {
			if (sAlertNum !== "" && sAlertNum !== null && sAlertNum !== undefined)
				return true;
			else
				return false;
		},

		/**  ORDER DETAIL - Operations  */ // ST creo que la siguiente función no se usa
		formatOperationStatusRow: function (job, started) { 
			// if (job === "" || (job !== logedUser && job !== "IBMANT01"))
			if (job === "" || (job !== logedUser && job !== "IBMANT01") 
							|| (job !== logedUser && job !== "IB07MANT") 
							|| (job !== logedUser && job !== "EB11MANT")
							|| (job !== logedUser && job !== "IAJUST")
							|| (job !== logedUser && job !== "IACOCH")
							|| (job !== logedUser && job !== "IB11MANT")
							|| (job !== logedUser && job !== "IBADMON")
							|| (job !== logedUser && job !== "IBMANELE")
							|| (job !== logedUser && job !== "IBMANMEC")
							|| (job !== logedUser && job !== "IBPREVEN")
							|| (job !== logedUser && job !== "IBMANTEN")
							|| (job !== logedUser && job !== "IBPREVEN")
							|| (job !== logedUser && job !== "IBADMON")
							|| (job !== logedUser && job !== "IBENVASA")
							|| (job !== logedUser && job !== "IBFABRIC")
							|| (job !== logedUser && job !== "IBINSTAL"))
				return "Indication01";
			// else if (job !== logedUser && job === "IBMANT01")
			else if (job !== logedUser && (job === "IBMANT01" || job === "IB07MANT" || job === "EB11MANT" || job === "IAJUST" || job === "IACOCH" || job === "IB11MANT"))
				return "None"; //IBMANT01
			else if (job === logedUser && started === "yes")
				return "Success";
			else if (job === logedUser)
				return "Warning";
		},

		showOperationButtons: function (modeOperationButtons) {
			if (modeOperationButtons === "btnAssign")
				return true;
			else
				return false;
		},

		/**  ORDER DETAIL - Notifications  */
		formatNotificationStatusRow: function (job, endDate) {
			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			var workSpaceUser = sap.ui.getCore().getModel("CurrentUser").getData().workspace[0];
			
			//if (job === logedUser && endDate === "")
			if (job === workSpaceUser && endDate === "")	
				return "Success";
			//else if (job === logedUser && endDate !== "")
			else if (job === workSpaceUser && endDate !== "")
				return "Warning";
			else if (job === "")
				return "None";
			//else if (job !== logedUser)
			else if (job !== workSpaceUser)
				return "Indication01";
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
		},

		/**  CALENDAR - Appointment type  */
		typeOrder: function (typeOrder, openOrder) {
			var CalendarDayType = unifiedLibrary.CalendarDayType;
			
			if (openOrder !== undefined)
				return CalendarDayType.Type08; //verde
			else if ("PM05, PM07, PM09, PM11, PM24".indexOf(typeOrder) !== -1)
				return CalendarDayType.Type06; //azul
			else if ("PM02, PM10".indexOf(typeOrder) !== -1)
				return CalendarDayType.Type03; //rojo
			else if ("PM03, PM06, PM08".indexOf(typeOrder) !== -1)
				return CalendarDayType.Type02; //naranja
			else if ("PM04 Y PM12".indexOf(typeOrder) !== -1)
				return CalendarDayType.Type05; //purpura
		},

		workerShift: function (shift) { //TODO hardcode de los turnos
			if (shift === "mañana")
				return [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 0, 1, 2, 3, 4, 5];
			else if (shift === "tarde")
				return [22, 23, 24, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
			else if (shift === "noche")
				return [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
		},

		showAppointEdition: function (bAppointEdition, sStatus) {
			if (bAppointEdition && ((sStatus.includes("ABIE") || sStatus.includes("LIB")) && (!sStatus.includes("NOTP") && !sStatus.includes("NOTI") && !sStatus.includes("CETE") && !sStatus.includes("CTEC")))) {
				return true;
			} else {
				return false;
			}
		},

		showAppointSave: function (bAppointEdition, sStatus) {
			if (bAppointEdition && sStatus === "ABIE") {
				return false;
			} else {
				return true;
			}
		},

		showStopIcon: function (typeOrder) {
			if (typeOrder === "PM10")
				return "sap-icon://warning";
			else
				return "";
		},

		/****** MOVIMIENTO DE MERCANCIA *****/
		/**
		 * Funcion para darle formato al valor numerico pasado como paramtro
		 **/
		formatNumberValue: function (nValue) {
			//Si los datos de la picklist estan mal (el fichero de carga viene con campos en blanco)
			if (nValue == undefined || nValue === "")
				nValue = "0";

			var oNumberFormat = sap.ui.core.format.NumberFormat.getFloatInstance({
				maxFractionDigits: 3,
				minFractionDigits: 3,
				groupingEnabled: true,
				groupingSeparator: ".",
				decimalSeparator: ","
			});
			var sConverted = oNumberFormat.format(nValue);
			return (sConverted);
		},
		
		/*
		*Si se ha consumido, no se muestra el ID
		*/
		formatSolPed: function(idSolPed, vConsumido, postP){
			//if(parseInt(vConsumido) !== 0 ){
			if(postP === "L" ){
				return "";
			}
			return idSolPed;
		},

		/**
		 * Damos formato a las cantidades en funcion del tipo de unidad del valor
		 **/
		formatCantValue: function (sValue, sUnit) {
			//Si los datos de la picklist estan mal (el fichero de carga viene con campos en blanco)
			if (sValue == undefined || sValue === "")
				sValue = "0";

			//En funcion del tipo de unidad se configura el objeto de number format de una manera u otra
			var nMaxFraction, nMinFraction, grouping, sGrouping, sDecimal;
			switch (sUnit) {
			case "UN":
				//Unidades (enteras)
				nMaxFraction = 0;
				nMinFraction = 0;
				grouping = false;
				sGrouping = "";
				sDecimal = "";
				break;
			default:
				//Resto de casos los consideramos cantidades de moneda
				nMaxFraction = 3;
				nMinFraction = 3;
				grouping = true;
				sGrouping = ".";
				sDecimal = ",";
				break;
			}

			var oNumberFormat = sap.ui.core.format.NumberFormat.getFloatInstance({
				maxFractionDigits: nMaxFraction,
				minFractionDigits: nMinFraction,
				groupingEnabled: grouping,
				groupingSeparator: sGrouping,
				decimalSeparator: sDecimal
			});
			var sConverted = oNumberFormat.format(sValue);
			return (sConverted);
		},

		formatCantSAP: function (sValue) {
			var sConverted
			if (sValue != undefined || sValue !== "") {
				var oNumberFormat = sap.ui.core.format.NumberFormat.getFloatInstance({
					maxFractionDigits: 3,
					minFractionDigits: 3,
					groupingEnabled: true,
					groupingSeparator: "",
					decimalSeparator: "."
				});
				sConverted = oNumberFormat.format(sValue);
			}else{
				sConverted = "0.0";
			}
			
			return sConverted;
		},

		/**** LABELS  ***/

		showNumOrderMovement: function (sMoveClass) {
			if (sMoveClass === "101") {
				return true;
			} else {
				return false;
			}
		},

		showDocMatMovement: function (sMoveClass) {
			if (sMoveClass === "122" || sMoveClass === "102" || sMoveClass === "123" || sMoveClass === "202" || sMoveClass === "262" ||
				sMoveClass === "562") {
				return true;
			} else {
				return false;
			}
		},

		showCeCoMovement: function (sMoveClass) {
			if (sMoveClass === "201") {
				return true;
			} else {
				return false;
			}
		},

		showOrderMovement: function (sMoveClass) {
			if (sMoveClass === "261") {
				return true;
			} else {
				return false;
			}
		},

		showLblMaterialVoucher: function (sMoveClass) {
			if (sMoveClass === "201" || sMoveClass === "202" || sMoveClass === "261" || sMoveClass === "262" || sMoveClass === "561" || sMoveClass === "562") {
				return true;
			} else {
				return false;
			}
		},
		
		enableLblMaterialVoucher: function (sMoveClass) {
			if (sMoveClass === "202" || sMoveClass === "262" || sMoveClass === "562") {
				return false;
			} else {
				return true;
			}
		},

		showLblNoteCard: function (sMoveClass) {
			if (sMoveClass === "201" || sMoveClass === "202" || sMoveClass === "261" || sMoveClass === "262" || sMoveClass === "561" || sMoveClass === "562") {
				return false;
			} else {
				return true;
			}
		},

		showLblSupplier: function (sMoveClass) {
			if (sMoveClass === "201" || sMoveClass === "202" || sMoveClass === "261" || sMoveClass === "262" || sMoveClass === "561" || sMoveClass === "562") {
				return false;
			} else {
				return true;
			}
		},

		showLblDocMat: function (sMoveClass) {
			if (sMoveClass === "102" || sMoveClass === "123" || sMoveClass === "202" || //sMoveClass === "262" ||
				sMoveClass === "562") {
				return true;
			} else {
				return false;
			}
		},

		showLblRequestNum: function (sMoveClass) {
			if (sMoveClass === "102" || sMoveClass === "122" || sMoveClass === "123" || sMoveClass === "201" || sMoveClass === "202" || sMoveClass === "262" ||
				sMoveClass === "261" || sMoveClass === "561" || sMoveClass === "562") {
				return false;
			} else {
				return true;
			}
		},
		
		showComboReasonForCancel: function (sMoveClass) {
			if (sMoveClass === "122" ) {
				return true;
			} else {
				return false;
			}
		},
		
		enabledDeliveryNoteWaybill: function (sMoveClass){
			if (sMoveClass === "102" || sMoveClass === "123") {
				return false;
			} else {
				return true;
			}	
		},

		//** containers
		showContainer1: function (sMoveClass) {
			if (sMoveClass === "201" || sMoveClass === "261" || sMoveClass === "561") {
				return false;
			} else {
				return true;
			}
		},

		//** columnas tabla

		showColLine: function (sMoveClass) {
			if (sMoveClass === "122" || sMoveClass === "102" || sMoveClass === "123" || sMoveClass === "202" 
				|| sMoveClass === "262" || sMoveClass === "562") {
				return true;
			} else {
				return false;
			}
		},
		
		showColLineRequest: function (sMoveClass) {
			if (sMoveClass === "101") {
				return true;
			} else {
				return false;
			}
		},
		
		showColLineOrder: function (sMoveClass) {
			if (sMoveClass === "261") {
				return true;
			} else {
				return false;
			}
		},
		
		showColRequestedAmountUnit: function (sMoveClass) {
			if (sMoveClass === "261") {
				return true;
			} else {
				return false;
			}
		},

		showColQuantityUnitMaterial: function (sMoveClass) {
			if (sMoveClass === "201" || sMoveClass === "261") {
				return false;
			} else {
				return true;
			}
		},

		showColEntryQuantityUnit: function (sMoveClass) {
			if (sMoveClass === "201" || sMoveClass === "202" || sMoveClass === "261" || sMoveClass === "262" || sMoveClass === "562") {
				return false;
			} else {
				return true;
			}
		},
		
		showColEntryPrice: function (sMoveClass) {
			if (sMoveClass === "561") {
				return true;
			} else {
				return false;
			}
		},
		
		enabledColEntryQuantityUnit: function (sMoveClass) {
			//No se pueden editar las cantidades a devolver en caso de anuluación
			if (sMoveClass === "102" || sMoveClass === "123" || sMoveClass === "202" || sMoveClass === "262" || sMoveClass === "562") {
				return false;
			} else {
				return true;
			}
		},

		showColExitQuantityUnit: function (sMoveClass) {
			if (sMoveClass === "201" || sMoveClass === "261") {
				return true;
			} else {
				return false;
			}
		},

		showColWorkOrden: function (sMoveClass) {
			if (sMoveClass === "262") {
				return true;
			} else {
				return false;
			}
		},
		
		showColCenterDocMat: function (sMoveClass) {
			if (sMoveClass === "122" || sMoveClass === "102" || sMoveClass === "123" || sMoveClass === "202" 
				|| sMoveClass === "262" || sMoveClass === "562") {
				return true;
			} else {
				return false;
			}
		},
		
		showColCenterOrderRequest: function (sMoveClass) {
			if (sMoveClass === "122" || sMoveClass === "102" || sMoveClass === "123" || sMoveClass === "202" 
				|| sMoveClass === "262" || sMoveClass === "562") {
				return false;
			} else {
				return true;
			}
		},

		showColCeco: function (sMoveClass) {
			if (sMoveClass === "201" || sMoveClass === "202") {
				return true;
			} else {
				return false;
			}
		},

		showColArticleGroup: function (sMoveClass) {
			if (sMoveClass === "201" || sMoveClass === "202" || sMoveClass === "261" || sMoveClass === "262") {
				return false;
			} else {
				return true;
			}
		},

		showColMakerMatNum: function (sMoveClass) {
			if (sMoveClass === "122" || sMoveClass === "202" || sMoveClass === "262" || sMoveClass === "562") {
				return true;
			} else {
				return false;
			}
		},

		showColOrder: function (sMoveClass) {
			if (sMoveClass === "261") {
				return true;
			} else {
				return false;
			}
		},

		showColImport: function (sMoveClass) {
			if (sMoveClass === "562") {
				//FJGS Comentado con Felipe el 16-09 para quitarlo
				return false; //true
			} else {
				return false;
			}
		},

		showLabelPrintTable: function (sMoveClass) {
			if (sMoveClass === "101" || sMoveClass === "561") {
				return true;
			} else {
				return false;
			}
		},

		showLabelPrintText: function (sMoveClass) {
			if (sMoveClass === "101" || sMoveClass === "561") {
				return false;
			} else {
				return true;
			}
		},

		showReviewSelectedMovements: function (sMoveClass) {
			if (sMoveClass === "261") {
				return false;
			} else {
				return true;
			}
		},
		
		showAddMaterialButton: function (sMoveClass) {
			if (sMoveClass === "201" || sMoveClass === "561") {// || sMoveClass === "261"
				return true;
			} else {
				return false;
			}
		},

		/*** INVENTORY DETAIL ***/
		setValueStateQuantityCount: function (countQuantity) {
			if (parseFloat(countQuantity) !== 0) {
				return "Success"; //sap.ui.core.ValueState.Success;
			} else {
				return "None"; //sap.ui.core.ValueState.None;
			}
		},
		
		setValueCountZero: function(sXnull){
			return sXnull !== "" ? true : false;
		},
		
		/*** GRAPHIC MANAGEMENT ***/
		giveObjectDate: function (iDate, iTime) {
			var sDate = iDate.toString(), sTime = iTime.toString();
			return new Date(sDate.substring(0, 4), parseInt(sDate.substring(4, 6)) -1,  sDate.substring(6,8),  sTime.substring(0, 2), sTime.substring(2, 4),  sTime.substring(4,6));
		},
		
		giveObjectEndDate: function (iDate, iTime, iStarDate, iStartTime) {
			if(iDate !== "00000000"){
				var sDate = iDate.toString(), sTime = iTime.toString();
				return new Date(sDate.substring(0, 4), parseInt(sDate.substring(4, 6)) -1,  sDate.substring(6,8),  sTime.substring(0, 2), sTime.substring(2, 4),  sTime.substring(4,6));
			}else{
				var sDate = iStarDate.toString(), sTime = iStartTime.toString();
				return new Date(sDate.substring(0, 4), parseInt(sDate.substring(4, 6)) -1,  sDate.substring(6,8),  sTime.substring(0, 2), parseInt(sTime.substring(2, 4)) + 30,  sTime.substring(4,6));
			}
		},
		
		giveObjectEmptyEndDate: function (iDate, iTime) {
			if(iDate === "00000000"){
				return null;
			}else{
				var sDate = iDate.toString(), sTime = iTime.toString();
				return new Date(sDate.substring(0, 4), parseInt(sDate.substring(4, 6)) -1,  sDate.substring(6,8),  sTime.substring(0, 2), sTime.substring(2, 4),  sTime.substring(4,6));
			}
		},
		
		showShiftDescription: function (workshift) {
			var aWorkShift = sap.ui.getCore().getModel("TU").getData();
			for(var i in aWorkShift){
				if(aWorkShift[i].EXT_CODE === workshift)
					return aWorkShift[i].DESCRIPTION;
			}
			return Utils.geti18n(that, "Unknown");
		},
		
		//Alert
		assignedTec: function(assignedTec){
			if(assignedTec === "00000000")
				return "";
			else
				return assignedTec;
		},
		iconTablaAvisos: function( tipoAviso, estadoP1){
			if (tipoAviso == "R1") { 
				return "sap-icon://warning"}
			else if (tipoAviso == "P1"&& estadoP1 === "E0013") {
				return "sap-icon://add-document"}
			else {
				return; }
				
		},
		visibleTablaAvisos: function( tipoAviso, visibleR1){
			if (tipoAviso == "R1") { return visibleR1}
			else if (tipoAviso == "P1") {return true}
			else { return false}
		},
		setMsaus: function(msaus,auart){
			if(auart === "PM10"){
				return msaus;
			}else{
				return false;
			}
		},
		
		// nttData ACR - CFES00004094 - INICIO: Funcionalidad para 
		// Función para añadir key/value para el dato Asignación en las tarjetas amarillas
		formatAssignationLbl: function (sAssignationType) {
			if (sAssignationType === "M" || sAssignationType === "P") {
				return this.getView().getModel("ASGN").getData().filter(e => e.EXT_CODE === sAssignationType)[0].DESCRIPTION;
			}
			else if(sAssignationType === "N"){
				return this.getView().getModel("ASGN").getData().filter(e => e.EXT_CODE === 'N')[0].DESCRIPTION;
			} 
		}
		// nttData ACR - CFES00004094 - FIN
	};
});