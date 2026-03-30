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
	var that, oView, oRouter;
	var oBusy;
	var _wizard, _oNavContainer, _oWizardContentPage, oCloneEquipModel;

	return Controller.extend("CFG.AssetsManagement.controller.AlertCreation", {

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

			_wizard = that.byId("CreateAlertWizard");
			_oNavContainer = that.byId("wizardNavContainer");
			_oWizardContentPage = that.byId("wizardContentPage");
			Fragment.load({
				name: "CFG.AssetsManagement.view.alertFragments.AlertCreationReview",
				controller: this
			}).then(function (oWizardReviewPage) {
				this._oWizardReviewPage = oWizardReviewPage;
				_oNavContainer.addPage(this._oWizardReviewPage);
			}.bind(this));

			oRouter.getRoute("AlertCreation").attachPatternMatched(this.onObjectMatched, this);
			Utils.setClock(that);

			var modelApp = {
				"mode": "display"
			};
			var oModel = new JSONModel(modelApp);
			oView.setModel(oModel, "Mode");
			
			var oNewAlert = {
				"location": "",
				"equipment": "",
				"attachments": [],
				"description": ""
			};
			// if(sap.ui.core.routing.HashChanger.getInstance().getHash().split("/")[1] !== "null"){
			// 	oNewAlert.description = sap.ui.core.routing.HashChanger.getInstance().getHash().split("/")[1].split("-----")[0];
			// 	oNewAlert.location = sap.ui.core.routing.HashChanger.getInstance().getHash().split("/")[1].split("-----")[2];
			// 	oNewAlert.equipment = sap.ui.core.routing.HashChanger.getInstance().getHash().split("/")[1].split("-----")[1];
			// }
			var oNewAlertModel = new JSONModel(oNewAlert);
			oView.setModel(oNewAlertModel, "NewAlert");
			var visblePhen = {
				"mode": false
			};
			var visbleModelPhen = new JSONModel(visblePhen);
			oView.setModel(visbleModelPhen, "visbleModelPhen");
		},

		/**
		 * Funcion del routing de la vista, se ejecuta cada vez que se navega a la misma
		 **/
		onObjectMatched: function (oEvent) {
			//Limpiamos modelo por si hay datos de una creacion anterior
			var oNewAlert = {
				"location": "",
				"equipment": "",
				"attachments": [],
				"description": ""
			};
			if(oEvent.getParameter("arguments").DOCMEASURE !== "null"){
				oNewAlert.description =	oEvent.getParameter("arguments").DOCMEASURE.split("-----")[0];
				oNewAlert.location = oEvent.getParameter("arguments").DOCMEASURE.split("-----")[2];
				oNewAlert.equipment = oEvent.getParameter("arguments").DOCMEASURE.split("-----")[1];
			}
			var oNewAlertModel = new JSONModel(oNewAlert);
			var visblePhen = {
				"mode": false
			};
			var visbleModelPhen = new JSONModel(visblePhen);
			oView.setModel(visbleModelPhen, "visbleModelPhen");
			//Limpiamos items
			oView.byId("idUploadCreationAlert").removeAllItems();
			oView.setModel(oNewAlertModel, "NewAlert");
			//Carga de datos de cabecera
			that.loadHeader();
			//Cargamos los modelos de las picklist de core en la vista
			that.setModelPickList();
			that.clearCreationProcess(false);
			if(oEvent.getParameter("arguments").DOCMEASURE !== "null"){
				oView.getModel("NewAlert").getData().description =	oEvent.getParameter("arguments").DOCMEASURE.split("-----")[0];
				oView.getModel("NewAlert").getData().location = oEvent.getParameter("arguments").DOCMEASURE.split("-----")[2];
				oView.getModel("NewAlert").getData().equipment = oEvent.getParameter("arguments").DOCMEASURE.split("-----")[1];
				oView.getModel("NewAlert").refresh(true);
			}
			
			//JRLM CFES00004519 INICIO
			oView.byId("tableDatePickerUTBox").setVisible(false);
			oView.byId("btnSearchAlertUT").setVisible(false);
			//JRLM CFES00004519 FIN
			
		},

		loadHeader: function () {
			oView.byId("backButtonAlert").setVisible(true);
			oView.byId("hdrTitleAlert").setText(Utils.geti18n(that, "titleAlertCreation"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
		},
		
		/*****  CARGA DE DATOS *****/
		/**
		 * Funcion para setear los modelo de las picklist instanciados en el core en los desplegables/campos de la vista
		 * NOTA: el modelo de equipos puede cambiar, clonaremos el mismo para evitar machacar los datos
		 **/
		setModelPickList: function () {
			var oCore = sap.ui.getCore();

			/* carga de las picklists*/
			Utils.checkAndLoadPicklists([{
				code: "Location",
				table: "Location"
			},{
				code: "Equipment",
				table: "Equipment"
			}, {
				code: "EA",
				table: "Picklists"
			}, {
				code: "TA",
				table: "Picklists"
			}, {
				code: "PA",
				table: "Picklists"
			}], that);
			
			
			/** Tras la carga de las picklist, quitamos la opción de P1 para los avisos si el usuario tiene roles de mantenimiento**/
			var aAlertTypes = oView.byId("idNotifictionType").getModel("TA").getData();
			for(var i in aAlertTypes){
				if(aAlertTypes[i].EXT_CODE === "P1" && (oCore.getModel("CurrentUser").getData().jobfunction === "SM" 
					|| oCore.getModel("CurrentUser").getData().jobfunction === "TM"))
					aAlertTypes[i].enabled = false;
				else
					aAlertTypes[i].enabled = true;
				//FJGS solo se permite crear avisos tipo T1 si TPM está desabilitada
				if(aAlertTypes[i].EXT_CODE === "T1" && oCore.getModel("CurrentUser").getData().TPMVisible)
					aAlertTypes[i].enabled = false;
			}
			var oMolel = new JSONModel(aAlertTypes);
			oView.byId("idNotifictionType").setModel(oMolel, "TA");
			
			//FJGS solo se permite crear avisos tipo T1 si TPM está desabilitada
			
		},
		
		/**
		 * Funcion generica para la carga de picklist
		 * @sName: nombre de la pickList
		 * @sParent(opcional): codigo para filtrar por la columna PARENT_CODE
		 **/
		loadPickList: function (sName, sParent) {
			var oCore = sap.ui.getCore();
			var oDataUser = oCore.getModel("CurrentUser").getData();
			//Filtros para recoger la picklist
			var aFilters = [
				(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language)),
				(new Filter("PICKLIST_TYPE", FilterOperator.EQ, sName)),
			]
			if (sParent != undefined){
				//Parametro opicional de parent
				aFilters.push((new Filter("PARENT_CODE", FilterOperator.Contains, sParent)));
			};
			
			/**Funcion success de la lectura*/
			var fnSuccess = function(oData){
				oData.results.sort(function (a, b) {
				  if (parseInt(a.EXT_CODE) > parseInt(b.EXT_CODE)) {
				    return 1;
				  }
				  if (parseInt(a.EXT_CODE) < parseInt(b.EXT_CODE)) {
				    return -1;
				  }
				  // a must be equal to b
				  return 0;
				});
		 		var oModel = new JSONModel(oData.results);
		 		oView.setModel(oModel, sName);
		 		oModel.refresh();
		 	};
		 	/**Funcion error de la lectura*/
		 	var fnError = function(){
		 		MessageBox.error(utils.geti18n(that, 'msgErrorGetPicklist'));	
		 	};
		 
		 	HanaConnections.readTable("/Picklists", fnSuccess, fnError, aFilters, "", "");

		},
		
		/*****  CREAR ORDEN *****/
		changeNotifictionType: function () {
			var oNewAlert = oView.getModel("NewAlert").getData();
			var sNotifictionType = oView.byId("idNotifictionType").getSelectedKey();
			if (sNotifictionType === "R1") {
				oView.byId("idFormStop").setVisible(true);
				oView.byId("idSwitchStop").setVisible(true);
				oNewAlert.stop = "Yes";
				oNewAlert.stopDesc = "Yes";
			} else {
				oView.byId("idFormStop").setVisible(false);
				oView.byId("idSwitchStop").setVisible(false);
				oNewAlert.stop = "No";
				oNewAlert.stopDesc = "No";
			}
		},

		/**
		 * Funcion que se dispara al cambiar la ubicacion tecnica.
		 * Se cargaran los valores del desplegable de equipos correspondientes la ubicacione seleccionada
		 * Se verificarán los pasos
		 **/
		changeLocation: function (oEvent) {
			//Solo mostraremos en el desplegable de equipos los que coincidan con la ubicacion tecnica seleccionada
			var oNewAlert = oView.getModel("NewAlert").getData();
			var oComboEquip = this.byId("idEquipment");
			var arrEquipment = [];
			var oCore = sap.ui.getCore();
			var dataEquipments = oCore.getModel("Equipment").getData();
			var sKey;
			oView.byId("btnSearchAlertUT").setVisible(true);
			if(oEvent.getParameter("selectedItem")){
				sKey = oEvent.getParameter("selectedItem").getKey();
				/* seteamos la descripción de la UT seleccionada en el modelo */
				oNewAlert.locationDesc = oEvent.getParameter("selectedItem").getProperty("text");
			
				oComboEquip.setBusy(true);
				//Recorremos el array de elementos seleccionados e introducimos solo los equipos que correspondan
				try {
					var arrEquipSelec = dataEquipments.filter(element => {
						return element.TPLNR === sKey;
					});
					//Si hay coincidencias agregamos al array de resultados
					arrEquipment.push.apply(arrEquipment, arrEquipSelec);
	
				} catch (oError) {
					//Error al realizar el filtro por ubicaciones: mostramos mensaje
					MessageToast.show(Utils.geti18n(that, 'msgErrorFilterEquipments'));
				}
			}else{
				var arrEquipSelec = dataEquipments.filter(element => {
					return true;
				});
				//Si hay coincidencias agregamos al array de resultados
				arrEquipment.push.apply(arrEquipment, arrEquipSelec);
				oNewAlert.locationDesc = "";
			}
				

			//Verficamos resultados de la búsqueda de equipos			
			if (arrEquipment.length > 0) {
				//Formamos modelo con array de resultados
				var oModelEquip = new JSONModel(arrEquipment);
				oModelEquip.setSizeLimit(arrEquipment.length);
				oView.setModel(oModelEquip, "Equipment");
				oModelEquip.refresh();
			} else {
				//El array de resultados viene vacio por ninguna concidencia (no deberia ocurrir) o por error
				oCloneEquipModel = $.extend(true, {}, oCore.getModel("Equipment"));
				oCloneEquipModel.setSizeLimit(oCore.getModel("Equipment").length);
				oView.setModel(oCloneEquipModel, "Equipment");
				oCloneEquipModel.refresh();
			}
			oComboEquip.setBusy(false);

			//Limpiamos selección del desplegable de equipos
			this.byId("idEquipment").clearSelection();
			oView.byId("idEquipment").setSelectedKey();

			//Se verifica el paso actual
			this.additionalInfoValidation(oEvent);
		},
		
		/* Si se selecciona un equipo, poner su UT correspondiente*/
		selectEquipmentsUT: function (oEvent) {
			var sKey = oEvent.getSource().getSelectedKey();
			var oNewAlert = oView.getModel("NewAlert").getData();
			oNewAlert.equipmentDesc = oEvent.getParameter("selectedItem").getProperty("text");
			
			var aEquipment = oView.getModel("Equipment").getData();
			var aLocations = oView.getModel("Location").getData();
			for(var i in aEquipment)
				if(aEquipment[i].EQUNR === sKey){
					oView.byId("idLocation").setSelectedKey(aEquipment[i].TPLNR);
					for(var j in aLocations)
						if(aLocations[j].TPLNR === aEquipment[i].TPLNR)
							oNewAlert.locationDesc = aEquipment[i].TPLNR + " - " + aLocations[j].PLTXT;
				}
			that.additionalInfoValidation(oEvent);
		},

		/** Step Activation functions**/
		additionalInfoValidation: function (oEvent) {
			var oNewAlert = oView.getModel("NewAlert").getData();
			
			if (oEvent.getSource() === oView.byId("idNotifictionType")){
				//Cargamos grupos de fallo con el tipo de alerta seleccionada
				this.loadPickList("GF", oView.byId("idNotifictionType").getSelectedKey());
				//Limpiamos desplegables que dependen de este valor
				this.byId("slFailureType").clearSelection();
				this.byId("slFailureGruop").clearSelection();
			}
			if(oView.byId("idNotifictionType").getSelectedKey() === "R1" && sap.ui.getCore().getModel("CurrentUser").getData().BreakDown === true){
				oView.getModel("visbleModelPhen").getData().mode = true;	
			} else{
				oView.getModel("visbleModelPhen").getData().mode = false;	
			}
			oView.getModel("visbleModelPhen").refresh();
			/*if(oEvent.getSource() === oView.byId("idLocation"))
				oNewAlert.locationDesc = oEvent.getParameter("selectedItem").getProperty("text");
			else if(oEvent.getSource() === oView.byId("idEquipment"))
				oNewAlert.equipmentDesc = oEvent.getParameter("selectedItem").getProperty("text");*/
			if(oEvent.getSource() === oView.byId("idNotifictionType")){
				oNewAlert.alertTypeDesc = oEvent.getParameter("newValue");
				if(oView.byId("idNotifictionType").getSelectedKey() === "R1"){
					oNewAlert.priority = "1";
					oView.byId("slPriority").setSelectedKey("1");
					oNewAlert.priorityDesc = oView.byId("slPriority").getSelectedItem() ? oView.byId("slPriority").getSelectedItem().mProperties.text : "";
				
				}else if(oView.byId("idNotifictionType").getSelectedKey() === "P1"){
					oNewAlert.priority = "3";
					oView.byId("slPriority").setSelectedKey("3");
					oNewAlert.priorityDesc = oView.byId("slPriority").getSelectedItem() ? oView.byId("slPriority").getSelectedItem().mProperties.text : "";
					
				}else if(oView.byId("idNotifictionType").getSelectedKey() === "C1" ||
						 oView.byId("idNotifictionType").getSelectedKey() === "T1" ||
						 oView.byId("idNotifictionType").getSelectedKey() === "A1"){
					oNewAlert.priority = "2";
					oView.byId("slPriority").setSelectedKey("2");
					oNewAlert.priorityDesc = oView.byId("slPriority").getSelectedItem() ? oView.byId("slPriority").getSelectedItem().mProperties.text : "";
				}
				//INI FGP 01.10.2020: Establecemos por defecto el grupo de fallo segun el tipo de notificacion
				var sNotificationType = oView.byId("idNotifictionType").getSelectedKey();
				var sDefaultGroup = "PM0001"; //Por defecto se establece PM0001
				if (sNotificationType === "T1")
					sDefaultGroup = "PM0002"; //Caso especial para las T1
				oView.byId("slFailureGruop").setSelectedKey(sDefaultGroup);
				this.loadPickList("TF", sDefaultGroup);
				//FIN FGP 01.10.2020:
			}
				
			var sLocation = oView.byId("idLocation").getSelectedKey();
			var sEquipment = oView.byId("idEquipment").getSelectedKey();
			var sNotType = oView.byId("idNotifictionType").getSelectedKey();

			if ((sLocation !== "" && sLocation !== null && sNotType !== "" && sNotType !== null) ||
				(sEquipment !== "" && sEquipment !== null && sNotType !== "" && sNotType !== null)) {
				_wizard.validateStep(oView.byId("AlertTypeStep"));
			} else {
				_wizard.invalidateStep(oView.byId("AlertTypeStep"));
			}

			that.changeNotifictionType();
		},

		additionalInfoVerification: function (oEvent) {
			var oNewAlert = oView.getModel("NewAlert").getData();
			if(oEvent.getSource() === this.byId("slFailureGruop")){
				oNewAlert.failureGroupDesc = oEvent.getParameter("selectedItem").getProperty("text");
				this.byId("slFailureType").clearSelection();
				this.loadPickList("TF", this.byId("slFailureGruop").getSelectedKey());
			}else if(oEvent.getSource() === this.byId("slFailureType")){
				oNewAlert.failureTypeDesc = oEvent.getParameter("selectedItem").getProperty("text");
			}else if(oEvent.getSource() === this.byId("slPriority"))
				oNewAlert.priorityDesc = oEvent.getParameter("selectedItem").getProperty("text");
				
			var sDescription = this.byId("taDescription").getValue();
			var slFailureGroup = this.byId("slFailureGruop").getSelectedKey();
			var slFailureType = this.byId("slFailureType").getSelectedKey();
			var slPriority = this.byId("slPriority").getSelectedKey();
			if(oView.byId("slFailureGruop").getSelectedItem()){
				oNewAlert.failureGroupDesc = oView.byId("slFailureGruop").getSelectedItem().getText();
			}
			

			if (sDescription && slFailureType !== "" && slPriority !== "" &&
				slFailureType !== null && slPriority !== null && slFailureGroup !== "" && slFailureGroup !== null) {
					if(oView.byId("idNotifictionType").getSelectedKey() !== "R1" ){
						_wizard.validateStep(this.byId("AlertInfoStep"));
					} else {
						if(oView.getModel("visbleModelPhen").getData().mode === true){
								if(oView.byId("whatPurpose").getValue() !== "" && 
								oView.byId("howMethod").getValue() !== "" && oView.byId("whenEvent").getValue() !== "" && 
								oView.byId("wherePlace").getValue() !== "" && oView.byId("whoPerson").getValue() !== "" && 
									oView.byId("whichTrend").getValue() !== ""){ //&& oView.byId("taDescriptionPhenomenon").getValue() !== ""
									_wizard.validateStep(this.byId("AlertInfoStep"));	
									var breakdownFileObj = {
										"whatPurpose": oView.byId("whatPurpose").getValue(),
										"howMethod": oView.byId("howMethod").getValue(),
										"whenEvent": oView.byId("whenEvent").getValue(),
										"wherePlace": oView.byId("wherePlace").getValue(),
										"whoPerson": oView.byId("whoPerson").getValue(),
										"whichTrend": oView.byId("whichTrend").getValue(),
										// "formDescriptionPhenomenon": oView.byId("taDescriptionPhenomenon").getValue()
									};
									var breakdownFileModel = new JSONModel(breakdownFileObj);
									oView.setModel(breakdownFileModel, "breakdownFileModel");
									oView.getModel("breakdownFileModel").refresh();
								} else{
									_wizard.invalidateStep(this.byId("AlertInfoStep"));
									var breakdownFileObj = {
										"whatPurpose": oView.byId("whatPurpose").getValue(),
										"howMethod": oView.byId("howMethod").getValue(),
										"whenEvent": oView.byId("whenEvent").getValue(),
										"wherePlace": oView.byId("wherePlace").getValue(),
										"whoPerson": oView.byId("whoPerson").getValue(),
										"whichTrend": oView.byId("whichTrend").getValue(),
										// "formDescriptionPhenomenon": oView.byId("taDescriptionPhenomenon").getValue()
									};
									var breakdownFileModel = new JSONModel(breakdownFileObj);
									oView.setModel(breakdownFileModel, "breakdownFileModel");
									oView.getModel("breakdownFileModel").refresh();
								}
						} else{
							_wizard.validateStep(this.byId("AlertInfoStep"));	
						}
					}
					
				
			} else {
				_wizard.invalidateStep(this.byId("AlertInfoStep"));
			}
		},

		handleWizardCancel: function () {
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCancel"), "warning", "cancel");
		},

		handleWizardSubmit: function (oEvent) {
			// if(that.checkAllFields()){
				var sCreation = oEvent.getSource().data("creation");
				that._handleMessageBoxOpen(Utils.geti18n(that, "msgCreateInfo", [sCreation]), "confirm", "create");
			// } else{
			// 	MessageBox.show(Utils.geti18n(that, "msgCompleteFieldsBreakdownFile"), {
			// 		icon: MessageBox.Icon.ERROR,
			// 		title: Utils.geti18n(that, "titErrorLoadPickUser"),
			// 		actions: [MessageBox.Action.CLOSE],
			// 		//details: ,
			// 		contentWidth: "20%"
			// 	});
			// }
		},
		
		checkAllFields: function(){
			var oModelNewAlert = oView.getModel("NewAlert").getData();
			var boolCheck = false;
			if(oModelNewAlert.locationDesc !== "" && oModelNewAlert.equipmentDesc !== "" && oModelNewAlert.alertTypeDesc !== "" && 
				oModelNewAlert.description !== "" && oModelNewAlert.priorityDesc !== "" && oModelNewAlert.stopDesc !== "" && 
				oModelNewAlert.failureGroupDesc !== "" && oModelNewAlert.failureTypeDesc !== ""){
					if(oView.getModel("visbleModelPhen").getData().mode === true){
						var oModelBreakdown = oView.getModel("breakdownFileModel").getData();
						if(oModelBreakdown.whatPurpose !== "" && oModelBreakdown.howMethod !== "" && oModelBreakdown.whenEvent !== "" &&
							oModelBreakdown.wherePlace !== "" && oModelBreakdown.whoPerson !== "" && oModelBreakdown.whichTrend !== "" &&
							oModelBreakdown.formDescriptionPhenomenon !== ""){
							boolCheck = true;		
						}
					} else{
						boolCheck = true;	
					}
				
			}else{
				boolCheck = false;	
			}
			return boolCheck;
		},

		wizardCompletedHandler: function () {
			//Antes de continuar formamos el array de posibles adjuntos
			oView.getModel("NewAlert").getData().attachments = [];
			this.setDataAttachment(0);
		},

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

		addAlertAttachment:function (oEvent) {
			var reader = new FileReader();
			var file = oEvent.getParameter("files")[iNumFiles - 1];
			var oNewAlert = oView.getModel("NewAlert").getData();
			
			reader.onload = function (e) {
				//Limpiamos todos los posibles valors previos
				oNewAlert["attachments"] = [];
				//Completamos array de adjuntos
				that.setDataAttachment(0);
			};

			reader.onerror = function (e) {
				sap.m.MessageToast.show(Utils.geti18n(that, 'msgErrorUploadAttachment'));
			};
			//Leemos fichero para esperar a que se cargue el file reader y empezar a formar el array
			reader.readAsDataURL(file);
		},
		
		sendCreateSAP: function () {
			var dataUser = sap.ui.getCore().getModel("CurrentUser").getData();

			//Formamos el objeto que se envia a SAP para la creacion de un aviso
			var oPost = {
				PRol: dataUser.jobfunction,
				PAutor: dataUser.user,
				PLangu: dataUser.language,
				Qmart: this.byId("idNotifictionType").getSelectedKey(),
				Tplnr: this.byId("idLocation").getSelectedKey(),
				Equnr: this.byId("idEquipment").getSelectedKey(),
				Priok: this.byId("slPriority").getSelectedKey(),
				Qmgrp: this.byId("slFailureGruop").getSelectedKey(),
				Qmcod: this.byId("slFailureType").getSelectedKey(),
				Msaus: this.byId("idSwitchStop").getVisible(),
				CrearAvisoToTextoAmpliado: [],
				CrearAvisoToDatosAnexo: oView.getModel("NewAlert").getData().attachments,
				ReturnSet: []
			};

			//Formamos los textos ampliados
			oPost.CrearAvisoToTextoAmpliado = Utils.formLongText(this.byId("taDescription").getValue());

			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
				if(oView.byId("idNotifictionType").getSelectedKey() === "R1" && sap.ui.getCore().getModel("CurrentUser").getData().BreakDown === true){
					that.createPhenomHANA(oData);
				} else{
					MessageBox.success(oData.ReturnSet.results[0].Message, {
						onClose: function (oAction) {
							that.clearCreationProcess(true);
							oBusy.close();
						}.bind(this)
					});
				}
				
			};

			/*Funcion error de la llamada*/
			var fnError = function (error, response) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "titleAppAlert"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrorAlertCreated"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/CrearAvisoSet", oPost, fnSuccess, fnError);
		},
		
		createPhenomHANA: function(data){
			
			var hanaObjToSend = {
					"ALERT_ID": data.ReturnSet.results[0].MessageV2,
					"PHENOM_WHAT": oView.byId("whatPurpose").getValue(),
					"PHENOM_HOW": oView.byId("howMethod").getValue(),
					"PHENOM_WHEN": oView.byId("whenEvent").getValue(),
					"PHENOM_WHERE": oView.byId("wherePlace").getValue(),
					"PHENOM_WHO": oView.byId("whoPerson").getValue(),
					"PHENOM_WHICH": oView.byId("whichTrend").getValue(),
					"PHENOM_DESCRIP":"",
					//"PHENOM_DESCRIP":oView.byId("taDescriptionPhenomenon").getValue(),
					"ORDER_ID": "",
					"IMPLEMENTS_MA_CILA": "",
					"IMPLEMENTS_PM": "",
					"IMPLEMENTS_VISUAL_AIDS":"",
					"IMPLEMENTS_POKA_YOKE": "",
					"OPLS_TRAINING": "",
					"OTHER": "",
					"COMMENT": "",
					"RESPONSIBLE": "",
					"PLANNED_DATE": "",
					"COMPLETED": ""
			};
				
			var fnSuccessHana = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
			
				MessageBox.success(Utils.geti18n(that, "msgCreateBreakdownFile") + " " + data.ReturnSet.results[0].MessageV2, {
					onClose: function (oAction) {
						that.clearCreationProcess(true);
						oBusy.close();
					}.bind(this)
				});
				
			};	
			var fnErrorHana = function (error, response) {
				oBusy.close();
				// var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "msgErrorBreakdownFile")  + " " + data.ReturnSet.results[0].MessageV2, {
					icon: MessageBox.Icon.ERROR,
					actions: [MessageBox.Action.CLOSE],
					details: error,
					contentWidth: "20%"
				});
			};
			HanaConnections.callAjax("/BreakdownFile.xsjs" , "POST", fnSuccessHana, fnErrorHana, JSON.stringify(hanaObjToSend));
		},
		
		/**
		 *  Funcion para recoger solamente los anexos del array que esten como items en el uploader
		 * (si no estan han sido borrados)
		 * NOTA: tenemos que hacer esto por el comportamiento estandar del component. La funcion fileDeleted
		 * no se dispara cuando el atributo instantUpload es false
		 **/
		setDataAttachment: function(ind){
			var reader = new FileReader()
			var oNewAlert = oView.getModel("NewAlert").getData();
			
			//Recogemos los items (fichero que estan pendientes de subir)
			var aItems = oView.byId("idUploadCreationAlert").getItems();

			if (ind < aItems.length && aItems.length !== 0){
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
					oNewAlert["attachments"].push(oNewAttchment);
					that.setDataAttachment(ind+1);
				};
	
				reader.onerror = function (e) {
					sap.m.MessageToast.show(Utils.geti18n(that, 'msgErrorUploadAttachment'));
				};
			}else{
				if(that.checkAllFields()){
					//Continuamos a la vista de review
					var oNewAlertAttachments = oView.getModel("NewAlert").getData().attachments;
					var oNewAlertAttachmentsModel = new JSONModel(oNewAlertAttachments);
					this._oWizardReviewPage.setModel(oNewAlertAttachmentsModel, "Attachments");
					_oNavContainer.to(this._oWizardReviewPage);
				} else{
					MessageBox.show(Utils.geti18n(that, "msgCompleteFieldsBreakdownFile"), {
						icon: MessageBox.Icon.ERROR,
						title: Utils.geti18n(that, "titErrorLoadPickUser"),
						actions: [MessageBox.Action.CLOSE],
						//details: ,
						contentWidth: "20%"
				});
			}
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
			var iEditAlertStep = oEvent.getSource().data("editAlertStep");
			that._handleNavigationToStep(iEditAlertStep);
		},

		/*****  CLEAR CREATION  ****/
		clearCreationProcess: function (bCancel) {
			oView.byId("idLocation").setSelectedKey("");
			oView.byId("idEquipment").setSelectedKey("");
			oView.byId("idNotifictionType").setSelectedKey("");
			oView.byId("slPriority").setSelectedKey("");
			oView.byId("slFailureGruop").setSelectedKey("");
			oView.byId("slFailureType").setSelectedKey("");

			oView.byId("taDescription").setValue("");
			
			oView.byId("whatPurpose").setValue("");
			oView.byId("howMethod").setValue("");
			oView.byId("whenEvent").setValue("");
			oView.byId("wherePlace").setValue("");
			oView.byId("whoPerson").setValue("");
			oView.byId("whichTrend").setValue("");
			//oView.byId("taDescriptionPhenomenon").setValue("");

			oView.byId("idFormStop").setVisible(false);
			oView.byId("idSwitchStop").setVisible(false);

			oView.byId("idUploadCreationAlert").removeAllItems();
			
			var oNewAlertAttachments = oView.getModel("NewAlert").getData().attachments;
			var oNewAlertAttachmentsModel = new JSONModel(oNewAlertAttachments);
			this._oWizardReviewPage.setModel(oNewAlertAttachmentsModel, "Attachments");

			_wizard.invalidateStep(this.byId("AlertTypeStep"));
			_wizard.invalidateStep(this.byId("AlertInfoStep"));
			that._handleNavigationToStep(0);
			_wizard.discardProgress(_wizard.getSteps()[0]);
			if(bCancel)
				//oRouter.navTo("AlertManagement", true); // stef comenta esto y añade la linea de abajo
				UserHandler.onNavBack(that);
		},

		/**** NAVEGACIÓN  ****/
		onNavBack: function () {
			that.clearCreationProcess(false);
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
		
		//JRLM CFES00004519 INICIO
		searchSameAlertUT: function(oEvent){
			oBusy.open();
				//Formamos los filtros
			oView.byId("tableDatePickerUTBox").setVisible(true);
				var arrFilter = [];
				
				//Recogemos datos del usuario logueado
				var oDatCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
				
				//Filtro nombre usuario
				
				if(oDatCurrentUser.user != null){
					arrFilter.push(new Filter("PAutor", FilterOperator.EQ, oDatCurrentUser.user));
					
					//FJGS nuevo filtro de días por planta
					arrFilter.push(new Filter("PDias", FilterOperator.EQ, oDatCurrentUser.PDias));
				}else{
					arrFilter.push(new Filter("PAutor", FilterOperator.EQ, ""));
				}
				//Filtro rol
				arrFilter.push(new Filter("PRol", FilterOperator.EQ, oDatCurrentUser.jobfunction));
				//Filtro de planta
				arrFilter.push(new Filter("PPlanta", FilterOperator.EQ, oDatCurrentUser.plant));
				
				var sParam = "BQ"; //Establecemos por defecto el valor BQ (parametro para la rfc de SAP)
				//Filtro para las fechas
				//var sDateIni = formatter.dateToDateSAP(new Date());
				if(that.byId("idDateUTFilter").getDateValue() === null  || that.byId("idDateUTFilter").getDateValue() === undefined || that.byId("idDateUTFilter").getDateValue() === ""){
					var sDateToDay = new Date();
					var SDateIni =  new Date(sDateToDay);
					SDateIni.setDate(SDateIni.getDate() - 15);
					sDateIni = formatter.dateToDateSAP(SDateIni);
					sDateToDay = formatter.dateToDateSAP(sDateToDay);
					arrFilter.push(new Filter("PFechaDe", FilterOperator.EQ, sDateIni));
					arrFilter.push(new Filter("PFechaHasta", FilterOperator.EQ, sDateToDay));	
				} else{
					var sDateIni = formatter.dateToDateSAP(that.byId("idDateUTFilter").getDateValue());
					arrFilter.push(new Filter("PFechaDe", FilterOperator.EQ, sDateIni));
					var sDateEnd = formatter.dateToDateSAP(that.byId("idDateUTFilter").getSecondDateValue());
					arrFilter.push(new Filter("PFechaHasta", FilterOperator.EQ, sDateEnd));	
				}
				

			//Filtro para ubicaciones
			if (that.byId("idLocation").getSelectedKey() !== "" && that.byId("idLocation").getSelectedKey() !== null && that.byId("idLocation").getSelectedKey() !== undefined){
				var arrLocation = that.byId("idLocation").getSelectedKey();
					arrFilter.push(new Filter("TUbicacion", FilterOperator.EQ, arrLocation));	
			} else{
				return;
			}
				//Filtro para equipos
			if (that.byId("idEquipment").getSelectedKey() !== "" && that.byId("idEquipment").getSelectedKey() !== null && that.byId("idEquipment").getSelectedKey() !== undefined){
				var arrEquipment = that.byId("idEquipment").getSelectedKey();
				arrFilter.push(new Filter("TEquipo", FilterOperator.EQ, arrEquipment));
			}
			//Filtro para estados
			arrFilter.push(new Filter("TEstado", FilterOperator.EQ, "E0014"));	
			arrFilter.push(new Filter("TEstado", FilterOperator.EQ, "E0013"));

				
			//Filtro para el parametro de entrada de la configuracion de la RFC
			arrFilter.push(new Filter("PParam", FilterOperator.EQ, sParam));
				
			var fnSuccess = function (oDataRet) {
				var oModel = new JSONModel(oDataRet.results);
				oView.setModel(oModel, "SameUTModel");
					
				oBusy.close();
			};

			/**Implementacion de llamada con error**/
			var fnError = function (error, response) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message +"(" + error.statusCode + ") " + error.statusText  + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "titleAppAlert"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrorAlertList"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};
			//Realizamos Get
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/ListaAvisoSet", arrFilter, {}, fnSuccess, fnError);
			
		},
		//JRLM CFES00004519 FIN

		onLanguageChange: function (evt) {
			UserHandler.onLanguageChange(that, evt);
			//that._prepareCombobox();
			//that._getMatchCodes();
		},

	});

});