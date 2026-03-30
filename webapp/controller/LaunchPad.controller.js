sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/model/json/JSONModel",
	"sap/ui/model/Filter",
	"sap/ui/model/FilterOperator",
	"../utils/Utils",
	"../utils/UserHandler",
	"../utils/HanaConnections",
	"../utils/SAPConnections",
	"../model/formatter"
], function (Controller, JSONModel, Filter, FilterOperator, Utils, UserHandler, HanaConnections, SAPConnections, formatter) {
	"use strict";

	var that, oView, oRouter, oBusy;

	return Controller.extend("CFG.AssetsManagement.controller.LaunchPad", {
		onInit: function () {
			that = this;
			oView = that.getView();
			oBusy = this.byId("BusyDialog");
			that.getUsers();
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("LaunchPad").attachPatternMatched(that._onObjectMatched, this);
			formatter.setContext(this);
			Utils.loadFavoriteList();
		},

		_onObjectMatched: function () {
			Utils.setClock(that);
			that.loadHeader();
			// //Recogemos contadores de los tiles
			that.getDataCount(); //Recogemos contadores de los tiles
			that.loadDataPickList();  //Carga de picklist
			// // ST 10/05/2021 ini
			setInterval( function() {
	        	that.loadHeader();
	    	}.bind(this), 600000 );   // 600000 ms = 10 min 
			// // ST 10/05/2021 fin

		},
		
		loadHeader: function () {
			oView.byId("backButton").setVisible(false);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "appTitle"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
		},
		
		getUsers: function () {
			var fnSuccess = function (data) {
				var aUsers = data.results;

				var oModel = new JSONModel(aUsers);
				oModel.setSizeLimit(aUsers.length);
				oView.setModel(oModel, "Users");
				sap.ui.getCore().setModel(oModel, "Users");
			};

			var fnError = function (data) {
				oBusy.close();
			};


			//Filtro para traernos solo usuarios de la planta parametriza en el usuario que ejecuta la vista
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var aFilter = [(new Filter("PLANT", FilterOperator.EQ, oDataUser.plant))];

			HanaConnections.readTable("/User", fnSuccess, fnError, aFilter, "", "");
		},

		/****** CARGA DE DATOS ******/
		/**
		 * Funcion para las carga de las picklist de: Ubicaciones, Equipos y resto de datos de picklists
		 **/
		loadDataPickList: function () {
			var oCore = sap.ui.getCore();
			var oDataUser = oCore.getModel("CurrentUser").getData();
			oBusy.open();
			//INI MOD FGP 23.09.2020: Se agrega filtro UT´s de usuarios para solo recoger estas ubicaciones

			/** FGP DEL 23.09.2020 **/
			//Objeto con flags de control para revisar la finalizacion de la carga de las picklist
			// var oControlFlags = {
			// 	Location: false,
			// 	Equipment: false,
			// 	Rest: false

			// /** Funcion para verificar el objeto de control **/
			// var checkControlFlag = function () {
			// 	//Verificamos si estan todos los flags a true (indica que se han terminado todas las llamadas)
			// 	if (oControlFlags.Location && oControlFlags.Equipment)
			// 		oBusy.close();
			// };
			/** FGP DEL 23.09.2020 **/
			
			var fnSuccessEquipments = function (oDataEquip) {
				var oModel = new JSONModel(oDataEquip.results);
				oModel.setSizeLimit(oDataEquip.results.length);
				oCore.setModel(oModel, "Equipment");
				oBusy.close();
			};
			
			var fnErrorEquipments = function (error, response) {
				oBusy.close();
			};

			//Funcion success de lectura de Location
			var fnSuccessLocation = function (oDataLoc) {
				var oModel = new JSONModel(oDataLoc.results);
				oModel.setSizeLimit(oDataLoc.results.length);
				oCore.setModel(oModel, "Location");
				//FGP DEL 23.09.2020: oControlFlags.Location = true;
				//Verificamos si se han terminado de cargar todas las picklist
				//FGP DEL 23.09.2020: checkControlFlag();
				//INI ADD FGP 23.09.2020

				//Formamos filtro para picklist de equipos
				var aFilterEq = [(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))];
				//Solo recogeremos los equipos de las ubicaciones de las picklist
				for (var j = 0; j < oDataLoc.results; j++) {
					aFilterEq.push(new Filter("TPLNR", FilterOperator.EQ, oDataLoc.results[j].TPLNR));
				}

				//Lecutra a la tabla
				HanaConnections.readTable("/Equipement", fnSuccessEquipments, fnErrorEquipments, aFilter, "", "");
				//FIN ADD FGP 23.09.2020
			};

			//Funcion error de lectura
			var fnErrorLocation = function (error, response) {
				//FGP DEL oControlFlags.Location = true;
				//Verificamos si se han terminado de cargar todas las picklist
				//FGP DEL 23.09.2020: checkControlFlag();
				var aFilterEq = [
					(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
					(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
				];
				//Lecutra a la tabla de equipos
				HanaConnections.readTable("/Equipement", fnSuccessEquipments, fnErrorEquipments, aFilterEq, "", "");
			};
			
			//Filtros de usuario para recoger UTS
			var aFilter = [
				(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
			];

			for (var i = 0; i < oDataUser.location.length; i++) {
				aFilter.push(new Filter("TPLNR", FilterOperator.Contains, oDataUser.location[i]));
			}
			
			//Lectura a la tabla UTS
			HanaConnections.readTable("/Location", fnSuccessLocation, fnErrorLocation, aFilter, "", "");

			/** FGP DEL 23.09.2020
			// /**** Lectura de equipos ****/
			// //Funcion success de lectura
			// var fnSuccessEquipments = function (oDataEquip) {
			// 	var oModel = new JSONModel(oDataEquip.results);
			// 	oModel.setSizeLimit(oDataEquip.results.length);
			// 	oCore.setModel(oModel, "Equipment");
			// 	oControlFlags.Equipment = true;
			// 	//Verificamos si se han terminado de cargar todas las picklist
			// 	checkControlFlag();
			// };

			// var fnErrorEquipments = function (error, response) {
			// 	oControlFlags.Equipment = true;
			// 	//Verificamos si se han terminado de cargar todas las picklist
			// 	checkControlFlag();
			// };

			// //Lecutra a la tabla
			HanaConnections.readTable("/Equipement", fnSuccessEquipments, fnErrorEquipments, aFilter, "", "");
			/** FGP DEL 23.09.2020 **/
			//FIN MOD FGP 23.09.2020: Se agrega filtro UT´s de usuarios para solo recoger estas ubicaciones
		},
		
		cleanCadena: function(value) {
		 return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
		},
		/**
		 * Funcion para recoger los datos de los contadores asociados a los tiles
		 **/
		getDataCount: function () {
			var oCore = sap.ui.getCore();
			//Recogemos datos del usuario logueado
			var oDataCurrentUser = oCore.getModel("CurrentUser").getData();

			/*CONTADOR DE AVISOS*/
			var oTileAlert = oView.byId("idTileAppAlert");
			if (oTileAlert.getVisible()) {
				//oTileAlert.setBusy(true);
				oView.byId("ncNumberAlerts").setValue("?");
				var arrFilterAlert = [];
				//Filtro de ubicaciones tecnicas
				for (var i = 0; i < oDataCurrentUser.location.length; i++) {
					arrFilterAlert.push(new Filter("TUbicacion", FilterOperator.EQ, oDataCurrentUser.location[i]));
				}
				
				//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
				// //Filtro nombre usuario
				// arrFilterAlert.push(new Filter("PAutor", FilterOperator.EQ, oDataCurrentUser.user));
				//Filtro por el puesto de trabajo
				arrFilterAlert.push(new Filter("PAutor", FilterOperator.EQ, oDataCurrentUser.workspace[0]));
				//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
				
				//Filtro rol
				arrFilterAlert.push(new Filter("PRol", FilterOperator.EQ, oDataCurrentUser.jobfunction));
				
				//FJGS nuevo filtro de días por planta
				arrFilterAlert.push(new Filter("PDias", FilterOperator.EQ, oDataCurrentUser.PDias));

				//Filtro planta
				arrFilterAlert.push(new Filter("PPlanta", FilterOperator.EQ, oDataCurrentUser.plant));

				//Filtro idioma
				arrFilterAlert.push(new Filter("PLangu", FilterOperator.EQ, oDataCurrentUser.language));

				//Filtro de configuracion de la llamada a la RFC de SAP
				arrFilterAlert.push(new Filter("PParam", FilterOperator.EQ, 'IN'));

				/*Funcion success de lectura de avisos*/
				var fnSuccessAlert = function (oData) {
					var TPMVisible = sap.ui.getCore().getModel("CurrentUser").getData().TPMVisible
					//oTileAlert.setBusy(false);
					//Actualizamos contador
					
					var cardCount = 0;
					for(var iter = 0; iter< oData.results.length; iter++){
						if(oData.results[iter].Qmart === "T1" || oData.results[iter].Qmart === "T2" || oData.results[iter].Qmart === "T3"){
							cardCount++;
							if(oData.results[iter].Qmart === "T3" && TPMVisible){
								oData.results.splice(iter,1);
								iter--;
							}
						}
						
					}
					oView.byId("ncNumberAlerts").setValue(oData.results.length);
					oView.byId("ncNumberCards").setValue(cardCount);
				};

				var fnErrorAlert = function (error) {
					oTileAlert.setBusy(false);
					sap.ui.getCore().setModel(null, "Alerts");
				};

				//Lectura de los datos de SAP
				//NOTA: en lugar de realizar el count, aprovechamos la llamada para extraer los datos
				var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
				SAPConnections.get(oModel, "/ListaAvisoSet", arrFilterAlert, {}, fnSuccessAlert, fnErrorAlert);//"sap-statistics":true
			}

			/*CONTADOR DE ORDENES*/
			var oTileOrder = oView.byId("idTileAppOrder");
			if (oTileOrder.getVisible()) {
				//oTileOrder.setBusy(true);
				oView.byId("ncNumberOrders").setValue("?");
			var arrFilterOpenOrder = [];
			var arrFilterOrder = [];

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
			// if(sUserOngoingOrder !== null)
			// 	arrFilterOrder.push(new Filter("POrdenIniciada", FilterOperator.EQ, sUserOngoingOrder.toString())); //Añadir nuevo PParam
			
			var ListOpenOrders = null;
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
					oView.byId("ncNumberOrders").setValue(ListOpenOrders.length);
				}
				
			};

			/**Implementacion de llamada con error**/
			var fnErrorOrder = function (error) {
				oTileOrder.setBusy(false);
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
			fechaIni.setMonth(fechaIni.getMonth() - 12);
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
					oView.byId("ncNumberOrders").setValue(ListOpenOrders.length);
				}
			};
			
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/ListaOrdenSet", arrFilterOpenOrder, {}, fnSuccessOpenOrder, fnErrorOrder);
			}

		},
		
		
		/****** LANGUAGES ******/
		onLanguageIcon: function (evt) {
			UserHandler.onLanguageIcon(that, evt);
		},

		/****** NAVEGACIONES ******/
		goTo: function (oEvent) {
			var sViewName = oEvent.getSource().data("viewName");
			oRouter.navTo(sViewName, true);
		},
		
		goToCard: function (oEvent) {
			var sViewName = oEvent.getSource().data("viewName");
			var sColor = oEvent.getSource().data("color");
			var sMode = oEvent.getSource().data("mode");
			oRouter.navTo(sViewName, {
				COLOR: sColor, 
				MODE: sMode,
				ID: ' '
			});
		},

		goToLaunchPad: function (oEvent) {
			oRouter.navTo("LaunchPad", true);
		},

		onLogOut: function () {
			Utils.logOut(that, oRouter);
		}

	});
});