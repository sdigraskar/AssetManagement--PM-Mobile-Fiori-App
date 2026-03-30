sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/core/Fragment",
	"sap/ui/model/json/JSONModel",
	"sap/ui/model/Filter",
	"sap/ui/model/FilterOperator",
	"sap/m/MessageBox",
	"sap/m/MessageToast",
	"../utils/Utils",
	"../utils/UserHandler",
	"../utils/HanaConnections",
	"sap/ndc/BarcodeScanner",
	"../utils/SAPConnections",
	"../model/formatter"
], function (Controller, Fragment, JSONModel, Filter, FilterOperator, MessageBox, MessageToast, Utils, UserHandler, HanaConnections,BarcodeScanner,
	SAPConnections, formatter) {
	"use strict";

	var that, oView, oRouter, oBusy, oDataUser;
	var _wizard, _oNavContainer, _oWizardContentPage;
	var aLabels = [];
	var oCheckedData;
	var oSearchSpare;
	var checkFromPedido = false;
	var fromDoc = false;
	var myOrder = "";
	var oCheckedDataResults = null;

	return Controller.extend("CFG.AssetsManagement.controller.MovementGoods", {
		formatter: formatter,

		onInit: function () {
			that = this;
			oView = that.getView();
			oBusy = this.byId("BusyDialog");
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("MovementGoods").attachPatternMatched(that._onObjectMatched, this);
			oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();

			oSearchSpare = this.byId("SearchAddMaterialDialog");
			_wizard = oView.byId("MovementGoodsWizard");
			_oNavContainer = oView.byId("wizardMovementGoods");
			_oWizardContentPage = oView.byId("contentMovementGoods");
			Fragment.load({
				name: "CFG.AssetsManagement.view.movementFragments.MovementCreationReview",
				controller: this
			}).then(function (oWizardReviewPage) {
				this._oWizardReviewPage = oWizardReviewPage;
				_oNavContainer.addPage(this._oWizardReviewPage);
			}.bind(this));

			var oNewMovement = {
				"CrearMovMercToPosicion": []
			};
			var oNewMovementModel = new JSONModel(oNewMovement);
			oView.setModel(oNewMovementModel, "NewMovement");
		},

		_onObjectMatched: function () {
			Utils.setClock(that);
			that.loadHeader();
			//that.loadHardCodeData();
			that.setModelPickList();
			that.formPrintModel(); // stef cambia el orden 
			that.cleanWizard();
		},

		loadHeader: function () {
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleAppMovementGoods"));
			//Seteamos nombre en la cabecera a partir del modelo del core con los datos del usuario
			var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			oView.byId("idUserHeader").setText(oDataCurrentUser.name);
		},

		setModelPickList: function () {
			/* carga de las picklists*/
			Utils.checkAndLoadPicklists([{
				code: "TACC",
				table: "Picklists"
			}, {
				code: "CLMV",
				table: "Picklists"
			}, {
				code: "MDEV",
				table: "Picklists"
			}], that);
		},
		
		/**
		 * Funcion para formar el modelo del desplegable de impresoras 
		 **/
		formPrintModel: function(){
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			//Recorremos el array de impresoras para formar el array de objetos con las impresoras parametrizads
			var aPrinters = [];
			for (var i = 0; i<oDataUser.printer.length; i++){
				var oPrinter = {
					key: oDataUser.printer[i],
					text: oDataUser.printername[i],
				};
				aPrinters.push(oPrinter);
			}
			
			var aPrintersProgram = [];
			if(oDataUser.plant == "FC03" || oDataUser.plant == "FC04"){
				var oPrinterProgram = {key: 'ZZZPRINT_SPARE_LAB', text: Utils.geti18n(that, "printerProgrPM2")};
				aPrintersProgram.push(oPrinterProgram);
			}else{
				var oPrinterProgram = {key: 'ZESPRINT_SPARE_LABEL', text: Utils.geti18n(that, "printerProgrPM")};
				aPrintersProgram.push(oPrinterProgram);
			}
			
			var oModelProgram = new JSONModel(aPrintersProgram);
			oView.setModel(oModelProgram, "PRProram");
			oModelProgram.refresh();
			//Formamos modelo y lo setamos en la vista
			var oModel = new JSONModel(aPrinters);
			oView.setModel(oModel, "PR");
			oModel.refresh();
		},

		/****** PASOS DEL WIZARD ******/
		/** Step Activation functions**/
		additionalInfoValidation: function (oEvent) {

			var sTypeAction = oView.byId("idTypeAction").getSelectedKey();
			var sMoveClass = oView.byId("idMoveClass").getSelectedKey();
			//var sNumOrder = oView.byId("idNumOrder").getValue();
			var sCeco = oView.byId("idCeCo").getValue();

			if (sTypeAction !== "" && sTypeAction !== null && sMoveClass !== "" && sMoveClass !== null && (sMoveClass === "561" || (sMoveClass ===
					"201" && sCeco !== null && sCeco !== ""))) {
				//that.getMovements(sMoveClass);
				_wizard.validateStep(oView.byId("IdMoveStep"));
			} else {
				_wizard.invalidateStep(oView.byId("IdMoveStep"));
			}
			
			//FJGS caso especial nuevo para el 261
			if (sMoveClass === "261") {
				//FJGS tienen que meter una orden igualmente
				//_wizard.validateStep(oView.byId("IdMoveStep"));
			}
		},

		/*getMovements: function(sMoveClass){
			that.loadHardCodeData(sMoveClass);
		},*/

		filterMoveClass: function (oEvent) {
			that.setTypeActionDesc(oEvent);
			var sTypeAction = oEvent.getSource().getSelectedKey();
			if (sTypeAction !== null && sTypeAction !== "") {
				var oFilterMoveClass = new sap.ui.model.Filter({
					path: "PARENT_CODE",
					operator: sap.ui.model.FilterOperator.EQ,
					value1: sTypeAction
				});
				var allFilter = new sap.ui.model.Filter([oFilterMoveClass], false);
				that.byId("idMoveClass").getBinding("items").filter(allFilter);
				that.byId("idMoveClass").setEnabled(true);
			} else {
				that.byId("idMoveClass").setEnabled(false);
			}

			oView.byId("idMoveClass").setSelectedKey("");
			oView.byId("idNumOrder").setValue("");
			oView.byId("idPedMat").setValue("");
			oView.byId("idDocOrderMat").setValue("");
			
			//oView.byId("idOrderMat").setValue("");
			oView.byId("idDocMat").setValue("");
			oView.byId("idNumOrderElement").setVisible(false);
			oView.byId("idDocMatElement").setVisible(false);
			oView.byId("idDocPedElement").setVisible(false);
			oView.byId("idDocOrderElement").setVisible(false);
			oView.byId("idCeCoElement").setVisible(false);
			oView.byId("idOrderElement").setVisible(false);
		},

		setTypeActionDesc: function (oEvent) {
			var sKey = oEvent.getSource().getSelectedKey();
			var oNewMovement = oView.getModel("NewMovement").getData();

			var aMoveClass = oView.getModel("TACC").getData();
			for (var i in aMoveClass)
				if (aMoveClass[i].EXT_CODE === sKey)
					oNewMovement.typeActionDesc = aMoveClass[i].DESCRIPTION;
		},

		setMoveClassDesc: function (oEvent) {
			var sKey = oEvent.getSource().getSelectedKey();
			var oNewMovement = oView.getModel("NewMovement").getData();

			var aTypeAction = oView.getModel("CLMV").getData();
			for (var i in aTypeAction)
				if (aTypeAction[i].EXT_CODE === sKey)
					oNewMovement.moveClassDesc = aTypeAction[i].EXT_CODE + " - " + aTypeAction[i].DESCRIPTION;

			that.setInitialStatusButtonsHeader();
		},

		setReasonForCancellationDesc: function (oEvent) {
			var sKey = oEvent.getSource().getSelectedKey();
			var oNewMovement = oView.getModel("NewMovement").getData();

			var aMoveClass = oView.getModel("MDEV").getData();
			for (var i in aMoveClass)
				if (aMoveClass[i].EXT_CODE === sKey)
					oNewMovement.reasonForCancellationDesc = aMoveClass[i].DESCRIPTION;
		},

		showExtraInfo: function (oEvent) {
			that.setMoveClassDesc(oEvent);
			var sMoveClass = oEvent.getSource().getSelectedKey();
			oView.byId("idDocPedElement").setVisible(false);
			oView.byId("idDocOrderElement").setVisible(false);
			if(sMoveClass === "122"){
				oView.byId("idDocPedElement").setVisible(true);}
			if(sMoveClass === "262"){
				oView.byId("idDocOrderElement").setVisible(true);}
			if (sMoveClass === "101") {
				oView.byId("idNumOrderElement").setVisible(true);
			} else if (sMoveClass === "122" || sMoveClass === "102" || sMoveClass === "123" || sMoveClass === "202" || sMoveClass === "262" ||
				sMoveClass === "562") {
				oView.byId("idDocMatElement").setVisible(true);
				oView.byId("idNumOrderElement").setVisible(false);
				oView.byId("idCeCoElement").setVisible(false);
				oView.byId("idOrderElement").setVisible(false);
			} else if (sMoveClass === "201") {
				oView.byId("idCeCoElement").setVisible(true);
				oView.byId("idNumOrderElement").setVisible(false);
				oView.byId("idDocMatElement").setVisible(false);
				oView.byId("idOrderElement").setVisible(false);

			} else if (sMoveClass === "261") {
				oView.byId("idOrderElement").setVisible(true);
				oView.byId("idNumOrderElement").setVisible(false);
				oView.byId("idDocMatElement").setVisible(false);
				oView.byId("idCeCoElement").setVisible(false);

			} else {
				oView.byId("idNumOrderElement").setVisible(false);
				oView.byId("idDocMatElement").setVisible(false);
				oView.byId("idCeCoElement").setVisible(false);
				oView.byId("idOrderElement").setVisible(false);
			}
			var oMovTable = oView.byId("tbMovement");
			oMovTable.clearSelection();
			that.setMovementsInReview();
			that.additionalInfoValidation();
			that.setInitialStatusButtonsHeader();
		},

		setInitialStatusButtonsHeader: function () {
			oView.byId("idTypeAction").setEnabled(true);
			oView.byId("idMoveClass").setEnabled(true);
			oView.byId("idNumOrder").setEnabled(true);
			oView.byId("idDocMat").setEnabled(true);
			oView.byId("idPedMat").setEnabled(true);
			oView.byId("idDocOrderMat").setEnabled(true);
			//oView.byId("idOrderMat").setEnabled(true);
			oView.byId("idCeCo").setEnabled(true);
			oView.byId("idOrder").setEnabled(true);

			oView.byId("checkNumOrder").setEnabled(false);
			oView.byId("checkDocMat").setEnabled(false);
			//oView.byId("checkOrderMat").setEnabled(false);
			oView.byId("checkOrder").setEnabled(false);
		},

		additionalInfoVerification: function (oEvent) {
			var sMoveClass = oView.byId("idMoveClass").getSelectedKey();
			var sWaybill = this.byId("idWaybill").getValue();
			var sDeliveryNote = this.byId("idDeliveryNote").getSelectedKey();
			var slDescription = this.byId("taDescription").getValue();
			var allIndicesCorrect = true;

			var oMovTable = oView.byId("tbMovement");
			if (oMovTable.getSelectedIndices().length === 0) {
				//MessageToast.show("Debes de seleccionar al menos un elemento de la tabla");
			} else if (oMovTable.getSelectedIndices().length !== 0) {
				var aIndices = oMovTable.getSelectedIndices();
				for (var i in aIndices) {
					if (parseInt(oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].Erfmg) === 0 ||
						oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].Erfmg === "" ||
						oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].Erfmg == undefined) {

						allIndicesCorrect = false;
						oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].entryState = "Warning";

					} else if (parseInt(oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].Erfmg) >
						parseInt(oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].Menge) &&
						sMoveClass !== "561") {

						allIndicesCorrect = false;
						oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].entryState = "Warning";
						oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].entryStateText =
							"La cantidad seleccionada no puede superar a la disponible: " + oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]]
							.Menge;
					} else if (parseInt(oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].Erfmg) >
						parseInt(oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].Bdmng) &&
						sMoveClass === "261") {

						allIndicesCorrect = false;
						oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].entryState = "Warning";
						oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].entryStateText =
							"La cantidad seleccionada no puede superar a la disponible: " + oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]]
							.Bdmng;
					} else {
						oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].entryState = "None";
						oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].entryStateText = "";
					}
					oView.byId("tbMovement").getModel("Movements").refresh();
				}
				if (allIndicesCorrect) {
					that.setMovementsInReview();
					_wizard.validateStep(this.byId("MoveInfoStep"));
				} else {
					_wizard.invalidateStep(this.byId("MoveInfoStep"));
					MessageToast.show(Utils.geti18n(that, "msgAllLinesMustBeCompleted"));
				}
			}
		},

		/**** GET INFO ****/
		
		//Copia de test
		/**** GET INFO ****/
		checkNumOrder: function () {
			oBusy.open();
			var numOrder = oView.byId("idNumOrder").getValue();

			//Configuramos el expand
			var oCallParameters = {
				"$expand": "PedidoToPosicion"
			};
			//Realizamos Get
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/PedidoSet(PPedido='" + numOrder + "')", [], oCallParameters,
				that.fnCheckSuccess, that.fnCheckError);
		},

		/**** GET INFO ****/
		
		//Nueva de pedido
		checkPedMat: function () {
			oBusy.open();
			var numPed = oView.byId("idPedMat").getValue();
			var oToday = new Date();

			//Configuramos el expand
			var oCallParameters = {
				"$expand": "DocMaterialToPosicion"
			};
			checkFromPedido = true;
			fromDoc = false;
			//Realizamos Get
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			var arrFilterOrder = [];
			arrFilterOrder.push(new Filter("PPed", FilterOperator.EQ, numPed));
			arrFilterOrder.push(new Filter("PEjec", FilterOperator.EQ, oToday.getFullYear()));
			SAPConnections.get(oModel, "/DocMaterialSet", arrFilterOrder,
			oCallParameters, that.fnCheckSuccess, that.fnCheckError);
		},
		
		//Nueva de orden
		checkDocOrderMat: function () {
			oBusy.open();
			var docMat = oView.byId("idDocOrderMat").getValue();
			var oToday = new Date();

			//Configuramos el expand
			var oCallParameters = {
				"$expand": "DocMaterialToPosicion"
			};
			checkFromPedido = true;
			fromDoc = false;
			//Realizamos Get
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			var arrFilterOrder = [];
			arrFilterOrder.push(new Filter("POrd", FilterOperator.EQ, docMat));
			arrFilterOrder.push(new Filter("PEjec", FilterOperator.EQ, oToday.getFullYear()));
			SAPConnections.get(oModel, "/DocMaterialSet", arrFilterOrder,
			oCallParameters, that.fnCheckSuccess, that.fnCheckError);
		},
		
		
		//antigua
		checkOrder: function () {
			oBusy.open();
			var orderNum = oView.byId("idOrder").getValue();

			var arrFilter = [new Filter("POrden", FilterOperator.EQ, orderNum)];
			//Realizamos Get
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/MovMercanciasSet", arrFilter, null, that.fnCheckSuccess, that.fnCheckError);
		},
		//antigua
		checkDocMat: function () {
			oBusy.open();
			var docMat = oView.byId("idDocMat").getValue();
			var oToday = new Date();

			//Configuramos el expand
			var oCallParameters = {
				"$expand": "DocMaterialToPosicion"
			};
			checkFromPedido = true;
			fromDoc=true;
			//Realizamos Get
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			var arrFilterOrder = [];
			arrFilterOrder.push(new Filter("PDocMat", FilterOperator.EQ, docMat));
			arrFilterOrder.push(new Filter("PEjec", FilterOperator.EQ, oToday.getFullYear()));
			SAPConnections.get(oModel, "/DocMaterialSet", arrFilterOrder,
				oCallParameters, that.fnCheckSuccess, that.fnCheckError);
		},

		fnCheckSuccess: function (oData) {
			oBusy.close();
			var sMoveClass = oView.byId("idMoveClass").getSelectedKey();
			// Guardamos la info por si pasan al paso dos
			oCheckedData = oData;
			oCheckedDataResults = null;
			if(sMoveClass !== "261" && oData.results !== undefined){
				oCheckedData = oData.results[0];
				oCheckedDataResults = oData.results;
			}
			//Booleano de control por si no devuelven resultados
			var controlRet = true;
			
			//preparo primero el formater a mano
			if (sMoveClass === "201" || sMoveClass === "202" || sMoveClass === "261" || sMoveClass === "262" || sMoveClass === "561" || sMoveClass === "562") {
				oView.byId("idHeaderSupplierElement").setVisible(false);
			} else {
				oView.byId("idHeaderSupplierElement").setVisible(true);
			}
			oView.byId("idHeaderOrderDocelement").setVisible(false);
			sap.ui.getCore().byId("idHeaderOrderDocelementLabelR").setVisible(false);
			sap.ui.getCore().byId("idHeaderOrderDocelementTextR").setVisible(false);
			oView.byId("idHeaderWorkOrderDocelement").setVisible(false);
			sap.ui.getCore().byId("idHeaderWorkOrderDocelementLabelR").setVisible(false);
			sap.ui.getCore().byId("idHeaderWorkOrderDocelementTextR").setVisible(false);
			oView.byId("mblnrRow").setVisible(false);
			sap.ui.getCore().byId("mblnrRow2").setVisible(false);
			oView.byId("lifnrRow").setVisible(false);
			sap.ui.getCore().byId("lifnrRow2").setVisible(false);
			if(checkFromPedido){
				//FJGS 6-8-2021 nuevas funciones de pedido
				if (sMoveClass === "122"){
					//hardcode de datos para poder hacer pruebas
					/*oCheckedData = {  "d" : {"PDocMat" : "","PEjec" : "0000","PIdioma" : "","Mblnr" : "4900062432","Mjahr" : "2012","Xblnr" : "","Bktxt" : "","Frbnr" : "","DocMaterialToPosicion" : {  "results" : [{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000003","Bwart" : "261","Matnr" : "4002330","Potx1" : "FI RB 618 MM SLICES 350 MI (JUMBO)","Idnlf" : "","Menge" : "116.120","Meins" : "M","Erfmg" : "116.120","Erfme" : "M","Matkl" : "PK1410100","Wgbez" : "BOTTOM FILM NO IMPRE","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""},
						{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000005","Bwart" : "261","Matnr" : "4004819","Potx1" : "LB AP PROMO.SLICES OFFER 1E","Idnlf" : "","Menge" : "2032.000","Meins" : "UN","Erfmg" : "2032.000","Erfme" : "UN","Matkl" : "PK1510100","Wgbez" : "ADHESIVO IMPRESO","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""},
						{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000007","Bwart" : "261","Matnr" : "4005988","Potx1" : "FI PT 615MM CHORIZO TRADITION REV.SLI90G","Idnlf" : "","Menge" : "116.120","Meins" : "M","Erfmg" : "116.120","Erfme" : "M","Matkl" : "PK1414100","Wgbez" : "TOP FILMS IMPRESA","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""},
						{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000011","Bwart" : "261","Matnr" : "4008666","Potx1" : "OP TA 156 MM RIBBON ZEBRA","Idnlf" : "","Menge" : "0.460","Meins" : "M","Erfmg" : "0.460","Erfme" : "M","Matkl" : "PK1615100","Wgbez" : "CINTA/PELI ESTIRABLE","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""},
						{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000012","Bwart" : "261","Matnr" : "4008779","Potx1" : "CB NPC 20X160X210MM NON PRINTED","Idnlf" : "","Menge" : "126.000","Meins" : "UN","Erfmg" : "126.000","Erfme" : "UN","Matkl" : "PK1112100","Wgbez" : "TROQUELADO  WR NO IM","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""},
						{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000013","Bwart" : "261","Matnr" : "4009126","Potx1" : "OP PE BAG 1100X800MM BLUE 1007765/BUG100","Idnlf" : "","Menge" : "1.000","Meins" : "UN","Erfmg" : "1.000","Erfme" : "UN","Matkl" : "PK1614100","Wgbez" : "PELI/MAT.POLIETILENO","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""}  ]}  }};
					oCheckedData = oCheckedData.d;*/
					
					//Meto la info de la cabecera en las posiciones para la tabla
					oCheckedData.DocMaterialToPosicion.results.forEach(function(pos){
						pos.Bktxt = oCheckedData.Bktxt;
						pos.Frbnr = oCheckedData.Frbnr;
						pos.Xblnr = oCheckedData.Xblnr;
					});
					oView.byId("mblnrRow").setVisible(true);
					sap.ui.getCore().byId("mblnrRow2").setVisible(true);
					oView.byId("lifnrRow").setVisible(true);
					sap.ui.getCore().byId("lifnrRow2").setVisible(true);
					//Meto mi cabecera personalizada
					oView.byId("idHeaderSupplierElement").setVisible(false);
						if(fromDoc){
						oView.byId("idHeaderLblDocMat").setVisible(true);
						sap.ui.getCore().byId("idHeaderLblDocMatLabelR").setVisible(true);
						sap.ui.getCore().byId("idHeaderLblDocMatTextR").setVisible(true);
					}else{
						oView.byId("idHeaderOrderDocelement").setVisible(true);
						sap.ui.getCore().byId("idHeaderOrderDocelementLabelR").setVisible(true);
						sap.ui.getCore().byId("idHeaderOrderDocelementTextR").setVisible(true);
						oView.byId("idHeaderOrderDocelementText").setText(oView.byId("idPedMat").getValue());
						sap.ui.getCore().byId("idHeaderOrderDocelementTextR").setText(oView.byId("idPedMat").getValue());
					}
					
					//campos a rellenar
					//oView.byId("idHeaderSupplier").setText(oCheckedData.DocMaterialToPosicion.results[0].Lifnr + " - " + oCheckedData.DocMaterialToPosicion.results[0].Name1P);
					oView.byId("idDeliveryNote").setValue(oCheckedData.Xblnr); //OK
					oView.byId("idMaterialVoucher").setValue(oCheckedData.Xblnr); //OK
					oView.byId("idWaybill").setValue(oCheckedData.Frbnr); //OK
					
					oView.byId("taDescription").setValue(oCheckedData.Bktxt);//DUDA este campo no existe en la respuesta
					
					//esto lo hacen para el 122 supongo que lo hago yo tambien
					oCheckedData.Lfsnr = oCheckedData.Xblnr;
					
					_wizard.validateStep(oView.byId("IdMoveStep"));
					checkFromPedido=false;
					return;
				}else if(sMoveClass === "262"){
					//hardcode de datos para poder hacer pruebas
					/*oCheckedData = {  "d" : {"PDocMat" : "","PEjec" : "0000","PIdioma" : "","Mblnr" : "4900062432","Mjahr" : "2012","Xblnr" : "","Bktxt" : "","Frbnr" : "","DocMaterialToPosicion" : {  "results" : [{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000003","Bwart" : "261","Matnr" : "4002330","Potx1" : "FI RB 618 MM SLICES 350 MI (JUMBO)","Idnlf" : "","Menge" : "116.120","Meins" : "M","Erfmg" : "116.120","Erfme" : "M","Matkl" : "PK1410100","Wgbez" : "BOTTOM FILM NO IMPRE","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""},
						{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000005","Bwart" : "261","Matnr" : "4004819","Potx1" : "LB AP PROMO.SLICES OFFER 1E","Idnlf" : "","Menge" : "2032.000","Meins" : "UN","Erfmg" : "2032.000","Erfme" : "UN","Matkl" : "PK1510100","Wgbez" : "ADHESIVO IMPRESO","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""},
						{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000007","Bwart" : "261","Matnr" : "4005988","Potx1" : "FI PT 615MM CHORIZO TRADITION REV.SLI90G","Idnlf" : "","Menge" : "116.120","Meins" : "M","Erfmg" : "116.120","Erfme" : "M","Matkl" : "PK1414100","Wgbez" : "TOP FILMS IMPRESA","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""},
						{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000011","Bwart" : "261","Matnr" : "4008666","Potx1" : "OP TA 156 MM RIBBON ZEBRA","Idnlf" : "","Menge" : "0.460","Meins" : "M","Erfmg" : "0.460","Erfme" : "M","Matkl" : "PK1615100","Wgbez" : "CINTA/PELI ESTIRABLE","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""},
						{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000012","Bwart" : "261","Matnr" : "4008779","Potx1" : "CB NPC 20X160X210MM NON PRINTED","Idnlf" : "","Menge" : "126.000","Meins" : "UN","Erfmg" : "126.000","Erfme" : "UN","Matkl" : "PK1112100","Wgbez" : "TROQUELADO  WR NO IM","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""},
						{"Mblnr" : "4900062432","Mjahr" : "2012","LineId" : "000013","Bwart" : "261","Matnr" : "4009126","Potx1" : "OP PE BAG 1100X800MM BLUE 1007765/BUG100","Idnlf" : "","Menge" : "1.000","Meins" : "UN","Erfmg" : "1.000","Erfme" : "UN","Matkl" : "PK1614100","Wgbez" : "PELI/MAT.POLIETILENO","Werks" : "FB01","Name1C" : "LA BUREBA","Lgort" : "1000","Lgobe" : "General (WM)","Lgpbe" : "GENERAL","Lifnr" : "","Name1P" : "","Ebeln" : "","Ebelp" : "00000","Elikz" : false,"Kostl" : "","Ltext" : "","Aufnr" : "1004115","Grund" : "0000","Grtxt" : ""}  ]}  }};
					oCheckedData = oCheckedData.d;*/
					
					//Meto la info de la cabecera en las posiciones para la tabla
					oCheckedData.DocMaterialToPosicion.results.forEach(function(pos){
						pos.Bktxt = oCheckedData.Bktxt;
						pos.Frbnr = oCheckedData.Frbnr;
						pos.Xblnr = oCheckedData.Xblnr;
					});
					oView.byId("mblnrRow").setVisible(true); //solo el de mblnr en este
					sap.ui.getCore().byId("mblnrRow2").setVisible(true);
					//Meto mi cabecera personalizada
					oView.byId("idHeaderSupplierElement").setVisible(false);
					if(fromDoc){
						oView.byId("idHeaderLblDocMat").setVisible(true);
						sap.ui.getCore().byId("idHeaderLblDocMatLabelR").setVisible(true);
						sap.ui.getCore().byId("idHeaderLblDocMatTextR").setVisible(true);
					}else{
						oView.byId("idHeaderWorkOrderDocelement").setVisible(true);
						sap.ui.getCore().byId("idHeaderWorkOrderDocelementLabelR").setVisible(true);
						sap.ui.getCore().byId("idHeaderWorkOrderDocelementTextR").setVisible(true);
						oCheckedData.Mblnr = oView.byId("idDocOrderMat").getValue();
					}
					
				
					//campos a rellenar
					//oView.byId("idHeaderSupplier").setText(oCheckedData.DocMaterialToPosicion.results[0].Lifnr + " - " + oCheckedData.DocMaterialToPosicion.results[0].Name1P);
					oView.byId("idDeliveryNote").setValue(oCheckedData.Xblnr); //OK
					oView.byId("idMaterialVoucher").setValue(oCheckedData.Xblnr); //OK
					oView.byId("idWaybill").setValue(oCheckedData.Frbnr); //OK
					
					oView.byId("taDescription").setValue(oCheckedData.Bktxt);//DUDA este campo no existe en la respuesta
					
					//esto lo hacen para el 122 supongo que lo hago yo tambien
					oCheckedData.Lfsnr = oCheckedData.Xblnr;
					
					_wizard.validateStep(oView.byId("IdMoveStep"));
					checkFromPedido=false;
					return;
				}
			}
			if (sMoveClass === "101") //Pedido
				//Validamos si devuelve resultados
				if (oCheckedData.Ebeln !== ""){
					oView.byId("idHeaderSupplier").setText(oCheckedData.Lifnr + " - " + oCheckedData.Name1);
					oCheckedData.Name1P = oCheckedData.Name1;
					oView.byId("lifnrRow").setVisible(true);
					sap.ui.getCore().byId("lifnrRow2").setVisible(true);
					//oView.byId("mblnrRow").setVisible(true);
				}else{
					oView.byId("lifnrRow").setVisible(true);
					sap.ui.getCore().byId("lifnrRow2").setVisible(true);
					//oView.byId("mblnrRow").setVisible(true);
					controlRet = false;
				}
			//oView.byId("idHeaderSupplier").setText(oCheckedData.PedidoToPosicion.results[0].Lifnr + " - " + oCheckedData.PedidoToPosicion.results[0].Name1P);
			else if (sMoveClass === "122" || sMoveClass === "102" || sMoveClass === "123" || sMoveClass === "202" || sMoveClass === "262" ||
				sMoveClass === "562") {
				if (oCheckedData.Mblnr !== ""){
				oView.byId("idHeaderSupplier").setText(oCheckedData.DocMaterialToPosicion.results[0].Lifnr + " - " + oCheckedData.DocMaterialToPosicion.results[0].Name1P);
				oView.byId("idDeliveryNote").setValue(oCheckedData.Xblnr);
				oView.byId("idMaterialVoucher").setValue(oCheckedData.Xblnr);
				oView.byId("idWaybill").setValue(oCheckedData.Frbnr);
				oView.byId("taDescription").setValue(oCheckedData.Bktxt);
				} else {
					controlRet = false;	
				}
			}
			// La nota de entrega viene tambien en el campo Xblnr así que lo cambiamos a su campo natural Lfsnr
			if (sMoveClass === "102" || sMoveClass === "122" || sMoveClass === "123" && controlRet) {
				oCheckedData.Lfsnr = oCheckedData.Xblnr;
			}
			
			//Validamos retorno de orden
			myOrder = "";
			if (sMoveClass === "261"){
				//si no viene nada lo dejamos pasar
				myOrder = oView.byId("idOrder").getValue();
				//controlRet = false;
			}

			//Validamos el primer paso
			if (controlRet){
				_wizard.validateStep(oView.byId("IdMoveStep"));
			}else{
				MessageToast.show(Utils.geti18n(that, "msgNoResultsMovement"));	
			}

		},

		/*Funcion de ERROR de la lectura del odata*/
		fnCheckError: function (error) {
			oBusy.close();
			_wizard.invalidateStep(oView.byId("IdMoveStep"));
			var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
			//Error en la creacion
			MessageBox.show(Utils.geti18n(that, "msgErrorDetailMov"), {
				icon: MessageBox.Icon.ERROR,
				title: Utils.geti18n(that, "titleAppMovementGoods"),
				actions: [MessageBox.Action.CLOSE],
				details: sDetailMessage,
				contentWidth: "20%"
			});
		},

		enableCheck: function (oEvent) {
			var sSourceId = oEvent.getSource().sId;
			if (sSourceId.indexOf("idNumOrder") !== -1) {
				if (oEvent.getSource().getValue().length !== 0)
					oView.byId("checkNumOrder").setEnabled(true);
			} else if (sSourceId.indexOf("idPedMat") !== -1) {
				if (oEvent.getSource().getValue().length !== 0)
					oView.byId("checkPedMat").setEnabled(true);
			} else if (sSourceId.indexOf("idDocOrderMat") !== -1) {
				if (oEvent.getSource().getValue().length !== 0)
					oView.byId("checkDocOrderMat").setEnabled(true);
			/*} else if (sSourceId.indexOf("idOrderMat") !== -1) {
				if (oEvent.getSource().getValue().length !== 0)
					oView.byId("checkOrderMat").setEnabled(true);*/
			} else if (sSourceId.indexOf("idOrder") !== -1) {
				if (oEvent.getSource().getValue().length !== 0)
					oView.byId("checkOrder").setEnabled(true);
			} else if (sSourceId.indexOf("idDocMat") !== -1) {
				if (oEvent.getSource().getValue().length !== 0)
					oView.byId("checkDocMat").setEnabled(true);
			}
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

			oSearchSpare.open();
			//Configuracion de las opciones
			oView.byId("idSearchMaterialButtons").setVisible(true);
			oView.byId("idFormSearchMaterial").setVisible(false);
			oView.byId("idSparePartsSearch").setVisible(false);
			oView.byId("idAddMaterials").setVisible(false);
			oView.byId("idFormSearchMaterial").setExpanded(true);
		},

		searchMaterial: function () {
			oView.byId("idSearchMaterialButtons").setVisible(false);
			oView.byId("idFormSearchMaterial").setVisible(true);
			oView.byId("idFormSearchMaterial").setExpanded(true);
			//Setamos modelo limpio
			that.setCleanSearchMat();
		},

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

		getFiltersSearchMat: function () {
			var aFilter = [
				(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
			];

			//Si estamos en modo solicitar material solo mostraremos los que tengan stock a cero
			//if (this._mode === "SOLI")
			//	aFilter.push((new Filter("LABST", FilterOperator.EQ, 0.0)));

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
					if( oDataFilterMAKTX) {
						aFilter.push(new Filter("MAKTX", FilterOperator.Contains, oDataFilterMAKTX)); 
						oView.byId("idSparePartsSearch").getBinding().filter(aFilter);
					} // STEF 17/06/2021 end
					
					oView.byId("idSparePartsSearch").setVisible(true);
					oView.byId("idAddMaterials").setVisible(true);
					oView.byId("idSearchMaterialButtons").setVisible(false);
					oView.byId("idFormSearchMaterial").setExpanded(false);
					oView.byId("idSearch").setVisible(true);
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

		addMaterial: function () {
			var aSelIndices = oView.byId("idSparePartsSearch").getSelectedIndices();
			if (aSelIndices.length > 0) {
				var aAllMaterials;

				var aMaterials = oView.byId("idSparePartsSearch").getModel("SparePartsSearch").getData();
				if (oView.getModel("Movements"))
					aAllMaterials = oView.byId("tbMovement").getModel("Movements").getData();
				else
					aAllMaterials = [];
				for (var i in aSelIndices) {
					var mySelection = aMaterials[oView.byId("idSparePartsSearch").getContextByIndex(aSelIndices[i]).getPath().split("/")[1]];
					var oSelectedMaterial = {};
					oSelectedMaterial.LineId = "";
					oSelectedMaterial.Matnr = mySelection.MATNR;
					oSelectedMaterial.Potx1 = mySelection.MAKTX;
					oSelectedMaterial.Matkl = mySelection.MATKL;
					oSelectedMaterial.Wgbez = "";
					oSelectedMaterial.Idnlf = "";
					oSelectedMaterial.Menge = mySelection.LABST;
					oSelectedMaterial.Meins = mySelection.MEINS;
					oSelectedMaterial.Erfmg = 0;
					oSelectedMaterial.Erfme = mySelection.MEINS;
					oSelectedMaterial.Aufnr = myOrder;
					oSelectedMaterial.Kostl = oView.getModel("NewMovement").getData().ceco ? oView.getModel("NewMovement").getData().ceco : "";
					oSelectedMaterial.Ltext = "";
					oSelectedMaterial.Werks = mySelection.SWERK;
					oSelectedMaterial.Lgort = mySelection.LGORT;
					oSelectedMaterial.Lgobe = "";
					oSelectedMaterial.Dmbtr = "";
					oSelectedMaterial.Lgpbe = mySelection.LGPBE;
					aAllMaterials.push(oSelectedMaterial);
				}

				var oMaterials = new JSONModel(aAllMaterials);
				oView.setModel(oMaterials, "Movements");
				oView.byId("tbMovement").getModel("Movements").refresh();
				oSearchSpare.close();
				//oView.byId("tbMovement");
			}

		},

		closeMaterialDialog: function () {
			oSearchSpare.close();
		},
		
		clearAllDialogFilters: function (oEvent) {
			var sDialogName = oEvent.getSource().data("dialogName");
			if (sDialogName === "SearchMaterialFilter") {
				oView.byId("idWarehouse").removeAllSelectedItems();
				oView.byId("idSparePartCode").setValue("");
				oView.byId("idSparePartDesc").setValue("");
				oView.byId("idMaker").setValue("");
				oView.byId("idMakerRef").setValue("");
				oView.byId("idLocationMaterial").setValue("");
				oView.byId("idStock").setSelected(false);
			}
		},

		// Pasamos al paso dos
		stepActivated: function () {
			var sMoveClass = oView.byId("idMoveClass").getSelectedKey();
			var aMovements;

			//Inabilitamos los campos aceptados al pasar a este paso
			oView.byId("idTypeAction").setEnabled(false);
			oView.byId("idMoveClass").setEnabled(false);
			oView.byId("idNumOrder").setEnabled(false);
			oView.byId("idDocMat").setEnabled(false);
			oView.byId("idPedMat").setEnabled(false);
			oView.byId("idDocOrderMat").setEnabled(false);
			//oView.byId("idOrderMat").setEnabled(false);
			oView.byId("idCeCo").setEnabled(false);
			oView.byId("idOrder").setEnabled(false);

			var oCheckedDataModel = new JSONModel(oCheckedData);
			oView.setModel(oCheckedDataModel, "CheckedData");
			var aResultMovements=[];
			if (sMoveClass === "101") { //Pedido
				if(oCheckedDataResults !== null && oCheckedDataResults.length>1){
					for(var i = 0; i< oCheckedDataResults.length; i++){
						oCheckedDataResults[i].DocMaterialToPosicion.results.forEach(function(o){
							o.nCabecera = i;
							aResultMovements.push(o);
						});
					}
					aMovements = new JSONModel(aResultMovements);
				}else{
					aMovements = new JSONModel(oCheckedData.PedidoToPosicion.results);
				}
				
				/*for (var i in aMovements){
					aMovements[i].Kostl = oCheckedData.Kostl;
					aMovements[i].Ltext = oCheckedData.Ltext;
				}*/
			} else if (sMoveClass === "122" || sMoveClass === "102" || sMoveClass === "123" || sMoveClass === "202" || sMoveClass === "262" ||
				sMoveClass === "562") {
					if(oCheckedDataResults !== null && oCheckedDataResults.length>1){
						for(var i = 0; i< oCheckedDataResults.length; i++){
							oCheckedDataResults[i].DocMaterialToPosicion.results.forEach(function(o){
								o.nCabecera = i;
								aResultMovements.push(o);
							});
						}
						aMovements = new JSONModel(aResultMovements);
					}else{
						aMovements = new JSONModel(oCheckedData.DocMaterialToPosicion.results);
					}
				/*for (var i in aMovements){
					aMovements[i].Kostl = oCheckedData.Kostl;
					aMovements[i].Ltext = oCheckedData.Ltext;
				}*/
			} else if (sMoveClass === "261"){ //Orden
				oView.byId("btnBook").setVisible(true);
				if(oCheckedData === undefined){
					aMovements = new JSONModel([]);
				}else{
					if(oCheckedDataResults !== null && oCheckedDataResults.length>1){
						for(var i = 0; i< oCheckedDataResults.length; i++){
							oCheckedDataResults[i].DocMaterialToPosicion.results.forEach(function(o){
								o.nCabecera = i;
								aResultMovements.push(o);
							});
						}
						aMovements = new JSONModel(aResultMovements);
					}else{
						aMovements = new JSONModel(oCheckedData.results);
					}
				}
			}
			oView.byId("tbMovement").setModel(aMovements, "Movements");
			if(sMoveClass === "122"){
				oView.byId("idHeaderOrderDocelementText").setText(oView.byId("idPedMat").getValue());
				sap.ui.getCore().byId("idHeaderOrderDocelementTextR").setText(oView.byId("idPedMat").getValue());
			}
		},

		/**  MANDAMOS INFO AL REVIEW **/
		setMovementsInReview: function () {
			var oMovTable = oView.byId("tbMovement");
			var aIndices = oMovTable.getSelectedIndices();
			var aSelectedMov = [];
			for (var i in aIndices) {
				var oSelectedRow = oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]];
				var plant = oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]];
				oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].printDate = new Date(); //.toLocaleString().split(",")[0];
				oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].entryDate = new Date(); //new Date().toLocaleString().split(",")[0];
				oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].printer = "Impresora 1";
				//oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].unitForPrint = 1;
				oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].unitForPrint = oSelectedRow.Matnr !== "" ? 1 : 0;
				oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].printerProgramm = plant == "FC03" || "FC04" ? "ZZZPRINT_SPARE_LAB":"ZESPRINT_SPARE_LABEL";
				oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]].format = "ZE";
				aSelectedMov.push(oMovTable.getBinding().oList[oMovTable.getSelectedIndices()[i]]);
			}
			//
			var oSelectedMovModel = new JSONModel(aSelectedMov);
			this._oWizardReviewPage.setModel(oSelectedMovModel, "SelectedMovements");
			oView.setModel(oSelectedMovModel, "SelectedMovements");
			oSelectedMovModel.refresh();
		},

		/** END WIZARD */
		wizardCompletedHandler: function () {
			this._oWizardReviewPage.setModel(oView.getModel("NewMovement"), "NewMovement");
			this._oWizardReviewPage.setModel(oView.getModel("CheckedData"), "CheckedData");

			_oNavContainer.to(this._oWizardReviewPage);
		},

		_handleMessageBoxOpen: function (sMessage, sMessageBoxType, sAction) {
			MessageBox[sMessageBoxType](sMessage, {
				actions: [MessageBox.Action.YES, MessageBox.Action.NO],
				onClose: function (oAction) {
					if (oAction === MessageBox.Action.YES) {
						if (sAction === "cancel") {
							that.cleanWizard();
							oRouter.navTo("WarehouseMenu", true);
						} else if (sAction === "create") {
							oBusy.open();
							that.sendInformationToSAP();
							/*setTimeout(function () {
								MessageBox.success(Utils.geti18n(that, 'msgSuccessMovementCreated', []),{
									onClose: function (oAction) {
										that.cleanWizard();
										that.editStepOne();
										oBusy.close();
									}.bind(this)
								});
							}, 3000);*/
						}
					} else if (oAction === MessageBox.Action.NO) {}
				}.bind(that)
			});
		},
 
		sendInformationToSAP: function () {
			var dataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var oNewMovement = oView.getModel("NewMovement").getData();
			//Recapitulamos la información
			oNewMovement.PUsuario = dataUser.user;
			oNewMovement.PRol = dataUser.jobfunction;
			//oNewMovement.IPos = oNewMovement.PClMov;
			//oNewMovement.CrearMovMercToPosicion = oView.getModel("SelectedMovements").getData();
			var aSelectedMovementsSend = oView.getModel("SelectedMovements").getData();

			if (!oNewMovement.Xblnr)
				oNewMovement.Xblnr = "";
			oNewMovement.Xabln = "";

			oNewMovement.ReturnSet = [];
			oNewMovement.CrearMovMercToPosicion = [];
			
			//INI 14.10.2020: MOVS de mercancias: 101, 561, 201, 261, 122.
			var sBktxt = oNewMovement.Bktxt != undefined ? oNewMovement.Bktxt : "";
			oNewMovement.Bktxt = dataUser.user + "." + sBktxt; //Concatemanos usuario y nos quedamos con los 18 caracteres "que entren"                         
			//FIN 14.10.2020:
			for (var i in aSelectedMovementsSend) {
				//revisado con Luis María
				var oNewPosition = {};
				oNewPosition.RefDocYr = aSelectedMovementsSend[i].Mjahr ? aSelectedMovementsSend[i].Mjahr : "";
				oNewPosition.RefDoc = aSelectedMovementsSend[i].Mblnr ? aSelectedMovementsSend[i].Mblnr : "";
				oNewPosition.RefDocIt = aSelectedMovementsSend[i].LineId ? aSelectedMovementsSend[i].LineId : "0000";
				if (oNewMovement.PClMov === "261" || oNewMovement.PClMov === "561")
					oNewPosition.Kzbew = "";
				else
					oNewPosition.Kzbew = aSelectedMovementsSend[i].Kzbew ? aSelectedMovementsSend[i].Kzbew : "B";
				oNewPosition.Ebeln = aSelectedMovementsSend[i].Ebeln ? aSelectedMovementsSend[i].Ebeln : "";
				if (oNewMovement.PClMov === "561"){
					oNewPosition.Ebelp = "";
					oNewPosition.Amountlc = aSelectedMovementsSend[i].Amountlc ? aSelectedMovementsSend[i].Amountlc : "0";
				}else
					oNewPosition.Ebelp = aSelectedMovementsSend[i].Ebelp ? aSelectedMovementsSend[i].Ebelp : "";
				oNewPosition.Matnr = aSelectedMovementsSend[i].Matnr ? aSelectedMovementsSend[i].Matnr : "";
				oNewPosition.Erfmg = aSelectedMovementsSend[i].Erfmg ? aSelectedMovementsSend[i].Erfmg : "";
				oNewPosition.Erfme = aSelectedMovementsSend[i].Erfme ? aSelectedMovementsSend[i].Erfme : aSelectedMovementsSend[i].Meins;
				oNewPosition.Dmbtr = aSelectedMovementsSend[i].Dmbtr ? aSelectedMovementsSend[i].Dmbtr : "0";
				oNewPosition.Elikz = aSelectedMovementsSend[i].Menge = aSelectedMovementsSend[i].Erfmg ? true : false;
				oNewPosition.Werks = aSelectedMovementsSend[i].Werks ? aSelectedMovementsSend[i].Werks : "";
				oNewPosition.Lgort = aSelectedMovementsSend[i].Lgort ? aSelectedMovementsSend[i].Lgort : "";
				if (oNewMovement.PClMov === "261")
					oNewPosition.Lifnr = "";
				else
					oNewPosition.Lifnr = aSelectedMovementsSend[i].Lifnr ? aSelectedMovementsSend[i].Lifnr : "";
				oNewPosition.Grund = oNewMovement.reasonForCancellation ? oNewMovement.reasonForCancellation : "0000";
				oNewPosition.Kostl = aSelectedMovementsSend[i].Kostl ? aSelectedMovementsSend[i].Kostl : "";
				oNewPosition.Aufnr = aSelectedMovementsSend[i].Aufnr ? aSelectedMovementsSend[i].Aufnr : "";
				if (oNewMovement.PClMov === "261")
					oNewPosition.Vornr = "0010";
				else
					oNewPosition.Vornr = aSelectedMovementsSend[i].Vornr ? aSelectedMovementsSend[i].Vornr : "";
				oNewPosition.Rsnum = aSelectedMovementsSend[i].Rsnum ? aSelectedMovementsSend[i].Rsnum : "0000000000";
				oNewPosition.Rspos = aSelectedMovementsSend[i].Rspos ? aSelectedMovementsSend[i].Rspos : "0000";
				oNewPosition.Rsart = aSelectedMovementsSend[i].Rsart ? aSelectedMovementsSend[i].Rsart : "";
				if (oNewMovement.PClMov === "101" || oNewMovement.PClMov === "561") {
					oNewPosition.Entrydate = formatter.dateToDateSAP(aSelectedMovementsSend[i].entryDate); //aSelectedMovementsSend[i].entryDate.split("/")[2] + aSelectedMovementsSend[i].entryDate.split("/")[1] + aSelectedMovementsSend[i].entryDate.split("/")[0];
					//oNewPosition.entryState = aSelectedMovementsSend[i].entryState;
					oNewPosition.Formato = aSelectedMovementsSend[i].format;
					oNewPosition.Printdate = formatter.dateToDateSAP(aSelectedMovementsSend[i].printDate); //aSelectedMovementsSend[i].printDate.split("/")[2] + aSelectedMovementsSend[i].printDate.split("/")[1] + aSelectedMovementsSend[i].printDate.split("/")[0];
					oNewPosition.Printer = aSelectedMovementsSend[i].printer;//LOCAL
					oNewPosition.Printerprogram = aSelectedMovementsSend[i].printerProgramm;
					oNewPosition.Unitforprint = aSelectedMovementsSend[i].unitForPrint.toString();
				}
				
				delete oNewMovement.nCabecera;
				oNewMovement.CrearMovMercToPosicion.push(oNewPosition);
			}

			delete oNewMovement.moveClassDesc;
			delete oNewMovement.numOrder;
			delete oNewMovement.typeAction;
			delete oNewMovement.typeActionDesc;
			delete oNewMovement.docMat;
			delete oNewMovement.ceco;
			delete oNewMovement.order;
			delete oNewMovement.reasonForCancellation;
			delete oNewMovement.reasonForCancellationDesc;

			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				try{
					//FJGS posiblemente a futuro haya que apañarlo para que maneje varios
					oData = oData.CrearMovMercSet.results[0];
					if (oData.ReturnSet.results[0].Type === "E") {
					var sDetailMessage = "<strong>" + oData.ReturnSet.results[0].Message + "(" + oData.ReturnSet.results[0].Number +
						") </strong> \n";
					//Error en la creacion
					MessageBox.show(Utils.geti18n(that, "msgErrorMovementCreation") + ": " + oData.PClMov, {
						icon: MessageBox.Icon.ERROR,
						title: Utils.geti18n(that, "titleAppMovementGoods"),
						actions: [MessageBox.Action.CLOSE],
						details: sDetailMessage,
						contentWidth: "20%",
						onClose: function (oAction) {
							that.cleanWizard();
							that.editStepOne();
							oBusy.close();
						}.bind(this)
					});
						
				} else {
					//Recalculo Stock
					var increase = false;
					if (oNewMovement.PClMov === "101" || oNewMovement.PClMov === "123" || oNewMovement.PClMov === "202" || oNewMovement.PClMov === "262" || oNewMovement.PClMov === "561"){
						increase = true;
					}
					//FJGS actualizo stock en hana
					var material = [];
					oNewMovement.CrearMovMercToPosicion.forEach(function(o){
						var Labst = parseFloat(o.Erfmg);
						if(!increase){
							Labst = -Labst;
						}
						material.push({Werks: o.Werks, Lgort: o.Lgort, Matnr: o.Matnr, Labst: Labst});
					});
					HanaConnections.reloadStock({material: material}); 

					var sDetailMessage = oData.ReturnSet.results[0].Message;
					//Success en la creacion
					var sTotalMessage = sDetailMessage + "\n \n" + Utils.geti18n(that, "msgSuccessMovementCreated");
					if (oView.getModel("NewMovement").getData().PClMov === "101" ||
						oView.getModel("NewMovement").getData().PClMov === "561")
						sTotalMessage = sTotalMessage + "\n \n" + Utils.geti18n(that, "msgInfoPrintLabels");
					MessageBox.success(sTotalMessage, {
						icon: MessageBox.Icon.SUCCESS,
						title: Utils.geti18n(that, "titleAppMovementGoods"),
						actions: [MessageBox.Action.CLOSE],
						//details: sDetailMessage,
						contentWidth: "20%",
						onClose: function (oAction) {
							that.cleanWizard();
							that.editStepOne();
							oBusy.close();
						}.bind(this)
					});
				}
				
				}catch(e){
						oBusy.close();
						console.log(e);
					}
			};

			/*Funcion error de la llamada*/
			var fnError = function (error, response) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "msgErrorMovementCreation"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titleAppMovementGoods"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%",
					onClose: function (oAction) {
						that.cleanWizard();
						that.editStepOne();
						oBusy.close();
					}.bind(this)
				});
			};
			
			var oMercs = {CrearMovMercSet: [oNewMovement]};
			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/CrearMovMercsSet", {
				d: oMercs
			}, fnSuccess, fnError);
		},

		handleWizardSend: function () {
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCreate", [Utils.geti18n(that, 'txtMovGoods')]), "confirm", "create");
		},

		handleWizardCancel: function () {
			var oMaterials = new JSONModel([]);
			oView.setModel(oMaterials, "Movements");
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCancel"), "warning", "cancel");
		},

		/*  Clean Wizard */
		cleanWizard: function () {
			_wizard.discardProgress(_wizard.getSteps()[0]);
			_oNavContainer.backToPage(0);
			that._handleNavigationToStep(0);

			oView.byId("idTypeAction").setSelectedKey("");
			oView.byId("idMoveClass").setSelectedKey("");
			oView.byId("idreasonForCancellation").setSelectedKey("");
			oView.byId("idNumOrder").setValue("");
			oView.byId("idPedMat").setValue("");
			oView.byId("idDocOrderMat").setValue("");
			//oView.byId("idOrderMat").setValue("");
			oView.byId("idCeCo").setValue("");
			oView.byId("idOrder").setValue("");
			oView.byId("idDocMat").setValue("");

			oView.byId("idDeliveryNote").setValue("");
			oView.byId("idWaybill").setValue("");
			oView.byId("idMaterialVoucher").setValue("");
			oView.byId("taDescription").setValue("");
			oView.getModel("NewMovement").getData().Bktxt = "";
			oView.getModel("NewMovement").refresh();
			oView.byId("idDocMatElement").setVisible(false);
			oView.byId("idNumOrderElement").setVisible(false);
			oView.byId("idDocPedElement").setVisible(false);
			oView.byId("idDocOrderElement").setVisible(false);
			oView.byId("idCeCoElement").setVisible(false);
			oView.byId("idOrderElement").setVisible(false);

			that.setInitialStatusButtonsHeader();

			_wizard.invalidateStep(oView.byId("IdMoveStep"));
			_wizard.invalidateStep(oView.byId("MoveInfoStep"));

			var oMovTable = oView.byId("tbMovement");
			oMovTable.clearSelection();

			var oMaterials = new JSONModel([]);
			oView.setModel(oMaterials, "Movements");

			that.setMovementsInReview();
		},

		/**** EDITION FROM REVIEW ****/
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
			var iEditAlertStep = oEvent.getSource().data("editAlertStep");
			that._handleNavigationToStep(iEditAlertStep);
		},

		/****** LANGUAGES ******/
		onLanguageIcon: function (evt) {
			UserHandler.onLanguageIcon(that, evt);
		},

		/****** NAVEGACIONES ******/
		goTo: function (oEvent) {
			that.cleanWizard();
			var sViewName = oEvent.getSource().data("viewName");
			oRouter.navTo(sViewName, true);
		},

		goToLaunchPad: function (oEvent) {
			that.cleanWizard();
			oRouter.navTo("LaunchPad", true);
		},

		onLogOut: function () {
			that.cleanWizard();
			Utils.logOut(that, oRouter);
		},

		onNavBack: function () {
			that.cleanWizard();
			UserHandler.onNavBack(that);
		},
		
		//FJGS añado funciones de barcode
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
			if(sResult.length>8 && sResult[0] === '0'){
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
					oView.byId("idAddMaterials").setVisible(true);
					oView.byId("idSearchMaterialButtons").setVisible(false);
					oView.byId("idFormSearchMaterial").setExpanded(false);
					oView.byId("idSearch").setVisible(true);
					//Limpiamos posibles selecciones de la tabla 
					oView.byId("idSparePartsSearch").clearSelection();
					oView.byId("idAddMaterials").setVisible(true);
					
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
		
		onChangeSearchByMat: function(oEvent){
			var aAllMaterials = [];
			if (oView.getModel("Movements"))
				aAllMaterials = oView.byId("tbMovement").getModel("Movements").getData();
			var nMats = aAllMaterials.filter(function(o){return o.Matnr === oView.byId("inputSearchByMat").getValue();});
			
			if(nMats.length === 0){
				that.searchByMatNumber(oView.byId("inputSearchByMat").getValue());
			}
			
		},
		
		searchByMatNumber: function (Matnr) {
			//Buscamos el identificador que ha introducido el usuario
			oBusy.open();
			/*Funcion success de la lectura del cogido de barras*/
			var fnSuccess = function (oData) {
				oBusy.close();
				if (oData.results.length > 0) {
					var aAllMaterials;
					if (oView.getModel("Movements"))
						aAllMaterials = oView.byId("tbMovement").getModel("Movements").getData();
					else
						aAllMaterials = [];
					var mySelection = oData.results[0];
					var oSelectedMaterial = {};
					oSelectedMaterial.LineId = "";
					oSelectedMaterial.Matnr = mySelection.MATNR;
					oSelectedMaterial.Potx1 = mySelection.MAKTX;
					oSelectedMaterial.Matkl = mySelection.MATKL;
					oSelectedMaterial.Wgbez = "";
					oSelectedMaterial.Idnlf = "";
					oSelectedMaterial.Menge = mySelection.LABST;
					oSelectedMaterial.Meins = mySelection.MEINS;
					oSelectedMaterial.Erfmg = 0;
					oSelectedMaterial.Erfme = mySelection.MEINS;
					oSelectedMaterial.Aufnr = myOrder;
					oSelectedMaterial.Kostl = oView.getModel("NewMovement").getData().ceco ? oView.getModel("NewMovement").getData().ceco : "";
					oSelectedMaterial.Ltext = "";
					oSelectedMaterial.Werks = mySelection.SWERK;
					oSelectedMaterial.Lgort = mySelection.LGORT;
					oSelectedMaterial.Lgobe = "";
					oSelectedMaterial.Dmbtr = "";
					oSelectedMaterial.Lgpbe = mySelection.LGPBE;
					aAllMaterials.push(oSelectedMaterial);

					var oMaterials = new JSONModel(aAllMaterials);
					oView.setModel(oMaterials, "Movements");
					oView.byId("tbMovement").getModel("Movements").refresh();
					//oView.byId("tbMovement");
					
					oView.byId("inputSearchByMat").setValue("");
			} else {
					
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
				(new Filter("MATNR", FilterOperator.EQ, Matnr))
			];

			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Material", fnSuccess, fnError, aFilter, "", "");
		},

	});
});

