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
	"sap/ui/export/Spreadsheet",
	"../lib/xlsx.full.min",
	"../lib/FileSaver",
	"CFG/AssetsManagement/lib/exceljs"
], function (Controller, Fragment, DateFormat, Export, ExportTypeCSV, History, Filter, FilterOperator, JSONModel, MessageToast, MessageBox,
	unifiedLibrary, Utils, UserHandler, HanaConnections, SAPConnections, Storage, formatter, exportLibrary, Spreadsheet, XLSXv2, FileSaverv2, exceljs) {
	"use strict";
	
	var that, oView, oRouter, oDataCurrentUser;
	var oBusy, oFiltersDialog, deleteFavorite;
	var aGlobalFilters = [], oFilterUser = null, oFilterStop = null;
	var myArrayFilterSearch = null;
	var EdmType = exportLibrary.EdmType;
	var navFromNotif = false;
	var ListOpenOrders = null;
	//FJGS Esta variable indica el número de meses hacia atras donde buscar ordenes abiertas para el usuario logueado.
	//INC0341517
	var monthsToCheckOpenOrders = 12;
	var orderDetail = null;
	var alertDetail = null;
	var breakdownFileDetail = null;
	var logedUser = sap.ui.getCore().getModel("CurrentUser").getData().user;
	
	var sUserOngoingOrder = null;
	
	var bInitialLoad = true;	// nttData ACR - BR_HQ00004188 - Flag Global para controlar la primera carga de datos

	return Controller.extend("CFG.AssetsManagement.controller.OrderManagement", {

		/**
		 * Called when a controller is instantiated and its View controls (if available) are already created.
		 * Can be used to modify the View before it is displayed, to bind event handlers and do other one-time initialization.
		 * @memberOf CampoFrio.view.UserManagement
		 */
		formatter: formatter,

		onInit: function () {
			that = this;
			oView = that.getView();
			oBusy = this.byId("BusyDialog");
			oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			oFiltersDialog = this.byId("OrderFiltersDialog");
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			Utils.setClock(that);

			//Exclusivo de pantalla de listado:
			if (sap.ui.Device.system.desktop) {
				//Nota: seteamos row count mode a auto para que "calcule el numero de filas aprox visibles"
				oView.byId("tbOrder").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Auto);
			} else if (sap.ui.Device.system.tablet) {
				oView.byId("tbOrder").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tbOrder").setVisibleRowCount(6);
			} else if (sap.ui.Device.system.phone) {
				oView.byId("tbOrder").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tbOrder").setVisibleRowCount(6);
			}

			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("OrderManagement").attachPatternMatched(this.onObjectMatched, this);
			that.filterFavoriteList();
			if(sap.ui.getCore().getModel("CurrentUser").getData().BreakDown === true){
				var visblePhen = {
					"mode": true
				};	
			} else{
				var visblePhen = {
					"mode": false
				};	
			}
			var visbleModelPhen = new JSONModel(visblePhen);
			oView.setModel(visbleModelPhen, "visbleModelPhen");
		},

		/**
		 * Funcion del routing de la vista, se ejecuta cada vez que se navega a la misma
		 **/
		onObjectMatched: function () {
			oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			logedUser = sap.ui.getCore().getModel("CurrentUser").getData().user;
			that.loadHeader();
			that.setLegend();
			//FJGS 13/03/2021
			var oHistory = History.getInstance();
			if(oHistory.aHistory[oHistory.aHistory.length -1].includes("OrderDetail") && myArrayFilterSearch !== null){
				var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
				SAPConnections.get(oModel, "/ListaOrdenSet", myArrayFilterSearch, {}, that.filterSuccess, that.filterError);
			}else{
				myArrayFilterSearch = null;
				//that.loadInitialData();
				that.getUserOrderNotification();
			}
			if(navFromNotif){
				that.showUserNotif();
				navFromNotif = false;
			}
			sap.ui.getCore().setModel(null,"Workcenter");
			that.setModelPickList();
			that.clearColumnsSort();
			//Limpiamos barra de busqueda
			oView.byId("idSearchField").clear();
			orderDetail = null;
			alertDetail = null;
			breakdownFileDetail = null;
			
			if(sap.ui.getCore().getModel("CurrentUser").getData().BreakDown === true){
				var visblePhen = {
					"mode": true
				};	
			} else{
				var visblePhen = {
					"mode": false
				};	
			}
			var visbleModelPhen = new JSONModel(visblePhen);
			oView.setModel(visbleModelPhen, "visbleModelPhen");
			
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleAppOrder"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
		},

		setModelPickList: function () {
			/* carga de las picklists*/
			Utils.checkAndLoadPicklists([{
				code: "Location",
				table: "Location"
			}, {
				code: "Equipment",
				table: "Equipment"
			}, {
				code: "EO",
				table: "Picklists"
			}, {
				code: "CO",
				table: "Picklists"
			}, {
				code: "Workcenter",
				table: "Workcenter"
			}], that);
		},

		clearColumnsSort: function () {
			var aColumns = oView.byId("tbOrder").getColumns();
			for (var i in aColumns)
				aColumns[i].setSorted(false);
		},

		//**************       CARGA DE DATOS            **********//
		
		/**
		 * Funcion para cargar valores iniciales del listado
		 **/
		loadInitialData: function () {
			oBusy.open();
			
			bInitialLoad = true;	// nttData ACR - BR_HQ00004188 - Flag Global a true para volver a aplicar el filtro
			
			var that = this;
			var arrFilterOrder = [];
			var arrFilterOpenOrder = [];

			//Filtro de ubicaciones tecnicas
			for (var i = 0; i < oDataCurrentUser.location.length; i++) {
				arrFilterOrder.push(new Filter("TUbicacion", FilterOperator.EQ, oDataCurrentUser.location[i]));
				arrFilterOpenOrder.push(new Filter("TUbicacion", FilterOperator.EQ, oDataCurrentUser.location[i]));
			}
			
			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			// //Filtro nombre usuario
			// arrFilterOrder.push(new Filter("PUsuario", FilterOperator.EQ, oDataCurrentUser.user));
			//Filtro por el puesto de trabajo
			arrFilterOrder.push(new Filter("PUsuario", FilterOperator.EQ, oDataCurrentUser.workspace[0]));
			arrFilterOpenOrder.push(new Filter("PUsuario", FilterOperator.EQ, oDataCurrentUser.workspace[0]));
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace

			//Filtro rol
			arrFilterOrder.push(new Filter("PRol", FilterOperator.EQ, oDataCurrentUser.jobfunction));
			arrFilterOpenOrder.push(new Filter("PRol", FilterOperator.EQ, oDataCurrentUser.jobfunction));
			
			//FJGS nuevo filtro de días por planta
			arrFilterOrder.push(new Filter("PDias", FilterOperator.EQ, oDataCurrentUser.PDiasOrder));
			arrFilterOpenOrder.push(new Filter("PDias", FilterOperator.EQ, oDataCurrentUser.PDiasOrder));

			//Filtro planta
			arrFilterOrder.push(new Filter("PPlanta", FilterOperator.EQ, oDataCurrentUser.plant));
			arrFilterOpenOrder.push(new Filter("PPlanta", FilterOperator.EQ, oDataCurrentUser.plant));
			
			

			//Filtro de configuracion de la llamada a la RFC de SAP
			arrFilterOrder.push(new Filter("PParam", FilterOperator.EQ, 'IN'));
			
				//MERY Añadimos POrdenIniciada
			if(sUserOngoingOrder !== null)
				arrFilterOrder.push(new Filter("POrdenIniciada", FilterOperator.EQ, sUserOngoingOrder.toString())); //Añadir nuevo PParam
			
			ListOpenOrders = null;
			/**Implmentacion llamada correcta**/
			var fnSuccessOrder = function (oDataRet) {
				
				//Recorremos los resultados para formar atributo de fecha + hora  y poder ordenar la columna de fecha/hora correctamente
				for (var i = 0; i<oDataRet.results.length; i++){
					var nDate = oDataRet.results[i].Gstrp + oDataRet.results[i].Gsuzp;
					nDate = parseInt(nDate);
					oDataRet.results[i]["nCompleteDate"] = nDate;
				}
				if(ListOpenOrders === null){
					ListOpenOrders = oDataRet.results;
				}else{
					//that.clearColumnsSort();
					//Recogemos notificacion de ordenes para el campos status del listado
					for(var i = 0; i < oDataRet.results.length; i++){
						if (ListOpenOrders.find(function(o){return o.Aufnr === oDataRet.results[i].Aufnr}) == undefined) {
							ListOpenOrders.push(oDataRet.results[i]);	
						}
					}
					// ListOpenOrders = ListOpenOrders.concat(oDataRet.results);
					oView.byId("titleOrders").setText(Utils.geti18n(that, "titleTblOrder", [ListOpenOrders.length]));
					that.getOrderNotification(ListOpenOrders);
				}
			};

			/**Implementacion de llamada con error**/
			var fnErrorOrder = function (error) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error
				MessageBox.show(Utils.geti18n(that, "msgErrorOrderList"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titleAppOrder"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Lectura de los datos de SAP
			//NOTA: en lugar de realizar el count, aprovechamos la llamada para extraer los datos
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/ListaOrdenSet", arrFilterOrder, {}, fnSuccessOrder, fnErrorOrder);
			
			
			//FJGS 11042023 Hago una llamada más para traer las ordenes abiertas anteriores a los PDias
			arrFilterOpenOrder.push(new Filter("PParam", FilterOperator.EQ, 'BQ'));
			arrFilterOpenOrder.push(new Filter("TPuestoTrabajo", FilterOperator.EQ, oDataCurrentUser.workspace[0]));
			arrFilterOpenOrder.push(new Filter("TEstado", FilterOperator.EQ, 'I0001'));
			arrFilterOpenOrder.push(new Filter("TEstado", FilterOperator.EQ, 'I0002'));
			var fechaIni = new Date();
			fechaIni.setDate(fechaIni.getDate()-oDataCurrentUser.PDiasOrder-1);
			fechaIni.setMonth(fechaIni.getMonth()-monthsToCheckOpenOrders);
			var fechaHasta = new Date();
			fechaHasta.setDate(fechaHasta.getDate()-oDataCurrentUser.PDiasOrder-1);
			arrFilterOpenOrder.push(new Filter("PFechaDe", FilterOperator.EQ, formatter.dateToDateSAP(fechaIni)));
			arrFilterOpenOrder.push(new Filter("PFechaHasta", FilterOperator.EQ, formatter.dateToDateSAP(fechaHasta)));
			
			var fnSuccessOpenOrder = function (oDataRet) {
				//oView.byId("titleOrders").setText(Utils.geti18n(that, "titleTblOrder", [oDataRet.results.length]));
				//Recorremos los resultados para formar atributo de fecha + hora  y poder ordenar la columna de fecha/hora correctamente
				for (var i = 0; i<oDataRet.results.length; i++){
					var nDate = oDataRet.results[i].Gstrp + oDataRet.results[i].Gsuzp;
					nDate = parseInt(nDate);
					oDataRet.results[i]["nCompleteDate"] = nDate;
				}
				if(ListOpenOrders === null){
					ListOpenOrders = oDataRet.results;
				}else{
					//that.clearColumnsSort();
					//Recogemos notificacion de ordenes para el campos status del listado
					for(var i = 0; i < oDataRet.results.length; i++){
						if (ListOpenOrders.find(function(o){return o.Aufnr === oDataRet.results[i].Aufnr}) == undefined) {
							ListOpenOrders.push(oDataRet.results[i]);	
						}
					}
					// ListOpenOrders = ListOpenOrders.concat(oDataRet.results);
					oView.byId("titleOrders").setText(Utils.geti18n(that, "titleTblOrder", [ListOpenOrders.length]));
					that.getOrderNotification(ListOpenOrders);
				}
			};
			
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/ListaOrdenSet", arrFilterOpenOrder, {}, fnSuccessOpenOrder, fnErrorOrder);
		},
		
		// nttData ACR - BR_HQ00004188 - INICIO: Hacer un filtrado por Default a los resultados de las ordenes obtenidas en SAP
		_setDefaultFiltersInitialLoad: function () {
			
			// Seteamos los valeres del filtro dentro del formulario
			var aCOPicklistsOptionsActive = this.getView().getModel("CO").getData().filter(e => e.OPTION_ACTIVE === "1");
			var aCOCodesActive = aCOPicklistsOptionsActive.map(e => e.EXT_CODE);
			
			// Creamos el array de filtros
			var aDefaultFilters = [];
			for (var i = 0; i < aCOCodesActive.length; i++) {
				aDefaultFilters.push(new Filter("Auart", FilterOperator.EQ, aCOCodesActive[i]));
			}
			
			// Aplicamos los filtros Default
			this.getView().byId("tbOrder").getBinding("rows").filter(aDefaultFilters);
			
			// Seteamos el número de resultados que se muestran en la tabla
			var iOrdersFiltered = this.getView().byId("tbOrder").getBinding("rows").getCount();
			this.getView().byId("titleOrders").setText(Utils.geti18n(this, "titleTblOrder", [iOrdersFiltered]));
		},
		// nttData ACR - BR_HQ00004188 - FIN
		
		/**
		 * Funcion para recoger mis notificaciones de las ordenes almacenadas en HANNA
		 * NOTA: estos datos estan separados del backend SAP por decision funcional
		 * @oDataOrders: datos de las ordenes
		 **/
		getUserOrderNotification: function (oDataOrders) {
			var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData().user;
			
			var aOrders = [];
			aOrders.push(new Filter("ARBID", FilterOperator.EQ, oDataCurrentUser));
			
			if (oDataCurrentUser.length === 6 && oDataCurrentUser.substr(0,2) === "IB"){
				oDataCurrentUser = "IB0"+oDataCurrentUser.split("IB")[1];
				aOrders.push(new Filter("ARBID", FilterOperator.EQ, oDataCurrentUser));
			}

			/*Funcion exito de llamada*/
			var fnSuccess = function (oDataNotif) {
				if(oDataNotif.results.length > 0){
					sUserOngoingOrder = oDataNotif.results[0].AUFNR;
					//FJGS llamo a SAP para asegurar que la orden no se encuentre ya cerrada
					var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
					var oCallParameters = {
						"$expand": "OrdenToOperacion,OrdenToNotificacion,OrdenToTextoAmpliado,OrdenToDatosAnexo,OrdenToMaterial,OrdenToTextoAmpliadoNoti"
					};
					var fnSuccessDetail = function(oDataDetail){
						if(oDataDetail.OrdenToNotificacion.results.length>0){
							oDataDetail.OrdenToOperacion.results.forEach(function (oOpe){
								if(oOpe.Vornr === oDataNotif.results[0].VORNR && oOpe.StatSistCod.includes("I0009")){
									//FJGS mi operación ya está notificada
									var fnSuccessDelete = function(){
										//actualizo
										myArrayFilterSearch = null;
										this.loadInitialData();
									};
									var fnErrorDelete = function(){
										HanaConnections.deleteHana("/OrderNotification(AUFNR='"+oDataNotif.results[0].AUFNR+"',VORNR='"+oDataNotif.results[0].VORNR+"',ARBID='"+oDataNotif.results[0].ARBID+"')", fnSuccessDelete, fnErrorDelete);
									};
									HanaConnections.deleteHana("/OrderNotification(AUFNR='"+oDataNotif.results[0].AUFNR+"',VORNR='"+oDataNotif.results[0].VORNR+"',ARBID='"+oDataNotif.results[0].ARBID+"')", fnSuccessDelete, fnErrorDelete);
								}
							});
						}
					};
					SAPConnections.get(oModel, "/OrdenSet('" + sUserOngoingOrder + "')", [], oCallParameters, fnSuccessDetail, {});
				}else{
					sUserOngoingOrder = null;
				}
				that.loadInitialData();
			};

			/*Funcion error de la llamda*/
			var fnError = function (error) {
				//Error en la llamada
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error
				MessageBox.show(Utils.geti18n(that, "msgErrorOrderList"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titleAppOrder"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Llamada a HANA DB para recoger las notificaciones de las ordenes
			HanaConnections.readTable("/OrderNotification", fnSuccess, fnError, aOrders, "", "");
		},

		/**
		 * Funcion para recoger las notificaciones de las ordenes almacenadas en HANNA
		 * NOTA: estos datos estan separados del backend SAP por decision funcional
		 * @oDataOrders: datos de las ordenes
		 **/
		getOrderNotification: function (oDataOrders) {
			if (oDataOrders.length === 0) {
				//No hay ordenes no es necesario continuar con el proceso
				oBusy.close();
				return;
			}
			//Formamos array de filtro con las ordenes devueltas por sap
			var aOrders = [];
			for (var i in oDataOrders) {
				aOrders.push(new Filter("AUFNR", FilterOperator.EQ, oDataOrders[i].Aufnr));
			}

			/*Funcion exito de llamada*/
			var fnSuccess = function (oDataNotif) {
				//Asociamos el resultado de las notificaciones de las ordenes de hana con las propias ordenes devueltas por SAP anteriormente
				that.setNotifOrder(oDataOrders, oDataNotif.results);
				//FJGS 22-01-2021 guardo las notificaciones que sean de uno de mis grupos
				/*var aWorkcenters = sap.ui.getCore().getModel("Workcenter").getData();
				var myGroups = oDataCurrentUser.workspacegroup;
				if(myGroups.includes(",")){
					myGroups = myGroups.split(",");
				}else{
					myGroups = [myGroups];
				}
				var myWorkcenters = [];
				aWorkcenters.forEach(function(ob){
					for(var i = 0;i<myGroups.length;i++){
						if(ob.GROUP.includes(myGroups[i])){
							myWorkcenters.push(ob.ARBPL);
						}
					}
				});
				var aMyGroupNotif = oDataNotif.results.filter(function(ob){
					return myWorkcenters.indexOf(ob.ARBID)!== -1; 
				});
				aMyGroupNotif.forEach(function(ob){
					ob.START_DATE = ob.START_DATE.toLocaleString();
				});
				var oMyGroupNotif = new JSONModel(aMyGroupNotif);
				oView.setModel(oMyGroupNotif,"MyGroupNotif");*/
			};

			/*Funcion error de la llamda*/
			var fnError = function (error) {
				//Error en la llamada
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error
				MessageBox.show(Utils.geti18n(that, "msgErrorOrderList"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titleAppOrder"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Llamada a HANA DB para recoger las notificaciones de las ordenes
			HanaConnections.readTable("/OrderNotification", fnSuccess, fnError, aOrders, "", "");
			that.getAllOrderNotif();
		},
		
		//FJGS get all orders
		getAllOrderNotif: function(){
			//Formamos filtros para los usuarios recibidos
			var aFilterUser = [];
			/*Funcion success de la llamada*/
			var fnSuccess = function(oData){
				var aNotifOrder = oData.results;
				
				//FJGS 22-01-2021 guardo las notificaciones que sean de uno de mis grupos
				var aWorkcenters = sap.ui.getCore().getModel("Workcenter").getData();
				var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
				var myGroups = oDataCurrentUser.workspacegroup;
				if(myGroups.includes(",")){
					myGroups = myGroups.split(",");
				}else{
					myGroups = [myGroups];
				}
				var myWorkcenters = [];
				aWorkcenters.forEach(function(ob){
					for(var i = 0;i<myGroups.length;i++){
						if(ob.GROUP.includes(myGroups[i])){
							myWorkcenters.push(ob.ARBPL);
						}
					}
				});
				var aMyGroupNotif = aNotifOrder.filter(function(ob){
					return myWorkcenters.indexOf(ob.ARBID)!== -1; 
				});
				aMyGroupNotif.forEach(function(ob){
					ob.START_DATE = ob.START_DATE.toLocaleString();
				});
				var oMyGroupNotif = new JSONModel(aMyGroupNotif);
				oView.setModel(oMyGroupNotif,"MyGroupNotif");
			};
			
			/*Funcion error de la llamda*/
			var fnError = function(error){
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error
				MessageBox.show(Utils.geti18n(that, "msgErrorOrderList"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titleAppOrder"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};
			
			//Llamada a HANA DB para recoger las notificaciones de las ordenes
			HanaConnections.readTable("/OrderNotification", fnSuccess, fnError, aFilterUser, "", "");
						
		},

		/**
		 * Funcion para asignar las notificaciones (Hana) en las ordenes devueltas por SAP
		 * y colorear la fila segun corresponda por el usuario logueado
		 * @oDataOrder: datos de las ordenes de SAP
		 * @oDataNotif: datos de las notificaciones de ordenes de Hana
		 **/
		setNotifOrder: function (oDataOrder, oDataNotif) {
			//Recorremos las ordenes para setear en el atributo "Status" el valor que corresponda
			oDataNotif = oDataNotif.filter(function(ob){
				return ob.ARBID === oDataCurrentUser.workspace[0] || ob.ARBID === oDataCurrentUser.user; 
			});
			var nIndex;
			for (var i in oDataOrder) {
				//1) Si el ARBID es IBMANT* > color blanco
				if (( oDataCurrentUser.plant === "FB16" && oDataOrder[i].Arbid.includes("IBMANT")) 
				|| ( oDataCurrentUser.plant === "FB07" && oDataOrder[i].Arbid.includes("IBMANTEN"))
				|| ( oDataCurrentUser.plant === "FB11" && oDataOrder[i].Arbid.includes("EBMANTEN"))
				|| ( oDataCurrentUser.plant === "FB11" && oDataOrder[i].Arbid.includes("IBMANTEN"))
				|| ( oDataCurrentUser.plant === "FD01" && oDataOrder[i].Arbid.includes("IDO")) 
				|| ( oDataCurrentUser.plant === "FB02" && oDataOrder[i].Arbid.includes("IB02MANT"))
				|| ( oDataCurrentUser.plant === "FC03" && oDataOrder[i].Arbid.includes("ICDA"))
				|| ( oDataCurrentUser.plant === "FA05" && oDataOrder[i].Arbid.includes("IAJUST"))
				|| ( oDataCurrentUser.plant === "FA07" && oDataOrder[i].Arbid.includes("IACOCH"))
				|| ( oDataCurrentUser.plant === "FB03" && oDataOrder[i].Arbid.includes("IBADMON"))
				|| ( oDataCurrentUser.plant === "FB03" && oDataOrder[i].Arbid.includes("IBMANELE"))
				|| ( oDataCurrentUser.plant === "FB03" && oDataOrder[i].Arbid.includes("IBMANMEC"))
				|| ( oDataCurrentUser.plant === "FB03" && oDataOrder[i].Arbid.includes("IBPREVEN "))
				|| ( oDataCurrentUser.plant === "FB04" && oDataOrder[i].Arbid.includes("IBMANTEN"))
				|| ( oDataCurrentUser.plant === "FB04" && oDataOrder[i].Arbid.includes("IBPREVEN"))
				|| ( oDataCurrentUser.plant === "FB12" && oDataOrder[i].Arbid.includes("IBADMON"))
				|| ( oDataCurrentUser.plant === "FB12" && oDataOrder[i].Arbid.includes("IBENVASA"))
				|| ( oDataCurrentUser.plant === "FB12" && oDataOrder[i].Arbid.includes("IBFABRIC"))
				|| ( oDataCurrentUser.plant === "FB12" && oDataOrder[i].Arbid.includes("IBINSTAL"))
				|| ( oDataCurrentUser.plant === "FC04" && oDataOrder[i].Arbid.includes("ICAM"))
				|| ( oDataCurrentUser.plant === "FC01" && oDataOrder[i].Arbid.includes("ICIMALGN"))
				|| ( oDataCurrentUser.plant === "FC02" && oDataOrder[i].Arbid.includes("ICCOALGN"))
				|| ( oDataCurrentUser.plant === "FC05" && oDataOrder[i].Arbid.includes("ICCHALGN"))
				) {
					
					//Verificamos si hay alguna de las notificaiones de la orden coinciden con el usuario logueado
					var openNotifUser = false;
					for (var j in oDataNotif){
						//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
						// if (oDataNotif[j].AUFNR === oDataOrder[i].Aufnr && oDataNotif[j].ARBID === logedUser)
						if (oDataNotif[j].AUFNR === oDataOrder[i].Aufnr)
						//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
							openNotifUser = true;
					}
					
					//Verificamos si hay resultados (alguna notificacion corresponde)
					if (openNotifUser) {
						//3) ARBID viene relleno con otro valor que no sea IBMANT* y en la tabla de notificaciones existe un 
						//registro para esa orden y el usuario logado  > color verde
						oDataOrder[i]["Status"] = "Success";
						//Almacenamos el indice para mover la fila a la primera
						nIndex = i; 
						continue;
					}
					
					oDataOrder[i]["Status"] = "None";
					continue;
				} else if (oDataOrder[i].Arbid !== ""){
					//2 Si el ARBID viene relleno con otro valor que no sea IBMANT* > color amarillo ("por defecto")	
					oDataOrder[i]["Status"] = "Warning";
					//Verificamos si hay alguna de las notificaiones de la orden coinciden con el usuario logueado
					var openNotifUser = false;
					for (var j in oDataNotif){
						//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
						// if (oDataNotif[j].AUFNR === oDataOrder[i].Aufnr && oDataNotif[j].ARBID === logedUser)
						if (oDataNotif[j].AUFNR === oDataOrder[i].Aufnr && oDataNotif[j].ARBID === oDataCurrentUser.workspace[0])
						//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
							openNotifUser = true;
					}
					
					//Verificamos si hay resultados (alguna notificacion corresponde)
					if (openNotifUser) {
						//3) ARBID viene relleno con otro valor que no sea IBMANT* y en la tabla de notificaciones existe un 
						//registro para esa orden y el usuario logado  > color verde
						oDataOrder[i]["Status"] = "Success";
						//Almacenamos el indice para mover la fila a la primera
						nIndex = i; 
					}
					continue;
				}else if(oDataCurrentUser.plantsModel === "B"){
					//Verificamos si hay alguna de las notificaiones de la orden coinciden con el usuario logueado
					var openNotifUser = false;
					for (var j in oDataNotif){
						//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
						// if (oDataNotif[j].AUFNR === oDataOrder[i].Aufnr && oDataNotif[j].ARBID === logedUser)
						if (oDataNotif[j].AUFNR === oDataOrder[i].Aufnr)
						//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
							openNotifUser = true;
					}
					
					//Verificamos si hay resultados (alguna notificacion corresponde)
					if (openNotifUser) {
						//3) ARBID viene relleno con otro valor que no sea IBMANT* y en la tabla de notificaciones existe un 
						//registro para esa orden y el usuario logado  > color verde
						oDataOrder[i]["Status"] = "Success";
						//Almacenamos el indice para mover la fila a la primera
						nIndex = i; 
						continue;
					}
					
				}

				//4) Si el ARBID viene vacío > color gris
				if (oDataOrder[i].Arbid === "") {
					oDataOrder[i]["Status"] = "Indication01";
				}
			}
			
			//FJGS 28092021 ordeno de verde--narnaja--resto (en empate miro primero fecha de creación y despues numero)
			oDataOrder.sort(function(a,b){
				if(a.Status==="Success"){return -1;}
				if(b.Status==="Success"){return +1;}
				if(a.Status === "Warning" && b.Status !== "Warning"){return -1;}
				if(b.Status === "Warning" && a.Status !== "Warning"){return +1;}
				//if(a.Gltrp < b.Gltrp){return +1;}
				//if(a.Gltrp > b.Gltrp){return +1;}
				if(a.Aufnr < b.Aufnr){return +1;}
				if(a.Aufnr > b.Aufnr){return -1;}
				return 0;
			});
			
			//Si hay algun indice almacenado tenemos que mover esa fila a la primera posicion
			//FJGS 28092021 Lo quito para respetar el orden nuevo anterior
			/*if (nIndex !== undefined){
				var oRow = oDataOrder[nIndex];
				oDataOrder.splice(nIndex,1);
				oDataOrder.unshift(oRow);
			}*/
			
			//Setamos en la vista los datos de la orden
			var oOrderModel = new JSONModel(oDataOrder);
			oView.setModel(oOrderModel, "Orders");
			
			that.getCompleteBreakdown();
			
			// nttData ACR - BR_HQ00004188 - Debemos añadir un flag para verificar si estamos en la primera carga de datos
			if (bInitialLoad === true) {
				that._setDefaultFiltersInitialLoad();	// nttData ACR - BR_HQ00004188 - Llamamos a la nueva función que se encargará de asignar los filtros por Default a la hora de hacer el InitialLoad
				bInitialLoad = false;
			}
			
			//oView.byId("tbOrder").setVisibleRowCount(oDataOrder.length);
			
			this.KeepColumnSort();
			/*Nota:Calculo de filas visibles (rowCountModeAuto no funciona bien para esta version de librerias)*/
			var oTable = oView.byId("tbOrder");
			if (sap.ui.Device.system.desktop && oTable.getVisibleRowCountMode() === "Auto") {
				//1) Calculo de filas visibles partiendo del calculado en modo auto
				var nRows = oTable.getVisibleRowCount() - 1;
				//2) Cambiamos modo fixed para poder seteaer el numero de filas visibles
				oTable.setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				//3)Seteamos numero de filas visbles
				oTable.setVisibleRowCount(nRows);
			}
			oOrderModel.refresh();
			oBusy.close();
		},
		
		getCompleteBreakdown: function(ordersFilter){
			oBusy.open();
			var arraybreakdown = [];
			if(ordersFilter !== undefined){
				var modelOrder = ordersFilter;	
			} else{
				var modelOrder = oView.getModel("Orders").getData();	
			}
			
			for(var i = 0; i < modelOrder.length; i++){
				if(modelOrder[i].Auart === "PM10"){
					arraybreakdown.push(modelOrder[i].Qmnum);	
				}
				
			}
			var fnSuccess = function (data) {
				for(var o = 0; o < modelOrder.length; o++){
					for(var p = 0; p < data.length; p++){
						if(data[p] !== null){
							if(data[p].COMPLETED === "X"){
								if(data[p].ORDER_ID === modelOrder[o].Aufnr){
									modelOrder[o].completeForm = "Completed";	
								}
								
							}
						}
					}
				}
				 oView.getModel("Orders").refresh();	
				
			
			}
					
			
			var fnError = function (Err) {
				MessageBox.show(Utils.geti18n(that, "msgErrorCallBreakdownFile"), {
					icon: MessageBox.Icon.ERROR,
					actions: [MessageBox.Action.CLOSE],
					details: Err,
					contentWidth: "20%"
				});
				oBusy.close();	
				
			};
			HanaConnections.callAjax("/BreakdownFile.xsjs?UIARR=" + arraybreakdown, "GET", fnSuccess, fnError);
			
		},
		
		getOrderBreakdownFile: function(oEvent){
			var oPath = oEvent.getSource().oPropagatedProperties.oBindingContexts.Orders.sPath.split("/")[1];
			var orderRow = oView.getModel("Orders").getData()[oPath];
			
			oBusy.open();
			/*Funcion SUCCESS de la lectura del odata*/
			var fnSuccess = function (oDataOrder) {
					orderDetail = oDataOrder;
					that.getAlertDetail(oDataOrder.Qmnum);
			};

			/*Funcion de ERROR de la lectura del odata*/
			var fnError = function (error) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "msgErrorOrderDetail"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titleAppOrder"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};
			
			var oCallParameters = {
				"$expand": "OrdenToOperacion,OrdenToNotificacion,OrdenToTextoAmpliado,OrdenToDatosAnexo,OrdenToMaterial,OrdenToTextoAmpliadoNoti"
			};
			// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones
			
			//Realizamos Get
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/OrdenSet('" + orderRow.Aufnr + "')", [], oCallParameters, fnSuccess, fnError);
			
		},
		
		getAlertDetail: function (sAlertId) {
			//Funcion success de la llamada
			var fnSuccess = function (oDataAlert) {
			
				alertDetail = oDataAlert;	
				that.getBreakdownFileDetail(alertDetail);	
	
				
			};

			//Funcion error de la llamada
			var fnError = function (error, response) {
				oBusy.close();
				MessageBox.show(Utils.geti18n(that, "msgErrorOrderDetail"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titleAppOrder"),
					actions: [MessageBox.Action.CLOSE],
					contentWidth: "20%"
				});		
				
			};
			//Configuramos el expand
			var oCallParameters = {
				"$expand": "AvisosToPosicion,AvisosToTextoAmpliado,AvisosToDatosAnexo"
			};
			//Realizamos Get
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/AvisoSet('" + sAlertId + "')", [], oCallParameters, fnSuccess, fnError);
		},
		
		getBreakdownFileDetail: function(){
			oBusy.open();
			var fnSuccess = function (data) {
				oBusy.close();
				breakdownFileDetail = data[0];	
				that.editExcel();
			};
			var fnError = function (Err) {
				MessageBox.show(Utils.geti18n(that, "msgErrorBreakdownFile"), {
					icon: MessageBox.Icon.ERROR,
					actions: [MessageBox.Action.CLOSE],
					details: error,
					contentWidth: "20%"
				});
				oBusy.close();	
				
			};
			HanaConnections.callAjax("/BreakdownFile.xsjs?UID=" + alertDetail.Qmnum, "GET", fnSuccess, fnError);
			
		},
		
		
		editExcel: function () {
			var languajeUser = sap.ui.getCore().getModel("CurrentUser").getData().language;
			if(languajeUser === "ES"){
				var filePath = "./documents/PM10BreakdownsRegisterES.xlsx";		
			} else if(languajeUser === "FR"){
				var filePath = "./documents/PM10BreakdownsRegisterFR.xlsx";		
			} else if(languajeUser === "PT"){
				var filePath = "./documents/PM10BreakdownsRegisterPT.xlsx";		
			} else{
				var filePath = "./documents/PM10BreakdownsRegisterEN.xlsx";	
			}
			// var filePath = "./documents/PM10BreakdownsRegister.xlsx";
			var oReq = new XMLHttpRequest();
			oReq.open("GET", filePath, true);
			oReq.responseType = "arraybuffer";

			oReq.onload = function (e) {
				var arraybuffer = oReq.response;
				that.readAndWriteFile(arraybuffer);	// Llamamos a una función debido a que tenemos que hacer varios await y aqui no podemos
			}
			oReq.send();
		},
		
		// Función donde leeremos y reescribiremos los valores del Excel a modificar
		readAndWriteFile: async function (data) {
			
			var that = this;
			
			// Leemos el contenido del Excel con la libreria de exceljs
			var workbook = new ExcelJS.Workbook();
			await workbook.xlsx.load(data);
			
			// Llamamos a la logica para obtener los datos que hay que plasmar en el Excel
			var dataToExcel = that.prepareModelToExcelModifDown();
			
			// Creamos un bucle para editar los valores del objeto Workbook donde tenemos nuestro Excel
			// var languajeSheet = sap.ui.getCore().getModel("CurrentUser").getData().language;
			for(var i = 0; i < dataToExcel.length; i++)
				workbook.getWorksheet('Sheet1').getCell(dataToExcel[i].cell).value = dataToExcel[i].value;
				// workbook.getWorksheet(languajeSheet).getCell(dataToExcel[i].cell).value = dataToExcel[i].value;
			
			var buffer = await workbook.xlsx.writeBuffer();
			var blob = new Blob([buffer], {
				type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
			});
			this.sendModifiedExcelToUser(blob);
		},
		
		// Función donde enviaremos el documento modificado al usuario de la aplicación
		sendModifiedExcelToUser: function (blob) {
			
			var link = document.createElement('a');
            link.href = window.URL.createObjectURL(blob);
            // link.download = "PM10BreakdownsRegister_modificado";
             link.download = that.getFileName();
            link.click();
		},
		
		getFileName: function(){
			var modelOrder = orderDetail;
			var name = "";
			if(alertDetail !== null){
				name = alertDetail.Qmdat + "_" + modelOrder.Equnr + "_" + alertDetail.Qmnam + "_" + modelOrder.Vaplz + "_" +  modelOrder.Aufnr;
			}else{
			 	name = modelOrder.Equnr + "_" + modelOrder.Vaplz + "_" +  modelOrder.Aufnr;
			}
			return name;
		},
		
		prepareModelToExcelModifDown: function(){
			var modelOrdenToExcel = orderDetail;
			var hanaObjToSend = breakdownFileDetail;
			
			// nttData ACR - BR_PM10 - INICIO: Reacemos la lógica de asignación de datos
			var arrayDataToExcel = [];
			
			if (alertDetail === null) {
				arrayDataToExcel.push({value: " ", cell:  "B2"});
				arrayDataToExcel.push({value: " ", cell:  "B3"});
				arrayDataToExcel.push({value: " ", cell:  "B4"});
				arrayDataToExcel.push({value: " ", cell:  "B5"});
				arrayDataToExcel.push({value: " ", cell:  "B6"});
				arrayDataToExcel.push({value: " ", cell:  "B25"});
				arrayDataToExcel.push({value: " ", cell:  "B26"});
				arrayDataToExcel.push({value: " ", cell:  "B27"});
				arrayDataToExcel.push({value: " ", cell:  "B28"});
				arrayDataToExcel.push({value: " ", cell:  "B29"});
				arrayDataToExcel.push({value: " ", cell:  "B30"});
				arrayDataToExcel.push({value: " ", cell:  "B31"});
				arrayDataToExcel.push({value: " ", cell:  "E6"});
				arrayDataToExcel.push({value: " ", cell:  "H6"});
				arrayDataToExcel.push({value: " ", cell:  "I7"});
			}
			else {
				var aClosedOperations = alertDetail.AvisosToPosicion.results;
				if (aClosedOperations.length === 0) {
					arrayDataToExcel.push({value: " ", cell:  "B2"});
					arrayDataToExcel.push({value: " ", cell:  "B3"});
					arrayDataToExcel.push({value: " ", cell:  "B4"});
					arrayDataToExcel.push({value: " ", cell:  "B5"});
					arrayDataToExcel.push({value: " ", cell:  "B6"});
				}
				else {
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Urcod === "0001" ? "X" : " ", cell:  "B2"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Urcod === "0002" ? "X" : " ", cell:  "B3"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Urcod === "0004" ? "X" : " ", cell:  "B4"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Urcod === "0003" ? "X" : " ", cell:  "B5"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Urcod === "0005" ? "X" : " ", cell:  "B6"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0001" ? "X" : " ", cell:  "B39"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0002" ? "X" : " ", cell:  "B36"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0003" ? "X" : " ", cell:  "B25"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0004" ? "X" : " ", cell:  "B29"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0005" ? "X" : " ", cell:  "B27"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0006" ? "X" : " ", cell:  "B28"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0007" ? "X" : " ", cell:  "B26"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0008" ? "X" : " ", cell:  "B35"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0009" ? "X" : " ", cell:  "B34"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0010" ? "X" : " ", cell:  "B33"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0011" ? "X" : " ", cell:  "B30"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0012" ? "X" : " ", cell:  "B31"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0013" ? "X" : " ", cell:  "B32"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0014" ? "X" : " ", cell:  "B37"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fecod === "0015" ? "X" : " ", cell:  "B38"});
					
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Urstx, cell:  "D34"});
					arrayDataToExcel.push({value: aClosedOperations[aClosedOperations.length-1].Fetxt, cell:  "D26"});
				}
				
				arrayDataToExcel.push({value: this._formatR3Date(alertDetail.Ausvn) + " - " + this._formatR3Time(alertDetail.Auztv), cell:  "E6"});
				arrayDataToExcel.push({value: this._formatR3Date(alertDetail.Ausbs) + " - " + this._formatR3Time(alertDetail.Auztb), cell:  "H6"});
				arrayDataToExcel.push({value: alertDetail.Eauszt + "H", cell:  "I7"});
				//arrayDataToExcel.push({value: alertDetail.NameText, cell:  "E5"});
				arrayDataToExcel.push({value: this.getUserName(alertDetail.Qmnam), cell:  "E5"});
			}
			arrayDataToExcel.push({value: modelOrdenToExcel.Tplnr + " - " + modelOrdenToExcel.Pltxt, cell:  "B7"});
			arrayDataToExcel.push({value: modelOrdenToExcel.Eqktx, cell:  "B8"});
			arrayDataToExcel.push({value: modelOrdenToExcel.Ktext, cell:  "B10"});
			arrayDataToExcel.push({value: modelOrdenToExcel.CrKtext, cell:  "E4"});	// nttData ACR - BR_PM10 - Modificación en la que piden que en el Excel, Technical Name y Operator Name beban del mismo campo
			arrayDataToExcel.push({value: modelOrdenToExcel.Equnr, cell:  "F7"});
			arrayDataToExcel.push({value: modelOrdenToExcel.Aufnr, cell:  "I1"});
			arrayDataToExcel.push({value: this._formatR3Date(modelOrdenToExcel.Gstrp), cell:  "I3"});
			if(modelOrdenToExcel.OrdenToNotificacion.results.length > 0){
				if (modelOrdenToExcel.OrdenToNotificacion.results[0].Isdd !== "" && modelOrdenToExcel.OrdenToNotificacion.results[0].Isdz !== "") {
					arrayDataToExcel.push({value: this._formatR3Date(modelOrdenToExcel.OrdenToNotificacion.results[0].Isdd) + 
						" - " + 
						this._formatR3Time(modelOrdenToExcel.OrdenToNotificacion.results[0].Isdz), cell:  "I8"});
				}
				else {
					arrayDataToExcel.push({value: "", cell:  "I8"});
				}
				if (modelOrdenToExcel.OrdenToNotificacion.results[0].Iedd !== "" && modelOrdenToExcel.OrdenToNotificacion.results[0].Iedz !== "") {
					arrayDataToExcel.push({value: this._formatR3Date(modelOrdenToExcel.OrdenToNotificacion.results[0].Iedd) + 
						" - " + 
						this._formatR3Time(modelOrdenToExcel.OrdenToNotificacion.results[0].Iedz), cell:  "I9"});
				}
				else {
					arrayDataToExcel.push({value: "", cell:  "I9"});
				}
			// nttData ACR - BR_PM10 - FIN
				if(modelOrdenToExcel.OrdenToNotificacion.results[0].Ltxa1 !== ""){
					arrayDataToExcel.push({value: modelOrdenToExcel.OrdenToNotificacion.results[0].Ltxa1, cell:  "B22"});	
				} else{
					arrayDataToExcel.push({value: "", cell:  "B22"});	
				}
			} else{
				arrayDataToExcel.push({value: "", cell:  "I8"});
				arrayDataToExcel.push({value: "", cell:  "I9"});	
			}
			if(breakdownFileDetail !== null){
				
				arrayDataToExcel.push({value: hanaObjToSend.IMPLEMENTS_MA_CILA, cell:  "B40"});
				arrayDataToExcel.push({value: hanaObjToSend.IMPLEMENTS_PM, cell:  "B41"});
				arrayDataToExcel.push({value: hanaObjToSend.IMPLEMENTS_VISUAL_AIDS, cell:  "B42"});
				arrayDataToExcel.push({value: hanaObjToSend.IMPLEMENTS_POKA_YOKE, cell:  "B43"});
				arrayDataToExcel.push({value: hanaObjToSend.OPLS_TRAINING, cell:  "B44"});
				arrayDataToExcel.push({value: hanaObjToSend.OTHER, cell:  "B45"});
				arrayDataToExcel.push({value: hanaObjToSend.COMMENT, cell:  "C41"});
				var datePlanned = hanaObjToSend.PLANNED_DATE.substring(6, 8) + "/" + hanaObjToSend.PLANNED_DATE.substring(4, 6) + "/" + hanaObjToSend.PLANNED_DATE.substring(0, 4);
				arrayDataToExcel.push({value: datePlanned, cell:  "F47"});
				arrayDataToExcel.push({value: hanaObjToSend.RESPONSIBLE, cell:  "B46"});
				arrayDataToExcel.push({value: hanaObjToSend.PHENOM_WHAT, cell:  "D11"});
				arrayDataToExcel.push({value: hanaObjToSend.PHENOM_HOW, cell:  "D12"});
				arrayDataToExcel.push({value: hanaObjToSend.PHENOM_WHEN, cell:  "D13"});
				arrayDataToExcel.push({value: hanaObjToSend.PHENOM_WHERE, cell:  "D14"});
				arrayDataToExcel.push({value: hanaObjToSend.PHENOM_WHO, cell:  "D15"});
				arrayDataToExcel.push({value: hanaObjToSend.PHENOM_WHICH, cell:  "D16"});
				arrayDataToExcel.push({value: hanaObjToSend.PHENOM_DESCRIP, cell:  "B17"});
			}
			return arrayDataToExcel;		    
			
		},
		
		getUserName:function(id){
			var user;
			if(id !== undefined && id !== "" && id !== null){
				var oUserModelData = sap.ui.getCore().getModel("Users").getData();
				for(var i = 0; i < oUserModelData.length; i++){
					if(id === oUserModelData[i].USERNAME){
						user = 	oUserModelData[i].FIRSTNAME + " " + oUserModelData[i].LASTNAME;	
						break;
					}
					
				}
			}
			return user;
			
		},
		
		_formatR3Date: function (sDate) {
			
			return sDate.substring(6,8) + "/" + sDate.substring(4,6) + "/" + sDate.substring(0,4);
		},
		
		// Función que formatea una fecha en String HHmmSS a HH:mm:SS
		_formatR3Time: function (sTime) {
			
			return sTime.substring(0,2) + ":" + sTime.substring(2,4) + ":" + sTime.substring(4,6);
		},

		getOrders: function () {
			oBusy.open();
			var fnSuccess = function (data) {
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
		
		/**
		 * Funcion asociada al evento sincronizar de la tabla, recarga los datos inciales de la lista
		 **/
		synchronize: function(){
			myArrayFilterSearch = null;
			this.loadInitialData();
		},

		/***  FILTROS  ****/

		openFilter: function () {
			oFiltersDialog.open();
		},

		closeDialog: function () {
			oFiltersDialog.close();
		},

		filterGlobally: function () {
			/*var sSearch = oView.byId("idSearchField").getValue();
			
			/*if(sSearch !== ""){
				var oFilterDesc = new sap.ui.model.Filter({
					path: "Ktext",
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
				var oFilterFailure = new sap.ui.model.Filter({
					path: "failureTypedec",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterStatus = new sap.ui.model.Filter({
					path: "StatSistTxt04",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oCreationDate = new sap.ui.model.Filter({
					path: "Gstrp",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oCreationHour = new sap.ui.model.Filter({
					path: "Gsuzp",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oOrderCode = new sap.ui.model.Filter({
					path: "Aufnr",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oJob = new sap.ui.model.Filter({
					path: "Vaplz",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oJobDesc = new sap.ui.model.Filter({
					path: "CrKtextCab",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oOrderType = new sap.ui.model.Filter({
					path: "KurztextCod",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				aGlobalFilters = [oFilterDesc, oFilterUT, oFilterUTDesc, oFilterEquip, oFilterEquipDesc,
					oFilterFailure, oFilterStatus, oCreationDate, oCreationHour, oOrderCode, oJob, oJobDesc, oOrderType ];

				var aSumatory = [new sap.ui.model.Filter(aGlobalFilters, false)];
			}else{
				var aSumatory = [];
			}*/
			
			//MERY 09/03/2022 si mandan text*text filtrar por ambos terminos
			aGlobalFilters = [];
			var aSumatory = [];
			var sSearch = oView.byId("idSearchField").getValue();
			if(sSearch !== ""){
				var aColumns = [ "Ktext", "Tplnr", "Pltxt", "Equnr", "Eqktx", "failureTypedec" , "StatSistTxt04", "Gstrp", 
					"Gsuzp", "Aufnr", "Vaplz", "CrKtextCab", "KurztextCod"];
				aGlobalFilters = Utils.buildFilterGlobally(sSearch, aColumns, [] );
				aSumatory = [new sap.ui.model.Filter(aGlobalFilters, false)];
			}
			
			if(oFilterStop)
				aSumatory.push(oFilterStop);
			if(oFilterUser)
				aSumatory.push(oFilterUser);
			var aAllFiltersAND = new sap.ui.model.Filter(aSumatory, true);
			var allFilter = new sap.ui.model.Filter(aAllFiltersAND, false);
			that.byId("tbOrder").getBinding("rows").filter(allFilter);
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
			that.byId("tbOrder").getBinding("rows").filter(allFilter);
		},

		/**
		 * Boton para aplicar filtro local por usuario
		 **/
		filterByUser: function () {
			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			//var sLogedUser = sap.ui.getCore().getModel("CurrentUser").getData().user;
			var sLogedUser = oDataCurrentUser.workspace[0];
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
			oFilterUser = new sap.ui.model.Filter({
				path: "Arbid",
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
			that.byId("tbOrder").getBinding("rows").filter(allFilter);
		},

		/**
		 * Boton para limpiar filtros locales 
		 **/
		clearAllFilters: function () {
			that.byId("tbOrder").getBinding("rows").filter([]);
			aGlobalFilters = [];
			oFilterUser = null;
			oFilterStop = null;
			oView.byId("idSearchField").clear();
			
			// nttData ACR - BR_HQ00004188 - Seteamos el conteo de datos correcto
			this.getView().byId("titleOrders").setText(Utils.geti18n(this, "titleTblOrder", [this.getView().byId("tbOrder").getBinding("rows").getCount()]));
		},

		filterByOrder: function () { //"idStartDateFilter", "idEndDateFilter"
			//WFDFilter
				var aFilters = ["idDateFilter", "idOrderStatus", "idLocationFilter", "idEquipmentFilter",
					"idJob", "idOrderType","idWorkFinishDateFilter"
				];
			
			/*var aFilters = ["idDateFilter", "idOrderStatus", "idLocationFilter", "idEquipmentFilter",
				"idJob", "idOrderType"
			];*/
			for (var i in aFilters) {
				if (that.byId("idOrderFilter").getValue() !== "") {
					that.byId(aFilters[i]).setEnabled(false);
				} else {
					that.byId(aFilters[i]).setEnabled(true);
				}
			}
			//WFDFilter
			that.clearSomeDialogFilters(["idOrderStatus", "idLocationFilter", "idEquipmentFilter", "idJob", "idOrderType"], ["idDateFilter","idWorkFinishDateFilter"]);
			
		},
		
		KeepColumnSort: function(){
			var aColumns = oView.byId("tbOrder").getColumns();
			for(var i in aColumns)
				if (aColumns[i].getSorted()){
					var oSorter = new sap.ui.model.Sorter({    
						path: aColumns[i].getSortProperty(), 
						descending:  aColumns[i].getSortOrder() == "Ascending" ? false:true
						});
                    oView.byId("tbOrder").getBinding().sort(oSorter);
                    //oAlertModel.getColumns()[i].sort(oSorter)
				};
		},

		/**
		 * Funcion asociada al boton de la ventana de dialogo de filtros que inicia el proceso de búsqueda de avisos
		 * consultando a SAP
		 **/
		searchMultiFilter: function () {
			var sOrder = Utils.geti18n(that, 'txtOrder');
			if (that.byId("idOrderFilter").getValue() !== "" ||
				(that.byId("idDateFilter").getDateValue() && that.byId("idDateFilter").getSecondDateValue()) ||
				(that.byId("idWorkFinishDateFilter").getDateValue() && that.byId("idWorkFinishDateFilter").getSecondDateValue())){
				oBusy.open();
				
				
				//Formamos los filtros
				var arrFilter = [];
				var sParam = "BQ"; //Establecemos por defecto el valor BQ (parametro para la rfc de SAP)
				
				//Filtro de planta
				arrFilter.push(new Filter("PPlanta", FilterOperator.EQ, oDataCurrentUser.plant));
				arrFilter.push(new Filter("PUsuario", FilterOperator.EQ, oDataCurrentUser.workspace[0]));
				arrFilter.push(new Filter("PRol", FilterOperator.EQ, oDataCurrentUser.jobfunction));
				//FJGS nuevo filtro de días por planta
				arrFilter.push(new Filter("PDias", FilterOperator.EQ, oDataCurrentUser.PDiasOrder));
				//MERY TODO AÑADIR POrdenIniciada
				if(sUserOngoingOrder !== null)
					arrFilter.push(new Filter("POrdenIniciada", FilterOperator.EQ, sUserOngoingOrder.toString())); //Añadir nuevo PParam
				//Filtro para las fechas
				if (that.byId("idDateFilter").getDateValue()) {
					var sDateIni = formatter.dateToDateSAP(that.byId("idDateFilter").getDateValue());
					arrFilter.push(new Filter("PFechaDe", FilterOperator.EQ, sDateIni));
					var sDateEnd = formatter.dateToDateSAP(that.byId("idDateFilter").getSecondDateValue());
					arrFilter.push(new Filter("PFechaHasta", FilterOperator.EQ, sDateEnd));
				}
				// WFDFilter
				//Filtro para las fechas de finalizacion de trabajo
				if (that.byId("idWorkFinishDateFilter").getDateValue()) {
					var sWorkFinishDateIni = formatter.dateToDateSAP(that.byId("idWorkFinishDateFilter").getDateValue());
					arrFilter.push(new Filter("PFechFinnoDe", FilterOperator.EQ, sWorkFinishDateIni));
					var sWorkFinishDateEnd = formatter.dateToDateSAP(that.byId("idWorkFinishDateFilter").getSecondDateValue());
					arrFilter.push(new Filter("PFechFinnoHasta", FilterOperator.EQ, sWorkFinishDateEnd));
				}
				
				//Filtros para estado de la orden
				if (that.byId("idOrderStatus").getSelectedKeys().length > 0 && that.byId("idOrderStatus").getSelectedKeys()[0]!==""){
					var arrOrderStatys = that.byId("idOrderStatus").getSelectedKeys();
					for (var i = 0; i < arrOrderStatys.length; i++){
						arrFilter.push(new Filter("TEstado", FilterOperator.EQ, arrOrderStatys[i]));	
					}
				}
				//Filtro para ubicaciones
				if (that.byId("idLocationFilter").getSelectedKeys().length > 0 && that.byId("idLocationFilter").getSelectedKeys()[0]!==""){
					var arrLocation = that.byId("idLocationFilter").getSelectedKeys();
					for (var i = 0; i < arrLocation.length; i++){
						arrFilter.push(new Filter("TUbicacion", FilterOperator.EQ, arrLocation[i]));	
					}
				}
				//Filtro para equipos
				if (that.byId("idEquipmentFilter").getSelectedKeys().length > 0 && that.byId("idEquipmentFilter").getSelectedKeys()[0]!==""){
					var arrEquipment = that.byId("idEquipmentFilter").getSelectedKeys();
					for (var i = 0; i < arrEquipment.length; i++){
						arrFilter.push(new Filter("TEquipo", FilterOperator.EQ, arrEquipment[i]));	
					}
				}
				//Filtro para puestos de trabajo
				if (that.byId("idJob").getSelectedKeys().length > 0 && that.byId("idJob").getSelectedKeys()[0]!==""){
					var arrWorkSpace = that.byId("idJob").getSelectedKeys();
					for (var i = 0; i < arrWorkSpace.length; i++){
						arrFilter.push(new Filter("TPuestoTrabajo", FilterOperator.EQ, arrWorkSpace[i]));	
					}
				}
				//Filtro para clase de orden
				if (that.byId("idOrderType").getSelectedKeys().length > 0 && that.byId("idOrderType").getSelectedKeys()[0]!==""){
					var arrOrderType = that.byId("idOrderType").getSelectedKeys();
					for (var i = 0; i < arrOrderType.length; i++){
						arrFilter.push(new Filter("TTipo", FilterOperator.EQ, arrOrderType[i]));	
					}
				}
				//Filtro para numero de orden
				if (that.byId("idOrderFilter").getValue() !== ""){
					var sAlert = that.byId("idOrderFilter").getValue();
					arrFilter.push(new Filter("POrden", FilterOperator.EQ, sAlert));
					//Al buscar por id de aviso cambiamos el parametro de entrada en SAP
					sParam = "OR";
				}
				
				//Filtro para el parametro de entrada de la configuracion de la RFC
				arrFilter.push(new Filter("PParam", FilterOperator.EQ, sParam));
				
				//Realizamos Get
				var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
				myArrayFilterSearch = arrFilter;
				SAPConnections.get(oModel, "/ListaOrdenSet", arrFilter, {}, that.filterSuccess, that.filterError);
			}else{
				MessageBox.warning(Utils.geti18n(that, 'msgErrorOrderFilters'));
			}
		},
		
		/**
		 * Funcion de retorno success al realizar la llamada desde la ventana de dialogo
		 **/
		filterSuccess: function(oDataFilter){
			if (oDataFilter.results.length>0){
				oView.byId("titleOrders").setText(Utils.geti18n(that, "titleTblOrder", [oDataFilter.results.length]));
				//Recogemos notificacion de ordenes para el campos status del listado
				that.getOrderNotification(oDataFilter.results);
				oFiltersDialog.close();
				that.clearColumnsSort();
				// that.getCompleteBreakdown(oDataFilter.results);
			}else{
				//No hay resultados con los filtros aplicados
				MessageBox.information(Utils.geti18n(that, 'msgNoResultSearch'));
				oBusy.close();
			}
		},
		
		/**
		 * Funcion de retorno error al realizar la llamada desde la ventana de dialogo
		 **/
		filterError: function(error, response){
			oBusy.close();
		},
		
		enableAllFilters: function (bEnable) {
			// WFDFilter
			var aFilters = ["idDateFilter", "idWorkFinishDateFilter","idOrderStatus", "idLocationFilter", "idEquipmentFilter",
				"idJob", "idOrderType", "idOrderFilter"
			];
			
			/*var aFilters = ["idDateFilter","idOrderStatus", "idLocationFilter", "idEquipmentFilter",
				"idJob", "idOrderType", "idOrderFilter"
			];*/
			for (var i in aFilters)
				that.byId(aFilters[i]).setEnabled(bEnable);
		},

		clearSomeDialogFilters: function (aFiltersMultiSelect, aFilterInput) {
			for (var i in aFiltersMultiSelect)
				that.byId(aFiltersMultiSelect[i]).removeAllSelectedItems();
			for (var j in aFilterInput)
				that.byId(aFilterInput[j]).setValue("");
		},

		clearAllDialogFilters: function () {
			// WFDFilter
			var aFilters = ["idDateFilter", "idOrderFilter", "idWorkFinishDateFilter"];
			
			//var aFilters = ["idDateFilter", "idOrderFilter"];
			var aMultiFilters = ["idOrderStatus", "idLocationFilter", "idEquipmentFilter", "idJob", "idOrderType"];
			for (var i in aFilters)
				that.byId(aFilters[i]).setValue("");
			for (var i in aMultiFilters)
				that.byId(aMultiFilters[i]).removeAllSelectedItems();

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
		 
		 
		 
		 
		 
		 
		 
		 
		 saveSearch: function () {
			var sUserId = sap.ui.getCore().getModel("CurrentUser").getData().userID;
			var bFound = false;
			var oFavoriteSearch = {
				userid: sUserId,
				searchName: "orderSearch",
				aSearchInputs: []
			};

			var aFilters = ["idOrderStatus", "idLocationFilter", "idEquipmentFilter", "idJob", "idOrderType"];
			for (var i in aFilters)
				oFavoriteSearch.aSearchInputs.push({
					PROPERTY: aFilters[i],
					VALUE: that.byId(aFilters[i]).getSelectedKeys()
				});

			oFavoriteSearch.aSearchInputs.push({
				PROPERTY: "idDateFilter",
				VALUE: that.byId("idDateFilter").getValue()
			});
			// WFDFilter
			oFavoriteSearch.aSearchInputs.push({
				PROPERTY: "idWorkFinishDateFilter",
				VALUE: that.byId("idWorkFinishDateFilter").getValue()
			});
			
			oFavoriteSearch.aSearchInputs.push({
				PROPERTY: "idOrderFilter",
				VALUE: that.byId("idOrderFilter").getValue()
			});
			for (var i in oFavoriteSearch.aSearchInputs)
				if (oFavoriteSearch.aSearchInputs.VALUE !== "" && oFavoriteSearch.aSearchInputs.VALUE !== null)
					bFound = true;
			if (bFound) {
				oBusy.open();
				var fnSuccess = function (data) {
					MessageBox.success(Utils.geti18n(that, 'msgSuccessSearchSaved'));
					oBusy.close();
				};

				var fnError = function (data) {
					MessageBox.error(Utils.geti18n(that, 'msgErrorSearchSaved'));
					oBusy.close();
				};

				HanaConnections.callAjax("/FavoriteSearch.xsjs", "POST", fnSuccess, fnError, JSON.stringify(oFavoriteSearch));
			}
		},

		loadFavoriteSearch: function () {
			oBusy.open();

			var fnSuccess = function (data) {
				for (var i in data) {
					if(data[i].VALUE === "")continue;
					if (data[i].PROPERTY === "idDateFilter" || data[i].PROPERTY === "idOrderFilter" || data[i].PROPERTY === "idWorkFinishDateFilter") // WFDFilter :
						oView.byId(data[i].PROPERTY).setValue(data[i].VALUE);
					if (data[i].PROPERTY === "idOrderStatus" || data[i].PROPERTY === "idLocationFilter" || data[i].PROPERTY === "idEquipmentFilter" || data[i].PROPERTY ===
						"idJob" || data[i].PROPERTY === "idOrderType")
						oView.byId(data[i].PROPERTY).addSelectedKeys(data[i].VALUE.split(","));

					if (data[i].PROPERTY === "idOrderFilter" && data[i].VALUE !== "")
						that.filterByOrder();
					else
						that.enableAllFilters();
				}

				oBusy.close();
			};

			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUserDetail'));
				oBusy.close();
			};

			HanaConnections.callAjax("/FavoriteSearch.xsjs?UID=" + sap.ui.getCore().getModel("CurrentUser").getData().userID + "&SEARCHNAME=" + "orderSearch", "GET", fnSuccess, fnError);
		},
		 
		 
		 
		 
		 
		 
		 
		 
		 
		 
		 
		 
		 
		 
		 
		 
		 
		saveSearch: function (filterName) {
			var sUserId = sap.ui.getCore().getModel("CurrentUser").getData().userID;
			var bFound = false;
			var oFavoriteSearch = {
				userid: sUserId,
				searchName: "orderSearch",
				filterName: filterName,
				aSearchInputs: []
			};

			var aFilters = ["idOrderStatus", "idLocationFilter", "idEquipmentFilter", "idJob", "idOrderType"];
			for (var i in aFilters)
				oFavoriteSearch.aSearchInputs.push({
					PROPERTY: aFilters[i],
					VALUE: that.byId(aFilters[i]).getSelectedKeys()
				});

			oFavoriteSearch.aSearchInputs.push({
				PROPERTY: "idDateFilter",
				VALUE: that.byId("idDateFilter").getValue()
			});
			// WFDFilter
			oFavoriteSearch.aSearchInputs.push({
				PROPERTY: "idWorkFinishDateFilter",
				VALUE: that.byId("idWorkFinishDateFilter").getValue()
			});
			
			oFavoriteSearch.aSearchInputs.push({
				PROPERTY: "idOrderFilter",
				VALUE: that.byId("idOrderFilter").getValue()
			});
			for (var i in oFavoriteSearch.aSearchInputs)
				if (oFavoriteSearch.aSearchInputs.VALUE !== "" && oFavoriteSearch.aSearchInputs.VALUE !== null)
					bFound = true;
			if (bFound) {
				oBusy.open();
				var fnSuccess = function (data) {
					MessageBox.success(Utils.geti18n(that, 'msgSuccessSearchSaved'));
					oBusy.close();
					that.reloadFavoriteList();
				};

				var fnError = function (data) {
					MessageBox.error(Utils.geti18n(that, 'msgErrorSearchSaved'));
					oBusy.close();
				};

				HanaConnections.callAjax("/FavoriteSearch.xsjs", "POST", fnSuccess, fnError, JSON.stringify(oFavoriteSearch));
			}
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
				that.clearAllDialogFilters();
				for (var i in data) {
					if(data[i].VALUE === "")continue;
					if (data[i].PROPERTY === "idDateFilter" || data[i].PROPERTY === "idOrderFilter" || data[i].PROPERTY === "idWorkFinishDateFilter") // WFDFilter :
						oView.byId(data[i].PROPERTY).setValue(data[i].VALUE);
					if (data[i].PROPERTY === "idOrderStatus" || data[i].PROPERTY === "idLocationFilter" || data[i].PROPERTY === "idEquipmentFilter" || data[i].PROPERTY ===
						"idJob" || data[i].PROPERTY === "idOrderType")
						oView.byId(data[i].PROPERTY).addSelectedKeys(data[i].VALUE.split(","));

					if (data[i].PROPERTY === "idOrderFilter" && data[i].VALUE !== "")
						that.filterByOrder();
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
			HanaConnections.callAjax("/FavoriteSearch.xsjs?UID=" + sUserId + "&SEARCHNAME=" + "orderSearch" + "&FILTERNAME=" + filterName, "GET", fnSuccess, fnError);
		},
		filterFavoriteList: function () {
			var favoriteList = sap.ui.getCore().getModel("FavoriteSearchs").getData();
			var i = 0;
			var mySearchFavorites = [];
			while(favoriteList[i]){
				if(favoriteList[i].SEARCHNAME === "orderSearch"){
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
			var oOrderModel = this.getView().getModel("Orders").getData();
			oOrderModel = JSON.parse(JSON.stringify(oOrderModel));
			oOrderModel.forEach(function(o){
				o.Gsuzp = o.Gsuzp.replace(/^(\d{2})(\d{2})(\d{2})$/, '$1:$2:$3');
			});
			var aColumns = [];
			aColumns.push({
					label: Utils.geti18n(that, "lblStop"),
						property: "Msaus",
						textAlign: "center"
				}); 
				aColumns.push({
					label: Utils.geti18n(that, "tblColOrderCode"),
						property: "Aufnr",
						textAlign: "center"
				}); 
				aColumns.push({
					label: Utils.geti18n(that, "tblColLocation"),
						property: ['Tplnr', 'Pltxt'],
						template: '{0} - {1}',
						textAlign: "center"
				}); 
				aColumns.push({
					label: Utils.geti18n(that, "tblColEquipment"),
						property: ['Equnr', 'Eqktx'],
						template: '{0} - {1}',
						textAlign: "center"
				}); 
				aColumns.push({
					label: Utils.geti18n(that, "tblColDesc"),
						property: "Ktext",
						textAlign: "center"
				}); 
				aColumns.push({
					label: Utils.geti18n(that, "tblColUserJob"),
						property: ['Vaplz', 'CrKtextCab'],
						template: '{0} - {1}',
						textAlign: "center"
				}); 
				/*aColumns.push({
					label: Utils.geti18n(that, "tblColStart"),
					
						property: ['Gstrp', 'Gsuzp'],
						template: '{0} - {1}',
						textAlign: "center",
	          			textAlign: "center"
							
				}); */
				aColumns.push({
		          label: Utils.geti18n(that, "tblColStartDate"),
		          property: "Gstrp",
				  type: EdmType.Date,
		          inputFormat: 'yyyymmdd',
		          textAlign: "center"
				}); 
		        aColumns.push({
		          label: Utils.geti18n(that, "tblColStartHour"),
		          property: "Gsuzp",
		          textAlign: "center"
		        }); 
				aColumns.push({
					label: Utils.geti18n(that, "tblColFailureType"),
						property: "KurztextCod",
						textAlign: "center"
				}); 
				aColumns.push({
					label: Utils.geti18n(that, "tblColUserStatus"),
						property: "StatSistTxt04",
						textAlign: "center"
				});
			

			var mSettings = {
			workbook: {
				columns: aColumns,
				context: {},
			},
			dataSource: oOrderModel,
			fileName: ("Orders.xlsx")
			};
			var oSpreadsheet = new sap.ui.export.Spreadsheet(mSettings);
			oSpreadsheet.build();
		},

		/****  NAVEGACIÓN  ****/
		onNavToDetail: function (oEvent) {
			var iOrderCode = oEvent.getSource().getProperty("text");
			//FJGS 27/03/2023 Almacenamos en navFromNotif true si la navegación se realiza desde el fragment de operaciones en curso
			navFromNotif = oEvent.getSource().getParent().getParent().getParent().getId().includes("CurrentOrderNotif");
			oRouter.navTo("OrderDetail", {
				ORDERID: iOrderCode
			});
		},

		goTo: function (oEvent) {
			var sViewName = oEvent.getSource().data("viewName");
			oRouter.navTo(sViewName, true);
			
		},

		goToLaunchPad: function (oEvent) {
			that.clearAllDialogFilters();
			oRouter.navTo("LaunchPad", true);
		},

		onNavBack: function () {
			that.clearAllDialogFilters();
			UserHandler.onNavBack(that);
		},

		onLogOut: function () {
			that.clearAllDialogFilters();
			Utils.logOut(that, oRouter);
		},

		/****  HEADER  ****/
		onLanguageIcon: function (evt) {
			UserHandler.onLanguageIcon(that, evt);
		},

		onLanguageChange: function (evt) {
			UserHandler.onLanguageChange(that, evt);
			that._prepareCombobox();
			that.getView().byId("tituloHeader").setText(that.getView().getModel("i18n").getResourceBundle().getText("manageUsersTitle")); //sets header tittle
			that._getMatchCodes();
		},
		
		showUserNotif: function(evt){
			var oCurrentOrderNotifDialog = this.byId("CurrentOrderNotif");
			oCurrentOrderNotifDialog.open();
		},
		handleCloseDialogButton: function(oEvent){
			var oCurrentOrderNotifDialog = this.byId("CurrentOrderNotif");
			oCurrentOrderNotifDialog.close();
		},
		
		setLegend: function(){
			var oCalendarLegend = Storage.getOrderLegend(sap.ui.getCore().getModel("CurrentUser").getData().language);
			var oModel = new JSONModel(oCalendarLegend);
			this.getView().setModel(oModel, "LegendItems");
		},
		
		handleOpenLegend: function(oEvent){
			var oSource = oEvent.getSource();

			if (!this._oLegendPopover) {
				Fragment.load({
					id: "LegendFragOrder",
					name: "CFG.AssetsManagement.view.orderFragments.OrderLegend",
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
		
		/**CARGA DATOS DUMMY BORRAR**/
		loadHardcodeInfo: function () {
			var aData = [{
				orderCode: "401369505",
				orderType: "PM10",
				status: "Abierto",
				location: "FB16-LON-SP1-LC05",
				locdesc: "LONCHEADO COCIDOS LINEA 5",
				equipment: "28913",
				equidesc: "CARGADOR MIF PELADO PIEZAS AT-1500_1462",
				text: "NO SUBE LA MESA",
				creationDate: "04/06/2020",
				creationHour: "12:22:24",
				failureType: "",
				failureTypedec: "",
				stop: "X",
				job: "IB01678",
				jobdesc: "TOMAS GÓMEZ CARRILLO",
				notified: "Yes",
				notificationcode: "10959692"
			}, {
				orderCode: "401369013",
				orderType: "PM02",
				status: "Abierto",
				location: "FB16-LON-SP1-LC04",
				locdesc: "LONCHEADO COCIDOS LINEA 4",
				equipment: "28953",
				equidesc: "CARGADOR TAVIL PICK&PLACE 3 PIP001_5061",
				text: "NO FUNCIONAN LAS CINTAS DE LAS ARAÑAS PO",
				creationDate: "03/06/2020",
				creationHour: "17:31:34",
				failureType: 5,
				failureTypedec: "Mecánico",
				stop: "X",
				job: "IB01678",
				jobdesc: "TOMAS GÓMEZ CARRILLO",
				notified: "No",
				notificationcode: "10959249"
			}, {
				orderCode: "401369767",
				orderType: "PM02",
				status: "Liberado",
				location: "FB16-LON-SP1-LC04",
				locdesc: "LONCHEADO COCIDOS LINEA 4",
				equipment: "28956",
				equidesc: "CERRADORA DE CAJAS TAVIL CRD122_5040",
				text: "SE ATASCAN LAS CAJAS A LA SALIDA DE LA C",
				creationDate: "03/06/2019",
				creationHour: "14:40:35",
				failureType: 5,
				failureTypedec: "Mecánico",
				stop: "X",
				job: "IB04269",
				jobdesc: "ALBERTO LOPEZ SORDO",
				notified: "No",
				notificationcode: "10959855"
			}, {
				orderCode: "401369011",
				orderType: "PM02",
				status: "Cerrado",
				location: "FB16-LON-SP1-LC04",
				locdesc: "LONCHEADO COCIDOS LINEA 4",
				equipment: "28951",
				equidesc: "CARGADOR TAVIL PICK&PLACE 1 PIP001_5059",
				text: "SE HA QUEDADO BLOQUEADA LA PANTALLA DE L",
				creationDate: "03/06/2019",
				creationHour: "17:40:32",
				failureType: 5,
				failureTypedec: "Mecánico",
				stop: "",
				job: "IB07395",
				jobdesc: "JESUS ENRIQUE SANTAMARIA BALBAS",
				notified: "No",
				notificationcode: "10959247"
			}, {
				orderCode: "401369041",
				orderType: "PM02",
				status: "Cerrado",
				location: "FB16-LON-SP1-LC04",
				locdesc: "LONCHEADO COCIDOS LINEA 4",
				equipment: "28963",
				equidesc: "ENVASADORA MULTIVAC R-525_217327",
				text: "VALOR NOMINAL DE VACIO NO ALCANZADO",
				creationDate: "19/01/2019",
				creationHour: "00:02:19",
				failureType: 5,
				failureTypedec: "Mecánico",
				stop: "",
				job: "IBMANT01",
				jobdesc: "MANTENIMIENTO",
				notified: "No",
				notificationcode: "10959352"
			}];
			var oModelOrders = new JSONModel(aData);
			oView.setModel(oModelOrders, "Orders");

			oView.byId("title").setText(Utils.geti18n(that, "titleTblOrder") + " ( " + aData.length + " )");
		}

	});

});