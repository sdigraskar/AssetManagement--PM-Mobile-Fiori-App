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
	"../utils/Storage",
	"../model/formatter",
	"sap/ui/core/util/Export",
	"sap/ui/core/util/ExportTypeCSV",
	'sap/ui/export/library',
	"sap/ui/export/Spreadsheet"
], function (Controller, Fragment, DateFormat, Filter, FilterOperator, JSONModel, MessageToast, MessageBox, unifiedLibrary, Utils,
	UserHandler, HanaConnections, SAPConnections, Storage, formatter, Export, ExportTypeCSV, exportLibrary, Spreadsheet) {
	"use strict";

	/*INI DECLARACION VARIABLES GLOBALES*/
	var that, oView, oRouter, flagSelection;
	var EdmType = exportLibrary.EdmType;
	var oBusy, oCloneModel, oSearchMaterial, oDataUser, oFilters, returnSAP,oPrinterDialog, oCountDialog, differencesForHana, oModelDifferences;
	/*FIN DECLARACION VARIABLES GLOBALES*/

	return Controller.extend("CFG.AssetsManagement.controller.InventoryDetail", {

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
			oSearchMaterial = this.byId("SearchMaterialDialog");
			oPrinterDialog = this.byId("InventoryPrinterDialog");
			oCountDialog = this.byId("CountInventoryDialog");

			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("InventoryDetail").attachPatternMatched(this.onObjectMatched, this);

			Utils.setClock(that);
			
			//MERY 28/03/2022
			if (sap.ui.Device.system.desktop){
				//Nota: seteamos row count mode a auto para que "calcule el numero de filas aprox visibles"
				oView.byId("tbMaterials").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Auto);
			}else if (sap.ui.Device.system.tablet){
				oView.byId("tbMaterials").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tbMaterials").setVisibleRowCount(2);
			}else if (sap.ui.Device.system.phone){
				oView.byId("tbMaterials").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tbMaterials").setVisibleRowCount(6);
			}

		},

		/**
		 * Funcion del routing de la vista, se ejecuta cada vez que se navega a la misma
		 **/
		onObjectMatched: function (oEvent) {
			//Datos del usuario 
			oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			//Datos de cabecera de la vista
			this.loadHeader();
			//Modelo limpo de modelo que controla la editabilidad de los elementos de la pantalla
			this.cleanModeModel()
			oView.byId("idSearchField").clear();
			oView.byId("idSearchZero").setSelected(false);
			//Recogemos datos del detalle del aviso
			var sInventoryId = oEvent.getParameter("arguments").INVENTORYID;
			this.getInventoryDetail(sInventoryId);
			
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "ttlInventoryDetail"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
		},

		setVisibleFailureData: function (boolean) {
			oView.byId("idFailureData").setVisible(boolean);
		},

		//**************       CARGA DE DATOS            **********

		/**
		 * Funcion para recoger el detalle del aviso desde HANA
		 **/
		getInventoryDetail: function (sInventoryId) {
			oBusy.open();
			//Funcion success de la llamada
			var fnSuccessMaterial = function (oDataInventory) {
				let oModeloMateriales = oView.getModel("InventoryDetail").getData();
				for (var i in oDataInventory.results){
                    var aResult = oModeloMateriales.POSITIONS.filter(element => {
                    	if ( element.MATNR === oDataInventory.results[i].MATNR){
                    		element.LGPBE = oDataInventory.results[i].LGPBE;
                    		element.SALK3 = parseFloat(oDataInventory.results[i].SALK3);
                    		element.LABST = parseFloat(oDataInventory.results[i].LABST);
                    		element.price = element.SALK3 / element.LABST;
                    		if(Number.isNaN(element.price))element.price = 0;
                    		element.WAERS = oDataInventory.results[i].WAERS;
                    		//console.log(element.MATNR, oDataInventory.results[i].LGPBE)
                    		return element.MATNR === oDataInventory.results[i].MATNR;
                    	}
					});
				}
				var oDetailModel = new JSONModel(oModeloMateriales);
				oView.setModel(oDetailModel, "InventoryDetail");
				
				for (var i in oModeloMateriales.POSITIONS) {
					that.setStatusRecount(oModeloMateriales.POSITIONS[i]);
				}
				
				oDetailModel.refresh();
				//Clonamos el modelo con los datos de backend
				oCloneModel = $.extend(true, {}, oDetailModel);
			}
			
			var fnSuccess = function (oDataInventory) {
				var aFiltersMat = [(new Filter("SWERK", FilterOperator.EQ, oDataInventory.WERKS))]; //HARDCODE PB16
				aFiltersMat.push(new Filter("LANGU", FilterOperator.EQ, oDataUser.language)); //HARDCODE idioma ES
				aFiltersMat.push(new Filter("LGORT", FilterOperator.EQ, oDataInventory.LGORT));

				for (var i in oDataInventory.POSITIONS) {
					that.setStatusRecount(oDataInventory.POSITIONS[i]);
					aFiltersMat.push(new Filter("MATNR", FilterOperator.EQ, oDataInventory.POSITIONS[i].MATNR));
					
				}
				HanaConnections.readTable("/Material" , fnSuccessMaterial, fnError, aFiltersMat, "", "");
				
				//Verificamos los status de las operaciones para mostrar el boton "contabilizar"
				that.checkStatusPositions(oDataInventory);
				//Setamos los datos en el modelo de la vista
				var oDetailModel = new JSONModel(oDataInventory);
				oView.setModel(oDetailModel, "InventoryDetail");
				oDetailModel.refresh();
				//Clonamos el modelo con los datos de backend
				oCloneModel = $.extend(true, {}, oDetailModel);
				
				oBusy.close();
			};

			//Funcion error de la llamada
			var fnError = function (error, response) {
				oBusy.close();
				
				if (error.message && error.statusCode && error.statusText && error.responseText){
					var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
					//Error en la creacion
					MessageBox.show(Utils.geti18n(that, "titleAppInventory"), {
						icon: MessageBox.Icon.ERROR,
						title: Utils.geti18n(that, "msgErrorInventoryDetail"),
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
			//Configuramos url ajax para la llamada al xsjs de hana
			var sUrl = "/DetInventory.xsjs?LANGU=" + oDataUser.language +
				"&WERKS=" + oDataUser.plant +
				"&IBLNR=" + sInventoryId;
			//Lamada a xsjs para traernos los datos
			HanaConnections.callAjax(sUrl, "GET", fnSuccess, fnError);
		},

		/**** EDITAR ****/
		editPage: function (oEvent) {
			oView.getModel("Mode").getData()["mode"] = "edition";
			oView.getModel("Mode").refresh();
			oView.byId("tbMaterials").setSelectionMode("MultiToggle");
		},
		
		printExcel: function(oEvent){
			oView.getModel("InventoryDetail");
		},

		/**
		 * Funcion para tratar una el estus de una posicion del inventario
		 **/
		setStatusRecount: function (oDataPosition) {
			//Un posicion estará en "verde" cunado su cantidad
			if (oDataPosition.ERFMG !== null && parseFloat(oDataPosition.ERFMG) !== 0 && oDataPosition.ERFMG !== "") {
				//1) Cuando tenga valor distinto de nulo, cero o vacío
				oDataPosition["STATUS"] = "Success";
			} else if (parseFloat(oDataPosition.ERFMG) === 0 && oDataPosition.XNULL !== "") {
				//2) El valor es cero pero esta marcado el flag de recuento cero
				oDataPosition["STATUS"] = "Success";
			} else {
				oDataPosition["STATUS"] = "None";
			}
		},

		/**
		 * Funcion que verifica si todas las posiciones de los materiales estan en
		 * "verde" para mostrar el boton de "Contabilizar diferencias"
		 **/
		checkStatusPositions: function (oDataInventory) {
			//Realizamos filtro usando el valor "None" del estatus
			var aResult = oDataInventory.POSITIONS.filter(element => {
				return element.STATUS === "None"
			});

			var oModelEdit = oView.getModel("Mode");
			var oDataEdit = oModelEdit.getData();
			//Si estan todas las filas en verde y el estatus del inventarios esta sin procesar mostramos
			//el boton
			if (aResult.length === 0 && oDataInventory.STATUS !== "PR") {
				oDataEdit.modeApprove = true;
			} else {
				oDataEdit.modeApprove = false;
			}
			oModelEdit.refresh();
		},

		/**
		 * Evento al seleccionar el check de recuento cero
		 **/
		onSelectCountZero: function (oEvent) {
			//Recogemos el dato de la fila que estamos pulsando
			var oRow = oEvent.getSource().getBindingContext("InventoryDetail").getObject()
			oRow.XNULL = oEvent.getParameter("selected") ? "X" : "";
			//Si estamos marcando el flag seteamos la cantidad a 0
			if (oRow.XNULL === "X") oRow.ERFMG = "0";
			//Verificamos estatus de la fila
			//this.setStatusRecount(oRow);
			//Refrescamos el modelo
			oView.getModel("InventoryDetail").refresh();
			oRow.modified = true; //FJGS marco que se ha modificado para recuento
			
			//FJGS  INC0300628  Solicitan que se borre el campo de busqueda al cambiar el valor del input
			that.onFinishChangeCant();
			
		},


		/**
		 * Evento que salta al cambiar el valor de la cantidad de la tabla
		 **/
		onChangeCant: function (oEvent) {
			///Recogemos el dato de la fila que estamos pulsando
			var oRow = oEvent.getSource().getBindingContext("InventoryDetail").getObject()
			oRow.ERFMG = oEvent.getParameter("value");
			//Verificamos estatus de la fila
			//this.setStatusRecount(oRow);
			//Refrescamos el modelo
			oView.getModel("InventoryDetail").refresh();
			oRow.modified = true; //FJGS marco que se ha modificado para recuento
		},
		
		onFinishChangeCant: function (oEvent){
			//FJGS  INC0300628  Solicitan que se borre el campo de busqueda al cambiar el valor del input
			//FJGS 20/10/2022 solo se aplica este cambio si el campo de filtro estaba vacío
				if(oView.byId("idSearchField").getValue() != ""){
					oView.byId("idSearchField").setValue();
					that.filterGlobally();
					oView.byId("idSearchField").focus();
				}
				
		},

		/**
		 * Funcion para aplicar filtros locales sobre los datos de la tabla ya bindeados
		 **/
		filterGlobally: function () {
			var sSearch = oView.byId("idSearchField").getValue();
			var oFilterIBLNR = new sap.ui.model.Filter({
				path: "IBLNR",
				operator: sap.ui.model.FilterOperator.Contains,
				value1: sSearch
			});
			var oFilterMATNR = new sap.ui.model.Filter({
				path: "MATNR",
				operator: sap.ui.model.FilterOperator.Contains,
				value1: sSearch
			});
			var oFilterMAKTX = new sap.ui.model.Filter({
				path: "MAKTX",
				operator: sap.ui.model.FilterOperator.Contains,
				value1: sSearch
			});
			var oFilterZEILE = new sap.ui.model.Filter({
				path: "ZEILE",
				operator: sap.ui.model.FilterOperator.Contains,
				value1: sSearch
			});
			var oFilterMENGE = new sap.ui.model.Filter({
				path: "MENGE",
				operator: sap.ui.model.FilterOperator.EQ,
				value1: parseFloat(sSearch)
			});
			var oFilterMEINS = new sap.ui.model.Filter({
				path: "MEINS",
				operator: sap.ui.model.FilterOperator.Contains,
				value1: sSearch
			});
			var oFilterERFMG = new sap.ui.model.Filter({
				path: "ERFMG",
				operator: sap.ui.model.FilterOperator.EQ,
				value1: parseFloat(sSearch)
			});
			var oFilterERFME = new sap.ui.model.Filter({
				path: "ERFME",
				operator: sap.ui.model.FilterOperator.Contains,
				value1: sSearch
			});

			var allFilter = new sap.ui.model.Filter([oFilterIBLNR, oFilterZEILE, oFilterMENGE, oFilterMEINS, oFilterERFMG, oFilterERFME,
				oFilterMATNR, oFilterMAKTX
			], false);
			oFilters = allFilter;
			that.byId("tbMaterials").getBinding("rows").filter(allFilter);
		},

		/**
		 * Funcion para agreagar el filtro de contabilizados a cero
		 **/
		filterZeroCheck: function (oEvent) {
			if (oEvent.getParameter("selected")) {
				var oFilterXNULL = new sap.ui.model.Filter({
					path: "XNULL",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: "X"
				});
				oFilters.push(oFilterXNULL);
			}
			this.byId("tbMaterials").getBinding("rows").filter(oFilters);
		},

		scanMaterial: function () {
			var fnResultScan = function (sResult) {
				//Verificamos si hay algun material para el codigo leido
				var aPositions = oView.getModel("InventoryDetail").getData().POSITIONS;
				var aResult = aPositions.filter(element => {
					return element.MATNR === sResult
				});

				if (aResult.length > 0) {
					//Limpiamos barra de busqueda
					oView.byId("idSearchField").clear();
					var aFilter = [];
					var oFilterMATNR = new sap.ui.model.Filter({
						path: "MATNR",
						operator: sap.ui.model.FilterOperator.Contains,
						value1: sResult
					});
					aFilter.push(oFilterMATNR);
					that.byId("tbMaterials").getBinding("rows").filter(aFilter);
				} else {
					//Material no encontrado
					MessageBox.confirm(Utils.geti18n(that, "msgErrorNoDataScan"), {
						actions: [MessageBox.Action.YES, MessageBox.Action.NO],
						onClose: function (oAction) {
							if (oAction === MessageBox.Action.YES) {
								that.scanMaterial();
							}
						}
					});
				}
			};
			Utils.openReadBarCode(this, fnResultScan)
		},

		/**
		 * Funcion para guardar los cambios realizados en el inventario en la BD de HANA
		 * Se hará por medio de un servicio xsjs ya que la acutalización es para dos 
		 * tablas relacionadas (INVENTORY e INVETORY_POSITIONS)
		 **/
		updateInventoryHana: function () {
			oBusy.open();
			//Actualizamos los datos de la cabecera del inventario
			var oDataInventory = oView.getModel("InventoryDetail").getData();
			//NOTA://Setamos el ctatus con el dato instanciado en el contexto del controlador "_modeUpdateHana"!!!!!!
			var sStatus = that._modeUpdateHana === "UPD" ? that.getStatusUpdate(oDataInventory.POSITIONS) : that._modeUpdateHana;
			oDataInventory.STATUS = sStatus;
			oDataInventory.MOD_USER = oDataUser.user;
			oDataInventory.MOD_USER_TEXT = oDataUser.name;
			//Recorremos las posiciones para tratar los valores de cantidad en blanco (para sutituirlos por nulos)
			for (var i = 0; i<oDataInventory.POSITIONS.length; i ++){
				if (oDataInventory.POSITIONS[i].ERFMG === "") oDataInventory.POSITIONS[i].ERFMG = null;
			}

			/**Funcion succes del update**/
			var fnSuccess = function (ret) {
				oBusy.close();
				//El retorno del xsjs cuando el update es correcto se corresponde con el numero de inventario
				//moficado
				if (ret !== undefined) {
					var sMessage = that._modeUpdateHana === "UPD" ? Utils.geti18n(that, "msgErrorSucessModify", [oDataInventory.IBLNR]) : returnSAP.Message;
					MessageBox.success(sMessage, {
						onClose: function (oAction) {
							//Resetamos botonera 
							that.cleanModeModel();
							//INI MOD FGP 24.09.2020: Cuando se contabilizan diferencias volvermos al listado
							if (that._modeUpdateHana === "UPD"){
								//Recargamos datos de la vista
								that.getInventoryDetail(oDataInventory.IBLNR);
							}else{
								//Volvemos al listado
								that.onNavBack();	
							}
							//FIN MOD FGP 24.09.2020: Cuando se contabilizan diferencias volvermos al listado
						}
					});
				} else {
					//Error en la modificacion (NO DEBERIA OCURRIR el xsjs no tiene gestion de errores)
					MessageBox.show(Utils.geti18n(that, "titleAppInventoryCount"), {
						icon: MessageBox.Icon.ERROR,
						title: Utils.geti18n(that, "msgErrorInventoryCreated"),
						actions: [MessageBox.Action.CLOSE],
						details: sDetailMessage,
						contentWidth: "20%"
					});
				}
			};

			/**Funcion error del update**/
			var fnError = function (error) {
				oBusy.close();
				//Error en la modificacion
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				MessageBox.show(Utils.geti18n(that, "titleAppInventoryCount"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrorInventoryCreated"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			var sPost = JSON.stringify(oDataInventory);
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
		 * Funcion para verificar el estatus del inventarios quew se grabará en hana dependiendo del estatus de las las posiciones
		 * @retunr: CR (en curso, falta alguna poscion verde)/AP (a aprobar, estan todas verdes)
		**/
		getStatusUpdate: function(aPositions){
			//Filtramos las posiciones por estatus "success"
			var aSuccess = aPositions.filter(element =>{
				return element.STATUS === "Success"
			});
			var retStatus = aSuccess.length === aPositions.length ? "AP" : "CR";
			return retStatus;
		},

		/**
		 * Funcion que inicia el proceso de contabilización a SAP
		 **/
		sendCountSAP: function () {
			//FJGS recupero los datos que había y los que hay
			//Recogemos los actuales
			var oInventory = oView.getModel("InventoryDetail").getData();
			var current = oInventory.POSITIONS;
			var currency = current[0].WAERS;
			//FJGS si estoy eligiendo lineas lo manejo por separado
			if(oView.getModel("Mode").getData().mode === 'edition'){
				var oCloneInventory = $.extend(true, {}, oCloneModel.getData());
				var originalData = oCloneInventory.POSITIONS;
				oView.getModel("InventoryDetail").getData().POSITIONS = originalData;
				var selectedIndices = oView.byId("tbMaterials").getSelectedIndices();
				var myPositions = [];
				var totalPrice = 0;
				for(var i in selectedIndices){
					var mySelection = originalData[oView.byId("tbMaterials").getContextByIndex(selectedIndices[i]).getPath().split("POSITIONS/")[1]];
					myPositions.push(mySelection);
				}
				current = myPositions;
				
				//FJGS cierro la edición para evitar problemas
			}
			
			//calculo las diferencias
			oModelDifferences = [];
			var differences = [];
			differencesForHana = [];
			current.forEach(function(o){
				var found = false;
				var diff = parseFloat(o.ERFMG.replace(",","."),10) - parseFloat(o.MENGE.replace(",","."),10);
				if(diff != 0){
					differencesForHana.push({Werks: oInventory.WERKS, Lgort: oInventory.LGORT, Matnr: o.MATNR, Labst: diff});
					
					o.valueCalculated = (Math.round((o.price * diff*100))/100).toLocaleString("es-ES");
					var textDiff = o.MAKTX+" ("+o.MATNR+") :  "+diff + " " + o.MEINS + " ; " + o.valueCalculated + " " + o.WAERS +"\n";
					totalPrice+= (Math.round((o.price * diff*100))/100);
					differences.push(textDiff);
					oModelDifferences.push({ MAKTX: o.MAKTX, MATNR:o.MATNR, difference: diff, MEINS:o.MEINS , valueCalculated:o.valueCalculated.replace(",",".") , WAERS:o.WAERS, LGPBE:o.LGPBE});
				}
			});
			//differences.push(Utils.geti18n(that, "tblTotalValue")+ ": " + totalPrice.toLocaleString("es-ES") + " " + currency);
			var msgText = differences.join("\n");//+"\n"+Utils.geti18n(this, "msgSaveInventoryDetail");
			var countDialogData = {
				count:msgText,
				total: (Utils.geti18n(that, "tblTotalValue")+ ": " + totalPrice.toLocaleString("es-ES") + " " + currency)
			};
			countDialogData = new JSONModel(countDialogData);
			oView.setModel(countDialogData,"countDialogData");
			oModelDifferences = new JSONModel(oModelDifferences);
			oCountDialog.open();
			/*MessageBox["confirm"](msgText, {
				actions: [MessageBox.Action.YES, MessageBox.Action.NO, Utils.geti18n(that, "globalExportSCV")],
				onClose: function (oAction) {
					if (oAction === MessageBox.Action.YES) {
						that.updateInventorySAP("CO");
					}else if(oAction === Utils.geti18n(that, "globalExportSCV")){
						var oAlertModel = that.getView().getModel("Alerts");
						var oExport = new Export({
							exportType: new ExportTypeCSV({
								separatorChar: ";"
							}),
							models: oModelDifferences,
							rows: {
								path: "/",
								filters: oFilters
							},
							columns: [{
								name: Utils.geti18n(that, "tblColMatDesc"),
								template: {
									content: "{MAKTX}"
								}
							}, {
								name: Utils.geti18n(that, "tblColMaterial"),
								template: {
									content: "{MATNR}"
								}
							}, {
								name: Utils.geti18n(that, "lblQuant"),
								template: {
									content: "{difference}"
								}
							}, {
								name: Utils.geti18n(that, "tblColUnit"),
								template: {
									content: "{MEINS}"
								}
							}, {
								name: Utils.geti18n(that, "tblColValue"),
								template: {
									content: "{valueCalculated}"
								}
							}, {
								name: Utils.geti18n(that, "lblCoin"),
								template: {
									content: "{WAERS}"
								}
							}]
						});
						oExport.saveFile().catch(function (oError) {
							MessageBox.error("Error al descargar el excel. ¡Es posible que el navegador no lo permita!\n\n" + oError);
						}).then(function () {
							oExport.destroy();
						});
					}
				}
			});*/
		},
		
		onCloseCountDialog: function(){
			oCountDialog.close();
		},
		onAcceptCountDialog: function(){
			oCountDialog.close();
			that.updateInventorySAP("CO");
		},
		onExportCountdialog: function(){
			var aColumns = [];
			aColumns.push({
				label: Utils.geti18n(that, "tblColMatDesc"),
				property: "MAKTX",
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "tblColMaterial"),
				property: "MATNR", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblQuant"),
				property: "difference", 
				type: EdmType.Number,
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "tblColUnit"),
				property: "MEINS", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "tblColValue"),
				property: "valueCalculated", 
				type: EdmType.Number,
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblCoin"),
				property: "WAERS", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblLocInWarehouse"),
				property: "LGPBE", 
				textAlign: "center"
			});
			
		
			var mSettings = {
				workbook: {
					columns: aColumns,
					context: {},
				},
				dataSource: oModelDifferences.getData(),
				fileName: ("Data.xlsx")
			};
			var oSpreadsheet = new sap.ui.export.Spreadsheet(mSettings);
			oSpreadsheet.build();
},
					
		

		/**
		 * Funcion para formar enviar la contabilizacion a SAP
		 **/
		updateInventorySAP: function (modo) {
			if(modo== undefined){
				modo = "RE";
			}
			oBusy.open();
			//Recogemos los datos del inventario para formar el post a SAP
			var oDataInventory = oView.getModel("InventoryDetail").getData();
			if(modo === "CO"){
				oDataInventory = oCloneModel.getData();
			}
			var dateCrear = new Date(oDataInventory.CREA_DATE)
			var oPostSAP = {
				PInv: oDataInventory.IBLNR,
				PYear: oDataInventory.GJAHR,
				PFecha: formatter.dateToDateSAP(new Date(oDataInventory.CREA_DATE)),
				RegInventarioToMaterial: [],
				ReturnSet: [],
				PModo: modo
			};

			//Añadimos las posciones
			var aMaterials = oView.getModel("InventoryDetail").getData().POSITIONS;
			var myPositions = [];
			if(modo === "RE"){
				for(var i in aMaterials){
					var mySelection = aMaterials[i];
					if(mySelection.modified == true){
						myPositions.push(mySelection);
					}
				}
			}
			//FJGS si estoy eligiendo lineas lo manejo por separado
			else if(oView.getModel("Mode").getData().mode === 'edition'){
				aMaterials = oView.getModel("InventoryDetail").getData().POSITIONS;
				var selectedIndices = oView.byId("tbMaterials").getSelectedIndices();
				for(var i in selectedIndices){
					var mySelection = aMaterials[oView.byId("tbMaterials").getContextByIndex(selectedIndices[i]).getPath().split("POSITIONS/")[1]];
					myPositions.push(mySelection);
				}
			}else{
				myPositions = aMaterials;
			}
			
			
			for (var i in myPositions) {
				var oMaterial = {
					Zeile: myPositions[i].ZEILE,
					Matnr: myPositions[i].MATNR,
					Erfmg: formatter.formatCantSAP(myPositions[i].ERFMG.toString()),
					Erfme: myPositions[i].ERFME,
					Xnull: (myPositions[i].XNULL === "X") ? true : false
				}
				oPostSAP.RegInventarioToMaterial.push(oMaterial);
			}

			/**Funcion succes del POST**/
			var fnSuccess = function (oData) {
				
				
				//FJGS ahora también tengo que guardar los contabilizados
				
				oBusy.close();
				//Verificamos mensaje del return
				if (oData.ReturnSet.results[0].Type === "S") {
					//La contabilizacion ha ido ok, guardamos mensaje para mostralo posteriormente
					returnSAP = oData.ReturnSet.results[0];
					//Actualizamos registro de Hana con el nuevo estado
					that._modeUpdateHana = "PR";
					if(modo === "RE"){
						that._modeUpdateHana = "UPD";
					}else if(oView.getModel("Mode").getData().mode === 'edition'){
						var selectedIndices = oView.byId("tbMaterials").getSelectedIndices();
						for(var i in selectedIndices){
							var mySelection = aMaterials[oView.byId("tbMaterials").getContextByIndex(selectedIndices[i]).getPath().split("POSITIONS/")[1]];
							mySelection.COUNT = "X";                         
						}
						if(selectedIndices.length !== aMaterials.length){
							that._modeUpdateHana = "UPD";
						}
						
						var allCounted = true;
						for(var n in aMaterials){
							var mySelection = aMaterials[n];
							if(mySelection.COUNT !== "X"){
								allCounted = false;
								break;
							}                         
						}
						
						if(allCounted){that._modeUpdateHana = "PR";}
					}else if(modo === "CO"){
						//FJGS actualizo stock en hana
						HanaConnections.reloadStock({material: differencesForHana});
					}else{
						for(var i in aMaterials){
							var mySelection = aMaterials[i];
							mySelection.COUNT = "X";                         
						}
					
					}
					oView.getModel("InventoryDetail").refresh();
					that.updateInventoryHana();
				}else{
					MessageBox.error(oData.ReturnSet.results[0].Message);
				}
			};

			/**Funcion error del POST**/
			var fnError = function (error) {
				oBusy.close();
				//Error en la modificacion
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				MessageBox.show(Utils.geti18n(that, "titleAppInventoryCount"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrorInventoryCreated"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/RegInventarioSet", oPostSAP, fnSuccess, fnError);
		},

		/**
		 * Boton para limpiar filtros locales 
		 **/
		clearAllFilters: function () {
			that.byId("tbMaterials").getBinding("rows").filter([]);
			oFilters = [];
			oView.byId("idSearchField").clear();
			oView.byId("idSearchZero").setSelected(false);
		},

		/**** GUARDAR TABS ****/
		/**
		 * Funcion asociada a los botones de guardado del detalle del aviso
		 **/
		savePage: function (oEvent) {
			this._modeUpdateHana = "UPD"; //Definimos el proceso de actualización de hana 
			this._handleMessageBoxOpen(Utils.geti18n(this, "msgSaveInventoryDetail"), "confirm", this.updateInventorySAP);
		},

		cancelEdition: function (oEvent) {
			oView.getModel("Mode").getData()["mode"] = "display";
			oView.getModel("Mode").refresh();
			oView.byId("tbMaterials").setSelectionMode("None");
			that.setDataClone();
		},

		/**
		 * Funcion para setear los datos del modelo clonado al cancelar las modificaciones de la vista
		 * sin llegar a salvar
		 **/
		setDataClone: function () {
			oBusy.open();
			var oDataInventory = $.extend(true, {}, oCloneModel.getData());
			//Tratamiento del estatus de las filas
			/*for (var i in oDataInventory.POSITIONS) {
				that.setStatusRecount(oDataInventory.POSITIONS[i]);
			}*/
			//Verificamos los status de las operaciones para mostrar el boton "contabilizar"
			that.checkStatusPositions(oDataInventory);
			//Setamos los datos en el modelo de la vista
			var oDetailModel = new JSONModel(oDataInventory);
			oView.setModel(oDetailModel, "InventoryDetail");
			oDetailModel.refresh();
			oBusy.close();
			//Clonamos el modelo con los datos de backend
			oCloneModel = $.extend(true, {}, oDetailModel);
		},

		/***  FOOTER  **/
		handleCancel: function () {
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCancel"), "warning");
		},

		handleSubmit: function (oEvent) {
			var sCreation = oEvent.getSource().data("creation");
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCreate", [sCreation]), "confirm");
		},

		_handleMessageBoxOpen: function (sMessage, sMessageBoxType, fnCallback) {
			MessageBox[sMessageBoxType](sMessage, {
				actions: [MessageBox.Action.YES, MessageBox.Action.NO],
				onClose: function (oAction) {
					if (oAction === MessageBox.Action.YES) {
						fnCallback();
					}
				}
			});
		},

		/**** SEARCH MATERIAL ****/

		searchInventory: function () {
			oView.byId("idFormSearchMaterial").setVisible(true);
			oSearchMaterial.open();
		},

		closeMaterialDialog: function () {
			oView.byId("idFormSearchMaterial").setVisible(true);
			oSearchMaterial.close();
		},

		/**** NAVEGACION ****/
		onNavBack: function () {
			//Limpiamos formularios de posiciones creados por js
			//oView.byId("idStopVBox").destroyItems();
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeInventoryData"] = "display";
			oView.getModel("Mode").refresh();
			oView.byId("tbMaterials").setSelectionMode("None");
			//Limpiamos anexos no subidos de la lista
			//that.cleanItemsNoUpload();
			//that.blockFooter(true);
			UserHandler.onNavBack(that);
		},

		onNavToOrderDetail: function (oEvent) {
			var iOrderCode = oEvent.getSource().getProperty("text");
			oRouter.navTo("OrderDetail", {
				ORDERID: iOrderCode
			});
		},

		goToLaunchPad: function (oEvent) {
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeInventoryData"] = "display";
			oView.byId("tbMaterials").setSelectionMode("None");
			oView.getModel("Mode").refresh();
			oRouter.navTo("LaunchPad", true);
		},

		onLogOut: function (oEvent) {
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeInventoryData"] = "display";
			oView.byId("tbMaterials").setSelectionMode("None");
			oView.getModel("Mode").refresh();
			//Limpiamos anexos no subidos de la lista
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
		},

		/**** FOOTER ****/
		blockFooter: function (bStatus) {
			oView.byId("btnCreateOrder").setEnabled(bStatus);
			oView.byId("btnNotifOK").setEnabled(bStatus);
			oView.byId("btnNotifEnd").setEnabled(bStatus);
			oView.byId("btnApprove").setEnabled(bStatus);
			oView.byId("btnReject").setEnabled(bStatus);
		},

		/**
		 * Funcion para setear el modelo de editabilidad de la vista limpio
		 **/
		cleanModeModel: function () {
			var modelApp = {
				"mode": "display",
				"modeApprove": false
			};
			var oModel = new JSONModel(modelApp);
			oView.setModel(oModel, "Mode");
			oView.byId("tbMaterials").setSelectionMode("None");
		},
		
		printInventory: function(){
			//Formamos array para el desplegable de impresora de los datos parametrizados en el usurio
			var aUserPrinter = [];
			for (var i in oDataUser.printer) {
				var oDataPrinter = {
					key: oDataUser.printer[i],
					text: oDataUser.printername[i]
				}
				aUserPrinter.push(oDataPrinter);
			}

			if (aUserPrinter.length > 0) {
				//Formamos modelo y abrimos dialogo
				var oModel = new JSONModel(aUserPrinter);
				oView.setModel(oModel, "UserPrinter");
				oModel.refresh();
				oPrinterDialog.open();
			} else {
				MessageBox.error(Utils.geti18n(that, 'msgErrorNoPrinterUser'));
			}

		},
		
		handlePrintConfirm: function () {
			oBusy.open();
			//Recogemos los datos del inventario para formar el post a SAP
			var oDataInventory = oView.getModel("InventoryDetail").getData();
			var dateCrear = new Date(oDataInventory.CREA_DATE)
			var oPostSAP = {
				PInv: oDataInventory.IBLNR,
				PYear: oDataInventory.GJAHR,
				PModo: 'IM',
				PImpr: oDataInventory.PImpr,
				PFecha: formatter.dateToDateSAP(new Date(oDataInventory.CREA_DATE)),
				RegInventarioToMaterial: {"results" : []},  // RegInventarioToMaterial-->RegistroInventarioToMaterial
				ReturnSet:[]
			};
			
			/**Funcion succes del POST**/
			var fnSuccess = function (oData) {
				oBusy.close();
				//Verificamos mensaje del return
				if (oData.ReturnSet.results[0].Type === "S") {
					//La contabilizacion ha ido ok, guardamos mensaje para mostralo posteriormente
					returnSAP = oData.ReturnSet.results[0];
					//Actualizamos registro de Hana con el nuevo estado
					//that._modeUpdateHana = "PR";
					
					//Success en la creacion
					var sTotalMessage = Utils.geti18n(that, "msgInfoPrintInventory");
					MessageBox.success(sTotalMessage);
					//that.updateInventoryHana();
					oPrinterDialog.close();
				}else{
					MessageBox.error(oData.ReturnSet.results[0].Message);
				}
			};

			/**Funcion error del POST**/
			var fnError = function (error) {
				oBusy.close();
				//Error en la modificacion
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				MessageBox.show(Utils.geti18n(that, "titleAppInventoryCount"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrorInventoryCreated"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/RegInventarioSet", oPostSAP, fnSuccess, fnError);
		},
		
		onMaterialselectionChange: function(oEvent){
			try{
			var oModelEdit = oView.getModel("Mode");
			var oDataEdit = oModelEdit.getData();
			var oDataInventory = oView.getModel("InventoryDetail").getData();
			
			if(oEvent.getParameter("selectAll") === true){
				if(flagSelection === true){
					oView.byId("tbMaterials").removeSelectionInterval(0,oView.getModel("InventoryDetail").getData().POSITIONS.length-1);
				}else{
					var aMaterials = oView.getModel("InventoryDetail").getData().POSITIONS;
					var selectedIndices = oView.byId("tbMaterials").getSelectedIndices();
					var myPositions = [];
					var indicesToDelete = [];
					for(var i = selectedIndices.length-1; i>-1;i--){
						var mySelection = aMaterials[oView.byId("tbMaterials").getContextByIndex(selectedIndices[i]).getPath().split("POSITIONS/")[1]];
						if(mySelection.STATUS !== "Success" || mySelection.COUNT === "X"){
							indicesToDelete.push(selectedIndices[i]);
							//oView.byId("tbMaterials").removeSelectionInterval(selectedIndices[i],selectedIndices[i]);
						}
					}
					
					indicesToDelete.forEach(function(indice){oView.byId("tbMaterials").removeSelectionInterval(indice,indice);});
				}
			}else{
				var selectedRow = oEvent.getParameter("rowIndex");
				var aMaterials = oView.getModel("InventoryDetail").getData().POSITIONS;
				var mySelection = aMaterials[oView.byId("tbMaterials").getContextByIndex(selectedRow).getPath().split("POSITIONS/")[1]];
				if(mySelection.STATUS !== "Success" || mySelection.COUNT === "X"){
					oView.byId("tbMaterials").removeSelectionInterval(selectedRow,selectedRow);
				}
			}
			
			if(oDataInventory.STATUS !== "PR" && oView.byId("tbMaterials").getSelectedIndices().length >0){
				oDataEdit.modeApprove = true;
			}else{
				oDataEdit.modeApprove = false;
			}
			oModelEdit.refresh();
			
			if(oView.byId("tbMaterials").getSelectedIndices().length >0){
				flagSelection = true;
			}else{
				flagSelection = false;
			}
			
			}catch(e){
				//he quitado la selección de la tabla
			}
		},

		/**
		 * Cerramos dialogo de la orden
		 **/
		handlePrintCancel: function () {
			oPrinterDialog.close();
		},

	});

});