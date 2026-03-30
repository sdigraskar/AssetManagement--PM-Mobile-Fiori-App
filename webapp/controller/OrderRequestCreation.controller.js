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

	return Controller.extend("CFG.AssetsManagement.controller.OrderRequestCreation", {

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

			_wizard = that.byId("CreateOrderRequestWizard");
			_oNavContainer = that.byId("wizardNavContainer");
			_oWizardContentPage = that.byId("wizardContentPage");
			Fragment.load({
				name: "CFG.AssetsManagement.view.OrderRequestFragments.OrderRequestCreationReview",
				controller: this
			}).then(function (oWizardReviewPage) {
				this._oWizardReviewPage = oWizardReviewPage;
				_oNavContainer.addPage(this._oWizardReviewPage);
			}.bind(this));

			oRouter.getRoute("OrderRequestCreation").attachPatternMatched(this.onObjectMatched, this);
			Utils.setClock(that);

			var modelApp = {
				"mode": "display"
			};
			var oModel = new JSONModel(modelApp);
			oView.setModel(oModel, "Mode");
			
			var oNewOrderRequest = {
				"location": "",
				"equipment": "",
				"attachments": []
			};
			var oNewOrderRequestModel = new JSONModel(oNewOrderRequest);
			oView.setModel(oNewOrderRequestModel, "NewOrderRequest");
		},

		/**
		 * Funcion del routing de la vista, se ejecuta cada vez que se navega a la misma
		 **/
		onObjectMatched: function (oEvent) {
			//Limpiamos modelo por si hay datos de una creacion anterior
			var oNewOrderRequest = {
				"warehouse": "",
				"center": "",
				"attachments": []
			};
			var oNewOrderRequestModel = new JSONModel(oNewOrderRequest);
			//Limpiamos items
			oView.byId("idUploadCreationOrderRequest").removeAllItems();
			oView.setModel(oNewOrderRequestModel, "NewOrderRequest");
			oView.byId("idCreationDate").setDateValue(new Date());
			
			//Carga de datos de cabecera
			that.loadHeader();
			//Carga de datos de dialogo
			that.loadSearchData("FB16");
			//Cargamos los modelos de las picklist de core en la vista
			that.setModelPickList();
			that.clearCreationProcess(false);
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleOrderRequestCreation"));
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
				code: "TF",
				table: "Picklists"
			}, {
				code: "TA",
				table: "Picklists"
			}, {
				code: "PA",
				table: "Picklists"
			}], that);
			
			
			/** Tras la carga de las picklist, quitamos la opción de P1 para los avisos si el usuario tiene roles de mantenimiento**/
			var aOrderRequestTypes = oView.byId("idNotifictionType").getModel("TA").getData();
			for(var i in aOrderRequestTypes){
				if(aOrderRequestTypes[i].EXT_CODE === "P1" && (oCore.getModel("CurrentUser").getData().jobfunction === "SM" 
					|| oCore.getModel("CurrentUser").getData().jobfunction === "TM"))
					aOrderRequestTypes[i].enabled = false;
				else
					aOrderRequestTypes[i].enabled = true;
			}
			var oMolel = new JSONModel(aOrderRequestTypes);
			oView.byId("idNotifictionType").setModel(oMolel, "TA");
		},
		
		loadSearchData: function(sLocation){
			var fnSuccess = function (oData) {
				//Setamos los datos en la vista en el core
				var oModel = new JSONModel(oData.results);
				oModel.setSizeLimit(oData.results.length);
				oView.byId("idMaterialTable").setModel(oModel, "Material");
			};
	
			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetMaterial'));
			};
	
			//Filtros de planta
			var aFilters = [(new Filter("SWERK", FilterOperator.EQ, sLocation))]; //HARDCODE PB16
			aFilters.push(new Filter("LANGU", FilterOperator.EQ, "ES")); //HARDCODE idioma ES
			var oFilters = new Filter({ filters: aFilters, and: true });
	
			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Material" , fnSuccess, fnError, oFilters, "", "");
		},
		
		/**** ACTIVACIÓN DE STEPS****/

		/** Step Activation functions**/
		additionalInfoValidation: function (oEvent) {
			
			var sCreation = oView.byId("idCreationDate").getDateValue();
			var sCenter = oView.byId("idCenters").getSelectedKey();
			var sWarehouse = oView.byId("idWarehouses").getSelectedKey();

			if (sCreation !== "" && sCreation !== null && sCenter !== "" && sCenter !== null &&
				sWarehouse !== "" && sWarehouse !== null ) {
				_wizard.validateStep(oView.byId("OrderRequestTypeStep"));
			} else {
				_wizard.invalidateStep(oView.byId("OrderRequestTypeStep"));
			}
		},

		additionalInfoVerification: function (oEvent) {
			var oNewOrderRequest = oView.getModel("NewOrderRequest").getData();
			/*if(oEvent.getSource() === this.byId("idWholeWarehouse"))
				oNewOrderRequest.failureTypeDesc = oEvent.getParameter("selectedItem").getProperty("text");
			else if(oEvent.getSource() === this.byId("slPriority"))
				oNewOrderRequest.priorityDesc = oEvent.getParameter("selectedItem").getProperty("text");*/
				
			var checkWholeWare = this.byId("idWholeWarehouse").getSelected();
			var checkWholeLoc = this.byId("idWholeLoc").getSelected();
			var checkSelection = this.byId("idSelection").getSelected();
			var selection = this.byId("idSelection").getSelectedKey();

			if (checkWholeWare !== "" || checkWholeLoc !== "" ||
				(checkSelection !== null && selection !== null)) {
				_wizard.validateStep(this.byId("OrderRequestInfoStep"));
			} else {
				_wizard.invalidateStep(this.byId("OrderRequestInfoStep"));
			}
		},

		handleWizardCancel: function () {
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCancel"), "warning", "cancel");
		},

		handleWizardSubmit: function (oEvent) {
			var sCreation = oEvent.getSource().data("creation");
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCreate", [sCreation]), "confirm", "create");
		},

		wizardCompletedHandler: function () {
			//Antes de continuar formamos el array de posibles adjuntos
			oView.getModel("NewOrderRequest").getData().attachments = [];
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

		addOrderRequestAttachment:function (oEvent) {
			var reader = new FileReader();
			var file = oEvent.getParameter("files")[iNumFiles - 1];
			var oNewOrderRequest = oView.getModel("NewOrderRequest").getData();
			
			reader.onload = function (e) {
				//Limpiamos todos los posibles valors previos
				oNewOrderRequest["attachments"] = [];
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
				Qmgrp: "PM0001", //todo: este campo en un futuro ira en funcion de un desplegable
				Qmcod: this.byId("slFailureType").getSelectedKey(),
				Msaus: this.byId("idSwitchStop").getVisible(),
				CrearAvisoToTextoAmpliado: [],
				CrearAvisoToDatosAnexo: oView.getModel("NewOrderRequest").getData().attachments,
				ReturnSet: []
			};

			//Formamos los textos ampliados
			oPost.CrearAvisoToTextoAmpliado = Utils.formLongText(this.byId("taDescription").getValue());

			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
				MessageBox.success(oData.ReturnSet.results[0].Message, {
					onClose: function (oAction) {
						that.clearCreationProcess(true);
						oBusy.close();
					}.bind(this)
				});
			};

			/*Funcion error de la llamada*/
			var fnError = function (error, response) {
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
			SAPConnections.create(oModel, "/CrearAvisoSet", oPost, fnSuccess, fnError);
		},
		
		/**
		 *  Funcion para recoger solamente los anexos del array que esten como items en el uploader
		 * (si no estan han sido borrados)
		 * NOTA: tenemos que hacer esto por el comportamiento estandar del component. La funcion fileDeleted
		 * no se dispara cuando el atributo instantUpload es false
		 **/
		setDataAttachment: function(ind){
			var reader = new FileReader()
			var oNewOrderRequest = oView.getModel("NewOrderRequest").getData();
			
			//Recogemos los items (fichero que estan pendientes de subir)
			var aItems = oView.byId("idUploadCreationOrderRequest").getItems();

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
					oNewOrderRequest["attachments"].push(oNewAttchment);
					that.setDataAttachment(ind+1);
				};
	
				reader.onerror = function (e) {
					sap.m.MessageToast.show(Utils.geti18n(that, 'msgErrorUploadAttachment'));
				};
			}else{
				//Continuamos a la vista de review
				var oNewOrderRequestAttachments = oView.getModel("NewOrderRequest").getData().attachments;
				var oNewOrderRequestAttachmentsModel = new JSONModel(oNewOrderRequestAttachments);
				this._oWizardReviewPage.setModel(oNewOrderRequestAttachmentsModel, "Attachments");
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
			var iEditOrderRequestStep = oEvent.getSource().data("editOrderRequestStep");
			that._handleNavigationToStep(iEditOrderRequestStep);
		},

		/*****  CLEAR CREATION  ****/
		clearCreationProcess: function (bCancel) {
			oView.byId("idCreationDate").setDateValue(new Date());
			oView.byId("idCenters").setSelectedKey("");
			oView.byId("idWarehouses").setSelectedKey("");

			oView.byId("idWholeWarehouse").setSelected(false);
			oView.byId("idWholeLoc").setSelected(false);
			oView.byId("idSelection").setSelected(false);

			oView.byId("idUploadCreationOrderRequest").removeAllItems();
			
			var oNewOrderRequestAttachments = oView.getModel("NewOrderRequest").getData().attachments;
			var oNewOrderRequestAttachmentsModel = new JSONModel(oNewOrderRequestAttachments);
			this._oWizardReviewPage.setModel(oNewOrderRequestAttachmentsModel, "Attachments");

			_wizard.invalidateStep(this.byId("OrderRequestTypeStep"));
			_wizard.invalidateStep(this.byId("OrderRequestInfoStep"));
			that._handleNavigationToStep(0);
			_wizard.discardProgress(_wizard.getSteps()[0]);
			if(bCancel)
				//oRouter.navTo("OrderRequestManagement", true); // stef comenta esto y añade lo de abajo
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

	});

});