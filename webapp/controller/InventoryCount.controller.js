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
	"../model/formatter"
], function (Controller, Fragment, DateFormat, Export, ExportTypeCSV, History, Filter, FilterOperator, JSONModel, MessageToast, MessageBox,
	unifiedLibrary, Utils, UserHandler, HanaConnections, SAPConnections, Storage, formatter) {
	"use strict";
	var that, oView, oRouter, oDataUser;
	var inventoriesToDelete, inventoriesDeleted;
	var myInventories, inventoryMessageErrors, inventoryMessages = [];
	var oBusy;
	var oCloneEquipModel;
	var oFilters;
	var oCloneModel;
//
	return Controller.extend("CFG.AssetsManagement.controller.InventoryCount", {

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
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			Utils.setClock(that);

			//Exclusivo de pantalla de listado:
			if (sap.ui.Device.system.desktop){
				//Nota: seteamos row count mode a auto para que "calcule el numero de filas aprox visibles"
				oView.byId("tblInventory").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Auto);
			}else if (sap.ui.Device.system.tablet){
				oView.byId("tblInventory").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tblInventory").setVisibleRowCount(6);
			}else if (sap.ui.Device.system.phone){
				oView.byId("tblInventory").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tblInventory").setVisibleRowCount(6);
			}
			
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("InventoryCount").attachPatternMatched(this.onObjectMatched, this);
		},
		
		/**
		 * Funcion del routing de la vista, se ejecuta cada vez que se navega a la misma
		 **/
		onObjectMatched: function () {
			//Datos del usuario logueado
			oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			//Cargamos los modelos de las picklist de core en la vista
			this.setModelPickList();
			//Datos de la cabecera
			this.loadHeader();
			var oHistory = History.getInstance();
			//if(oHistory.aHistory[oHistory.aHistory.length -1].indexOf("InventoryDetail") !== 0)
				this.loadIntialData();
			this.clearColumnsSort();
			this.cancelSelectInventory();
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleAppInventoryCount"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
			//Exclusivo de pantalla de listado:
			//Nota: seteamos row count mode a auto para que "calcule el numero de filas aprox visibles"
			oView.byId("tblInventory").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Auto);
		},
		
		clearColumnsSort: function(){
			var aColumns = oView.byId("tblInventory").getColumns();
			for(var i in aColumns)
				aColumns[i].setSorted(false);
		},

		//**************       CARGA DE DATOS            **********

		/**
		 * Funcion para setear los modelo de las picklist instanciados en el core en los desplegables/campos de la vista
		 * NOTA: el modelo de equipos puede cambiar, clonaremos el mismo para evitar machacar los datos
		 **/
		setModelPickList: function () {
			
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
			}], that);
		},
		
		/**
		 * Carga de datos del listado de inventario
		 * NOTA: LOS DATOS ESTAN EN HANA POR ESPECIFICACION FUNCIONAL!!!
		 **/
		loadIntialData: function(){
			oBusy.open();
			/*Funcion succes de lectura*/
			var fnSuccess = function(oData){
				oBusy.close();
				//NOTA: tratamiento de fechas devueltas por XSJS
				for (var i in oData){
					oData[i].CREA_DATE = new Date(oData[i].CREA_DATE);
				}
				var oModel = new JSONModel(oData);
				oView.setModel(oModel,"Inventory");
				oCloneModel = $.extend(true, {}, oModel);
				oModel.refresh();
				//Datos de la cabecera
				oView.byId("titleInventory").setText(Utils.geti18n(that, "titleTblInventory") + " ( " + oData.length + " )");
				/*Nota:Calculo de filas visibles (rowCountModeAuto no funciona bien para esta version de librerias)*/
				var oTable = oView.byId("tblInventory");
				if (sap.ui.Device.system.desktop && oTable.getVisibleRowCountMode() === "Auto"){
					//1) Calculo de filas visibles partiendo del calculado en modo auto
					var nRows = oTable.getVisibleRowCount()-1;
					//2) Cambiamos modo fixed para poder seteaer el numero de filas visibles
					oTable.setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
					//3)Seteamos numero de filas visbles
					oTable.setVisibleRowCount(nRows);
				}
			};
			
			/*Funcion error de lecutra*/
			var fnError = function(error){
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "msgErrorInventoryDetail"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titleAppStockReport"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};
			//Configuramos url ajax para la llamada al xsjs de hana
			var sUrl = "/InventoryList.xsjs?LANGU=" + oDataUser.language + "&WERKS=" + oDataUser.plant;
			//Lamada a xsjs para traernos los datos
			HanaConnections.callAjax(sUrl, "GET", fnSuccess, fnError);
		},
		
		/**
		 * Funcion asociada al evento sincronizar de la tabla, recarga los datos inciales de la lista
		 **/
		synchronize: function(){
			this.loadIntialData();
		},
		
		/**
		 * Funcion para aplicar filtros locales sobre los datos de la tabla ya bindeados
		 **/
		filterGlobally: function () {
			//MERY 09/03/2022 si mandan text*text filtrar por ambos terminos
			var sSearch = oView.byId("idSearchField").getValue();
			var aColumns = ["WERKS", "WERKS_NAME", "IBLNR", "LGORT", "LGORT_NAME",  "STATUS", "STATUS_DESC", "CREA_USER",
				"CREA_USER_TEXT", "MOD_USER", "MOD_USER_TEXT"];
			var aColumnsEQ = ["CREA_DATE"];
			var allFilters = Utils.buildFilterGlobally(sSearch, aColumns, aColumnsEQ );
			that.byId("tblInventory").getBinding("rows").filter(allFilters);
		},

		/**
		 * Boton para limpiar filtros locales 
		 **/
		clearAllFilters: function () {
			that.byId("tblInventory").getBinding("rows").filter([]);
			oFilters = [];
			oView.byId("idSearchField").setValue("");
		},
		
		/***  EXPORT  ****/
		exportToCSV: function (oEvent) {
			var oInventoryModel = this.getView().getModel("Inventory");

			var oExport = new Export({

				// Type that will be used to generate the content. Own ExportType's can be created to support other formats
				exportType: new ExportTypeCSV({
					separatorChar: ";"
				}),

				// Pass in the model created above
				models: oInventoryModel,

				// binding information for the rows aggregation
				rows: {
					path: "/",
					filters: oFilters
				},
				
				// column definitions with column name and binding info for the content
				columns: [{
					name: Utils.geti18n(that, "tblDocumentNum"),
					template: {
						content: "{IBLNR}"
					}
				},{
					name: Utils.geti18n(that, "tblCenter"),
					template: {
						content: "{WERKS} - {WERKS_NAME}"
					}
				},{
					name: Utils.geti18n(that, "tblWarehouse"),
					template: {
						content: "{LGORT} - {LGORT_NAME}"
					}
				},  {
					name: Utils.geti18n(that, "tblColCreationDate"),
					template: {
						content: "{path:'Inventory>CREA_DATE', formatter:'.formatter.dateToText'}"
					}
				}, {
					name: Utils.geti18n(that, "tblColUserStatus"),
					template: {
						content: "{STATUS} - {STATUS_DESC}"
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
		
		selectionChange: function (oEvent){
			try{
				var selectedRow = oEvent.getParameter("rowIndex");
				var aInventory = oView.getModel("Inventory").getData();
				var mySelection = aInventory[oView.byId("tblInventory").getContextByIndex(selectedRow).getPath().split("/")[1]];
				if(mySelection.STATUS !== "CR" && mySelection.STATUS !== "AP"){
					oView.byId("tblInventory").removeSelectionInterval(selectedRow,selectedRow);
				}
			}catch(e){
				return;
			}
		},
		
		selectInventory: function (oEvent){
			oView.byId("tblInventory").setSelectionMode("MultiToggle");
			oView.byId("btnEdit").setVisible(false);
			oView.byId("btnCancel").setVisible(true);
			oView.byId("btnDelete").setVisible(true);
			
		},
		cancelSelectInventory: function(){
			oView.byId("tblInventory").setSelectionMode("None");
			oView.byId("btnEdit").setVisible(true);
			oView.byId("btnCancel").setVisible(false);
			oView.byId("btnDelete").setVisible(false);
		},
		deleteInventoryList: function(){
			var selectedIndices = oView.byId("tblInventory").getSelectedIndices();
			
				myInventories = [];
				var totalPrice = 0;
				var oCloneInventory = $.extend(true, {}, oCloneModel.getData());
				var originalData = oCloneInventory;
				for(var i in selectedIndices){
					var mySelection = originalData[oView.byId("tblInventory").getContextByIndex(selectedIndices[i]).getPath().split("/")[1]];
					myInventories.push(mySelection);
				}
			if(myInventories.length >0){
				inventoriesToDelete = myInventories.length;
				inventoriesDeleted = 0;
				inventoryMessages = [];
				inventoryMessageErrors = [];
				oBusy.open();
				that.deleteIventory(myInventories[0]);
			}
			
		},
		successInventoryList: function(){
			oBusy.close();
			if(inventoryMessageErrors.length === 0){
				MessageBox.success(inventoryMessages.join("\n"), {
				onClose: function (sAction) {
					oBusy.open();
					that.cancelSelectInventory();
					that.loadIntialData();
				}});
			}else if(inventoryMessageErrors.length> 0 && inventoryMessages.length > 0){
				inventoryMessages.push("");
				var sMessage = inventoryMessages.concat(inventoryMessageErrors);
				MessageBox.warning(sMessage.join("\n"), {
				onClose: function (sAction) {
					oBusy.open();
					that.cancelSelectInventory();
					that.loadIntialData();
				}});
			}else{
				MessageBox.error(inventoryMessageErrors.join("\n"), {
				onClose: function (sAction) {
					oBusy.open();
					that.cancelSelectInventory();
					that.loadIntialData();
				}});
			}
			
		},
		
		deleteInventoryHana: function(inventory){
			//Formamos el post que se enviará a SCP 
			var oPost = {
				IBLNR: inventory.IBLNR,
				GJAHR: inventory.GJAHR,
				MODE: "DELETE"
			};

			var sPost = JSON.stringify(oPost);

			/*Funcion success del post*/
			var fnSuccess = function (oData) {
				
				inventoriesDeleted++;
				if(inventoriesToDelete === inventoriesDeleted){
					that.successInventoryList();
				}else{
					//empiezo a borrar el siguiente
					that.deleteIventory(myInventories[inventoriesDeleted]);
				}
			};

			/*Funcion error del post*/
			var fnError = function (error) {
				
				inventoriesDeleted++;
				if(inventoriesToDelete === inventoriesDeleted){
					that.successInventoryList();
				}else{
					//empiezo a borrar el siguiente
					that.deleteIventory(myInventories[inventoriesDeleted]);
				}
			};

			//Llamada al servicio de modificacion/creacion del XSJS
			$.ajax("/HANA_Assets_Management/xsjs/DetInventory.xsjs", {
				type: "POST",
				data: sPost,
				contentType: "application/json",
				success: fnSuccess,
				error: fnError
			});

		},
		
		deleteIventory: function(inventory){
			
			var modo = "BO";
			
			
			//Recogemos los datos del inventario para formar el post a SAP
			var dateCrear = new Date(inventory.CREA_DATE);
			var oPostSAP = {
				PInv: inventory.IBLNR,
				PYear: inventory.GJAHR,
				PFecha: formatter.dateToDateSAP(new Date(inventory.CREA_DATE)),
				RegInventarioToMaterial: [],
				ReturnSet: [],
				PModo: modo
			};


			/**Funcion succes del POST**/
			var fnSuccess = function (oData) {
				//Verificamos mensaje del return
				if (oData.ReturnSet.results[0].Type === "S") {
					that.deleteInventoryHana(inventory);
					//MessageBox.success(oData.ReturnSet.results[0].Message);
					inventoryMessages.push(oData.ReturnSet.results[0].Message);
					
				}else{
					//MessageBox.error(oData.ReturnSet.results[0].Message);
					inventoryMessageErrors.push(oData.ReturnSet.results[0].Message);
					inventoriesDeleted++;
					if(inventoriesToDelete === inventoriesDeleted){
						//Termino de borrar todos
						that.successInventoryList();
					}else{
						//empiezo a borrar el siguiente
						that.deleteIventory(myInventories[inventoriesDeleted]);
					}
				}
			};

			/**Funcion error del POST**/
			var fnError = function (error) {
				//oBusy.close();
				//Error en la modificacion
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				/*MessageBox.show(Utils.geti18n(that, "titleAppInventoryCount"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrorInventoryCreated"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});*/
				
				inventoryMessageErrors.push(sDetailMessage);
					inventoriesDeleted++;
					if(inventoriesToDelete === inventoriesDeleted){
						that.successInventoryList();
					}else{
						//empiezo a borrar el siguiente
						that.deleteIventory(myInventories[inventoriesDeleted]);
					}
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/RegInventarioSet", oPostSAP, fnSuccess, fnError);
		
		},

		/*       NAVEGACIÓN    */
		onNavToDetail: function (oEvent) {
			var iInventoryCode = oEvent.getSource().getProperty("text");
			oRouter.navTo("InventoryDetail", {
				INVENTORYID: iInventoryCode
			});
		},

		goToLaunchPad: function (oEvent) {
			oRouter.navTo("LaunchPad", true);
		},
		
		goTo: function (oEvent) {
			var sViewName = oEvent.getSource().data("viewName");
			oRouter.navTo(sViewName, true);
		},

		onNavBack: function () {
			// var sViewNameWH = "WarehouseCount";
			//oRouter.navTo("WarehouseCount", true);
			UserHandler.onNavBack(that);
		},

		onLogOut: function () {
			Utils.logOut(that, oRouter);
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
		}
		
	});

});