sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/model/json/JSONModel",
	"../utils/Utils",
	"../utils/UserHandler",
	"../utils/HanaConnections"
], function (Controller, JSONModel, Utils, UserHandler, HanaConnections) {
	"use strict";
	
	var that, oView, oRouter, oBusy;
	
	return Controller.extend("CFG.AssetsManagement.controller.WarehouseMenu", {
		onInit: function () {
			that = this; 
			oView = that.getView();
			oBusy = this.byId("BusyDialog");
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("WarehouseMenu").attachPatternMatched(that._onObjectMatched, this);
			that.loadDataPickList();
		}, 
		
		_onObjectMatched: function(){
			Utils.setClock(that);
			that.loadHeader();
		},
		
		loadHeader: function(){
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleAppWarehouse"));
			var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			oView.byId("idUserHeader").setText(oDataCurrentUser.name);
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"),"CurrentUser");
		},

		
		/****** CARGA DE DATOS ******/
		/**
		 * Funcion para las carga de las picklist de: Ubicaciones, Equipos y resto de datos de picklists
		 **/
		loadDataPickList: function(){
			var oCore = sap.ui.getCore();
			oBusy.open();
			//Objeto con flags de control para revisar la finalizacion de la carga de las picklist
			var oControlFlags = {
				Location: false,
				Equipment: false,
				Rest: false
			};
			
			/** Funcion para verificar el objeto de control **/
			var checkControlFlag = function(){
				//Verificamos si estan todos los flags a true (indica que se han terminado todas las llamadas)
				if (oControlFlags.Location && oControlFlags.Equipment)
					oBusy.close();
			};
			
			/**** Lectura de ubicaciones ****/
			//Funcion success de lectura
			var fnSuccessLocation = function(oDataLoc){
				var oModel = new JSONModel(oDataLoc.results);
				oModel.setSizeLimit(oDataLoc.results.length);
				oCore.setModel(oModel, "Location");
				oControlFlags.Location = true;
				//Verificamos si se han terminado de cargar todas las picklist
				checkControlFlag();
			};
			
			//Funcion error de lectura
			var fnErrorLocation = function(error,response){
				oControlFlags.Location = true;
				//Verificamos si se han terminado de cargar todas las picklist
				checkControlFlag();
			};
			//Lecutra a la tabla
			HanaConnections.readTable("/Location", fnSuccessLocation, fnErrorLocation, null, "", "");
			
			/**** Lectura de equipos ****/
			//Funcion success de lectura
			var fnSuccessEquipments = function(oDataEquip){
				var oModel = new JSONModel(oDataEquip.results);
				oModel.setSizeLimit(oDataEquip.results.length);
				oCore.setModel(oModel, "Equipment");
				oControlFlags.Equipment = true;
				//Verificamos si se han terminado de cargar todas las picklist
				checkControlFlag();
			};
			
			var fnErrorEquipments = function(error,response){
				oControlFlags.Equipment = true;
				//Verificamos si se han terminado de cargar todas las picklist
				checkControlFlag();
			};
			
			//Lecutra a la tabla
			HanaConnections.readTable("/Equipement", fnSuccessEquipments, fnErrorEquipments, null, "", "");
			
		},
		
		/****** LANGUAGES ******/
		onLanguageIcon: function(evt) {
			UserHandler.onLanguageIcon(that, evt);
		},
		
		/****** NAVEGACIONES ******/
		goTo: function(oEvent){
			var sViewName = oEvent.getSource().data("viewName");
			oRouter.navTo(sViewName, true);
		},
		
		goToLaunchPad: function(oEvent){
			oRouter.navTo("LaunchPad", true);
		},
		
		onLogOut: function() {
			Utils.logOut(that, oRouter);
		},
		
		onNavBack: function () {
			UserHandler.onNavBack(that);
		}
		
	});
});