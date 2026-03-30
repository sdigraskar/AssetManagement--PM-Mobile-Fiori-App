sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/model/json/JSONModel",
	"sap/ui/model/Filter",
	"sap/ui/model/FilterOperator",
	"sap/ui/core/util/Export",
	"sap/ui/core/util/ExportTypeCSV",
	"sap/ui/core/routing/History",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"sap/ndc/BarcodeScanner",
	"../utils/Utils",
	"../utils/UserHandler",
	"../utils/HanaConnections",
	"../utils/SAPConnections",
	"../model/formatter"
], function (Controller, JSONModel, Filter, FilterOperator, Export, ExportTypeCSV, History, MessageBox, MessageToast, BarcodeScanner,
	Utils,
	UserHandler,
	HanaConnections, SAPConnections, formatter) {
	"use strict";
	/*DECLARACION DE VARIABLES GLOBALES*/
	var that, oView, oRouter, oBusy;
	var oDataCurrentUser;
	var oDateFilterDialog, oOrderCreationDialog, oStockDetailDialog; //, oSparePartsConsumeDialog;
	var oLastStartDate, oLastEndDate;
	var oSelectedMaterial, aMaterialPost, aAttachmentPost;

	return Controller.extend("CFG.AssetsManagement.controller.OrderRequestManagement", {

		formatter: formatter,

		onInit: function () {
			that = this;
			oView = that.getView();
			oBusy = this.byId("BusyDialog");
			oDateFilterDialog = that.byId("OrderRequestFiltersDialog");
			oOrderCreationDialog = that.byId("OrderRequestCreationDialog");
			oStockDetailDialog = this.byId("StockDetailDialog");
			//oSparePartsConsumeDialog = this.byId("SparePartsConsumeDialog");
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("OrderRequestManagement").attachPatternMatched(that._onObjectMatched, this);
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"),"CurrentUser"); // nttData ACR - BR_HQ00004188 - Creamos un modelo para guardar los datos de usuario para poder hacer la logica de visualización
		},

		_onObjectMatched: function () {
			//Recogemos los datos del usuario cada vez que entramos (por si, sin cerrar la app, han entrado con user distinto)
			oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			//Setamos hora
			Utils.setClock(this);
			//Carga de datos de la cabecera de la vista
			this.loadHeader();
			//Modelo limpio configuracion de botonera en la ventana de dialogo de crear solicitud de pedido
			this.setCleanEditModel();
			var oHistory = History.getInstance();
			//if (oHistory.aHistory[oHistory.aHistory.length - 1].indexOf("OrderRequestDetail") !== 0)
				that.loadInitialData();
			//that.loadSearchData("FB16");

			//Exclusivo de pantalla de listado:
			if (sap.ui.Device.system.desktop) {
				//Nota: seteamos row count mode a auto para que "calcule el numero de filas aprox visibles"
				oView.byId("tblOrders").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Auto);
			} else if (sap.ui.Device.system.tablet) {
				oView.byId("tblOrders").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tblOrders").setVisibleRowCount(8);
			} else if (sap.ui.Device.system.phone) {
				oView.byId("tblOrders").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tblOrders").setVisibleRowCount(6);
			}
		},

		loadHeader: function () {
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleAppOrderRequest"));
			//Seteamos nombre en la cabecera a partir del modelo del core con los datos del usuario
			oView.byId("idUserHeader").setText(oDataCurrentUser.name);
		},

		//***** DATOS ***//
		loadInitialData: function (oStartDate, oEndDate) {
			oBusy.open();
			var arrFilterOrder = [];

			//Filtro grupo de compras
			//arrFilterOrder.push(new Filter("PGrpCompras", FilterOperator.EQ, "E22")); //TODO hardcode
			for (var i = 0; i < oDataCurrentUser.group.length; i++)
				arrFilterOrder.push(new Filter("PGrpCompras", FilterOperator.EQ, oDataCurrentUser.group[i]));

			//Filtro planta
			arrFilterOrder.push(new Filter("PPlanta", FilterOperator.EQ, oDataCurrentUser.plant));

			//Filtros de fechas
			if (oStartDate && oEndDate) {
				arrFilterOrder.push(new Filter("PFechaDe", FilterOperator.EQ, formatter.dateToDateSAP(oStartDate)));
				arrFilterOrder.push(new Filter("PFechaA", FilterOperator.EQ, formatter.dateToDateSAP(oEndDate)));
			} else {
				var oStartDate = new Date();
				oStartDate.setTime(new Date().getTime() - 15 * 24 * 60 * 60 * 1000);
				oEndDate = new Date();
				arrFilterOrder.push(new Filter("PFechaDe", FilterOperator.EQ, formatter.dateToDateSAP(oStartDate)));
				arrFilterOrder.push(new Filter("PFechaA", FilterOperator.EQ, formatter.dateToDateSAP(oEndDate)));
			}

			oLastStartDate = oStartDate;
			oLastEndDate = oEndDate;

			/**Implmentacion llamada correcta**/
			var fnSuccessOrder = function (oData) {
				oBusy.close();
				oView.byId("titleOrderRequest").setText(Utils.geti18n(that, "tblOrderRequest", [oData.results.length]));
				//Seteamos los datos en el listado
				oData.results.sort(function(a,b){
				  if (a.Banfn < b.Banfn) {return -1;}
				  if (a.Banfn > b.Banfn) {return 1;}
				  return 0;
				});//FJGS 1-7-2021 Ordeno por el Banfn
				var oModelInventory = new JSONModel(oData.results);
				oView.setModel(oModelInventory, "OrderRequest");
			};

			/**Implementacion de llamada con error**/
			var fnErrorOrder = function (error) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error
				MessageBox.show(Utils.geti18n(that, "msgErrorOrderRequestList"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "tblOrderRequest"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Lectura de los datos de SAP
			//NOTA: en lugar de realizar el count, aprovechamos la llamada para extraer los datos
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/ListaSolicitudPedidoSet", arrFilterOrder, {}, fnSuccessOrder, fnErrorOrder);
		},

		searchNewDates: function () {
			var oStartDate = oView.byId("idDateFilter").getDateValue();
			var oEndDate = oView.byId("idDateFilter").getSecondDateValue();
			that.loadInitialData(oStartDate, oEndDate);
			oDateFilterDialog.close();
		},

		synchronize: function () {
			that.loadInitialData(oLastStartDate, oLastEndDate);
		},

		openDateDialog: function () {
			oDateFilterDialog.open();
		},

		closeDialog: function () {
			oDateFilterDialog.close();
		},

		/****** LANGUAGES ******/
		onLanguageIcon: function (evt) {
			UserHandler.onLanguageIcon(that, evt);
		},

		/***** FILTROS ****/
		
		filterGlobally: function () {
			//MERY 09/03/2022 si mandan text*text filtrar por ambos terminos
			var sSearch = oView.byId("idSearchField").getValue();
			var aColumuns = ["Afnam", "Badat", "Banfn", "Bnfpo", "PrioUrg", "PrioUrgtx", "Matnr", "Txz01", "Menge",
				"Meins", "Statu", "Lfdat"
			];
			var aFilters = [];
			
			if(sSearch.includes("*")){
				var aSearch = sSearch.split("*");
				for(var i in aColumuns){
					var aDoubleFilter = [];
					for(var j in aSearch){
						var oFilter = new sap.ui.model.Filter({
							path: aColumuns[i],
							operator: sap.ui.model.FilterOperator.Contains,
							value1: aSearch[j]
						});
						aDoubleFilter.push(oFilter);
					}
					var oDoubleFilter = new sap.ui.model.Filter(aDoubleFilter, true);
					aFilters.push(oDoubleFilter);
				}
			}else{
				for(var i in aColumuns){
					var oFilter = new sap.ui.model.Filter({
						path: aColumuns[i],
						operator: sap.ui.model.FilterOperator.Contains,
						value1: sSearch
					});
					aFilters.push(oFilter);
				}
			}
			
			var allFilters = new sap.ui.model.Filter(aFilters, false);
			that.byId("tblOrders").getBinding("rows").filter(allFilters);
		},
		
		/*       DETALLE MATERIAL   */
		onOpenMaterialDetail: function (oEvent) {
			var oSelected = oEvent.getSource().getBindingInfo("text").binding.getContext().getObject();
			oView.byId("StockDetailDialog").setTitle(Utils.geti18n(that, "titleStockDetail") + " - " + oSelected.MATNR);
			oView.byId("tblMaterialOtherCenters").setVisible(false);
			//var oModel = new JSONModel(oSelected);
			//oStockDetailDialog.setModel(oModel, "StockDetail");
			//llamar a SAP entidad: LI005

			///Llamada para el codigito
			var fnSuccess = function (response) {
				var aAttachments = [];
				if (response.results.length > 0) {
					for (var i in response.results) {
						if (response.results[i].IAnxTipo === "CODEBAR") {
							var imagenCode = oView.byId("codeBarImage");
							imagenCode.setSrc("data:image/octet-stream;base64," + response.results[i].IAnexo64);
						} else {
							aAttachments.push(response.results[i]);
						}
					}
					oSelected.Attachments = aAttachments;
				} else {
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

		/**** ATTACHMENTS MATERIAL****/
		onSelectionDocumentMaterial: function (oEvent) {
			if (oEvent.getSource().getSelectedItem())
				oView.byId("downloadButton").setEnabled(true);
			else
				oView.byId("downloadButton").setEnabled(false);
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

		/*   BÚSQUEDA EN OTROS ALMACENES */
		onSearchOtherCenters: function () {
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
			var oFilters = new Filter({
				filters: aFilters,
				and: true
			});

			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Material", fnSuccess, fnError, oFilters, "", "");
		},

		/***** CREACIÓN ****/
		onOpenCreation: function (oEvent) {
			Utils.checkAndLoadPicklists([{
				code: "GAR",
				table: "Picklists"
			}, {
				code: "US",
				table: "Picklists"
			}, {
				code: "AL",
				table: "Picklists"
			}], that);
			oOrderCreationDialog.open();
			oView.byId("idOrderRequestCreationButtons").setVisible(true);
			oView.byId("idFormOrderRequestCreation").setVisible(false);
			oView.byId("idFormSearchNoMaterial").setVisible(false);
			oView.byId("idMaterialTable").setVisible(false);
			oView.byId("idFormOrderRequestCreation").setExpanded(true);
			oView.byId("idCancel").setVisible(false);
			oView.byId("idApply").setVisible(false);
			oView.byId("idSend").setVisible(false);
			//NOTA:Panel exclusivo para creacion de solped
			
			// ini ST 13/04/2021
			var requiredinputsCombo = {
				grupo: "orderCreationGroup",
				descripcion: "orderCreationDescription",
				cantidad: "orderCreationQuantity",
				precio: "orderCreationPrice",
				grupocompras: "idCreationEkgrp",
				prioridad: "orderCreationPriority"
			};
         
			for (var key in requiredinputsCombo) {
				// poonemos todos los Value State a none al entrar
				oView.byId(requiredinputsCombo[key]).setValueState(sap.ui.core.ValueState.None); 
			}
			// fin ST 13/04/2021
			that.setInitialUploader();
		},

		searchMaterial: function () {
			oView.byId("idOrderRequestCreationButtons").setVisible(false);
			oView.byId("idFormOrderRequestCreation").setVisible(true);
			this.setVisibleSearchButtons(true);
			this.setCleanSearchMat();
			oView.byId("idCancel").setVisible(true);
			//Setamos modo de los dos posibles (SEARCH o SCAN)
			this._mode = "SEARCH";
		},

		searchNoMaterial: function () {
			oView.byId("idOrderRequestCreationButtons").setVisible(false);
			oView.byId("idFormSearchNoMaterial").setVisible(true);
			oView.byId("OrderRequestCreationDialog").setTitle(Utils.geti18n(this, "tltNewMaterial"));
			this.setModelGroup();
			this.setModelMaterial();
			this.setVisibleSearchButtons(true);
			oView.byId("idCancel").setVisible(true);
			oView.byId("idSend").setVisible(true);
			//Mostramos uploader
			oView.byId("idPanelUploader").setVisible(true);
			oView.byId("idPanelUploader").setExpanded(true);
		},

		setModelGroup: function () {
			var aGroups = [];
			//Recorremos los grupos parametrizados para formar el modelo
			for (var i in oDataCurrentUser.group) {
				var oItem = {
					key: oDataCurrentUser.group[i],
					text: oDataCurrentUser.groupname[i]
				};
				aGroups.push(oItem);
			}
			var oModel = new JSONModel(aGroups);
			oView.setModel(oModel, "UserGcom");
			oModel.refresh();
		},

		setModelMaterial: function () {
			var oNewMaterial = {
				Bnfpo: "", //Calculado empenzando desde 00010 ()
				Lfdat: "", //Fecha actual
				PrioUrg: "", //Viene del formulario (agreagar solo para no registrados)
				Matnr: "", // De la tabla
				Txz01: "", //De la tabla
				Menge: "0.0", //Cantidad (introducida por el usuario)
				Meins: "UN",
				Preis: "0.0",
				Ekorg: "PO02",
				Ekgrp: "",
				Matkl: ""
			};
			var oModel = new JSONModel(oNewMaterial);
			oView.setModel(oModel, "NewMaterial");
			oModel.refresh();
		},

		setVisibleSearchButtons: function (bVisible) {
			oView.byId("idCancel").setVisible(bVisible);
			if (!bVisible) {
				oView.getModel("Mode").getData()["modeReplacementButtons"] = "";
			}
		},

		searchMaterialHana: function () {
			if (that.byId("idWarehouse").getSelectedKeys().length !== 0 || that.byId("idSparePartCode").getValue() !== "" ||
				that.byId("idSparePartDesc").getValue() !== "" || that.byId("idMaker").getValue() !== "" ||
				that.byId("idMakerRef").getValue() !== "" || that.byId("idLocationMaterial").getValue() !== "") {

				//Formamos los filtros a partir de los valores del formulario de búsqueda
				var aFilter = this.getFiltersSearchMat();

				/*Funcion success de la busqueda en hana*/
				var fnSucess = function (oData) {
					oBusy.close();
					//Formamos modelo de la vista para la tabla de búsqueda
					var oModel = new JSONModel(oData.results);
					oView.setModel(oModel, "Material");
					oModel.refresh();
					
					// STEF 17/06/2021 ini
					var oDataFilterMAKTX = oView.getModel("SearchMaterial").getData().MAKTX;
					var aFilter = []
					if( oDataFilterMAKTX) {
						if(oDataFilterMAKTX.includes("*")){
							//Opcion de busqueda por asterisco
							var aSearch = oDataFilterMAKTX.split("*");
							var aDoubleFilter = [];
							for(var j in aSearch){
								aDoubleFilter.push(new Filter("MAKTX", FilterOperator.Contains, aSearch[j]));
							}
							var oDoubleFilter = new sap.ui.model.Filter(aDoubleFilter, true);
							oView.byId("idMaterialTable").getBinding().filter(oDoubleFilter);
						}else{
							aFilter.push(new Filter("MAKTX", FilterOperator.Contains, oDataFilterMAKTX)); 
						oView.byId("idMaterialTable").getBinding().filter(aFilter);
						}
						
					} // STEF 17/06/2021 end
					
					//Configuracion de la visibilidad de elementos del dialogo despues de la búsqueda
					oView.byId("idMaterialTable").setVisible(true);
					oView.byId("idOrderRequestCreationButtons").setVisible(false);
					oView.byId("idFormOrderRequestCreation").setExpanded(false);
					oView.byId("idFormSearchNoMaterial").setVisible(false);
					oView.byId("idPanelUploader").setVisible(true);
					oView.byId("idPanelUploader").setExpanded(false);
					//Limpiamos posibles selecciones de la tabla 
					oView.byId("idMaterialTable").clearSelection();
				};
				/*Funcion error de la busqueda en hana*/
				var fnError = function (error) {
					oBusy.close();
				};

				//Llamada a hanna para recoger los valores
				oBusy.open();
				HanaConnections.readTable("/Material", fnSucess, fnError, aFilter, "", "");
			} else
				MessageBox.warning(Utils.geti18n(that, 'msgErrorMaterialFilters'));
		},

		successReadBarCode: function (sResult) {
			if(sResult.length>8 && sResult[0] === '0'){
		 		sResult = sResult.slice(1); 
		 	}
			oBusy.close();
			var oDataPrev = [];
			//Guardamos datos de buquedas anteriores en caso de haberlas
			if (oView.getModel("Material") && oView.getModel("Material").getData().length !== undefined) {
				oDataPrev = oView.getModel("Material").getData();
			}
			/*Funcion success de la busqueda en hana*/
			var fnSuccess = function (oData) {
				oBusy.close();
				//Formamos modelo de la vista para la tabla de búsqueda
				var aTotResults = oDataPrev.concat(oData.results);
				var oModel = new JSONModel(aTotResults);
				oView.setModel(oModel, "Material");
				oModel.refresh();
				//Configuracion de la visibilidad de elementos del dialogo despues de la búsqueda
				oView.byId("idMaterialTable").setVisible(true);
				oView.byId("idOrderRequestCreationButtons").setVisible(false);
				oView.byId("idFormOrderRequestCreation").setExpanded(false);
				oView.byId("idFormSearchNoMaterial").setVisible(false);
				oView.byId("idPanelUploader").setVisible(true);
				oView.byId("idPanelUploader").setExpanded(false);
				oView.getModel("Mode").getData()["modeReplacementButtons"] = "btnScanMaterial";
				oView.getModel("Mode").refresh();
				//Limpiamos posibles selecciones de la tabla 
				oView.byId("idMaterialTable").clearSelection();
				//Mostramos aviso cuando no se ha encontrado ningun resultado
				if (oData.results.length === 0) {
					//Material no encontrado
					MessageBox.confirm(Utils.geti18n(that, 'barcodeError'), {
						actions: [MessageBox.Action.YES, MessageBox.Action.NO],
						onClose: function (oAction) {
							if (oAction === MessageBox.Action.YES) {
								that.onScan()
							}
						}
					});
				}
			};
			/*Funcion error de la busqueda en hana*/
			var fnError = function (error) {
				oBusy.close();
			};

			//Formamos filtro con el resultado del escaneo
			var aFilter = [
				(new Filter("SWERK", FilterOperator.EQ, oDataCurrentUser.plant)),
				(new Filter("LANGU", FilterOperator.EQ, oDataCurrentUser.language)),
				(new Filter("MATNR", FilterOperator.EQ, sResult))
			];

			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Material", fnSuccess, fnError, aFilter, "", "");

		},

		/**
		 * Funcion para formar el array de filtros para la busqueda de materiales en hana
		 * @return: array de filtros
		 **/
		getFiltersSearchMat: function () {
			var aFilter = [
				(new Filter("SWERK", FilterOperator.EQ, oDataCurrentUser.plant)),
				(new Filter("LANGU", FilterOperator.EQ, oDataCurrentUser.language))
				//(new Filter("LABST", FilterOperator.EQ, 0.0))
			];

			//Recogemos los datos del modelo y lo recorremos
			var oDataFilter = oView.getModel("SearchMaterial").getData();
			Object.entries(oDataFilter).forEach(function (item, index) {
				switch (typeof item[1]) {
				case "string":
					//Campo "de input"
					if (item[1] !== "" && item[0] !== "MAKTX") // STEF 17/06/2021
						aFilter.push((new Filter(item[0], FilterOperator.Contains, item[1])));
					break;
				case "object":
					//Campo de almacenes, lo recorro
					for (var j in item[1]) {
						aFilter.push((new Filter(item[0], FilterOperator.EQ, item[1][j])));
					}
					break;
				case "boolean":
					//Campo de stock (El stock disponible tiene que ser distinto de 0)
					if (item[1] === true) {
						aFilter.push((new Filter("LABST", FilterOperator.NE, 0.0)));
					}
					break;
				}
			});
			return aFilter;
		},

		/**
		 * Funcion para setear un modelo limpio en el formulario de búsqueda de materiales
		 **/
		setCleanSearchMat: function () {
			var oCleanSearch = {
				LGORT: [],
				MATNR: "",
				MAKTX: "",
				ZMANUFACTURER: "",
				ZMANUF_REF: "",
				LGPBE: "",
				STOCK: false
			};
			var oModel = new JSONModel(oCleanSearch);
			oView.setModel(oModel, "SearchMaterial");
			oModel.refresh();
		},

		/**
		 * Funcion para enviar los materiales seleccionados en la tabla para un solicitud a sap
		 **/
		sendRequest: function (oEvent) {
			var fnCallback = function(){
				that.setDataAttachment(0);
			};
			//Verificamos si las cantidades de los materiales seleccionados no están a cero
			var amount = this.checkQuantMaterial();
			if (amount !== false) {
				this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmRequest", amount), "warning", fnCallback);
			} else {
				MessageBox.error(Utils.geti18n(that, 'msgAllLinesMustBeCompleted'));
			}
		},

		sendNewMatRequest: function () {
			oView = that.getView();
			var fnCallback = function(){
				that.setDataAttachment(0);
			}
			this._mode = "NEWMAT";
			if (!that.checkMandatoryFields()) return; // añadido por ST 13/04/2021
			this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmRequestNewMat"), "warning", fnCallback);
		},

		/**
		 * Funcion que verifica que las cantidades de las filas seleccionadas no estan a 0
		 **/
		checkQuantMaterial: function () {
			var checkData = 0;
			var oTableMaterial = oView.byId("idMaterialTable");
			var oDataMaterial = oView.getModel("Material").getData();
			var aSelectedRows = oTableMaterial.getSelectedIndices();
			var aIndices = oTableMaterial.getBinding().aIndices;
			aMaterialPost = []; //Incializamos variable global
			//Recorremos la tabla de indices 
			for (var i in aSelectedRows) {
				//Recogemos del array de indices el path del modelo asociado a la fila seleccionada
				var sPath = aIndices[aSelectedRows[i]];
				//Recogemos los datos del modelo asociado al path de la fila
				var oDataRow = oDataMaterial[sPath];
				if (parseFloat(oDataRow.LABST_R) === 0) {
					checkData = false;
				} else if(checkData !== false) {
					checkData += parseFloat(oDataRow.LABST);
					aMaterialPost.push(oDataRow);
				}
			}
			return checkData;
		},

		handleConsumeSubmit: function (oEvent) {
			var oInputCant = oView.byId("idConsumeQuantity");
			//Verificamos si el formato (dado por el state value del input) es el correcto
			if (oInputCant.getValueState() === sap.ui.core.ValueState.Error) {
				//El formato de la cantidad no es el correcto, avisamos y no continuamos con la accion
				MessageToast.show(Utils.geti18n(that, 'msgErrorFormataQuantity'));
				return;
			}
			this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmRequest", oInputCant.getValue()), "warning", this.requestMaterial);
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

		requestMaterial: function () {
			oBusy.open();
			//En funcion del modo generaremos el objeto del post de una manera u otra
			var oPost;
			switch (that._mode) {
			case "SEARCH":
			case "SCAN":
				//Creacion de una solicitud de pedido desde un material de hana
				oPost = that.getSolPedSearch();
				break;
			case "NEWMAT":
				//Creacion de una solicitud de pedido desde un material nuevo (datos formulario)
				oPost = that.getSolPedNewMaterial();
				break;
			}
			
			//Recogemos los anexos DESDE ARRAY GLOBAL
			oPost.CrearSolPedToDatosAnexo = aAttachmentPost;

			/*Funcion success del post*/
			var fnSuccess = function (oData) {
				oBusy.close();
				if (oData.ReturnSet.results[0].Type === "S") {
					MessageBox.success(oData.ReturnSet.results[0].Message, {
						onClose: function (oAction) {
							oOrderCreationDialog.close();
							that.loadInitialData();
						}
					});
				} else {
					MessageBox.error(oData.ReturnSet.results[0].Message);
				}
			};

			/*Funcion error del post*/
			var fnError = function (error) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "msgErrorOrderModif"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titleOrderRequest"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/CrearSolPedSet", oPost, fnSuccess, fnError);
		},

		/**
		 * Funcion que genera el objeto para el post de una solicitud de pedido de un material ya registrado
		 **/
		getSolPedSearch: function () {

			var oReturn = {
				PUsuario: oDataCurrentUser.user,
				PPlanta: oDataCurrentUser.plant,
				PRol: oDataCurrentUser.jobfunction,
				CrearSolPedToDetalleSolPed: [],
				CrearSolPedToDatosAnexo:[],
				ReturnSet: []
			};
			//Recogemos los materiales seleccionados del array global para formar el post
			for (var i in aMaterialPost) {
				var nPos = ((parseInt(i) + 1) * 10).toString();
				var sPos = formatter.addZeros(nPos, 4);
				var oPos = {
					Bnfpo: sPos,
					Lfdat: formatter.dateToDateSAP(new Date()),
					PrioUrg: "",
					Matnr: aMaterialPost[i].MATNR,
					Txz01: "",
					Menge: formatter.formatCantSAP(aMaterialPost[i].LABST_R),
					Meins: aMaterialPost[i].MEINS,
					Preis: "1.000",
					Ekorg: "PO02",
					Ekgrp: "",
					Matkl: ""
				};
				oReturn.CrearSolPedToDetalleSolPed.push(oPos);
			}
			return oReturn;
		},

		getSolPedNewMaterial: function () {
			var oNewMaterial = oView.getModel("NewMaterial").getData();
			var nPreis = parseFloat(oNewMaterial.Preis);
			var sPreis = nPreis === 0 ? "1.000" : formatter.formatCantSAP(oNewMaterial.Preis);
			var oReturn = {
				PUsuario: oDataCurrentUser.user,
				PPlanta: oDataCurrentUser.plant,
				PRol: oDataCurrentUser.jobfunction,
				CrearSolPedToDetalleSolPed: [{
					Bnfpo: "0010",
					Lfdat: formatter.dateToDateSAP(new Date()),
					PrioUrg: oNewMaterial.PrioUrg,
					Matnr: "",
					Txz01: oNewMaterial.Txz01,
					Menge: formatter.formatCantSAP(oNewMaterial.Menge),
					Meins: oNewMaterial.Meins,
					Preis: sPreis,//formatter.formatCantSAP(oNewMaterial.Preis),
					Ekorg: "PO02",
					Ekgrp: oNewMaterial.Ekgrp,
					Matkl: oNewMaterial.Matkl
				}],
				CrearSolPedToDatosAnexo:[],
				ReturnSet: []
			};

			return oReturn;
		},

		// /**
		//  * Funcion asociada al evento livechange del valor de la cantidad
		//  **/
		// onChangeCant: function (oEvent) {
		// 	//En función del tipo de unidad validaremos que sea solamente numerico o no
		// 	if (oSelectedSparePart.MEINS === "UN")
		// 		Utils.checkNumber(oEvent.getSource(), oEvent.getParameter("value"));
		// },

		onSparePartsReplacement: function (oEvent) {
			//Verificamos si se muestra el boton de escaneo de codigo de barras para no machacarlo
			var sConfigButtons;
			if (oView.getModel("Mode").getData()["modeReplacementButtons"].includes("btnScanMaterial")) {
				//Se esta escaneando
				sConfigButtons = "btnScanMaterial,";
			} else {
				//No se esta escaneando 
				sConfigButtons = "";
			}

			//Seteamos la editabilidad de los elementos seleccionados
			var oModelMaterial = oView.getModel("Material");
			var oDataMaterial = oModelMaterial.getData();
			var oParameters = oEvent.getParameters();
			/*SELECCION DE TODOS LOS MATERIALES*/
			if (oParameters.selectAll) {
				//Marcamos todos como editables
				for (var i in oDataMaterial) {
					oDataMaterial[i]["EDITABLE"] = true;
				}
				/*DESELECCION DE TODOS LOS MATERIALES*/
			} else if (oParameters.rowIndex === -1) {
				//Marcamos todos como no editable
				for (var i in oDataMaterial) {
					oDataMaterial[i]["EDITABLE"] = false;
				}
			} else {
				//Seleccion de un unico registro
				oSelectedMaterial = oView.byId("idMaterialTable").getModel("Material").getData()[parseInt(oEvent.getParameters().rowContext.getPath().replace(/\D/gm,""),10)];
				if (oSelectedMaterial["EDITABLE"] !== undefined) {
					//Ya se ha seleccionado, marcamos lo contrario
					oSelectedMaterial["EDITABLE"] = !oSelectedMaterial["EDITABLE"];
					oSelectedMaterial["LABST"] = oSelectedMaterial["EDITABLE"] ? oSelectedMaterial["LABST"] : "0";
				} else {
					//Nunca se ha marcado, lo ponemos a editable
					oSelectedMaterial["EDITABLE"] = true;
				}
			}
			oModelMaterial.refresh();

			//Recogemos elemento seleccionado
			oSelectedMaterial = oView.byId("idMaterialTable").getModel("Material").getData()[parseInt(oEvent.getParameters().rowContext.getPath().replace(/\D/gm,""),10)];
			//Verificamos modo y si hay seleccion para configurar botonera
			if (oView.byId("idMaterialTable").getSelectedIndices().length === 0) {
				//No hay fila seleccionada
				oView.getModel("Mode").getData()["modeReplacementButtons"] = sConfigButtons + "";
			} else if (oSelectedMaterial.MATNR !== undefined) {
				//Mostramos boton de solicitar
				oView.getModel("Mode").getData()["modeReplacementButtons"] = sConfigButtons + "btnConsume";
			}
			oView.getModel("Mode").refresh();
		},

		onCloseCreation: function (oEvent) {
			oOrderCreationDialog.close();
		},

		onCancelCreation: function (oEvent) {
			oView.byId("idOrderRequestCreationButtons").setVisible(true);
			oView.byId("idFormOrderRequestCreation").setVisible(false);
			oView.byId("idFormSearchNoMaterial").setVisible(false);
			oView.byId("idMaterialTable").setVisible(false);
			oView.byId("idFormOrderRequestCreation").setExpanded(true);
			oView.byId("idCancel").setVisible(false);
			oView.byId("idApply").setVisible(false);
			oView.byId("idSend").setVisible(false);
			//NOTA:Panel exclusivo para creacion de solped
			that.setInitialUploader();
		},

		clearAllFilters: function () {
			that.byId("tblOrders").getBinding("rows").filter([]);
			oView.byId("idSearchField").clear();
			that.loadInitialData();
		},

		/**
		 * Inciamos el proceso para abrir el lector de codigo de barras
		 **/
		onScan: function (oEvent) {
			oView.byId("idOrderRequestCreationButtons").setVisible(false);
			oView.byId("idFormOrderRequestCreation").setVisible(true);
			this.setVisibleSearchButtons(true);
			this.setCleanSearchMat();
			oView.byId("idCancel").setVisible(true);
			//Limpiamos tabla de posibles resultados anteriores
			oView.setModel(new JSONModel([]), "Material");
			oView.getModel("Material").refresh();
			//Establecemos modo
			this._mode = "SCAN";
			Utils.openReadBarCode(this, this.successReadBarCode);
		},

		/**
		 * Funcion para agregar otro codigo de barras a la busqueda
		 **/
		addBarCode: function () {
			Utils.openReadBarCode(this, this.successReadBarCode);
		},

		/***  EXPORT  ****/
		exportToCSV: function (oEvent) {

			var oExport = new Export({

				// Type that will be used to generate the content. Own ExportType's can be created to support other formats
				exportType: new ExportTypeCSV({
					separatorChar: ";"
				}),

				// Pass in the model created above
				models: this.getView().getModel("OrderRequest"),

				// binding information for the rows aggregation
				rows: {
					path: "/"
				},
				// column definitions with column name and binding info for the content
				columns: [{
					name: Utils.geti18n(that, "tblApplicant"),
					template: {
						content: "{Afnam}"
					}
				}, {
					name: Utils.geti18n(that, "tblRequestDate"),
					template: {
						content: "{Badat}"
					}
				}, {
					name: Utils.geti18n(that, "tblRequest"),
					template: {
						content: "{Banfn}"
					}
				}, {
					name: Utils.geti18n(that, "tblPosition"),
					template: {
						content: "{Bnfpo}"
					}
				}, {
					name: Utils.geti18n(that, "tblUrgency"),
					template: {
						content: "{PrioUrg} - {PrioUrgtx}"
					}
				}, {
					name: Utils.geti18n(that, "tblColMaterial"),
					template: {
						content: "{Matnr}"
					}
				}, {
					name: Utils.geti18n(that, "lblRequestDesc"),
					template: {
						content: "{Txz01}"
					}
				}, {
					name: Utils.geti18n(that, "lblQuant"),
					template: {
						content: "{Menge}"
					}
				}, {
					name: Utils.geti18n(that, "tblColUnit"),
					template: {
						content: "{Meins}"
					}
				}, {
					name: Utils.geti18n(that, "tblColStatus"),
					template: {
						content: "{Statu} - {Ddtext}"
					}
				}, {
					name: Utils.geti18n(that, "tblDelivDate"),
					template: {
						content: "{Lfdat}"
					}
				}, {
					name: Utils.geti18n(that, "lblWorkOrder"),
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

		/****** NAVEGACIONES ******/
		onNavToDetail: function (oEvent) {
			var iOrderRequest = oEvent.getSource().getProperty("text");
			//MERY 28/03/2022 recogemos el número de orden
			var iOrder = oView.getModel("OrderRequest").getObject(oEvent.getSource().getParent().getBindingContext("OrderRequest").getPath());
			sap.ui.getCore().OrderReqAufnr = iOrder.Aufnr;
			oRouter.navTo("OrderRequestDetail", {
				ORDERREQUESTID: iOrderRequest
			});
		},

		goTo: function (oEvent) {
			var sViewName = oEvent.getSource().data("viewName");
			oRouter.navTo(sViewName, true);
		},

		goToLaunchPad: function (oEvent) {
			oRouter.navTo("LaunchPad", true);
		},

		onLogOut: function () {
			Utils.logOut(that, oRouter);
		},

		onNavBack: function () {
			UserHandler.onNavBack(that);
		},

		/**
		 * Funcion para setear un modelo limpio que controla la botonera de la aplicacion
		 **/
		setCleanEditModel: function () {
			var modelApp = {
				"modeReplacementButtons": ""
			};
			var oModel = new JSONModel(modelApp);
			oView.setModel(oModel, "Mode");
			oView.getModel("Mode").refresh();
		},

		/**
		 * Funcion para inicializar el uploader: oculta el panel, limpia los items y vacia los elementos del array global
		 **/
		setInitialUploader: function () {
			//Ocultamos y contraemos el panel que contiene el uploader
			oView.byId("idPanelUploader").setVisible(false);
			oView.byId("idPanelUploader").setExpanded(false);
			//Limpiamos items del uploader
			var oUploader = oView.byId("idUploadCreateReq");
			var aItems = oUploader.getItems();
			for (var i in aItems) {
				oUploader.removeItem(aItems[i]);
			}
			//Vaciamos los elementos del ARRAY GLOBAL
			aAttachmentPost = [];
		},

		/**
		 *  Funcion para recoger los anexos del array que esten como items en el uploader
		 * (si no estan han sido borrados)
		 * NOTA: tenemos que hacer esto por el comportamiento estandar del component. La funcion fileDeleted
		 * no se dispara cuando el atributo instantUpload es false
		 **/
		setDataAttachment: function (ind) {
			//Recogemos los items 
			var aItems = oView.byId("idUploadCreateReq").getItems();
			if (ind < aItems.length && aItems.length !== 0) {
				var sId = aItems[ind].getId();
				//Recogemos el fichero
				var reader = new FileReader();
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
						Qmnum: "",
						Tplnr: ""
					};
					var raw = e.target.result;
					var fContentB64 = raw.split("base64,")[1];
					//Insertamos en el objeto los datos del documento para su subida
					oNewAttchment.IAnexo64 = fContentB64;
					oNewAttchment.IFileName = oFileUploader.name;
					var aName = oFileUploader.name.split(".");
					oNewAttchment.IAnxTipo = aName[aName.length - 1];
					aAttachmentPost.push(oNewAttchment);
					//Siguiente iteracion de la funcion para el siguiente item
					that.setDataAttachment(ind + 1);
				};
				reader.onerror = function (e) {
					sap.m.MessageToast.show(Utils.geti18n(that, 'msgErrorUploadAttachment'));
				};
			} else {
				//Se han subido todos los fichero o no se ha subido ninguno continuamos con el guardado
				that.requestMaterial();
			}
		},
		// añadido por ST 13/04/2021
		checkMandatoryFields : function (){
			oView = that.getView();
			
			var requiredinputsCombo = {
				grupo: "orderCreationGroup",
				//descripcion: "orderCreationDescription",
				//cantidad: "orderCreationQuantity",
				//precio: "orderCreationPrice",
				grupocompras: "idCreationEkgrp",
				prioridad: "orderCreationPriority"
					//workspace: "inputJobDefinition"
			};
            var requiredinputsInput = {
				//grupo: "orderCreationGroup",
				descripcion: "orderCreationDescription",
				cantidad: "orderCreationQuantity",
				precio: "orderCreationPrice"
				//grupocompras: "idCreationEkgrp",
				//prioridad: "orderCreationPriority"
					//workspace: "inputJobDefinition"
			};
			
			var completedform = true;
			for (var key in requiredinputsCombo) {
				if (typeof(oView.byId(requiredinputsCombo[key])) ==="object"){
					if (oView.byId(requiredinputsCombo[key]).getSelectedItem()) {
						oView.byId(requiredinputsCombo[key]).setValueState(sap.ui.core.ValueState.None);
						//completedform = true;
					}else{
						oView.byId(requiredinputsCombo[key]).setValueState(sap.ui.core.ValueState.Error);
						completedform = false;
					}
				}
			}
			for (var key in requiredinputsInput) {
				if (typeof(oView.byId(requiredinputsInput[key])) ==="object"){
					if (oView.byId(requiredinputsInput[key]).getValue()!= "0.0" && oView.byId(requiredinputsInput[key]).getValue()!= "0" && oView.byId(requiredinputsInput[key]).getValue()!= "") {
						oView.byId(requiredinputsInput[key]).setValueState(sap.ui.core.ValueState.None);
						//completedform = true;
					}else{
						oView.byId(requiredinputsInput[key]).setValueState(sap.ui.core.ValueState.Error);
						completedform = false;
					}
				}
			}
			return completedform;
		}

	});
});