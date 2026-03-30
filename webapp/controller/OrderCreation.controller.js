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
	var oDataUser;
	var oBusy;
	var _wizard, _oNavContainer, _oWizardContentPage;
	var oSearchAddMaterialDialog;
	var equipGroup, equipLocation;

	return Controller.extend("CFG.AssetsManagement.controller.OrderCreation", {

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
			oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();

			oSearchAddMaterialDialog = this.byId("SearchAddMaterialDialog");

			_wizard = that.byId("CreateOrderWizard");
			_oNavContainer = that.byId("wizardNavContainer");
			_oWizardContentPage = that.byId("wizardContentPage");
			Fragment.load({
				name: "CFG.AssetsManagement.view.orderFragments.OrderCreationReview",
				controller: this
			}).then(function (oWizardReviewPage) {
				this._oWizardReviewPage = oWizardReviewPage;
				_oNavContainer.addPage(this._oWizardReviewPage);
			}.bind(this));

			var oNewOrder = {
				"location": "",
				"equipment": "",
				"orderClass": "",
				"description": "",
				"planiGroup": "",
				"activityClass": "",
				"job": "",
				"attachments": []
			};
			var oNewOrderModel = new JSONModel(oNewOrder);
			oView.setModel(oNewOrderModel, "NewOrder");

			oRouter.getRoute("OrderCreation").attachPatternMatched(this._onObjectMatched, this);
			Utils.setClock(that);
		},

		_onObjectMatched: function (oEvent) {
			oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			//Inicializamos los datos de la aplicacion
			var oNewOrder = {
				"location": "",
				"equipment": "",
				"orderClass": "",
				"description": "",
				"planiGroup": "",
				"activityClass": "",
				"job": "",
				"attachments": []
			};
			var oNewOrderModel = new JSONModel(oNewOrder);
			oView.setModel(oNewOrderModel, "NewOrder");

			that.loadHeader();
			that.setModelPickList();
			_wizard.invalidateStep(this.byId("OrderTypeStep"));
			_wizard.invalidateStep(this.byId("OrderInfoStep"));

			that._handleNavigationToStep(0);
			_wizard.discardProgress(_wizard.getSteps()[0]);
			//that.clearCreationProcess(false);
			//Recogemos valores de posibles trabajos abiertos del tecnico de mantenimiento
			this.getIniWorkTM();
		},

		/**
		 * Funcion para recoger valores de la tabla ORDER_NOTIFICATION para los tecnicos de mantenimiento
		 * Si hay valores nos indicará que no se le puede inicar automaticamente el trabajo para la orden que
		 * estan creando 
		 **/
		getIniWorkTM: function () {
			//Verficiamos rol
			if (oDataUser.jobfunction === "TM") {
				//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
				//Filtramos por usuario
				// var arrFilterUser = [new Filter("ARBID", FilterOperator.EQ, oDataUser.user)];
				//Filtro por el puesto de trabajo
				var arrFilterUser = [new Filter("ARBID", FilterOperator.EQ, oDataUser.workspace[0])];
				//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace

				/*Funcion success de la llamada*/
				/*Funcion exito de llamada*/
				var fnSuccess = function (oDataNotif) {
					//Guardamos el resultado en un modelo para que los datos sean accesibles despues de crear la orden
					var oModel = new JSONModel();
					if (oDataNotif.results.length > 0) {
						oModel.setData(oDataNotif.results);
					} else {
						oModel.setData([]);
					}
					oView.setModel(oModel, "OrderNotif");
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
			}
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleOrderCreation"));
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
				code: "GP",
				table: "Picklists"
			}, {
				code: "CAC",
				table: "Picklists"
			}, {
				code: "CO0",
				table: "Picklists"
			}, {
				code: "Workcenter",
				table: "Workcenter"
			}], that);
		},

		/*****  CREAR ORDEN *****/
		changeNotifictionType: function () {
			/*var sNotifictionType  = oView.byId("idEquipment").getSelectedKey();
			if(sNotifictionType === "R1"){
				oView.byId("idFormStop").setVisible(true);
				oView.byId("idSwitchStop").setVisible(true);
			}else{
				oView.byId("idFormStop").setVisible(false);
				oView.byId("idSwitchStop").setVisible(false);
			}*/
		},

		openCamera: function () {
			oRouter.navTo("Camera");
		},

		/* Si se selecciona una UT, filtar los equipos correspondientes*/
		selectEquipmentsfromUT: function () {
			var oBinding = oView.byId("idEquipment").getBinding("items");
			if (oView.byId("idLocation").getSelectedKey() !== "") {
				var aFilters = [new Filter("key", FilterOperator.EQ, "")];
				if (oView.byId("idLocation").getSelectedKey())
					aFilters.push(new Filter("TPLNR", FilterOperator.EQ, oView.byId("idLocation").getSelectedKey())); //selectKey del state
				var oFilter = new Filter({
					filters: aFilters,
					and: false
				});
				oBinding.filter(oFilter, sap.ui.model.FilterType.Application); //apply the filter
			} else if (oBinding !== undefined) {
				oBinding.filter([], sap.ui.model.FilterType.Application); //disable the filters
			}
			
			var aLocation = oView.getModel("Location").getData();
			oView.byId("idLocation").getSelectedKey();
			var sKey = oView.byId("idLocation").getSelectedKey();
			for (var i in aLocation)
				if (aLocation[i].TPLNR === sKey) {
					//FJGS BRL automatic planner group
					if(aLocation[i].INGRP !== "" && aLocation[i].INGRP != undefined  && aLocation[i].INGRP !== null){
						var groups = oView.getModel("GP").getData();
						var mygroup = groups.filter(function(g){
							return g.EXT_CODE === aLocation[i].INGRP;
						});
						if(mygroup.length>0){
							equipLocation = mygroup[0].EXT_CODE;
							
						}
					}
				}
			that._prepareGroup();
		},

		/* Si se selecciona un equipo, poner su UT correspondiente*/
		selectEquipmentsUT: function (oEvent) {
			equipGroup = null;
			var sKey = oEvent.getSource().getSelectedKey();
			var oNewOrder = oView.getModel("NewOrder").getData();
			oNewOrder.equipmentDesc = oEvent.getParameter("selectedItem").getProperty("text");

			var aEquipment = oView.getModel("Equipment").getData();
			oView.byId("idPlaniGroup").setSelectedKey();
			for (var i in aEquipment)
				if (aEquipment[i].EQUNR === sKey) {
					oView.byId("idLocation").setSelectedKey(aEquipment[i].TPLNR);
					oNewOrder.locationDesc = oView.byId("idLocation").getSelectedItem().getProperty("text");
					//FJGS BRL automatic planner group
					if(aEquipment[i].INGRP !== "" && aEquipment[i].INGRP != undefined  && aEquipment[i].INGRP !== null){
						var groups = oView.getModel("GP").getData();
						var mygroup = groups.filter(function(g){
							return g.EXT_CODE === aEquipment[i].INGRP;
						});
						if(mygroup.length>0){
							equipGroup = mygroup[0].EXT_CODE;
							
						}
					}
				}

			oEvent.getSource().close();
			that._prepareGroup();
			that.additionalInfoValidation(oEvent);
		},
		
		_prepareGroup: function(){
			var group;
			if(equipGroup !== null && equipGroup != undefined && equipGroup !== ""){
				group = equipGroup;
			} else if(equipLocation !== null && equipLocation != undefined && equipLocation !== ""){
				group = equipLocation;
			}
			oView.byId("idPlaniGroup").setSelectedKey(group);
		},

		/** Step Activation functions**/

		additionalInfoValidation: function (oEvent) {
		
			var oNewOrder = oView.getModel("NewOrder").getData();
			if (oEvent.getSource() === this.byId("idOrderClass"))
				oNewOrder.ordenClassDesc = oEvent.getParameter("selectedItem").getProperty("text");
			else if (oEvent.getSource() === this.byId("idEquipment"))
				oNewOrder.equipmentDesc = oEvent.getParameter("selectedItem").getProperty("text");
			else if (oEvent.getSource() === this.byId("idLocation")) {
				oNewOrder.locationDesc = oEvent.getParameter("selectedItem") ? oEvent.getParameter("selectedItem").getProperty("text") : "";
				that.selectEquipmentsfromUT();
			}

			var sOrdenClass = this.byId("idOrderClass").getSelectedKey();
			var sLocation = this.byId("idLocation").getSelectedKey();
			var sMaterial = this.byId("idMaterial").getText();
			var iAmount = this.byId("idMaterialAmount").getValue();
			var iMaxAmount = oView.getModel("NewOrder").getData().maxAmount;

			if ((sOrdenClass === "PM24" && sMaterial !== "" && sMaterial !== null && iAmount !== "" && iAmount !== 0 && parseInt(iAmount) <
					parseInt(iMaxAmount)) ||
				(sOrdenClass !== "" && sOrdenClass !== null && sLocation !== "" && sLocation !== null)) {
				this.byId("idMaterialAmount").setValueState("None");
				this.byId("idMaterialAmount").setValueStateText("");

				this.byId("inputStartDate").setDateValue(new Date());
				this.byId("inputStartHour").setDateValue(new Date());

				_wizard.validateStep(this.byId("OrderTypeStep"));

			} else if (parseInt(iAmount) > parseInt(iMaxAmount)) {
				this.byId("idMaterialAmount").setValueState("Error");
				this.byId("idMaterialAmount").setValueStateText("La cantidad no puede superar el stock: " + iMaxAmount);

				_wizard.invalidateStep(this.byId("OrderTypeStep"));
			} else {
				_wizard.invalidateStep(this.byId("OrderTypeStep"));
			}
			//oView.byId("idEquipment").setSelectedKey();
		},

		/**
		 * Funcion asociada al evento de cambiar la clase de orden y que carga los valores del desplegable de la
		 * clase de actividad
		 **/
		selectOrderClass: function (oEvent) {
			var sOrderType = oEvent.getSource().getSelectedKey();
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();

			that.cleanMaterial();
			that.cleanLocation();

			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUser'));
			};

			/*Carga de grupos de actividad*/
			var fnSuccess = function (oData) {
				//Setamos los datos en la vista en el core
				var oModel = new JSONModel(oData.results);
				oView.setModel(oModel, "CAC");
			};

			var aFilter = [(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("PICKLIST_TYPE", FilterOperator.EQ, "CAC")),
				(new Filter("PARENT_CODE", FilterOperator.Contains, sOrderType)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
			];

			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Picklists", fnSuccess, fnError, aFilter, "", "");

			//Validamos el paso actual
			this.additionalInfoValidation(oEvent);
		},

		cleanMaterial: function () {

			var oNewOrder = oView.getModel("NewOrder").getData();

			oNewOrder.Matnr = "";
			oNewOrder.Desc = "";
			oNewOrder.maxAmount = "";
			oNewOrder.Gamng = 0;
			oNewOrder.Gmeins = "";
			oNewOrder.Werksfrom = "";
			oNewOrder.Werksto = "";
			oNewOrder.Lgortfrom = "";
			oNewOrder.Lgortto = "";
			oView.byId("idMaterialAmount").setEnabled(false);

			oView.getModel("NewOrder").refresh();
		},

		cleanLocation: function () {
			var oNewOrder = oView.getModel("NewOrder").getData();
			oNewOrder.location = "";
			oNewOrder.equipment = "";
			oView.getModel("NewOrder").refresh();
		},

		additionalInfoVerification: function (oEvent) {
			var oNewOrder = oView.getModel("NewOrder").getData();
			if (oEvent.getSource() === this.byId("idPlaniGroup"))
				oNewOrder.planiGroupDesc = oEvent.getParameter("selectedItem").getProperty("text");
			else if (oEvent.getSource() === this.byId("slActivityClass"))
				oNewOrder.activityClassDesc = oEvent.getParameter("selectedItem").getProperty("text");
			else if (oEvent.getSource() === this.byId("slJobDefinition"))
				oNewOrder.jobDesc = oEvent.getParameter("newValue");

			var sDescription = this.byId("taDescription").getValue();
			var slPlaniGroup = this.byId("idPlaniGroup").getSelectedKey();
			var slActivityClass = this.byId("slActivityClass").getSelectedKey();
			var slJobDefinition = this.byId("slJobDefinition").getSelectedKey();

			if (sDescription.length > 0 && slJobDefinition !== null && slJobDefinition !== "" && slPlaniGroup !== "" && slPlaniGroup !== null && slActivityClass !== null && slActivityClass !== "" && slActivityClass !== null) { //&& slActivityClass !== null && slActivityClass !== null  && slPlaniGroup !== "" && slPlaniGroup !== null
				//Si el usuario es tecnico de mantenimiento filtramos los valores del puesto de trabajo solo para los suyos unico valor
				_wizard.validateStep(this.byId("OrderInfoStep"));
			} else {
				this.assignWorkCenterTM();
				_wizard.invalidateStep(this.byId("OrderInfoStep"));
			}
		},

		/*
		 * Funcion para asignar el valor del puesto de trabajo del tecnico de mantenimiento
		 */
		assignWorkCenterTM: function () {
			var oSelWorkCenter = this.byId("slJobDefinition");
			var oBinding = oSelWorkCenter.getBinding("items");
			if (oDataUser.jobfunction === "TM") {
				//Solamente mostramos el workcenter del usuario TM
				var aFilters = [new Filter("ARBPL", FilterOperator.EQ, oDataUser.workspace[0])];
				var oFilter = new Filter({
					filters: aFilters,
					and: false
				});
				oBinding.filter(oFilter, sap.ui.model.FilterType.Application); //aplicamos filtro
				//Setamos por defecto el valor del workcenter
				oSelWorkCenter.setSelectedKey(oDataUser.workspace[0]);
			} else {
				//Se visualizan todos los workcenters
				var aFilters = [new Filter("ARBPL", FilterOperator.EQ, "")];
				var oFilter = new Filter({
					filters: aFilters,
					and: false
				});
				oBinding.filter([]); //aplicamos filtro	
			}

		},

		handleWizardCancel: function () {
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCancel"), "warning", "cancel");
		},

		handleWizardSubmit: function () {
			var sOrder = Utils.geti18n(that, 'txtNewOrder');
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCreate", [sOrder]), "confirm", "create");
		},

		wizardCompletedHandler: function () {
			//Antes de continuar formamos el array de posibles adjuntos
			oView.getModel("NewOrder").getData().attachments = [];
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
					}
				}.bind(that)
			});
		},

		sendCreateSAP: function () {
			var dataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var oDataOrder = oView.getModel("NewOrder").getData();
			var oPost = {
				PRol: dataUser.jobfunction,
				PAutor: oDataUser.jobfunction === "TM" ? dataUser.workspace[0]: dataUser.user,//dataUser.user,
				PLangu: "",
				PModo: "OR",
				//Tplnr: oDataOrder.location,
				//Equnr: oDataOrder.equipment,
				Auart: oDataOrder.ordenClass,
				Ingrp: oDataOrder.planiGroup,
				Ilart: oDataOrder.activityClass,
				Gewrk: oDataOrder.job,
				CrearOrdenToTextoAmpliado: [],
				CrearOrdenToDatosAnexo: oDataOrder.attachments,
				ReturnSet: []
			};

			if (oDataOrder.ordenClass === "PM24") {
				oPost.Matnr = oDataOrder.Matnr;
				oPost.Gamng = oDataOrder.Gamng;
				oPost.Gmein = oDataOrder.Gmeins;
				oPost.WerksFrom = oDataOrder.Werksfrom;
				oPost.WerksTo = oDataOrder.Werksto;
				oPost.LgortFrom = oDataOrder.Lgortfrom;
				oPost.LgortTo = oDataOrder.Lgortto;
			} else {
				oPost.Tplnr = oDataOrder.location;
				oPost.Equnr = oDataOrder.equipment;
			}

			//Formamos los textos ampliados
			oPost.CrearOrdenToTextoAmpliado = Utils.formLongText(this.byId("taDescription").getValue());

			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				//Llamada correcta: Mostramos mensaje del return (solo contendrá un registro)
				oBusy.close();
				if (oData.ReturnSet.results[0].Type === "S") {
					//Creacion correcta
					MessageBox.success(oData.ReturnSet.results[0].Message, {
						onClose: function (oAction) {
							//Verificamos si el usuario tiene rol de TM para iniciar el trabajo en caso de que no tengo otros abiertos
							if (oDataUser.jobfunction === "TM") {
								//Inciamos trabajo 
								that.initWorkUser(oData.ReturnSet.results[0].MessageV2, oData.CrearOrdenToTextoAmpliado.results[0].TextLine);
							} else {
								// No tiene rol TM, continuamos con el proceso "normal"
								that.clearCreationProcess(true);
							}
						}
					});
				} else {
					//ERROR AL CREAR
					MessageBox.error(oData.ReturnSet.results[0].Message);
				}
			};

			/*Funcion error de la llamada*/
			var fnError = function (error, response) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "msgErrorCreateOrderAlert"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrortitCreateOrderAlert"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/CrearOrdenSet", oPost, fnSuccess, fnError);
		},

		/***
		 * Funcion que verifica si hay datos en el modelo OrderNotif para crear una entrada, en caso de que no haya datos, para
		 * la operacion inicial 0010
		 * @sAufnr: numero de orden creada
		 **/
		initWorkUser: function (sAufnr, opDesc) {
			var oDataNotif = oView.getModel("OrderNotif").getData();
			if (oDataNotif.length === 0) {
				oBusy.open();
				//No tiene trabajos iniciados mostramos mensaje y continuamos con el proceso "normal"
				//Formamos el objeto para crear el entrada en la tabla
				var oNewNotif = {
					AUFNR: sAufnr,
					VORNR: "0010",
					ARBID: oDataUser.workspace[0], //MOD FGP 05.10.2020: sustituimos el user id por el workspace //oDataUser.user,
					ARBID_DESC: oDataUser.workspacename[0], //MOD FGP 05.10.2020: sustituimos el user id por el workspace //oDataUser.name,
					START_DATE: new Date(),
					END_DATE: null,
					WORK_SHIFT: oDataUser.workshift,
					NOTIF_TEXT: "",
					NOTIF_END: "",
					OP_DESCRIPTION: opDesc
				};

				var fnSuccess = function (oData) {
					oBusy.close();
					MessageBox.success(Utils.geti18n(that, "successAsignedOperation"), {
						onClose: function (oAction) {
							oBusy.close();
							//Entrada creada
							that.clearCreationProcess(true);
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

			} else {
				//Ya tiene trabajos iniciados
				MessageBox.warning(Utils.geti18n(that, "msgWarningIniWorkCrea"), {
					onClose: function (oAction) {
						that.clearCreationProcess(true);
					}
				});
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
			var iEditOrderStep = oEvent.getSource().data("editOrderStep");
			that._handleNavigationToStep(iEditOrderStep);
		},

		/*****  ADJUNTOS   ****/
		/**
		 *  Funcion para recoger solamente los anexos del array que esten como items en el uploader
		 * (si no estan han sido borrados)
		 * NOTA: tenemos que hacer esto por el comportamiento estandar del component. La funcion fileDeleted
		 * no se dispara cuando el atributo instantUpload es false
		 **/
		setDataAttachment: function (ind) {
			var reader = new FileReader()
			var oNewOrder = oView.getModel("NewOrder").getData();

			//Recogemos los items (fichero que estan pendientes de subir)
			var aItems = oView.byId("idUploadCreationOrder").getItems();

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
					oNewOrder["attachments"].push(oNewAttchment);
					that.setDataAttachment(ind + 1);
				};

				reader.onerror = function (e) {
					sap.m.MessageToast.show(Utils.geti18n(that, 'msgErrorUploadAttachment'));
				};
			} else {
				//Continuamos a la vista de review
				var oNewOrderAttachments = oView.getModel("NewOrder").getData().attachments;
				var oNewOrderAttachmentsModel = new JSONModel(oNewOrderAttachments);
				//Recogemos la descripcion del puesto de trabajo , en caso de usarios con rol TM estos no cambian el valor y no se
				//recoge para mostrarlo en el resument
				oNewOrder.jobDesc = this.byId("slJobDefinition").getValue();
				oView.getModel("NewOrder").refresh();
				this._oWizardReviewPage.setModel(oNewOrderAttachmentsModel, "Attachments");
				_oNavContainer.to(this._oWizardReviewPage);
			}

		},

		/*   BOTÓN RESERVAR */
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

			oSearchAddMaterialDialog.open();
			//Configuracion de las opciones
			oView.byId("idSearchMaterialButtons").setVisible(true);
			oView.byId("idFormSearchMaterial").setVisible(false);
			oView.byId("idSparePartsSearch").setVisible(false);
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
					if (item[1] !== "")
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
					oView.byId("idSparePartsSearch").setVisible(true);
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
				var aMaterials = oView.byId("idSparePartsSearch").getModel("SparePartsSearch").getData();
				var oNewOrder = oView.getModel("NewOrder").getData();

				oNewOrder.Matnr = aMaterials[aSelIndices[0]].MATNR;
				oNewOrder.Desc = aMaterials[aSelIndices[0]].MAKTX;
				oNewOrder.maxAmount = aMaterials[aSelIndices[0]].LABST;
				oNewOrder.Gamng = 0;
				oNewOrder.Gmeins = aMaterials[aSelIndices[0]].MEINS;
				oNewOrder.Werksfrom = aMaterials[aSelIndices[0]].SWERK;
				oNewOrder.WerksfromDesc = oView.getModel("CurrentUser").getData().plantname;
				oNewOrder.Werksto = aMaterials[aSelIndices[0]].SWERK;
				oNewOrder.WerkstoDesc = oView.getModel("CurrentUser").getData().plantname;
				oNewOrder.Lgortfrom = aMaterials[aSelIndices[0]].LGORT;
				oNewOrder.Lgortto = aMaterials[aSelIndices[0]].LGORT;

				var aWarehouses = oView.getModel("AL").getData();
				for (var i in aWarehouses) {
					if (aWarehouses[i].EXT_CODE === aMaterials[aSelIndices[0]].LGORT) {
						oNewOrder.LgortfromDesc = aWarehouses[i].DESCRIPTION;
						oNewOrder.LgorttoDesc = aWarehouses[i].DESCRIPTION;
					}
				}
				oView.byId("idMaterialAmount").setEnabled(true);

				oView.getModel("NewOrder").refresh();
				oSearchAddMaterialDialog.close();
			} else {
				oView.byId("idMaterialAmount").setEnabled(false);
			}
		},

		changeWareHouseName: function (oEvent) {
			var oNewOrder = oView.getModel("NewOrder").getData();
			var aWarehouses = oView.getModel("AL").getData();
			for (var i in aWarehouses)
				if (aWarehouses[i].EXT_CODE === oNewOrder.Lgortto)
					oNewOrder.LgorttoDesc = aWarehouses[i].DESCRIPTION;
			oView.getModel("NewOrder").refresh();
		},

		closeMaterialDialog: function () {
			oSearchAddMaterialDialog.close();
		},

		/*****  CLEAR CREATION  ****/
		clearCreationProcess: function (bCancel) {
			oView.setModel(new JSONModel(), "NewOrder");
			oView.byId("idUploadCreationOrder").removeAllItems();

			_wizard.invalidateStep(this.byId("OrderTypeStep"));
			_wizard.invalidateStep(this.byId("OrderInfoStep"));

			that._handleNavigationToStep(0);
			_wizard.discardProgress(_wizard.getSteps()[0]);
			if (bCancel)
				UserHandler.onNavBack(that);
		},

		/****  NAVEGACIÓN ****/
		onNavBack: function () {
			that.clearCreationProcess();
			UserHandler.onNavBack(that);
		},

		goToLaunchPad: function (oEvent) {
			oRouter.navTo("LaunchPad", true);
		},

		onLogOut: function () {
			Utils.logOut(that, oRouter);
		},

		/**** HEADER ****/
		onLanguageIcon: function (oEvent) {
			UserHandler.onLanguageIcon(that, oEvent);
		},

		onLanguageChange: function (oEvent) {
			UserHandler.onLanguageChange(that, oEvent);
			//that._prepareCombobox();
			//that._getMatchCodes();
		},
	});

});