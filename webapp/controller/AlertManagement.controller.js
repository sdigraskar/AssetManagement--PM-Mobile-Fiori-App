sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/core/Fragment",
	"sap/ui/core/format/DateFormat",
	"sap/ui/core/util/Export",
	"sap/ui/core/util/ExportTypeCSV",
	"sap/ui/core/routing/History",
	"sap/ui/model/Filter",
	"sap/ui/model/FilterOperator",
	"sap/ui/model/json/JSONModel",
	"sap/m/MessageToast",
	"sap/m/MessageBox",
	"sap/ui/unified/library",
	"../utils/Utils",
	"../utils/UserHandler",
	"../utils/HanaConnections",
	"../utils/SAPConnections",
	"../utils/Storage",
	"../model/formatter",
	'sap/ui/export/library',
	"sap/ui/export/Spreadsheet"
], function (Controller, Fragment, DateFormat, Export, ExportTypeCSV, History, Filter, FilterOperator, JSONModel, MessageToast, MessageBox,
	unifiedLibrary, Utils, UserHandler, HanaConnections, SAPConnections, Storage, formatter, exportLibrary, Spreadsheet) {
	"use strict";
	var that, oView, oRouter;
	var oBusy, oFiltersDialog, deleteFavorite;
	var oCloneEquipModel;
	var oFilters;
	var aGlobalFilters = [], oFilterUser = null, oFilterStop = null;
	var myArrayFilterSearch = null;
	var EdmType = exportLibrary.EdmType;
	
	return Controller.extend("CFG.AssetsManagement.controller.AlertManagement", {

		/**
		 * Called when a controller is instantiated and its View controls (if available) are already created.
		 * Can be used to modify the View before it is displayed, to bind event handlers and do other one-time initialization.
		 * @memberOf CampoFrio.view.UserManagement
		 */
		formatter: formatter,

		onInit: function () {
			that = this;
			that.getUsers();
			oView = that.getView();
			oBusy = this.byId("BusyDialog");
			oFiltersDialog = this.byId("AlertFiltersDialog");
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			Utils.setClock(that);

			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("AlertManagement").attachPatternMatched(this.onObjectMatched, this);
			
			//Exclusivo de pantalla de listado:
			if (sap.ui.Device.system.desktop){
				//Nota: seteamos row count mode a auto para que "calcule el numero de filas aprox visibles"
				oView.byId("tbAlert").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Auto);
			}else if (sap.ui.Device.system.tablet){
				oView.byId("tbAlert").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tbAlert").setVisibleRowCount(6);
			}else if (sap.ui.Device.system.phone){
				oView.byId("tbAlert").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tbAlert").setVisibleRowCount(6);
			}
			sap.ui.getCore().setModel(null,"Workcenter");
			//Cargamos los modelos de las picklist de core en la vista
			that.setModelPickList();
			that.filterFavoriteList();
		},
		
		/**
		 * Funcion del routing de la vista, se ejecuta cada vez que se navega a la misma
		 **/
		onObjectMatched: function () {
			that.loadHeader();
			var oHistory = History.getInstance();
			that.setLegend();
			if(	(oHistory.aHistory[oHistory.aHistory.length -1].indexOf("AlertDetail") !== 0 &&
				oHistory.aHistory[oHistory.aHistory.length -1].indexOf("AlertCreation") !== 0) ||
				(sap.ui.getCore()._loadListAlert !== undefined && sap.ui.getCore()._loadListAlert === true)){
				//that.loadInitialData(); // ST 05/05/2021 saco esto fuera del if
				that.clearColumnsSort();
				//Limpiamos barra de busqueda
				oView.byId("idSearchField").clear();
			}
			if(myArrayFilterSearch !== null){
				var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
				SAPConnections.get(oModel, "/ListaAvisoSet", myArrayFilterSearch, {}, that.filerSuccess, that.filterError);
			}else{
				that.loadInitialData();
			}
			sap.ui.getCore().setModel(null,"Workcenter");
			//Cargamos los modelos de las picklist de core en la vista
			that.setModelPickList();
		},
		
		getUsers: function () {
			var fnSuccess = function (data) {
				var aUsers = data.results;

				var oModel = new JSONModel(aUsers);
				sap.ui.getCore().setModel(oModel, "Users");
			};

			var fnError = function (data) {
				oBusy.close();
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUser'));
			};

			//Filtro para traernos solo usuarios de la planta parametriza en el usuario que ejecuta la vista
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var aFilter = [(new Filter("PLANT", FilterOperator.EQ, oDataUser.plant))];

			HanaConnections.readTable("/User", fnSuccess, fnError, aFilter, "", "");
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleAppAlert"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
		},
		
		KeepColumnSort: function(){
			var aColumns = oView.byId("tbAlert").getColumns();
			for(var i in aColumns)
				if (aColumns[i].getSorted()){
					var oSorter = new sap.ui.model.Sorter({    
						path: aColumns[i].getSortProperty(), 
						descending:  aColumns[i].getSortOrder() == "Ascending" ? false:true
						});
                    oView.byId("tbAlert").getBinding().sort(oSorter);
                    //oAlertModel.getColumns()[i].sort(oSorter)
				};
		},
		
		clearColumnsSort: function(){
			//Limpiamos ordenaciones de columnas
			var aColumns = oView.byId("tbAlert").getColumns();
			for(var i in aColumns)
				aColumns[i].setSorted(false);
		},

		//**************       CARGA DE DATOS            **********

		/**
		 * Funcion para setear los modelo de las picklist instanciados en el core en los desplegables/campos de la vista
		 * NOTA: el modelo de equipos puede cambiar, clonaremos el mismo para evitar machacar los datos
		 **/
		setModelPickList: function () {
			var oCore = sap.ui.getCore();
			
			//PickList equipos (Clonado)
			oCloneEquipModel = $.extend(true, {}, oCore.getModel("Equipment"));
			oView.setModel(oCloneEquipModel, "Equipment");

			/* carga de las picklists*/
			Utils.checkAndLoadPicklists([{
				code: "Location",
				table: "Location"
			}, {
				code: "EA",
				table: "Picklists"
			}, {
				code: "TF",
				table: "Picklists"
			}, {
				code: "TA",
				table: "Picklists"
			},{
				code: "COA",
				table: "Picklists"
			}, {
				code: "GP",
				table: "Picklists"
			}, {
				code: "PA",
				table: "Picklists"
			}], that);
		},
		
		/**
		 * Funcion que se dispara cuando se terminan de seleccionar las ubicaciones de los filtros avanzados.
		 * Se filtrarán los equipos de la tabla de picklist por las ubicaciones
		 **/
		onEndSelLoc: function(oEvent){
			var oMultiComboEquip = that.byId("idEquipmentFilter");
			var arrEquipment = [];
			var arrSeletedItems = oEvent.getParameter("selectedItems");
			var oCore = sap.ui.getCore();
			var dataEquipments =  oCore.getModel("Equipment").getData();
			
			oMultiComboEquip.setBusy(true);
			//Recorremos el array de elementos seleccionados e introducimos solo los equipos que correspondan
			try{
				for (var i in arrSeletedItems){
					var sKey = arrSeletedItems[i].getKey();
					var arrEquipSelec = dataEquipments.filter(element => {
						return element.TPLNR === sKey
					});	
					//Si hay coincidencias agregamos al array de resultados
					 arrEquipment.push.apply(arrEquipment, arrEquipSelec);
				}
				
			}catch(oError){
				//Error al realizar el filtro por ubicaciones: mostramos mensaje
				MessageToast.show(Utils.geti18n(that, 'msgErrorFilterEquipments'));
			}

			//Verficamos resultados de la búsqueda de equipos			
			if (arrEquipment.length > 0){
				//Formamos modelo con array de resultados
				var oModelEquip = new JSONModel(arrEquipment);
				oView.setModel(oModelEquip, "Equipment");
				oModelEquip.refresh();
			}else{
				//El array de resultados viene vacio por ninguna concidencia (no deberia ocurrir) o por error
				oCloneEquipModel = $.extend(true, {}, oCore.getModel("Equipment"));
				oView.setModel(oCloneEquipModel, "Equipment");
				oCloneEquipModel.refresh();
			}
			oMultiComboEquip.setBusy(false);
		},
		
		/**
		 * Funcion asociada al evento sincronizar de la tabla, recarga los datos inciales de la lista
		 **/
		synchronize: function(){
			myArrayFilterSearch = null;
			that.loadInitialData();
		},

		/**
		 * Funcion para cargar valores iniciales del listado
		 **/
		loadInitialData: function () {
			oBusy.open();
			var arrFilter = [];
			//Recogemos datos del usuario logueado
			var oDatCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();

			//Filtro de ubicaciones tecnicas
			for (var i = 0; i < oDatCurrentUser.location.length; i++) {
				arrFilter.push(new Filter("TUbicacion", FilterOperator.EQ, oDatCurrentUser.location[i]));
			}

			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			// //Filtro nombre usuario
			// arrFilterAlert.push(new Filter("PAutor", FilterOperator.EQ, oDataCurrentUser.user));
			//Filtro por el puesto de trabajo
			if(oDatCurrentUser.workspace[0] != null){
				arrFilter.push(new Filter("PAutor", FilterOperator.EQ, oDatCurrentUser.workspace[0]));
			}else{
				arrFilter.push(new Filter("PAutor", FilterOperator.EQ, ""));
			}
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
			
			//Filtro rol
			arrFilter.push(new Filter("PRol", FilterOperator.EQ, oDatCurrentUser.jobfunction));
			
			//FJGS nuevo filtro de días por planta
			arrFilter.push(new Filter("PDias", FilterOperator.EQ, oDatCurrentUser.PDias));
			
			//Filtro idioma
			arrFilter.push(new Filter("PLangu", FilterOperator.EQ, oDatCurrentUser.language));
			
			//Filtro de planta
			arrFilter.push(new Filter("PPlanta", FilterOperator.EQ, oDatCurrentUser.plant));

			//Filtro de configuracion de la llamada a la RFC de SAP
			arrFilter.push(new Filter("PParam", FilterOperator.EQ, 'IN'));
			
			// if (sap.ui.getCore().getModel("CurrentUser").getProperty("/TPMYellowCard") === true) {
			// 		arrFilter.push(new Filter("TAsignacion", FilterOperator.EQ, 'M'));
			// 		arrFilter.push(new Filter("TAsignacion", FilterOperator.EQ, ''));
			// 		arrFilter.push(new Filter("TAsignacion", FilterOperator.EQ, 'P'));
			// }
				//Rea

			/**Implmentacion llamada correcta**/
			var fnSuccess = function (oDataRet) {
				var TPMVisible = sap.ui.getCore().getModel("CurrentUser").getData().TPMVisible
				//Recorremos los resultados para formar atributo de fecha + hora  y poder ordenar la columna de fecha/hora correctamente
				for (var i = 0; i<oDataRet.results.length; i++){
					var nDate = oDataRet.results[i].Qmdat + oDataRet.results[i].Mzeit;
					nDate = parseInt(nDate);
					oDataRet.results[i]["nCompleteDate"] = nDate;
					
					//Si TPM está activo no muestro las tarjetas azules en el listado
					if(TPMVisible && oDataRet.results[i].Qmart ==="T3"){
						oDataRet.results.splice(i,1);
						i--;
					}
				}
				
				oDataRet.results.sort(function(a,b){return (a.nCompleteDate < b.nCompleteDate) ? 1 : -1});
				//INICIO JRLM CFES00004403
				if (sap.ui.getCore().getModel("CurrentUser").getProperty("/TPMYellowCard") === true) {
					for(var i = oDataRet.results.length - 1; i >= 0; i--){
						if(oDataRet.results[i].Zzasignacion === "N"){
							oDataRet.results.splice(i, 1);		
						} else if(oDataRet.results[i].Zzasignacion === "P"){
							if(sap.ui.getCore().getModel("CurrentUser").getProperty("/jobfunction") === "SM" || sap.ui.getCore().getModel("CurrentUser").getProperty("/jobfunction") === "TM"){
								oDataRet.results.splice(i, 1);	
							}	
						}
					}
				}
				//FIN JRLM CFES00004403
				var oAlertModel = new JSONModel(oDataRet.results);
				oView.setModel(oAlertModel, "Alerts");
				
			
				that.KeepColumnSort();
				
				oView.byId("titleAlerts").setText(Utils.geti18n(that, "titleTblAlert", [oDataRet.results.length]));
				/*Nota:Calculo de filas visibles (rowCountModeAuto no funciona bien para esta version de librerias)*/
				var oTable = oView.byId("tbAlert");
				if (sap.ui.Device.system.desktop && oTable.getVisibleRowCountMode() === "Auto"){
					//1) Calculo de filas visibles partiendo del calculado en modo auto
					var nRows = oTable.getVisibleRowCount()-1;
					//2) Cambiamos modo fixed para poder seteaer el numero de filas visibles
					oTable.setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
					//3)Seteamos numero de filas visbles
					oTable.setVisibleRowCount(nRows);
				}
				//INI MOD FGP 30.09.2020: Flag de control para carga de lista de avisos
				sap.ui.getCore()._loadListAlert = false;
				//FIN MOD FGP 30.09.2020: Flag de control para carga de lista de avisos
				//that.clearColumnsSort();
				oBusy.close();
			};

			/**Implementacion de llamada con error**/
			var fnError = function (error, response) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message +"(" + error.statusCode + ") " + error.statusText  + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "titleAppAlert"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrorAlertList"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Realizamos Get
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/ListaAvisoSet", arrFilter, {}, fnSuccess, fnError);
		},
		

		getOrders: function () {
			oBusy.open();
			var fnSuccess = function (data) {
				console.log("SUCCESS at getting the list of orders from Hana: " + data.results.length);
				var aOrdersByDate = data.results;

				var oModel = new JSONModel(aOrdersByDate);
				oView.setModel(oModel, "Orders");

				oBusy.close();
			};

			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUser'));
			};

			HanaConnections.readTable("/User", fnSuccess, fnError, null, "", "");
		},

		/***  FILTROS  ****/
		openFilter: function () {
			oFiltersDialog.open();
		},

		closeDialog: function () {
			oFiltersDialog.close();
		},

		/**
		 * Funcion para aplicar filtros locales sobre los datos de la tabla ya bindeados
		 **/
		filterGlobally: function () {
			var sSearch = oView.byId("idSearchField").getValue();
			aGlobalFilters = [];
			/*if(sSearch !== ""){
				
				var oFilterCode = new sap.ui.model.Filter({
					path: "Qmnum",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterDesc = new sap.ui.model.Filter({
					path: "Qmtxt",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterUT = new sap.ui.model.Filter({
					path: "Tplnr",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterUTDesc = new sap.ui.model.Filter({
					path: "Pltxt",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterEquip = new sap.ui.model.Filter({
					path: "Equnr",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterEquipDesc = new sap.ui.model.Filter({
					path: "Eqktx",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterPriority = new sap.ui.model.Filter({
					path: "Priokx",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterFailure = new sap.ui.model.Filter({
					path: "QtxtCode",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterAuthor = new sap.ui.model.Filter({
					path: "Arbpl",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterAuthorDesc = new sap.ui.model.Filter({
					path: "Ktext",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterCreationDate = new sap.ui.model.Filter({
					path: "Qmdat",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterCreationHour = new sap.ui.model.Filter({
					path: "Mzeit",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterNameAuthor = new sap.ui.model.Filter({
					path: "AdNamtext",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});	
				var oFilterOrder= new sap.ui.model.Filter({
					path: "Aufnr",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterAlertType= new sap.ui.model.Filter({
					path: "Qmart",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterAlertStatus= new sap.ui.model.Filter({
					path: "StatUsTxt04",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				
				aGlobalFilters = [oFilterCode, oFilterDesc, oFilterUT, oFilterUTDesc, oFilterEquip, oFilterEquipDesc,
					oFilterPriority, oFilterFailure, oFilterAuthor, oFilterAuthorDesc, oFilterCreationDate, oFilterCreationHour, oFilterNameAuthor, 
					oFilterOrder, oFilterAlertType, oFilterAlertStatus];
				var aSumatory = [new sap.ui.model.Filter(aGlobalFilters, false)];
			}else{
				var aSumatory = [];
			}*/
			
			//MERY 09/03/2022 si mandan text*text filtrar por ambos terminos
			var sSearch = oView.byId("idSearchField").getValue();
			var aSumatory = [];
			if(sSearch !== ""){
				var aColumns = ["Qmnum", "Qmtxt", "Tplnr", "Pltxt", "Equnr", "Eqktx", "Priokx", "QtxtCode" , "Arbpl", "Ktext", "Qmdat", 
					"Mzeit", "AdNamtext", "Aufnr", "Qmart", "StatUsTxt04"];
				aSumatory = Utils.buildFilterGlobally(sSearch, aColumns, [] );
			}
			
			if(oFilterStop)
				aSumatory.push(oFilterStop);
			if(oFilterUser)
				aSumatory.push(oFilterUser);
			var aAllFiltersAND = new sap.ui.model.Filter(aSumatory, true);
			var allFilter = new sap.ui.model.Filter(aAllFiltersAND, false);
			oFilters = allFilter;
			that.byId("tbAlert").getBinding("rows").filter(allFilter);
		},

		/**
		 * Botón para aplicar filtro local "stop"
		 **/
		filterByStop: function () {
			oFilterStop = new sap.ui.model.Filter({
				path: "Msaus",
				operator: sap.ui.model.FilterOperator.EQ,
				value1: true
			});
			//aGlobalFilters.push(oFilterStop);
			var aSumatory = [oFilterStop];
			if(aGlobalFilters.length !== 0)
				aSumatory.push(new sap.ui.model.Filter(aGlobalFilters, false));
			if(oFilterUser)
				aSumatory.push(oFilterUser);
			var aAllFiltersAND = new sap.ui.model.Filter(aSumatory, true);
			var allFilter = new sap.ui.model.Filter(aAllFiltersAND, false);
			oFilters = allFilter;
			that.byId("tbAlert").getBinding("rows").filter(allFilter);
		},

		/**
		 * Boton para aplicar filtro local por usuario
		 **/
		filterByUser: function () {
			var sLogedUserJobFunction = sap.ui.getCore().getModel("CurrentUser").getData().jobfunction;
			
			if (sLogedUserJobFunction === "SM" || sLogedUserJobFunction === "TM") {
				var sLogedUser = sap.ui.getCore().getModel("CurrentUser").getData().workspace[0];
				oFilterUser = new sap.ui.model.Filter({
					path: "Arbpl",
					operator: sap.ui.model.FilterOperator.EQ,
					value1: sLogedUser
				});
				
				var aSumatory = [oFilterUser];
				if(aGlobalFilters.length !== 0)
					aSumatory.push(new sap.ui.model.Filter(aGlobalFilters, false));
				if(oFilterStop)
					aSumatory.push(oFilterStop);
				var aAllFiltersAND = new sap.ui.model.Filter(aSumatory, true);
				var allFilter = new sap.ui.model.Filter(aAllFiltersAND, false);
				oFilters = allFilter;
				that.byId("tbAlert").getBinding("rows").filter(allFilter);
			} if (sLogedUserJobFunction === "SP" || sLogedUserJobFunction === "TP"){
				var sLogedUser = sap.ui.getCore().getModel("CurrentUser").getData().user;
				oFilterUser = new sap.ui.model.Filter({
					path: "Qmnam",
					operator: sap.ui.model.FilterOperator.EQ,
					value1: sLogedUser
				});
				
				var aSumatory = [oFilterUser];
				if(aGlobalFilters.length !== 0)
					aSumatory.push(new sap.ui.model.Filter(aGlobalFilters, false));
				if(oFilterStop)
					aSumatory.push(oFilterStop);
				var aAllFiltersAND = new sap.ui.model.Filter(aSumatory, true);
				var allFilter = new sap.ui.model.Filter(aAllFiltersAND, false);
				oFilters = allFilter;
				that.byId("tbAlert").getBinding("rows").filter(allFilter);
			}
			
		},

		/**
		 * Boton para limpiar filtros locales 
		 **/
		clearAllFilters: function () {
			that.byId("tbAlert").getBinding("rows").filter([]);
			oFilters = [];
			aGlobalFilters = [];
			oFilterUser = null;
			oFilterStop = null;
			oView.byId("idSearchField").clear();
		},

		filterByAlert: function () { //"idStartDateFilter", "idEndDateFilter"
			var aFilters = ["idDateFilter","idAlertWorkFinishDateFilter", "idAlertTypeFilter", "idLocationFilter", "idEquipmentFilter",
				"idSatus", "idFailureTypeFilter" ];
			for (var i in aFilters) {
				if (that.byId("idAlertFilter").getValue() !== "") {
					that.byId(aFilters[i]).setEnabled(false);
				} else {
					that.byId(aFilters[i]).setEnabled(true);
				}
			}
			that.clearSomeDialogFilters( ["idDateFilter", "idAlertWorkFinishDateFilter"], ["idLocationFilter", "idEquipmentFilter", "idSatus",
				"idAlertTypeFilter", "idFailureTypeFilter" ]);
		},
		
		/**
		 * Funcion asociada al boton de la ventana de dialogo de filtros que inicia el proceso de búsqueda de avisos
		 * consultando a SAP
		 **/
		searchMultiFilter: function () {
			if (that.byId("idAlertFilter").getValue() !== "" ||
				(that.byId("idDateFilter").getDateValue() && that.byId("idDateFilter").getSecondDateValue()) ||
				(that.byId("idAlertWorkFinishDateFilter").getDateValue() && that.byId("idAlertWorkFinishDateFilter").getSecondDateValue())) {
				oBusy.open();
				//Formamos los filtros
				var arrFilter = [];
				
				//Recogemos datos del usuario logueado
				var oDatCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
				
				//Filtro nombre usuario
				
				if(oDatCurrentUser.user != null){
					arrFilter.push(new Filter("PAutor", FilterOperator.EQ, oDatCurrentUser.user));
					
					//FJGS nuevo filtro de días por planta
					arrFilter.push(new Filter("PDias", FilterOperator.EQ, oDatCurrentUser.PDias));
				}else{
					arrFilter.push(new Filter("PAutor", FilterOperator.EQ, ""));
				}
				//Filtro rol
				arrFilter.push(new Filter("PRol", FilterOperator.EQ, oDatCurrentUser.jobfunction));
				//Filtro de planta
				arrFilter.push(new Filter("PPlanta", FilterOperator.EQ, oDatCurrentUser.plant));
				
				var sParam = "BQ"; //Establecemos por defecto el valor BQ (parametro para la rfc de SAP)
				//Filtro para las fechas
				if (that.byId("idDateFilter").getDateValue()) {
					var sDateIni = formatter.dateToDateSAP(that.byId("idDateFilter").getDateValue());
					arrFilter.push(new Filter("PFechaDe", FilterOperator.EQ, sDateIni));
					var sDateEnd = formatter.dateToDateSAP(that.byId("idDateFilter").getSecondDateValue());
					arrFilter.push(new Filter("PFechaHasta", FilterOperator.EQ, sDateEnd));
				}
				//Filtros para tipos de aviso
				if (that.byId("idAlertTypeFilter").getSelectedKeys().length > 0){
					var arrAlertType = that.byId("idAlertTypeFilter").getSelectedKeys();
					for (var i = 0; i < arrAlertType.length; i++){
						arrFilter.push(new Filter("TAvisos", FilterOperator.EQ, arrAlertType[i]));	
					}
				}
				//Filtro para las fechas de finalizacion de trabajo
				if (that.byId("idAlertWorkFinishDateFilter").getDateValue()) {
					var sWorkFinishDateIni = formatter.dateToDateSAP(that.byId("idAlertWorkFinishDateFilter").getDateValue());
					arrFilter.push(new Filter("PFechaCierreDe", FilterOperator.EQ, sWorkFinishDateIni));
					var sWorkFinishDateEnd = formatter.dateToDateSAP(that.byId("idAlertWorkFinishDateFilter").getSecondDateValue());
					arrFilter.push(new Filter("PFechaCierreHasta", FilterOperator.EQ, sWorkFinishDateEnd));
				}
				//Filtro para ubicaciones
				if (that.byId("idLocationFilter").getSelectedKeys().length > 0){
					var arrLocation = that.byId("idLocationFilter").getSelectedKeys();
					for (var i = 0; i < arrLocation.length; i++){
						arrFilter.push(new Filter("TUbicacion", FilterOperator.EQ, arrLocation[i]));	
					}
				}
				//Filtro para equipos
				if (that.byId("idEquipmentFilter").getSelectedKeys().length > 0){
					var arrEquipment = that.byId("idEquipmentFilter").getSelectedKeys();
					for (var i = 0; i < arrEquipment.length; i++){
						arrFilter.push(new Filter("TEquipo", FilterOperator.EQ, arrEquipment[i]));	
					}
				}
				//Filtro para estados
				if (that.byId("idSatus").getSelectedKeys().length > 0){
					var arrStatus = that.byId("idSatus").getSelectedKeys();
					for (var i = 0; i < arrStatus.length; i++){
						arrFilter.push(new Filter("TEstado", FilterOperator.EQ, arrStatus[i]));	
					}
				}
				//Filtro para fallos
				if (that.byId("idFailureTypeFilter").getSelectedKeys().length > 0){
					var arrFailure = that.byId("idFailureTypeFilter").getSelectedKeys();
					for (var i = 0; i < arrFailure.length; i++){
						arrFilter.push(new Filter("TCodigo", FilterOperator.EQ, arrFailure[i]));	
					}
				}
				//Filtro para numero de aviso
				if (that.byId("idAlertFilter").getValue() !== ""){
					var sAlert = that.byId("idAlertFilter").getValue();
					arrFilter.push(new Filter("PAviso", FilterOperator.EQ, sAlert));
					//Al buscar por id de aviso cambiamos el parametro de entrada en SAP
					sParam = "AV";
				}
				
				//Filtro para el parametro de entrada de la configuracion de la RFC
				arrFilter.push(new Filter("PParam", FilterOperator.EQ, sParam));
				if (sap.ui.getCore().getModel("CurrentUser").getProperty("/TPMYellowCard") === true) {
					// arrFilter.push(new Filter("TAsignacion", FilterOperator.EQ, 'M'));
					// arrFilter.push(new Filter("TAsignacion", FilterOperator.EQ, ''));
					// arrFilter.push(new Filter("TAsignacion", FilterOperator.EQ, 'P'));
				}
				//Realizamos Get
				var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
				myArrayFilterSearch = arrFilter;
				SAPConnections.get(oModel, "/ListaAvisoSet", arrFilter, {}, that.filerSuccess, that.filterError);
			} else {
				//Error no se han completado los campos minimos para realizar la búsqueda
				MessageBox.warning(Utils.geti18n(that, 'msgErrorAlertFilters'));
			}
		},
		
		
		/**
		 * Funcion de retorno success al realizar la llamada desde la ventana de dialogo
		 **/
		filerSuccess: function(oDataFilter){
			oBusy.close();
			var TPMVisible = sap.ui.getCore().getModel("CurrentUser").getData().TPMVisible
			if (oDataFilter.results.length>0){
				//Mostramos resultado y cerramos dialogo
				for (var i = 0; i<oDataFilter.results.length; i++){
					var nDate = oDataFilter.results[i].Qmdat + oDataFilter.results[i].Mzeit;
					nDate = parseInt(nDate);
					oDataFilter.results[i]["nCompleteDate"] = nDate;
					
					//Si TPM está activo no muestro las tarjetas azules en el listado
					if(TPMVisible && oDataFilter && oDataFilter.results[i].Qmart ==="T3"){
						oDataFilter.results.splice(i,1);
						i--;
					}
					
				}
				oDataFilter.results.sort(function(a,b){return (a.nCompleteDate < b.nCompleteDate) ? 1 : -1});
				
				var oModel = new JSONModel(oDataFilter.results);
				oView.setModel(oModel, "Alerts");
				oView.byId("titleAlerts").setText(Utils.geti18n(that, "titleTblAlert", [oDataFilter.results.length]));
				oModel.refresh();
				oFiltersDialog.close();
				that.clearColumnsSort();
			}else{
				//No hay resultados con los filtros aplicados
				MessageBox.information(Utils.geti18n(that, 'msgNoResultSearch'));
			}
		},
		
		/**
		 * Funcion de retorno error al realizar la llamada desde la ventana de dialogo
		 **/
		filterError: function(error, response){
			oBusy.close();
		},
		
		enableAllFilters: function (bEnable) {
			var aFilters = ["idDateFilter", "idAlertTypeFilter", "idLocationFilter", "idEquipmentFilter",
				"idSatus", "idFailureTypeFilter", "idAlertFilter","idAlertWorkFinishDateFilter"];
			for (var i in aFilters)
				that.byId(aFilters[i]).setEnabled(bEnable);
		},

		clearSomeDialogFilters: function (aFilterInput, aMultiFilter) {
			/*for (var i in aFiltersSelect)
				that.byId(aFiltersSelect[i]).setSelectedKey("");*/
			for (var j in aFilterInput)
				that.byId(aFilterInput[j]).setValue("");
			for (var j in aMultiFilter)
				that.byId(aMultiFilter[j]).removeAllSelectedItems();
		},

		clearAllDialogFilters: function () {
			var aFilters = ["idDateFilter", "idAlertFilter","idAlertWorkFinishDateFilter" ];
			var aMultiFilters = ["idSatus", "idLocationFilter", "idEquipmentFilter", "idAlertTypeFilter", "idFailureTypeFilter"];
			for (var i in aFilters)
				that.byId(aFilters[i]).setValue("");
			for (var i in aMultiFilters)
				that.byId(aMultiFilters[i]).removeAllSelectedItems("");

			that.enableAllFilters(true);
		},

		saveSearchDialog: function (){
			var FavoriteSearchName = this.byId("FavoriteSearchName");
			FavoriteSearchName.open();
		},
		closeFavoriteNameDialog: function (){
			var FavoriteSearchName = this.byId("FavoriteSearchName");
			FavoriteSearchName.close();
		},
		saveFavoriteNameDialog: function(){
			var FavoriteSearchName = this.byId("FavoriteSearchName");
			FavoriteSearchName.close();
			that.saveSearch(this.byId("FilterNameInput").getValue() || "Default");
		},
		
		reloadFavoriteList: function(){
			Utils.loadFavoriteList(that.filterFavoriteList);
		},
		/**
		 * Funcion para guardar filtros seleccionados por el usuario en HANNA
		 **/
		saveSearch: function (filterName) {
			var sUserId = sap.ui.getCore().getModel("CurrentUser").getData().userID;
			oBusy.open();
			var oFavoriteSearch = {
				userid: sUserId,
				searchName: "alertSearch",
				filterName: filterName,
				aSearchInputs: []
			};

			var aFilters = [];
			var aMultiFilters = ["idSatus", "idLocationFilter", "idEquipmentFilter", "idAlertTypeFilter", "idFailureTypeFilter"];
			for (var j in aMultiFilters)
				oFavoriteSearch.aSearchInputs.push({
					PROPERTY: aMultiFilters[j],
					VALUE: that.byId(aMultiFilters[j]).getSelectedKeys()
				});

			oFavoriteSearch.aSearchInputs.push({
				PROPERTY: "idDateFilter",
				VALUE: that.byId("idDateFilter").getValue()
			});
			oFavoriteSearch.aSearchInputs.push({
				PROPERTY: "idAlertFilter",
				VALUE: that.byId("idAlertFilter").getValue()
			});
			oFavoriteSearch.aSearchInputs.push({
				PROPERTY: "idAlertWorkFinishDateFilter",
				VALUE: that.byId("idAlertWorkFinishDateFilter").getValue()
			});
			var fnSuccess = function (data) {
				console.log("SUCCESS at getting the user details from Hana: " + JSON.stringify(data[0]));
				MessageBox.success(Utils.geti18n(that, 'msgSuccessSearchSaved'));
				oBusy.close();
				that.reloadFavoriteList();
			};

			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorSearchSaved'));
				oBusy.close();
			};

			HanaConnections.callAjax("/FavoriteSearch.xsjs", "POST", fnSuccess, fnError, JSON.stringify(oFavoriteSearch)); //addFavorite=" + JSON.stringify(oFavoriteSearch)
		},
		
		onFavoriteSearchClose: function (oEvent) {
			var aContexts = oEvent.getParameter("selectedContexts");
			if (aContexts && aContexts.length) {
				var FavoriteSearch = aContexts.map(function (oContext) { return oContext.getObject(); })[0];
				if(deleteFavorite){
					that.deleteFavoriteSearch(FavoriteSearch);
				}else{
					that.loadFavoriteSearch(FavoriteSearch.FILTERNAME);
				}
				
				var FavoriteSearchList = that.byId("FavoriteSearchList");
				FavoriteSearchList.close();
			}
			deleteFavorite = false;
			oEvent.getSource().getBinding("items").filter([]);
		},
		
		loadFavoriteListDialog: function(oEvent){
			deleteFavorite = false;
			var FavoriteSearchList = this.byId("FavoriteSearchList");
			FavoriteSearchList.open();
		},
		
		deleteFavoriteSearchDialog: function(oEvent){
			deleteFavorite = true;
			var FavoriteSearchList = this.byId("FavoriteSearchList");
			FavoriteSearchList.open();
		},

		/**
		 * Funcion para cargar filtros favoritos guardados en HANNA por el usuario 
		 **/
		loadFavoriteSearch: function (filterName) {
			oBusy.open();

			var fnSuccess = function (data) {
				console.log("SUCCESS at getting the favorite alert search from Hana: " + JSON.stringify(data));
				that.clearAllDialogFilters();

				for (var i in data) {
					if (data[i].PROPERTY === "idDateFilter" || data[i].PROPERTY === "idAlertFilter")
						oView.byId(data[i].PROPERTY).setValue(data[i].VALUE);
					if (data[i].PROPERTY === "idSatus" || data[i].PROPERTY === "idAlertTypeFilter" ||
						data[i].PROPERTY === "idLocationFilter" || data[i].PROPERTY === "idEquipmentFilter" ||
						data[i].PROPERTY === "idFailureTypeFilter")
						oView.byId(data[i].PROPERTY).addSelectedKeys(data[i].VALUE.split(","));

					if (data[i].PROPERTY === "idAlertFilter" && data[i].VALUE !== "")
						//that.filterByAlert();
						that.enableAllFilters();
					else
						that.enableAllFilters();
				}

				oBusy.close();
			};

			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUserDetail'));
				oBusy.close();
			};
			var sUserId = sap.ui.getCore().getModel("CurrentUser").getData().userID;
			HanaConnections.callAjax("/FavoriteSearch.xsjs?UID=" + sUserId + "&SEARCHNAME=" + "alertSearch" + "&FILTERNAME=" + filterName, "GET", fnSuccess, fnError);
		},
		filterFavoriteList: function () {
			var favoriteList = sap.ui.getCore().getModel("FavoriteSearchs").getData();
			var i = 0;
			var mySearchFavorites = [];
			while(favoriteList[i]){
				if(favoriteList[i].SEARCHNAME === "alertSearch"){
					mySearchFavorites.push(favoriteList[i]);
				}
				i++;
			}
			mySearchFavorites = new JSONModel(mySearchFavorites);
				oView.setModel(mySearchFavorites, "FavoriteSearch");
		},
		
		deleteFavoriteSearch: function (oFavoriteSearch) {
			oBusy.open();

			var fnSuccess = function (data) {
				oBusy.close();
				that.reloadFavoriteList();
			};

			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUserDetail'));
				oBusy.close();
			};
			var sUserId = sap.ui.getCore().getModel("CurrentUser").getData().userID;
			HanaConnections.callAjax("/FavoriteSearch.xsjs", "PUT", fnSuccess, fnError, JSON.stringify(oFavoriteSearch));
		},

		/***  EXPORT  ****/
		exportToCSV: function (oEvent) {
			var oAlertModel = this.getView().getModel("Alerts").getData();
			oAlertModel = JSON.parse(JSON.stringify(oAlertModel));
			oAlertModel.forEach(function(o){
				o.Mzeit = o.Mzeit.replace(/^(\d{2})(\d{2})(\d{2})$/, '$1:$2:$3');
			})
			var aColumns = [{
	          label: Utils.geti18n(that, "tblColCode"),
	          property: "Qmnum",
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColTypeAlert"),
	          property: "Qmart",
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColUserStatus"),
	          property: "StatUsTxt04",
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColLocation"),
	          property: "Tplnr",
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColLocationDesc"),
	          property: "Pltxt",
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColEquipment"),
	          property: "Equnr",
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColEquipmentDesc"),
	          property: "Eqktx",
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColDesc"),
	          property: "Qmtxt",
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColPriority"),
	          property: "Priokx",
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColCreationDate"),
	          property: "Qmdat",
			  type: EdmType.Date,
	          inputFormat: 'yyyymmdd',
	          textAlign: "center"       },
	        {
	          label: Utils.geti18n(that, "tblColCreationHour"),
	          property: "Mzeit",
	          utc: false,
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColFailureType"),
	          property: "QtxtCode",
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColAssignedTec"),
	          property: "Arbpl",
	          textAlign: "center"        },
	        {
	          label: Utils.geti18n(that, "tblColAssignedTecDes"),
	          property: "Ktext"        },
	        {
	          label: Utils.geti18n(that, "tblColOrder"),
	          property: "Aufnr",
	          textAlign: "center"        }
	      ];
	      
	      var mSettings = {
				workbook: {
					columns: aColumns,
					context: {},
				},
				dataSource: oAlertModel,
				fileName: ("Alerts.xlsx")
			};
			var oSpreadsheet = new sap.ui.export.Spreadsheet(mSettings);
			oSpreadsheet.build();
			
			return;

			var oExport = new Export({

				// Type that will be used to generate the content. Own ExportType's can be created to support other formats
				exportType: new ExportTypeCSV({
					separatorChar: ";"
				}),

				// Pass in the model created above
				models: oAlertModel,

				// binding information for the rows aggregation
				rows: {
					path: "/",
					filters: oFilters
				},
				// column definitions with column name and binding info for the content
				columns: [{
					name: Utils.geti18n(that, "tblColCode"),
					template: {
						content: "{Qmnum}"
					}
				}, {
					name: Utils.geti18n(that, "tblColTypeAlert"),
					template: {
						content: "{Qmart}"
					}
				}, {
					name: Utils.geti18n(that, "tblColUserStatus"),
					template: {
						content: "{StatUsTxt04}"
					}
				}, {
					name: Utils.geti18n(that, "tblColLocation"),
					template: {
						content: "{Tplnr}"
					}
				}, {
					name: Utils.geti18n(that, "tblColLocationDesc"),
					template: {
						content: "{Pltxt}"
					}
				}, {
					name: Utils.geti18n(that, "tblColEquipment"),
					template: {
						content: "{Equnr}"
					}
				}, {
					name: Utils.geti18n(that, "tblColEquipmentDesc"),
					template: {
						content: "{Eqktx}"
					}
				}, {
					name: Utils.geti18n(that, "tblColDesc"),
					template: {
						content: "{Qmtxt}"
					}
				}, {
					name: Utils.geti18n(that, "tblColPriority"),
					template: {
						content: "{Priokx}"
					}
				}, {
					name: Utils.geti18n(that, "tblColCreationDate"),
					template: {
						content: "{Qmdat}"
					}
				}, {
					name: Utils.geti18n(that, "tblColCreationHour"),
					template: {
						content: "{Mzeit}"
					}
				}, {
					name: Utils.geti18n(that, "tblColFailureType"),
					template: {
						content: "{QtxtCode}"
					}
				}, {
					name: Utils.geti18n(that, "tblColAssignedTec"),
					template: {
						content: "{Arbpl}"
					}
				}, {
					name: Utils.geti18n(that, "tblColAssignedTecDes"),
					template: {
						content: "{Ktext}"
					}
				}, {
					name: Utils.geti18n(that, "tblColOrder"),
					template: {
						content: "{Aufnr}"
					}
				}]
			});

			// download exported file
			oExport.saveFile().catch(function (oError) {
				MessageBox.error("Error al descargar el excel. ¡Es posible que el navegador no lo permita!\n\n" + oError);
			}).then(function () {
				oExport.destroy();
			});
		},
		
		setLegend: function(){
			var sLogedUserJobFunction = sap.ui.getCore().getModel("CurrentUser").getData().jobfunction;
			
			if (sLogedUserJobFunction === "SM" || sLogedUserJobFunction === "TM") {
				var oCalendarLegend = Storage.getAlertLegendSMTM(sap.ui.getCore().getModel("CurrentUser").getData().language);
			}else{
				var oCalendarLegend = Storage.getAlertLegend(sap.ui.getCore().getModel("CurrentUser").getData().language);
			}
			
			var oModel = new JSONModel(oCalendarLegend);
			this.getView().setModel(oModel, "LegendItems");
		},
		
		handleOpenLegend: function(oEvent){
			var oSource = oEvent.getSource();

			if (!this._oLegendPopover) {
				Fragment.load({
					id: "LegendFragAlert",
					name: "CFG.AssetsManagement.view.alertFragments.AlertLegend",
					controller: this
				}).then(function(oPopoverContent){
					this._oLegendPopover = oPopoverContent;
					this.getView().addDependent(this._oLegendPopover);
					this._oLegendPopover.openBy(oSource);
				}.bind(this));
			} else if (this._oLegendPopover.isOpen()) {
				this._oLegendPopover.close();
			} else {
				this._oLegendPopover.openBy(oSource);
			}
		},

		/*       NAVEGACIÓN    */
		onNavToDetail: function (oEvent) {
			var iAlertCode = oEvent.getSource().getProperty("text");
			oRouter.navTo("AlertDetail", {
				ALERTID: iAlertCode
			});
		},

		/**
		 * Funcion para navegar al detalle de un aviso seleccionado desde la tabla
		 **/
		navToOrderDetail: function (oEvent) {
			//oBusy.open();
			//Recogemos los datos de la fila pulsada
			var oDataRow = oEvent.getSource().getBindingContext("Alerts").getObject();
			//Navegamos a la vista detalle
			oRouter.navTo("OrderDetail", {
				ORDERID: oDataRow.Aufnr
			});
		},

		goTo: function (oEvent) {
			var sViewName = oEvent.getSource().data("viewName");
			if(sViewName === "AlertCreation"){
				oRouter.navTo("AlertCreation", {
					DOCMEASURE: "null"
				});
			} else{
				oRouter.navTo(sViewName, true);	
			}
			
		},

		goToLaunchPad: function (oEvent) {
			oRouter.navTo("LaunchPad", true);
			that.clearAllDialogFilters();
		},

		onNavBack: function () {
			oRouter.navTo("LaunchPad", true);
			that.clearAllDialogFilters();
		},

		onLogOut: function () {
			Utils.logOut(that, oRouter);
			that.clearAllDialogFilters();
		},

		/* HEADER */
		onLanguageIcon: function (evt) {
			UserHandler.onLanguageIcon(that, evt);
		},

		onLanguageChange: function (evt) {
			UserHandler.onLanguageChange(that, evt);
			that._prepareCombobox();
			that.getView().byId("tituloHeader").setText(that.getView().getModel("i18n").getResourceBundle().getText("manageUsersTitle")); //sets header tittle
			that._getMatchCodes();
		},

	});

});