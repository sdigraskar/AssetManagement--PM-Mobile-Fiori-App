sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/core/Fragment",
	"sap/ui/core/format/DateFormat",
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
	"sap/ndc/BarcodeScanner",
	"../utils/Storage",
	"../model/formatter"
], function (Controller, Fragment, DateFormat, Filter, FilterOperator, JSONModel, MessageToast, MessageBox, unifiedLibrary, Utils,
	UserHandler, HanaConnections, SAPConnections,BarcodeScanner, Storage, formatter) {
	"use strict";
	var that, oView, oRouter, oDataUser;
	var oBusy;
	var _wizard, _oNavContainer, _oWizardContentPage;
	var flagSelection;
	var flagStep3;
	var elementsFiltered, elementsFilteredLocation;
	var allFilter = new sap.ui.model.Filter();
	var allFilterLocation = new sap.ui.model.Filter();
	var nPostToSend = 0;
	var nPostSent = 0;
	var nSuccessMessage = [];
	var arrMaterialsMulp = [];
	
	return Controller.extend("CFG.AssetsManagement.controller.InventoryCreation", {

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

			_wizard = that.byId("CreateInventoryWizard");
			_oNavContainer = that.byId("wizardNavContainer");
			_oWizardContentPage = that.byId("wizardContentPage");
			Fragment.load({
				name: "CFG.AssetsManagement.view.inventoryFragments.InventoryCreationReview",
				controller: this
			}).then(function (oWizardReviewPage) {
				this._oWizardReviewPage = oWizardReviewPage;
				_oNavContainer.addPage(this._oWizardReviewPage);
			}.bind(this));

			oRouter.getRoute("InventoryCreation").attachPatternMatched(this.onObjectMatched, this);
			Utils.setClock(that);

		},

		/**
		 * Funcion del routing de la vista, se ejecuta cada vez que se navega a la misma
		 **/
		onObjectMatched: function (oEvent) {
			//Datos del usuario
			oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			arrMaterialsMulp = [];
			var modelApp = {
				"mode": "display"
			};
			var oModel = new JSONModel(modelApp);
			oView.setModel(oModel, "Mode");
			oView.byId("barcodeButton").setVisible(false);
			flagSelection = false;
			flagStep3 = false;

			//Limpiamos modelo por si hay datos de una creacion anterior
			var oNewInventory = {
				"LGORT": "",
				"WERKS": "",
				"centerDesc": oDataUser.plant + " - " + oDataUser.plantname,
				"wholeWarehouse": false,
				"wholeLocation": false,
				"selectMat": false,
				"selectMatMulp": false,
				"selectMatExcel": false
			};

			var oNewInventoryModel = new JSONModel(oNewInventory);
			//Limpiamos items
			oView.setModel(oNewInventoryModel, "NewInventory");
			oView.byId("idCreationDate").setDateValue(new Date());
			//oView.byId("idLocationMaterial").clearSelection();
			//oView.byId("idLocationMaterial").setSelectedKeys([]);
			oView.byId("idWholeLocCombobox").setVisible(false);
			oView.byId("idBoxExcelUpload").setVisible(false);
			

			var oUserPlant = [{
				EXT_CODE: sap.ui.getCore().getModel("CurrentUser").getData().plant,
				DESCRIPTION: sap.ui.getCore().getModel("CurrentUser").getData().plantname
			}];
			var oNewUserPlant = new JSONModel(oUserPlant);
			oView.setModel(oNewUserPlant, "Plants");

			//Carga de datos de cabecera
			that.loadHeader();
			//Cargamos los modelos de las picklist de core en la vista
			that.setModelPickList();
			that.clearCreationProcess(false);
			oView.byId("tblNotFoundMaterial").setVisible(false);
			oView.byId("fileUploader").setValue("");
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleInventoryCreation"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
		},

		/*****  CARGA DE DATOS *****/
		/**
		 * Funcion para setear los modelo de las picklist instanciados en el core en los desplegables/campos de la vista
		 **/
		setModelPickList: function () {
			/* carga de las picklists*/
			Utils.checkAndLoadPicklists([{
				code: "AL",
				table: "Picklists"
			}], that);

		},

		/** Step Activation functions**/
		setCenterDescription: function (oEvent) {
			var sKey = oEvent.getSource().getSelectedKey();
			var oNewInventory = oView.getModel("NewInventory").getData();

			var aPlants = oView.getModel("Plants").getData();
			for (var i in aPlants)
				if (aPlants[i].EXT_CODE === sKey)
					oNewInventory.centerDesc = aPlants[i].EXT_CODE + " - " + aPlants[i].DESCRIPTION;
			that.additionalInfoValidation(oEvent);
		},

		setWarehouseDescription: function (oEvent) {
			var sKey = oEvent.getSource().getSelectedKey();
			var oNewInventory = oView.getModel("NewInventory").getData();

			var aWarehouse = oView.getModel("AL").getData();
			for (var i in aWarehouse)
				if (aWarehouse[i].EXT_CODE === sKey)
					oNewInventory.warehouseDesc = aWarehouse[i].EXT_CODE + " - " + aWarehouse[i].DESCRIPTION;
				//Carga de desplegable de ubicaciones por material
			this.loadLocations(sKey);
			this.additionalInfoValidation(oEvent);
		},

		/**
		 * Funcion que para llamar a un xsjs y traernos las distintas ubicaciones de los materiales
		 * por almacen seleccionado y planta
		 **/
		loadLocations: function (sLocation) {
			/*Funcion succes*/
			var fnSuccess = function (oData) {
				//Lo transformo a array y meto la propiedad selected
				var i = 0;
				var aLocations = [];
				while(oData[i]){
					oData[i].SELECTED = false;               
					aLocations.push(oData[i]);
					i++;
				}
				var oModel = new JSONModel(aLocations);
				oView.setModel(oModel, "Locations");
				oModel.refresh();
				elementsFilteredLocation = oView.byId("tblMaterialLocation").getBinding("rows").filter(allFilterLocation);
				that.clearAllFiltersLocation();
			};
			/*Funcion error*/
			var fnError = function (error) {
				oBusy.close();
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetLocations'));
			};

			//Formamos url de lectura para el ajax 
			var sUrl = "/LocationMaterial.xsjs?LGORT=" + sLocation + "&SWERK=" + oDataUser.plant;
			//Lamada a xsjs para traernos los datos
			HanaConnections.callAjax(sUrl, "GET", fnSuccess, fnError);
		},

		onChangeLoc: function () {
			this.additionalInfoVerification();
		},

		additionalInfoValidation: function (oEvent) {

			var sCreation = oView.byId("idCreationDate").getDateValue();
			var sCenter = oView.byId("idCenters").getSelectedKey();
			var sWarehouse = oView.byId("idWarehouses").getSelectedKey();

			if (sCreation !== "" && sCreation !== null && sCenter !== "" && sCenter !== null &&
				sWarehouse !== "" && sWarehouse !== null) {
				_wizard.validateStep(oView.byId("InventoryTypeStep"));
			} else {
				_wizard.invalidateStep(oView.byId("InventoryTypeStep"));
			}
		},

		additionalInfoVerification: function (oEvent) {
			//Control de visibilidad de los elementos del paso actual
			if (oEvent && oEvent.getId() === "select") {
				var sSourceName = oEvent.getSource().getId();
				oView.byId("idSelection").setSelected(false);
				oView.byId("idWholeWarehouse").setSelected(false);
				oView.byId("idWholeLoc").setSelected(false);
				oView.byId("idWholeLocCombobox").setVisible(false);
				oView.byId("idBoxExcelUpload").setVisible(false);
				oView.byId("idSelectionMulp").setSelected(false);
				oView.byId("idSelectionExcel").setSelected(false);
				oEvent.getSource().setSelected(true);
				oView.byId("tblNotFoundMaterial").setVisible(false);
				oView.byId("fileUploader").setValue("");

				//INI MOD FGP 29.09.2020
				// if (oEvent && sSourceName.includes("idSelection")) {
				// 	oView.byId("tblMaterial").setSelectionMode("Multi");
				// } else
				// 	oView.byId("tblMaterial").setSelectionMode("None");

				//Cambiamos visibilidad de columnas de seleccion
				this.clearAllFilters();
			
				if (oEvent && sSourceName.includes("idSelection")) {
					oView.byId("selectColumn").setVisible(true);
					oView.byId("idToolbarTabMat").setVisible(true);
					flagSelection = true;
					if(flagStep3){
						oView.byId("barcodeButton").setVisible(true);
					}
				} else {
					oView.byId("selectColumn").setVisible(false);
					oView.byId("idToolbarTabMat").setVisible(false);
					flagSelection = false;
					if(flagStep3){
						oView.byId("barcodeButton").setVisible(false);
					}
				}
				//FIN MOD FGP 29.09.2020

				if (sSourceName.includes("idWholeLoc")) {
					oView.byId("idWholeLocCombobox").setVisible(true);
					
				}
				if (sSourceName.includes("idSelectionExcel")) {
					oView.byId("idBoxExcelUpload").setVisible(true);
				}
			}

			//Verificamos los datos del paso actual
			var checkWholeWare = oView.byId("idWholeWarehouse").getSelected();
			var checkWholeLoc = oView.byId("idWholeLoc").getSelected();
			var checkSelection = oView.byId("idSelection").getSelected();
			var checkSelectionMulp = oView.byId("idSelectionMulp").getSelected();
			var checkSelectionExcel = oView.byId("idSelectionExcel").getSelected();
			
			var oMaterialLocationData = oView.getModel("Locations").getData();
			var aSelection = oMaterialLocationData.filter(function(element){
					return element.SELECTED === true
				});

			if (checkWholeWare === true || checkSelection === true || checkSelectionMulp === true ||
				(checkWholeLoc === true && aSelection.length > 0)) {
				_wizard.validateStep(this.byId("InventoryInfoStep"));
				this.loadMaterials(checkWholeLoc, aSelection, checkWholeWare === true || checkWholeLoc === true);
			} else {
				_wizard.invalidateStep(this.byId("InventoryInfoStep"));
				//Limpiamos tabla de materiales
				oView.setModel(new JSONModel([]), "MaterialInv");
				oView.getModel("MaterialInv").refresh();
			}
			if(checkSelectionExcel === true){
				this.loadMaterials(checkWholeLoc, aSelection, checkWholeWare === true || checkWholeLoc === true);
			}
		},
		
		onStep3Activation: function(oEvent){
			flagStep3 = true;
			if(flagSelection){
				oView.byId("barcodeButton").setVisible(true);
			}
		},
		
		/**
		 * FJGS funciones para barcode
		 **/
		 successReadBarCode: function (sResult) {
		 	if(sResult.length>8 && sResult[0] === '0'){
		 		sResult = sResult.slice(1); 
		 	}
			oBusy.close();
			var model = oView.getModel("MaterialInv").getData();
			var found = false;
			var index;
			for(var i = 0; i< model.length;i++){
				if(model[i].MATNR == sResult){
					found = true;
					if(oView.byId("idSelectionMulp").getSelected()){
						if(!arrMaterialsMulp.includes(sResult)){
							arrMaterialsMulp.push(sResult);	
						}		
					} else{
						model[i].SELECTED = true;
					}
					index = i;
					break;
				}
			}
			if(!found){
				if(oView.byId("idSelectionMulp").getSelected()){
					sap.m.MessageToast.show(Utils.geti18n(that, 'barcodeMaterialNoFound'));	
				} else{
					MessageBox.confirm(Utils.geti18n(that, 'barcodeError'), {
							actions: [MessageBox.Action.YES, MessageBox.Action.NO],
							onClose: function (oAction) {
								if (oAction === MessageBox.Action.YES) {
									that.onScan();
								}
							}
						});
				}
			}else{
				sap.m.MessageToast.show(Utils.geti18n(that, 'barcodeMaterialFound'));
				oView.byId("tblMaterial").setFirstVisibleRow(index);
			}
			oView.getModel("MaterialInv").refresh();
		},
		
		// INICIO CFES00004467 JRLM
		uploadInventory: function(oEvent){
			var file = oEvent.getParameter("files") && oEvent.getParameter("files")[0];
			var reader = new FileReader();

        
            	reader.onload = (e) => {
            		try{
            			var content = e.target.result;

			            var rows = content.split("\n");
			
			            var data = rows.map(row => row.split(","));
						for(var i = 0; i < data.length; i++){
							data[i] = parseInt(data[i], 10);
							
						}
						this.selectExcelMaterials(data);
						MessageToast.show(Utils.geti18n(that, "msgFileUpload"));
		                
            			
            		} catch{
            			MessageToast.show(Utils.geti18n(that, "msgErrorFileUpload"));	
            		}
                
            };


            reader.readAsText(file);
		},
		
		selectExcelMaterials:function(data){
			var model = oView.getModel("MaterialInv").getData();
			var NoFoundMaterial = [];
			for(var j = 0; j < data.length; j++){
				for(var i = 0; i < model.length; i++){
					if(model[i].MATNR === data[j].toString()){
							model[i].SELECTED = true;
						break;
					}
					if(i === model.length - 1){
						NoFoundMaterial.push({"material":data[j].toString()});	
					}
				}	
			}
			var model = new JSONModel(NoFoundMaterial);
			oView.setModel(model, "NoFoundMaterial");
			oView.byId("tblNotFoundMaterial").setVisible(true);
			
			_wizard.validateStep(this.byId("InventoryInfoStep"));

		},
		
		onCheckMaterials: function(oEvent){
			var model = oView.getModel("MaterialInv").getData();
			for(var j = 0; j < arrMaterialsMulp.length; j++){
				for(var i = 0; i< model.length;i++){
					if(model[i].MATNR === arrMaterialsMulp[j]){
							model[i].SELECTED = true;
						break;
					}
				}	
			}
			arrMaterialsMulp = [];	
		},
		// FIN CFES00004467 JRLM
		/**
		 * Inciamos el proceso para abrir el lector de codigo de barras
		 **/
		onScan: function (oEvent) {
			//Establecemos modo
			this._mode = "SCAN";
			arrMaterialsMulp = [];
			if(oView.byId("idSelectionMulp").getSelected()){
				Utils.openReadBarCode(this, this.successReadBarCode, true);	
			} else{
				Utils.openReadBarCode(this, this.successReadBarCode);	
			}
			
		},

		/**
		 * Funcion para agregar otro codigo de barras a la busqueda
		 **/
		addBarCode: function () {
			Utils.openReadBarCode(this, this.successReadBarCode);
		},

		/**
		 * Funcion para la carga de los materiales segun las opciones seleccionadas en el paso anterior
		 * @checkWholeLoc: true si la seleccion es por: materiales de la Ubicación
		 * @aSeletion: Ubicaciones seleccionadas (solo si checkWholeLoc = true)
		 * @SELECTED es true si han elegido inventario completo o localizaciones completas, lo marcamos como se leccionado
         * para que luego ellos puedan desmarcarlo si quieren
         **/
        loadMaterials: function (checkWholeLoc, aSeletion, SELECTED) {
			var oNewInventory = oView.getModel("NewInventory").getData();
			oBusy.open();
			//Filtros comunes a todas las opciones
			var aFilterMat = [
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language)),
				(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("LGORT", FilterOperator.EQ, oNewInventory.LGORT)),
			];
			//Filtro por las opciones recibidas 
			if (checkWholeLoc) {
				//Agreagamos filtros de ubicaciones
				for (var i in aSeletion) {
					aFilterMat.push((new Filter("LGPBE", FilterOperator.EQ, aSeletion[i].LGPBE)));
				}
			}

			/*Funcion success de la lectura*/
			var fnSuccess = function (oData) {
				oBusy.close();
				//INI MOD FGP 29.09.2020
				//Recorremos el modelo para agregar el atributo de seleccion y no perder la propia seleccion al filtrar/ordenar
				for (var j = 0; j < oData.results.length; j++) {
					oData.results[j]["SELECTED"] = SELECTED;
				}
				var oModel = new JSONModel(oData.results);
				//FIN MOD FGP 29.09.2020
				oView.setModel(oModel, "MaterialInv");
				oModel.refresh();
				elementsFiltered = oView.byId("tblMaterial").getBinding("rows").filter(allFilter);
			};
			/*Funcion error de la lectura*/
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

			HanaConnections.readTable("/Material", fnSuccess, fnError, aFilterMat, "", "");
		},

		handleWizardCancel: function () {
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCancel"), "warning", "cancel");
		},

		handleWizardSubmit: function (oEvent) {
			var sCreation = oEvent.getSource().data("creation");
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCreate", [sCreation]), "confirm", "create");
		},

		wizardCompletedHandler: function () {
			//Verificamos la seleccion de materiales antes de continuar
			if (this.checkSelectedMaterial()) {
				var oNewInventoryModel = oView.getModel("NewInventory");
				var aSelectedMaterial = this.getMaterialSelected();
				var oSelectedMaterialModel = new JSONModel(aSelectedMaterial);
				oView.setModel(oSelectedMaterialModel, "SelectedMaterial");
				oSelectedMaterialModel.refresh();
				this._oWizardReviewPage.setModel(oNewInventoryModel);
				_oNavContainer.to(this._oWizardReviewPage);
			} else {
				//No ha seleccion de materiales
				sap.m.MessageToast.show(Utils.geti18n(this, 'msgErrorNoMatNewInvetary'));
			}
		},

		/**
		 * Funcion para verificar si hay materiales seleccionados en la tabla 
		 * @retunr: true - Hay materiales seleccionados. false - no hay materiales seleccionados
		 **/
		checkSelectedMaterial: function () {
			//INI MOD FGP 29.09.2020
			var sRet = true;
			// var oTable = oView.byId("tblMaterial");
			// if (oTable.getSelectionMode() !== "None") {
			// 	//Verificamos si la seleccion es mayor a cero
			// 	sRet = oTable.getSelectedIndices().length > 0;
			// }
			//Buscamos en el modelo de materiales si hay algun elemento con el atributo SELECTED a true
			if (oView.byId("selectColumn").getVisible()) {
				var oMaterialData = oView.getModel("MaterialInv").getData();
				var arrResult = oMaterialData.filter(element => {
					return element.SELECTED === true
				});
				sRet = arrResult.length > 0 ? true : false;
			}
			//FIN MOD FGP 29.09.2020
			return sRet;
		},

		/**
		 * Funcion para formar el modelo de materiales seleccionados
		 **/
		getMaterialSelected: function () {
			//INI MOD FGP 29.09.2020
			// var aDataMaterial = oView.getModel("Material").getData();
			// var oTable = oView.byId("tblMaterial");
			// if (oTable.getSelectionMode() !== "None") {
			// 	var aIndices = oTable.getSelectedIndices();
			// 	var aSelDataMaterial = [];
			// 	//Recorremos indices seleccionados para formar el array
			// 	for (var i in aIndices) {
			// 		aSelDataMaterial.push(aDataMaterial[aIndices[i]]);
			// 	}
			// 	return aSelDataMaterial;
			// } else {
			// 	//Todos los materiales del almacen
			// 	return aDataMaterial;
			// }

			//Verificamos modelo de "Material" para la seleccion para extraer los materiales seleccionados
			var oMaterialData = oView.getModel("MaterialInv").getData();
			if (!oView.byId("selectColumn").getVisible()) {
				//Si la columna de seleccion es no visualizable, nos quedamos con toda la lista (no seleccion)
				var arrResult = oMaterialData;
			} else {
				//La columna seleccion es visualizable, solo nos quedamos con los marcados
				arrResult = oMaterialData.filter(element => {
					return element.SELECTED === true
				});
			}

			//Formamos array de materiales quitando el atributo de seleccion
			var aDataMaterial = [];
			for (var i = 0; i < arrResult.length; i++) {
				var oCloneResult = $.extend(true, {}, arrResult[i]);
				delete(oCloneResult.SELECTED);
				aDataMaterial.push(oCloneResult);
			}
			return aDataMaterial;
			//FIN MOD FGP 29.09.2020
		},
		
		
		//INI MOD FGP 29.09.2020
		/**
		 * Funcion para la busqueda local en el modelo de la tabla de seleccion de lugar de materiales
		 **/
		filterMaterialLocation: function () {
			var sSearch = oView.byId("idSearchFieldMatLocation").getValue();

			var oFilterLGPBE = new sap.ui.model.Filter({
				path: "LGPBE",
				operator: sap.ui.model.FilterOperator.Contains,
				value1: sSearch
			});

			allFilterLocation = new sap.ui.model.Filter([oFilterLGPBE], false);
			elementsFilteredLocation = this.byId("tblMaterialLocation").getBinding("rows").filter(allFilterLocation);
			
			// ini ST 05/05/2021
			/*Actualización del check de la cabecera de la tabla*/
			let modelTabla = oView.getModel("Locations").getData();
			let allSelected = true;
			for(let Item in modelTabla){
				let ChekBox=modelTabla[Item].SELECTED;		
				if(!ChekBox){allSelected = false; break;	}
			} 
            if(!allSelected){this.getView().byId("checkboxColumnLocation").setSelected(false)} // si se modifica el filtro, se actualiza el check general de la tabla.
            else{ this.getView().byId("checkboxColumnLocation").setSelected(true)}
            // fin ST 05/05/2021
		},

		//INI MOD FGP 29.09.2020
		/**
		 * Funcion para la busqueda local en el modelo de la tabla de seleccion de materiales
		 **/
		filterMaterial: function () {
			var sSearch = oView.byId("idSearchFieldMat").getValue();

			var oFilterMatnr = new sap.ui.model.Filter({
				path: "MATNR",
				operator: sap.ui.model.FilterOperator.Contains,
				value1: sSearch
			});
			var oFilterMaktx = new sap.ui.model.Filter({
				path: "MAKTX",
				operator: sap.ui.model.FilterOperator.Contains,
				value1: sSearch
			});
			var oFilterLgort = new sap.ui.model.Filter({
				path: "LGORT",
				operator: sap.ui.model.FilterOperator.Contains,
				value1: sSearch
			});
			var oFilterLGPBE = new sap.ui.model.Filter({
				path: "LGPBE",
				operator: sap.ui.model.FilterOperator.Contains,
				value1: sSearch
			});

			allFilter = new sap.ui.model.Filter([oFilterMatnr, oFilterMaktx, oFilterLgort, oFilterLGPBE], false);
			elementsFiltered = this.byId("tblMaterial").getBinding("rows").filter(allFilter);
			
			// ini ST 05/05/2021
			/*Actualización del check de la cabecera de la tabla*/
			let modelTabla = oView.getModel("MaterialInv").getData();
			let allSelected = true;
			
			for(let Item in modelTabla){
				if(oView.byId("idSelectionMulp").getSelected()){
					if(sSearch === modelTabla[Item].MATNR){
						modelTabla[Item].SELECTED = true;
						break;
					}		
				} else{
					let ChekBox=modelTabla[Item].SELECTED;
					if(!ChekBox){allSelected = false; break;	}
				}
			}
			
            if(!allSelected){this.getView().byId("checkboxColumn").setSelected(false)} // si se modifica el filtro, se actualiza el check general de la tabla.
            else{ this.getView().byId("checkboxColumn").setSelected(true)}
            // fin ST 05/05/2021
		},

		/**
		 * Funcion para limpiar la busqueda y orden de las filas
		 **/
		clearColumnsSort: function () {
			//Limpiamos ordenaciones de columnas
			var oTable = oView.byId("tblMaterial")
			var aColumns = oTable.getColumns();
			for (var i in aColumns)
				aColumns[i].setSorted(false);
				
			var oListBinding = oTable.getBinding();
			if (oListBinding !== undefined){
				oListBinding.aSorters = null;
				oListBinding.aFilters = null;
				oTable.getModel("MaterialInv").refresh(true);
			}
		},
		
		
		/**
		 * Funcion para limpiar la busqueda y orden de las filas de la tabla de locations
		 **/
		clearColumnsSortLocations: function () {
			//Limpiamos ordenaciones de columnas
			var oTable = oView.byId("tblMaterialLocation")
			var aColumns = oTable.getColumns();
			for (var i in aColumns)
				aColumns[i].setSorted(false);
				
			var oListBinding = oTable.getBinding();
			if (oListBinding !== undefined){
				oListBinding.aSorters = null;
				oListBinding.aFilters = null;
				oTable.getModel("Locations").refresh(true);
			}
		},
		
		/**
		 * Funcion para eliminar ordenaciones y filtros de la tabla de locations
		 **/
		clearAllFiltersLocation: function(){
			this.clearColumnsSortLocations();
			oView.byId("idSearchFieldMatLocation").clear();
		},
		
		/**
		 * Funcion para eliminar ordenaciones y filtros de la tabla
		 **/
		clearAllFilters: function(){
			this.clearColumnsSort();
			oView.byId("idSearchFieldMat").clear();
		},
		//FIN MOD FGP 29.09.2020

		_handleMessageBoxOpen: function (sMessage, sMessageBoxType, sAction) {
			MessageBox[sMessageBoxType](sMessage, {
				actions: [MessageBox.Action.YES, MessageBox.Action.NO],
				onClose: function (oAction) {
					if (oAction === MessageBox.Action.YES) {
						if (sAction === "cancel") {
							that.clearCreationProcess(true);
						} else if (sAction === "create") {
							oBusy.open();
							//Envio de datos a SAP
							that.sendCreateSAP();
						}

					} else if (oAction === MessageBox.Action.NO) {
						if (sAction === "cancel") {
							//that.clearCreationProcess();
						}
						//that.clearCreationProcess();
					}
				}.bind(that)
			});
		},

		/****  ADJUNTOS  ****/

		addInventoryAttachment: function (oEvent) {
			var reader = new FileReader();
			var file = oEvent.getParameter("files")[iNumFiles - 1];
			var oNewInventory = oView.getModel("NewInventory").getData();

			reader.onload = function (e) {
				//Limpiamos todos los posibles valors previos
				oNewInventory["attachments"] = [];
				//Completamos array de adjuntos
				//that.setDataAttachment(0);
			};

			reader.onerror = function (e) {
				sap.m.MessageToast.show(Utils.geti18n(that, 'msgErrorUploadAttachment'));
			};
			//Leemos fichero para esperar a que se cargue el file reader y empezar a formar el array
			reader.readAsDataURL(file);
		},

		sendCreateSAP: function () {
			//oBusy.open();
			//Recogemos los datos necesarios para formar el post a SAP
			var oDataNewInventory = oView.getModel("NewInventory").getData();
			var oDataMaterial = oView.getModel("SelectedMaterial").getData();

			//Formamos el objeto que se envia a SAP para la creacion de un aviso
			var oPost = {
				Werks: oDataUser.plant,
				Lgort: oDataNewInventory.LGORT,
				Bldat: formatter.dateToDateSAP(oView.byId("idCreationDate").getDateValue()),
				CrearInventarioToMaterial: [],
				ReturnSet: []
			};

			//Recorremos los materiales seleecionados y los agregamos al post
			for (var i in oDataMaterial) {
				oPost.CrearInventarioToMaterial.push({
					Matnr: oDataMaterial[i].MATNR
				});
			}

			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
				if (oData.ReturnSet.results[0].Type === "S") {
					//Guardamos mensaje de success de sap para mostralos depues de la actualizacion de hana
					
					var returnSAP = oData.ReturnSet.results;
					if(returnSAP.length === 1){
						returnSAP = returnSAP[0];
						that.sendCreateSCP(oPost, returnSAP);
					}else{
						that.sendCreateSCPMoreInventories(oPost, returnSAP);
					}
				} else {
					oBusy.close();
					var allErrors = oData.ReturnSet.results.map(u => u.Message).join(" \n");
					MessageBox.error(allErrors);
				}
			};

			/*Funcion error de la llamada*/
			var fnError = function (error, response) {
				oBusy.close();
				if (error.message && error.statusCode && error.statusText && error.responseText){
					var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
					//Error en la creacion
					MessageBox.show(Utils.geti18n(that, "titleAppInventory"), {
						icon: MessageBox.Icon.ERROR,
						title: Utils.geti18n(that, "titleAppInventory"),
						actions: [MessageBox.Action.CLOSE],
						details: sDetailMessage,
						contentWidth: "20%"
					});
				} else {
					MessageBox.show(Utils.geti18n(that, "msgErrorAction"), {
						icon: MessageBox.Icon.ERROR,
						title: Utils.geti18n(that, "msgErrorAction"),
						actions: [MessageBox.Action.CLOSE],
						contentWidth: "20%"
					});
				}
			};

			//Realizamos post a SAP
			//var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			//SAPConnections.create(oModel, "/CrearInventarioSet", oPost, fnSuccess, fnError);
			
			//if (oDataMaterial.length < 334 ){
				var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
				SAPConnections.create(oModel, "/CrearInventarioSet", oPost, fnSuccess, fnError);
		/*	} else{
				MessageBox.show(Utils.geti18n(that, "msgErrorInventory333"), {
						icon: MessageBox.Icon.ERROR,
						title: Utils.geti18n(that, "msgErrorAction"),
						actions: [MessageBox.Action.CLOSE],
						contentWidth: "20%"
					});
				oBusy.close();
			}*/
		},
		
		/**
		 * Creamos el registro del inventario en hana por medio de un xsjs 
		 * @oPostSAP: datos de envio a sap
		 * @retunrSAP: retorno de SAP (contiene una entrada para cada material con su inventario)
		 **/
		sendCreateSCPMoreInventories: function (oPostSAP, returnSAP) {
			//Formamos el post que se enviará a SCP 
			var oDataMaterial = oView.getModel("SelectedMaterial").getData();
			var postsToSend = {};
			nPostToSend = 0;
			nPostSent = 0;
			nSuccessMessage = [];
			for (var index= 0; index<returnSAP.length; index++){
				var inventory = returnSAP[index].MessageV1;
				
				if(!postsToSend[inventory]){
					var oPost = {
						IBLNR: inventory,
						GJAHR: oView.byId("idCreationDate").getDateValue().getFullYear(),
						WERKS: oPostSAP.Werks,
						LGORT: oPostSAP.Lgort,
						STATUS: "CR", //NOTA: estado en curso
						CREA_DATE: oView.byId("idCreationDate").getDateValue(),
						CREA_USER: oDataUser.user,
						CREA_USER_TEXT: oDataUser.name,
						MOD_USER: oDataUser.user,
						MOD_USER_TEXT: oDataUser.name,
						POSITIONS: []
					};
					postsToSend[inventory] = oPost;
					nPostToSend++;
				}
				for (var i=0; i<oDataMaterial.length; i++) {
					if(!returnSAP[index].MessageV3.includes(oDataMaterial[i].MATNR)) continue;
					var nZelie = ((parseInt(i) + 1)).toString();
					var oPosition = {
						ZEILE: formatter.addZeros(nZelie, 2),
						MATNR: oDataMaterial[i].MATNR,
						MENGE: parseFloat(oDataMaterial[i].LABST),
						MEINS: oDataMaterial[i].MEINS,
						ERFMG: null,
						ERFME: oDataMaterial[i].MEINS,
						XNULL: ""
					};
					postsToSend[inventory].POSITIONS.push(oPosition);
					break;
				}
			}

			/*Funcion success del post*/
			var fnSuccess = function (oData) {
				nPostSent++;
				var messageReturn = returnSAP[0].Message.split(" ");
				var successMessage = [messageReturn[0],oData.upsert,messageReturn[2],messageReturn[3]].join(" ");
				nSuccessMessage.push(successMessage);
				if(nPostSent >= nPostToSend){
					//He terminado de crear todos los inventarios
					var completedMessage = nSuccessMessage.join("\n");
					oBusy.close();
					MessageBox.success(completedMessage, {
					onClose: function (oAction) {
						oBusy.close();
						that.clearCreationProcess(true);
					}
				});
				}
				oBusy.close();
				var messageReturn = returnSAP[0].Message.split(" ");
				var successMessage = [messageReturn[0],oData.upsert,messageReturn[2],messageReturn[3]].joins(" ");
				MessageBox.success(successMessage, {
					onClose: function (oAction) {
						oBusy.close();
						that.clearCreationProcess(true);
					}
				});
			};

			/*Funcion error del post*/
			var fnError = function (error) {
				oBusy.close();
				
				if (error.message && error.statusCode && error.statusText && error.responseText){
					var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
					//Error en la creacion
					MessageBox.show(Utils.geti18n(that, "titleAppInventory"), {
						icon: MessageBox.Icon.ERROR,
						title: Utils.geti18n(that, "msgErrorInventoryCreated"),
						actions: [MessageBox.Action.CLOSE],
						details: sDetailMessage,
						contentWidth: "20%"
					});
				} else {
					MessageBox.show(Utils.geti18n(that, "msgErrorAction"), {
						icon: MessageBox.Icon.ERROR,
						title: Utils.geti18n(that, "msgErrorAction"),
						actions: [MessageBox.Action.CLOSE],
						contentWidth: "20%"
					});
				}
			};

			//Llamada al servicio de modificacion/creacion del XSJS
			for (var inventory in postsToSend) {
				var sPost = JSON.stringify(postsToSend[inventory]);
				$.ajax("/HANA_Assets_Management/xsjs/DetInventory.xsjs", {
					type: "POST",
					data: sPost,
					contentType: "application/json",
					success: fnSuccess,
					error: fnError
				});
			}
		},

		/**
		 * Creamos el registro del inventario en hana por medio de un xsjs 
		 * @oPostSAP: datos de envio a sap
		 * @retunrSAP: retorno de SAP (contiene numero de inventario y mensaje de confirmacion para usuario)
		 **/
		sendCreateSCP: function (oPostSAP, returnSAP) {
			//Formamos el post que se enviará a SCP 
			var oDataMaterial = oView.getModel("SelectedMaterial").getData();
			//Datos de la cabecera del inventario
			var oPost = {
				IBLNR: returnSAP.MessageV1,
				GJAHR: oView.byId("idCreationDate").getDateValue().getFullYear(),
				WERKS: oPostSAP.Werks,
				LGORT: oPostSAP.Lgort,
				STATUS: "CR", //NOTA: estado en curso
				CREA_DATE: oView.byId("idCreationDate").getDateValue(),
				CREA_USER: oDataUser.user,
				CREA_USER_TEXT: oDataUser.name,
				MOD_USER: oDataUser.user,
				MOD_USER_TEXT: oDataUser.name,
				POSITIONS: []
			};
			//Recorremos los materiales para formar los campos del post
			for (var i in oDataMaterial) {
				var nZelie = ((parseInt(i) + 1)).toString();
				var oPosition = {
					ZEILE: formatter.addZeros(nZelie, 2),
					MATNR: oDataMaterial[i].MATNR,
					MENGE: parseFloat(oDataMaterial[i].LABST),
					MEINS: oDataMaterial[i].MEINS,
					ERFMG: null,
					ERFME: oDataMaterial[i].MEINS,
					XNULL: ""
				};
				oPost.POSITIONS.push(oPosition);
			}

			var sPost = JSON.stringify(oPost);

			/*Funcion success del post*/
			var fnSuccess = function (oData) {
				oBusy.close();
				MessageBox.success(returnSAP.Message, {
					onClose: function (oAction) {
						oBusy.close();
						that.clearCreationProcess(true);
					}
				});
			};

			/*Funcion error del post*/
			var fnError = function (error) {
				oBusy.close();
				
				if (error.message && error.statusCode && error.statusText && error.responseText){
					var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
					//Error en la creacion
					MessageBox.show(Utils.geti18n(that, "titleAppInventory"), {
						icon: MessageBox.Icon.ERROR,
						title: Utils.geti18n(that, "msgErrorInventoryCreated"),
						actions: [MessageBox.Action.CLOSE],
						details: sDetailMessage,
						contentWidth: "20%"
					});
				} else {
					MessageBox.show(Utils.geti18n(that, "msgErrorAction"), {
						icon: MessageBox.Icon.ERROR,
						title: Utils.geti18n(that, "msgErrorAction"),
						actions: [MessageBox.Action.CLOSE],
						contentWidth: "20%"
					});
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

		/**
		 *  Funcion para recoger solamente los anexos del array que esten como items en el uploader
		 * (si no estan han sido borrados)
		 * NOTA: tenemos que hacer esto por el comportamiento estandar del component. La funcion fileDeleted
		 * no se dispara cuando el atributo instantUpload es false
		 **/
		setDataAttachment: function (ind) {
			var reader = new FileReader()
			var oNewInventory = oView.getModel("NewInventory").getData();

			if (ind < aItems.length && aItems.length !== 0) {
				var oFileUploader = that.byId(aItems[ind].getFileUploader()).oFileUpload.files;
				if(oFileUploader.length>0){
						oFileUploader = oFileUploader[0];
				}else{
						oFileUploader = aItems[ind]._internalFileIdWithinDragDropArray
				}
				reader.readAsDataURL(oFileUploader);

				reader.onload = function (e) {
					var oNewAttchment = {
						Aufnr: "",
						Banfn: "",
						Crdat: "",
						Crtim: "",
						Equnr: "",
						FileExt: "",
						IAnexo64: "",
						IAnxTipo: "",
						IFileName: "",
						Matnr: "",
						Objdes: "",
						Objno: "",
						Objtp: "",
						Objyr: "",
						Qmnum: "New", //Dato dummy necesario por keys de la entidad
						Tplnr: ""
					};
					var raw = e.target.result;
					var fContentB64 = raw.split("base64,")[1];
					//Insertamos en el objeto los datos del documento para su subida
					oNewAttchment.IAnexo64 = fContentB64;
					oNewAttchment.IFileName = oFileUploader.name;
					var aName = oFileUploader.name.split(".");
					oNewAttchment.IAnxTipo = aName[aName.length - 1];
					oNewInventory["attachments"].push(oNewAttchment);
					//that.setDataAttachment(ind+1);
				};

				reader.onerror = function (e) {
					sap.m.MessageToast.show(Utils.geti18n(that, 'msgErrorUploadAttachment'));
				};
			} else {
				//Continuamos a la vista de review
				var oNewInventoryAttachments = oView.getModel("NewInventory").getData().attachments;
				var oNewInventoryAttachmentsModel = new JSONModel(oNewInventoryAttachments);
				this._oWizardReviewPage.setModel(oNewInventoryAttachmentsModel, "Attachments");
				_oNavContainer.to(this._oWizardReviewPage);
			}

		},

		_handleNavigationToStep: function (iStepNumber) {
			var fnAfterNavigate = function () {
				_wizard.goToStep(_wizard.getSteps()[iStepNumber]);
				_oNavContainer.detachAfterNavigate(fnAfterNavigate);
			}.bind(this);

			_oNavContainer.attachAfterNavigate(fnAfterNavigate);
			that.backToWizardContent();
		},

		backToWizardContent: function () {
			_oNavContainer.backToPage(_oWizardContentPage.getId());
		},

		editStepOne: function () {
			that._handleNavigationToStep(0);
		},

		editStepTwo: function () {
			that._handleNavigationToStep(1);
		},

		editStepThree: function () {
			that._handleNavigationToStep(2);
		},

		goToEditPage: function (oEvent) {
			var iEditInventoryStep = oEvent.getSource().data("editInventoryStep");
			that._handleNavigationToStep(iEditInventoryStep);
			oView.byId("selectColumn").setVisible(true);
			oView.byId("idToolbarTabMat").setVisible(true);
		},

		/*****  CLEAR CREATION  ****/
		clearCreationProcess: function (bCancel) {
			oView.byId("idCreationDate").setDateValue(new Date());
			oView.byId("idCenters").setSelectedKey("");
			oView.byId("idWarehouses").setSelectedKey("");

			oView.byId("idWholeWarehouse").setSelected(false);
			oView.byId("idWholeLoc").setSelected(false);
			oView.byId("idSelection").setSelected(false);

			var oNewInventoryAttachments = oView.getModel("NewInventory").getData().attachments;
			var oNewInventoryAttachmentsModel = new JSONModel(oNewInventoryAttachments);
			this._oWizardReviewPage.setModel(oNewInventoryAttachmentsModel, "Attachments");

			_wizard.invalidateStep(this.byId("InventoryTypeStep"));
			_wizard.invalidateStep(this.byId("InventoryInfoStep"));
			that._handleNavigationToStep(0);
			_wizard.discardProgress(_wizard.getSteps()[0]);
			if (bCancel)
			// oRouter.navTo("InventoryManagement", true);
				//oRouter.navTo("InventoryCount", true);
				UserHandler.onNavBack(that);
		},

		/**** NAVEGACIÓN  ****/
		onNavBack: function () {
			UserHandler.onNavBack(that);
		},

		goToLaunchPad: function (oEvent) {
			//Limpiamos todos los items del uploader
			oRouter.navTo("LaunchPad", true);
		},

		onLogOut: function () {
			Utils.logOut(that, oRouter);
		},

		/**** HEADER ***/
		onLanguageIcon: function (evt) {
			UserHandler.onLanguageIcon(that, evt);
		},

		onLanguageChange: function (evt) {
			UserHandler.onLanguageChange(that, evt);
			//that._prepareCombobox();
			//that._getMatchCodes();
		},
		
		updateSelected: function(){
			var modelTabla = oView.getModel("Locations").getData();
			var aSelected = [];
			for(var Item in modelTabla){
				if(modelTabla[Item].SELECTED){
					aSelected.push(modelTabla[Item]);
				};		
			} 
			var oSelected = new JSONModel(aSelected);
			oView.setModel(oSelected, "Selections");
		},
		
		/*Función cuando se pulsa el checkbox de la cabecera de la tabla*/
		MarkRowSLocation:function(oEvent){
			let Check=oEvent.getSource();
			let modeloTabla = oView.getModel("Locations").getData();
			let IsCheck=Check.getSelected();
			let Reg = elementsFilteredLocation.aIndices;
			for(let x in Reg){
				modeloTabla[Reg[x]].SELECTED = IsCheck;
			}
			oView.getModel("Locations").refresh();
			this.additionalInfoVerification();
			that.updateSelected();
		},
		
		/*Función cuando se pulsa el checkbox de la cabecera de la tabla*/
		MarkRowS:function(oEvent){
			let Check=oEvent.getSource();
			let modeloTabla = oView.getModel("MaterialInv").getData();
			let IsCheck=Check.getSelected();
			let Reg = elementsFiltered.aIndices;
			for(let x in Reg){
				modeloTabla[Reg[x]].SELECTED = IsCheck;
			}
			oView.getModel("MaterialInv").refresh();
		},
		
		/*Función cuando se pulsa el checkbox de uno de los elementos de la tabla.*/
		MarkRowTableLocation:function(oEvent){
			let allSelected = true;
			let modeloTabla = oView.getModel("Locations").getData();
			let Reg = elementsFilteredLocation.aIndices;
			for(let x in Reg){ 
				let ChekBox=modeloTabla[Reg[x]].SELECTED;
				if(!ChekBox){allSelected = false; break;	} // si hay algún elemento que se deselecciona, se quita el checkbox de la cabecera
			}
			oView.getModel("Locations").refresh();
            if(!allSelected){this.getView().byId("checkboxColumnLocation").setSelected(false)}
            else{ this.getView().byId("checkboxColumnLocation").setSelected(true)}
            this.additionalInfoVerification();
            that.updateSelected();
		},
		
		/*Función cuando se pulsa el checkbox de uno de los elementos de la tabla.*/
		MarkRowTable:function(oEvent){
			let allSelected = true;
			let modeloTabla = oView.getModel("MaterialInv").getData();
			let Reg = elementsFiltered.aIndices;
			for(let x in Reg){ 
				let ChekBox=modeloTabla[Reg[x]].SELECTED;
				if(!ChekBox){allSelected = false; break;	} // si hay algún elemento que se deselecciona, se quita el checkbox de la cabecera
			}
			oView.getModel("MaterialInv").refresh();
            if(!allSelected){this.getView().byId("checkboxColumn").setSelected(false)}
            else{ this.getView().byId("checkboxColumn").setSelected(true)}
		}
	});

});