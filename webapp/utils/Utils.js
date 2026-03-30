sap.ui.define([
	"sap/ui/core/routing/History",
	"sap/ui/core/format/DateFormat",
	"sap/ui/model/json/JSONModel",
	"sap/tnt/ToolHeader",
	"sap/m/MessageToast",
	"sap/m/MessageBox",
	"sap/ui/model/Filter",
	"sap/ui/model/FilterOperator",
	"../utils/HanaConnections"
], function (History, DateFormat, JSONModel, ToolHeader, MessageToast, MessageBox, Filter, FilterOperator, HanaConnections) {
	var oContext;
	var fnCallback;
	function geti18n(that, sText, aVariables) {
		if (aVariables)
			return that.getOwnerComponent().getModel("i18n").getResourceBundle().getText(sText, aVariables);
		else
			return that.getOwnerComponent().getModel("i18n").getResourceBundle().getText(sText);
	}

	function setClock(that) {
		window.setInterval(function () {
			var date2 = new Date();
			var textDate = DateFormat.getDateTimeInstance({
				pattern: "HH:mm:ss"
			}).format(date2);
			var oModelAlerts = new JSONModel({
				"clock": textDate
			});
			that.getView().setModel(oModelAlerts, "Clock");
		}, 1000);
	}
	
	function materialZeroCheck(oEvent){
		var oSource = oEvent.getSource();
		var value = oSource.getValue();
		try{
			if (value != "" && (!isNaN(parseFloat(value)) && isFinite(value)))
				oSource.setValue(parseInt(value)+"");
		}catch(e){
			oSource.setValue("");
		}
		
	}

	/**
	 * Funcion para desloguearse de la aplicacion
	 * @that: contexto de la vista
	 * @oRouter: Routing de la vista instaciado
	 **/
	 
	 function cleanModel (that, oRouter){
	 	sap.ui.getCore().setModel(null, "CurrentUser");
		sap.ui.getCore().setModel(null, "Alerts");
		oRouter.navTo("Login");
		//FJGS limpio todas las picklist con lista hardcodeada
		var models = ["ROL","Location","EA","TF","TA","Equipment","EO","CO","Workcenter","TU","MDEV","CLMV","TACC","AllLocation"];
		for(var i in models){
			sap.ui.getCore().setModel(null, models[i]);
		}
	 	
	 }	
	 
	 function messagelogOut(mensaje, orden, that, oRouter, Control){
	 	MessageBox.confirm(Control.geti18n(that,mensaje, orden), {
				onClose: function (oAction) {
					if (oAction === "OK") {
						//Limpiamos modelo del current user
						sap.ui.getCore().setModel(null, "CurrentUser");
						sap.ui.getCore().setModel(null, "Alerts");
						oRouter.navTo("Login");
						//FJGS limpio todas las picklist con lista hardcodeada
						var models = ["ROL","Location","EA","TF","TA","Equipment","EO","CO","Workcenter","TU","MDEV","CLMV","TACC","AllLocation"];
						for(var i in models){
							sap.ui.getCore().setModel(null, models[i]);
						}
						
						//FJGS fuerzo refresco para quitarme problemas
						that.getOwnerComponent().refreshTimeOut("REMOVEPREVENT");
						location.reload();
					} 
				}
			});
	 }
	 
	 function logOut(that, oRouter) {
	 	
	 	var Control = this;
		var oCore = sap.ui.getCore();
			/*Funcion success de la llamada*/
		var fnSuccess = function(oData){
			//console.log("hay ", oData.results.length);
			let mensaje =  oData.results.length == 0 ? 'msgConfirmLogOut' : 'msgConfirmLogOutOrdens';
			let orden = oData.results.length == 0 ? '' : [oData.results[0].AUFNR];
			Control.messagelogOut(mensaje, orden, that, oRouter,Control);
		};
		
		/*Funcion error de la llamda*/
		var fnError = function(error){
			//oBusy.close();
			var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
			console.log(sDetailMessage ) 	//Error
		};
		
		var aFilterUser = [];
		if (sap.ui.getCore().getModel("CurrentUser").getData().workspace[0]) {
			aFilterUser.push(new Filter("ARBID", FilterOperator.EQ, sap.ui.getCore().getModel("CurrentUser").getData().workspace[0]));
			HanaConnections.readTable("/OrderNotification", fnSuccess, fnError, aFilterUser, "", "");
		}else{
			let mensaje = "msgConfirmLogOut";
			let orden = "";
			this.messagelogOut(mensaje, orden, that, oRouter,Control);
		}
	
	}


	/**
	 * Funcion para formar el array admitido por el post a SAP a partir del contenido de un
	 * textArea
	 * @sLongText: contenido del text area del que hay que formar el array
	 * @return: array formado 
	 **/
	function formLongText(sLongText) {
		var aText = [];
		var aReturn = [];
		var sAutor = sap.ui.getCore().getModel("CurrentUser").getData().user;
		if (sLongText.length === 0) {
			//No hay texto introducido, devolvemos array vacio
			return (aReturn);
		}

		//Partimos el contenido del area de texto por saltos de linea
		if (sLongText.search("\n")) {
			aText = sLongText.split("\n");
		} else {
			aText.push(sLongText);
		}

		//Recorremos el array
		for (var i in aText) {
			//A partir de cada fila del array formaremos linea de 132 caracteres como máximo
			if (aText[i].length > 132) {
				//El texto resultante supera 132 caracteres creamos fila con continacion de linea FormatCol = "="
				var rows = Math.floor(aText[i].length / 132) + 1;
				for (var g = 0; g < rows; g++) {
					aReturn.push({
						"Objectid": sAutor,
						"FormatCol": "=",
						"Linekey": "",
						"TextLine": aText[i].substring(g * 132, (g + 1) * 132)
					});
				}
			} else {
				//El texto resultante no llega 132 caracteres creamos fila con salto de linea FormatCol = "*"
				aReturn.push({
					"Objectid": sAutor,
					"FormatCol": "*",
					"Linekey": "",
					"TextLine": aText[i]
				});
			}
		}
		return (aReturn);
	}

	/**
	 * Funcion para recuperar el lenguaje del core establecido por defecto y devolver su analogo en valor del
	 * campo de tabla LANGU
	 **/
	function getDefaultLanguaje() {
		var sLangu = sap.ui.getCore().getConfiguration().getLanguage();
		/*ESPAÑOL*/
		if (sLangu.includes("ES"))
			return ("ES");
		/*Si no se encuntra el idioma devolvemos español por defecto*/
		return ("ES");
	}

	/**
	 * Funcion para recuperar las picklists según la tabla
	 **/
	function checkAndLoadPicklists(aNeededPicklists, that) {
		var utils = this;
		var oCore = sap.ui.getCore();
		var oView = that.getView();
		var oDataUser = oCore.getModel("CurrentUser").getData();

		for (var i in aNeededPicklists) {
			var sName = aNeededPicklists[i].code;

			if (oCore.getModel(sName) !== undefined) {
				//Picklist ya carga y seteada en el core
				oView.setModel(oCore.getModel(sName), sName);
			} else {
				utils.getPicklistFromHana(sName, aNeededPicklists[i].table, that);
			}
		}
	}

	/**
	 * Funcion para verificar que los datos introducidos en el input son exclusivamente numericos
	 * @param objeto instanciado del input
	 * @param valor que queremos verificar asociado al input
	 * @return (no return)
	 */
	function checkNumber(oInput, value) {
		var signos = /^[0-9]*$/;
		var found = value.match(signos);

		//Validamos si el campo contiene signos no permitidos
		if (!(found) || (value == "")) {
			oInput.setValueState(sap.ui.core.ValueState.Error);
		} else {
			oInput.setValueState(sap.ui.core.ValueState.None);
		}

	}

	function getPicklistFromHana(sName, sTable, that) {
		var utils = this;
		var oCore = sap.ui.getCore();
		var oView = that.getView();
		var oDataUser = oCore.getModel("CurrentUser").getData();

		var fnSuccess = function (oData) {
			//Setamos los datos en la vista en el core
			if (sTable === "Picklists" && Number.isInteger(parseInt(oData.results[0].EXT_CODE))) {
				oData.results.sort(function (a, b) {
					return parseInt(a.EXT_CODE) - parseInt(b.EXT_CODE);
				});
			} else if (sTable === "Workcenter"){
				var myWorkcenters = sap.ui.getCore().getModel("CurrentUser").getData().workspacegroup;
				if(myWorkcenters.includes(",")){
					myWorkcenters = myWorkcenters.split(",");
				}else{
					myWorkcenters = [myWorkcenters];
				}
				oData.results = oData.results.filter(function(ob){
					var exists = false;
					for(var n = 0;n<myWorkcenters.length;n++){
						if (ob.GROUP.includes(myWorkcenters[n])){
							exists = true;
							break;
						}
					}
					return exists; 
				});
			}
			var oModel = new JSONModel(oData.results);
			oModel.setSizeLimit(oData.results.length);
			oView.setModel(oModel, sName);
			oCore.setModel(oModel, sName);
		};

		var fnError = function (data) {
			MessageBox.error(utils.geti18n(that, 'msgErrorGetPicklist'));
		};

		//Filtros de planta
		var aFilters = [(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant))];

		//Filtro especifico de la tabla de picklist y para el idioma
		if (sTable === "Picklists") {
			aFilters.push((new Filter("PICKLIST_TYPE", FilterOperator.EQ, sName)));
			aFilters.push(new Filter("LANGU", FilterOperator.EQ, oDataUser.language));
		}
		//Filtro especifico de la tabla de Puestos de trabajo
		if (sTable === "Workcenter") {
			//FJGS 19/01/2021 si el usuario tiene varios grupos, busco por todos
			/*if(oDataUser.workspacegroup.includes(",")){
				var groups = oDataUser.workspacegroup.split(",");
				var aFilterGroupOr = [];
	            groups.forEach(function (group) {
	                aFilterGroupOr.push(new sap.ui.model.Filter("GROUP", sap.ui.model.FilterOperator.EQ, group));
	            });
	            var oFilterGroupOr = new sap.ui.model.Filter({
	                filters: aFilterGroupOr,
	                and: false
	            });
	            aFilters.push(oFilterGroupOr);
			}else{
				aFilters.push((new Filter("GROUP", FilterOperator.EQ, oDataUser.workspacegroup)));
			}*/
			
		}
		
		/*if (sTable === "Equipment") {
			aFilters.push(new Filter("LANGU", FilterOperator.EQ, oDataUser.language));
			var oDataLoc = oCore.getModel("Location").getData();
			var aFiltersOr = [];
				for (var j = 0; j < oDataLoc.length; j++) {
					aFiltersOr.push(new Filter("TPLNR", FilterOperator.EQ, oDataLoc[j].TPLNR));
				}
				var oFiltersOr = new Filter({
					filters: aFiltersOr,
					and: false
				});
				aFilters.push(oFiltersOr);
		}*/

		var oFilters = new Filter({
			filters: aFilters,
			and: true
		});

		//Llamada a hanna para recoger los valores
		HanaConnections.readTable("/" + sTable, fnSuccess, fnError, oFilters, "", "");
	}
	
	function checkAndLoadPicklists_sync(aNeededPicklists, that, callback) {
		var utils = this;
		var oCore = sap.ui.getCore();
		var oView = that.getView();
		var oDataUser = oCore.getModel("CurrentUser").getData();
		var aPicklistsPending = [];
		
		for (var i in aNeededPicklists) {
			var sName = aNeededPicklists[i].code;

			if (oCore.getModel(sName) !== undefined) { //Picklist ya carga y seteada en el core
				oView.setModel(oCore.getModel(sName), sName);
			} else {
				aPicklistsPending.push(aNeededPicklists[i]);
			}
		}
		
		utils.asyncLoop({
			length: aPicklistsPending.length,
			functionToLoop: function (loop, i) {
				utils.getPicklistFromHana_sync(aPicklistsPending[i].code, aPicklistsPending[i].table, that, function(){
					loop();
				});
			},
			callback: function () {
				callback();
			}
		});
	}
	
	function asyncLoop(o) {
		var i = -1,
			length = o.length;
	
		var loop = function () {
			i++;
			if (i === length) {
				o.callback();
				return;
			}
			o.functionToLoop(loop, i);
		};
		loop(); //init
	}

	function getPicklistFromHana_sync(sName, sTable, that, callback) {
		var utils = this;
		var oCore = sap.ui.getCore();
		var oView = that.getView();
		var oDataUser = oCore.getModel("CurrentUser").getData();

		var fnSuccess = function (oData) {
			if (sTable === "Picklists" && Number.isInteger(parseInt(oData.results[0].EXT_CODE))) {
				oData.results.sort(function (a, b) {
					return parseInt(a.EXT_CODE) - parseInt(b.EXT_CODE);
				});
			} else if (sTable === "Workcenter"){
				var myWorkcenters = sap.ui.getCore().getModel("CurrentUser").getData().workspacegroup;
				if(myWorkcenters.includes(",")){
					myWorkcenters = myWorkcenters.split(",");
				}else{
					myWorkcenters = [myWorkcenters];
				}
				oData.results = oData.results.filter(function(ob){
					var exists = false;
					for(var n = 0;n<myWorkcenters.length;n++){
						if (ob.GROUP.includes(myWorkcenters[n])){
							exists = true;
							break;
						}
					}
					return exists; 
				});
			}
			var oModel = new JSONModel(oData.results);
			oModel.setSizeLimit(oData.results.length);
			oView.setModel(oModel, sName);
			oCore.setModel(oModel, sName);
			callback();
		};

		var fnError = function (data) {
			MessageBox.error(utils.geti18n(that, 'msgErrorGetPicklist'));
		};
		
		var aFilters = [(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant))]; //Filtros de planta

		if (sTable === "Picklists") { //Filtro especifico de la tabla de picklist y para el idioma
			aFilters.push((new Filter("PICKLIST_TYPE", FilterOperator.EQ, sName)));
			aFilters.push(new Filter("LANGU", FilterOperator.EQ, oDataUser.language));
		}

		var oFilters = new Filter({
			filters: aFilters,
			and: true
		});

		HanaConnections.readTable("/" + sTable, fnSuccess, fnError, oFilters, "", "");
	}

	function openReadBarCode(dialogContext, fnBarcodeCallback, multipleSelection) {
		oContext = dialogContext;
		fnCallback = fnBarcodeCallback;
		var that = this;
		var utils = this;
		// INICIO CFES00004467 JRLM
		var boolMultiple = multipleSelection === true ? true : false;
		var buttonAcept = new sap.m.Button({
					text: that.geti18n(oContext, 'btnAccept'),
					visible: boolMultiple,
					press: function (oEvent) {
						oContext._oScanDialog.close();
						oContext.onCheckMaterials();
					}.bind(oContext)
				});
		// FIN CFES00004467 JRLM
		/**FUNCION PARA CONFIGURAR LIBRERIAS DEL LECTOR DEL CODIGO DE BARRAS**/
		var initQuagga = function (oTarget) {
			var oDeferred = jQuery.Deferred();
			Quagga = window.Quagga;
			var w = "auto";
			var h = "auto";
			w = "auto";
			h = "auto";
			Quagga.init({
				inputStream: {
					type: "LiveStream",
					target: oTarget,
					constraints: {
						width: {
							min: w
						},
						height: {
							min: h
						},
						facingMode: "environment"
					},
					photoSettings: {
						fillLightMode: "torch",
						/* or "flash" */
						focusMode: "continuous"
					}
				},
				locator: {
					patchSize: "medium",
					halfSample: true
				},
				numOfWorkers: 2,
				frequency: 10,
				decoder: {
					readers: ["code_128_reader", "code_39_reader"] // List of active readers
				},
				locate: true
			}, function (error) {
				if (error) {
					oDeferred.reject(error);
				} else {
					oDeferred.resolve();
				}
			});

			if (!oContext._bQuaggaEventHandlersAttached) {
				Quagga.onProcessed(function (result) {
					var drawingCtx = Quagga.canvas.ctx.overlay,
						drawingCanvas = Quagga.canvas.dom.overlay;

					if (result) {

						if (result.boxes) {
							drawingCtx.clearRect(0, 0, parseInt(drawingCanvas.getAttribute("width")), parseInt(drawingCanvas.getAttribute("height")));
							result.boxes.filter(function (box) {
								return box !== result.box;
							}).forEach(function (box) {
								Quagga.ImageDebug.drawPath(box, {
									x: 0,
									y: 1
								}, drawingCtx, {
									color: "green",
									lineWidth: 2
								});
							});
						}

						if (result.box) {
							Quagga.ImageDebug.drawPath(result.box, {
								x: 0,
								y: 1
							}, drawingCtx, {
								color: "#00F",
								lineWidth: 2
							});
						}

						if (result.codeResult && result.codeResult.code) {
							Quagga.ImageDebug.drawPath(result.line, {
								x: 'x',
								y: 'y'
							}, drawingCtx, {
								color: 'red',
								lineWidth: 3
							});
						}
					}
				}.bind(oContext));

				Quagga.onDetected(function (result) {
					// INICIO CFES00004467 JRLM
					if(boolMultiple){
						fnCallback(parseInt(result.codeResult.code)+"");
					// FIN CFES00004467 JRLM
					} else{
						Quagga.stop();
						oContext._oScanDialog.close();
						oContext._oScanDialog.destroy();
						oContext._oScanDialog = null;
						var resultCode = result.codeResult.code;
						try{
							resultCode = parseInt(result.codeResult.code)+"";
						}catch(e){
							console.log(e);
						}
						
						fnCallback(resultCode);
					}
					
					
				}.bind(oContext));

				// Set flag so that event handlers are only attached once...
				oContext._bQuaggaEventHandlersAttached = true;
			}
			return oDeferred.promise();
		};

		/** CODIGO PARA GENERAR DIALOGO QUE CONTENDRÁ EL LECTOR DEL CODIGO DE BARRAS**/
		var w = "auto";
		var h = "auto";
		Quagga = window.Quagga;
		if (!oContext._oScanDialog) {
			oContext._oScanDialog = new sap.m.Dialog({
				title: that.geti18n(oContext, 'msgReadCodeBar'),
				contentWidth: w,
				contentHeight: h,
				horizontalScrolling: false,
				verticalScrolling: false,
				stretchOnPhone: true,
				content: [new sap.ui.core.HTML({
					id: oContext.createId("scanContainer"),
					content: "<div />"
				})],
				endButton: new sap.m.Button({
					text: that.geti18n(oContext, 'globalCancel'), 
					press: function (oEvent) {
						oContext._oScanDialog.close();
					}.bind(oContext)
				}),
				// INICIO CFES00004467 JRLM
				beginButton: buttonAcept,
				// FIN CFES00004467 JRLM
				afterOpen: function () {
					// TODO: Investigate why Quagga.init needs to be called every time...possibly because DOM 
					// element is destroyed each time dialog is closed
					initQuagga(oContext.getView().byId("scanContainer").getDomRef()).done(function () {
						// Initialisation done, start Quagga
						Quagga.start();
					}).fail(function (oError) {
						// Failed to initialise, show message and close dialog...this should not happen as we have
						// already checked for camera device ni /model/models.js and hidden the scan button if none detected
						MessageBox.error(oError.message.length ? oError.message : (that.geti18n(oContext, 'msgErrorCodeBar')), {
							onClose: function () {
								oContext._oScanDialog.close();
							}.bind(oContext)
						});
					}.bind(oContext));
				}.bind(oContext),
				afterClose: function () {
					// Dialog closed, stop Quagga
					Quagga.stop();
				}
			});

			oContext.getView().addDependent(oContext._oScanDialog);
		}

		oContext._oScanDialog.open();
	}

	function fnCompareDes(value1, value2) {
		if ((value1 == null || value1 == undefined || value1 == '') &&
			(value2 == null || value2 == undefined || value2 == '')) return 0;
		if ((value1 == null || value1 == undefined || value1 == '')) return -1;
		if ((value2 == null || value2 == undefined || value2 == '')) return 1;
		if (parseFloat(value1) < parseFloat(value2)) return -1;
		if (parseFloat(value1) == parseFloat(value2)) return 0;
		if (parseFloat(value1) > parseFloat(value2)) return 1;
	}

	function fnCompareAsc(value1, value2) {
		if ((value1 == null || value1 == undefined || value1 == '') &&
			(value2 == null || value2 == undefined || value2 == '')) return 0;
		if ((value1 == null || value1 == undefined || value1 == '')) return -1;
		if ((value2 == null || value2 == undefined || value2 == '')) return 1;
		if (parseFloat(value1) > parseFloat(value2)) return -1;
		if (parseFloat(value1) == parseFloat(value2)) return 0;
		if (parseFloat(value1) < parseFloat(value2)) return 1;
	}
	
	function buildFilterGlobally(sSearch, aColumns, aColumnsEQ ) {
		//MERY 09/03/2022 si mandan text*text filtrar por ambos terminos
		var aFilters = [], aDoubleFilter= [], oFilter, oDoubleFilter;
		
		if(sSearch.includes("*")){
			var aSearch = sSearch.split("*");
			for(var i in aColumns){
				aDoubleFilter = [];
				for(var j in aSearch){
					oFilter = new sap.ui.model.Filter({
						path: aColumns[i],
						operator: sap.ui.model.FilterOperator.Contains,
						value1: aSearch[j]
					});
					aDoubleFilter.push(oFilter);
				}
				oDoubleFilter = new sap.ui.model.Filter(aDoubleFilter, true);
				aFilters.push(oDoubleFilter);
			}
			for(var k in aColumnsEQ){
				aDoubleFilter = [];
				for(var l in aSearch){
					oFilter = new sap.ui.model.Filter({
						path: aColumnsEQ[k],
						operator: sap.ui.model.FilterOperator.EQ,
						value1: aSearch[l]
					});
					aDoubleFilter.push(oFilter);
				}
				oDoubleFilter = new sap.ui.model.Filter(aDoubleFilter, true);
				aFilters.push(oDoubleFilter);
			}
		}else{
			for(var i in aColumns){
				oFilter = new sap.ui.model.Filter({
					path: aColumns[i],
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch.toString()
				});
				aFilters.push(oFilter);
			}
		}
		
		var allFilters = new sap.ui.model.Filter(aFilters, false);
		return allFilters;
	}
	
	function loadFavoriteList (fnCallback) {

			var fnSuccess = function (data) {
				var oModel = new JSONModel(data);
				sap.ui.getCore().setModel(oModel,"FavoriteSearchs");
				if(fnCallback) fnCallback();
			};

			var fnError = function (data) {
				var oModel = new JSONModel([]);
				sap.ui.getCore().setModel(oModel,"FavoriteSearchs");};
				
			var sUserId = sap.ui.getCore().getModel("CurrentUser").getData().userID;
			HanaConnections.callAjax("/FavoriteSearch?UID=" + sUserId, "GET", fnSuccess, fnError);
		}

	// /**
	//  * Funcion para controlar los timeouts del servidor. La funcion navega al login y al cerrar el popup
	//  * refresca la pagina
	//  **/
	// function refreshTimeOut() {
	// 	var oCore = sap.ui.getCore();

	// 	if (oCore._interval !== undefined){
	// 		clearInterval(oCore._interval);
	// 		oCore._interval = undefined;	
	// 	}

	// 	//Limpiamos funcion de intervalo
	// 	var fnInterval = undefined;
	// 	//Creamos funcion de intervalo para que se dispare pasado 5 minutos
	// 	fnInterval = setInterval(() => {
	// 		refreshApp()
	// 	}, 60000);
	// 	//Asignamos al core el intervalo
	// 	oCore._interval = fnInterval;

	// 	//Funcion para refrescar la pagina, navegamos al login y al cerrar recargamos
	// 	function refreshApp() {
	// 		// MessageBox.error(this.geti18n(that, 'msgConfirmLogOut'), {
	// 		clearInterval(oCore._interval);
	// 		oCore._interval = undefined;
	// 		MessageBox.error("Se ha superado tiempo de inactividad, es necesario recargar la pagina", {
	// 			onClose: function (oAction) {
	// 				//Limpiamos modelo del current user
	// 				sap.ui.getCore().setModel(null, "CurrentUser");
	// 				sap.ui.getCore().setModel(null, "Alerts");
	// 				sap.ui.getCore()._oRouter.navTo("Login");
	// 				//Esperamos 1,5 segundos para refrescar la pagina
	// 				window.setTimeout(function () {
	// 					window.removeEventListener("beforeunload", sap.ui.getCore()._fnPreventRefresh, { capture: true });
	// 					location.reload()
	// 				}, 1000)
	// 			}
	// 		});
	// 	};

	// }

	return {
		geti18n: geti18n,
		setClock: setClock,
		materialZeroCheck: materialZeroCheck,
		logOut: logOut,
		formLongText: formLongText,
		getDefaultLanguaje: getDefaultLanguaje,
		checkAndLoadPicklists: checkAndLoadPicklists,
		checkAndLoadPicklists_sync: checkAndLoadPicklists_sync,
		asyncLoop: asyncLoop,
		getPicklistFromHana: getPicklistFromHana,
		getPicklistFromHana_sync: getPicklistFromHana_sync,
		checkNumber: checkNumber,
		openReadBarCode: openReadBarCode,
		fnCompareDes: fnCompareDes,
		fnCompareAsc: fnCompareAsc,
		messagelogOut: messagelogOut,
		buildFilterGlobally: buildFilterGlobally,
		loadFavoriteList:loadFavoriteList
		//refreshTimeOut: refreshTimeOut
	};
});