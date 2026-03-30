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
	"../lib/xlsx.full.min",
	"../lib/FileSaver",
	"CFG/AssetsManagement/lib/exceljs"
], function (Controller, Fragment, DateFormat, Filter, FilterOperator, JSONModel, MessageToast, MessageBox, unifiedLibrary, Utils,
	UserHandler, HanaConnections, SAPConnections, Storage, formatter, XLSXv2, FileSaverv2, exceljs) {
	"use strict";
	var that, oView, oRouter, oDataCurrentUser;
	var oBusy, oOperationCreation, oOperationFinishDialog, oOperationAssignDialog, oSearchSpare, oCloneModel, oPrinterDialog,
		oMeasureDocumentHistoricalDialog, oBreakdownDialog;
	var oSelectedOperation, sFinishAction;
	var oSparePartsConsumeDialog;
	var oSelectedSparePart, sSparePartAction;
	var oStockDetailDialog;
	var oControlFlags;
	var oDataUser;
	var aAttachmentPostSolped;
	var myoDataOrder;
	var myoOperation;
	var fehaFinParada = null;
	var horaFinParada = null;
	var myTPMAlert = null;
	var oAlertTPM = null;
	var outRange = false;
    var oAlertData = null;
	var breakDownArrayCheckBox;
	// INI MOD FGP 30.09.2020: Textos ampliados de notificaciones
	var oNotificationText;
	//FJGS para forzar a lo bruto el oEvent
	var action;
	var myArbid;
	var historyMeasDoc;
	var descriptionAlertDM;
	// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones
	return Controller.extend("CFG.AssetsManagement.controller.OrderDetail", {

		/**
		 * Called when a controller is instantiated and its View controls (if available) are already created.
		 * Can be used to modify the View before it is displayed, to bind event handlers and do other one-time initialization.
		 * @memberOf CampoFrio.view.UserManagement
		 */
		formatter: formatter,

		onInit: function () {
			/*Instanciamos VARIABLES GLOBALES del controlador*/
			that = this;
			oView = that.getView();
			oBusy = this.byId("BusyDialog");
			oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			oOperationCreation = this.byId("OperationCreationDialog");
			oOperationFinishDialog = this.byId("OperationFinishDialog");
			oOperationAssignDialog = this.byId("OperationAssignDialog");
			oSparePartsConsumeDialog = this.byId("SparePartsConsumeDialog");
			oBreakdownDialog = this.byId("OrderBreakdownFile");
			oSearchSpare = this.byId("SearchSpareDialog");
			oPrinterDialog = this.byId("OrderPrinterDialog");
			oMeasureDocumentHistoricalDialog = this.byId("OrderDetailMeasureDocumentsDialog");
			oStockDetailDialog = this.byId("StockDetailDialog");
			// INI MOD FGP 30.09.2020: Textos ampliados de notificaciones
			oNotificationText = this.byId("NotificationText");
			// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			//Routing de la vista
			oRouter.getRoute("OrderDetail").attachPatternMatched(this._onObjectMatched, this);
			//Setamos hora en la app (necesario solo una vez por vista)
			Utils.setClock(that);
			//Limpieza de modelo de botonera
			this.setCleanEditModel();
			oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var visblePhen = {
				"mode": false
			};
			var visbleModelPhen = new JSONModel(visblePhen);
			oView.setModel(visbleModelPhen, "visbleModelPhen");


			
		},

		_onObjectMatched: function (oEvent) {
			var visblePhen = {
				"mode": false
			};
			var visbleModelPhen = new JSONModel(visblePhen);
			oView.setModel(visbleModelPhen, "visbleModelPhen");
			oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			//Datos de cabecera de la vista
			this.loadHeader();
			//Limpieza de modelo de botonera
			this.setCleanEditModel();
			//Seteamos el detalle en la seccion de datos de la orden
			oView.byId("idDetailPage").setSelectedSection(oView.byId("idOrderDetail"));
			//Recogemos datos del detalle del aviso
			var sOrderId = oEvent.getParameter("arguments").ORDERID;
			this.getOrderDetail(sOrderId);
			//Cargamos los modelos de las picklist de core en la vista
			this.setModelPickList();
			
			//oView.byId("idMeasurementDocuments").setVisible(oDataUser.Preventives)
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
				code: "GA",
				table: "Picklists"
			}, {
				code: "CA",
				table: "Picklists"
			}, {
				code: "GS",
				table: "Picklists"
			}, {
				code: "CS",
				table: "Picklists"
			}, {
				code: "GCA",
				table: "Picklists"
			}, {
				code: "CCA",
				table: "Picklists"
			}, {
				code: "GP",
				table: "Picklists"
			}, {
				code: "TU",
				table: "Picklists"
			}, {
				code: "Workcenter",
				table: "Workcenter"
			}, {
				code: "RCA",
				table: "Picklists"
			}], this);

		},

		/***************       CARGA DE DATOS            **********/

		/**
		 * Funcion para recoger el detalle del aviso desde SAP
		 * @sOrderId: numero de orden de la cual queremos recoger el detalle
		 **/
		getOrderDetail: function (sOrderId) {
			oBusy.open();
			/*Funcion SUCCESS de la lectura del odata*/
			var fnSuccess = function (oDataOrder) {
				//JRLM modificacion para que solo salgan 5 registros del historial de documentos de medida
				historyMeasDoc = oDataOrder.OrdenToDocMedida;
				// oDataOrder.OrdenToDocMedida.results = oDataOrder.OrdenToDocMedida.results.slice(0, 5);
				
				for(var i = 0; i < oDataOrder.OrdenToPuntoMedida.results.length; i++){
					if(oDataOrder.OrdenToPuntoMedida.results[i].Mrngu === "%"){
						oDataOrder.OrdenToPuntoMedida.results[i].Mrmax = (parseFloat(oDataOrder.OrdenToPuntoMedida.results[i].Mrmax, 10) * 100).toString();
						oDataOrder.OrdenToPuntoMedida.results[i].Mrmin = (parseFloat(oDataOrder.OrdenToPuntoMedida.results[i].Mrmin, 10) * 100).toString();
						oDataOrder.OrdenToPuntoMedida.results[i].Desir = (parseFloat(oDataOrder.OrdenToPuntoMedida.results[i].Desir, 10) * 100).toString(); 
					}
					
				}
				//JRLM BR ordenar los puntos de medida por Psort
				oDataOrder.OrdenToPuntoMedida.results.sort(function (a, b) {
				  if (a.Psort > b.Psort) {
				    return 1;
				  }
				  if (a.Psort < b.Psort) {
				    return -1;
				  }
				  // a must be equal to b
				  return 0;
				});
				
				/* Cambio de los nombres de la cabecera */
				oView.byId("idTltOrder").setText(Utils.geti18n(that, "tblColOrderCode") + " : " + oDataOrder.Aufnr);
				oView.byId("idLinkAlert").setText(Utils.geti18n(that, "lblAlert") + " : " + oDataOrder.Qmnum);
				oView.byId("idLocation").setValue(oDataOrder.Tplnr);
				oView.byId("idEquipment").setValue(oDataOrder.Equnr);
				var oModel = new JSONModel(oDataOrder);
				//Setamos los datos de la orden en la vista
				oView.setModel(oModel, "OrderDetail");
				oView.getModel("OrderDetail").refresh();
				//Tratamos la tabla de textos
				that.readTexts(oDataOrder.OrdenToTextoAmpliado.results);
				//Cargamos los datos de la clase de actividad para el tipo de orden
				that.loadPickCode("CAC", oDataOrder.Auart);
				//Recogemos datos de la tabla de notificacines de HANA
				that.getDataNotifications(oDataOrder);
				//Clonamos el modelo con los datos de backend
				oCloneModel = $.extend(true, {}, oModel);
				//Configuramos la botonera
				that.configModelButton(oDataOrder);
				// that.SetPropertyToMeasuredPoint();
				oBusy.close();
				//FJGS compruebo si tengo que mostrar el botón de liberar orden
				if (oView.byId("idDetailPage").getSelectedSection().includes("idOrderDetail")) {
					if (oDataOrder.StatSistCod.includes("I0001")) {
						oView.getModel("Mode").getData()["modeOperationButtons"] = "btnLiberateOrder";
					} else {
						oView.getModel("Mode").getData()["modeOperationButtons"] = "";
					}
					if (oView.getModel("OrderDetail").getData().StatSistCod.includes("I0045")) {
						oView.getModel("Mode").getData()["modeOperationButtons"] = "btnOpenOrder";
					}
					oView.getModel("Mode").refresh();
				}

				//FJGS BR hora de parada
				fehaFinParada = null;
				horaFinParada = null;
				myTPMAlert = null;
				if (oDataOrder.Qmart === "R1" && oDataOrder.Qmnum != "") {
					that.getAlertDetail(oDataOrder.Qmnum);
				}
				if (oDataOrder.Qmart === "T1" || oDataOrder.Qmart === "T2" && oDataOrder.Qmnum != "" && sap.ui.getCore().getModel("CurrentUser").getData()
					.TPMVisible) {
					myTPMAlert = oDataOrder.Qmnum;
					that.getAlertDetail(oDataOrder.Qmnum);
				}
				that.setMDData();
				//Solo para puntos de medida. Si al guardar un documento de medida el valor nuevo esta  fuera de rango
				if (outRange) {
					MessageBox.confirm(Utils.geti18n(that, 'AlertDocu'), {
				      actions: [MessageBox.Action.YES, MessageBox.Action.NO],
				      onClose: function(oAction) {
				        if (oAction === MessageBox.Action.YES) {
				          that.navToCreationAlert(oView.getModel("OrderDetail").getData());
				        }
				      },
				    });
				    
				}
				outRange = false;
			};

			/*Funcion de ERROR de la lectura del odata*/
			var fnError = function (error) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "msgErrorOrderDetail"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgCompleteFieldsBreakdownFile"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Configuramos el expand
			// INI MOD FGP 30.09.2020: Textos ampliados de notificaciones
			var oCallParameters = {
				"$expand": "OrdenToOperacion,OrdenToNotificacion,OrdenToTextoAmpliado,OrdenToDatosAnexo,OrdenToMaterial,OrdenToTextoAmpliadoNoti,OrdenToPuntoMedida,OrdenToDocMedida,OrdenToDocMedidaUltimos"
			};
			// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones

			//Realizamos Get
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/OrdenSet('" + sOrderId + "')", [], oCallParameters, fnSuccess, fnError);
		},
		
		//Funcion para añadir la caracteristica de nuevo valor a los puntos de medida
		// SetPropertyToMeasuredPoint: function(){
		// 	var modelMeasuredPoint = this.getView().getModel("OrderDetail").getData().OrdenToPuntoMedida.results;	
		// 	for(var i =0; i< modelMeasuredPoint.length; i++){
		// 		modelMeasuredPoint[i].Readc_new = "";	
		// 	}
		// },
		setMDData: function(){
			that.setHeaderDatValueMD();	
			that.preparateModelToMDTable();
			that.roundValuesMD();
		},
		
		roundValuesMD: function(){
			var MDData = oView.getModel("OrderDetail").getData().OrdenToPuntoMedida.results;
			for(var i =0; i < MDData.length; i++){
				var factor = Math.pow(10, MDData[i].Decim);
				MDData[i].Desir = Math.round(MDData[i].Desir * factor) / factor;
				MDData[i].Mrmax = Math.round(MDData[i].Mrmax * factor) / factor;
				MDData[i].Mrmin = Math.round(MDData[i].Mrmin * factor) / factor;
			}
		},
		
		setHeaderDatValueMD: function(){
			oView.byId("lblMDLocation").setText(oView.byId("idLocation").getValue());
			oView.byId("lblMDEquipment").setText(oView.byId("idEquipment").getValue());
			oView.byId("MDEquipment").setVisible(false);
			oView.byId("MDLocation").setVisible(false);	
			var MDData = oView.getModel("OrderDetail").getData().OrdenToPuntoMedida.results;
			for(var i =0; i < MDData.length; i++){
				if(MDData[i].Mpobj.substring(0, 2) === "IF"){
					oView.byId("MDLocation").setVisible(true);	
				}
				if(MDData[i].Mpobj.substring(0, 2) === "IE"){
					oView.byId("MDEquipment").setVisible(true);	
				}	
			}
		},
		
		preparateModelToMDTable: function(){
			var arrayPM = oView.getModel("OrderDetail").getData().OrdenToPuntoMedida.results;
			// var arrayDM = oView.getModel("OrderDetail").getData().OrdenToDocMedidaUltimos.results;
			for(var i = 0; i< arrayPM.length; i++){
				var newPropertiesValue = that.getLastInfoMD(arrayPM[i].Point);
				oView.getModel("OrderDetail").setProperty("/OrdenToPuntoMedida/results/" + i.toString() + "/lastValue", newPropertiesValue.value);	
				oView.getModel("OrderDetail").setProperty("/OrdenToPuntoMedida/results/" + i.toString() + "/lastDate", newPropertiesValue.date);	
				oView.getModel("OrderDetail").setProperty("/OrdenToPuntoMedida/results/" + i.toString() + "/lastUser", newPropertiesValue.user);	
				oView.getModel("OrderDetail").setProperty("/OrdenToPuntoMedida/results/" + i.toString() + "/lastTime", newPropertiesValue.time);	
			}
			
			oView.getModel("OrderDetail").refresh(true);	
			
		},
		getLastInfoMD: function(point){
			var arrayDM = oView.getModel("OrderDetail").getData().OrdenToDocMedidaUltimos.results;
			var objProperties = {
					"value": "",
					"date": "",
					"time": "",
					"user": ""
				};
			for(var i = 0; i< arrayDM.length; i++){
				if(arrayDM[i].Point === point){
					objProperties.value = arrayDM[i].Recdv + arrayDM[i].Recdu;
					objProperties.date = arrayDM[i].Idate;
					objProperties.time = arrayDM[i].Itime;
					objProperties.user = arrayDM[i].Readr;
					break;
				}	
			}
			return objProperties;	
		},
		
		/**
		 * Funcion para recoger el detalle del aviso desde SAP
		 **/
		getAlertDetail: function (sAlertId) {
			//Funcion success de la llamada
			var fnSuccess = function (oDataAlert) {
				var fechaIniParada = oDataAlert.Ausvn;
				var horaInicio = oDataAlert.Auztv;

				horaFinParada = oDataAlert.Auztb;
				fehaFinParada = oDataAlert.Ausbs;

				if (myTPMAlert !== null) {
					oAlertTPM = oDataAlert;
				}
                oAlertData = oDataAlert;	
				if(oDataAlert.Qmart === "R1" && sap.ui.getCore().getModel("CurrentUser").getData().BreakDown === true){
					that.getBreakdownFileDetail(oDataAlert);
					oView.getModel("visbleModelPhen").getData().mode = true;
				} else{
					oView.getModel("visbleModelPhen").getData().mode = false;	
				}
				oView.getModel("visbleModelPhen").refresh();	

			};

			//Funcion error de la llamada
			var fnError = function (error, response) {

			};
			//Configuramos el expand
			var oCallParameters = {
				"$expand": "AvisosToPosicion,AvisosToTextoAmpliado,AvisosToDatosAnexo"
			};
			//Realizamos Get
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/AvisoSet('" + sAlertId + "')", [], oCallParameters, fnSuccess, fnError);
		},
        
        getBreakdownFileDetail: function(alertData){
			oBusy.open();
			var fnSuccess = function (data) {
				oBusy.close();
				var breakdownModel= new JSONModel(data[0]);
				oView.setModel(breakdownModel, "breakdownModel");
			if(oView.getModel("breakdownModel").getData().COMPLETED === ""){
				oView.byId("idButtonDownloadExcel").removeStyleClass("cpg_btn");
				oView.byId("idButtonDownloadExcel").removeStyleClass(" cpg_btnPress");
				oView.byId("idButtonDownloadExcel").addStyleClass(" cpg_btnPressBreakDown");
			}
					
			};
			var fnError = function (Err) {
				MessageBox.show(Utils.geti18n(that, "msgErrorCallBreakdownFile"), {
					icon: MessageBox.Icon.ERROR,
					actions: [MessageBox.Action.CLOSE],
					details: Err,
					contentWidth: "20%"
				});
				oBusy.close();	
				
			};
			HanaConnections.callAjax("/BreakdownFile.xsjs?UID=" + alertData.Qmnum, "GET", fnSuccess, fnError);
		},

		getOperationOpen: function (sOrderId, sOperationId, fnCallback) {
			oBusy.open();
			/*Funcion SUCCESS de la lectura del odata*/
			var fnSuccess = function (oDataOrder) {
				var myOperation = oDataOrder.OrdenToOperacion.results.filter(function (op) {
					return op.Vornr === sOperationId;
				})[0];
				if (myOperation.StatSistCod.includes("I0009")) {
					//mostramos mensajito de que esta finalizada
					MessageBox.error(Utils.geti18n(that, 'msgErrorOperationEnded'));
					that.getOrderDetail(sOrderId);
				} else {
					fnCallback();
				}
				oBusy.close();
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

		/**
		 * Funcion para configurar el modelo asociada a la visibilidad de los botones y editabilidad de los campos
		 * en funcion de los datos de la orden/usuario logueado
		 * @oDataOrder: datos de la orden
		 **/
		configModelButton: function (oDataOrder) {

			//@todo: revisar el funcional para cotemplar casuistica por estados
			//Verificamos el estado
			// switch (oDataAlert.StatCodUs) {
			// 	default:
			// }

			//Puesto de trabajo:
			if (oDataUser.jobfunction === "SM") {
				//Solo los supervisores de mantenimiento pueden cambiar el puesto de trabajo
				this.getView().getModel("Mode").setProperty("/modeWorkspace", true);
			} else {
				this.getView().getModel("Mode").setProperty("/modeWorkspace", false);
			}

			//Verificamos el estado de la orden
			if (!oDataOrder.StatSistCod.includes("I0045")) {
				//Estado en el que se puede editar la orden
				this.getView().getModel("Mode").setProperty("/modeEdit", true);
			} else {
				this.setCleanEditModel();
			}
			
			//Boton de plantilla de averias
			if ((oDataUser.plant === "FB16" || oDataUser.plant === "FB15" || oDataUser.plant === "FB03" || oDataUser.plant === "FB04" || oDataUser.plant === "FB12" || oDataUser.plant === "FD01" || oDataUser.plant === "FB02"|| oDataUser.plant === "FB07"|| oDataUser.plant === "FB11"|| oDataUser.plant === "FC03" || oDataUser.plant === "FC04") && oDataOrder.Auart === "PM10") {
				//Solo visible para usuario de la planta FB16 y ordenes PM10
				this.getView().getModel("Mode").setProperty("/modeDownloadTemplate", true);
				this.getView().getModel("Mode").setProperty("/modeEdit", true);
			} else {
				this.getView().getModel("Mode").setProperty("/modeDownloadTemplate", false);
			}
		},

		/**
		 * Funcion para recoger las notificaciones de las ordenes almacenadas en HANNA
		 * NOTA: estos datos estan separados del backend SAP por decision funcional
		 * @oDataOrders: datos de la orden
		 **/
		getDataNotifications: function (oDataOrder) {
			that.getDataAllNotifications(oDataOrder);
			//Filtramos  por el número de orden
			//var arrFilterOrder = [new Filter("AUFNR", FilterOperator.EQ, oDataOrder.Aufnr)];

			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			// //Filtramos por usuario
			// var arrFilterUser = [new Filter("ARBID", FilterOperator.EQ, oDataUser.user)];
			var arrFilterUser = [new Filter("ARBID", FilterOperator.EQ, oDataUser.workspace[0])];
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace

			/*Funcion success de la llamada*/
			/*Funcion exito de llamada*/
			var fnSuccess = function (oDataNotif) {
				//Asociamos el resultado de las notificaciones de las ordenes de hana con las operaciones de las ordenes devueltas por SAP anteriormente
				var oModel = new JSONModel();
				if (oDataNotif.results.length > 0) {
					oModel.setData(oDataNotif.results);
				} else {
					oModel.setData([]);
				}
				oView.setModel(oModel, "OrderNotif");
				//Configuramos los atributos del modelo de detalle con el resultado de la llamada de las notificaciones
				that.setNotifOrder();
			};
			/*Funcion error de la llamada*/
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
			HanaConnections.readTable("/OrderNotification", fnSuccess, fnError, arrFilterUser, "", "");
		},
		/**
		 * Funcion para recoger las notificaciones de las ordenes almacenadas en HANNA
		 * NOTA: estos datos estan separados del backend SAP por decision funcional
		 * @oDataOrders: datos de la orden
		 **/
		getDataAllNotifications: function (oDataOrder, fnCallback) {
			//Filtramos  por el número de orden
			//var arrFilterOrder = [new Filter("AUFNR", FilterOperator.EQ, oDataOrder.Aufnr)];

			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			// //Filtramos por usuario
			// var arrFilterUser = [new Filter("ARBID", FilterOperator.EQ, oDataUser.user)];
			var arrFilterUser = [];
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace

			/*Funcion success de la llamada*/
			/*Funcion exito de llamada*/
			var fnSuccess = function (oDataNotif) {
				//Asociamos el resultado de las notificaciones de las ordenes de hana con las operaciones de las ordenes devueltas por SAP anteriormente
				var oModel = new JSONModel();
				if (oDataNotif.results.length > 0) {

					var arrResult = oDataNotif.results.filter(element => {
						if (oDataOrder && element.AUFNR === oDataOrder.Aufnr) {
							oDataOrder.WorkingOrder = true;
							return element.AUFNR === oDataOrder.Aufnr
						}
						//console.log(element.AUFNR, oDataOrder.Aufnr)

					});
					console.log(arrResult);
					oModel.setData(oDataNotif.results);
				} else {
					oModel.setData([]);
				}
				oView.setModel(oModel, "OrderAllNotif");

				if (fnCallback) {
					fnCallback();
				}

			};
			/*Funcion error de la llamada*/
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
			HanaConnections.readTable("/OrderNotification", fnSuccess, fnError, arrFilterUser, "", "");
		},

		/**
		 * Funcion para completar el atributo estatus de las operaciones y asignarles el color correspondiente
		 */
		setNotifOrder: function () {
			//Recogemos datos de la orden
			var oModelOrder = oView.getModel("OrderDetail");
			var oDataOrder = oModelOrder.getData();
			//Recogemos los datos de las notificaciones de la orden
			var oDataNotif = oView.getModel("OrderNotif").getData();

			//Recorremos las operacones para formar el atributo de status que le da "color" a cada fila de las operaciones
			for (var i in oDataOrder.OrdenToOperacion.results) {
				//Verificamos si hay alguna entrada en la tabla notificaciones que coincida con el usuario logueado 
				//para la operacion que estamos tratando
				var openNotifUser = false;
				for (var j in oDataNotif) {
					//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
					// if (oDataNotif[j].AUFNR === oDataOrder.Aufnr && oDataNotif[j].ARBID === oDataUser.user && oDataOrder.OrdenToOperacion.results[i].Vornr ===
					// 	oDataNotif[j].VORNR)
					if (oDataNotif[j].AUFNR === oDataOrder.Aufnr && oDataNotif[j].ARBID === oDataUser.workspace[0] && oDataOrder.OrdenToOperacion.results[
							i].Vornr ===
						oDataNotif[j].VORNR)
					//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
						openNotifUser = true;
				}
				//Verificamos si hay resultados (alguna notificacion corresponde)
				if (openNotifUser) {
					//HAY COINCIDENCIA DE NOTIFICAION CON LA TABLA HANA, COLOR VERDE
					oDataOrder.OrdenToOperacion.results[i]["Status"] = "Success";
					continue;
				}

				//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
				//Verificamos si la operacion esta asignada al usuario actual
				// if (oDataOrder.OrdenToOperacion.results[i].Arbid === oDataUser.user) {
				//Verificamos si la operacion esta asignada al puesto de trabajo 
				if (oDataOrder.OrdenToOperacion.results[i].Arbid === oDataUser.workspace[0]) {
					//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
					//EL USUARIO TIENE ASIGANADA LA OPERACION PERO NO ESTA ABIERTA, COLOR AMARILLO
					oDataOrder.OrdenToOperacion.results[i]["Status"] = "Warning";
					continue;
				}

				//Verficamos si la operacion esta asignada a un usuario mantenedor
				if ((oDataCurrentUser.plant === "FB16" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("IBMANT")) || (oDataCurrentUser.plant ===
						"FD01" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("IDO")) || (oDataCurrentUser.plant === "FB02" && oDataOrder.OrdenToOperacion
						.results[i].Arbid.includes("IB02MANT")) || (oDataCurrentUser.plant === "FB07" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes(
						"IBMANTEN")) || (oDataCurrentUser.plant === "FB11" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("EBMANTEN")) || (
						oDataCurrentUser.plant === "FB11" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("IBMANTEN")) || (oDataCurrentUser.plant ===
						"FC03" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("ICDA")) || (oDataCurrentUser.plant === "FA05" && oDataOrder.OrdenToOperacion
						.results[i].Arbid.includes("IAJUST")) || (oDataCurrentUser.plant === "FA07" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes(
						"IACOCH")) || (oDataCurrentUser.plant === "FB03" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("IBADMON")) || (
						oDataCurrentUser.plant === "FB03" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("IBMANELE")) || (oDataCurrentUser.plant ===
						"FB03" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("IBMANMEC")) || (oDataCurrentUser.plant === "FB03" && oDataOrder
						.OrdenToOperacion.results[i].Arbid.includes("IBPREVEN ")) || (oDataCurrentUser.plant === "FB04" && oDataOrder.OrdenToOperacion.results[
						i].Arbid.includes("IBMANTEN")) || (oDataCurrentUser.plant === "FB04" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes(
						"IBPREVEN")) || (oDataCurrentUser.plant === "FB12" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("IBADMON")) || (
						oDataCurrentUser.plant === "FB12" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("IBENVASA")) || (oDataCurrentUser.plant ===
						"FB12" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("IBFABRIC")) || (oDataCurrentUser.plant === "FB12" && oDataOrder
						.OrdenToOperacion.results[i].Arbid.includes("IBINSTAL")) || (oDataCurrentUser.plant === "FC04" && oDataOrder.OrdenToOperacion.results[
						i].Arbid.includes("ICAM"))

					|| (oDataCurrentUser.plant === "FC01" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("ICIMALGN")) || (oDataCurrentUser.plant ===
						"FC02" && oDataOrder.OrdenToOperacion.results[i].Arbid.includes("ICCOALGN")) || (oDataCurrentUser.plant === "FC05" && oDataOrder
						.OrdenToOperacion.results[i].Arbid.includes("ICCHALGN"))

				) {
					//EL USUARIO TIENE ASIGANADA LA OPERACION PERO NO ESTA ABIERTA, COLOR AMARILLO
					oDataOrder.OrdenToOperacion.results[i]["Status"] = "None";
					continue;
				}

				//Resto de casos: Otra asignacion o asignacion en blanco (esto ultimo no deberia ocurrir...)
				oDataOrder.OrdenToOperacion.results[i]["Status"] = "Indication01";
			};

			//Insertamos las entradas en la tabla de notificaciones (todavia viene de SAP pero hay que mostrarla)
			for (var i in oDataNotif) {
				//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
				// if (oDataNotif[i].AUFNR === oDataOrder.Aufnr && oDataNotif[i].ARBID === oDataUser.user) {
				if (oDataNotif[i].AUFNR === oDataOrder.Aufnr && oDataNotif[i].ARBID === oDataUser.workspace[0]) {
					//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace	
					//Recogemos el texto del turno
					var arrResult = sap.ui.getCore().getModel("TU").getData().filter(element => {
						return element.EXT_CODE === oDataNotif[i].WORK_SHIFT
					});

					//Formamos objeto con los mismos atributos que los que provienen de SAP
					var oCurrentNotif = {
						Arbid: oDataNotif[i].ARBID,
						Aueru: "",
						Aufnr: oDataNotif[i].AUFNR,
						CrKtext: oDataNotif[i].ARBID_DESC,
						Grdtx: arrResult.length > 0 ? arrResult[0].DESCRIPTION : "",
						Grund: "",
						Iedd: oDataNotif[i].END_DATE != null ? formatter.dateToDateSAP(oDataNotif[i].END_DATE) : "",
						Iedz: oDataNotif[i].END_DATE != null ? formatter.timeToTimeSAP(oDataNotif[i].END_DATE) : "",
						Isdd: formatter.dateToDateSAP(oDataNotif[i].START_DATE),
						Isdz: formatter.timeToTimeSAP(oDataNotif[i].START_DATE),
						Ismne: "H",
						Ismnw: "0.0",
						Ltxa1: "",
						Rmzhl: "",
						Rueck: "",
						Spras: "",
						Vornr: oDataNotif[i].VORNR
					};
					oDataOrder.OrdenToNotificacion.results.unshift(oCurrentNotif);
				}
			}
			//Refrescamos el modelo
			oModelOrder.refresh();
		},

		/**
		 * Funcion para setear los datos del modelo clonado al cancelar las modificaciones de la vista
		 * sin llegar a salvar
		 **/
		setDataClone: function () {
			var oDataOrder = $.extend(true, {}, oCloneModel.getData());
			//Limpiamos posibles items del uploader sin subir
			that.cleanItemsNoUpload();
			//Setamos los datos en el modelo de la vista
			//NOTA: usamos los datos del modelo clon y no el propio modelo porque da problemas con el uploader
			oView.setModel(new JSONModel(oDataOrder), "OrderDetail");
			oCloneModel.refresh();
			//Recogemos datos de la tabla de notificacines de HANA
			that.getDataNotifications(oDataOrder);
			//Configuramos la botonera
			that.configModelButton(oDataOrder);
			//Cargamos los datos de la clase de actividad para el tipo de orden
			that.loadPickCode("CAC", oDataOrder.Auart);
			//Limpiamos los posibles status de errror de los campos de fechas
			oView.byId("dateExtremeStart").setValueState(sap.ui.core.ValueState.None);
			oView.byId("dateExtremeEnd").setValueState(sap.ui.core.ValueState.None);
		},

		/**
		 * Funcion que elimina los items no subidos
		 * NOTA: hacemos esto porque al recargar el modelos estos dan problema
		 **/
		cleanItemsNoUpload: function () {
			var oUploader = oView.byId("idUploadCreationOrder");
			var aItems = oUploader.getItems();
			//Recorremos los datos para buscar ficheros no subidos
			for (var i in aItems) {
				var sId = aItems[i].getId();
				if (!sId.includes("orderdetail")) {
					//El dato no viene del modelo marcamos para eliminar
					oUploader.removeItem(aItems[i]);
				}
			}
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
				if (arrTexts[i].FormatCol === "*") sLongText = sLongText + "\n";
			}
			oView.byId("idLongText").setValue(sLongText);
			//oView.byId("idLongText").setValue();
		},

		/* Si se selecciona una UT, filtar los equipos correspondientes*/
		selectEquipmentsfromUT: function (oEvent) {
			var sIdLocation = oEvent.getSource().data("location");
			var sIdEquipment = oEvent.getSource().data("equipment");
			if (oView.byId(sIdLocation).getSelectedKey() !== "") {
				var oBinding = oView.byId(sIdEquipment).getBinding("items");
				var aFilters = [new Filter("key", FilterOperator.EQ, "")];
				if (oView.byId(sIdLocation).getSelectedKey())
					aFilters.push(new Filter("TPLNR", FilterOperator.EQ, oView.byId(sIdLocation).getSelectedKey()));
				var oFilter = new Filter({
					filters: aFilters,
					and: false
				});
				oBinding.filter(oFilter, sap.ui.model.FilterType.Application);
			} else {
				var oBinding = oView.byId(sIdEquipment).getBinding("items");
				oBinding.filter([]);
			}
			if (oView.byId("idLocation").getEditable()) {
				oView.getModel("OrderDetail").getData().Equnr = "";
				oView.getModel("OrderDetail").refresh();
			}
		},

		/**
		 * Funcion para cargar los valores de la picklist 
		 * @sType: tipo de picklist
		 * @Parten: parent de la picklist
		 * @oSelect(opcional): select al que setearemos el modelo
		 */
		loadPickCode: function (sType, sParent, oSelect) {
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUser'));
			};

			/*Carga de grupos de actividad*/
			var fnSuccess = function (oData) {
				//Setamos los datos en la vista en el core
				var oModel = new JSONModel(oData.results);
				//Asignamos el modelo a posible select pasado como parametro o a la vista
				if (oSelect != undefined) {
					oSelect.setModel(oModel, sType);
				} else {
					oView.setModel(oModel, sType);
				}
				oModel.refresh();
			};

			var aFilter = [(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("PICKLIST_TYPE", FilterOperator.EQ, sType)),
				(new Filter("PARENT_CODE", FilterOperator.Contains, sParent)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
			];

			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Picklists", fnSuccess, fnError, aFilter, "", "");
		},

		/* Si se selecciona un equipo, poner su UT correspondiente*/
		selectEquipmentsUT: function (oEvent) {
			var sKey = oEvent.getSource().getSelectedKey();
			var sIdLocation = oEvent.getSource().data("location");
			var sIdEquipment = oEvent.getSource().data("equipment");

			var aEquipment = oView.byId(sIdEquipment).getModel("Equipment").getData();
			for (var i in aEquipment)
				if (aEquipment[i].EQUNR === sKey)
					oView.byId(sIdLocation).setSelectedKey(aEquipment[i].TPLNR);
		},

		/**** ADJUNTOS *****/
		/**
		 * Funcion disparada al seleccionar un documento
		 **/
		onSelectionDocument: function (oEvent) {
			//Recogemos los datos de la fila seleccionada
			var oDataRow = oEvent.getParameter("selectedItem").getBindingContext("OrderDetail").getObject();
			var oItem = oView.byId("idUploadCreationOrder").getSelectedItem().setSelected(false)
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

		/**** EDITAR ****/
		editPage: function (oEvent) {
			var sEditionMode = oEvent.getSource().data("editOrderData");

			oView.getModel("Mode").getData()[sEditionMode] = "edition";
			oView.getModel("Mode").refresh();

			that.blockFooter(false);
		},

		/**** GUARDAR TABS ****/
		savePage: function (oEvent) {
			var oDateExtremeStart = oView.byId("dateExtremeStart"),
				oDateExtremeEnd = oView.byId("dateExtremeEnd");
			var dateExtremeStart = oDateExtremeStart.getDateValue(),
				dateExtremeEnd = oDateExtremeEnd.getDateValue();

			//Validamos que las fechas esten completas
			var completeDates = true;
			if (dateExtremeStart == null || dateExtremeStart == "") {
				completeDates = false;
				oDateExtremeStart.setValueState(sap.ui.core.ValueState.Error);
			} else {
				oDateExtremeStart.setValueState(sap.ui.core.ValueState.None);
			}

			if (dateExtremeEnd == null || dateExtremeEnd == "") {
				completeDates = false;
				oDateExtremeEnd.setValueState(sap.ui.core.ValueState.Error);
			} else {
				oDateExtremeEnd.setValueState(sap.ui.core.ValueState.None);
			}

			//Si hay alguna fecha incompleta paramos el proceso de la funcion
			if (!completeDates) return;

			//Verificamos que la fecha de fin extremo sea mayor que le fecha de incio extremo (en almenos 30 minutos)
			if (dateExtremeStart.getTime() + 1800000 < dateExtremeEnd.getTime()) {
				//Al guardar datos generales de la orden, verificamos si hay nuevos adjuntos
				that.setDataAttachment(0);
			} else {
				//La diferencia entre fechas no es la correcta
				MessageToast.show(Utils.geti18n(that, 'msgErrorExtremeDates'));
			}
		},

		/**
		 *  Funcion para recoger solamente los anexos del array que esten como items en el uploader
		 * (si no estan han sido borrados)
		 * NOTA: tenemos que hacer esto por el comportamiento estandar del component. La funcion fileDeleted
		 * no se dispara cuando el atributo instantUpload es false
		 **/
		setDataAttachment: function (ind) {
			//Recogemos los datos clonados
			var oDataOrder = oView.getModel("OrderDetail").getData();

			//Recogemos los items 
			var aItems = oView.byId("idUploadCreationOrder").getItems();

			if (ind < aItems.length && aItems.length !== 0) {
				//Verificamos si es un fichero subido o uno nuevo
				var sId = aItems[ind].getId();
				if (!sId.includes("orderdetail")) {
					//El fichero no esta subido, lo agregamos al array
					var reader = new FileReader();
					var oFileUploader = that.byId(aItems[ind].getFileUploader()).oFileUpload.files;
					if (oFileUploader.length > 0) {
						oFileUploader = oFileUploader[0];
					} else {
						oFileUploader = aItems[ind]._internalFileIdWithinDragDropArray
					}
					reader.readAsDataURL(oFileUploader);

					reader.onload = function (e) {
						var oNewAttchment = {
							Aufnr: oDataOrder.Aufnr,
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
						oDataOrder.OrdenToDatosAnexo.results.push(oNewAttchment);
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
				//Se han subido todos los fichero o no se ha subido ninguno continuamos con el guardado
				that.saveOrder("MO");
			}
		},

		/**
		 * Funcion para realizar el post a SAP con las modificaciones realizadas en la alerta
		 * @sMode: modo de modificación
		 **/
		saveOrder: function (sMode) {
			oBusy.open();
			//Recogemos datos de la orden
			var oDataOrder = oView.getModel("OrderDetail").getData();

			//Completamos con los datos del usuario actual
			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			// oDataOrder.PAutor = oDataUser.user;
			oDataOrder.PAutor = oDataUser.workspace[0];
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
			oDataOrder.PRol = oDataUser.jobfunction;
			oDataOrder.OrdenToTextoAmpliadoNoti = [];

			//Array vacio en Entidad de retorno para recoger los mensajes de SAP
			oDataOrder.ReturnSet = [];

			//En funcion del modo se enviaran unos datos a SAP u otros

			//FJGS segunda ejecución tras elegir el nuevo centro
			if (sMode !== "ENDPARTIAL2") {
				this.setDataMode(oDataOrder, sMode);
			}

			//FJGS si es endpartial, lo manejo por separado
			if (sMode === "ENDPARTIAL") {
				return;
			}

			if (sMode === "ENDPARTIAL2") {
				sMode = "ENDPARTIAL";
			}

			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
				if (oData.ReturnSet.results[0].Type === "S") {
					if (sMode !== 'MT&CM') {
						MessageBox.success(oData.ReturnSet.results[0].Message);
					} //, { // si es reserva y consumo solo muestro el resultado de consumo
					//onClose: function (oAction) { // comentado por Stef
					//Verificamos el modo
					switch (sMode) {
					case "MO":
						//Modificacion de datos generales
						oBusy.close();
						//Recargamos los datos del detalle por si SAP ha calculado campos y para recoger la informacion de los adjuntos
						that.cleanItemsNoUpload();
						//Recargamos los datos del aviso
						that.getOrderDetail(oDataOrder.POrden);
						break;
					case "OP":
						//Verificamos usuario por
						//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
						//if (oDataUser.user === that.byId("idCreationOpWork").getSelectedKey()) {
						if (oDataUser.workspace[0] === that.byId("idCreationOpWork").getSelectedKey() && !oDataOrder.StatSistCod.includes("I0001") &&
							oDataUser.jobfunction === "TM") {
							//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace	
							that.startOperation(oDataOrder.OrdenToOperacion[0]);
						} else {
							oBusy.close();
							//Recargamos los datos del detalle por si SAP ha calculado campos y para recoger la informacion de los adjuntos
							that.cleanItemsNoUpload();
							//Recargamos los datos del aviso
							that.getOrderDetail(oDataOrder.POrden);
							//Volvemos a pintar botonera 
							oView.byId("tbOperations").clearSelection();
							that.setOperationButtons(oView.byId("tbOperations").getSelectedIndices());
						}
						//Cerramos ventana de dialogo
						oOperationCreation.close();
						break;
					case "AS":
						oBusy.close();
						oOperationAssignDialog.close();
						//Recargamos los datos del detalle por si SAP ha calculado campos y para recoger la informacion de los adjuntos
						that.cleanItemsNoUpload();
						//Recargamos los datos del aviso
						that.getOrderDetail(oDataOrder.POrden);
						//Volvemos a pintar botonera 
						oView.byId("tbOperations").clearSelection();
						that.setOperationButtons(oView.byId("tbOperations").getSelectedIndices());
						break;
					case "PAUSE":
					case "ENDTOTAL":
						//Una vez realizada la notificacion en SAP la borramos de Hana
						oOperationFinishDialog.close();
						that.deleteNotifOrder();

						//FJGS caso TPM
						//envío el comentario de cierre
						/*if ( myTPMAlert !== null ){
							var fnCallback = function(){
								that.sendCardCloseComment(that.byId("idNotificationTxt").getValue());
							}
							that.sendCardCloseComment("-------------------X--------------------",fnCallback);
							
						}*/

						break;
					case "ENDPARTIAL":
						oOperationFinishDialog.close();
						//En funcion del modelo de la planta se realizará una accion u otra
						if (oDataUser.plantsModel === "A") {
							//No podemos usar "SaveOrder" porque es un flujo especial
							//that.createOperationEnd();
							that.notifOperationEnd();
						} else {
							that.asignOperationEnd();
						}
						break;
					case "CM":
						//Consumimos material
						oBusy.close();
						oSparePartsConsumeDialog.close();
						//Limpiamos seleccion de tablas y reestablecemos footer
						that.cleanReserveSelections();
						//Recargamos los datos del detalle por si SAP ha calculado campos y para recoger la informacion de los adjuntos
						that.cleanItemsNoUpload();
						//Recargamos los datos del aviso
						that.getOrderDetail(oDataOrder.POrden);
						that.reloadStockOrder(oDataOrder, false);
						break;
					case "AM":
						oBusy.close();
						oSparePartsConsumeDialog.close();
						//Limpiamos seleccion de tablas y reestablecemos footer
						that.cleanReserveSelections();
						//Recargamos los datos del detalle por si SAP ha calculado campos y para recoger la informacion de los adjuntos
						that.cleanItemsNoUpload();
						//Recargamos los datos del aviso
						that.getOrderDetail(oDataOrder.POrden);
						break;
					case "MT":
						//FJGS actualizo stock en hana
						//that.reloadStockOrder(oDataOrder,false); 
					case "MEWMAT":
						oBusy.close();
						oSparePartsConsumeDialog.close();
						//Limpiamos seleccion de tablas y reestablecemos footer
						that.closeMaterialDialog();
						//Recargamos los datos del aviso
						that.getOrderDetail(oDataOrder.POrden);
						break;
					case "MT&CM":
						//Modo "Especial" de reserva más "Consumir"
						oSparePartsConsumeDialog.close();
						//Limpiamos seleccion de tablas y reestablecemos footer
						that.closeMaterialDialog();

						//FJGS actualizo stock en hana
						//that.reloadStockOrder(oDataOrder,false); 

						//Preparamos la llamada para la consumir (en el return nos viene el numero de posicion y de reserva)
						oSelectedSparePart = oDataOrder.OrdenToMaterial[0];
						oSelectedSparePart.Rspos = oData.ReturnSet.results[0].MessageV4;
						oSelectedSparePart.Rsnum = oData.ReturnSet.results[0].MessageV3;
						//Consumimos el material
						that.saveOrder("CM");
						break;
					case "SOLI":
						oBusy.close();
						oSparePartsConsumeDialog.close();
						that.closeMaterialDialog();
						//Recargamos los datos del aviso
						that.getOrderDetail(oDataOrder.POrden);
						break;
					};
					//Establecemos en no edicion la vista
					oView.getModel("Mode").getData()["modeOrderData"] = "display";
					oView.getModel("Mode").refresh();
					that.blockFooter(true);
					//	}
					//});
				} else {
					oBusy.close();
					//ERROR AL MODIFICAR
					MessageBox.error(oData.ReturnSet.results[0].Message);
					//Segun especificacion funcional se borrará la de la tabla de notificaciones
					//de usuario la entrada independedientemente del resultado del post a SAP
					//NOTA: no tiene sentido actualizar el registro en HANA DB (preguntar a equipo funcional)
					/*if (sMode === "ENDTOTAL" || sMode === "ENDPARTIAL" || sMode === "PAUSE") {
						that.deleteNotifOrder();
						oOperationFinishDialog.close();
					}*/
					that.setDataClone();
				}
			};

			/*Funcion error de la llamada*/
			var fnError = function (error, response) {

				//Test reintento llamada
				that.saveOrder(sMode);
				return;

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
				//El equipo funcional requiere que se borren los trabajos iniciados del usuario aunque haya fallos de comunicacion
				//NOTA: Actualizamos los datos de la orden para que no haya inconsistencias en los datos mostrados
				/*if (sMode === "ENDTOTAL" || sMode === "ENDPARTIAL" || sMode === "PAUSE") {
					that.deleteNotifOrder();
					oOperationFinishDialog.close();
				}*/
				that.setDataClone();
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			if (oDataOrder.WorkingOrder) {
				delete oDataOrder.WorkingOrder
			}

			//Texto causa es obligatorio
			if (oDataOrder.OrdenToAvisoOrden.length > 0 && oDataOrder.OrdenToAvisoOrden[0].Urstx == "") {
				oDataOrder.OrdenToAvisoOrden[0].Urstx = "."
			}

			//FJGS caso TPM
			if (myTPMAlert !== null && sMode === "ENDTOTAL") { //FJGS opción de cierre si está tpm activo y es una tarjeta
				oDataOrder.OrdenToAvisoOrden[0].Urstx = this.byId("idResolutionAction").getSelectedKey();
				var stopTime = new Date();
				oDataOrder.OrdenToAvisoOrden[0].Ausbs = formatter.dateToDateSAP(stopTime);
				oDataOrder.OrdenToAvisoOrden[0].Auztb = formatter.timeToTimeSAP(stopTime);
			}
			
			//Corrección para que funcione el guardado de datos
			// oDataOrder.OrdenToPuntoMedida = oDataOrder.OrdenToPuntoMedida.__deferred;
			// oDataOrder.OrdenToDocMedida = oDataOrder.OrdenToDocMedida.__deferred;
			// oDataOrder.OrdenToDocMedidaUltimos = oDataOrder.OrdenToDocMedidaUltimos.__deferred;
			// var oPost = oDataOrder;
			// oPost.OrdenToPuntoMedida = oDataOrder.OrdenToPuntoMedida.__deferred;
			// oPost.OrdenToDocMedida = oDataOrder.OrdenToDocMedida.__deferred;
			// oPost.OrdenToDocMedidaUltimos = oDataOrder.OrdenToDocMedidaUltimos.__deferred;
			// SAPConnections.create(oModel, "/OrdenSet", oPost, fnSuccess, fnError);
			
			SAPConnections.create(oModel, "/OrdenSet", that.dataToSendSAP(oDataOrder), fnSuccess, fnError)
			// SAPConnections.create(oModel, "/OrdenSet", oDataOrder, fnSuccess, fnError);
		},
		
		dataToSendSAP:function(data){
			var info = data;
			delete info.OrdenToPuntoMedida;
			delete info.OrdenToDocMedida;
			delete info.OrdenToDocMedidaUltimos;
			return info;	
		},

		sendCardCloseComment: function (comment, fnCallback) {
			var oPost = oAlertTPM;
			var resultText = null;
			var typeResultText = true;
			//Recogemos los datos del Aviso
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			oPost.PAutor = oDataUser.workspace[0];
			oPost.PRol = oDataUser.jobfunction;
			oPost.PLangu = oDataUser.language;
			oPost.ReturnSet = [];
			oPost.PModo = "MO";
			oPost.AvisosToTextoAmpliado = [];
			oPost.AvisosToTextoAmpliado = Utils.formLongText(comment);
			for (var i = oPost.AvisosToTextoAmpliado.length - 1; i > -1; i--) {
				oPost.AvisosToTextoAmpliado[i].Objectid = "QMEL"
				oPost.AvisosToTextoAmpliado[i].Linekey = ""
				if (oPost.AvisosToTextoAmpliado[i].TextLine === "") {
					oPost.AvisosToTextoAmpliado.splice(i, 1);
				}
			}
			var fnSuccess = function (oData) {
				//OK
				fnCallback();
			}
			var fnError = function (oData) {
					//NOK
				}
				//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/AvisoSet", oPost, fnSuccess, fnError);
		},

		reloadStockOrder: function (oPost, increase) {
			var sWerks = oPost.Tplnr;
			if (sWerks.includes("-")) {
				sWerks = sWerks.split("-")[0];
			}
			var material = [];

			try {
				oPost.OrdenToMaterial.forEach(function (o) {

					var Labst = parseFloat(o.Bdmng);
					if (!increase) {
						Labst = -Labst;
					}
					material.push({
						Werks: sWerks,
						Lgort: o.Lgort,
						Matnr: o.Matnr,
						Labst: Labst
					});
				});
				//FJGS actualizo stock en hana
				HanaConnections.reloadStock({
					material: material
				});
			} catch (e) {
				console.log("No se aumenta ni disminuye el stock por el error:");
				console.log(e);
			}
		},

		/**
		 * La funcion verifica que el usuario logueado no tiene ninguna otra operacion activa y la asigna en este caso.
		 * Si el usuario tiene alguna operacion activa devuelve un "false" en el return
		 * return: 
		 *		-"true" asignacion positiva realizada
		 *		-"false" asignacion no es posible por otra activa
		 * 
		 **/
		startOperation: function (oOperation) {
			//FJGS Antes de lanzar comprobamo que esté cerrada
			that.getOperationOpen(oView.getModel("OrderDetail").getData().Aufnr, oOperation.Vornr, function () {
				//Recogemos modelo de notificaciones orden activas
				var oDataOrderNotif = oView.getModel("OrderNotif").getData();
				var arrResult = oDataOrderNotif.filter(element => {
					//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
					// return element.ARBID === oDataUser.user
					return element.ARBID === oDataUser.workspace[0]
						//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
				});
				if (arrResult.length > 0) {
					//Recargamos los datos del aviso
					var oDataOrder = oView.getModel("OrderDetail").getData();
					that.getOrderDetail(oDataOrder.POrden);
					//El usuario ya tiene una entrada
					return false;
				} else {
					//El usuario no tiene entrada en la tabla de notificaciones orden, la creamos
					var oDataOrder = oView.getModel("OrderDetail").getData();
					//Formamos el objeto para crear el entrada en la tabla
					var oNewNotif = {
						AUFNR: oDataOrder.Aufnr,
						VORNR: oOperation.Vornr,
						ARBID: oDataUser.workspace[0], //MOD FGP 05.10.2020: sustituimos el user id por el workspace //oDataUser.user,
						ARBID_DESC: oDataUser.workspacename[0], //MOD FGP 05.10.2020: sustituimos el user id por el workspace //oDataUser.name,
						START_DATE: new Date(),
						END_DATE: null,
						WORK_SHIFT: oDataUser.workshift,
						NOTIF_TEXT: "",
						NOTIF_END: "",
						OP_DESCRIPTION: oOperation.Ltxa1
					};

					var fnSuccess = function (oData) {
						oBusy.close();
						MessageBox.success(Utils.geti18n(that, "successAsignedOperation"), {
							onClose: function (oAction) {
								//INI MOD FGP 05.10.2020: Registro de inicio de trabajo en SAP (transparente para el usuario)
								that.startOperationSAP(oOperation);

								// oBusy.close();
								// //Recargamos los datos del detalle por si SAP ha calculado campos y para recoger la informacion de los adjuntos
								// that.cleanItemsNoUpload();
								// //Recargamos los datos del aviso
								// that.getOrderDetail(oDataOrder.POrden);
								// that.blockFooter(true);
								// //Volvemos a pintar botonera 
								// oView.byId("tbOperations").clearSelection();
								// that.setOperationButtons(oView.byId("tbOperations").getSelectedIndices());
								//FIN MOD FGP 05.10.2020: Registro de inicio de trabajo en SAP (transparente para el usuario)
							}
						});
					};

					var fnError = function (error) {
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

					HanaConnections.createHana("/OrderNotification", oNewNotif, fnSuccess, fnError);
				}

			});

		},
		//INI MOD FGP 05.10.2020: Registro de inicio de trabajo en SAP (transparente para el usuario)
		/**
		 * Funcion para notificar el inicio de trabajo en SAP. Esta accion es transparente para el 
		 * proceso ya que solo sirve para ayudar a los procesos SAP informativamanete
		 **/
		startOperationSAP: function (oOperation) {
			//Recogemos datos de la orden
			var oDataOrder = oView.getModel("OrderDetail").getData();
			//Completamos con los datos del usuario actual
			oDataOrder.PAutor = oDataUser.workspace[0];
			oDataOrder.PRol = oDataUser.jobfunction;

			//Array vacio en Entidad de retorno para recoger los mensajes de SAP
			oDataOrder.ReturnSet = [];

			//Modo incio trabajo
			oDataOrder.PModo = "IT";
			//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
			oDataOrder.OrdenToMaterial = [];
			oDataOrder.OrdenToNotificacion = [];
			oDataOrder.OrdenToTextoAmpliado = [];
			oDataOrder.OrdenToTextoAmpliadoNoti = [];
			//Formamos datos de operacion
			var oNewOperation = {
				Arbid: oOperation.Arbid, //oDataUser.workspace[0],  FJGS
				Aufnr: oDataOrder.Aufnr,
				CrKtext: oOperation.CrKtext,
				Ltxa1: oOperation.Ltxa1,
				Spras: oOperation.Spras,
				StatSistCod: oOperation.StatSistCod,
				StatSistTxt04: oOperation.StatSistTxt04,
				StatSistTxt30: oOperation.StatSistTxt30,
				Vornr: oOperation.Vornr
			}

			//Agreagamos solo la operacion
			oDataOrder.OrdenToOperacion = [(oNewOperation)];

			/*Funcion success/error de la llamada
			 * NOTA: independientemente del proceso de sap continuamos con el proceso
			 */
			var fnEnd = function (oData) {
				oBusy.close();
				//Recargamos los datos del detalle por si SAP ha calculado campos y para recoger la informacion de los adjuntos
				that.cleanItemsNoUpload();
				//Recargamos los datos del aviso
				that.getOrderDetail(oDataOrder.POrden);
				that.blockFooter(true);
				//Volvemos a pintar botonera 
				oView.byId("tbOperations").clearSelection();
				that.setOperationButtons(oView.byId("tbOperations").getSelectedIndices());
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/OrdenSet", oDataOrder, fnEnd, fnEnd);

		},
		//FIN MOD FGP 05.10.2020: Registro de inicio de trabajo en SAP (transparente para el usuario)

		/**
		 * Funcion para borrar de la tabla de hana la entrada que se corresponde con la operacion en la 
		 * que el usuario inició el trabajo
		 **/
		deleteNotifOrder: function () {
			//Recogemos modelo de notificaciones orden activas
			var oDataOrderNotif = oView.getModel("OrderNotif").getData();
			var arrResult = oDataOrderNotif.filter(element => {
				//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
				//return element.ARBID === oDataUser.user
				return element.ARBID === oDataUser.workspace[0]
					//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
			});

			//Formamos la clave para el borrado del registro a partir del elemento filtrado  + "' +,ARBID='" + oDataNotif.ARBID + "')";
			// var sUrl = "/OrderNotification(AUFNR='" + arrResult[0].AUFNR + "',VORNR='" + arrResult[0].VORNR + "')";
			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			var sUrl = "/OrderNotification(AUFNR='" + arrResult[0].AUFNR + "',VORNR='" + arrResult[0].VORNR + "',ARBID='" + oDataUser.workspace[
					0] +
				"')";
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace

			//Funcion success del borrado
			var fnSuccess = function (oData) {

				//Recargamos los datos de la página
				oBusy.close();
				oOperationAssignDialog.close();
				//Recargamos los datos del detalle por si SAP ha calculado campos y para recoger la informacion de los adjuntos
				that.cleanItemsNoUpload();
				//Recargamos los datos del aviso
				that.getOrderDetail(oView.getModel("OrderDetail").getData().POrden);
				//Volvemos a pintar botonera 
				oView.byId("tbOperations").clearSelection();
				that.setOperationButtons(oView.byId("tbOperations").getSelectedIndices());
			};

			//Funcion error del borrado
			var fnError = function (error) {

				//Test reintento cierre notificacion HANA pasado medio segundo
				window.setTimeout(that.deleteNotifOrder, 500);
				return;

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

			HanaConnections.deleteHana(sUrl, fnSuccess, fnError);
		},

		/**
		 * Funcion para formar el post según el modo en que ejecutaremos la funcionde backedn
		 * @oDataOrder: objeto con datos de la orden que se enviaran a SAP
		 * @sMode: modo de ejecucion del post (coincide con el p_modo de la RFC salvo en las notificaciones)
		 **/
		setDataMode: function (oDataOrder, sMode) {
			switch (sMode) {
			case "MO":
				//Modo de actualizacion de la orden
				oDataOrder.PModo = sMode;
				//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
				oDataOrder.OrdenToMaterial = [];
				oDataOrder.OrdenToOperacion = [];
				oDataOrder.OrdenToNotificacion = [];
				//Modificacion de los datos generales:
				//Formamos textos largos
				oDataOrder.OrdenToTextoAmpliado = Utils.formLongText(this.byId("idLongText").getValue());
				//Formamos fechas de inicio extremo y final extremo a partir de los componentes DateTimePicker de la vista
				var dateExtremeStart = oView.byId("dateExtremeStart").getDateValue();
				oDataOrder.Gstrp = formatter.dateToDateSAP(dateExtremeStart);
				oDataOrder.Gsuzp = formatter.timeToTimeSAP(dateExtremeStart);
				var dateExtremeEnd = oView.byId("dateExtremeEnd").getDateValue();
				oDataOrder.Gltrp = formatter.dateToDateSAP(dateExtremeEnd);
				oDataOrder.Gluzp = formatter.timeToTimeSAP(dateExtremeEnd);
				break;
			case "OP":
				//Modo agregar operacion
				oDataOrder.PModo = sMode;
				//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
				oDataOrder.OrdenToMaterial = [];
				oDataOrder.OrdenToNotificacion = [];
				oDataOrder.OrdenToTextoAmpliado = [];
				//Formamos nueva operacion
				var oNewOperation = this.getNewOperation(oDataOrder);
				//Agreagamos solo las "nuevas" operaciones
				oDataOrder.OrdenToOperacion = [(oNewOperation)];
				break;
			case "AS":
				//Modo agregar operacion
				oDataOrder.PModo = sMode;
				//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
				oDataOrder.OrdenToMaterial = [];
				oDataOrder.OrdenToNotificacion = [];
				oDataOrder.OrdenToTextoAmpliado = [];
				//Asignamos puesto de trabajo a la operacion
				var nIndex = oView.byId("tbOperations").getSelectedIndices()[0];
				var oOperation = oView.getModel("OrderDetail").getData().OrdenToOperacion.results[nIndex];
				oOperation.Arbid = this.byId("idAssignOpWork").getSelectedKey();
				//Borramos atributo status para que no de error en el post
				delete(oOperation.Status);
				oDataOrder.OrdenToOperacion = [oOperation];
				break;
			case "ENDPARTIAL":
			case "PAUSE":
				//NOTA: caso especial, normalmente usamos el p_modo "existente" contemplado en abap este caso es excepcional
				//En funcion del modelo de la planta y de el modo realizamos unas acciones u otras
				if (oDataUser.plantsModel === "A" && sMode === "ENDPARTIAL") {
					/*FINALIZACION CON TRABAJOS PENDIENTES EN MODELO DE PLANTA A*/
					//Antes de notificar creamos la nueva operacion, asi se evita que el backend realice el cierre tecnico en caso de 
					//tener una sola operación
					//Array vacio en Entidad de retorno para recoger los mensajes de SAP
					oDataOrder.ReturnSet = [];

					//Modo agregar operacion
					oDataOrder.PModo = "OP";

					//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
					oDataOrder.OrdenToMaterial = [];
					oDataOrder.OrdenToNotificacion = [];
					oDataOrder.OrdenToTextoAmpliado = [];

					//Calculamos el numero de operacion a partir de los datos del modelo clonado
					var oDataClone = $.extend(true, {}, oCloneModel.getData());
					//Calculamos el nuevo numero de operacion
					var aCurrentOperation = oDataClone.OrdenToOperacion.results;
					if (aCurrentOperation.length > 0) {
						for (var i in aCurrentOperation) {
							var sNewVornr = aCurrentOperation[i].Vornr;
						}
						//Se transforma a numero y se agregan los ceros a la izquierda
						var nNewVornr = parseInt(sNewVornr) + 10;
						sNewVornr = formatter.addZeros(nNewVornr.toString(), 3)
					}

					//FJGS recogo todos los posibles genericos
					//Recogemos el puesto de trabajo generico
					var oDataWorkcenter = oView.getModel("Workcenter").getData();
					var aWorkcenters = [];
					var userWorkSpace = [];
					for (var i in oDataWorkcenter) {
						if (oDataUser.workspacegroup.includes(oDataWorkcenter[i].GROUP) && ((oDataCurrentUser.plant === "FB16" && oDataWorkcenter[i].ARBPL
								.includes("IBMANT")) || (oDataCurrentUser.plant === "FD01" && oDataWorkcenter[i].ARBPL.includes("IDO")) || (oDataCurrentUser.plant ===
								"FB02" && oDataWorkcenter[i].ARBPL.includes("IB02MANT")) || (oDataCurrentUser.plant === "FB07" && oDataWorkcenter[i].ARBPL.includes(
								"IBMANTEN")) || (oDataCurrentUser.plant === "FB11" && oDataWorkcenter[i].ARBPL.includes("EBMANTEN")) || (oDataCurrentUser.plant ===
								"FB11" && oDataWorkcenter[i].ARBPL.includes("IBMANTEN")) || (oDataCurrentUser.plant === "FC03" && oDataWorkcenter[i].ARBPL.includes(
								"ICDA")) || (oDataCurrentUser.plant === "FA05" && oDataWorkcenter[i].ARBPL.includes("IAJUST")) || (oDataCurrentUser.plant ===
								"FA07" && oDataWorkcenter[i].ARBPL.includes("IACOCH")) || (oDataCurrentUser.plant === "FB03" && oDataWorkcenter[i].ARBPL.includes(
								"IBADMON")) || (oDataCurrentUser.plant === "FB03" && oDataWorkcenter[i].ARBPL.includes("IBMANELE")) || (oDataCurrentUser.plant ===
								"FB03" && oDataWorkcenter[i].ARBPL.includes("IBMANMEC")) || (oDataCurrentUser.plant === "FB03" && oDataWorkcenter[i].ARBPL.includes(
								"IBPREVEN ")) || (oDataCurrentUser.plant === "FB04" && oDataWorkcenter[i].ARBPL.includes("IBMANTEN")) || (oDataCurrentUser.plant ===
								"FB04" && oDataWorkcenter[i].ARBPL.includes("IBPREVEN")) || (oDataCurrentUser.plant === "FB12" && oDataWorkcenter[i].ARBPL.includes(
								"IBADMON")) || (oDataCurrentUser.plant === "FB12" && oDataWorkcenter[i].ARBPL.includes("IBENVASA")) || (oDataCurrentUser.plant ===
								"FB12" && oDataWorkcenter[i].ARBPL.includes("IBFABRIC")) || (oDataCurrentUser.plant === "FB12" && oDataWorkcenter[i].ARBPL.includes(
								"IBINSTAL")) || (oDataCurrentUser.plant === "FC04" && oDataWorkcenter[i].ARBPL.includes("ICAM")) || (oDataCurrentUser.plant ===
								"FC01" && oDataWorkcenter[i].ARBPL.includes("ICIMALGN")) || (oDataCurrentUser.plant === "FC02" && oDataWorkcenter[i].ARBPL.includes(
								"ICCOALGN")) || (oDataCurrentUser.plant === "FC05" && oDataWorkcenter[i].ARBPL.includes("ICCHALGN"))))
							aWorkcenters.push(oDataWorkcenter[i]);
						if (oDataWorkcenter[i].ARBPL === oDataUser.workspace[0])
							userWorkSpace.push(oDataWorkcenter[i]);
					}
					if (aWorkcenters.length < 1) {
						aWorkcenters = userWorkSpace;
					}
					//TODO muestro selección de genericos y despues hago  -  oDataOrder.OrdenToOperacion = [(oOperation)];
					myoDataOrder = oDataOrder;
					myoOperation = {
						Arbid: "",
						Aufnr: oDataOrder.Aufnr,
						CrKtext: "",
						Ltxa1: that._operationToAsignEnd.Ltxa1,
						Spras: "",
						StatSistCod: "",
						StatSistTxt04: "",
						StatSistTxt30: "",
						Vornr: sNewVornr
					};
					var oSelectWorkcenterDialog = this.byId("SelectWorkcenterDialog");
					var modelWorkCenters = new JSONModel(aWorkcenters);
					oSelectWorkcenterDialog.setModel(modelWorkCenters, "workcenterList");
					oSelectWorkcenterDialog.open();
					/*Fragment.load({
						name: "CFG.AssetsManagement.view.fragments.SelectWorkcenter",
						controller: that
					}).then(function (oDialog){
						that._oDialog = oDialog;
						var modelWorkCenters = new JSONModel(aWorkcenters);
						that._oDialog.setModel(modelWorkCenters,"workcenterList");
						// that.getView().addDependent(that._oDialog);
						that._oDialog.open();
					}.bind(that));*/

					/*//Formamos nueva operacion
					var oNewOperation = {
						Arbid: sArbid,
						Aufnr: oDataOrder.Aufnr,
						CrKtext: "",
						Ltxa1: that._operationToAsignEnd.Ltxa1,
						Spras: "",
						StatSistCod: "",
						StatSistTxt04: "",
						StatSistTxt30: "",
						Vornr: sNewVornr
					};
					//Agreagamos solo las "nuevas" operaciones
					oDataOrder.OrdenToOperacion = [(oNewOperation)];*/
				} else {
					/*FINALIZACION CON TRABAJOS PENDIENTES EN MODELO DE PLANTA B Y PAUSAR OPERACIONES*/
					//Realizamos la notificación de manera "normal"
					//Ya que hay distintas funcionalidades sobre el mismo p_modo NT (notificaciones)
					oDataOrder.PModo = "NT";
					//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
					oDataOrder.OrdenToMaterial = [];
					oDataOrder.OrdenToNotificacion = [];
					// INI MOD FGP 30.09.2020: Textos ampliados de notificaciones
					//oDataOrder.OrdenToTextoAmpliado = [];
					// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones
					oDataOrder.OrdenToDatosAnexo = [];
					//Generamos la notificación
					var oNewNotif = this.getNewNotif(oDataOrder);
					// INI MOD FGP 30.09.2020: Textos ampliados de notificaciones
					oDataOrder.OrdenToTextoAmpliado = Utils.formLongText(oNewNotif.Ltxa1);
					oNewNotif.Ltxa1 = "";
					// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones
					oDataOrder.OrdenToNotificacion.push(oNewNotif);
					//Mandamos la operacion seleccionada (por decisiones funcionales)
					var nIndex = oView.byId("tbOperations").getSelectedIndices()[0];
					var oOperation = oView.getModel("OrderDetail").getData().OrdenToOperacion.results[nIndex];
					delete oOperation.Status;
					//Recogemos el puesto de trabajo generico
					if (sMode === "ENDPARTIAL") {
						var oDataWorkcenter = oView.getModel("Workcenter").getData();
						//FJGS recogo todos los posibles genericos
						var aWorkcenters = [];
						var userWorkSpace = [];
						for (var i in oDataWorkcenter) {
							if (oDataUser.workspacegroup.includes(oDataWorkcenter[i].GROUP) && ((oDataCurrentUser.plant === "FB16" && oDataWorkcenter[i].ARBPL
									.includes("IBMANT")) || (oDataCurrentUser.plant === "FD01" && oDataWorkcenter[i].ARBPL.includes("IDO")) || (oDataCurrentUser
									.plant === "FB02" && oDataWorkcenter[i].ARBPL.includes("IB02MANT")) || (oDataCurrentUser.plant === "FB07" && oDataWorkcenter[
									i].ARBPL.includes("IBMANTEN")) || (oDataCurrentUser.plant === "FB11" && oDataWorkcenter[i].ARBPL.includes("EBMANTEN")) || (
									oDataCurrentUser.plant === "FB11" && oDataWorkcenter[i].ARBPL.includes("IBMANTEN")) || (oDataCurrentUser.plant === "FC03" &&
									oDataWorkcenter[i].ARBPL.includes("ICDA")) || (oDataCurrentUser.plant === "FA05" && oDataWorkcenter[i].ARBPL.includes(
									"IAJUST")) || (oDataCurrentUser.plant === "FA07" && oDataWorkcenter[i].ARBPL.includes("IACOCH")) || (oDataCurrentUser.plant ===
									"FB03" && oDataWorkcenter[i].ARBPL.includes("IBADMON")) || (oDataCurrentUser.plant === "FB03" && oDataWorkcenter[i].ARBPL.includes(
									"IBMANELE")) || (oDataCurrentUser.plant === "FB03" && oDataWorkcenter[i].ARBPL.includes("IBMANMEC")) || (oDataCurrentUser.plant ===
									"FB03" && oDataWorkcenter[i].ARBPL.includes("IBPREVEN ")) || (oDataCurrentUser.plant === "FB04" && oDataWorkcenter[i].ARBPL.includes(
									"IBMANTEN")) || (oDataCurrentUser.plant === "FB04" && oDataWorkcenter[i].ARBPL.includes("IBPREVEN")) || (oDataCurrentUser.plant ===
									"FB12" && oDataWorkcenter[i].ARBPL.includes("IBADMON")) || (oDataCurrentUser.plant === "FB12" && oDataWorkcenter[i].ARBPL.includes(
									"IBENVASA")) || (oDataCurrentUser.plant === "FB12" && oDataWorkcenter[i].ARBPL.includes("IBFABRIC")) || (oDataCurrentUser.plant ===
									"FB12" && oDataWorkcenter[i].ARBPL.includes("IBINSTAL")) || (oDataCurrentUser.plant === "FC04" && oDataWorkcenter[i].ARBPL.includes(
									"ICAM")) || (oDataCurrentUser.plant === "FC01" && oDataWorkcenter[i].ARBPL.includes("ICIMALGN")) || (oDataCurrentUser.plant ===
									"FC02" && oDataWorkcenter[i].ARBPL.includes("ICCOALGN")) || (oDataCurrentUser.plant === "FC05" && oDataWorkcenter[i].ARBPL.includes(
									"ICCHALGN"))))
								aWorkcenters.push(oDataWorkcenter[i]); //oOperation.Arbid = oDataWorkcenter[i].ARBPL;
							if (oDataWorkcenter[i].ARBPL === oDataUser.workspace[0])
								userWorkSpace.push(oDataWorkcenter[i]);
						}
						//TODO muestro selección de genericos y despues hago  -  oDataOrder.OrdenToOperacion = [(oOperation)];
						if (aWorkcenters.length < 1) {
							aWorkcenters = userWorkSpace;
						}
						myoDataOrder = oDataOrder;
						myoOperation = oOperation;
						var oSelectWorkcenterDialog = this.byId("SelectWorkcenterDialog");
						var modelWorkCenters = new JSONModel(aWorkcenters);
						oSelectWorkcenterDialog.setModel(modelWorkCenters, "workcenterList");
						oSelectWorkcenterDialog.open();
						/*Fragment.load({
							name: "CFG.AssetsManagement.view.fragments.SelectWorkcenter",
							controller: that
						}).then(function (oDialog){
							that._oDialog = oDialog;
							var modelWorkCenters = new JSONModel(aWorkcenters);
							that._oDialog.setModel(modelWorkCenters,"workcenterList");
							// that.getView().addDependent(that._oDialog);
							that._oDialog.open();
						}.bind(that));*/

					} else {
						oDataOrder.OrdenToOperacion = [(oOperation)];
					}

				}
				break;
			case "ENDTOTAL":
				//NOTA: caso especial, normalmente usamos el p_modo "existentente" contemplado en abap este caso es excepcional
				//Ya que hay distintas funcionalidades sobre el mismo p_modo NT (notificaciones)
				oDataOrder.PModo = "NT";
				//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
				oDataOrder.OrdenToMaterial = [];
				oDataOrder.OrdenToNotificacion = [];
				// INI MOD FGP 30.09.2020: Textos ampliados de notificaciones
				//oDataOrder.OrdenToTextoAmpliado = [];
				// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones
				oDataOrder.OrdenToDatosAnexo = [];
				//Generamos la notificación
				var oNewNotif = this.getNewNotif(oDataOrder);
				// INI MOD FGP 30.09.2020: Textos ampliados de notificaciones
				oDataOrder.OrdenToTextoAmpliado = Utils.formLongText(oNewNotif.Ltxa1);
				oNewNotif.Ltxa1 = "";
				// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones
				oDataOrder.OrdenToNotificacion.push(oNewNotif);
				//Mandamos la operacion seleccionada (por decisiones funcionales)
				var nIndex = oView.byId("tbOperations").getSelectedIndices()[0];
				var oOperation = oView.getModel("OrderDetail").getData().OrdenToOperacion.results[nIndex];
				delete oOperation.Status;
				oDataOrder.OrdenToOperacion = [(oOperation)];
				//Setamos los datos del modelo de AvisoOrden
				this.setNewAlertOrder(oDataOrder);
				break;
			case "CM":
				//Modo de actualizacion de la orden
				oDataOrder.PModo = sMode;
				//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
				oDataOrder.OrdenToNotificacion = [];
				oDataOrder.OrdenToTextoAmpliado = [];
				oDataOrder.OrdenToDatosAnexo = [];
				oDataOrder.OrdenToOperacion = [];
				//Formamos fila a partir del material seleccionado (OJO DESDE VARIABLE GLOBAL!!)
				var oMaterial = oSelectedSparePart;
				var sCant = formatter.formatCantSAP(oView.byId("idConsumeQuantity").getValue());
				oMaterial.Enmng = sCant;
				oDataOrder.OrdenToMaterial = [];
				oDataOrder.OrdenToMaterial.push(oMaterial);
				break;
			case "AM":
				//Modo de actualizacion de la orden
				oDataOrder.PModo = sMode;
				//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
				oDataOrder.OrdenToNotificacion = [];
				oDataOrder.OrdenToTextoAmpliado = [];
				oDataOrder.OrdenToDatosAnexo = [];
				oDataOrder.OrdenToOperacion = [];
				//Formamos fila a partir del material seleccionado (OJO DESDE VARIABLE GLOBAL!!)
				var oMaterial = oSelectedSparePart;
				oDataOrder.OrdenToMaterial = [];
				oDataOrder.OrdenToMaterial.push(oMaterial);
				break;
			case "MT":
			case "SOLI":
			case "MT&CM":
				//Modo actualizacion de la orden
				oDataOrder.PModo = "MT";
				//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
				oDataOrder.OrdenToNotificacion = [];
				oDataOrder.OrdenToTextoAmpliado = [];
				oDataOrder.OrdenToDatosAnexo = [];
				oDataOrder.OrdenToOperacion = [];
				//Formamos fila a partir del material seleccionado (OJO DESDE VARIABLE GLOBAL!!)
				var oMaterial = this.getMaterialReserve(oSelectedSparePart, sMode);
				oDataOrder.OrdenToMaterial = [];
				oDataOrder.OrdenToMaterial.push(oMaterial);
				break;
			case "MEWMAT":
				//NOTA: caso especial, normalmente usamos el p_modo "existentente" contemplado en abap este caso es excepcional
				//Ya que hay distintas funcionalidades sobre el mismo p_modo MT
				oDataOrder.PModo = "MT";
				oDataOrder.OrdenToNotificacion = [];
				oDataOrder.OrdenToTextoAmpliado = [];
				oDataOrder.OrdenToDatosAnexo = aAttachmentPostSolped;
				oDataOrder.OrdenToOperacion = [];
				//Formamos fila a partir del material seleccionado (OJO DESDE VARIABLE GLOBAL!!)
				var oMaterial = oView.getModel("NewMaterial").getData();
				oMaterial.Bdmng = formatter.formatCantSAP(oMaterial.Bdmng);
				//Nota: en caso de que el usario no haya introducido precio, le asignamos automaticamente el valor 1
				oMaterial.Gpreis = oMaterial.Gpreis === "" ? "1.000" : formatter.formatCantSAP(oMaterial.Gpreis);
				oDataOrder.OrdenToMaterial = [];
				oDataOrder.OrdenToMaterial.push(oMaterial);
			};
		},

		onDialogWorkcenterClose: function (oEvent) {
			var oDataOrder = myoDataOrder;
			var oOperation = myoOperation;
			var aContexts = oEvent.getParameter("selectedContexts");
			if (aContexts && aContexts.length) {
				var workcenter = aContexts.map(function (oContext) {
					return oContext.getObject();
				})[0];
				oOperation.Arbid = workcenter.ARBPL;
				myArbid = workcenter.ARBPL;
				oDataOrder.OrdenToOperacion = [(oOperation)];
				that.saveOrder("ENDPARTIAL2");
			} else {
				oOperation.Arbid = oEvent.getSource().getModel("workcenterList").getData()[0].ARBPL;
				oDataOrder.OrdenToOperacion = [(oOperation)];
				that.saveOrder("ENDPARTIAL2");
			}
			oEvent.getSource().getBinding("items").filter([]);
		},
		onSearch: function (oEvent) {
			var sValue = oEvent.getParameter("value");
			var oFilter = new Filter("ARBPL", FilterOperator.Contains, sValue);
			var oBinding = oEvent.getParameter("itemsBinding");
			oBinding.filter([oFilter]);
		},
		/**
		 * Funcion para recoger los datos de la entidad AvisosOrden, en caso de que sea neceasio
		 **/
		setNewAlertOrder: function (oDataOrder) {
			//Los datos de "adicionales" son para los tipos de orden PM02 o PM10
			if (oDataOrder.Auart === "PM02" || oDataOrder.Auart === "PM10") {
				//Formamos el objeto para la entidad AvisOrden admitido en el post
				var oAlertOrder = oView.getModel("AvisoOrden").getData();
				//Verificamos el aviso asociado a la orden y para los tipo R1 le damos formato a la fecha
				if (oDataOrder.Qmart === "R1") {
					oAlertOrder.Ausbs = formatter.dateToDateSAP(oAlertOrder.Ausbs);
					oAlertOrder.Auztb = formatter.timeToTimeSAP(oAlertOrder.Auztb);
				}
				oDataOrder.OrdenToAvisoOrden = [oAlertOrder];
			} else {
				//Para el resto de tipos de ordenes no es necesario informar esta entidad
				oDataOrder.OrdenToAvisoOrden = [];
			}
		},

		/**
		 * Funcion para crear una operacion cuando se ha finalizado una operacion con trabajos pendientes para el modelo A de planta
		 **/
		createOperationEnd: function () {
			//Recogemos datos de la orden
			var oDataOrder = oView.getModel("OrderDetail").getData();

			//Completamos con los datos del usuario actual
			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			//oDataOrder.PAutor = oDataUser.user;
			oDataOrder.PAutor = oDataUser.workspace[0];
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
			oDataOrder.PRol = oDataUser.jobfunction;

			//Array vacio en Entidad de retorno para recoger los mensajes de SAP
			oDataOrder.ReturnSet = [];

			//Modo agregar operacion
			oDataOrder.PModo = "OP";

			//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
			oDataOrder.OrdenToMaterial = [];
			oDataOrder.OrdenToNotificacion = [];
			oDataOrder.OrdenToTextoAmpliado = [];

			//Recogemos el puesto de trabajo generico
			var oDataWorkcenter = oView.getModel("Workcenter").getData();
			for (var i in oDataWorkcenter) {
				if (oDataWorkcenter[i].GROUP = ((oDataCurrentUser.plant === "FB16" && oDataWorkcenter[i].ARBPL.includes("IBMANT")) || (
						oDataCurrentUser.plant === "FD01" && oDataWorkcenter[i].ARBPL.includes("IDO")) || (oDataCurrentUser.plant === "FB07" &&
						oDataWorkcenter[i].ARBPL.includes("IBMANTEN")) || (oDataCurrentUser.plant === "FB11" && oDataWorkcenter[i].ARBPL.includes(
						"EBMANTEN")) || (oDataCurrentUser.plant === "FA05" && oDataWorkcenter[i].ARBPL.includes("IAJUST")) || (oDataCurrentUser.plant ===
						"FA07" && oDataWorkcenter[i].ARBPL.includes("IACOCH")) || (oDataCurrentUser.plant === "FB03" && oDataWorkcenter[i].ARBPL.includes(
						"IBADMON")) || (oDataCurrentUser.plant === "FB03" && oDataWorkcenter[i].ARBPL.includes("IBMANELE")) || (oDataCurrentUser.plant ===
						"FB03" && oDataWorkcenter[i].ARBPL.includes("IBMANMEC")) || (oDataCurrentUser.plant === "FB03" && oDataWorkcenter[i].ARBPL.includes(
						"IBPREVEN ")) || (oDataCurrentUser.plant === "FB04" && oDataWorkcenter[i].ARBPL.includes("IBMANTEN")) || (oDataCurrentUser.plant ===
						"FB04" && oDataWorkcenter[i].ARBPL.includes("IBPREVEN")) || (oDataCurrentUser.plant === "FB12" && oDataWorkcenter[i].ARBPL.includes(
						"IBADMON")) || (oDataCurrentUser.plant === "FB12" && oDataWorkcenter[i].ARBPL.includes("IBENVASA")) || (oDataCurrentUser.plant ===
						"FB12" && oDataWorkcenter[i].ARBPL.includes("IBFABRIC")) || (oDataCurrentUser.plant === "FB12" && oDataWorkcenter[i].ARBPL.includes(
						"IBINSTAL")) || (oDataCurrentUser.plant === "FB11" && oDataWorkcenter[i].ARBPL.includes("IBMANTEN")) || (oDataCurrentUser.plant ===
						"FC01" && oDataWorkcenter[i].ARBPL.includes("ICIMALGN")) || (oDataCurrentUser.plant === "FC02" && oDataWorkcenter[i].ARBPL.includes(
						"ICCOALGN")) || (oDataCurrentUser.plant === "FC05" && oDataWorkcenter[i].ARBPL.includes("ICCHALGN"))))
					var sArbid = oDataWorkcenter[i].ARBPL;
			}

			//Calculamos el numero de operacion a partir de los datos del modelo clonado
			var oDataClone = $.extend(true, {}, oCloneModel.getData());
			//Calculamos el nuevo numero de operacion
			var aCurrentOperation = oDataClone.OrdenToOperacion.results;
			if (aCurrentOperation.length > 0) {
				for (var i in aCurrentOperation) {
					var sNewVornr = aCurrentOperation[i].Vornr;
				}
				//Se transforma a numero y se agregan los ceros a la izquierda
				var nNewVornr = parseInt(sNewVornr) + 10;
				sNewVornr = formatter.addZeros(nNewVornr.toString(), 3)
			}

			//Formamos nueva operacion
			var oNewOperation = {
				Arbid: sArbid,
				Aufnr: oDataOrder.Aufnr,
				CrKtext: "",
				Ltxa1: that._operationToAsignEnd.Ltxa1,
				Spras: "",
				StatSistCod: "",
				StatSistTxt04: "",
				StatSistTxt30: "",
				Vornr: sNewVornr
			};
			//Agreagamos solo las "nuevas" operaciones
			oDataOrder.OrdenToOperacion = [(oNewOperation)];

			var fnSuccess = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
				if (oData.ReturnSet.results[0].Type === "S") {
					//Una vez realizada la notificacion en SAP la borramos de Hana
					oOperationFinishDialog.close();
					that.deleteNotifOrder();
				} else {
					oBusy.close();
					//ERROR AL MODIFICAR
					MessageBox.error(oData.ReturnSet.results[0].Message);
					that.setDataClone();
					//Borramos la notificacion
					that.deleteNotifOrder();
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
			SAPConnections.create(oModel, "/OrdenSet", oDataOrder, fnSuccess, fnError);
		},

		notifOperationEnd: function () {
			//Recogemos datos de la orden
			var oDataOrder = oView.getModel("OrderDetail").getData();

			//Completamos con los datos del usuario actual
			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			//oDataOrder.PAutor = oDataUser.user;
			oDataOrder.PAutor = oDataUser.workspace[0];
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
			oDataOrder.PRol = oDataUser.jobfunction;

			//Array vacio en Entidad de retorno para recoger los mensajes de SAP
			oDataOrder.ReturnSet = [];

			//Modo notificar operacion
			oDataOrder.PModo = "NT";

			//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
			oDataOrder.OrdenToMaterial = [];
			oDataOrder.OrdenToNotificacion = [];
			// INI MOD FGP 30.09.2020: Textos ampliados de notificaciones
			//oDataOrder.OrdenToTextoAmpliado = [];
			// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones
			oDataOrder.OrdenToDatosAnexo = [];

			/*Generamos la notificación*/
			var oOperation = that._operationToAsignEnd;
			var oNewNotif = oView.getModel("NotifOper").getData();

			//Recogemos del modelo de notificaciones de ordenes el registro a actualizar
			var oModelOrderNotif = oView.getModel("OrderNotif");
			var oDataOrderNotif = oModelOrderNotif.getData();
			for (var i in oDataOrderNotif) {
				//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
				// if (oDataOrderNotif[i].ARBID === oDataUser.user && oDataOrderNotif[i].VORNR === oOperation.Vornr) {
				if (oDataOrderNotif[i].ARBID === oDataUser.workspace[0] && oDataOrderNotif[i].VORNR === oOperation.Vornr) {
					//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
					var oDataNotif = oDataOrderNotif[i];
				}
			}

			// INI MOD FGP 30.09.2020: Textos ampliados de notificaciones
			oDataOrder.OrdenToTextoAmpliado = Utils.formLongText(oNewNotif.Ltxa1);
			// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones

			//Objeto para el post de la notificacion
			var oNewNotif = {
				Aufnr: oOperation.Aufnr,
				Vornr: oOperation.Vornr,
				Ltxa1: "", //oNewNotif.Ltxa1,
				Arbid: oOperation.Arbid,
				Isdd: formatter.dateToDateSAP(oDataNotif.START_DATE),
				Isdz: formatter.timeToTimeSAP(oDataNotif.START_DATE),
				Iedd: formatter.dateToDateSAP(oDataNotif.END_DATE),
				Iedz: formatter.timeToTimeSAP(oDataNotif.END_DATE),
				Grund: oNewNotif.Grund,
				Aueru: oNewNotif.Aueru
			};

			oDataOrder.OrdenToNotificacion.push(oNewNotif);
			//Enviamos operacion por decision funcional
			delete oOperation.Status;
			oDataOrder.OrdenToOperacion = [(oOperation)];

			var fnSuccess = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
				if (oData.ReturnSet.results[0].Type === "S") {
					//Una vez realizada la notificacion en SAP la borramos de Hana
					oOperationFinishDialog.close();
					that.deleteNotifOrder();
				} else {
					oBusy.close();
					//ERROR AL MODIFICAR
					MessageBox.error(oData.ReturnSet.results[0].Message);
					that.setDataClone();
					//Borramos la notificacion
					that.deleteNotifOrder();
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
			SAPConnections.create(oModel, "/OrdenSet", oDataOrder, fnSuccess, fnError);

		},

		asignOperationEnd: function () {
			//Recogemos datos de la orden
			var oDataOrder = oView.getModel("OrderDetail").getData();

			//Completamos con los datos del usuario actual
			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			oDataOrder.PAutor = oDataUser.workspace[0];
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
			oDataOrder.PRol = oDataUser.jobfunction;

			//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
			oDataOrder.OrdenToMaterial = [];
			oDataOrder.OrdenToNotificacion = [];
			oDataOrder.OrdenToTextoAmpliado = [];

			//Array vacio en Entidad de retorno para recoger los mensajes de SAP
			oDataOrder.ReturnSet = [];

			//Modo asignar operacion
			var sMode = "AS";
			oDataOrder.PModo = sMode;

			//Recogemos la operacion instanciada en el contexto para asignarla al usuario generico
			var oOperation = that._operationToAsignEnd;

			//Borramos atributo status para que no de error en el post
			delete(oOperation.Status);

			//Recogemos el puesto de trabajo generico
			var oDataWorkcenter = oView.getModel("Workcenter").getData();
			/*for (var i in oDataWorkcenter) {
				if (oDataWorkcenter[i].GROUP = oDataUser.workspacegroup && oDataWorkcenter[i].ARBPL.includes("IDO"))
					var sArbid = oDataWorkcenter[i].ARBPL;
			}*/
			var sArbid = myArbid;
			//Asinamos usuario generico
			oOperation.Arbid = sArbid;
			oDataOrder.OrdenToOperacion = [oOperation];

			var fnSuccess = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
				if (oData.ReturnSet.results[0].Type === "S") {
					//Una vez realizada la notificacion en SAP la borramos de Hana
					oOperationFinishDialog.close();
					that.deleteNotifOrder();
				} else {
					oBusy.close();
					//ERROR AL MODIFICAR
					MessageBox.error(oData.ReturnSet.results[0].Message);
					//Segun especificacion funcional se borrará la de la tabla de notificaciones
					//de usuario la entrada independedientemente del resultado del post a SAP
					//NOTA: no tiene sentido actualizar el registro en HANA DB (preguntar a equipo funcional)
					that.deleteNotifOrder();
					oOperationFinishDialog.close();
					that.setDataClone();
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
				//El equipo funcional requiere que se borren los trabajos iniciados del usuario aunque haya fallos de comunicacion
				//NOTA: Actualizamos los datos de la orden para que no haya inconsistencias en los datos mostrados
				that.deleteNotifOrder();
				oOperationFinishDialog.close();
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/OrdenSet", oDataOrder, fnSuccess, fnError);
		},

		/**
		 * Funcion formar el objeto de una nueva operacion
		 *  @oDataOrder: datos de la orden
		 **/
		getNewOperation: function (oDataOrder) {
			var oNewOperation = {
				Arbid: that.byId("idCreationOpWork").getSelectedKey(),
				Aufnr: oDataOrder.Aufnr,
				CrKtext: "",
				Ltxa1: that.byId("idCreationDescription").getValue(),
				Spras: "",
				StatSistCod: "",
				StatSistTxt04: "",
				StatSistTxt30: "",
				Vornr: ""
			};

			//Calculamos el nuevo numero de operacion
			var aCurrentOperation = oDataOrder.OrdenToOperacion.results;
			if (aCurrentOperation.length > 0) {
				for (var i in aCurrentOperation) {
					var sNewVornr = aCurrentOperation[i].Vornr;
				}
				//Se transforma a numero y se agregan los ceros a la izquierda
				var nNewVornr = parseInt(sNewVornr) + 10;
				sNewVornr = formatter.addZeros(nNewVornr.toString(), 3)
			} else {
				//Primera operacion de la orden
				var sNewVornr = "0010";
			}
			oNewOperation.Vornr = sNewVornr;
			return (oNewOperation);
		},

		/**
		 * Funcion para generar la notificación
		 * @oDataOrder: datos de la orden
		 **/
		getNewNotif: function (oDataOrder, sFinalNoltif) {
			var nIndex = oView.byId("tbOperations").getSelectedIndices()[0];
			var oOperation = oView.getModel("OrderDetail").getData().OrdenToOperacion.results[nIndex];
			var oNewNotif = oView.getModel("NotifOper").getData();

			//Recogemos del modelo de notificaciones de ordenes el registro a actualizar
			var oModelOrderNotif = oView.getModel("OrderNotif");
			var oDataOrderNotif = oModelOrderNotif.getData();
			for (var i in oDataOrderNotif) {
				//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
				// if (oDataOrderNotif[i].ARBID === oDataUser.user && oDataOrderNotif[i].VORNR === oOperation.Vornr) {
				if (oDataOrderNotif[i].ARBID === oDataUser.workspace[0] && oDataOrderNotif[i].VORNR === oOperation.Vornr) {
					//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace	
					var oDataNotif = oDataOrderNotif[i];
				}
			}

			//FJGS 16/11/2022 IINC0305940
			//Resto 5 segundos para evitar el error de fechas futuras
			//si tras restarle un minuto es menor que la fecha de inicio, envío la fecha de inicio.
			var rectifiedEndDate = oDataNotif.END_DATE;
			rectifiedEndDate.setSeconds(rectifiedEndDate.getSeconds() - 5);
			if (rectifiedEndDate.getTime() < oDataNotif.START_DATE.getTime) rectifiedEndDate = oDataNotif.START_DATE;

			//Objeto para el post de la notificacion
			var oRetNotif = {
				Aufnr: oDataOrder.Aufnr,
				Vornr: oOperation.Vornr,
				Ltxa1: oNewNotif.Ltxa1,
				Arbid: oNewNotif.Arbid,
				Isdd: formatter.dateToDateSAP(oDataNotif.START_DATE),
				Isdz: formatter.timeToTimeSAP(oDataNotif.START_DATE),
				Iedd: formatter.dateToDateSAP(oDataNotif.END_DATE),
				Iedz: formatter.timeToTimeSAP(oDataNotif.END_DATE),
				Grund: oNewNotif.Grund,
				Aueru: oNewNotif.Aueru
			};
			// var oRetNotif = {
			// 	Spras : "",
			//      	Isdd: formatter.dateToDateSAP(oDataNotif.START_DATE),
			//      	Aufnr: oDataOrder.Aufnr,
			//      	Isdz: formatter.timeToTimeSAP(oDataNotif.START_DATE),
			// 	Vornr: oOperation.Vornr,
			// 	Iedd: formatter.dateToDateSAP(oDataNotif.END_DATE),
			// 	Rueck : "0000000000",
			// 	Iedz: formatter.timeToTimeSAP(oDataNotif.END_DATE),
			// 	Rmzhl : "00000000",
			// 	Ltxa1 : oNewNotif.Ltxa1,
			// 	Arbid: oNewNotif.Arbid,
			// 	CrKtext : "",
			// 	Ismnw : "0.0",
			// 	Ismne : "H",
			// 	Grund : "TM",
			// 	Grdtx : oDataNotif.WORK_SHIFT,
			// 	Aueru : ""
			// };
			return (oRetNotif);
		},

		/**
		 * Funcion para formar el registro del materail  a reservar en SAP
		 * @oSelectedMaterial: material seleccionado desde la ventana de dialogo (datos hana)
		 * @sMode: modo en el que se ejecuta: MT (reserva), MT&CM (reserva+consumir), SOLI (solicitar)
		 * @return: registro con los campos admitidos por el post de SAP para la reserva
		 **/
		getMaterialReserve: function (oSelectedMaterial, sMode) {
			var oDataOrder = oView.getModel("OrderDetail").getData();
			//En funcion del modo el valor de Posttp variav
			var sPostp = "";
			switch (sMode) {
			case "SOLI":
				//Modo solicitar
				sPostp = "N";
				break;
			default:
				//Resto de modos MT (reserva), MT&CM (reserva+consumir)
				sPostp = "L";
				break;
			}

			var oRetMaterial = {
				Aufnr: oDataOrder.Aufnr,
				Bdmng: formatter.formatCantSAP(oView.byId("idConsumeQuantity").getValue()),
				Enmng: "0.0",
				Estado: "",
				Lgobe: "",
				Lgort: oSelectedMaterial.LGORT,
				Lgpbe: oSelectedMaterial.LGPBE,
				Matnr: oSelectedMaterial.MATNR,
				Meins: oSelectedMaterial.MEINS,
				Postp: sPostp,
				Potx1: oSelectedMaterial.MAKTX,
				Ptext: "",
				Rsnum: "",
				Rspos: "",
				Spras: "",
				Ekgrp: oDataUser.group[0]
			};

			return oRetMaterial;
		},

		/**
		 * Cancelamos la edicion de los datos de la orden
		 */
		cancelEdition: function (oEvent) {
			//Cambiamos modo a no edicion desde el modelo y seteamos los datos "clonados" sin modificar
			oView.getModel("Mode").getData().modeOrderData = "display";
			oView.getModel("Mode").refresh();
			that.setDataClone();
			that.blockFooter(true);
		},

		/**** EDITAR CABECERA *****/
		openCamera: function () {
			oRouter.navTo("Camera");
		},

		/**** IMPRIMIR ****/
		printOrder: function () {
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

		/**** DESCARGAR PLANTILLA EXCEL ****/
		downloadExcel: function () {
			if(oView.getModel("visbleModelPhen").getData().mode === true){
				if(oView.getModel("breakdownModel").getData().COMPLETED === ""){
					oBreakdownDialog.open();
					breakDownArrayCheckBox = ["newStandarsBreakdownMA","newStandarsBreakdownPM","visualAidsBreakdown","visualPokaYokeBreakdown","OPLsBreakdown","otherBreakdown"];
					oView.byId("newStandarsBreakdownMA").setSelected(false);
					oView.byId("newStandarsBreakdownPM").setSelected(false);
					oView.byId("visualAidsBreakdown").setSelected(false);
					oView.byId("visualPokaYokeBreakdown").setSelected(false);
					oView.byId("OPLsBreakdown").setSelected(false);
					oView.byId("otherBreakdown").setSelected(false);
					oView.byId("idCommentBreakdown").setValue("");
					oView.byId("idResponsibleBreakdownForm").setSelectedKey("");
					oView.byId("idDatePickerBreakdown").setValue("");
					
					
				} else{
					this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmDownTemplate"), "confirm", this.downloadTemplate);	
				}		
			} else{
				this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmDownTemplate"), "confirm", this.downloadTemplate);
			}
		},
		
		checkStatusBreakdown: function(){
			var boolCheck = false;
			if((oView.byId("idCommentBreakdown").getValue() !== "" && oView.byId("idCommentBreakdown").getValue() !== null && 
			oView.byId("idCommentBreakdown").getValue() !== undefined) && (oView.byId("idResponsibleBreakdownForm")._getSelectedItemText() !== "" &&
			oView.byId("idResponsibleBreakdownForm")._getSelectedItemText() !== null && oView.byId("idResponsibleBreakdownForm")._getSelectedItemText() !== undefined) && 
			(oView.byId("idDatePickerBreakdown").getDateValue() !== "" && oView.byId("idDatePickerBreakdown").getDateValue() !== undefined && 
			oView.byId("idDatePickerBreakdown").getDateValue() !== null)){
				for(var i = 0; i< breakDownArrayCheckBox.length; i++){
					if(oView.byId(breakDownArrayCheckBox[i]).getSelected() === true){
						boolCheck = true;
						break;
					}	
				}
			}
			
			return boolCheck;
		},
		
		handleBreakdownSubmit:function(){
			if(this.checkStatusBreakdown()){
				oBusy.open();
				var hanaObjToSend = oView.getModel("breakdownModel").getData();
				hanaObjToSend.ORDER_ID = oView.getModel("OrderDetail").getData().Aufnr;
				hanaObjToSend.IMPLEMENTS_MA_CILA = oView.byId("newStandarsBreakdownMA").getSelected() === true ? "X": "";
				hanaObjToSend.IMPLEMENTS_PM = oView.byId("newStandarsBreakdownPM").getSelected() === true ? "X": "";
				hanaObjToSend.IMPLEMENTS_VISUAL_AIDS = oView.byId("visualAidsBreakdown").getSelected() === true ? "X": "";
				hanaObjToSend.IMPLEMENTS_POKA_YOKE = oView.byId("visualPokaYokeBreakdown").getSelected() === true ? "X": "";
				hanaObjToSend.OPLS_TRAINING = oView.byId("OPLsBreakdown").getSelected() === true ? "X": "";
				hanaObjToSend.OTHER = oView.byId("otherBreakdown").getSelected() === true ? "X": "";
				hanaObjToSend.COMMENT = oView.byId("idCommentBreakdown").getValue();
				hanaObjToSend.RESPONSIBLE = oView.byId("idResponsibleBreakdownForm")._getSelectedItemText().split(" -- ")[1];
				hanaObjToSend.PLANNED_DATE = sap.ui.core.format.DateFormat.getDateInstance({pattern : "YYYYMMdd" }).format(oView.byId("idDatePickerBreakdown").getDateValue()) + "";
				hanaObjToSend.COMPLETED = "X";
				
				var fnSuccessHana = function (oData) {
					oBusy.close();
				
					MessageBox.success(Utils.geti18n(that, "msgCreateBreakdownFile"), {
						onClose: function (oAction) {
							oBreakdownDialog.close();
							
						}.bind(this)
					});
					oView.byId("idButtonDownloadExcel").removeStyleClass(" cpg_btnPressBreakDown");
					oView.byId("idButtonDownloadExcel").addStyleClass("cpg_btn");
					oView.byId("idButtonDownloadExcel").addStyleClass(" cpg_btnPress");
					that.getBreakdownFileDetail(oAlertData);	
				};	
				var fnErrorHana = function (error, response) {
					oBusy.close();
					// var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
					//Error en la creacion
					MessageBox.show(Utils.geti18n(that, "msgErrorBreakdownFile"), {
						icon: MessageBox.Icon.ERROR,
						actions: [MessageBox.Action.CLOSE],
						details: error,
						contentWidth: "20%"
					});
					that.getBreakdownFileDetail(oAlertData);
				};
				HanaConnections.callAjax("/BreakdownFile.xsjs" , "POST", fnSuccessHana, fnErrorHana, JSON.stringify(hanaObjToSend));
			} else{
				MessageBox.error(Utils.geti18n(that, "msgCompleteFieldsBreakdownFile"));	
			}
		},
		
		handleChangeCheckBreakdown: function(oEvent){
			var idCheckBox = oEvent.getSource().getId().split("--")[2];	
			for(var i = 0; i< breakDownArrayCheckBox.length; i++){
				if(breakDownArrayCheckBox[i] !==  idCheckBox){
					oView.byId(breakDownArrayCheckBox[i]).setSelected(false);
				}
			}
		},
		
		handleBreakdownCancel:function(){
			oBreakdownDialog.close();	
		},

		downloadTemplate: function () {
			that.editExcel();
			// var link = document.createElement("a");
			// switch(oDataUser.plant){
			// 	case "FB16":
			// 		that.editExcel();
			// 		// link.download = "FB16PM10.xls"
			// 		// link.href = "./documents/FB16PM10.xls"
			// 		break;
			// 	case "FD01":
			// 		link.download = "FD01PM10.xls"
			// 		link.href = "./documents/FD01PM10.xls"
			// 		break;
			// 	case "FB02":
			// 		link.download = "FB02PM10.xls"
			// 		link.href = "./documents/FB02PM10.xls"
			// 		break;
			// 	case "FB07":
			// 		link.download = "FB07PM10.xls"
			// 		link.href = "./documents/FB07PM10.xls"
			// 		break;
			// 	case "FB11":
			// 		link.download = "FB11PM10.xls"
			// 		link.href = "./documents/FB11PM10.xls"
			// 		break;
			// 	case "FC03":
			// 		link.download = "FC03PM10.xls"
			// 		link.href = "./documents/FC03PM10.xls"
			// 		break;
			// 	case "FC04":
			// 		link.download = "FC04PM10.xls"
			// 		link.href = "./documents/FC04PM10.xls"
			// 		break;
			// 	case "FB15":
			// 		link.download = "FB15PM10.xls"
			// 		link.href = "./documents/FB15PM10.xls"
			// 		break;
			// 	case "FB12":
			// 		link.download = "FB12PM10.xls"
			// 		link.href = "./documents/FB15PM10.xls"
			// 		break;
			// 	case "FB04":
			// 		link.download = "FB04PM10.xls"
			// 		link.href = "./documents/FB15PM10.xls"
			// 		break;
			// 	case "FB03":
			// 		link.download = "FB03PM10.xls"
			// 		link.href = "./documents/FB15PM10.xls"
			// 		break;
			// }
			
			// link.click()
		},
		
		// nttData ACR - BR_PM10 - INICIO: Edición de un Excel con formato dentro de la app para que no pierda el formato
		// Función que mediante XMLHttpRequest haremos una llamada GET a nuestro propio fichero para obtenerlo y leerlo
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
            //link.download = "PM10BreakdownsRegister";
            link.download = that.getFileName();
            link.click();
		},
		
		getFileName: function(){
			var modelOrder = oView.getModel("OrderDetail").getData();
			var name = "";
			if(oAlertData !== null){
				name = oAlertData.Qmdat + "_" + modelOrder.Equnr + "_" + oAlertData.Qmnam + "_" + modelOrder.Vaplz + "_" +  modelOrder.Aufnr;
			}else{
			 	name = modelOrder.Equnr + "_" + modelOrder.Vaplz + "_" +  modelOrder.Aufnr;
			}
			return name;
		},
		
		// Función que formatea una fecha en String YYYYMMDD a DD/MM/YYYY
		_formatR3Date: function (sDate) {
			
			return sDate.substring(6,8) + "/" + sDate.substring(4,6) + "/" + sDate.substring(0,4);
		},
		
		// Función que formatea una fecha en String HHmmSS a HH:mm:SS
		_formatR3Time: function (sTime) {
			
			return sTime.substring(0,2) + ":" + sTime.substring(2,4) + ":" + sTime.substring(4,6);
		},
		// nttData ACR - BR_PM10 - FIN
		
		prepareModelToExcelModifDown: function(){
			var modelOrdenToExcel = oView.getModel("OrderDetail").getData();
			
			// nttData ACR - BR_PM10 - INICIO: Reacemos la lógica de asignación de datos
			var arrayDataToExcel = [];
			
			if (oAlertData === null) {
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
				var aClosedOperations = oAlertData.AvisosToPosicion.results;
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
				
				arrayDataToExcel.push({value: this._formatR3Date(oAlertData.Ausvn) + " - " + this._formatR3Time(oAlertData.Auztv), cell:  "E6"});
				arrayDataToExcel.push({value: this._formatR3Date(oAlertData.Ausbs) + " - " + this._formatR3Time(oAlertData.Auztb), cell:  "H6"});
				arrayDataToExcel.push({value: oAlertData.Eauszt + "H", cell:  "I7"});
				// arrayDataToExcel.push({value: oAlertData.NameText, cell:  "E5"});Qmnam
				arrayDataToExcel.push({value: this.getUserName(oAlertData.Qmnam), cell:  "E5"});
			}
			arrayDataToExcel.push({value: modelOrdenToExcel.Tplnr + " - " + modelOrdenToExcel.Pltxt, cell:  "B7"});
			arrayDataToExcel.push({value: modelOrdenToExcel.Eqktx, cell:  "B8"});
			arrayDataToExcel.push({value: modelOrdenToExcel.Ktext, cell:  "B10"});
			//arrayDataToExcel.push({value: modelOrdenToExcel.CrKtext, cell:  "E4"});	// nttData ACR - BR_PM10 - Modificación en la que piden que en el Excel, Technical Name y Operator Name beban del mismo campo
			arrayDataToExcel.push({value: modelOrdenToExcel.CrKtext, cell:  "E4"});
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
			if(oView.getModel("breakdownModel") !== undefined && oView.getModel("breakdownModel").getData().ALERT_ID !== undefined){
				var hanaObjToSend = oView.getModel("breakdownModel").getData();	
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

		/****   FOOTER ****/
		createOrder: function () {
			oOrderCreation.open();
		},

		closeDialogCreation: function () {
			oOperationCreation.close();
		},

		handleCancel: function () {
			this._handleMessageBoxOpen(Utils.geti18n(this, "msgCancel"), "warning", this.closeDialogCreation);
		},

		handleSubmit: function (oEvent) {
			var sCreation = oEvent.getSource().data("creation");
			//that._handleMessageBoxOpen(Utils.geti18n(that, "msgCreate", [sCreation]), "confirm", sCreation);
			this._handleMessageBoxOpen(Utils.geti18n(this, "msgCreate", [sCreation]), "confirm", this.saveNewOperation);
		},

		saveAssign: function (oEvent) {
			var nIndex = oView.byId("tbOperations").getSelectedIndices()[0];
			var sOperation = oView.getModel("OrderDetail").getData().OrdenToOperacion.results[nIndex].Vornr;
			this._handleMessageBoxOpen(Utils.geti18n(this, "msgAssignOperation", [sOperation]), "confirm", this.assignOperation);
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

		/*****  OPERATIONS *****/
		/**
		 * Funcion para crear una nueva operacion desde la ventana de dialogo
		 **/
		saveNewOperation: function () {
			//Verificamos que todos los campos de la ventana de dialogo estan completos
			var checkMandatory = true;
			//Descripcion de la operacion
			var oInputDesct = that.byId("idCreationDescription");
			if (oInputDesct.getValue() == "") {
				//Descripcion en blanco
				oInputDesct.setValueState(sap.ui.core.ValueState.Error);
				checkMandatory = false;
			} else {
				oInputDesct.setValueState(sap.ui.core.ValueState.None);
			};

			//Puesto de trabajo
			var oInputWorkCenter = that.byId("idCreationOpWork");
			if (oInputWorkCenter.getSelectedKey() == "") {
				//Descripcion en blanco
				oInputWorkCenter.setValueState(sap.ui.core.ValueState.Error);
				checkMandatory = false;
			} else {
				oInputWorkCenter.setValueState(sap.ui.core.ValueState.None);
			};

			//Verificamos flag de control para continuar o no
			if (!checkMandatory) return;

			//Llamada a la funcion que guarda los datos de la orden en modo "crear operacion"
			that.saveOrder("OP");
		},

		/**
		 * Funcion para asignar una operacion desde la ventana de dialogo
		 **/
		assignOperation: function () {
			var oInputWorkCenter = that.byId("idAssignOpWork");
			if (oInputWorkCenter.getSelectedKey() == "") {
				//Descripcion en blanco
				oInputWorkCenter.setValueState(sap.ui.core.ValueState.Error);

			} else {
				oInputWorkCenter.setValueState(sap.ui.core.ValueState.None); +
				that.saveOrder("AS");
			};
		},

		onOperationSelectionChange: function (oEvent) {
			//Se verifica si la orden está en un estado editable
			if (!this.isEditableOrder()) {
				return;
			}

			var oTableOp = oView.byId("tbOperations");
			//Control de la seleccion de filas de la tabla
			if (oEvent.getParameter("selectAll") != undefined) {
				//Seleccion de todas las filas, las deseleccionamos todas y paramos el tratamiento
				oTableOp.clearSelection();
			} else if (oTableOp.getSelectedIndices().length === 1 &&
				oTableOp.getSelectedIndices() === oEvent.getParameter("rowIndex")) {
				//Seleccion de una fila sin seleccion previa
				oTableOp.setSelectedIndex(oEvent.getParameter("rowIndex"));
			} else if (oTableOp.getSelectedIndices().length > 1) {
				//Seleccion de una fila con seleccion previa
				oTableOp.setSelectedIndex(oEvent.getParameter("rowIndex"));
			}

			//Mostramos/ocultamos botones en funcion de la seleccion
			var aSelection = oTableOp.getSelectedIndices();
			this.setOperationButtons(aSelection, oEvent);
		},

		/**
		 * Funcion que muestra u oculta los botones asociados a las operaciones de la orden
		 * @aSelection: filas seleccionadas
		 * @oEvent:(opcional): envento asociado al pulsar sobre una fila
		 **/
		setOperationButtons: function (aSelection, oEvent) {
			var oModelMode = oView.getModel("Mode");
			var oDataMode = oModelMode.getData();
			oDataMode.modeOperationButtons = "";

			if (aSelection.length > 0) {
				//El botón de nueva operacion se vera siempre
				//oDataMode.modeOperationButtons = "btnNewOperation";

				var oDataSelection = oEvent.getParameter("rowContext").getObject();
				//Boton terminar trabajo:
				if (oDataSelection.Status === "Success")
				//La operacion tiene el trabajo asignado, mostramos boton
					oDataMode.modeOperationButtons = oDataMode.modeOperationButtons + ",btnEndWork";

				//Boton empezar trabajo
				var oDataOrderNotif = oView.getModel("OrderNotif").getData();
				var arrResult = oDataOrderNotif.filter(element => {
					//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
					// return element.ARBID === oDataUser.user
					return element.ARBID === oDataUser.workspace[0]
						//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
				});
				//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
				//if (arrResult.length === 0 && oDataUser.user === oDataSelection.Arbid && (!oDataSelection.StatSistCod.includes("I0009")))
				if (arrResult.length === 0 && oDataUser.workspace[0] === oDataSelection.Arbid && (!oDataSelection.StatSistCod.includes("I0009") &&
						!oDataSelection.StatSistCod.includes("I0001")))
				//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
				//El usuario no tiene otro trabajo empezado en otra operacion, la operacion esta asignada a el mismo y su estado no es es NOTI
					oDataMode.modeOperationButtons = oDataMode.modeOperationButtons + ",btnStartWork";

				//Boton asignar trabajo
				/*if ((( oDataCurrentUser.plant === "FB16" && oDataSelection.Arbid.includes("IBMANT")) 
				|| ( oDataCurrentUser.plant === "FB07" && oDataSelection.Arbid.includes("IBMANTEN"))
				|| ( oDataCurrentUser.plant === "FB11" && oDataSelection.Arbid.includes("EBMANTEN"))
				|| ( oDataCurrentUser.plant === "FB11" && oDataSelection.Arbid.includes("IBMANTEN"))

				|| ( oDataCurrentUser.plant === "FD01" && oDataSelection.Arbid.includes("IDO")) 
				|| ( oDataCurrentUser.plant === "FB02" && oDataSelection.Arbid.includes("IB02MANT"))) && !oDataSelection.StatSistCod.includes("I0009"))*/
				//La operacion esta asignada a un puesto generico de mantenedor
				let botonAsignar = oView.getModel("OrderDetail").getData().WorkingOrder ? "" : ",btnAssign";
				let botonAsignarRol = oDataCurrentUser.jobfunction == "SM" ? botonAsignar : ""; // Si el rol es SM se muestra el boton asignar en más casos
				if (arrResult.length === 0 && oDataUser.workspace[0] === oDataSelection.Arbid && (!oDataSelection.StatSistCod.includes("I0009") &&
						!oDataSelection.StatSistCod.includes("I0001")))
				//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
				//El usuario no tiene otro trabajo empezado en otra operacion, la operacion esta asignada a el mismo y su estado no es es NOTI
					oDataMode.modeOperationButtons = oDataMode.modeOperationButtons + ",btnStartWork";

				//Boton asignar trabajo
				if (((oDataCurrentUser.plant === "FB16" && oDataSelection.Arbid.includes("IBMANT")) || (oDataCurrentUser.plant === "FB07" &&
							oDataSelection.Arbid.includes("IBMANTEN")) || (oDataCurrentUser.plant === "FB11" && oDataSelection.Arbid.includes("EBMANTEN")) ||
						(oDataCurrentUser.plant === "FB11" && oDataSelection.Arbid.includes("IBMANTEN")) || (oDataCurrentUser.plant === "FC03" &&
							oDataSelection.Arbid.includes("ICDA")) || (oDataCurrentUser.plant === "FC04" && oDataSelection.Arbid.includes("ICAM")) || (
							oDataCurrentUser.plant === "FD01" && oDataSelection.Arbid.includes("IDO")) || (oDataCurrentUser.plant === "FA05" &&
							oDataSelection.Arbid.includes("IAJUST")) || (oDataCurrentUser.plant === "FA07" && oDataSelection.Arbid.includes("IACOCH")) || (
							oDataCurrentUser.plant === "FB03" && oDataSelection.Arbid.includes("IBADMON")) || (oDataCurrentUser.plant === "FB03" &&
							oDataSelection.Arbid.includes("IBMANELE")) || (oDataCurrentUser.plant === "FB03" && oDataSelection.Arbid.includes("IBMANMEC")) ||
						(oDataCurrentUser.plant === "FB03" && oDataSelection.Arbid.includes("IBPREVEN ")) || (oDataCurrentUser.plant === "FB04" &&
							oDataSelection.Arbid.includes("IBMANTEN")) || (oDataCurrentUser.plant === "FB04" && oDataSelection.Arbid.includes("IBPREVEN")) ||
						(oDataCurrentUser.plant === "FB12" && oDataSelection.Arbid.includes("IBADMON")) || (oDataCurrentUser.plant === "FB12" &&
							oDataSelection.Arbid.includes("IBENVASA")) || (oDataCurrentUser.plant === "FB12" && oDataSelection.Arbid.includes("IBFABRIC")) ||
						(oDataCurrentUser.plant === "FB12" && oDataSelection.Arbid.includes("IBINSTAL")) || (oDataCurrentUser.plant === "FC01" &&
							oDataSelection.Arbid.includes("ICIMALGN")) || (oDataCurrentUser.plant === "FC02" && oDataSelection.Arbid.includes("ICCOALGN")) ||
						(oDataCurrentUser.plant === "FC05" && oDataSelection.Arbid.includes("ICCHALGN")) || (oDataCurrentUser.plant === "FB02" &&
							oDataSelection.Arbid.includes("IB02MANT"))) && !oDataSelection.StatSistCod.includes("I0009"))
				//La operacion esta asignada a un puesto generico de mantenedor
					oDataMode.modeOperationButtons = oDataMode.modeOperationButtons + botonAsignar;

				// Caso especial cuando se tiene que poner el botón de asignar también para la planta A
				if (oDataUser.plantsModel === "A" && !oDataSelection.StatSistCod.includes("I0009") && !oDataSelection.StatSistCod.includes("I0010") &&
					!(oDataSelection.Status === "Success")) {
					oDataMode.modeOperationButtons = oDataMode.modeOperationButtons + botonAsignarRol;
				}
				//El botón soporte depende del modelo de planta
				if (oDataUser.plantsModel === "A" && oDataSelection.Status === "Indication01" && !oDataSelection.StatSistCod.includes("I0009")) {
					//En el modelo A > Apoyo en operaciones grises (se crea una nueva operación con la misma descripción con tu puesto de trabajo). No se inician trabajos.
					oDataMode.modeOperationButtons = oDataMode.modeOperationButtons + ",btnSupport";
				} else if (oDataUser.plantsModel === "B" && oDataSelection.Status === "Indication01" && arrResult.length === 0) {
					//En el modelo B > Apoyo en operaciones grises (se inicia una notificación sobre la operación, no se crea una nueva operación). Se inician trabajos.
					oDataMode.modeOperationButtons = oDataMode.modeOperationButtons + ",btnStartWork"; //",btnSupport,btnAssign,btnStartWork" 
				}

				//FJGS caso especial para modelo B y I0009
				if (!oDataSelection.StatSistCod.includes("I0009") && !oDataSelection.StatSistCod.includes("I0010") && oDataUser.plantsModel ===
					"B") {
					oDataMode.modeOperationButtons = "";
					switch (oDataSelection.Status) {
					case "Success": //verde
						oDataMode.modeOperationButtons = oDataMode.modeOperationButtons + ",btnEndWork";
						break;
					case "Warning": //naranja
						oDataMode.modeOperationButtons = oDataMode.modeOperationButtons + ",btnStartWork" + botonAsignarRol;
						break;
					case "Indication01": //gris
						oDataMode.modeOperationButtons = oDataMode.modeOperationButtons + ",btnStartWork" + ",btnSupport" + botonAsignarRol;
						break;
					case "None": //blanco
						oDataMode.modeOperationButtons = oDataMode.modeOperationButtons + ",btnStartWork" + ",btnSupport" + botonAsignar;
						break;
					}
					//FJGS si hay trabajos ya asignados quito botones que no sean endwork
					if (arrResult.length > 0) {
						oDataMode.modeOperationButtons = oDataMode.modeOperationButtons.replace(",btnStartWork", "");
					}
				} else if ((oDataSelection.StatSistCod.includes("I0009") || oDataSelection.StatSistCod.includes("I0009")) && oDataUser.plantsModel ===
					"B") {
					oDataMode.modeOperationButtons = oDataMode.modeOperationButtons.includes("btnAssign") ? "" + botonAsignarRol : "";
				}
				if (oDataSelection.StatSistCod.includes("I0001") && oDataUser.plantsModel === "B") {
					oDataMode.modeOperationButtons = oDataMode.modeOperationButtons.includes("btnAssign") ? "" + botonAsignarRol : "";
				}

			} else {
				//Ninguna seleccion
				oDataMode.modeOperationButtons = "btnNewOperation";
			}
			oView.getModel("Mode").refresh();
		},

		/**
		 * Funcion de inicio de trabajo para una determinada operación
		 **/
		startWorkOperation: function () {
			//Mensaje de confirmacion
			var nIndex = oView.byId("tbOperations").getSelectedIndices()[0];
			var sOperation = oView.getModel("OrderDetail").getData().OrdenToOperacion.results[nIndex].Vornr;
			this._handleMessageBoxOpen(Utils.geti18n(this, "msgStartWorkOpe", [sOperation]), "warning", this.getSelectOperationStart);
		},

		/**
		 * Recogemos los datos de la operacion seleccionada para crear su entrada en hanna
		 **/
		getSelectOperationStart: function () {
			var nIndex = oView.byId("tbOperations").getSelectedIndices()[0];
			var oDataOperation = oView.getModel("OrderDetail").getData().OrdenToOperacion.results[nIndex];
			oBusy.open()
			that.startOperation(oDataOperation);
		},

		/**
		 * Funcion asociada al evento de creacion de operacion
		 **/
		createOperation: function () {
			//Abrimos dialogo de creacion de operaciones
			oOperationCreation.open();
			//Limpiamos los campos
			this.byId("idCreationDescription").setValue("");
			this.byId("idCreationDescription").setValueState(sap.ui.core.ValueState.None);
			this.byId("idCreationDescription").setEnabled(true);
			this.byId("idCreationOpWork").setSelectedKey("");
			this.byId("idCreationOpWork").setValueState(sap.ui.core.ValueState.None);
			//Verificamos el rol del usuario para asignar automaticamente el centro de trabajo o no
			if (oDataUser.jobfunction === "TM") {
				//Setamos el puesto de trabajo del usuario en el combo (no editable)
				this.byId("idCreationOpWork").setSelectedKey(oDataUser.workspace[0]);
			}
		},

		/**
		 * Funcion para crear una operacion de apoyo nueva sobre la seleccionada
		 * En el modelo A > Apoyo en operaciones grises (se crea una nueva operación con la misma descripción con tu puesto de trabajo). 
		 * No se inician trabajos.
		 * En el modelo B > Apoyo en operaciones grises (se inicia una notificación sobre la operación, no se crea una nueva operación). 
		 * Se inician trabajos.
		 **/
		createSupportOperation: function () {
			//En funcion del modelo de la planta:
			//if (oDataUser.plantsModel === "A") {
			//Abrimos dialogo de creacion de operaciones
			oOperationCreation.open();
			//Recogemos los datos de la operacion seleccionada para formar la descripcion de la operacion de apoyo
			var nIndex = oView.byId("tbOperations").getSelectedIndices()[0];
			var oDataOperation = oView.getModel("OrderDetail").getData().OrdenToOperacion.results[nIndex];
			var sDescription = Utils.geti18n(that, "descSupportOperation", oDataOperation.Vornr)
			this.byId("idCreationDescription").setValue(sDescription);
			this.byId("idCreationDescription").setValueState(sap.ui.core.ValueState.None);
			this.byId("idCreationDescription").setEnabled(false);
			this.byId("idCreationOpWork").setSelectedKey("");
			this.byId("idCreationOpWork").setValueState(sap.ui.core.ValueState.None);
			this.byId("idCreationOpWork").setSelectedKey(oDataUser.workspace[0]);
			//} else {
			//Iniciamos un trabajo en esa operacion
			//	this.startWorkOperation();
			//}
		},

		/**
		 * Funcion que inicia el proceso de pausa/finalizacion de una operacion
		 **/
		onEndPauseOperation: function (oEvent) {
			action = oEvent.getSource().data("finishAction")
			that.getDataAllNotifications(undefined, function () {
				var nIndex = oView.byId("tbOperations").getSelectedIndices()[0];
				var oDataOperation = oView.getModel("OrderDetail").getData().OrdenToOperacion.results[nIndex];
				var oDataOrder = oView.getModel("OrderDetail").getData();
				//Seteamos modelo limpio para la notificacion de pausa
				var checkNotif = oView.getModel("OrderAllNotif").getData().filter(function (o) {
					//return (o.VORNR === oDataOperation.Vornr && o.AUFNR === oDataOrder.Aufnr && o.ARBID !==oDataUser.user)
					return (o.VORNR === oDataOperation.Vornr && o.AUFNR === oDataOrder.Aufnr && o.ARBID !== oDataUser.workspace[0])
				});

				if (action === "complete" && oDataUser.plantsModel === "B" && checkNotif.length > 0) {
					var msg = Utils.geti18n(that, "msgWarningMoreUsers") + checkNotif[0].ARBID + "-" + checkNotif[0].ARBID_DESC;
					for (var i = 1; i < checkNotif.length; i++) {
						msg = msg + ", " + checkNotif[i].ARBID + "-" + checkNotif[i].ARBID_DESC;
					}
					MessageBox.show(msg, {
						icon: MessageBox.Icon.WARNING,
						title: "",
						actions: [MessageBox.Action.CLOSE],
						contentWidth: "20%"
					});
					return;
				}
				var oDataNotif = {
					Aufnr: oDataOrder.Aufnr,
					Vornr: oDataOperation.Vornr,
					Rueck: "",
					Ltxa1: "",
					//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
					//Arbid: oDataUser.user,
					Arbid: oDataUser.workspace[0],
					//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
					CrKtext: "",
					Ismnw: "",
					Ismne: "",
					Grund: oDataUser.workshift,
					Grdtx: "",
					Aueru: ""
				};
				//Marcamos flag en caso de finalizar
				if ((action !== "pause" && oDataUser.plantsModel === "A") ||
					(action === "complete" && oDataUser.plantsModel === "B"))
					oDataNotif.Aueru = "X";

				var oModel = new JSONModel(oDataNotif);
				oView.setModel(oModel, "NotifOper");
				oModel.refresh();

				//Setamos modelo limpio de AvisoOrden para completar datos de averia
				var oDataAlertOrder = {
					Aufnr: oDataOrder.Aufnr,
					Qmnum: oDataOrder.Qmnum,
					Ausbs: null,
					Auztb: null,
					Otgrp: "",
					Oteil: "",
					Fegrp: "",
					Fecod: "",
					Fetxt: "",
					Urgrp: "",
					Urcod: "",
					Urstx: ""
				};

				var oModelAlertOrder = new JSONModel(oDataAlertOrder);
				oView.setModel(oModelAlertOrder, "AvisoOrden");
				oModel.refresh();

				if (oDataOrder.Qmnum !== "") {
					//Mostramos solo los Grupos para la clase de aviso 
					that.setBindingFilter("idActivityGroup", oDataOrder.Qmart, "PARENT_CODE");
					that.setBindingFilter("idSintGroup", oDataOrder.Qmart, "PARENT_CODE");
					that.setBindingFilter("idCauseGroup", oDataOrder.Qmart, "PARENT_CODE");
				}

				//Abrimos dialogo
				that.openFinishDialog(oEvent);
			});

		},

		/**
		 * Cambio en el valor de Grupo de actividad
		 **/
		onChangeActivityGroup: function (oEvent) {
			//Limpiamos valor del campo dependiente 
			oView.getModel("AvisoOrden").getData().Oteil = "";
			//Setamos valores del desplegable
			this.setBindingFilter("idActivityCode", oView.byId("idActivityGroup").getSelectedKey(), "PARENT_CODE");
			oView.byId("idActivityCode").setEnabled(true);
		},

		/**
		 * Cambio en el valor de grupo de subsistema
		 **/
		onChangeSistGroup: function (oEvent) {
			//Limpiamos valor del campo dependiente 
			oView.getModel("AvisoOrden").getData().Fecod = "";
			//Setamos valores del desplegable
			this.setBindingFilter("idSintCode", oEvent.getParameter("selectedItem").getKey(), "PARENT_CODE");
			oView.byId("idSintCode").setEnabled(true);
		},

		/**
		 * Cambio en el valor de grupo de subsistema
		 **/
		onChangeCauseGroup: function (oEvent) {
			//Limpiamos valor del campo dependiente 
			oView.getModel("AvisoOrden").getData().Urcod = "";
			//Setamos valores del desplegable
			this.setBindingFilter("idCauseCode", oEvent.getParameter("selectedItem").getKey(), "PARENT_CODE");
			oView.byId("idCauseCode").setEnabled(true);
		},

		/**
		 * Funcion para filtrar los datos de los items de un desplegable/combo segund los parametros recibidos
		 * @sId: id del elemento al que hay que filtrar los elementos
		 * @sValue: valor por el que queremos filtrar
		 * @sFiledFilter: Campo de su modelo de items donde queremos aplicar el filtro
		 **/
		setBindingFilter: function (sId, sValue, sFieldFilter) {
			var oBinding = oView.byId(sId).getBinding("items");
			if (sValue !== "") {
				var aFilters = [new Filter("key", FilterOperator.EQ, "")];
				if (sValue)
					aFilters.push(new Filter(sFieldFilter, FilterOperator.Contains, sValue)); //selectKey del state
				var oFilter = new Filter({
					filters: aFilters,
					and: false
				});
				oBinding.filter(oFilter, sap.ui.model.FilterType.Application); //apply the filter
			} else if (oBinding !== undefined) {
				oBinding.filter([], sap.ui.model.FilterType.Application); //disable the filters
			}
		},

		/**
		 * Funcion asociada al cambio de valores de los desplegables de dialgo de OperationFinishDialog 
		 **/
		onChangeValueFinish: function (oEvent) {

		},

		/**
		 * Funcion que inicia la parada de un trabajo
		 **/
		pauseOperation: function () {
			oBusy.open();
			that.updateOrderNotification("PAUSE");
			//that.saveOrder("PAUSE");
		},

		endCompleteOperation: function () {
			oBusy.open();
			that.updateOrderNotification("ENDTOTAL");
		},

		endPartialOperation: function () {
			oBusy.open();
			//Guardamos la operacion a finalizar en el contexto para usarla despues (las operaciones se borran en el primer post a sap para evitar errores)
			var nIndex = oView.byId("tbOperations").getSelectedIndices()[0];
			that._operationToAsignEnd = oView.getModel("OrderDetail").getData().OrdenToOperacion.results[nIndex];

			that.updateOrderNotification("ENDPARTIAL");
		},

		/**
		 * Funcion que actualiza los datos de la tabla order_notification
		 * sTypeEnd: tipo de notificacion que se realizará
		 * 	-"PAUSE": pausa
		 * 	-"ENDTOTAL": finalizacion
		 * 	-"ENDPARTIAL": finalizacion con trabajos pendientes
		 **/
		updateOrderNotification: function (sTypeEnd) {

			//FJGS caso TPM
			//envío el comentario de cierre
			if (myTPMAlert !== null && sTypeEnd === "ENDTOTAL") {
				var fnCallback = function () {
					that.sendCardCloseComment(that.byId("idNotificationTxt").getValue());
				}
				that.sendCardCloseComment("-------------------X--------------------", fnCallback);
			}

			var nIndex = oView.byId("tbOperations").getSelectedIndices()[0];
			var oDataOperation = oView.getModel("OrderDetail").getData().OrdenToOperacion.results[nIndex];

			//Recogemos del modelo de notificaciones de ordenes el registro a actualizar
			var oModelOrderNotif = oView.getModel("OrderNotif");
			var oDataOrderNotif = oModelOrderNotif.getData();
			for (var i in oDataOrderNotif) {
				//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
				// if (oDataOrderNotif[i].ARBID === oDataUser.user && oDataOrderNotif[i].VORNR === oDataOperation.Vornr) {
				if (oDataOrderNotif[i].ARBID === oDataUser.workspace[0] && oDataOrderNotif[i].VORNR === oDataOperation.Vornr) {
					//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace	
					var oDataNotif = oDataOrderNotif[i];
				}
			}

			//Actualizamos el registro
			//JRLM cambio para guardar la fecha final introducida manualmente
			oDataNotif.END_DATE = oView.byId("idEndDatePicker").getDateValue();	
			oDataNotif.NOTIF_TEXT = this.byId("idNotificationTxt").getValue();
			//Si es pausa no marcaremos flag, en caso contrario sí
			if (sTypeEnd !== "PAUSE")
				oDataNotif.NOTIF_END = "X";

			//Formamos objeto para update
			var oUpdate = {
				END_DATE: oDataNotif.END_DATE,
				NOTIF_TEXT: "", // MOD FGP 30.09.2020: Textos ampliados de notificaciones: //oDataNotif.NOTIF_TEXT,
				NOTIF_END: oDataNotif.NOTIF_END
			};
			
			//JRLM Verificacion para guardar la fecha de incidio si se ha cambiado manualmente
            if(oDataNotif.START_DATE.getTime() !== oView.byId("idStartDatePicker").getDateValue().getTime()){
				oDataNotif.START_DATE = oView.byId("idStartDatePicker").getDateValue();	
				oUpdate.START_DATE = oDataNotif.START_DATE;
			} 

			//Formamos url con las claves
			var sUrl = "/OrderNotification(AUFNR='" + oDataNotif.AUFNR + "',VORNR='" + oDataNotif.VORNR + "',ARBID='" + oDataNotif.ARBID + "')";

			//Funcion success del update
			var fnSuccess = function (oData) {
				//Llamada a la funcion que guarda las modificaciones sobre la orden con sMode "ESPECIAL" = "PAUSE"
				that.saveOrder(sTypeEnd);
			};
			//Funcion error del updata
			var fnError = function (error) {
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

			HanaConnections.updateHana(sUrl, oUpdate, fnSuccess, fnError);
		},

		closeDialogOperation: function () {
			oOperationCreation.close();
		},

		/**
		 * Funcion para abrir el dialgo de notificaciones de ordenes
		 * Configura la visibilidad de los campos en funcion del tipo de orden
		 **/
		openFinishDialog: function (oEvent) {
			sFinishAction = action;
			//that.setInitialDialog();

			//Setamos titulos en la cabecera según la accion a realizar
			if (sFinishAction === "pause") {
				//Pausa
				oView.byId("OperationFinishDialog").setTitle(Utils.geti18n(that, "tltPauseOperation"));
			} else if (sFinishAction === "complete") {
				//Finalizar
				oView.byId("OperationFinishDialog").setTitle(Utils.geti18n(that, "tltFinishOperation"));
			} else if (sFinishAction === "uncomplete") {
				//Finalizar con trabajos pendientes
				oView.byId("OperationFinishDialog").setTitle(Utils.geti18n(that, "tltUnfinishOperation"));
			}

			//Limpiamos posibles estados de error de los campos arrastrados de otras validaciones
			oView.byId("idNotificationTxt").setValueState(sap.ui.core.ValueState.None);
			oView.byId("idCauseTxt").setValueState(sap.ui.core.ValueState.None);

			oView.byId("idActivityCode").setValueState(sap.ui.core.ValueState.None);
			oView.byId("idSintGroup").setValueState(sap.ui.core.ValueState.None);
			oView.byId("idSintCode").setValueState(sap.ui.core.ValueState.None);
			oView.byId("idCauseGroup").setValueState(sap.ui.core.ValueState.None);
			oView.byId("idCauseCode").setValueState(sap.ui.core.ValueState.None);

			//Visibilidad por defecto de los campos para la posicion y de la parada
			oView.byId("idPosition").setVisible(false);
			oView.byId("idStopDate").setVisible(false);
			oView.byId("TPMaction").setVisible(false);
			oView.byId("idEndOpeDate").setDateValue();
			oView.byId("idEndOpeHour").setDateValue();

			//Visibilidad de campos para los dos tipos de finalizacion por el tipo de orden
			var oOrder = oView.getModel("OrderDetail").getData();
			//FJGS BRL HQ00003317 añado todos los tipos nuevos que lo ven
			if ((oOrder.Auart === "PM10" || oOrder.Auart === "PM02" || oOrder.Auart === "PM04" || oOrder.Auart === "PM09" || oOrder.Auart ===
					"PM07") && sFinishAction === "complete") {
				oView.byId("idPosition").setVisible(true);
				//FJGS BRL HQ00003317 controlo los grupos para cada tipo de orden
				oView.byId("idActivityGroupForm").setVisible(false);
				oView.byId("idActivityCodeForm").setVisible(false);
				oView.byId("idSintGroupForm").setVisible(false);
				oView.byId("idSintCodeForm").setVisible(false);
				oView.byId("idCauseGroupForm").setVisible(false);
				oView.byId("idCauseCodeForm").setVisible(false);
				oView.byId("idCauseTextForm").setVisible(false);
				if (!(oOrder.Auart === "PM02" && (oOrder.Qmart === "T1" || oOrder.Qmart === "T2"))) { //FJGS lo ven todos excepto los PM02 que vienen de un aviso T1 o T2
					oView.byId("idActivityGroupForm").setVisible(true);
					oView.byId("idActivityCodeForm").setVisible(true);
				}

				if (myTPMAlert !== null) { //FJGS opción de cierre si está tpm activo y es una tarjeta
					oView.byId("TPMaction").setVisible(true);
				}

				if (oOrder.Auart === "PM02" || oOrder.Auart === "PM10") { //FJGS lo ven los PM02 y PM10
					oView.byId("idSintGroupForm").setVisible(true);
					oView.byId("idSintCodeForm").setVisible(true);
				}
				if (oOrder.Auart === "PM10") { //FJGS lo ven solo los PM10
					oView.byId("idCauseGroupForm").setVisible(true);
					oView.byId("idCauseCodeForm").setVisible(true);
					oView.byId("idCauseTextForm").setVisible(true);
				}

				//Para los casos donde hay varias opciones de picklist, aseguro cargar la correcta
				if (oOrder.Auart === "PM04") {
					this.setBindingFilter("idActivityGroup", "PM0001", "EXT_CODE"); //TEMPORAL!!!! tiene que ser PM0001
				}
				if (oOrder.Auart === "PM09") {
					this.setBindingFilter("idActivityGroup", "PM0003", "EXT_CODE");
				}

			}

			if (oOrder.Auart === "PM10" && sFinishAction === "complete" && oOrder.Qmart === "R1") {
				oView.byId("idStopDate").setVisible(true);

				if (fehaFinParada !== null && fehaFinParada !== "00000000") {
					var oDateFin = formatter.dateTimeSAPToObjectDate(fehaFinParada, horaFinParada);
					oView.byId("idEndOpeDate").setDateValue(new Date(oDateFin));
				} else {
					oView.byId("idEndOpeDate").setDateValue(new Date());
				}
				if (horaFinParada !== null && horaFinParada !== "000000") {
					var oDateFin = formatter.dateTimeSAPToObjectDate(fehaFinParada, horaFinParada);
					oView.byId("idEndOpeHour").setDateValue(new Date(oDateFin));
				} else {
					oView.byId("idEndOpeHour").setDateValue(new Date());
				}
				oView.byId("idEndOpeDate").setDateValue(new Date());

				oView.byId("idEndOpeDate").setMaxDate(new Date());
			}
			
			//JRLM Funcionalidad para introducir manualmente fecha de comienzo y finalizacion de la operacion
			oView.byId("idStartDatePicker").setDateValue(oView.getModel("OrderNotif").getData()[0].START_DATE);
			oView.byId("idEndDatePicker").setDateValue(new Date());
			
			oOperationFinishDialog.open();
		},

		onEndOperationTotal: function (oEvent) {
			sFinishAction = action;
			that.setInitialDialog();

			if (sFinishAction === "pause") {
				oView.byId("OperationFinishDialog").setTitle(Utils.geti18n(that, "tltPauseOperation"));
			} else if (sFinishAction === "complete") {
				oView.byId("OperationFinishDialog").setTitle(Utils.geti18n(that, "tltFinishOperation"));
				var oOrder = oView.getModel("OrderDetail").getData();

				if (oOrder.orderType === "PM10" || oOrder.orderType === "PM02")
					oView.byId("idPosition").setVisible(true);
				if (oOrder.orderType === "PM10") {
					oView.byId("idStopDate").setVisible(true);
					oView.byId("idEndOpeDate").setDateValue(new Date());
					oView.byId("idEndOpeHour").setDateValue(new Date());
				}
			} else if (sFinishAction === "uncomplete") {
				oView.byId("OperationFinishDialog").setTitle(Utils.geti18n(that, "tltUnfinishOperation"));
			}

			oOperationFinishDialog.open();
		},

		setInitialDialog: function () {
			oView.byId("idEndForm").setVisible(true);
			oView.byId("idEndMessage").setVisible(false);
			oView.byId("idBtnAcceptFin").setVisible(true);
			oView.byId("idBtnFinishFin").setVisible(false);
			oView.byId("idStopDate").setVisible(false);
			oView.byId("idPosition").setVisible(false);
		},
		
		checkCompleteFormBreakdown: function(){
			var boolCheck = true;
			if(oView.getModel("OrderDetail").getData().Qmart === "R1" &&  oView.getModel("visbleModelPhen").getData().mode === true){
				if(oView.getModel("breakdownModel").getData().COMPLETED === ""){
					boolCheck = false;	
				} else{
					boolCheck = true;	
				}
			} else{
				boolCheck = true;	
			}
			return boolCheck;
		},

		handleEndSubmit: function () {
			if(this.checkCompleteFormBreakdown() === false){
				MessageBox.show(Utils.geti18n(that, "msgShouldCompletedBreakdownFile"), {
				    icon: MessageBox.Icon.ERROR,
				    actions: [MessageBox.Action.CLOSE],
				    onClose: function (oAction) {
						
							oBreakdownDialog.open();
							breakDownArrayCheckBox = ["newStandarsBreakdownMA","newStandarsBreakdownPM","visualAidsBreakdown","visualPokaYokeBreakdown","OPLsBreakdown","otherBreakdown"];
							oView.byId("newStandarsBreakdownMA").setSelected(false);
							oView.byId("newStandarsBreakdownPM").setSelected(false);
							oView.byId("visualAidsBreakdown").setSelected(false);
							oView.byId("visualPokaYokeBreakdown").setSelected(false);
							oView.byId("OPLsBreakdown").setSelected(false);
							oView.byId("otherBreakdown").setSelected(false);
							oView.byId("idCommentBreakdown").setValue("");
							oView.byId("idResponsibleBreakdownForm").setSelectedKey("");
							oView.byId("idDatePickerBreakdown").setValue("");
						
					},
				    contentWidth: "20%"
				});
				
			} else{
				var oDataNotif = oView.getModel("NotifOper").getData();
				
				//JRLM cambio, aqui añadir comprobacion para ver si la fecha de fin es distinta de la inical o añadirlo en evento en el datepicker
				
				if(oView.byId("idStartDatePicker").getDateValue().getTime() > oView.byId("idEndDatePicker").getDateValue().getTime()){
				    MessageBox.show(Utils.geti18n(that, "msgErrorDateStop"), {
				    icon: MessageBox.Icon.ERROR,
				    title: Utils.geti18n(that, "statusError"),
				    actions: [MessageBox.Action.CLOSE],
				    contentWidth: "20%"
				});
					return;
				}
				if(oView.byId("idStartDatePicker").getDateValue().getTime() > new Date() || oView.byId("idEndDatePicker").getDateValue().getTime() > new Date()){
				    MessageBox.show(Utils.geti18n(that, "msgErrorDateStopFuture"), {
				    icon: MessageBox.Icon.ERROR,
				    title: Utils.geti18n(that, "statusError"),
				    actions: [MessageBox.Action.CLOSE],
				    contentWidth: "20%"
				});
					return;
				}
	
				//Comprobamos campos obligatorios según la accion a realizar
				if (!this.checkMandatoyFinsih(sFinishAction)) {
					return;
				}
	
				if (sFinishAction === "pause") {
					this._handleMessageBoxOpen(Utils.geti18n(this, "msgPauseOperation", [oDataNotif.Vornr]), "warning", this.pauseOperation);
				} else if (sFinishAction === "complete") {
					this._handleMessageBoxOpen(Utils.geti18n(this, "msgEndCompleteOperation", [oDataNotif.Vornr]), "warning", this.endCompleteOperation);
				} else if (sFinishAction === "uncomplete") {
					this._handleMessageBoxOpen(Utils.geti18n(this, "msgEndPartialOperation", [oDataNotif.Vornr]), "warning", this.endPartialOperation);
				}
			}
		},

		/**
		 * Verificamos que los campos de texto notificación y texto causa esten completos para evitar errores en backend
		 **/
		checkMandatoyFinsih: function (sFinishAction) {
			var boolRet = true;
			//texto notificación
			var oInputNotifTxt = this.byId("idNotificationTxt");
			if (oInputNotifTxt.getValue() === "") {
				oInputNotifTxt.setValueState(sap.ui.core.ValueState.Error);
				boolRet = false;
			} else {
				oInputNotifTxt.setValueState(sap.ui.core.ValueState.None);
			}

			var oOrder = oView.getModel("OrderDetail").getData();
			if ((oOrder.Auart === "PM02" || oOrder.Auart === "PM10") && sFinishAction === "complete") {
				//texto causa
				var oInputCauseTxt = this.byId("idCauseTxt");
				if (this.byId("idCauseTextForm").getVisible() && oInputCauseTxt.getValue() === "") {
					oInputCauseTxt.setValueState(sap.ui.core.ValueState.Error);
					boolRet = false;
				} else {
					oInputCauseTxt.setValueState(sap.ui.core.ValueState.None);
				}
			}

			//FJGS compruebo codigo y grupo
			if (this.byId("idActivityGroup").getSelectedKey() !== "" && this.byId("idActivityCode").getSelectedKey() == "") {
				boolRet = false;
				this.byId("idActivityCode").setValueState(sap.ui.core.ValueState.Error)
			} else {
				this.byId("idActivityCode").setValueState(sap.ui.core.ValueState.None)
			}
			/*if(this.byId("idSintGroup").getSelectedKey() !== ""  && this.byId("idSintCode").getSelectedKey() == ""){
				boolRet = false;
				this.byId("idSintCode").setValueState(sap.ui.core.ValueState.Error)
			}else{
				this.byId("idSintCode").setValueState(sap.ui.core.ValueState.None)
			}
			if (this.byId("idCauseGroup").getSelectedKey() !== ""  && this.byId("idCauseCode").getSelectedKey() == ""){
				boolRet = false;
				this.byId("idCauseCode").setValueState(sap.ui.core.ValueState.Error)
			}else{
				this.byId("idCauseCode").setValueState(sap.ui.core.ValueState.None)
			}*/

			//FJGS solo compruebo si su formulario es visible
			if (this.byId("idPosition").getVisible()) {

				if (this.byId("idCauseCodeForm").getVisible() && this.byId("idCauseCode").getSelectedKey() === "") {
					boolRet = false;
					this.byId("idCauseCode").setValueState(sap.ui.core.ValueState.Error)
				} else {
					this.byId("idCauseCode").setValueState(sap.ui.core.ValueState.None)
				}
				if (this.byId("idSintCodeForm").getVisible() && this.byId("idSintCode").getSelectedKey() === "") {
					boolRet = false;
					this.byId("idSintCode").setValueState(sap.ui.core.ValueState.Error)
				} else {
					this.byId("idSintCode").setValueState(sap.ui.core.ValueState.None)
				}

				if (this.byId("idSintGroupForm").getVisible() && this.byId("idSintGroup").getSelectedKey() === "") {
					boolRet = false;
					this.byId("idSintGroup").setValueState(sap.ui.core.ValueState.Error)
				} else {
					this.byId("idSintGroup").setValueState(sap.ui.core.ValueState.None)
				}
				if (this.byId("idCauseGroupForm").getVisible() && this.byId("idCauseGroup").getSelectedKey() === "") {
					boolRet = false;
					this.byId("idCauseGroup").setValueState(sap.ui.core.ValueState.Error)
				} else {
					this.byId("idCauseGroup").setValueState(sap.ui.core.ValueState.None)
				}
				//FJGS TPM
				if (this.byId("TPMaction").getVisible() && this.byId("idResolutionAction").getSelectedKey() === "") {
					boolRet = false;
					this.byId("idResolutionAction").setValueState(sap.ui.core.ValueState.Error)
				} else {
					this.byId("idResolutionAction").setValueState(sap.ui.core.ValueState.None)
				}

				if (this.byId("idStopDate").getVisible()) {

					if (this.byId("idEndOpeDate").getDateValue() == null) {
						boolRet = false;
						this.byId("idEndOpeDate").setValueState(sap.ui.core.ValueState.Error)
					} else {
						this.byId("idEndOpeDate").setValueState(sap.ui.core.ValueState.None)
					}
					//FJGS compruebo el caso de que sea fecha de hoy con hora superior
					if (this.byId("idEndOpeHour").getDateValue() == null || (this.byId("idEndOpeDate").getDateValue().toLocaleDateString() === new Date()
							.toLocaleDateString() && (this.byId("idEndOpeHour").getDateValue().getHours() > new Date().getHours() || (this.byId(
									"idEndOpeHour").getDateValue().getHours() == new Date().getHours() && this.byId("idEndOpeHour").getDateValue().getMinutes() >
								new Date().getMinutes())))) {
						boolRet = false;
						this.byId("idEndOpeHour").setValueState(sap.ui.core.ValueState.Error)
					} else {
						this.byId("idEndOpeHour").setValueState(sap.ui.core.ValueState.None)
					}

				}
			}

			return boolRet;
		},

		handleFinishSubmit: function () {
			oOperationFinishDialog.close();
		},

		handleEndCancel: function () {
			oOperationFinishDialog.close();
		},

		openAssign: function () {
			oOperationAssignDialog.open();
			//Limpiamos los campos
			this.byId("idAssignOpWork").setSelectedKey("");
			this.byId("idAssignOpWork").setValueState(sap.ui.core.ValueState.None);
			//Verificamos el rol del usuario para asignar automaticamente el centro de trabajo o no
			if (oDataUser.jobfunction === "TM") {
				//Setamos el puesto de trabajo del usuario en el combo (no editable)
				this.byId("idAssignOpWork").setSelectedKey(oDataUser.workspace[0]);
			}
		},

		closeAssign: function () {
			oOperationAssignDialog.close();
		},

		/*****  SPARE PARTS *****/
		onSparePartsSelectionChange: function (oEvent) {
			//Se verifica si la orden está en un estado editable
			if (!this.isEditableOrder()) return;

			//Verificamos si la seleccion es del usuario y no vien de otro metodo (clearSelections)
			if (!oEvent.getParameter("userInteraction"))
				return;

			if (oView.byId("tbSpareParts").getSelectedIndices().length === 1 && oView.byId("tbSpareParts").getSelectedIndices() === oEvent.getParameter(
					"rowIndex")) {
				oView.byId("tbSpareParts").setSelectedIndex(oEvent.getParameter("rowIndex"));
			} else if (oView.byId("tbSpareParts").getSelectedIndices().length > 1) {
				oView.byId("tbSpareParts").setSelectedIndex(oEvent.getParameter("rowIndex"));
			}

			oSelectedSparePart = oView.byId("tbSpareParts").getModel("OrderDetail").getData().OrdenToMaterial.results[oEvent.getParameter(
				"rowIndex")];
			//Configuramos botonera inferior dependiendo de la seleccion (o no seleccion) de los materiales
			if (oView.byId("tbSpareParts").getSelectedIndices().length === 0 || oView.byId("tbSpareParts").getSelectedIndices().length === -1) {
				oView.getModel("Mode").getData()["modeSpareButtons"] = "btnBook,btnApply";
			} else if (oSelectedSparePart.Postp === "L" && oSelectedSparePart.Enmng === "0.0") {
				oView.getModel("Mode").getData()["modeSpareButtons"] = "btnConsume,btnCancel";
			} else if (oSelectedSparePart.Postp === "L" && oSelectedSparePart.Enmng !== "0.0" && oSelectedSparePart.Enmng !==
				oSelectedSparePart.Bdmng) {
				oView.getModel("Mode").getData()["modeSpareButtons"] = "btnConsume";
			} else {
				oView.getModel("Mode").getData()["modeSpareButtons"] = "";
			}

			if (oView.byId("tbSpareParts").getSelectedIndices().length > 0 &&
				oSelectedSparePart.Ebeln === "" && oSelectedSparePart.Ebelp === "00000" && !(oSelectedSparePart.Bdmng > 0 && oSelectedSparePart.Enmng >
					0))
				oView.getModel("Mode").getData()["modeSpareButtons"] = oView.getModel("Mode").getData()["modeSpareButtons"] + ",btnCancel";
			oView.getModel("Mode").refresh();
		},

		/**
		 * Funcion que abre el dialgo para consumir un MATERIAL YA REGISTRADO EN SAP
		 **/
		openConsume: function (oEvent) {
			oSparePartsConsumeDialog.open();
			//Setamos modo en el que se ejecutará el dialogo (utilizado en distintas casuisticas)
			this._modeConsume = "CM";
			//Seteamos titulo
			var sTitle = oEvent.getSource().data("title");
			var sLabel = oEvent.getSource().data("label");
			oView.byId("SparePartsConsumeDialog").setTitle(sTitle);
			oView.byId("SparePartsConsumeLbl").setLabel(sLabel);
			//Seteamos unidad desde la fila seleccionada (ojo, desde variable global)
			oView.byId("idConsumeUnit").setValue(oSelectedSparePart.Meins);
			//Limpiamos posible errores de formato en el numero del input
			oView.byId("idConsumeQuantity").setValue("");
			oView.byId("idConsumeQuantity").setValueState(sap.ui.core.ValueState.None);
		},

		/**
		 * Funcion que abre el dialogo para solicitar un MATERIAL (desde el dialgo de búsqueda)
		 **/
		handleRequestSearch: function (oEvent) {
			oSparePartsConsumeDialog.open();
			//Setamos modo en el que se ejecutará el dialogo (utilizado en distintas casuisticas)
			this._modeConsume = "SOLI";
			//Seteamos titulo
			var sTitle = oEvent.getSource().data("title");
			var sLabel = oEvent.getSource().data("label");
			oView.byId("SparePartsConsumeDialog").setTitle(sTitle);
			oView.byId("SparePartsConsumeLbl").setLabel(sLabel);
			//Seteamos unidad desde la fila seleccionada (ojo, desde variable global)
			oView.byId("idConsumeUnit").setValue(oSelectedSparePart.MEINS);
			//Limpiamos posible errores de formato en el numero del input
			oView.byId("idConsumeQuantity").setValue("");
			oView.byId("idConsumeQuantity").setValueState(sap.ui.core.ValueState.None);
		},

		/**
		 * Funcion que abre el dialogo para reservar y consumir un MATERIAL (desde el dialgo de búsqueda)
		 **/
		handleCosumSearch: function (oEvent) {
			oSparePartsConsumeDialog.open();
			//Setamos modo en el que se ejecutará el dialogo (utilizado en distintas casuisticas)
			this._modeConsume = "MT&CM";
			//Seteamos titulo
			var sTitle = oEvent.getSource().data("title");
			var sLabel = oEvent.getSource().data("label");
			oView.byId("SparePartsConsumeDialog").setTitle(sTitle);
			oView.byId("SparePartsConsumeLbl").setLabel(sLabel);
			//Seteamos unidad desde la fila seleccionada (ojo, desde variable global)
			oView.byId("idConsumeUnit").setValue(oSelectedSparePart.MEINS);
			//Limpiamos posible errores de formato en el numero del input
			oView.byId("idConsumeQuantity").setValue("");
			oView.byId("idConsumeQuantity").setValueState(sap.ui.core.ValueState.None);
		},

		/**
		 * Funcion que abre el dialogo para reservar un MATERIAL (desde el dialgo de búsqueda)
		 **/
		handleReserveSearch: function (oEvent) {
			oSparePartsConsumeDialog.open();
			//Setamos modo en el que se ejecutará el dialogo (utilizado en distintas casuisticas)
			this._modeConsume = "MT";
			//Seteamos titulo
			var sTitle = oEvent.getSource().data("title");
			var sLabel = oEvent.getSource().data("label");
			oView.byId("SparePartsConsumeDialog").setTitle(sTitle);
			oView.byId("SparePartsConsumeLbl").setLabel(sLabel);
			//Seteamos unidad desde la fila seleccionada (ojo, desde variable global)
			oView.byId("idConsumeUnit").setValue(oSelectedSparePart.MEINS);
			//Limpiamos posible errores de formato en el numero del input
			oView.byId("idConsumeQuantity").setValue("");
			oView.byId("idConsumeQuantity").setValueState(sap.ui.core.ValueState.None);
		},

		handleConsumeSubmit: function (oEvent) {
			//En funcion del modo instanciado, realizaremos un proceso u otro
			switch (this._modeConsume) {
			case "CM":
				//Consumo de material desde el detalle de la orden (el material ya está en sap)
				this.consumeSAPMaterial(oEvent);
				break;
			case "MT":
				//Reservar un material no registrado en SAP desde la ventana de dialogo
				this.reserveSAPMaterial(oEvent);
				break;
			case "MT&CM":
				//Consumir y reservar un material no registrado en SAP desde la ventana de dialogo
				this.consumReserveSAPMaterial(oEvent);
				break;
			case "SOLI":
				//Solicitamos un material
				this.consumRequestSAPMaterial(oEvent);
				break;
			}
		},

		/**
		 * Funcion que encapsula el procedimiento para consumir un material ya reservado en sap
		 * NOTA: Desde vista de detalle de la orden
		 **/
		consumeSAPMaterial: function (oEvent) {
			var oInputCant = oView.byId("idConsumeQuantity");
			//Verificamos si el formato (dado por el state value del input) es el correcto
			if (oInputCant.getValueState() === sap.ui.core.ValueState.Error) {
				//El formato de la cantidad no es el correcto, avisamos y no continuamos con la accion
				MessageToast.show(Utils.geti18n(that, 'msgErrorFormataQuantity'));
				return;
			}
			//Verificamos si la cantidad a consumir es menor o igual a la cantidad reservada (más la ya consumida)
			var nTotCantAvaible = parseFloat(oSelectedSparePart.Bdmng) - parseFloat(oSelectedSparePart.Enmng);
			if (parseFloat(oInputCant.getValue()) <= nTotCantAvaible) {
				//La cantidad es menor o igual a la reservada para el material, podemos consumir
				this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmConsum", oInputCant.getValue()), "warning", this.consumeMaterial);
			} else {
				//La cantidad a reservar es superior a la reservada
				var nCant = formatter.formatCantValue(nTotCantAvaible, oSelectedSparePart.Meins);
				MessageBox.error(Utils.geti18n(that, 'msgErrorQuantityConsum', [nCant]));
			}
		},

		/**
		 * Funcion que encapsula el procedimiento para reservar y consumir un material en sap
		 * NOTA: Desde vista de detalle de la orden
		 **/
		consumReserveSAPMaterial: function (oEvent) {
			var oInputCant = oView.byId("idConsumeQuantity");
			//Verificamos si el formato (dado por el state value del input) es el correcto
			if (oInputCant.getValueState() === sap.ui.core.ValueState.Error) {
				//El formato de la cantidad no es el correcto, avisamos y no continuamos con la accion
				MessageToast.show(Utils.geti18n(that, 'msgErrorFormataQuantity'));
				return;
			}
			//Verificamos si la cantidad a reservar es menor o igual a la cantidad disponible
			if (parseFloat(oInputCant.getValue()) <= parseFloat(oSelectedSparePart.LABST)) {
				//La cantidad es menor o igual a la disponible, podemos reservar
				this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmConsum", oInputCant.getValue()), "warning", this.consumeMaterial);
			} else {
				//La cantidad a reservar es superior a la disponible
				var nCant = formatter.formatCantValue(oSelectedSparePart.LABST, oSelectedSparePart.MEINS);
				MessageBox.error(Utils.geti18n(that, 'msgErrorQuantityConsum', [nCant]));
			}
		},

		/**
		 * Funcion que encapsula el procedimiento para reservar un material en sap
		 * NOTA: Desde vista de detalle de la orden
		 **/
		reserveSAPMaterial: function (oEvent) {
			var oInputCant = oView.byId("idConsumeQuantity");
			//Verificamos si el formato (dado por el state value del input) es el correcto
			if (oInputCant.getValueState() === sap.ui.core.ValueState.Error) {
				//El formato de la cantidad no es el correcto, avisamos y no continuamos con la accion
				MessageToast.show(Utils.geti18n(that, 'msgErrorFormataQuantity'));
				return;
			}
			//Verificamos si la cantidad a reservar es menor o igual a la cantidad disponible
			if (parseFloat(oInputCant.getValue()) <= parseFloat(oSelectedSparePart.LABST)) {
				//La cantidad es menor o igual a la disponible, podemos reservar
				this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmReserve", oInputCant.getValue()), "warning", this.consumeMaterial);
			} else {
				//La cantidad a reservar es superior a la disponible
				var nCant = formatter.formatCantValue(oSelectedSparePart.LABST, oSelectedSparePart.MEINS);
				MessageBox.error(Utils.geti18n(that, 'msgErrorQuantityReserve', [nCant]));
			}
		},

		/**
		 * Funcion que encapsula el procedimiento para solicitar un material en sap
		 * NOTA: Desde vista de detalle de la orden
		 **/
		consumRequestSAPMaterial: function (oEvent) {
			var oInputCant = oView.byId("idConsumeQuantity");
			//Verificamos si el formato (dado por el state value del input) es el correcto
			if (oInputCant.getValueState() === sap.ui.core.ValueState.Error) {
				//El formato de la cantidad no es el correcto, avisamos y no continuamos con la accion
				MessageToast.show(Utils.geti18n(that, 'msgErrorFormataQuantity'));
				return;
			}
			this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmRequest", oInputCant.getValue()), "warning", this.consumeMaterial);
		},

		/**
		 * Funcion que inicia el proceso de consumir un material ya reservado
		 **/
		consumeMaterial: function () {
			//NOTA: usamos variable del contexto ya que se puede consumir el material de distintas maneras
			//- CM: consumir material ya reservado
			//- MT: reservar material 
			//- RM&CM: reservar y consumir un material (desde la ventana de dialogo)
			that.saveOrder(that._modeConsume);
		},

		/**
		 * Boton para cancelar el material
		 **/
		onCancelMaterial: function () {
			//Guardamos en variable global fila seleccionada
			this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmCancelMat"), "warning", this.cancelMaterial);
		},

		/**
		 * Funcion que inicia el proceso de anular un material 
		 **/
		cancelMaterial: function () {
			that.saveOrder("AM");
		},

		handleConsumeCancel: function (oEvent) {
			oSparePartsConsumeDialog.close();
		},

		/*   Botón reservar */
		openSearchMaterial: function (oEvent) {
			//Carga de picklist asociadas a los dialogos de la gestion de materiales
			Utils.checkAndLoadPicklists([{
				code: "GAR",
				table: "Picklists"
			}, {
				code: "US",
				table: "Picklists"
			}, {
				code: "AL",
				table: "Picklists"
			}], this);

			//NOTA: almacenamos en variable global la accion que estamos realizado
			sSparePartAction = oEvent.getSource().data("sparePartAction");
			//Confuguramos el titulo
			oView.byId("SearchSpareDialog").setTitle(Utils.geti18n(that, "titleSearchFilters"));
			//Configuramos visibilidad de botones
			if (sSparePartAction === "apply") {
				oView.byId("btnNoRegistered").setVisible(true);
				//Setamos el modo, en la solicitud solo habra "uno"
				this._mode = "SOLI";
			} else {
				//NOTA: seteamos modo general de RESERVAS porque al entrar desde el boton "Reservar" se puede hacer mas de uno
				this._mode = "RESE";
				oView.byId("btnNoRegistered").setVisible(false);
			}

			oSearchSpare.open();
			//Configuracion de las opciones
			oView.byId("idSearchMaterialButtons").setVisible(true);
			oView.byId("idFormSearchMaterial").setVisible(false);
			oView.byId("idFormSearchNoMaterial").setVisible(false);
			oView.byId("idSparePartsSearch").setVisible(false);
			oView.byId("idFormSearchMaterial").setExpanded(true);
			this.setInitialUploader();

		},

		closeMaterialDialog: function () {
			oView.getModel("Mode").getData()["modeReplacementButtons"] = "";
			oView.getModel("Mode").getData()["modeOperationButtons"] = "";
			oView.getModel("Mode").getData()["modeSpareButtons"] = "btnBook,btnApply";
			//Limpiamos seleccion de la tabla
			oView.byId("tbSpareParts").clearSelection();
			oView.getModel("Mode").refresh();
			oSearchSpare.close();
		},

		/**
		 * Busqueda de material
		 **/
		searchMaterial: function () {
			oView.byId("idSearchMaterialButtons").setVisible(false);
			oView.byId("idFormSearchMaterial").setVisible(true);
			oView.byId("idFormSearchMaterial").setExpanded(true);
			//Setamos modelo limpio
			this.setCleanSearchMat();
			that.setVisibleSearchButtons(true);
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
		},

		searchNoMaterial: function () {
			//Mostramos formulario para crear el material
			oView.byId("idSearchMaterialButtons").setVisible(false);
			oView.byId("idFormSearchNoMaterial").setVisible(true);
			oView.byId("SearchSpareDialog").setTitle(Utils.geti18n(that, "tltNewMaterial"));
			oView.byId("idUploadCreateReqOrd").setVisible(true);
			//Configuramos botonera
			that.setVisibleSearchButtons(true);
			oView.getModel("Mode").getData()["modeReplacementButtons"] = "btnNewMaterial";
			oView.getModel("Mode").refresh();
			//Setamos modelo limpio en el formulario
			var oDataOrder = oView.getModel("OrderDetail").getData();
			var oNewMaterial = {
				Aufnr: oDataOrder.Aufnr,
				Bdmng: "",
				Enmng: "0.000",
				Estado: "",
				Lgobe: "",
				Lgort: "",
				Lgpbe: "",
				Matnr: "",
				Meins: "UN",
				Postp: "N", //Hardcodeamos
				Potx1: "",
				Ptext: "",
				Rsnum: "",
				Rspos: "",
				Spras: "",
				Gpreis: "",
				Matkl: "",
				Ekgrp: ""
			};
			var oModel = new JSONModel(oNewMaterial);
			oView.setModel(oModel, "NewMaterial");
			oModel.refresh();
			//Setamos en el desplegable del grupo de compras solo los valores parametrizados en el usuario
			this.setModelGroup();
			//Limpiamos posibles state value de validaciones anteriores
			this.cleanStateNewMatForm();
		},

		/**
		 * Funcion que setea en el desplegable de grupos de compra del formulario de solicitar material no 
		 * registrado los valores parametrizados del usuario
		 **/
		setModelGroup: function () {
			var aGroups = [];
			//Recorremos los grupos parametrizados para formar el modelo
			for (var i in oDataUser.group) {
				var oItem = {
					key: oDataUser.group[i],
					text: oDataUser.groupname[i]
				};
				aGroups.push(oItem)
			}
			var oModel = new JSONModel(aGroups);
			oView.setModel(oModel, "UserGcom");
			oModel.refresh;
		},

		/**
		 * Funcion para limpiar los estados de los campos del formulario para crear solicitar 
		 * un material no registrado
		 **/
		cleanStateNewMatForm: function () {
			oView.byId("idCreationBdmng").setValueState(sap.ui.core.ValueState.None);
			oView.byId("idCreationMaktxt").setValueState(sap.ui.core.ValueState.None);
			oView.byId("idCreationMatkl").setValueState(sap.ui.core.ValueState.None);
			oView.byId("idCreationMeins").setValueState(sap.ui.core.ValueState.None);
			oView.byId("idCreationEkgrp").setValueState(sap.ui.core.ValueState.None);
		},

		/**
		 * Funcion que verifica e inicia el proceso para solicitar un material no registrado
		 **/
		handleNewMaterial: function () {
			var checkData = true;
			//@TODO: encapsular en una funcion
			//Validacion de los campos de la pantalla
			var oInputMaktxt = oView.byId("idCreationMaktxt");
			if (oInputMaktxt.getValue() !== "") {
				oInputMaktxt.setValueState(sap.ui.core.ValueState.None);
			} else {
				oInputMaktxt.setValueState(sap.ui.core.ValueState.Error);
				checkData = false;
			}

			var oInputBdmng = oView.byId("idCreationBdmng");
			if (oInputBdmng.getValue() !== "" && oInputBdmng.getValueState !== (sap.ui.core.ValueState.Error)) {
				oInputBdmng.setValueState(sap.ui.core.ValueState.None);
			} else {
				oInputBdmng.setValueState(sap.ui.core.ValueState.Error);
				checkData = false;
			}

			var oInputMatkl = oView.byId("idCreationMatkl");
			if (oInputMatkl.getSelectedKey() !== "") {
				oInputMatkl.setValueState(sap.ui.core.ValueState.None);
			} else {
				oInputMatkl.setValueState(sap.ui.core.ValueState.Error);
				checkData = false;
			}

			var oInputMeins = oView.byId("idCreationMeins");
			if (oInputMeins.getSelectedKey() !== "") {
				oInputMeins.setValueState(sap.ui.core.ValueState.None);
			} else {
				oInputMeins.setValueState(sap.ui.core.ValueState.Error);
				checkData = false;
			}

			var oInputEkgrp = oView.byId("idCreationEkgrp");
			if (oInputEkgrp.getSelectedKey() !== "") {
				oInputEkgrp.setValueState(sap.ui.core.ValueState.None);
			} else {
				oInputEkgrp.setValueState(sap.ui.core.ValueState.Error);
				checkData = false;
			}

			//Establecemos modo en el que se ejecutara la funcion "saveOrder"
			this._modeConsume = "MEWMAT";

			var fnCallBack = function () {
				that.setAttachmentSolPed(0);
				//this.consumeMaterial
			};
			if (checkData) {
				this._handleMessageBoxOpen(Utils.geti18n(this, "msgConfirmNewMaterial", oInputBdmng.getValue()), "warning", fnCallBack);
			}
		},

		searchMaterialHana: function () {
			if (that.byId("idWarehouse").getSelectedKeys().length !== 0 || that.byId("idSparePartCode").getValue() !== "" ||
				that.byId("idSparePartDesc").getValue() !== "" || that.byId("idMaker").getValue() !== "" ||
				that.byId("idMakerRef").getValue() !== "" || that.byId("idLocationMaterial").getValue() !== "" ||
				that.byId("idStock").getSelected() === true) {

				var aFilter = this.getFiltersSearchMat();

				/*Funcion success de la busqueda en hana*/
				var fnSucess = function (oData) {
					oBusy.close();
					//Formamos modelo de la vista para la tabla de búsqueda
					var oModel = new JSONModel(oData.results);
					oView.setModel(oModel, "SparePartsSearch");
					oModel.refresh();
					//Configuracion de la visibilidad de elementos del dialogo despues de la búsqueda
					// STEF 17/06/2021 ini
					var oDataFilterMAKTX = oView.getModel("SearchMaterial").getData().MAKTX;
					var aFilter = []
					if (oDataFilterMAKTX) {
						if (oDataFilterMAKTX.includes("*")) {
							//Opcion de busqueda por asterisco
							var aSearch = oDataFilterMAKTX.split("*");
							var aDoubleFilter = [];
							for (var j in aSearch) {
								aDoubleFilter.push(new Filter("MAKTX", FilterOperator.Contains, aSearch[j]));
							}
							var oDoubleFilter = new sap.ui.model.Filter(aDoubleFilter, true);
							oView.byId("idSparePartsSearch").getBinding().filter(oDoubleFilter);
						} else {
							aFilter.push(new Filter("MAKTX", FilterOperator.Contains, oDataFilterMAKTX));
							oView.byId("idSparePartsSearch").getBinding().filter(aFilter);
						}

					} // STEF 17/06/2021 end

					oView.byId("idSparePartsSearch").setVisible(true);
					oView.byId("idSearchMaterialButtons").setVisible(false);
					oView.byId("idFormSearchMaterial").setExpanded(false);
					oView.byId("idFormSearchNoMaterial").setVisible(false);
					oView.byId("idSearch").setVisible(true);
					oView.getModel("Mode").getData()["modeReplacementButtons"] = "";
					oView.getModel("Mode").refresh();
					//Limpiamos posibles selecciones de la tabla 
					oView.byId("idSparePartsSearch").clearSelection();
				};
				/*Funcion error de la busqueda en hana*/
				var fnError = function (error) {
					oBusy.close();
				};

				//Llamada a hanna para recoger los valores
				oBusy.open();
				HanaConnections.readTable("/Material", fnSucess, fnError, aFilter, "", "");

			} else {
				MessageBox.warning(Utils.geti18n(that, 'msgErrorMaterialFilters'));
			}
		},

		setVisibleSearchButtons: function (bVisible) {
			oView.byId("idCancel").setVisible(bVisible);
			if (!bVisible) {
				oView.getModel("Mode").getData()["modeReplacementButtons"] = "";
			}
			//Si estamos búscando en modo solicitar no mostraremos el flag de stock - ST 22/06/2021 SE COMENENTA ESTA CONDICIÓN POR EVOLUTIVOS DE FRANCIA (Petición Felipe)
			/*if (this._mode === "SOLI") {
				oView.byId("idStock").setVisible(false);
				oView.byId("lblIdStock").setVisible(false);
			} else {
				oView.byId("idStock").setVisible(true);
				oView.byId("lblIdStock").setVisible(true);
			}*/
		},

		/**
		 * Funcion para formar el array de filtros para la busqueda de materiales en hana
		 * @return: array de filtros
		 **/
		getFiltersSearchMat: function () {
			var aFilter = [
				(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
			];

			//Si estamos en modo solicitar material solo mostraremos los que tengan stock a cero - ST 22/06/2021 SE COMENENTA ESTA CONDICIÓN POR EVOLUTIVOS DE FRANCIA (Petición Felipe)
			/*if (this._mode === "SOLI")
				aFilter.push((new Filter("LABST", FilterOperator.EQ, 0.0)));*/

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

		closeSearchMaterialForm: function () {
			oView.byId("SearchSpareDialog").setTitle(Utils.geti18n(that, "titleSearchFilters"));
			oView.byId("idSearchMaterialButtons").setVisible(true);
			oView.byId("idFormSearchMaterial").setVisible(false);
			oView.byId("idFormSearchNoMaterial").setVisible(false);
			oView.byId("idSparePartsSearch").setVisible(false);
			that.setInitialUploader();
			//oView.byId("idSearch").setVisible(true);
			that.setVisibleSearchButtons(false);
			oView.getModel("Mode").getData()["modeReplacementButtons"] = "";
			oView.getModel("Mode").refresh();
		},

		clearAllDialogFilters: function (oEvent) {
			var sDialogName = oEvent.getSource().data("dialogName");
			if (sDialogName === "SearchMaterialFilter") {
				oView.byId("idWarehouse").removeAllSelectedItems();
				oView.byId("idSparePartCode").setValue("");
				oView.byId("idSparePartDesc").setValue("");
				oView.byId("idMaker").removeAllSelectedItems();
				oView.byId("idMakerRef").removeAllSelectedItems();
				oView.byId("idLocationMaterial").removeAllSelectedItems();
				oView.byId("idStock").setSelected(false);
			}
		},

		onSparePartsReplacement: function (oEvent) {
			console.log(oEvent);
			if (oView.byId("idSparePartsSearch").getSelectedIndices().length === 1 && oView.byId("idSparePartsSearch").getSelectedIndices() ===
				oEvent.getParameter("rowIndex")) {
				oView.byId("idSparePartsSearch").setSelectedIndex(oEvent.getParameter("rowIndex"));
			} else if (oView.byId("idSparePartsSearch").getSelectedIndices().length > 1) {
				oView.byId("idSparePartsSearch").setSelectedIndex(oEvent.getParameter("rowIndex"));
			}

			//Verificamos si se muestra el boton de escaneo de codigo de barras para no machacarlo
			var sConfigButtons;
			if (oView.getModel("Mode").getData()["modeReplacementButtons"].includes("btnScanMaterial")) {
				//Se esta escaneando
				sConfigButtons = "btnScanMaterial,"
			} else {
				//No se esta escaneando 
				sConfigButtons = "";
			}

			//Recogemos elemento seleccionado
			//oSelectedSparePart = oView.byId("idSparePartsSearch").getModel("SparePartsSearch").getData()[oEvent.getParameter("rowIndex")];

			//FJGS esta linea a veces falla al no encontrar el parametro rowContext
			if (oEvent.getParameter("rowContext") == null) {
				return;
			}
			oSelectedSparePart = oEvent.getParameter("rowContext").getObject();
			//Verificamos modo y si hay seleccion para configurar botonera
			if (oView.byId("idSparePartsSearch").getSelectedIndices().length === 0) {
				//No hay fila seleccionada
				oView.getModel("Mode").getData()["modeReplacementButtons"] = sConfigButtons + "";
			} else if (this._mode === "SOLI" && oSelectedSparePart.MATNR !== undefined) {
				//Mostramos boton de solicitar
				oView.getModel("Mode").getData()["modeReplacementButtons"] = sConfigButtons + "btnApply";
			} else if (this._mode === "RESE" && oSelectedSparePart.MATNR !== undefined) {
				//Mostramos boton de reservar y consumir
				if (oDataUser.plantsReservation !== "No")
					oView.getModel("Mode").getData()["modeReplacementButtons"] = sConfigButtons + "btnConsume,btnBook";
				else
					oView.getModel("Mode").getData()["modeReplacementButtons"] = sConfigButtons + "btnConsume";
			}
			oView.getModel("Mode").refresh();
		},

		/**
		 * Funcion para ordenar las columnas de cantidad de la tabla de busqueda de materiales de reservas
		 * @sPropSort: valor para el tipo de orden (ASC: ascendente; DES: descendente)
		 **/
		onSortQuant: function (sPropSort) {
			//Instanciamos la tabla para agreagarle las funciones para ordenar
			var oTable = oView.byId("idSparePartsSearch");
			//Configuramos el "sorter"
			var oSorter = new sap.ui.model.Sorter("LABST", true);
			oSorter.fnCompare = sPropSort === "ASC" ? Utils.fnCompareAsc : Utils.fnCompareDes;
			oTable.getBinding('rows').sort(oSorter);
		},

		/**
		 * Funcion asociada al evento livechange del valor de la cantidad
		 **/
		onChangeCant: function (oEvent) {
			//En función del tipo de unidad validaremos que sea solamente numerico o no
			if (oSelectedSparePart.Meins === "UN")
				Utils.checkNumber(oEvent.getSource(), oEvent.getParameter("value"));
		},

		onChangeCantNewMat: function (oEvent) {
			//En función del tipo de unidad validaremos que sea solamente numerico o no
			if (oView.getModel("NewMaterial").getData().Meins === "UN")
				Utils.checkNumber(oEvent.getSource(), oEvent.getParameter("value"));
		},

		/*   Botón Solicitar */
		/*openBookMaterial: function(){
			if (!that.applyForMaterialDialog) {
				that.applyForMaterialDialog = new sap.m.Dialog({
					title: Utils.geti18n(that, "tltApplyMaterial"),
					contentWidth: "550px",
					contentHeight: "150px",
					content:  new sap.ui.layout.form.Form({
						layout: new sap.ui.layout.form.ResponsiveGridLayout({
							labelSpanXL: 4, labelSpanL:3, labelSpanM:4, labelSpanS:4, adjustLabelSpan:false,
							emptySpanXL:0, emptySpanL:4, emptySpanM:0, emptySpanS:0, columnsXL:0, columnsL:0,
							columnsM:2, singleContainerFullSize:false
						}),
						formContainers: new sap.ui.layout.form.FormContainer({
							formElements:[
								new sap.ui.layout.form.FormElement({label: Utils.geti18n(that, "lblQuantity"), 
									fields: [new sap.m.Input("idIptQuantity" , {value: "", enabled: true})] 
								}),
							]
						})
					}),
					endButton: new sap.m.Button({
						text: Utils.geti18n(that, "btnClose"),
						press: function () {
							that.applyForMaterialDialog.close();
						}.bind(that)
					})
				});
				

				//to get access to the global model
				that.getView().addDependent(this.applyForMaterialDialog);
			}

			that.applyForMaterialDialog.open();
		},
		
		closeBookMaterial: function(){
			that.applyForMaterialDialog.close();
		},*/

		// Visualizar botones
		showFooterButtons: function (oEvent) {
			//Miramos si la orden está en un estado editable
			if (!this.isEditableOrder()) {
				return;
			}

			//Fran 05/12/2022 Incidencia INC0319932
			if (oEvent.getParameters("section").section.getId().indexOf("idOrderDetail") !== -1 ||
				oEvent.getParameters("section").section.getId().indexOf("idNotifications") !== -1) {
				//if (oEvent.getSource().sDirectSectionId.indexOf("idOrderDetail") !== -1 || oEvent.getSource().sDirectSectionId.indexOf(
				//		"idNotifications") !== -1) {
				oView.getModel("Mode").getData()["modeOperationButtons"] = "";
				oView.getModel("Mode").getData()["modeSpareButtons"] = "";
				//FJGS si tiene STAT_SIST_COD = I0001 muestro el botón de liberar
				if (oView.getModel("OrderDetail").getData().StatSistCod.includes("I0001")) {
					oView.getModel("Mode").getData()["modeOperationButtons"] = "btnLiberateOrder";
				}
				if (oView.getModel("OrderDetail").getData().StatSistCod.includes("I0045")) {
					oView.getModel("Mode").getData()["modeOperationButtons"] = "btnOpenOrder";
				}
				//} else if (oEvent.getSource().sDirectSectionId.indexOf("idOrderOperations") !== -1) {
			} else if (oEvent.getParameters("section").section.getId().indexOf("idOrderOperations") !== -1) {
				oView.getModel("Mode").getData()["modeOperationButtons"] = "btnNewOperation";
				oView.getModel("Mode").getData()["modeSpareButtons"] = " ";
				//} else if (oEvent.getSource().sDirectSectionId.indexOf("idSpareParts") !== -1) {
			} else if (oEvent.getParameters("section").section.getId().indexOf("idSpareParts") !== -1) {
				oView.getModel("Mode").getData()["modeOperationButtons"] = "";
				//Verificamos si el modelo de planta admite reservas
				//if (oDataUser.plantsReservation !== "No"){
				//Modelo de planta admite reservas
				oView.getModel("Mode").getData()["modeSpareButtons"] = "btnBook,btnApply";
				/*}else{
					//Modelo de planta no admite reservas
					oView.getModel("Mode").getData()["modeSpareButtons"] = "btnApply";
				}*/
			};
			//Limpiamos seleccion de la tabla
			oView.byId("tbOperations").clearSelection();
			oView.byId("tbSpareParts").clearSelection();
			oView.getModel("Mode").refresh();
		},

		/*setSparePartsButtons: function(bVisible){
			oView.byId("btnBook").setVisible(bVisible);
			oView.byId("btnConsume").setVisible(bVisible);
			oView.byId("btnApply").setVisible(bVisible);
			oView.byId("btnCancel").setVisible(bVisible);
		},
		
		setOperationsButtons: function(bVisible){
			oView.byId("btnNewOperation").setVisible(bVisible);
			oView.byId("btnStart").setVisible(bVisible);
			oView.byId("btnEnd").setVisible(bVisible);
			oView.byId("btnAssign").setVisible(bVisible);
			oView.byId("btnSupport").setVisible(bVisible);
		},*/

		// Funcionalidad del Footer
		notifyStop: function () {
			oView.byId("idDetailPage").setSelectedSection(oView.byId("idStopTimes"));
		},

		/**** MEASUREMENT DOCUMENTS ****/
		getHistoryMeasurementDocuments: function (oEvent) {
			var oMeasureDocument = oEvent.getSource();
			//var sPath = oEvent.getSource().getParent().getBindingContext("OrderDetail").getPath();
			var sPath = oEvent.getParameter("rowBindingContext").getPath();
			var sPoint = oView.getModel("OrderDetail").getProperty(sPath).Point;
			var sDenomination = oView.getModel("OrderDetail").getProperty(sPath).Pttxt;

			var oPointInfo = {
				Point: sPoint,
				Pttxt: sDenomination
			};

			var oModel = new JSONModel(oPointInfo);
			oView.setModel(oModel, "PointInfo")

			/*var aHistoricPoints = oView.getModel("OrderDetail").getProperty("/OrdenToDocMedidaUltimos/results");
			var aHistoricSelected = aHistoricPoints.filter(function(a){
				return a.Point = sPoint;
			});*/

			// var aFilter = new Filter("Point", FilterOperator.EQ, sPoint);
			// oView.byId("idHistorical").getBinding("rows").filter([aFilter]);
			var modelHistory = oView.getModel("OrderDetail").getData().OrdenToDocMedida.results;
			var arrayHistoryMD = [];
			for(var i = 0; i < modelHistory.length; i++){
				if(sPoint === modelHistory[i].Point){
					arrayHistoryMD.push(modelHistory[i]);	
				}	
			}
			arrayHistoryMD = arrayHistoryMD.slice(0, 5);
			oView.setModel(new JSONModel(arrayHistoryMD), "historyMDModel");
			
			oMeasureDocumentHistoricalDialog.open();
		},

		closeHistoryMeasurementDocuments: function () {
			oMeasureDocumentHistoricalDialog.close();
		},

		//FILL IN DOCUMENT DATA

		setDataAndUser: function (oEvent) {
			var oMeasureDocument = oEvent.getSource();
			var sPath = oEvent.getSource().getBinding("value").getContext().getPath();
			var sValue = oEvent.getParameter("value");
			var sUser = oView.getModel("CurrentUser").getProperty("/user");
			
			var oDocument = oView.getModel("OrderDetail").getProperty(sPath);
			if((parseFloat(sValue) >= parseFloat(oDocument.Mrmin) && parseFloat(sValue) <= parseFloat(oDocument.Mrmax)) || sValue === ""){
				oEvent.getSource().removeStyleClass("inputRangeExceeded");
			} else{
				oEvent.getSource().addStyleClass("inputRangeExceeded");	
			}
			oDocument.Readc_new = sValue;
			oDocument.Idate_new = new Date();
			oDocument.Itime_new = new Date();
			oDocument.Readr_new = sUser;
			
		},

		/*CREATE NEW MEASURE DOCUMENT*/

		//INI MOD MERY 23.02.2020: CREAR DOCUMENTO DE MEDIDA
		createNewMeasureDocument: function (oEvent) {
			var oValidate = that.validateOpProgress();
			if(oValidate){
				outRange = oEvent.getSource().getParent().getCells()[12].hasStyleClass("inputRangeExceeded");
				var oMeasureDocument = oEvent.getSource();
				var sPath = oEvent.getSource().getParent().getBindingContext("OrderDetail").getPath();
				var sNewPointInfo = oView.getModel("OrderDetail").getProperty(sPath);
				//MessageBox.show("Con este botón se creará el nuevo punto de medida: " + sNewPointInfo.Readc_new);
				//Quitamos el style del input de valor si acaso ha cambiado porque el dato introducido no se encuentra entre los limites
				oEvent.getSource().getParent().getCells()[12].removeStyleClass("inputRangeExceeded");                      
				//Recogemos datos de la orden
				var oDataOrder = oView.getModel("OrderDetail").getData();
				//Completamos con los datos del usuario actual
				oDataOrder.PAutor = oDataUser.workspace[0];
				oDataOrder.PRol = oDataUser.jobfunction;
	
				//Array vacio en Entidad de retorno para recoger los mensajes de SAP
				oDataOrder.ReturnSet = [];
	
				//Modo incio trabajo
				oDataOrder.PModo = "MD";
				//Limpieza de arrays que no se modifican en esta accion (evitamos errores de estructuras en el post)
				oDataOrder.OrdenToMaterial = [];
				oDataOrder.OrdenToNotificacion = [];
				oDataOrder.OrdenToTextoAmpliado = [];
				oDataOrder.OrdenToTextoAmpliadoNoti = [];
				//Formamos datos de operacion
				var oNewDocument = {
					POrden: oDataOrder.POrden,
					PRol: oDataOrder.PRol,
					PLangu: oDataOrder.PLangu,
					PModo: oDataOrder.PModo,
					PAutor: sNewPointInfo.Readr_new, //TODO meter el nomnbre
					MeasurementPoint: sNewPointInfo.Point,
					// ReadingDate: "2023-02-23T00:00:00",
					ReadingDate: formatter.newDateAndTimeFormatToSAP("date"),
					ReadingTime: formatter.newDateAndTimeFormatToSAP("time"),
					// ReadingTime: "PT11H00M00S",
					ShortText: "Text Creación pto medida",
					RecordedValue: sNewPointInfo.Readc_new.replace(/\./g, ","),
					// RecordedValue: parseInt(sNewPointInfo.Readc_new),
					Readr: sNewPointInfo.Readr_new
				}
	
				//Agreagamos solo la operacion
				oDataOrder.CrearOrdenDocMedidaSet = [(oNewDocument)];
				descriptionAlertDM = sNewPointInfo.Point;
				/*Funcion success/error de la llamada
				 * NOTA: independientemente del proceso de sap continuamos con el proceso
				 */
				var fnEnd = function (oData) {
					oBusy.close();
					//Recargamos los datos del detalle por si SAP ha calculado campos y para recoger la informacion de los adjuntos
					that.cleanItemsNoUpload();
					//Recargamos los datos del aviso
					that.getOrderDetail(oDataOrder.POrden);
					//Volvemos a pintar botonera 
					oView.byId("tbMeasurementDocuments").clearSelection();
					// if (outRange) {
					// 	MessageBox.confirm(Utils.geti18n(that, 'AlertDocu'), {
					//       actions: [MessageBox.Action.YES, MessageBox.Action.NO],
					//       onClose: function(oAction) {
					//         if (oAction === MessageBox.Action.YES) {
					//           that.navToCreationAlert(oView.getModel("OrderDetail").getData());
					//         }
					//       },
					//     });
					//     outRange = false;
					// }
				};
	
				const createOrdenModel = {
					"POrden": oDataOrder.POrden,
					"PAutor":oDataOrder.PAutor,
					"PModo":oDataOrder.PModo,
					"PRol":oDataOrder.PRol,
					"OrdenToMaterial":oDataOrder.OrdenToMaterial,
					"OrdenToNotificacion":oDataOrder.OrdenToNotificacion,
					"OrdenToTextoAmpliado":oDataOrder.OrdenToTextoAmpliado,
					"OrdenToTextoAmpliadoNoti":oDataOrder.OrdenToTextoAmpliadoNoti,
					"CrearOrdenDocMedidaSet":oDataOrder.CrearOrdenDocMedidaSet,
					"ReturnSet": []
				};
	
				//Realizamos post a SAP
				var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
				SAPConnections.create(oModel, "/OrdenSet", createOrdenModel, fnEnd, fnEnd);
			} else{
				MessageBox.error(Utils.geti18n(that, 'msgErrorOperationNoEnd'));	
			}

		},
		
		validateOpProgress: function(){
			var operations = oView.getModel("OrderDetail").getData().OrdenToOperacion.results;
			var boolValidate = false;
			for(var i = 0; i < operations.length; i++){
				if(operations[i].Status !== undefined){
					if(operations[i].Status === "Success"){
						boolValidate = true;
						return boolValidate;
					}	
				}
				
			}
			return boolValidate;
		},
		
		
		//FIN MOD MERY 23.02.2020: CREAR DOCUMENTO DE MEDIDA
		
		navToCreationAlert: function(data){
			var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			var messageSend = "";
			var index = data.OrdenToPuntoMedida.results.findIndex(function(obj) {
						return obj.Point === descriptionAlertDM;	
			});
			for(var i = 0; i < data.OrdenToDocMedidaUltimos.results.length; i++){
				if(data.OrdenToDocMedidaUltimos.results[i].Point ===  descriptionAlertDM){
					var objTec = data.OrdenToPuntoMedida.results[index].Mpobj.substring(0, 2) === "IF" ? data.Tplnr : data.Equnr;
					messageSend = Utils.geti18n(that, 'tblDenomination') + ": " + data.OrdenToPuntoMedida.results[index].Dstxt + " - " + 
					Utils.geti18n(that, 'tblMeasuringPoint') + ": " + data.OrdenToDocMedidaUltimos.results[i].Point + " - " + Utils.geti18n(that, 'tabMeasurementDocument') + 
					": " +  data.OrdenToDocMedidaUltimos.results[i].Mdocm + " - " + Utils.geti18n(that, 'tblValue') + ": " + 
					data.OrdenToDocMedidaUltimos.results[i].Recdv + data.OrdenToDocMedidaUltimos.results[i].Recdu + 
					" - " + Utils.geti18n(that, 'lblTechnicalObject') + ": " + objTec +
					" - " + Utils.geti18n(that, 'tblColOrder') + ": " + data.Aufnr + "-----" + data.Equnr + "-----" + data.Tplnr;	
				}
				
			}
		  // Navegar a la vista de destino y pasar el valor del campo de entrada como una propiedad del objeto oOptions
		  oRouter.navTo("AlertCreation", {
					DOCMEASURE: messageSend
			});
		
		  // Navegar a la vista de destino
			// this.getOwnerComponent().getRouter().navTo("AlertCreation", oParams);	
		},
		
		/**** NAVEGACION ****/
		onNavBack: function () {
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeOrderData"] = "display";
			oView.getModel("Mode").refresh();
			//Limpiamos anexos no subidos de la lista
			that.cleanItemsNoUpload();
			that.blockFooter(true);
			UserHandler.onNavBack(that);
		},

		goToLaunchPad: function (oEvent) {
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeOrderData"] = "display";
			oView.getModel("Mode").refresh();
			//Limpiamos anexos no subidos de la lista
			that.cleanItemsNoUpload();
			that.blockFooter(true);
			oRouter.navTo("LaunchPad", true);
		},

		onNavToAlertDetail: function (oEvent) {
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeOrderData"] = "display";
			oView.getModel("Mode").refresh();
			//Limpiamos anexos no subidos de la lista
			that.cleanItemsNoUpload();
			that.blockFooter(true);
			var iAlertCode = oEvent.getSource().getProperty("text").split(": ")[1];
			if (iAlertCode !== "")
				oRouter.navTo("AlertDetail", {
					ALERTID: iAlertCode
				});
			else
				MessageToast.show("No existe aviso para esta orden");
		},

		onLogOut: function () {
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeOrderData"] = "display";
			oView.getModel("Mode").refresh();
			//Limpiamos anexos no subidos de la lista
			that.cleanItemsNoUpload();
			that.blockFooter(true);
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

		/**** FOOTER ****/
		blockFooter: function (bStatus) {
			oView.byId("btnNewOperation").setEnabled(bStatus);
			oView.byId("btnStart").setEnabled(bStatus);
			oView.byId("btnEnd").setEnabled(bStatus);
			oView.byId("btnAssign").setEnabled(bStatus);
			oView.byId("btnSupport").setEnabled(bStatus);
			oView.byId("btnConsume").setEnabled(bStatus);
			oView.byId("btnCancel").setEnabled(bStatus);
			oView.byId("btnBook").setEnabled(bStatus);
			oView.byId("btnApply").setEnabled(bStatus);
		},

		/**
		 * Inciamos el proceso para abrir el lector de codigo de barras
		 **/
		openReadBarCode: function () {
			Utils.openReadBarCode(this, this.successReadBarCode);
		},

		/**
		 * Funcion de exito de lecutra de codigo de barras
		 **/
		successReadBarCode: function (sResult) {
			if (sResult.length > 8 && sResult[0] === '0') {
				sResult = sResult.slice(1);
			}
			//Cuando obtenemos un resultado cerramos momentaneamente el dialogo para verificar si 
			//el resultado se corresponde con algun material de hanna
			oBusy.open();
			oView.byId("idCancel").setVisible(true);
			/*Funcion success de la lectura del cogido de barras*/
			var fnSuccess = function (oData) {
				oBusy.close();
				if (oData.results.length > 0) {
					//Formamos modelo de la vista para la tabla de búsqueda
					var oModel = new JSONModel(oData.results);
					oView.setModel(oModel, "SparePartsSearch");
					oModel.refresh();
					//Configuracion de la visibilidad de elementos del dialogo despues de la búsqueda
					oView.byId("idSparePartsSearch").setVisible(true);
					oView.byId("idSearchMaterialButtons").setVisible(false);
					oView.byId("idFormSearchMaterial").setExpanded(false);
					oView.byId("idFormSearchNoMaterial").setVisible(false);
					oView.byId("idSearch").setVisible(true);
					oView.getModel("Mode").getData()["modeReplacementButtons"] = "btnScanMaterial";
					oView.getModel("Mode").refresh();
					//Limpiamos posibles selecciones de la tabla 
					oView.byId("idSparePartsSearch").clearSelection();
				} else {
					//Material no encontrado
					MessageBox.confirm(Utils.geti18n(that, 'barcodeError'), {
						actions: [MessageBox.Action.YES, MessageBox.Action.NO],
						onClose: function (oAction) {
							if (oAction === MessageBox.Action.YES) {
								that.openReadBarCode();
							}
						}
					});
				}
			};

			/*Funcion error de la lectura del codigo de barras*/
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
		 * Funcion que envia a sap un post para realizar la impresion de spool
		 * NOTA: lo hacemos aparte porque esta accion no requiere recalculo de datos de la 
		 * orden
		 **/
		handlePrintConfirm: function () {
			oBusy.open();
			var oDataOrder = oView.getModel("OrderDetail").getData();
			var oDataPost = {
				POrden: oDataOrder.POrden,
				Aufnr: oDataOrder.Aufnr,
				PImpr: oDataOrder.PImpr,
				PModo: "IM",
				ReturnSet: []
			}

			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				oBusy.close();
				if (oData.ReturnSet.results[0].Type === "S") {
					MessageBox.success(oData.ReturnSet.results[0].Message, {
						onClose: function (oAction) {
							oPrinterDialog.close();
						}
					});
				} else {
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
			SAPConnections.create(oModel, "/OrdenSet", oDataPost, fnSuccess, fnError);
		},

		/**
		 * Cerramos dialogo de la orden
		 **/
		handlePrintCancel: function () {
			oPrinterDialog.close();
		},

		/**
		 * Funcion para limpiar la seleccion de los datos de la tabla de reservar y reestablce
		 * los botoners por defecto del footer
		 **/
		cleanReserveSelections: function () {
			oView.getModel("Mode").getData()["modeOperationButtons"] = "";
			oView.getModel("Mode").getData()["modeSpareButtons"] = "btnBook,btnApply";
			//Limpiamos seleccion de la tabla
			oView.byId("tbSpareParts").clearSelection();
			oView.getModel("Mode").refresh();
		},

		/**
		 * Funcion que verifica si el estado de la orden es editable
		 * @return: true: la orden es editable // false: la orden no es editable
		 **/
		isEditableOrder: function () {
			return oView.getModel("Mode").getData().modeEdit;
		},

		/**
		 * Funcion para setear un modelo limpio que controla la botonera de la aplicacion
		 **/
		setCleanEditModel: function () {
			var modelApp = {
				"mode": "display",
				"modeOrderData": "display",
				"modeEdit": false,
				//Atributos para la visualizacion o no de la botonera
				"modeWorkspace": false, //Flag exclusivo para puesto de trabajo
				"modeDownloadTemplate": false, //Flag exclusivo para descarga de plantilla
				"modeOperationButtons": "",
				"modeSpareButtons": "",
				"modeReplacementButtons": ""
			};
			var oModel = new JSONModel(modelApp);
			oView.setModel(oModel, "Mode");
			oView.getModel("Mode").refresh();
			//Limpiamos los posibles status de errror de los campos de fechas
			oView.byId("dateExtremeStart").setValueState(sap.ui.core.ValueState.None);
			oView.byId("dateExtremeEnd").setValueState(sap.ui.core.ValueState.None);
		},

		/**
		 * Funcion para inicializar el uploader de solped: limpia los items y vacia los elementos del array global
		 **/
		setInitialUploader: function () {
			//Ocultamos  uploader
			oView.byId("idUploadCreateReqOrd").setVisible(false);
			//Limpiamos items del uploader
			var oUploader = oView.byId("idUploadCreateReqOrd");
			var aItems = oUploader.getItems();
			for (var i in aItems) {
				oUploader.removeItem(aItems[i]);
			}
			//Vaciamos los elementos del ARRAY GLOBAL
			aAttachmentPostSolped = [];
		},

		/**
		 * Funcion para la recoger los adjuntos de las solicitudes de pedido 
		 * NOTA: se deberia modificar la funcion ya existente para su comportamiento dinamico pero por 
		 * plazos de entrega y estabilidad de aplicacion se implementa una nueva
		 **/
		setAttachmentSolPed: function (ind) {
			//Recogemos los items 
			var aItems = oView.byId("idUploadCreateReqOrd").getItems();
			if (ind < aItems.length && aItems.length !== 0) {
				var sId = aItems[ind].getId();
				//Recogemos el fichero
				var reader = new FileReader();
				var oFileUploader = that.byId(aItems[ind].getFileUploader()).oFileUpload.files;
				if (oFileUploader.length > 0) {
					oFileUploader = oFileUploader[0];
				} else {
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
					aAttachmentPostSolped.push(oNewAttchment);
					//Siguiente iteracion de la funcion para el siguiente item
					that.setAttachmentSolPed(ind + 1);
				};
				reader.onerror = function (e) {
					sap.m.MessageToast.show(Utils.geti18n(that, 'msgErrorUploadAttachment'));
				};
			} else {
				//Se han subido todos los fichero o no se ha subido ninguno continuamos con el guardado
				that.consumeMaterial();
			}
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
			aFilters.push(new Filter("LANGU", FilterOperator.EQ, oDataUser.language)); 
			var oFilters = new Filter({
				filters: aFilters,
				and: true
			});

			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Material", fnSuccess, fnError, oFilters, "", "");
		},

		// INI MOD FGP 30.09.2020: Textos ampliados de notificaciones
		/**
		 * Funcion para recoger los datos de la fila y abrir la ventana modal que muestra el texto ampliado 
		 * de la notificacion
		 **/
		openTextNotif: function (oEvent) {
			//Recogemos los datos de la fila seleccionada
			var oDataRow = oEvent.getSource().getBindingContext("OrderDetail").getObject();

			//Filtramos sobre los datos de la orden los textos de notificaciones de la fila pulsada
			var aTextsNoti = oView.getModel("OrderDetail").getData().OrdenToTextoAmpliadoNoti.results;
			var sTextNotiSel = "";
			for (var i = 0; i < aTextsNoti.length; i++) {
				//Verificamos si el elemento del array pertenece a la notificacion pulsada
				if (aTextsNoti[i].Rmzhl === oDataRow.Rmzhl && aTextsNoti[i].Rueck === oDataRow.Rueck) {
					sTextNotiSel = sTextNotiSel + aTextsNoti[i].TextLine;
					//NOTA: FormatCol nos indica si es continuacion de una linea '=' o una nueva '*'
					if (aTextsNoti[i].FormatCol === "*") sTextNotiSel = sTextNotiSel + "\n";
				}

			}
			//Seteamos el texto en el elemento de la ventana de dialog
			this.byId("idTextNotif").setValue(sTextNotiSel)
				//Abrimos ventana modal			
			oNotificationText.open();
		},

		/*
		Evento onClick del botón para liberar la orden
		*/
		liberateOrder: function (oEvent) {
			MessageBox.confirm(Utils.geti18n(that, "confirmLiberation"), {
				onClose: function (oAction) {
					if (oAction === "CANCEL") return;
					oBusy.open();
					var oDataOrder = oView.getModel("OrderDetail").getData();
					var oDataPost = {
						POrden: oDataOrder.POrden,
						Aufnr: oDataOrder.Aufnr,
						PImpr: oDataOrder.PImpr,
						PModo: "LI",
						ReturnSet: []
					}

					/*Funcion success de la llamada*/
					var fnSuccess = function (oData) {
						oBusy.close();
						if (oData.ReturnSet.results[0].Type === "S") {
							MessageBox.success(oData.ReturnSet.results[0].Message, {
								onClose: function (oAction) {
									that.getOrderDetail(oDataOrder.POrden);
								}
							});
						} else {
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
					SAPConnections.create(oModel, "/OrdenSet", oDataPost, fnSuccess, fnError);
				}
			});

		},

		/*
		Evento onClick del botón para liberar la orden
		*/
		openOrder: function (oEvent) {
			MessageBox.confirm(Utils.geti18n(that, "confirmReopen"), {
				onClose: function (oAction) {
					if (oAction === "CANCEL") return;
					oBusy.open();
					var oDataOrder = oView.getModel("OrderDetail").getData();
					var oDataPost = {
						POrden: oDataOrder.POrden,
						Aufnr: oDataOrder.Aufnr,
						PImpr: oDataOrder.PImpr,
						PModo: "AC",
						ReturnSet: []
					}

					/*Funcion success de la llamada*/
					var fnSuccess = function (oData) {
						oBusy.close();
						if (oData.ReturnSet.results[0].Type === "S") {
							MessageBox.success(oData.ReturnSet.results[0].Message, {
								onClose: function (oAction) {
									that.getOrderDetail(oDataOrder.POrden);
								}
							});
						} else {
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
					SAPConnections.create(oModel, "/OrdenSet", oDataPost, fnSuccess, fnError);
				}
			});

		},
		
		onSelectionImageMD: function (oEvent) {
			//Recogemos los datos de la fila seleccionada
			var index = parseInt(oEvent.getSource().getParent().sId.split("row")[2]);
			var oItem = oView.getModel("OrderDetail").getData().OrdenToPuntoMedida.results[index];
			
			var byteCharacters = atob(oItem.Anexo64);
				var len = byteCharacters.length,
					buffer = new ArrayBuffer(len),
					view = new Uint8Array(buffer);

				for (let i = 0; i < len; i++) {
					view[i] = byteCharacters.charCodeAt(i);
				}
				const blob = new Blob([view], {
					type: "image/" + oItem.Filename.split(".")[1]
				});
				var downloadLink = document.createElement("a");
				var URL = window.URL || window.webkitURL;
				var downloadUrl = URL.createObjectURL(blob);
				//FJGS añado estas lineas para abrir el archivo en una pestaña nueva en vez de descargarlo. si se quiere volver a descargar, comentar este codigo
				window.open(downloadUrl);
				
		},

		materialZeroCheck: function (oEvent) {
			Utils.materialZeroCheck(oEvent);
		},

		/**
		 * Funcion para cerrar la ventana modal del texto de la notificacion
		 **/
		handleCloseNotiText: function (oEvent) {
			oNotificationText.close();
		},

		// FIN MOD FGP 30.09.2020: Textos ampliados de notificaciones

	});

});