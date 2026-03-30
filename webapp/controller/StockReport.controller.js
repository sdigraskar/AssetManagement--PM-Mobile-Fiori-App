sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/core/Fragment",
	"sap/ui/core/format/DateFormat",
	"sap/ui/core/util/Export",
	"sap/ui/core/util/ExportTypeCSV",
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
], function (Controller, Fragment, DateFormat, Export, ExportTypeCSV, Filter, FilterOperator, JSONModel, MessageToast, MessageBox,
	unifiedLibrary, Utils, UserHandler, HanaConnections, SAPConnections, Storage, formatter) {
	"use strict";
	var that, oView, oRouter;
	var oBusy, oStockDetailDialog;
	var oCloneEquipModel;
	var _oFilters;
	var oCurrentUser; 
//
	return Controller.extend("CFG.AssetsManagement.controller.StockReport", {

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
			oStockDetailDialog = this.byId("StockDetailDialog");
			oCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			Utils.setClock(that);

			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("StockReport").attachPatternMatched(this.onObjectMatched, this);

		},
		
		/**
		 * Funcion del routing de la vista, se ejecuta cada vez que se navega a la misma
		 **/
		onObjectMatched: function () {
			that.loadHeader();
			that.loadInitialData(oCurrentUser.plant);
			//that.loadHardcodeInfo();
			that.clearColumnsSort();
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleAppStockReport"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
			//Exclusivo de pantalla de listado:
			//Nota: seteamos row count mode a auto para que "calcule el numero de filas aprox visibles"
			oView.byId("tblMaterial").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Auto);
		},
		
		clearColumnsSort: function(){
			var aColumns = oView.byId("tblMaterial").getColumns();
			for(var i in aColumns)
				aColumns[i].setSorted(false);
		},

		//**************       CARGA DE DATOS            **********
		
		loadInitialData: function(sLocation){
			var fnSuccess = function (oData) {
				//Setamos los datos en la vista en el core
				var oModel = new JSONModel(oData.results);
				oModel.setSizeLimit(oData.results.length);
				oView.setModel(oModel, "Material");
			};
	
			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetMaterial'));
			};
	
			//Filtros de planta
			var aFilters = [(new Filter("SWERK", FilterOperator.EQ, sLocation))]; //HARDCODE PB16
			aFilters.push(new Filter("LANGU", FilterOperator.EQ, oCurrentUser.language)); //HARDCODE idioma ES
			var oFilters = new Filter({ filters: aFilters, and: true });
	
			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Material" , fnSuccess, fnError, oFilters, "", "");
		},
		
		/**
		 * Funcion asociada al evento sincronizar de la tabla, recarga los datos inciales de la lista
		 **/
		synchronize: function(){
			that.loadInitialData(oCurrentUser.plant);
		},
		
		/**
		 * Funcion para aplicar filtros locales sobre los datos de la tabla ya bindeados
		 **/
		filterGlobally: function () {
			//MERY 09/03/2022 si mandan text*text filtrar por ambos terminos
			
			var aFilters = [];
			var sSearch = oView.byId("idSearchField").getValue();
			if(sSearch !== ""){
				var aColumns = ["SWERK", "MATNR", "MAKTX", "LGORT", "LGPBE", "MATKL", "LABST", "MEINS", "SALK3", "WAERS", 
					"KZKRI", "DISMM", "MINBE", "DISLS", "DSDMI", "DSTMA", "BSTFE", "MABST", "ZMANUFACTURER", "ZMANUF_REF"];
				aFilters = Utils.buildFilterGlobally(sSearch, aColumns, [] );
			}
			
			var allFilters = new sap.ui.model.Filter(aFilters, false);
			_oFilters = allFilters;
			that.byId("tblMaterial").getBinding("rows").filter(allFilters);
		},

		/**
		 * Boton para limpiar filtros locales 
		 **/
		clearAllFilters: function () {
			that.byId("tblMaterial").getBinding("rows").filter([]);
			_oFilters = [];
			oView.byId("idSearchField").setValue("");
		},
		
		/***  EXPORT  ****/
		exportToCSV: function (oEvent) {
			var oMaterialModel = this.getView().getModel("Material");

			var oExport = new Export({

				// Type that will be used to generate the content. Own ExportType's can be created to support other formats
				exportType: new ExportTypeCSV({
					separatorChar: ";"
				}),

				// Pass in the model created above
				models: oMaterialModel,

				// binding information for the rows aggregation
				rows: {
					path: "/",
					filters: _oFilters
				},
				
				// column definitions with column name and binding info for the content
				columns: [{
					name: Utils.geti18n(that, "tblCenter"),
					template: {
						content: "{SWERK}"
					}
				}, {
					name: Utils.geti18n(that, "tblColMaterial"),
					template: {
						content: "{MATNR}"
					}
				},{
					name: Utils.geti18n(that, "tblColMatDesc"),
					template: {
						content: "{MAKTX}"
					}
				},  {
					name: Utils.geti18n(that, "tblWarehouse"),
					template: {
						content: "{LGORT}"
					}
				}, {
					name: Utils.geti18n(that, "lblLocInWarehouse"),
					template: {
						content: "{LGPBE}"
					}
				}, {
					name: Utils.geti18n(that, "articleGroup"),
					template: {
						content: "{MATKL}"
					}
				}, {
					name: Utils.geti18n(that, "tblColFreeLoc"),
					template: {
						content: "{LABST}"
					}
				}, {
					name: Utils.geti18n(that, "tblColUnit"),
					template: {
						content: "{MEINS}"
					}
				}, {
					name: Utils.geti18n(that, "tblColValue"),
					template: {
						content: "{SALK3}"
					}
				}, {
					name: Utils.geti18n(that, "lblCoin"),
					template: {
						content: "{WAERS}"
					}
				}, {
					name: Utils.geti18n(that, "tblColCriticalPart"),
					template: {
						content: "{KZKRI}"
					}
				}, {
					name: Utils.geti18n(that, "tblColCaractPla"),
					template: {
						content: "{DISMM}"
					}
				}, {
					name: Utils.geti18n(that, "tblColPointOfOrder"),
					template: {
						content: "{MINBE}"
					}
				}, {
					name: Utils.geti18n(that, "tblColLotSizePlani"),
					template: {
						content: "{DISLS}"
					}
				}, {
					name: Utils.geti18n(that, "tblColLotSizeMin"),
					template: {
						content: "{DSDMI}"
					}
				}, {
					name: Utils.geti18n(that, "tblColLotSizeMax"),
					template: {
						content: "{DSTMA}"
					}
				}, {
					name: Utils.geti18n(that, "tblColLotFixed"),
					template: {
						content: "{BSTFE}"
					}
				}, {
					name: Utils.geti18n(that, "tblColStockMax"),
					template: {
						content: "{MABST}"
					}
				}, {
					name: Utils.geti18n(that, "tblMaker"),
					template: {
						content: "{ZMANUFACTURER}"
					}
				}, {
					name: Utils.geti18n(that, "tblMakerRef"),
					template: {
						content: "{ZMANUF_REF}"
					}
				}]
			});

			// download exported file
			oExport.saveFile().catch(function (oError) {
				MessageBox.error(Utils.geti18n(that, "msgErrorDownloadExcel") + "\n\n" + oError);
			}).then(function () {
				oExport.destroy();
			});
		},

		/*       DETALLE    */
		onOpenDetail: function (oEvent) {
			var oSelected = oEvent.getSource().getBindingInfo("text").binding.getContext().getObject();
			oView.byId("StockDetailDialog").setTitle(Utils.geti18n(that, "titleStockDetail") + " - " + oSelected.MATNR);
			oView.byId("tblMaterialOtherCenters").setVisible(false);
			//var oModel = new JSONModel(oSelected);
			//oStockDetailDialog.setModel(oModel, "StockDetail");
			//llamar a SAP entidad: LI005
			
			///Llamada para el codigito
			var fnSuccess = function (response) {
				var aAttachments = [];
				oView.byId("urlBox").destroyItems();
				oView.byId("urlLabel").setVisible(false);
				if(response.results.length > 0){
					for(var i in response.results){
						if(response.results[i].IAnxTipo === "CODEBAR"){
							var imagenCode = oView.byId("codeBarImage");
							imagenCode.setSrc("data:image/octet-stream;base64,"+ response.results[i].IAnexo64);
						}else if(response.results[i].Objtp === "URL"){
							//FJGS recupero la url
							that.downloadAttachmentURL(response.results[i]);
						}else{
							aAttachments.push(response.results[i]);
						}
					}
					oSelected.Attachments = aAttachments;
				}else{
					console.log("Error al traer la etiqueta y el material no tiene anexos");
				}
				var oModel = new JSONModel(oSelected);
				oStockDetailDialog.setModel(oModel, "StockDetail");
				oBusy.close();
			};

			var fnError = function (error) {
				oBusy.close();
				console.log("Error al traer la etiqueta y los anexos");
				var oModel = new JSONModel(oSelected);
				oStockDetailDialog.setModel(oModel, "StockDetail");
			};
			
			var arrFilterMaterial = [new Filter("Matnr", FilterOperator.EQ, oSelected.MATNR)];
			//var arrFilterMaterial = [new Filter("Qmnum", FilterOperator.EQ, "10968194")];
			//Realizamos Get para la Etiqueta
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/DatosAnexoSet", arrFilterMaterial, null, fnSuccess, fnError); //(Matnr='" + oSelected.MATNR + "')
			
			/*jQuery.ajax({
				url: urlLocal + "/ZPM_ET_ORDEN_CODSet('" + oSelected.MATNR  + "')",
				type: "GET",
				dataType: "json",
				success: function(response){
					var imagenCode = that.byId("codeBarImage");
					imagenCode.setSrc("data:image/octet-stream;base64,"+ response.d.E_BARCODE);
				},
				error: function(){
					console.log("error")
				}
			});*/
			oStockDetailDialog.open();
			
		},
		
		onCloseDetail: function (oEvent) {
			oStockDetailDialog.close();
		},
		
		/**** ATTACHMENTS ****/
		onSelectionDocumentMaterial: function(oEvent){
			if(oEvent.getSource().getSelectedItem())
				oView.byId("downloadButton").setEnabled(true);
			else
				oView.byId("downloadButton").setEnabled(false);
		},
		
		downloadAttachmentURL: function (oURL) {
			var nameURL = oURL.Objdes;
			var sEntity = "/AnexoSet(Objtp='" + oURL.Objtp + "',Objyr='" + oURL.Objyr + "',Objno='" + oURL.Objno + "')";
			var fnSuccess = function (oData) {
				var url = oData.FileName;
				var link = new sap.m.Link(undefined,{text: nameURL, target:"_blank", href: url});
				link.addStyleClass("boldURL");
				oView.byId("urlBox").addItem(link);
				oView.byId("urlLabel").setVisible(true);
			};
			var fnError = function (error) {
				MessageToast.show(Utils.geti18n(that, 'msgErrorDownloadAttachment'));
			};
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, sEntity, [], {}, fnSuccess, fnError);
		},
		
		downloadAttachmentFer: function (oEvent) { //COPIADO TAL CUAL DE FER EN ORDENES
			oBusy.open();
			var oSelectedItem = oView.byId("idUploadStock").getSelectedItem();
			var oSelected = oStockDetailDialog.getModel("StockDetail").getObject(oSelectedItem.getBindingContext("StockDetail").getPath());
			//Formamos nombre de la entidad mas claves
			///ZPM_EAM_OD001_EVE_SRV/DatosAnexoSet(Tplnr='',Equnr='',Aufnr='',Qmnum='',Banfn='',Matnr='000000000050000001',Objno='000000000799')
			//AnexoSet(Objtp='" + oDataRow.Objtp + "',Objyr='" + oDataRow.Objyr + "',Objno='" + oDataRow.Objno + "')"
			//var sEntity = "/DatosAnexoSet(Tplnr='',Equnr='',Aufnr='',Qmnum='',Banfn='',Matnr='" + oStockDetailDialog.getModel("StockDetail").getData().MATNR  + "',Objno='" + oSelected.getDocumentId() + "')";
			var sEntity = "/AnexoSet(Objtp='" + oSelected.Objtp + "',Objyr='" + oSelected.Objyr + "',Objno='" + oSelected.Objno + "')";
			/*FUNCION SUCCESS DE LA DESCARGA*/
			var fnSuccess = function (oData) {
				var byteCharacters = atob(oData.Anexo64);
				var len = byteCharacters.length,
					buffer = new ArrayBuffer(len),
					view = new Uint8Array(buffer);

				for (let i = 0; i < len; i++) {
					view[i] = byteCharacters.charCodeAt(i);
				}
				const blob = new Blob([view], {
					type: oData.FileMimeType
				});

				var downloadLink = document.createElement("a");
				var URL = window.URL || window.webkitURL;
				var downloadUrl = URL.createObjectURL(blob);
				downloadLink.download = oData.FileName;
				downloadLink.href = downloadUrl;
				document.body.appendChild(downloadLink);
				downloadLink.click();
				document.body.removeChild(downloadLink);
				URL.revokeObjectURL(downloadUrl);
				oBusy.close();
			};
			/*FUNCION ERROR DE LA DESCARGA*/
			var fnError = function (error) {
				oBusy.close();
				MessageToast.show(Utils.geti18n(that, 'msgErrorDownloadAttachment'));
			};
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, sEntity, [], {}, fnSuccess, fnError);
			// var path = "/AnexoSet(Objtp='"+ oDataRow.Objtp +"',Objyr='" + oDataRow.Objyr + "',Objno='"+  oDataRow.Objno +"')/$value";
			// var host = window.location.origin;
			// path = host+path;
			// window.open(path);	
		},
		
		_downloadAttachment: function (sBinary, MimeType, sFilename) {
			if (sBinary === "") {
				sap.m.MessageToast.show(Utils.geti18n(that, 'msgErrorDownload'));
			} else {
				var contentType = MimeType;
				var byteArray = Base64Binary.decodeArrayBuffer(sBinary);
				var blob = new Blob([byteArray], {
					type: "application/octet-stream; charset=UTF-8"
				});

				var blobUrl = URL.createObjectURL(blob);

				var vendor = navigator.vendor;
				if (vendor.indexOf("Google") !== -1) { // uso Chrome
					var link = document.createElement("a");
					document.body.appendChild(link);
					link.style = "display: none";
					link.href = blobUrl;
					link.download = sFilename;
					link.click();
					window.URL.revokeObjectURL(blobUrl);
					sap.m.MessageToast.show(Utils.geti18n(that, 'msgDownloading'));
				} else {
					var browser = sap.ui.Device.browser.name;
					if (browser.indexOf("ff") !== -1) { // uso Firefox
						window.open(blobUrl, '_blank');
						sap.m.MessageToast.show(Utils.geti18n(that, 'msgDownloading'));
					} else { // uso IE
						window.navigator.msSaveOrOpenBlob(blob, 'test.pdf');
						sap.m.MessageToast.show(Utils.geti18n(that, 'msgDownloading'));
					}
				}
				oBusy.close();
			}
		},
		
		/*   BÚSQUEDA EN OTROS ALMACENES */
		
		onSearchOtherCenters: function(){
			var fnSuccess = function (oData) {
				//Setamos los datos en la vista en el core
				var oModel = new JSONModel(oData.results);
				oModel.setSizeLimit(oData.results.length);
				oStockDetailDialog.setModel(oModel, "MaterialOtherCenters");
				oView.byId("tblMaterialOtherCenters").setVisible(true);
				//oView.byId("tblMaterialOtherCenters").scrollIntoView();
				oView.byId("tblStockReportOtherCenters").setText(Utils.geti18n(that, "tltTblOtherCenters", [oData.results.length]));
				//oStockDetailDialog.close();
			};
	
			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetMaterial'));
			};
	
			//Filtros de planta
			var sMaterial = oStockDetailDialog.getModel("StockDetail").getData().MATNR;
			var aFilters = [(new Filter("MATNR", FilterOperator.EQ, sMaterial))];
			aFilters.push(new Filter("LANGU", FilterOperator.EQ, "ES")); //HARDCODE idioma ES
			var oFilters = new Filter({ filters: aFilters, and: true });
	
			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Material" , fnSuccess, fnError, oFilters, "", "");
		},
		
		/**
		 * Funcion para ordenar las columnas de cantidad de la tabla de busqueda de materiales de reservas
		 * @sPropSort: valor para el tipo de orden (ASC: ascendente; DES: descendente)
		 * @sPath: path de la columna que se va a ordenar
		 **/
		onSortQuant: function (sPropSort, sPath) {
			//Instanciamos la tabla para agreagarle las funciones para ordenar
			var oTable = oView.byId("tblMaterial");
			//Configuramos el "sorter"
			var oSorter = new sap.ui.model.Sorter(sPath, true);
			oSorter.fnCompare = sPropSort === "ASC" ? Utils.fnCompareAsc : Utils.fnCompareDes;
			oTable.getBinding('rows').sort(oSorter);
		},
		
		/*       NAVEGACIÓN    */
		
		goToLaunchPad: function (oEvent) {
			oRouter.navTo("LaunchPad", true);
		},
		
		goTo: function (oEvent) {
			var sViewName = oEvent.getSource().data("viewName");
			oRouter.navTo(sViewName, true);
		},

		onNavBack: function () {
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
		},

	});

});