/**
 * 
 * **** HARDCODE *****
		loadHardCodeData: function(sNum){
			if(sNum === "101"){
				var aDataMovements = [{
					line: "1",
					material : "50000360",
					materialDesc: "CORREA DENTADA 8 T5 340",
					articleGroup: "GU1812110 - Correas Generico",
					materialQuantity: "2", 
					unit: "UN",
					entryQuantity: "", 
					unit1: "UN",
					center: "FB16 - La Bureba", 
					warehouse: "5000 - Repuestos",
					location: "FG-5"
				},{
					line: "2",
					material : "50000361",
					materialDesc: "CORREA DENTADA 8 T5 280",
					articleGroup: "GU1812110 - Correas Generico",
					materialQuantity: "6", 
					unit: "UN",
					entryQuantity: "", 
					unit1: "UN",
					center: "FB16 - La Bureba", 
					warehouse: "5000 - Repuestos",
					location: "I-3.01"
				},{
					line: "3",
					material : "50000362",
					materialDesc: "CORREA DENTADA 16 T5 255",
					articleGroup: "GU1812110 - Correas Generico",
					materialQuantity: "5", 
					unit: "UN",
					entryQuantity: "", 
					unit1: "UN",
					center: "FB16 - La Bureba", 
					warehouse: "5000 - Repuestos",
					location: "B-5.02"
				}];
			}else if(sNum === "261"){
				var aDataMovements = [{
					line: "1",
					material : "50000350",
					materialDesc: "CORREA DENTADA 13 T5 330",
					exitQuantity: "5", 
					unit2: "UN",
					center: "FB16 - La Bureba", 
					warehouse: "5000 - Repuestos",
					location: "HI-1",
					order: "401380486"
				},{
					line: "2",
					material : "50000351",
					materialDesc: "CORREA DENTADA 25 AT5 420",
					exitQuantity: "7", 
					unit2: "UN",
					center: "FB16 - La Bureba", 
					warehouse: "5000 - Repuestos",
					location: "A-4.05",
					order: "401380486"
				}];
			}else {
				var aDataMovements = [{
					line: "0010",
					material : "SOOD1432",
					materialDesc: "GAS OIL",
					articleGroup: "",
					materialQuantity: "2.000", 
					unit: "UN",
					entryQuantity: "2.000", 
					unit1: "UN",
					center: "FB16", 
					warehouse: "5000",
					location: ""
				},{
					line: "0010",
					material : "SOOD1432",
					materialDesc: "GAS OIL",
					articleGroup: "",
					materialQuantity: "10.000", 
					unit: "UN",
					entryQuantity: "10.000", 
					unit1: "UN",
					center: "FB16", 
					warehouse: "5000",
					location: ""
				},{
					line: "0010",
					material : "GU1418100",
					materialDesc: "REPUESTO GEN MEC",
					articleGroup: "",
					materialQuantity: "10.000", 
					unit: "UN",
					entryQuantity: "10.000", 
					unit1: "UN",
					center: "FB16", 
					warehouse: "5000",
					location: ""
				}];
			}
			
			var oModelMovements = new JSONModel(aDataMovements);
			oView.byId("tbMovement").setModel(oModelMovements, "Movements");
		},
		
		*/