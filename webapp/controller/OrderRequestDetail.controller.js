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
	"../model/formatter"
], function (Controller, Fragment, DateFormat, Filter, FilterOperator, JSONModel, MessageToast, MessageBox, unifiedLibrary, Utils,
	UserHandler, HanaConnections, SAPConnections, Storage, formatter) {
	"use strict";

	/*INI DECLARACION VARIABLES GLOBALES*/
	var that, oView, oRouter;
	var sOrderRequestId;
	var oBusy, oCloneModel, oOrderCreationDialog, oDataUser;
	var oSelectedMaterial, aMaterialPost, aMaterialDel, nIndiceSelected;
	var sMaxPos;
	var oOrderDetail;
	/*FIN DECLARACION VARIABLES GLOBALES*/

	return Controller.extend("CFG.AssetsManagement.controller.OrderRequestDetail", {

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
			//oSearchMaterial = this.byId("SearchMaterialDialog"); 
			oOrderCreationDialog = that.byId("OrderRequestCreationDialog");

			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("OrderRequestDetail").attachPatternMatched(this.onObjectMatched, this);

			Utils.setClock(that);

			var modelApp = {
				"mode": "display"
			};
			var oModel = new JSONModel(modelApp);
			oView.setModel(oModel, "Mode");
		},

		/**
		 * Funcion del routing de la vista, se ejecuta cada vez que se navega a la misma
		 **/
		onObjectMatched: function (oEvent) {
			//Recogemos los datos del usuario
			oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			//Datos de cabecera de la vista
			this.loadHeader();
			//Cargamos datos de la picklist
			this.setModelPickList();
			//Setamos modelo limpio que controla los elementos de la pantalla
			this.setCleanModeModel();
			//Seteamos el detalle en la seccion de datos de averia
			oView.byId("idDetailPage").setSelectedSection(oView.byId("OrderRequestDetail"));
			//Recogemos datos del detalle del aviso
			sOrderRequestId = oEvent.getParameter("arguments").ORDERREQUESTID;
			this.getOrderRequestDetail(sOrderRequestId);
			
			//MERY si tenemos Aufnr recogemos los datos del detalle de la orden
			if(sap.ui.getCore().OrderReqAufnr){
				//Llamar a OrdenDetail
				that.getOrderDetail(sap.ui.getCore().OrderReqAufnr);
			}

			//Exclusivo de pantalla de listado:
			if (sap.ui.Device.system.desktop) {
				//Nota: seteamos row count mode a auto para que "calcule el numero de filas aprox visibles"
				oView.byId("tbPositions").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Auto);
			} else if (sap.ui.Device.system.tablet) {
				oView.byId("tbPositions").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tbPositions").setVisibleRowCount(4);
			} else if (sap.ui.Device.system.phone) {
				oView.byId("tbPositions").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tbPositions").setVisibleRowCount(3);
			}
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "ttlOrderRequest"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
		},
		
		preisValueChange: function(oEvent){
			oEvent;
			var path = oEvent.getSource().getParent().getParent().getRowBindingContext().getPath();
			var row = oView.getModel("Positions").getObject(path);
			row.Gswrt = (parseFloat(row.Preis) * parseFloat(row.Menge)).toFixed(2);
		},

		setVisibleFailureData: function (boolean) {
			oView.byId("idFailureData").setVisible(boolean);
		},

		//**************       CARGA DE DATOS            **********
		setModelPickList: function () {
			/* carga de las picklists*/
			var aListPickList = [{
				code: "US",
				table: "Picklists"
			}];
			Utils.checkAndLoadPicklists(aListPickList, this);
		},

		/**
		 * Funcion para recoger el detalle del aviso desde SAP
		 **/
		getOrderRequestDetail: function (sOrderRequestId) {
			oBusy.open();
			//Funcion success de la llamada
			var fnSuccess = function (oDataOrderRequest) {
				oBusy.close();
				//Setamos los datos en el modelo de la vista
				var oDetailModel = new JSONModel(oDataOrderRequest);
				oView.setModel(oDetailModel, "OrderRequestDetail");
				//Modelo para la tabla de posiciones
				var oPositionModel = new JSONModel(oDataOrderRequest.SolPedToPosicion.results);
				oView.setModel(oPositionModel, "Positions");
				//Tratamiento de textos ampliados
				that.readTexts(oDataOrderRequest.SolPedToTextoAmpliado.results);

				//NOTA: guardamos en variable global la posicion maxima para insertar los materiales nuevos
				var aPosition = oDataOrderRequest.SolPedToPosicion.results;
				if(aPosition[aPosition.length - 1])
					sMaxPos = parseInt(aPosition[aPosition.length - 1].Bnfpo);
				else
					sMaxPos = "";

				//Setamos a inicial el array de posiciones borradas
				aMaterialDel = [];

				oDetailModel.refresh();
				//Clonamos el modelo 
				oCloneModel = $.extend(true, {}, oDetailModel);
				/*Nota:Calculo de filas visibles (rowCountModeAuto no funciona bien para esta version de librerias)*/
				var oTable = oView.byId("tbPositions");
				if (sap.ui.Device.system.desktop && oTable.getVisibleRowCountMode() === "Auto") {
					//1) Calculo de filas visibles partiendo del calculado en modo auto
					var nRows = oTable.getVisibleRowCount() - 1;
					//2) Cambiamos modo fixed para poder seteaer el numero de filas visibles
					oTable.setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
					//3)Seteamos numero de filas visbles
					oTable.setVisibleRowCount(nRows);
				}
			};

			//Funcion error de la llamada
			var fnError = function (error, response) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "titleAppOrderRequest"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrorOrderRequestDetail"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};
			//Configuramos el expand
			var oCallParameters = {
				"$expand": "SolPedToPosicion,SolPedToTextoAmpliado,SolPedToDatosAnexo"
			};
			//Realizamos Get
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			var sUrl = "/SolicitudPedidoSet(PSolPed='" + sOrderRequestId +
				"',PUsuario='" + oDataUser.user +
				"',PRol='" + oDataUser.jobfunction + "')";
			SAPConnections.get(oModel, sUrl, [], oCallParameters, fnSuccess, fnError);
		},

		/**
		 * Funcion para el tratamiento de los textos ampliados desde SAP
		 **/
		readTexts: function (arrTexts) {
			var sLongText = "";
			//Recorremos las lineas y formamos el texto ampliado
			for (var i in arrTexts) {
				sLongText = sLongText + arrTexts[i].TextLine;
				//NOTA: FormatCol nos indica si es continuacion de una linea '=' o una nueva '*'
				if (arrTexts[i].TextForm === "*") sLongText = sLongText + "\n";
			}
			oView.byId("idExpandedText").setValue(sLongText);
		},

		/**** EDITAR ****/
		editPage: function (oEvent) {
			oView.getModel("Mode").getData()["Editable"] = true;
			oView.getModel("Mode").refresh();
			//Limpiamos seleccion de la tabla
			oView.byId("tbPositions").clearSelection();
		},

		/**
		 * Funcion que abre el dialogo para la insercion de un material
		 * NOTA: mismo que de la creación
		 **/
		onAddMaterial: function (oEvent) {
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
		},

		onCloseCreation: function (oEvent) {
			oOrderCreationDialog.close();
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

		setVisibleSearchButtons: function (bVisible) {
			oView.byId("idCancel").setVisible(bVisible);
			if (!bVisible) {
				oView.getModel("Mode").getData()["modeReplacementButtons"] = "";
			}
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

		searchNoMaterial: function () {
			oView.byId("idOrderRequestCreationButtons").setVisible(false);
			oView.byId("idFormSearchNoMaterial").setVisible(true);
			oView.byId("OrderRequestCreationDialog").setTitle(Utils.geti18n(this, "tltNewMaterial"));
			this.setModelGroup();
			this.setModelMaterial();
			this.setVisibleSearchButtons(true);
			oView.byId("idCancel").setVisible(true);
			oView.byId("idSend").setVisible(true);
		},

		setModelGroup: function () {
			var aGroups = [];
			//Recorremos los grupos parametrizados para formar el modelo
			for (var i in oDataUser.group) {
				var oItem = {
					key: oDataUser.group[i],
					text: oDataUser.groupname[i]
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
					//Configuracion de la visibilidad de elementos del dialogo despues de la búsqueda
					oView.byId("idMaterialTable").setVisible(true);
					oView.byId("idOrderRequestCreationButtons").setVisible(false);
					oView.byId("idFormOrderRequestCreation").setExpanded(false);
					oView.byId("idFormSearchNoMaterial").setVisible(false);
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
			};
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

		/**
		 * Funcion para enviar los materiales seleccionados en la tabla para un solicitud a sap
		 **/
		sendRequest: function (oEvent) {
			//Verificamos si las cantidades de los materiales seleccionados no están a cero
			if (this.checkQuantMaterial()) {
				this.addMatPosition();
			} else {
				MessageBox.error(Utils.geti18n(that, 'msgAllLinesMustBeCompleted'));
			}
		},

		/**
		 * Funcion que verifica que las cantidades de las filas seleccionadas no estan a 0
		 **/
		checkQuantMaterial: function () {
			var checkData = true;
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
				if (parseFloat(oDataRow.LABST) === 0) {
					checkData = false;
				} else {
					aMaterialPost.push(oDataRow);
				}
			}
			return checkData;
		},

		/**
		 * Agregamos los materiales a la tabla de posiciones de la vista
		 **/
		addMatPosition: function () {
			var oDataRequest = oView.getModel("OrderRequestDetail").getData();
			var oModelPositions = oView.getModel("Positions");
			var aDataPositions = oModelPositions.getData();
			//Recogemos los materiales seleccionados del array global para insertarlos en la tabla
			for (var i in aMaterialPost) {
				var nPos = (10 + sMaxPos).toString();
				var sPos = formatter.addZeros(nPos, 4);
				var oPos = {
					Afnam: oDataUser.user,
					Badat: formatter.dateToDateSAP(new Date()),
					Banfn: oDataRequest.PSolPed,
					Bnfpo: sPos,
					Lfdat: formatter.dateToDateSAP(new Date()),
					PrioUrg: "00",
					Werks: oDataUser.plant,
					Matnr: aMaterialPost[i].MATNR,
					Txz01: aMaterialPost[i].MAKTX,
					Menge: formatter.formatCantSAP(aMaterialPost[i].LABST),
					Meins: aMaterialPost[i].MEINS,
					Preis: "1.000",
					Ekorg: "PO02",
					Ekgrp: oDataUser.group[0],
					Eknam: oDataUser.groupname[0],
					Matkl: ""
				};
				//Actualizamos contador de posiciones máxima
				sMaxPos = parseInt(nPos);
				//Insetamos el registro en la tabla de materiales
				aDataPositions.push(oPos);
			}
			oModelPositions.refresh();
			oOrderCreationDialog.close();
		},

		sendNewMatRequest: function () {
			var oDataRequest = oView.getModel("OrderRequestDetail").getData();
			var oModelPositions = oView.getModel("Positions");
			var aDataPositions = oModelPositions.getData();
			var oNewMaterial = oView.getModel("NewMaterial").getData();
			//Formamos post nuevo material
			var nPos = (10 + sMaxPos).toString();
			var sPos = formatter.addZeros(nPos, 4);
			var oPos = {
				Afnam: oDataUser.user,
				Badat: formatter.dateToDateSAP(new Date()),
				Banfn: oDataRequest.PSolPed,
				Bnfpo: sPos,
				Lfdat: formatter.dateToDateSAP(new Date()),
				PrioUrg: oNewMaterial.PrioUrg,
				Werks: oDataUser.plant,
				Matnr: "",
				Txz01: oNewMaterial.Txz01,
				Menge: formatter.formatCantSAP(oNewMaterial.Menge),
				Meins: oNewMaterial.Meins,
				Preis: formatter.formatCantSAP(oNewMaterial.Preis),
				Ekorg: "PO02",
				Ekgrp: oNewMaterial.Ekgrp,
				Matkl: oNewMaterial.Matkl,
				Eknam: oDataUser.groupname[0]
			};
			//Actualizamos contador de posiciones máxima
			sMaxPos = parseInt(nPos);
			//Insetamos el registro en la tabla de materiales
			aDataPositions.push(oPos);
			oModelPositions.refresh();
			oOrderCreationDialog.close();
		},

		/**
		 * Funcion para formar el array de filtros para la busqueda de materiales en hana
		 * @return: array de filtros
		 **/
		getFiltersSearchMat: function () {
			var aFilter = [
				(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language)),
				(new Filter("LABST", FilterOperator.EQ, 0.0))
			];

			//Recogemos los datos del modelo y lo recorremos
			var oDataFilter = oView.getModel("SearchMaterial").getData();
			Object.entries(oDataFilter).forEach(function (item, index) {
				switch (typeof item[1]) {
				case "string":
					//Campo "de input"
					if (item[1] !== "")
						aFilter.push((new Filter(item[0], FilterOperator.Contains, item[1])));
					break;
				case "object":
					//Campo de almacenes, lo recorro
					for (var j in item[1]) {
						aFilter.push((new Filter(item[0], FilterOperator.EQ, item[1][j])));
					}
					break;
				}
			});
			return aFilter;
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
								that.onScan();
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
				(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language)),
				(new Filter("MATNR", FilterOperator.EQ, sResult))
			];

			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Material", fnSuccess, fnError, aFilter, "", "");
		},

		/**
		 *  Funcion para recoger solamente los anexos del array que esten como items en el uploader
		 * (si no estan han sido borrados)
		 * NOTA: tenemos que hacer esto por el comportamiento estandar del component. La funcion fileDeleted
		 * no se dispara cuando el atributo instantUpload es false
		 **/
		setDataAttachment: function (ind) {
			//Recogemos los datos clonados
			var oDataRequest = oView.getModel("OrderRequestDetail").getData();

			//Recogemos los items 
			var aItems = oView.byId("idUploadRequestMod").getItems();

			if (ind < aItems.length && aItems.length !== 0) {
				//Verificamos si es un fichero subido o uno nuevo
				var sId = aItems[ind].getId();
				if (!sId.includes("orderRequestDetail")) {
					//El fichero no esta subido, lo agregamos al array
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
							Banfn: oDataRequest.PSolPed,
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
						oDataRequest.SolPedToDatosAnexo.results.push(oNewAttchment);
						//Siguiente iteracion de la funcion para el siguiente item
						that.setDataAttachment(ind + 1);
					};

					reader.onerror = function (e) {
						sap.m.MessageToast.show(Utils.geti18n(that, 'msgErrorUploadAttachment'));
					};

				} else {
					//El fichero ya esta subido no hacemos nada y continuamos con el siguiente elemento
					that.setDataAttachment(ind + 1);
				}
			} else {
				//MERY 04/04/2022
				if(sap.ui.getCore().OrderReqAufnr && aMaterialDel.length>0){
					that.saveOrder("AM");
				}else{
					//Se han subido todos los fichero o no se ha subido ninguno continuamos con el guardado
					that.saveRequest();
				}
			}
		},

		/**
		 * Funcion asociada a los botones de guardado del detalle de la solicitud de pedido
		 **/
		savePage: function (oEvent) {
			var fnCallback = function () {
				//Verificamos si las cantidades de los materiales seleccionados no están a cero
				if (that.checkTablePositions()){
					that.setDataAttachment(0);
				}else{
					MessageBox.error(Utils.geti18n(that, 'msgAllLinesMustBeCompleted'));	
				}
			};
			this._handleMessageBoxOpen(Utils.geti18n(this, "msgSaveRequestDetail"), "confirm", fnCallback);
		},
		
		/**
		 * Funcion para verificar si las cantidades de las posiciones son distintas de cero
		 **/
		 checkTablePositions: function(){
		 	var checkRet = true;
			var aDataPositions = oView.getModel("Positions").getData();
			//Recorremos la tabla de posiciones para verificar si el dato de la cantidad es cero
			for (var i in aDataPositions){
				if (parseFloat(aDataPositions[i].Menge) === 0)
					checkRet = false; //Marcamos flag a false
			}
			return checkRet;
		 },
		 
		/**
		 * Funcion para guardar los cambios de la solicitud de pedido
		 **/
		saveRequest: function () {
			oBusy.open();
			var oDataRequest = oView.getModel("OrderRequestDetail").getData();
			//Formamos el post 
			//NOTA: la entidad de modificacion no es la misma que devuelve el detalle debido (...)
			var oModRequest = {
				PSolPed: oDataRequest.PSolPed,
				PUsuario: oDataUser.user,
				PPlanta: oDataUser.plant,
				PRol: oDataUser.jobfunction,
				ModificaSolPedToDatosAnexo: oDataRequest.SolPedToDatosAnexo.results,
				ModificaSolPedToDetalleSolPed: [],
				ModificaSolPedToTextoAmpliado: that.formLongText(this.byId("idExpandedText").getValue()),
				ReturnSet: []
			};

			//Formamos las posiciones nuevas/modificadas
			var aPositions = oView.getModel("Positions").getData();
			for (var i in aPositions) {
				var oModPosition = this.getPosition(aPositions[i]);
				oModRequest.ModificaSolPedToDetalleSolPed.push(oModPosition);
			}
			//Formamos las posiciones borradas
			for (var j in aMaterialDel) {
				var oModPositionDel = this.getPosition(aMaterialDel[j]);
				oModPositionDel.Eloek = "X";
				oModRequest.ModificaSolPedToDetalleSolPed.push(oModPositionDel);
			}

			/*FUNCION SUCCES DEL POST*/
			var fnSuccess = function (oData) {
				oBusy.close();
				if (oData.ReturnSet.results[0].Type === "S") {
					MessageBox.success(oData.ReturnSet.results[0].Message, {
						onClose: function (oAction) {
							//Recargamos los datos de la pantalla
							that.cancelEdition();
							that.cleanItemsNoUpload();
							that.getOrderRequestDetail(oModRequest.PSolPed);
						}
					});
				} else {
					MessageBox.error(oData.ReturnSet.results[0].Message);
				}
			};

			/*FUNCION ERROR DEL POST*/
			var fnError = function (error) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "titleAppOrderRequest"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrorOrderRequestCreated"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/ModificaSolPedSet", oModRequest, fnSuccess, fnError);
		},

		/**
		 * Funcion para formar el objeto de posicion para la entidad que modifica la solicitud de pedido
		 * NOTA: si, hay una entidad para recoger el detalle y otra distinta para modificarlo... :(
		 **/
		getPosition: function (oPositionDet) {
			var oRetPosition = {
				Bnfpo: oPositionDet.Bnfpo,
				Lfdat: oPositionDet.Lfdat,
				PrioUrg: oPositionDet.PrioUrg,
				Matnr: oPositionDet.Matnr,
				Txz01: oPositionDet.Txz01,
				Menge: formatter.formatCantSAP(oPositionDet.Menge),
				Meins: oPositionDet.Meins,
				Preis: formatter.formatCantSAP(oPositionDet.Preis),
				//Gswrt: formatter.formatCantSAP(oPositionDet.Gswrt),
				Ekorg: oPositionDet.Ekorg,
				Ekgrp: oPositionDet.Ekgrp,
				Eloek: "",
				Matkl: oPositionDet.Matkl
			};
			return oRetPosition;
		},

		cancelEdition: function (oEvent) {
			//Visibilidad de los botones 
			var oModeModel = oView.getModel("Mode");
			var oDataMode = oModeModel.getData();
			oDataMode.Editable = false;
			oDataMode.modeFooterButtons = "btnCancel";
			oView.getModel("Mode").refresh();
			//Limpiamos seleccion de la tabla
			oView.byId("tbPositions").clearSelection();
			//Limpiamos los adjuntos no subidos
			this.cleanItemsNoUpload();
			//Setamos los datos almacenados antes de los cambios sin guardar
			this.setDataClone();
		},

		/**
		 * Funcion que inicia el proceso de borrado de un material
		 **/
		onDeleteMaterial: function () {
			var oTableMaterial = oView.byId("tbPositions");
			var nSelInd = oTableMaterial.getSelectedIndex();
			var aIndices = oTableMaterial.getBinding().aIndices;
			nIndiceSelected = aIndices[nSelInd];
			oSelectedMaterial = oView.getModel("Positions").getData()[nIndiceSelected];

			this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmDeleteMatReq", [oSelectedMaterial.Matnr, oSelectedMaterial.Txz01]),
				"warning", this.deletePosition);
		},

		/**
		 * Funcion que elimina del modelo de la tabla el material y lo acumula en el array de borrados en el caso de que sea un registro
		 * que venga desde SAP
		 **/
		deletePosition: function () {
			//MERY 28/03/2022
			//if(sap.ui.getCore().OrderReqAufnr){
				//Llamar a OrdenDetail
				//that.getOrderDetail(sap.ui.getCore().OrderReqAufnr);
			//}else{
				//Verificamos si el material es nuevo o no para agragarlo al array de borrados necesario para el post
				if (oSelectedMaterial.Ebelp !== undefined) {
					//Material ya registrado lo metemos en array de borrados
					aMaterialDel.push(oSelectedMaterial);
				}
				var oModelPositions = oView.getModel("Positions");
				var aDataPositions = oModelPositions.getData();
				aDataPositions.splice(nIndiceSelected, 1);
				oModelPositions.refresh();
			//}
		},
		
		//MERY 28/07/2022
		getOrderDetail: function (sOrderId) {
			oBusy.open();
			/*Funcion SUCCESS de la lectura del odata*/
			var fnSuccess = function (oDataOrder) {
				console.log(oDataOrder);
				//that.saveOrder("AM", oDataOrder);
				oOrderDetail = oDataOrder;
				//Aqui quitamos del modelo el material
				//oBusy.close();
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

			//Configuramos el expand
			// INI MOD FGP 30.09.2020: Textos ampliados de notificaciones
			var oCallParameters = {
				"$expand": "OrdenToOperacion,OrdenToNotificacion,OrdenToTextoAmpliado,OrdenToDatosAnexo,OrdenToMaterial,OrdenToTextoAmpliadoNoti"
			};
			// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones
			
			//Realizamos Get
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/OrdenSet('" + sOrderId + "')", [], oCallParameters, fnSuccess, fnError);
		},
		
		saveOrder: function (sMode, oDataOrder) {
			oBusy.open();
			//Completamos con los datos del usuario actual
			
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			oOrderDetail.PAutor = oDataUser.workspace[0];
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
			oOrderDetail.PRol = oDataUser.jobfunction;
			oOrderDetail.OrdenToTextoAmpliadoNoti = [];

			//Array vacio en Entidad de retorno para recoger los mensajes de SAP
			oOrderDetail.ReturnSet = [];

			//En funcion del modo se enviaran unos datos a SAP u otros
			
			//FJGS segunda ejecución tras elegir el nuevo centro
			oOrderDetail.PModo = sMode;
			
			//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
			oOrderDetail.OrdenToNotificacion = [];
			oOrderDetail.OrdenToTextoAmpliado = [];
			oOrderDetail.OrdenToDatosAnexo = [];
			oOrderDetail.OrdenToOperacion = [];
			
			var oSelectedOrderMaterial = {};
			var aNewMaterials = [];
			var aMateriales = oOrderDetail.OrdenToMaterial.results;
			for (var j in aMaterialDel) {
				//var oModPositionDel = this.getPosition(aMaterialDel[j]);
				//oModPositionDel.Eloek = "X";
				//oModRequest.ModificaSolPedToDetalleSolPed.push(oModPositionDel);
				for(var i in aMateriales){
					if(aMaterialDel[j].Matnr === aMateriales[i].Matnr && aMaterialDel[j].Menge === aMateriales[i].Bdmng && aMateriales[i].Postp === "N"){
						oSelectedOrderMaterial = JSON.parse(JSON.stringify(aMateriales[i]));
						var oMaterial = {
							Aufnr: oSelectedOrderMaterial.Aufnr,
							Matnr: oSelectedOrderMaterial.Matnr,
							Rsnum: oSelectedOrderMaterial.Rsnum,
							Rspos: oSelectedOrderMaterial.Rspos,
							Potx1: oSelectedOrderMaterial.Potx1,
							Lgort: oSelectedOrderMaterial.Lgort,
							Bdmng: oSelectedOrderMaterial.Bdmng,
							Enmng: oSelectedOrderMaterial.Enmng,
							Meins: oSelectedOrderMaterial.Meins,
							Postp:  oSelectedOrderMaterial.Postp,
							Gpreis: oSelectedOrderMaterial.Gpreis,
							Matkl: oSelectedOrderMaterial.Matkl,
							Ekgrp: oSelectedOrderMaterial.Ekgrp
						};
						
						aNewMaterials.push(oMaterial);
						break;
					}
				}
			}
			
			oOrderDetail.OrdenToMaterial = aNewMaterials;

			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
				if (oData.ReturnSet.results[0].Type === "S") {
					MessageBox.success(oData.ReturnSet.results[0].Message );
					//Verificamos el modo
					oBusy.close();
					//Recargamos los datos del pedido
					//var sOrderRequestId = oEvent.getParameter("arguments").ORDERREQUESTID;
					that.getOrderRequestDetail(sOrderRequestId);
				} else {
					oBusy.close();
					//ERROR AL MODIFICAR
					MessageBox.error(oData.ReturnSet.results[0].Message);
				}
			};

			/*Funcion error de la llamada*/
			var fnError = function (error, response) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "msgErrorOrderModif"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titleAppOrder"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			if (oOrderDetail.WorkingOrder) { delete oOrderDetail.WorkingOrder}
			SAPConnections.create(oModel, "/OrdenSet", oOrderDetail, fnSuccess, fnError);
		},

		/**
		 * Funcion para setear los datos del modelo clonado al cancelar las modificaciones de la vista
		 * sin llegar a salvar
		 **/
		setDataClone: function () {
			var oDetailModel = $.extend(true, {}, oCloneModel);
			//Limpiamos posibles items del uploader sin subir
			this.cleanItemsNoUpload()
			///Setamos los datos en el modelo de la vista
			//NOTA: usamos los datos del modelo clon y no el propio modelo porque da problemas con el uploader
			oView.setModel(new JSONModel(oDetailModel.getData()), "OrderRequestDetail");
			var oDataOrderRequest = oDetailModel.getData();
			//Modelo para la tabla de posiciones
			var oPositionModel = new JSONModel(oDataOrderRequest.SolPedToPosicion.results);
			oView.setModel(oPositionModel, "Positions");
			//NOTA: guardamos en variable global la posicion maxima para insertar los materiales nuevos
			var aPosition = oDataOrderRequest.SolPedToPosicion.results;
			sMaxPos = parseInt(aPosition[aPosition.length - 1].Bnfpo);
			//Tratamiento de textos ampliados
			this.readTexts(oDataOrderRequest.SolPedToTextoAmpliado.results);
			aMaterialDel = [];

			oDetailModel.refresh();
			//Clonamos el modelo 
			oCloneModel = $.extend(true, {}, oDetailModel);
		},

		/**
		 * Funcion que elimina los items no subidos
		 * NOTA: hacemos esto porque al recargar el modelos estos dan problema
		 **/
		cleanItemsNoUpload: function () {
			var oUploader = oView.byId("idUploadRequestMod");
			var aItems = oUploader.getItems();
			//Recorremos los datos para buscar ficheros no subidos
			for (var i in aItems) {
				var sId = aItems[i].getId();
				if (!sId.includes("orderRequestDetail")) {
					//El dato no viene del modelo marcamos para eliminar
					oUploader.removeItem(aItems[i]);
				}
			}
		},

		onOperationSelectionChange: function (oEvent) {
			var oModeModel = oView.getModel("Mode");
			var oDataMode = oModeModel.getData();
			var oPosition = oView.byId("tbPositions").getModel("Positions").getData()[oView.byId("tbPositions").getSelectedIndex()];
			oDataMode.modeFooterButtons = "";
			if (oDataMode.Editable) {
				//Estamos en modo editabilidad establecemos botonera
				if (oView.byId("tbPositions").getSelectedIndices().length > 0) {
					//Estamos seleccionado una fila
					oDataMode.modeFooterButtons = "btnDeleteMaterial";
				} else {
					//Estamos deseleccionado una fila
					oDataMode.modeFooterButtons = "";
				}
				//MERY 25/03/2022
				if(oView.byId("tbPositions").getSelectedIndex() !== -1 
					&& oPosition.Ebeln === "" && oPosition.Ebelp === "00000")
						oDataMode.modeFooterButtons = "btnDeleteMaterial"; //btnAnnul
			}
			
			oModeModel.refresh();
		},

		/**
		 * NOTA: EXCLUSIVO PARA LAS SOLPED
		 * Funcion para formar el array admitido por el post a SAP a partir del contenido de un
		 * textArea
		 * @sLongText: contenido del text area del que hay que formar el array
		 * @return: array formad
		 **/
		formLongText: function (sLongText) {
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
							"PreqNo": "",
							"TextId": "",
							"PreqItem": "",
							"TextForm": "=",
							"TextLine": aText[i].substring(g * 132, (g + 1) * 132)
						});
					}
				} else {
					//El texto resultante no llega 132 caracteres creamos fila con salto de linea FormatCol = "*"
					aReturn.push({
						"PreqNo": "",
						"TextId": "",
						"PreqItem": "",
						"TextForm": "*",
						"TextLine": aText[i]
					});
				}
			}
			return (aReturn);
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

		/**** NAVEGACION ****/
		onNavBack: function () {
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeOrderRequestData"] = "display";
			oView.getModel("Mode").refresh();
			//Limpiamos anexos no subidos de la lista
			that.cleanItemsNoUpload();
			UserHandler.onNavBack(that);
		},

		goToLaunchPad: function (oEvent) {
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeOrderRequestData"] = "display";
			oView.getModel("Mode").refresh();
			//Limpiamos anexos no subidos de la lista
			that.cleanItemsNoUpload();
			oRouter.navTo("LaunchPad", true);
		},

		onLogOut: function () {
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeOrderRequestData"] = "display";
			oView.getModel("Mode").refresh();
			//Limpiamos anexos no subidos de la lista
			that.cleanItemsNoUpload();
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
		 * Funcion para setear el modelo limpio que controla la editabilidad
		 * de los elementos de la pantalla
		 **/
		setCleanModeModel: function () {
			var modelApp = {
				"Editable": false,
				"modeFooterButtons": "btnCancel",
				"modeReplacementButtons": ""
			};
			var oModel = new JSONModel(modelApp);
			oView.setModel(oModel, "Mode");
			oModel.refresh();
		},
		
		/**
		 * Funcion disparada al seleccionar un documento
		 **/
		onSelectionDocument: function (oEvent) {
			//Recogemos los datos de la fila seleccionada
			var oDataRow = oEvent.getParameter("selectedItem").getBindingContext("OrderRequestDetail").getObject();
			var oItem = oView.byId("idUploadRequestMod").getSelectedItem().setSelected(false);
			//Verificamos que la fila seleccionada no sea un documento "nuevo" (no está en el servidor)
			if (oDataRow.Objno != "") {
				MessageBox.confirm(Utils.geti18n(that, 'msgConfirmDownloadAttachment'), {
					onClose: function (oAction) {
						if (oAction === "OK") {
							that.downloadAttachment(oDataRow);
						}
						oItem.setSelected(false);
					}
				});
			}
		},
		
		downloadAttachment: function (oDataRow) {
			oBusy.open();
			//Formamos nombre de la entidad mas claves
			var sEntity = "/AnexoSet(Objtp='" + oDataRow.Objtp + "',Objyr='" + oDataRow.Objyr + "',Objno='" + oDataRow.Objno + "')";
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

	});

});