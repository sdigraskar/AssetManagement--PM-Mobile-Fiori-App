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
	var oBusy, oOrderCreation, oCloneModel, oNotifStop;
	var oCloneEquipModel;
	var oDataUser;
	var aMandatoryCreate = ["idOrderClass", "idWorkCenter", "idPlanGroup"];//, "idPlanGroup", "idActClass"
	var oCloseDialog;
	/*FIN DECLARACION VARIABLES GLOBALES*/

	return Controller.extend("CFG.AssetsManagement.controller.AlertDetail", {

		/**
		 * Called when a controller is instantiated and its View controls (if available) are already created.
		 * Can be used to modify the View before it is displayed, to bind event handlers and do other one-time initialization.
		 * @memberOf CampoFrio.view.UserManagement
		 */
		formatter: formatter,

		onInit: function () {
			that = this;
			oView = that.getView();
			that.getUsers();
			oBusy = this.byId("BusyDialog");
			oOrderCreation = this.byId("OrderCreationDialog");
			oCloseDialog = this.byId("idCloseDialog");
			oNotifStop = this.byId("NotifStop");
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);

			oRouter.getRoute("AlertDetail").attachPatternMatched(this.onObjectMatched, this);
			Utils.setClock(that);

			var modelApp = {
				"mode": "display",
				"modeAlertData": "display",
				"modeFailureData": "display",
				"modeStop": "display",
				//Atributos para la visualizacion o no de la botonera
				"modeEdit": false, //Flag para habilitar edicion datos de aviso generales
				"modeEditData": false, //Flag para campos de datos de la orden (salvo puesto de trabajo) 
				"modeWorkspace": false, //Flag exclusivo para puesto de trabajo
				"modeEditPosition": false, //Flag para habilitar edicion de posiciones
				"modeCreateOrder": false, //Flag para visualizacion de boton crear orden		
				"modeNotifOK": false, //Flag para visualizacion de boton notif ok
				"modeNotifStop": false, //Flag para visualizacion de boton parada notif
				"modeApprove": false, //Flag para visualizacion de boton aprobar	
				"modeCancel": false, //Flag para visualizacion de boton anular
				"modeEquipUT": false // CFES00004519 JRLM flag para que se active la edicion de equipos y UT
			};
			var oModel = new JSONModel(modelApp);
			oView.setModel(oModel, "Mode");
			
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
			oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			//Datos de cabecera de la vista
			that.loadHeader();
			//Seteamos el detalle en la seccion de datos de averia
			oView.byId("idDetailPage").setSelectedSection(oView.byId("AlertDetail"));
			//Recogemos datos del detalle del aviso
			var sAlertId = oEvent.getParameter("arguments").ALERTID;
			that.getAlertDetail(sAlertId);
			//Cargamos los modelos de las picklist de core en la vista
			that.setModelPickList();
			//Recogemos valores de posibles trabajos abiertos del tecnico de mantenimiento
			that.getIniWorkTM();
			var visblePhen = {
				"mode": false
			};
			var visbleModelPhen = new JSONModel(visblePhen);
			oView.setModel(visbleModelPhen, "visbleModelPhen");
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleAppAlert"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
		},

		//**************       CARGA DE DATOS            **********

			/**
		 * Funcion para recoger valores de la tabla ORDER_NOTIFICATION para los tecnicos de mantenimiento
		 * Si hay valores nos indicará que no se le puede inicar automaticamente el trabajo para la orden que
		 * estan creando 
		 **/
		getIniWorkTM: function () {
			//Verficiamos rol
			if (oDataUser.jobfunction === "TM") {
				//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
				// //Filtramos por usuario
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
		/**
		 * Funcion para coger los datos de los usuarios de Hana
		 **/
		getUsers: function () {
			oView.setModel(sap.ui.getCore().getModel("Users"), "Users");
		},
		/**
		 * Funcion para setear los modelo de las picklist instanciados en el core en los desplegables/campos de la vista
		 **/
		setModelPickList: function () {
			var oCore = sap.ui.getCore();
			var oDataUser = oCore.getModel("CurrentUser").getData();

			var oCore = sap.ui.getCore();
			//PickList equipos (Clonado)
			oCloneEquipModel = $.extend(true, {}, oCore.getModel("Equipment"));
			oView.setModel(oCloneEquipModel, "Equipment");

			/* carga de las picklists*/
			var aListPickList = [{
				code: "Location",
				table: "Location"
			},{
				code: "COA",
				table: "Picklists"
			}, {
				code: "GP",
				table: "Picklists"
			}, {
				code: "PA",
				table: "Picklists"
			}];
			//Los tecnicos de mantenimiento se tratan de forma aparte debido a que el desplegable solo
			//contendrá los valores del workcenter asigando previamente y su propio puesto de trabajo
			if (oDataUser.jobfunction !== "TM") {
				//No es Tecnico de mantenimiento, cargamos todos los valores
				aListPickList.push({
					code: "Workcenter",
					table: "Workcenter"
				})
			}

			Utils.checkAndLoadPicklists(aListPickList, that);
			
			
			//Temporal!!!
			var slcNotResolveData =
				[{"key":"", text: ""},
				{"key": "CN", "text": Utils.geti18n(that, "itmAnul")},
				{"key": "RP","text": Utils.geti18n(that, "itmRept")},
				{"key": "NR","text": Utils.geti18n(that, "itmNotRes")}];
						
			var slcNR = new JSONModel(slcNotResolveData);
			oView.setModel(slcNR,"slcNR");
		},

		/**
		 * Funcion para recoger el detalle del aviso desde SAP
		 **/
		getAlertDetail: function (sAlertId) {
			oBusy.open();
			//Funcion success de la llamada
			var fnSuccess = function (oDataAlert) {
				oBusy.close();
				//Setamos los datos en el modelo de la vista
				oView.byId("idLocationFilter").setValue(oDataAlert.Tplnr);
				oView.byId("idEquipmentFilter").setValue(oDataAlert.Equnr);
				var oDetailModel = new JSONModel(oDataAlert);
				oView.setModel(oDetailModel, "AlertDetail");
				oDetailModel.refresh();
				//Construimos los datos del formulario de posiciones
				that.paintPositions(oDataAlert.AvisosToPosicion.results);
				//Tratamos la tabla de textos
				that.readTexts(oDataAlert.AvisosToTextoAmpliado.results);
				//Cargamos la picklist de ubicaciones con la ubicacion del aviso
				that.changeLocation(oDataAlert.Tplnr);
				//Debido a que el component del uploader NO FUNCIONA BIEN REFRESCANDO MODELOS tratamos a parte sus datos
				that.formModelAttachment(oDataAlert.AvisosToDatosAnexo.results);
				//Clonamos el modelo con los datos de backend
				oCloneModel = $.extend(true, {}, oDetailModel);
				//Recogemos el Rol del autor del aviso en Hanna (según equipo funcional SAP no puede almacenarlo/devolverlo... ¿?)
				that.getAuthorRole(oDataAlert);
				//Cargamos las picklist de los desplegables de posiciones
				that.loadPositionPickList(oDataAlert);
				//NOTA: Caso particular de los tecnicos de mantenimiento, los valores del desplegable del puesto de trabajo 
				//seran solo los del aviso y el del propio puesto de trabajo del usuario
				var oCore = sap.ui.getCore();
				var oDataUser = oCore.getModel("CurrentUser").getData();
				if (oDataUser.jobfunction === "TM") {
					//Es tecnico de mantenimiento, cargamos valores para caso particular
					that.loadPickListTM(oDataAlert, oDataUser);
				}
				//Cargamos los valores para el desplegable de grupos de fallo en funcion del tipo de fallo
				that.loadGFAlert(oDataAlert.Qmart, oDataUser);
				//Cagamos los valores del desplegable de Código del Tipo de Fallo en funcion del grupo de fallo
				that.loadTFAlert(oDataAlert.Qmgrp, oDataUser);
				
				if(oView.getModel("AlertDetail").getData().Qmart === "R1" && sap.ui.getCore().getModel("CurrentUser").getData().BreakDown === true){
					oView.getModel("visbleModelPhen").getData().mode = true;
					
					that.getBreakDownFields(sAlertId);
				} else{
					oView.getModel("visbleModelPhen").getData().mode = false;	
				}
				oView.getModel("visbleModelPhen").refresh();
			};

			//Funcion error de la llamada
			var fnError = function (error, response) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "titleAppAlert"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrorAlertDetail"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};
			//Configuramos el expand
			var oCallParameters = {
				"$expand": "AvisosToPosicion,AvisosToTextoAmpliado,AvisosToDatosAnexo"
			};
			//Realizamos Get
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/AvisoSet('" + sAlertId + "')", [], oCallParameters, fnSuccess, fnError);
		},
		
		
		getBreakDownFields:function(alertId){
			oBusy.open();	
			var fnSuccess = function (data) {
			oBusy.close();
			var breakdownModel= new JSONModel(data[0]);
			oView.setModel(breakdownModel, "breakdownModel");
			
					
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
			HanaConnections.callAjax("/BreakdownFile.xsjs?UID=" + alertId, "GET", fnSuccess, fnError);
		},

		/**
		 * Funcion para recoger el rol del usuario que ha creado el aviso. 
		 * HAY QUE IR A HANA A RECOGERLO!!! Según equipo funcional no es posible almacenarlo en SAP
		 * @sAuthor: codigo de usuario que ha creado el aviso
		 **/
		getAuthorRole: function (oDataAlert) {
			//Llamamos a XSJS para devolver el rol
			//NOTA: usamos xsjs por motivos de seguridad
			var fnSuccess = function (sRol) {
				//Configuramos la botonera con el rol del usuario que creo el aviso
				that.configModelButton(oDataAlert, sRol);
			};

			var fnError = function (error) {
				//Error en la llamada, seguimos sin el rol del usuario que creo el aviso
				that.configModelButton(oDataAlert, null);
			};
			HanaConnections.callAjax("/UserRole.xsjs?user=" + oDataAlert.Qmnam, "GET", fnSuccess, fnError);
		},

		/**
		 * Funcion para cargar los valores del desplegable de tipo de fallo en funcion del grupo de fallo
		 * @sGroup: grupo de fallo
		 * @oDataUser: datos del usuario logueado
		 **/
		loadTFAlert: function (sGroup, oDataUser) {
			//Filtros para recoger la picklist
			var aFilters = [
				(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language)),
				(new Filter("PICKLIST_TYPE", FilterOperator.EQ, "TF")),
				(new Filter("PARENT_CODE", FilterOperator.EQ, sGroup))
			];

			var fnSuccess = function (oDataFailureType) {
				oDataFailureType.results.sort(function (a, b) {
					if (parseInt(a.EXT_CODE) > parseInt(b.EXT_CODE)) {
						return 1;
					}
					if (parseInt(a.EXT_CODE) < parseInt(b.EXT_CODE)) {
						return -1;
					}
					// a must be equal to b
					return 0;
				});
				var oModel = new JSONModel(oDataFailureType.results);
				oView.setModel(oModel, "TF");
				oModel.refresh();
			};

			var fnError = function () {
				MessageBox.error(utils.geti18n(that, 'msgErrorGetPicklist'));
			};

			HanaConnections.readTable("/Picklists", fnSuccess, fnError, aFilters, "", "");
		},

		/**
		 * Funcion para cargar los valores del desplegable de grupo de fallo en funcion del tipo de aviso
		 * @sType:tipo de aviso
		 * @oDataUser: datos del usuario logueado
		 **/
		loadGFAlert: function (sType, oDataUser) {
			//Filtros para recoger la picklist
			var aFilters = [
				(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language)),
				(new Filter("PICKLIST_TYPE", FilterOperator.EQ, "GF")),
				(new Filter("PARENT_CODE", FilterOperator.Contains, sType))
			];

			var fnSuccess = function (oDataFailureType) {
				var oModel = new JSONModel(oDataFailureType.results);
				oView.setModel(oModel, "GF");
				oModel.refresh();
			};

			var fnError = function () {
				MessageBox.error(utils.geti18n(that, 'msgErrorGetPicklist'));
			};

			HanaConnections.readTable("/Picklists", fnSuccess, fnError, aFilters, "", "");
		},

		/**
		 * Funcion para cargar valores de picklist en el puesto de trabajo para tecnicos de mantenimiento
		 * @oDataUser: datos del usuario
		 * @oDataAlert: datos del aviso
		 **/
		loadPickListTM: function (oDataAlert, oDataUser) {
			//Filtros para recoger la picklist
			var aFilters = [
				(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("ARBPL", FilterOperator.EQ, oDataUser.workspace[0])),
				(new Filter("ARBPL", FilterOperator.EQ, oDataAlert.Gewrk))
			];

			var fnSuccess = function (oDataWorkcenter) {
				var oModel = new JSONModel(oDataWorkcenter.results);
				oView.setModel(oModel, "Workcenter");
				oModel.refresh();
			};

			var fnError = function () {
				MessageBox.error(utils.geti18n(that, 'msgErrorGetPicklist'));
			};

			HanaConnections.readTable("/Workcenter", fnSuccess, fnError, aFilters, "", "");
		},

		/**
		 * Funcion que se ejecuta al seleccionar un grupo de fallo
		 **/
		onChangeFailGroup: function (oEvent) {
			//Recogmemos el grupo de fallo y los datos del usuario para informar a la funcion que carga
			//los tipos de fallo
			var sKey = oEvent.getParameter("selectedItem").getKey();
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			oView.byId("idFailureType").clearSelection();
			that.loadTFAlert(sKey, oDataUser);
		},

		/**
		 * Los valores de los desplegbles de posiciones se cargan a aparte porque dependen de los datos de las aviso
		 **/
		loadPositionPickList: function (oDataAlert) {
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();

			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUser'));
			};

			/*Carga de grupos de actividad*/
			var fnSuccessActGroup = function (oData) {
				//Setamos los datos en la vista en el core
				var oModel = new JSONModel(oData.results);
				oView.setModel(oModel, "GA");
			};

			var aFilterActGroup = [(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("PICKLIST_TYPE", FilterOperator.EQ, "GA")),
				(new Filter("PARENT_CODE", FilterOperator.Contains, oDataAlert.Qmart)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
			];

			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Picklists", fnSuccessActGroup, fnError, aFilterActGroup, "", "");

			/*Carga de Grupo Subsistema (Grupos de averia)*/
			var fnSuccessSubSistGroup = function (oData) {
				//Setamos los datos en la vista en el core
				var oModel = new JSONModel(oData.results);
				oView.setModel(oModel, "GS");
			};

			var aFilterSubSistGroup = [(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("PICKLIST_TYPE", FilterOperator.EQ, "GS")),
				(new Filter("PARENT_CODE", FilterOperator.Contains, oDataAlert.Qmart)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
			];

			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Picklists", fnSuccessSubSistGroup, fnError, aFilterSubSistGroup, "", "");

			/*Carga de Grupo Causa */
			var fnSuccessCauseGroup = function (oData) {
				//Setamos los datos en la vista en el core
				var oModel = new JSONModel(oData.results);
				oView.setModel(oModel, "GCA");
			};

			var aFilterCauseGroup = [(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("PICKLIST_TYPE", FilterOperator.EQ, "GCA")),
				(new Filter("PARENT_CODE", FilterOperator.Contains, oDataAlert.Qmart)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
			];

			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Picklists", fnSuccessCauseGroup, fnError, aFilterCauseGroup, "", "");

		},

		/**
		 * Funcion para configurar el modelo asociada a la visibilidad de los botones del footer
		 * en funcion de los datos del aviso
		 * @oDataAlert: datos del aviso
		 * @sRoleAuthor: rol del usuario de creacion de la alerta
		 **/
		configModelButton: function (oDataAlert, sRoleAuthor) {
			var oCore = sap.ui.getCore();
			//Recogemos el rol del usuario
			var sRolUser = sap.ui.getCore().getModel("CurrentUser").getData().jobfunction;
			var sNameUser = sap.ui.getCore().getModel("CurrentUser").getData().user;
			var oModeModel = oView.getModel("Mode");
			var oDataMode = oModeModel.getData();

			//Verificamos el estado
			switch (oDataAlert.StatCodUs) {
				/**ESTADO SOLICITADO**/
			case "E0013":
				//Boton crear orden:
				if ((sRolUser === "SM" || sRolUser === "TM") && oDataAlert.Qmart !== "P1" && oDataAlert.Qmart !== "T3" && oDataAlert.Aufnr === "") {
					//Visible siempre salvo para los tipos P1 y si no hay orden creada
					oDataMode.modeCreateOrder = true;
				} else {
					oDataMode.modeCreateOrder = false;
				}
				//Boton notificar nunca visible en este estado:
				oDataMode.modeNotifOK = false;

				//Boton aprobar:
				if (sRolUser === "SP" && oDataAlert.Qmart === "P1") {
					//Solo visible para Rol SP y tipo P1
					oDataMode.modeApprove = true;
				} else {
					oDataMode.modeApprove = false;
				}

				//Boton cancelar y edicion de datos del aviso (datos de generales)
				if ((sRolUser === "SM" && oDataAlert.Qmart !== "P1" && (sRoleAuthor === "SM" || sRoleAuthor === "TM")) ||
					(sRolUser === "SP" && (sRoleAuthor === "SP" || sRoleAuthor === "TP")) ||
					(sRolUser === "TM" && oDataAlert.Qmart !== "P1" && oDataAlert.Qmnam === sNameUser) ||
					(sRolUser === "TP" && oDataAlert.Qmnam === sNameUser)) {
					//Visible 
					oDataMode.modeCancel = true;
					oDataMode.modeEdit = true;
					oDataMode.modeEditData = true;
					oDataMode.modeWorkspace = true;
				} else {
					//No visible
					oDataMode.modeCancel = false;
					oDataMode.modeEdit = false;
					oDataMode.modeEditData = false;
					oDataMode.modeWorkspace = false;
				}

				//Edicion puestos de trabajo
				if ((sRolUser === "SM" && oDataAlert.Qmart !== "P1") ||
					(sRolUser === "TM" && oDataAlert.Qmart !== "P1")) {
					//Editable para SM/TM y no sean P1 (el resto de roles SP y TP no puede editarlo)
					oDataMode.modeEdit = true;
					oDataMode.modeWorkspace = true;
				} else {
					//No editable
					oDataMode.modeWorkspace = false;
				}

				//Edicion datos de posiciones (no habrá posiciones en este estado)
				oDataMode.modeEditPosition = false;

				// //Notificacion de  parada no sera visible en este estado
				// oDataMode.modeNotifStop = false;
				break;

				/**ESTADO SOLICITUD INICIADA**/
			case "E0014":
				//Boton crear orden:
				if (sRolUser === "SM" && oDataAlert.Aufnr === "" && (oDataAlert.Qmart === "P1" || oDataAlert.Qmart === "T1"  || oDataAlert.Qmart === "T2" )) {
					
					//Visible siempre salvo para los tipos P1 y si hay orden creada
					oDataMode.modeCreateOrder = true;
				} else {
					oDataMode.modeCreateOrder = false;
				}
				// if ((sRolUser === "SM" && oDataAlert.Aufnr === "") || (oDataAlert.Qmart !== "P1" && sRolUser === "TM" && oDataAlert.Aufnr === "")) {
				// 	//Visible siempre salvo para los tipos P1 y si hay orden creada
				// 	oDataMode.modeCreateOrder = true;
				// } else {
				// 	oDataMode.modeCreateOrder = false;
				// }

				//Boton notificar nunca visible en este estado:
				oDataMode.modeNotifOK = false;

				//Boton aprobar nunca visible en este estado:
				oDataMode.modeApprove = false;

				//Boton cancelar nunca visible en este estado:
				oDataMode.modeCancel = false;

				//Editacion datos del aviso
				if (oDataAlert.Qmart === "P1" && oDataAlert.Aufnr === "" && (sRolUser === "SM" || sRolUser === "TM")) {
					//Solo en caso de tipo p1 sin orden y para los roles  SM/TM se podrá editar el puesto de trabajo
					oDataMode.modeEdit = true;
					oDataMode.modeWorkspace = true;
				} else {
					oDataMode.modeEdit = false;
					oDataMode.modeWorkspace = false;
				}
				//(Datos generales del aviso no se podran editar nunca)
				oDataMode.modeEditData = false;

				//Editacion datos de la poscion siempre habilitadas
				oDataMode.modeEditPosition = true;

				// //Notificacion de  parada no sera visible en este estado
				// oDataMode.modeNotifStop = false;
				break;

				/*SOLICITUD CANCELADA*/
			case "E0015":
				//Boton crear orden nunca visible:
				oDataMode.modeCreateOrder = false;

				//Boton notificar nunca visible en este estado:
				if (sRolUser === "SP" || sRolUser === "TP") {
					//Solo visible para roles SP y TP
					oDataMode.modeNotifOK = true;
				} else {
					oDataMode.modeNotifOK = false;
				}

				//Boton aprobar nunca visible en este estado
				oDataMode.modeApprove = false;

				//Boton cancelar nunca visible en este estado
				oDataMode.modeCancel = false;

				//Edicion datos de la orden no editable en este estado
				oDataMode.modeEdit = false;
				oDataMode.modeEditData = false;
				oDataMode.modeWorkspace = false;

				//Editacion datos de la poscion siempre habilitadas
				oDataMode.modeEditPosition = true;

				// //Notificacion de  parada no sera visible en este estado
				// oDataMode.modeNotifStop = false;
				break;

				/*SOLICITUD ANULADA*/
			case "E0016":
				//Notificar ok
				if ((sRolUser === "SP" && oDataAlert.Qmart !== "R1") || (sRolUser === "TP" &&
						(oDataAlert.Qmart !== "R1") || (oDataAlert.Qmart !== "C1") || (oDataAlert.Qmart !== "A1") || (oDataAlert.Qmart !== "T1"))) {
					//Visible para rol SP y tipo R1 // TP y tipos R1/C1/A1/T1
					oDataMode.modeNotifOK = true;
				} else {
					oDataMode.modeNotifOK = false;
				}

				// //Notificacion de parada
				// if (oDataAlert.Qmart === "R1"){
				// 	//Visible los tipo R1 y para todos los roles
				// 	oDataMode.modeNotifStop = true;
				// }else{
				// 	oDataMode.modeNotifStop = false;
				// }

				//Resto de botones no accesibles desde este estado
				oDataMode.modeCreateOrder = false;
				oDataMode.modeEditPosition = false;
				oDataMode.modeApprove = false;
				oDataMode.modeCancel = false;
				oDataMode.modeEdit = false;
				oDataMode.modeEditData = false;
				oDataMode.modeWorkspace = false;
				break;
				/*SOLICITUD NOTIFICADO A PRODUCCION*/
			default:
				//case "E0017" --> CON OTROS:
				//Boton crear orden nunca visible en estado
				oDataMode.modeCreateOrder = false;

				//Boton notificacion OK
				oDataMode.modeNotifOK = false;

				//Boton aprobar nunca visible en este estado
				oDataMode.modeApprove = false;

				//Boton cancelar nunca visible en este estado
				oDataMode.modeCancel = false;

				//Edicion datos de la orden no editable en este estado
				oDataMode.modeEdit = false;
				oDataMode.modeEditData = false;
				oDataMode.modeWorkspace = false;

				//Editacion datos de la poscion siempre habilitadas
				oDataMode.modeEditPosition = true;
				break
			}

			//La notificacion de parada será visible  para todos los estados y tipo de orden R1
			if (oDataAlert.Qmart === "R1" && (oDataAlert.Ausbs === "00000000" || oDataAlert.Ausbs === "")) {
				oDataMode.modeNotifStop = true;
			} else {
				oDataMode.modeNotifStop = false;
			}

			//Refrescamos modelo
			oModeModel.refresh();
		},

		/**
		 * Funcion para generar el modelo del uploader
		 **/
		formModelAttachment: function (aAttachment) {
			//Generamos un modelo nuevo y lo seteamos en la vista
			var oModel = new JSONModel(aAttachment);
			oView.setModel(oModel, "Attachment");
			oModel.refresh();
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
			oView.byId("idPrevLongText").setValue(sLongText);
			oView.byId("idLongText").setValue();
		},

		/**
		 * Funcion para construir dinamicamente el formulario con las posiciones del aviso
		 **/
		paintPositions: function (aPositions) {
			//Algunos tipos de alerta no veran todos los datos de la posicion
			var isVisible = oView.getModel("AlertDetail").getData().Qmtxt === "P1" ? false : true;
			//Limpiamos formularios de posiciones creados por js
			oView.byId("idStopVBox").destroyItems();
			//Construimos dinamicamente los formularios para las posiciones del aviso
			for (var i in aPositions) {
				//Construimos botonera:
				var oEditButton = new sap.m.Button("idBtnEdit" + i, {
					icon: "sap-icon://edit",
					tooltip: Utils.geti18n(that, "globalEdit"),
					enabled: true,//"{Mode>/modeEditPosition}",
					press: that.editPage
				});
				oEditButton.data("editAlertData", "modeFailureData" + i);
				oEditButton.data("editPosition", i);
				oEditButton.addStyleClass("cpg_btn cpg_btnPress");

				var oSaveButton = new sap.m.Button("idBtnSave" + i, {
					icon: "sap-icon://save",
					tooltip: Utils.geti18n(that, "btnSave"),
					press: that.savePage,
					visible: false
				});
				oSaveButton.data("editAlertData", "modeFailureData" + i);
				oSaveButton.data("editPosition", i);
				oSaveButton.addStyleClass("cpg_btn cpg_btnPress");

				var oDiscardButton = new sap.m.Button("idBtnDiscard" + i, {
					icon: "sap-icon://decline",
					tooltip: Utils.geti18n(that, "btnDiscard"),
					press: that.cancelEdition,
					visible: false
				});
				oDiscardButton.data("editAlertData", "modeFailureData" + i);
				oDiscardButton.data("editPosition", i);
				oDiscardButton.addStyleClass("cpg_btn cpg_btnPress");
				//Construimos modelo para cada uno de los formularios
				var oDataPosicion = aPositions[i];
				var oModel = new JSONModel(oDataPosicion);
				var sNameModel = "Position" + i;
				//Metemos el contenido en un clon para evitar referencias de utilizacion
				var oCurrentModel = $.extend(true, {}, oModel);
				//Formulario con los datos de la posicion
				var oPositionForm = new sap.ui.layout.form.Form("idFormFailureData" + i, {
					layout: new sap.ui.layout.form.ResponsiveGridLayout({
						labelSpanXL: 4,
						labelSpanL: 3,
						labelSpanM: 4,
						labelSpanS: 12,
						adjustLabelSpan: false,
						emptySpanXL: 0,
						emptySpanL: 4,
						emptySpanM: 0,
						emptySpanS: 0,
						columnsXL: 2,
						columnsL: 2,
						columnsM: 2,
						singleContainerFullSize: false
					}),
					toolbar: new sap.m.OverflowToolbar({
						content: [
							new sap.m.Title({
								text: Utils.geti18n(that, "tltPosition", aPositions[i].Fenum)
							}),
							new sap.m.ToolbarSpacer(),
							oEditButton,
							oSaveButton,
							oDiscardButton
						]
					})
				});

				/*Intanciamos los select que tiene contenido que depende del valor de otros para poder setearles el modelo dinamicamente*/
				//1) Codigo de actividad
				var oSelectActCode = new sap.m.Select("idIptActCode" + i, {
					selectedKey: "{" + sNameModel + ">/Oteil}",
					forceSelection: false,
					items: {
						path: "CA>/",
						template: new sap.ui.core.Item({
							key: "{CA>EXT_CODE}",
							text: "{CA>EXT_CODE} -- {CA>DESCRIPTION}"
						})
					},
					enabled: false
				});
				//2) Codigo Subsistema
				var oSelectCodSub = new sap.m.Select("idIptSintCode" + i, {
					selectedKey: "{" + sNameModel + ">/Fecod}",
					forceSelection: false,
					items: {
						path: "CS>/",
						template: new sap.ui.core.Item({
							key: "{CS>EXT_CODE}",
							text: "{CS>EXT_CODE} -- {CS>DESCRIPTION}"
						})
					},
					enabled: false
				});

				//3) Codigo grupo de causa
				var oSelectCodGroup = new sap.m.Select("idIptCauseCode" + i, {
					selectedKey: "{" + sNameModel + ">/Urcod}",
					forceSelection: false,
					items: {
						path: "CCA>/",
						template: new sap.ui.core.Item({
							key: "{CCA>EXT_CODE}",
							text: "{CCA>EXT_CODE} -- {CCA>DESCRIPTION}"
						})
					},
					enabled: false
				});

				//Form que contiene los datos de la posicion
				var oFormContainer = new sap.ui.layout.form.FormContainer({
					formElements: [
						new sap.ui.layout.form.FormElement({
							label: Utils.geti18n(that, "lblActivityGroup"),
							fields: [
								new sap.m.Select("idIptActGrp" + i, {
									selectedKey: "{" + sNameModel + ">/Otgrp}",
									forceSelection: false,
									change: that.changeActGrp,
									items: {
										path: "GA>/",
										template: new sap.ui.core.Item({
											key: "{GA>EXT_CODE}",
											text: "{GA>EXT_CODE} -- {GA>DESCRIPTION}"
										})
									},
									enabled: false
								})
							]
						}),
						new sap.ui.layout.form.FormElement({
							label: Utils.geti18n(that, "lblActivityCode"),
							fields: [oSelectActCode]
						}),
						new sap.ui.layout.form.FormElement({
							visible: isVisible,
							label: Utils.geti18n(that, "lblSintGroup"),
							fields: [
								new sap.m.Select("idIptSintGrp" + i, {
									selectedKey: "{" + sNameModel + ">/Fegrp}",
									forceSelection: false,
									items: {
										path: "GS>/",
										template: new sap.ui.core.Item({
											key: "{GS>EXT_CODE}",
											text: "{GS>EXT_CODE} -- {GS>DESCRIPTION}"
										})
									},
									enabled: false
								})
							]
						}),
						new sap.ui.layout.form.FormElement({
							visible: isVisible,
							label: Utils.geti18n(that, "lblSintCode"),
							fields: [oSelectCodSub]
						}),
						new sap.ui.layout.form.FormElement({
							label: Utils.geti18n(that, "lblText"),
							fields: [new sap.m.Input("idIptText" + i, {
								value: "{" + sNameModel + ">/Fetxt}",
								enabled: false
							})]
						})
					]
				});
				oPositionForm.addFormContainer(oFormContainer);
				oFormContainer = new sap.ui.layout.form.FormContainer({
					visible: isVisible,
					formElements: [
						new sap.ui.layout.form.FormElement({
							label: Utils.geti18n(that, "lblCauseGroup"),
							fields: [
								new sap.m.Select("idIptCauseGrp" + i, {
									selectedKey: "{" + sNameModel + ">/Urgrp}",
									forceSelection: false,
									items: {
										path: "GCA>/",
										template: new sap.ui.core.Item({
											key: "{GCA>EXT_CODE}",
											text: "{GCA>EXT_CODE} -- {GCA>DESCRIPTION}"
										})
									},
									enabled: false
								})
							]
						}),
						new sap.ui.layout.form.FormElement({
							label: Utils.geti18n(that, "lblCauseCode"),
							fields: [oSelectCodGroup]
						}),
						new sap.ui.layout.form.FormElement({
							label: Utils.geti18n(that, "lblCauseText"),
							fields: [new sap.m.Input("idIptCauseText" + i, {
								value: "{" + sNameModel + ">/Urstx}",
								enabled: false
							})]
						})
					]
				});

				oPositionForm.addFormContainer(oFormContainer);
				oView.byId("idStopVBox").addItem(oPositionForm);
				//Agreatamos modelo especifico para el formulario
				oView.setModel(oCurrentModel, sNameModel);
				//Cargamos los valores del desplegable de: 
				//1) Codigo de actividad
				that.loadPickCode(oSelectActCode, "CA", aPositions[i].Otgrp);
				//2) Codigo Subsistema
				that.loadPickCode(oSelectCodSub, "CS", aPositions[i].Fegrp);
				//3)Código Grupo de Causa
				that.loadPickCode(oSelectCodGroup, "CCA", aPositions[i].Urgrp);
			}

			//Visibilidad de la pestaña en funciond de si hay posiciones o no
			if (aPositions.length === 0) {
				oView.byId("idFailureData").setVisible(false);
			} else {
				oView.byId("idFailureData").setVisible(true);
			}
		},
		/*
		Función para buscar en Hanna los nombres que no aparecen en SAP
		*/
		setUserHanna:function(sQmnam, sNameText){
			var field = "";
			//Si el nombre no viene vacío
			if(sNameText !== "" && sNameText !== undefined && sNameText !== null && sNameText !== " "){
				field = sQmnam + " -- " + sNameText;	
			}else{
				var oUserModelData = oView.getModel("Users").getData();
				var oAuthor = oUserModelData.filter (function (o){
						return (o.USERNAME === sQmnam);
				});
				if(oAuthor.length >0){
					oAuthor = oAuthor[0];
					field = sQmnam + " -- " + oAuthor.FIRSTNAME + " " + oAuthor.LASTNAME;
				}else{
					field = sQmnam;
				}
				
			}
			
			return field;
		},
		/**
		 * Funcion para cargar en el desplegable de codigo asado como parametro
		 * los valores del desplegable
		 * @oSelect: select al que setearemos el modelo
		 * @sType: tipo de picklist
		 * @Parten: parent de la picklist
		 */
		loadPickCode: function (oSelect, sType, sParent) {
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUser'));
			};

			/*Carga de grupos de actividad*/
			var fnSuccess = function (oData) {
				//Setamos los datos en la vista en el core
				var oModel = new JSONModel(oData.results);
				oSelect.setModel(oModel, sType);
			};

			var aFilter = [(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("PICKLIST_TYPE", FilterOperator.EQ, sType)),
				(new Filter("PARENT_CODE", FilterOperator.Contains, sParent)),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
			];

			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/Picklists", fnSuccess, fnError, aFilter, "", "");
		},

		/**
		 * Funcion que se dispara al cambiar el valor Grupo de actividad de cualquiera de las posiciones
		 * de la alerta
		 **/

		changeActGrp: function (oEvent) {
			//Recogemos la key seleccionada
			var sKey = oEvent.getParameter("selectedItem").getKey();
			//Recogemos el id para saber que numero de posicion estamos tratando
			var sId = oEvent.getSource().getId();
			//Partimos el id para quedarnos con el numero de posicion
			var sNumPos = sId.split("idIptActGrp")[1];
			//Contruimos el id asociado al select de codigo de actividad asociado e instanciamos
			var sIdSelect = "idIptActCode" + sNumPos;
			var oSelect = sap.ui.getCore().byId(sIdSelect);
			oSelect.clearSelection();
			//Cargamos valores del desplegable con la seleccion del grupo de actividad
			that.loadPickCode(oSelect, "CA", sKey);
		},

		/**
		 * Funcion que se dispara al cambiar el valor del desplegable de ubicaciones
		 **/
		onChangeLoc: function (oEvent) {
			var sLocation = oEvent.getSource().getSelectedKey();
			that.changeLocation(sLocation);
		},

		/**
		 * Funcion que cargara los valores del desplegable de equipos correspondientes la ubicacion pasada como parametrps
		 * @sLocation: ubicacion tecnica de la cual se seleccionaran los equipos
		 **/
		changeLocation: function (sLocation) {
			var oComboEquip = this.byId("idEquipmentFilter");
			var arrEquipment = [];
			var oCore = sap.ui.getCore();
			var dataEquipments = oCore.getModel("Equipment").getData();
			
			oComboEquip.setBusy(true);
			//Recorremos el array de elementos seleccionados e introducimos solo los equipos que correspondan
			if (sLocation !== "" && sLocation !== undefined) {
				try {
					var arrEquipSelec = [];
					arrEquipSelec = dataEquipments.filter(element => {
						return element.TPLNR === sLocation
					});
					//Si hay coincidencias agregamos al array de resultados
					arrEquipment.push.apply(arrEquipment, arrEquipSelec);

				} catch (oError) {
					//Error al realizar el filtro por ubicaciones: mostramos mensaje
					MessageToast.show(Utils.geti18n(that, 'msgErrorFilterEquipments'));
				}
			}
			
			//Verficamos resultados de la búsqueda de equipos			
			if (arrEquipment.length > 0) {
				//Formamos modelo con array de resultados
				var oModelEquip = new JSONModel(arrEquipment);
				oModelEquip.setSizeLimit(arrEquipment.length);
				oView.setModel(oModelEquip, "Equipment");
				oModelEquip.refresh();
				
				
			} else {
				//Ninguna coincidencia (no deberia ocurrir)
				var oModelEquip = new JSONModel([]);
				oView.setModel(oModelEquip, "Equipment");
				oModelEquip.refresh();
				// 
				//El array de resultados viene vacio por ninguna concidencia (no deberia ocurrir) o por error
				// oCloneEquipModel = $.extend(true, {}, oCore.getModel("Equipment"));
				// oCloneEquipModel.setSizeLimit(oCore.getModel("Equipment").getData().length);

				// oView.setModel(oCloneEquipModel, "Equipment");

				// oCloneEquipModel.refresh();
				//JRLM Limpia el select de equipamientos 
				
			}
			if(oView.byId("idLocationFilter").getEditable()){
				oView.getModel("AlertDetail").getData().Equnr = "";
				oView.getModel("AlertDetail").refresh();
			}
			oComboEquip.setBusy(false);
		},

		/**** EDITAR ****/
		editPage: function (oEvent) {
			var sEditionMode = oEvent.getSource().data("editAlertData");

			if (sEditionMode.includes("modeFailureData")) {
				var iEditionPosition = oEvent.getSource().data("editPosition");
				that.enablePosition(true, iEditionPosition);
			} else {
				oView.getModel("Mode").getData()[sEditionMode] = "edition";
				if(oDataUser.jobfunction === "SM" || oDataUser.jobfunction === "SP" || oDataUser.jobfunction === "TM" || oView.getModel("AlertDetail").getData().Qmnam === oDataUser.user ){
					oView.getModel("Mode").getData().modeEquipUT = true;
				}
				oView.getModel("Mode").refresh();
			}
			that.blockFooter(false);
		},

		enablePosition: function (sBoolean, iEditionPosition) {
			var aPositionId = ["idIptActGrp", "idIptActCode", "idIptSintGrp", "idIptSintCode",
				"idIptText", "idIptCauseGrp", "idIptCauseCode", "idIptCauseText"
			];
			sap.ui.getCore().byId("idBtnEdit" + iEditionPosition).setVisible(!sBoolean);
			sap.ui.getCore().byId("idBtnSave" + iEditionPosition).setVisible(sBoolean);
			sap.ui.getCore().byId("idBtnDiscard" + iEditionPosition).setVisible(sBoolean);
			for (var i in aPositionId)
				sap.ui.getCore().byId(aPositionId[i] + iEditionPosition).setEnabled(sBoolean);
		},

		/**** GUARDAR TABS ****/
		/**
		 * Funcion asociada a los botones de guardado del detalle del aviso
		 **/
		savePage: function (oEvent) {
			//Recogemos el "origen" del evento de guardar
			var sEditionMode = oEvent.getSource().data("editAlertData");

			if (sEditionMode.includes("modeFailureData")) {
				//Se está guardando los datos de una posicion
				var iEditionPosition = oEvent.getSource().data("editPosition");
				that.enablePosition(false, iEditionPosition);
				that.saveAlert("PO", iEditionPosition);
			} else {
				//Se estan guardando los datos del detalle del aviso, recopilamos adjuntos antes de continuar
				that.setDataAttachment(0);
				//that.saveAlert("MO");
			}
			oView.getModel("Mode").getData().modeEquipUT = false;
			oView.getModel("Mode").refresh();
		},

		cancelEdition: function (oEvent) {
			var sEditionMode = oEvent.getSource().data("editAlertData");

			if (sEditionMode.includes("modeFailureData")) {
				var iEditionPosition = oEvent.getSource().data("editPosition");
				that.enablePosition(false, iEditionPosition);
			} else {
				oView.getModel("Mode").getData()[sEditionMode] = "display";
				oView.getModel("Mode").refresh();
			}
			that.blockFooter(true);
			that.setDataClone();
		},

		/**
		 *  Funcion para recoger solamente los anexos del array que esten como items en el uploader
		 * (si no estan han sido borrados)
		 * NOTA: tenemos que hacer esto por el comportamiento estandar del component. La funcion fileDeleted
		 * no se dispara cuando el atributo instantUpload es false
		 **/
		setDataAttachment: function (ind) {
			//Recogemos los datos clonados
			var oDataAlert = oView.getModel("AlertDetail").getData();

			//Recogemos los items 
			var aItems = oView.byId("idUploadCreationAlert").getItems();

			if (ind < aItems.length && aItems.length !== 0) {
				//Verificamos si es un fichero subido o uno nuevo
				var sId = aItems[ind].getId();
				if (!sId.includes("alertdetail")) {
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
							Qmnum: oDataAlert.Qmnum,
							Tplnr: ""
						};
						var raw = e.target.result;
						var fContentB64 = raw.split("base64,")[1];
						//Insertamos en el objeto los datos del documento para su subida
						oNewAttchment.IAnexo64 = fContentB64;
						oNewAttchment.IFileName = oFileUploader.name;
						var aName = oFileUploader.name.split(".");
						oNewAttchment.IAnxTipo = aName[aName.length - 1];
						oDataAlert.AvisosToDatosAnexo.results.push(oNewAttchment);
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
				that.saveAlert("MO");
			}
		},

		/**
		 * Funcion para setear los datos del modelo clonado al cancelar las modificaciones de la vista
		 * sin llegar a salvar
		 **/
		setDataClone: function () {
			var oDataAlert = $.extend(true, {}, oCloneModel.getData());
			//Limpiamos posibles items del uploader sin subir
			that.cleanItemsNoUpload();
			//Setamos los datos en el modelo de la vista
			//NOTA: usamos los datos del modelo clon y no el propio modelo porque da problemas con el uploader
			oView.setModel(new JSONModel(oDataAlert), "AlertDetail");
			oCloneModel.refresh();
			//Construimos los datos del formulario de posiciones
			that.paintPositions(oDataAlert.AvisosToPosicion.results);
			//Tratamos la tabla de textos
			that.readTexts(oDataAlert.AvisosToTextoAmpliado.results);
			//Cargamos la picklist de ubicaciones con la ubicacion del aviso
			that.changeLocation(oDataAlert.Tplnr);
		},

		/**
		 * Funcion que elimina los items no subidos
		 * NOTA: hacemos esto porque al recargar el modelos estos dan problema
		 **/
		cleanItemsNoUpload: function () {
			var oUploader = oView.byId("idUploadCreationAlert");
			var aItems = oUploader.getItems();
			//Recorremos los datos para buscar ficheros no subidos
			for (var i in aItems) {
				var sId = aItems[i].getId();
				if (!sId.includes("alertdetail")) {
					//El dato no viene del modelo marcamos para eliminar
					oUploader.removeItem(aItems[i]);
				}
			}
		},

		/**
		 * Funcion para realizar el post a SAP con las modificaciones realizadas en la alerta
		 * @sMode: modo de modificación
		 *	-MO: Modificación de datos generales del aviso
		 *  -PO: Modificación de las posiciones del aviso
		 * @sPosition (opcional): Posicion que se está modificando
		 **/
		saveAlert: function (sMode, sPosition) {
			oBusy.open();
			//Recogemos los datos del Aviso
			var oDataAlert = oView.getModel("AlertDetail").getData();
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();

			//Completamos con los datos del usuario actual
			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspac
			//oDataAlert.PAutor = oDataUser.user;
			oDataAlert.PAutor = oDataUser.workspace[0];
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspac
			oDataAlert.PRol = oDataUser.jobfunction;
			oDataAlert.PLangu = oDataUser.language;

			//Array vacio en Entidad de retorno para recoger los mensajes de SAP
			oDataAlert.ReturnSet = [];

			//Modo de actualizacion de la orden
			oDataAlert.PModo = sMode;
			oDataAlert.Strmn = oDataAlert.Qmdat;
			//En funcion del modo se enviaran unos datos a SAP u otros
			this.setDataMode(oDataAlert);

			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
				oBusy.close();
				MessageBox.success(oData.ReturnSet.results[0].Message, {
					onClose: function (oAction) {
						//Verificamos el modo
						switch (sMode) {
						case "MO":
							//Modificacion de datos generales
							oView.getModel("Mode").getData()["modeAlertData"] = "display";
							oView.getModel("Mode").refresh();
							break;
						case "PO":
							//Modificacion de datos de posicion
							break;
							//@todo: completar el resto de modos
						case "PA":
							//Notificacion de parada
							oNotifStop.close();
							break;
						};
						that.blockFooter(true);
						//Recargamos los datos del detalle por si SAP ha calculado campos y para recoger la informacion de los adjuntos
						that.cleanItemsNoUpload();

						if (sMode === "AP" || sMode === "AN") {
							//Para las acciones de Aprobar (AP) o Anular (AN) no se recarga el detalle, si no que se navega al listado
							that.onNavBack();
						} else {
							//Resto de acciones recargamos los datos del aviso
							that.getAlertDetail(oDataAlert.PAviso);
						}
					}.bind(this)
				});
			};

			/*Funcion error de la llamada*/
			var fnError = function (error, response) {
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "titleAppAlert"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "msgErrorAlertModif"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Realizamos post a SAP
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/AvisoSet", oDataAlert, fnSuccess, fnError);
		},

		/**
		 * Funcion para formar el post según el modo en que ejecutaremos la funcionde backedn
		 * @oDataAlert: objeto con datos de la alerta que se enviaran a SAP
		 **/
		setDataMode: function (oDataAlert) {
			switch (oDataAlert.PModo) {
			case "MO":
				//Modificacion de los datos generales:
				//Formamos textos largos
				oDataAlert.AvisosToTextoAmpliado = Utils.formLongText(this.byId("idLongText").getValue());
				break;
			case "PO":
				//1)Modificacion de las posiciones
				var nPostitions = oDataAlert.AvisosToPosicion.results.length;
				// oDataAlert.AvisosToTextoAmpliado = [];
				oDataAlert.AvisosToPosicion = [];
				// oDataAlert.AvisosToDatosAnexo = [];
				for (var i = 0; i < nPostitions; i++) {
					//Recorremos las posiciones para extraer los datos de los modelos
					var sNameModel = "Position" + i;
					var oDataPosition = oView.getModel(sNameModel).getData();
					oDataAlert.AvisosToPosicion.push(oDataPosition);
				}
				break;
			case "PA":
				//Notificacion de parada: recogemos de la ventana modal los valores y los seteamos en el modelo
				//NOTA: Por temas de la BAPI se enviará siempre 1 minuto menos en la fecha/hora a SAP.
				var calcDate = that.getFormDate(that.byId("idEndDate").getDateValue(), that.byId("idEndTime").getDateValue());
				oDataAlert.Ausbs = formatter.dateToDateSAP(calcDate);
				oDataAlert.Auztb = formatter.timeToTimeSAP(calcDate);
				break;
			default: //Resto de modos (AN, AP, PR): 
				//En el resto de modos no es necesario "genarar" informacion, el back esta automatizado
				// oDataAlert.AvisosToTextoAmpliado = [];
				// oDataAlert.AvisosToPosicion = [];
				// oDataAlert.AvisosToDatosAnexo = [];
				break;
			}
		},

		/**
		 * Funcion que une en el mismo objeto Date la fecha y hora introducida en la notificacion de la parada
		 * para calcular 1 minuto menos. Se hace así para calcular excepciones horarias como las 00:00 y finales de mes
		 * ("de nada")
		 *
		 **/
		getFormDate: function (date, time) {
			var calcDate = new Date();
			//Seteamos fecha 
			calcDate.setDate(date.getDate());
			calcDate.setMonth(date.getMonth());
			calcDate.setFullYear(date.getFullYear());
			//Seteamos hora
			calcDate.setHours(time.getHours());
			calcDate.setMinutes(time.getMinutes())
			calcDate.setSeconds(time.getSeconds());
			//Restamos en milisengundos un minuto
			
			//FJGS Dejo de restar el minuto
			//calcDate.setTime(calcDate.getTime() - 60000);
			return (calcDate);
		},

		/**
		 * Funcion asociada al evento del boton para aprobar un aviso.
		 **/
		approveAlert: function () {
			var sMessage = Utils.geti18n(that, "msgConfirmApprobAlert");
			//Llamada a la funcion que desencadena el proceso de cambio de estado
			that._handleDialogChangeStatus(sMessage, "confirm", "AP");
		},

		/**
		 * Funcion asociada al evento del boton para rechazar un aviso.
		 **/
		rejectAlert: function () {
			var sMessage = Utils.geti18n(that, "msgConfirmRejectAlert");
			//Llamada a la funcion que desencadena el proceso de cambio de estado
			that._handleDialogChangeStatus(sMessage, "confirm", "AN");
		},

		/**
		 * Funcion asociada al evento del boton para rechazar un aviso.
		 **/
		notifyOK: function () {
			var sMessage = Utils.geti18n(that, "msgConfirmNotifyOK");
			//Llamada a la funcion que desencadena el proceso de cambio de estado
			that._handleDialogChangeStatus(sMessage, "confirm", "PR");
		},
		
		//TPM Cancel close
		closeCloseDialog: function(){
			oCloseDialog.close();
		},
		
		handleCloseCard: function(){
			//Compruebo obligatorios
			if(oView.byId("idNotResolve").getSelectedKey() === ""){
				oView.byId("idNotResolve").setValueState("Error");
				return;
			}else{
				oView.byId("idNotResolve").setValueState("None");
			}
			
			//FJGS realizo las llamadas de modo secuencial
			var fnThirdCall = function(){
				that.modifyCard("AN");
			}
			var fnSecondCall = function(){
				that.modifyCard("ANMO", fnThirdCall)
			}
			var fnFirstCall = function(){
				that.modifyCard("ANMOPRE", fnSecondCall);
			}
			
			that.modifyCard("PA", fnFirstCall);
			this.closeCloseDialog();
		},
		
		modifyCard: function(sMode, callback){
			oBusy.open();
			var resultText = null;
			var typeResultText = true;
			//Recogemos los datos del Aviso
			var oDataAlert = oView.getModel("AlertDetail").getData();
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();

			//Completamos con los datos del usuario actual
			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspac
			//oDataAlert.PAutor = oDataUser.user;
			oDataAlert.PAutor = oDataUser.workspace[0];
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspac
			oDataAlert.PRol = oDataUser.jobfunction;
			oDataAlert.PLangu = oDataUser.language;

			//Array vacio en Entidad de retorno para recoger los mensajes de SAP
			oDataAlert.ReturnSet = [];

			//Modo de actualizacion de la orden
			oDataAlert.PModo = sMode;
			if( sMode === "ANMO" || sMode === "ANMOPRE"){
				oDataAlert.PModo = "MO";
			}

			//En funcion del modo se enviaran unos datos a SAP u otros
			//this.setDataMode(oDataAlert);
			
			var oPost = oDataAlert;
			
			var posicion = oView.getModel("AlertDetail").getData().AvisosToPosicion.results[0];
			
			if (sMode === "AN" || sMode === "CL"){
				if(oView.getModel("Card").getData().cardResolutionDate != null){
					var dateFormat = sap.ui.core.format.DateFormat.getDateInstance({pattern : "YYYYMMdd" });
					oPost.Ausbs = dateFormat.format(oView.getModel("Card").getData().cardResolutionDate) + "";
					oPost.Ausvn = oPost.Ausbs;
					oView.getModel("Card").getData().cardResolutionComments;
				}
				var AvisosToPosicion =[
				     {
				    	"NumAviso": posicion.NumAviso,
						"Fenum": posicion.Fenum,
						"Otgrp": posicion.Otgrp,
						"QktextgrObj": posicion.QktextgrObj,
						"Oteil": posicion.Oteil,
						"QtxtCodeObj": posicion.QtxtCodeObj,
						"Fegrp": posicion.Fegrp,
						"QktextgrPrb": posicion.QktextgrPrb,
						"Fecod": posicion.Fecod,
						"QtxtCodePrb": posicion.QtxtCodePrb,
						"Fetxt": posicion.Fetxt,
						"Urgrp": posicion.Urgrp,
						"Urcod": posicion.Urcod,
						"Urstx": posicion.Urstx
				    }];
				AvisosToPosicion[0].Urstx =oView.getModel("Card").getData().cardResolutionAction;
				oPost.AvisosToPosicion = AvisosToPosicion;
				oPost.PModo = "PO";
				oPost.Ltrmn = "";
			}else if( sMode === "ANMO" || sMode === "ANMOPRE"){
				oPost.PModo = "MO";
			}else if(sMode === "PA"){
				var calcDate = oView.getModel("Card").getData().cardResolutionDate;
				oDataAlert.Ausbs = formatter.dateToDateSAP(calcDate);
				oDataAlert.Auztb = formatter.timeToTimeSAP(calcDate);
			}
			else{
				oPost.PModo = sMode;
			}

			//Formamos los textos ampliados
			
			if (sMode === "ANMOPRE"){
				oPost.AvisosToTextoAmpliado = [];
				oPost.AvisosToTextoAmpliado = Utils.formLongText("-------------------X--------------------");
			}else if (sMode === "ANMO"){
				oPost.AvisosToTextoAmpliado = [];
				oPost.AvisosToTextoAmpliado = Utils.formLongText(that.getView().byId("idCommentCloseDialog").getValue());
					for(var i= oPost.AvisosToTextoAmpliado.length-1; i>-1;i--){
						//var line = "00000000" + (i+1);
						//line= line.substr(-8);
						oPost.AvisosToTextoAmpliado[i].Objectid = "QMEL"
						oPost.AvisosToTextoAmpliado[i].Linekey = ""
						if(oPost.AvisosToTextoAmpliado[i].TextLine === ""){
							oPost.AvisosToTextoAmpliado.splice(i,1);
						}
					}
			}
			
			
			
			//ObjectID: QMUR
			//Linekey: 1
			
			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				
				if(callback !== undefined){ //este caso es solo para guardar el comentario, por lo que no continuo
					callback();
					return; 
				}
				var oPost = {
					"PAviso": oDataAlert.PAviso,
					"PImpr":"",
					"PModo":"PO",
					"PRol":oDataAlert.PRol,
					"PAutor": oDataAlert.PAutor,
					"PLangu": oDataAlert.PLangu,
					"Qmnum": oDataAlert.Qmnum,
					"Qmart": oDataAlert.Qmart,
					//"Qmtxt": oView.getModel("Card").getProperty("/Qmtxt"),
					"Tplnr": oDataAlert.Tplnr,
					"Equnr": oDataAlert.Equnr,
					"Qmnam": oDataAlert.Qmnam,
					"Priok": oDataAlert.Priok,
					Qmgrp: oDataAlert.Qmgrp,
					Qmcod: oDataAlert.Qmcod,
					Verfv: oDataAlert.Verfv,
					"Strmn":oDataAlert.Strmn,
					"Ltrmn":oDataAlert.Ltrmn,
					"AvisosToDatosAnexo":[],
					"AvisosToPosicion":[],
					"ReturnSet": [],
				};
				var AvisosToPosicion =[
				     {
				    	"NumAviso": posicion.NumAviso,
						"Fenum": posicion.Fenum,
						"Otgrp": posicion.Otgrp,
						"QktextgrObj": posicion.QktextgrObj,
						"Oteil": posicion.Oteil,
						"QtxtCodeObj": posicion.QtxtCodeObj,
						"Fegrp": posicion.Fegrp,
						"QktextgrPrb": posicion.QktextgrPrb,
						"Fecod": posicion.Fecod,
						"QtxtCodePrb": posicion.QtxtCodePrb,
						"Fetxt": posicion.Fetxt,
						"Urgrp": posicion.Urgrp,
						"Urcod": posicion.Urcod,
						"Urstx": posicion.Urstx
				    }];
				
				if(sMode === "AN" || sMode === "CL"){
					AvisosToPosicion[0].Urstx =oView.getModel("Card").getData().cardResolutionAction;
					oPost.PModo = sMode;
					var dateFormat = sap.ui.core.format.DateFormat.getDateInstance({pattern : "YYYYMMdd" });
					var fechaFinFormatted = dateFormat.format(oView.getModel("Card").getData().cardResolutionDate) + "";
					console.log(fechaFinFormatted);
					oPost.Ltrmn = fechaFinFormatted;
					
					//Formamos los textos ampliados
					oPost.AvisosToTextoAmpliado = [];
					oPost.AvisosToTextoAmpliado = Utils.formLongText(that.getView().byId("idCommentCloseDialog").getValue());
					for(var i= oPost.AvisosToTextoAmpliado.length-1; i>-1;i--){
						//var line = "00000000" + (i+1);
						//line= line.substr(-8);
						oPost.AvisosToTextoAmpliado[i].Objectid = "QMEL"
						oPost.AvisosToTextoAmpliado[i].Linekey = ""
						if(oPost.AvisosToTextoAmpliado[i].TextLine === ""){
							oPost.AvisosToTextoAmpliado.splice(i,1);
						}
					}
					
				}
				oPost.AvisosToPosicion = AvisosToPosicion;
				if (oData.ReturnSet.results){
					if(oData.ReturnSet.results[0].Type === "E"){
						typeResultText = false;
					}
					resultText = oData.ReturnSet.results[0].Message;
				}
				
				var fnSuccessSecond = function (oData){
					//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
					if (oData.ReturnSet.results){
						if(oData.ReturnSet.results[0].Message){
							resultText = oData.ReturnSet.results[0].Message;
						}
					}
					if(typeResultText){
						MessageBox.success(resultText, {
							onClose: function (oAction) {
							//	that.clearCreationProcess(true);
								oBusy.close();
								that.onNavBack();
							}.bind(this)
						});
					}else{
						MessageBox.warning(resultText, {
							onClose: function (oAction) {
							//	that.clearCreationProcess(true);
								oBusy.close();
								that.onNavBack();
							}.bind(this)
						});
					}
				};
				var fnErrorSecond = function (error, response) {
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
				
				
				
				SAPConnections.create(oModel, "/AvisoSet", oPost, fnSuccessSecond, fnErrorSecond);
			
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
			SAPConnections.create(oModel, "/AvisoSet", oPost, fnSuccess, fnError);
		},
		

		/**
		 * Funcion generica para mostrar dialgo de confirmación antes de cambiar al estado asociado
		 * al modo enviado como parametro a la función
		 **/
		_handleDialogChangeStatus: function (sMessage, sMessageBoxType, sMode) {
			MessageBox[sMessageBoxType](sMessage, {
				actions: [MessageBox.Action.YES, MessageBox.Action.NO],
				onClose: function (oAction) {
					if (oAction === MessageBox.Action.YES) {
						
						if(sMode === "AN" && sap.ui.getCore().getModel("CurrentUser").getData().TPMVisible && (oView.getModel("AlertDetail").getData().Qmart == 'T1' || 
								oView.getModel("AlertDetail").getData().Qmart == 'T2' || oView.getModel("AlertDetail").getData().Qmart == 'T3' )){
								var oCard = {
									cardResolutionDate: new Date(),
									cardResolutionAction: "CN",
									cardResolutionComments: "",
								}
								var oCard = new JSONModel(oCard);
								oView.setModel(oCard,"Card");
								
								oCloseDialog.open();
							
						}else{
							that.saveAlert(sMode);
						}
						
						
					}
				}.bind(that)
			});
		},

		/**** ADJUNTOS *****/
		/**
		 * Funcion disparada al seleccionar un documento
		 **/
		onSelectionDocument: function (oEvent) {
			//Recogemos los datos de la fila seleccionada
			var oDataRow = oEvent.getParameter("selectedItem").getBindingContext("AlertDetail").getObject();
			var oItem = oView.byId("idUploadCreationAlert").getSelectedItem().setSelected(false)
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

		/**
		 * 
		 **/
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

		/**** IMPRIMIR ****/
		printAlert: function () {
			MessageBox.success("Se envía a imprimir el documento a SAP");
		},

		/***  FOOTER  **/
		createOrder: function () {
			/* carga de las picklists*/
			/*Utils.checkAndLoadPicklists([{
				code: "COA",
				table: "Picklists"
			}, {
				code: "GP",
				table: "Picklists"
			}], that);*/
			
			//Limpiamos formulario antes de abrirlo
			//Campos obligatorios:
			for (var i in aMandatoryCreate) {
				if (that.byId(aMandatoryCreate[i]) != undefined) {
					that.byId(aMandatoryCreate[i]).setSelectedKey("");
					that.byId(aMandatoryCreate[i]).setValueState("None");
				}
			}
			//Resto de campos
			that.byId("idPlanGroup").setSelectedKey("");
			var oSelActClass = that.byId("idActClass");
			oSelActClass.setSelectedKey("");
			//Limpiamos valores del modelo de la picklist de clases de actividad
			oSelActClass.setModel(new JSONModel([]),"CAC");
			oSelActClass.getModel("CAC").refresh();
			
			//Filtrar el combobox de Clase de orden
			var sType = oView.getModel("AlertDetail").getData().Qmart;
			var oFilterTypeAlert = new sap.ui.model.Filter({
				path: "PARENT_CODE", operator: sap.ui.model.FilterOperator.Contains, value1: sType });
			var allFilter = new sap.ui.model.Filter([oFilterTypeAlert], false);
			that.byId("idOrderClass").getBinding("items").filter(allFilter);
			
			
			//FJGS brl automatic planning group
			var equipment = oView.getModel("Equipment").getData();
			var location = oView.getModel("Location").getData();
			var groups = oView.getModel("GP").getData();
			var myequipment = oView.getModel("AlertDetail").getData().Equnr;
			var mylocation = oView.getModel("AlertDetail").getData().Tplnr;
			var myEquipmentGP = equipment.filter(function(o){
				return o.EQUNR === myequipment;
			});
			var myLocationGP = location.filter(function(o){
				return o.TPLNR === mylocation;
			});
			if(myEquipmentGP.length>0 && myEquipmentGP[0].INGRP !== "" && myEquipmentGP[0].INGRP != undefined  && myEquipmentGP[0].INGRP !== null){
				oView.byId("idPlanGroup").setSelectedKey(myEquipmentGP[0].INGRP);
			}else if(myLocationGP.length>0 && myLocationGP[0].INGRP !== "" && myLocationGP[0].INGRP != undefined  && myLocationGP[0].INGRP !== null){
				oView.byId("idPlanGroup").setSelectedKey(myLocationGP[0].INGRP);
			}else{
				oView.byId("idPlanGroup").setSelectedKey();
			}
			
			//Abrir el dialogo
			oOrderCreation.open();
			
			//Si el usuario es TM (tecnico de mantenimiento), asignamos automaticamente el puesto de trabajo
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData()
			
			var orderOptions = oOrderCreation.getModel("COA").getData().filter(function(o){return o.PARENT_CODE.includes(sType)});
			if(orderOptions.length === 1){
				that.byId("idOrderClass").setSelectedKey(orderOptions[0].EXT_CODE);
				that.onChangeOrderClass();
			}
			if (oDataUser.jobfunction === "TM"){
				that.byId("idWorkCenter").setSelectedKey(oDataUser.workspace[0]);
			}else if (oDataUser.jobfunction === "SM" && that.byId("idPickListJob").getValue()){// añadido por ST 04/05/2021
				// oView.getModel("AlertDetail").getData().Gewrk
				let puestoTrabajo = that.byId("idPickListJob").getValue().split(" -- ")[0];
				that.byId("idWorkCenter").setSelectedKey(puestoTrabajo);
			}
		
			
		},

		closeDialogCreation: function () {
			oOrderCreation.close();
		},

		handleCancel: function () {
			that._handleMessageBoxOpen(Utils.geti18n(that, "msgCancel"), "warning", this.closeDialogCreation);
		},

		/**
		 * Funcion asociada al evento crear orden de la ventana de dialogo 
		 **/
		handleSubmit: function (oEvent) {
			//Verificamos que se hayan introducido todos los campos
			var mandatoryFields = true;
			for (var i in aMandatoryCreate) {
				if (that.byId(aMandatoryCreate[i]).getSelectedKey() === "") {
					mandatoryFields = false;
					that.byId(aMandatoryCreate[i]).setValueState("Error");
				} else {
					that.byId(aMandatoryCreate[i]).setValueState("None");
				}
			}
			//Verificamos flag para continuar o no con el proceso
			if (mandatoryFields) {
				that._handleMessageBoxOpen(Utils.geti18n(that, "msgCreate", Utils.geti18n(that, "txtNewOrder")), "confirm", this.createOrderSAP);
			}
		},

		_handleMessageBoxOpen: function (sMessage, sMessageBoxType, fnCallBack) {
			MessageBox[sMessageBoxType](sMessage, {
				actions: [MessageBox.Action.YES, MessageBox.Action.NO],
				onClose: function (oAction) {
					if (oAction === MessageBox.Action.YES) {
						fnCallBack();
					}
				}.bind(this)
			});
		},

		/***
		 * Funcion para realizar el post SAP para crear la orden
		 **/
		createOrderSAP: function () {
			oBusy.open();
			//Recogemos datos de la orden
			var oDataAlert = oView.getModel("AlertDetail").getData();
			
			
			
			//Recogemos datos del usuario logueado
			var oCurrentUser = oView.getModel("CurrentUser").getData();
			//Configuramos objeto admitido por el post
			var oPost = {
				PRol: oCurrentUser.jobfunction,
				PAutor: oCurrentUser.workspace[0],//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace //oCurrentUser.user,
				PLangu: "", //Se usará el sy-langu
				PModo: "AV", //Modo de la funcion
				Qmnum: oDataAlert.Qmnum,
				Gewrk: that.byId("idWorkCenter").getSelectedKey(),
				Tplnr: oDataAlert.Tplnr,
				Equnr: oDataAlert.Equnr !== undefined ? oDataAlert.Equnr : "",
				Auart: that.byId("idOrderClass").getSelectedKey(),
				Ingrp: that.byId("idPlanGroup").getSelectedKey(),
				Ilart: that.byId("idActClass").getSelectedKey(),
				ReturnSet: []
			};

			/*Funcion success del post*/
			var fnSuccess = function (oDataRet) {
				oBusy.close();
				//Verificamos retorno
				if (oDataRet.ReturnSet.results[0].Type === "S") {
					if(that.byId("idPickListJob").getSelectedKey() == ""){
						that.byId("idPickListJob").setSelectedKey(that.byId("idWorkCenter").getSelectedKey());
						that.saveAlert("MO");
					}
					//EXITO AL CREAR
					MessageBox.success(oDataRet.ReturnSet.results[0].Message, {
						onClose: function (oAction) {
							//Verificamos si el usuario tiene rol de TM para iniciar el trabajo en caso de que no tengo otros abiertos
							if (oDataUser.jobfunction === "TM") {
								//Inciamos trabajo 
								that.initWorkUser(oDataRet.ReturnSet.results[0].MessageV2, oDataAlert.PAviso, oDataAlert.Qmtxt);
							} else {
								//Cerramos dialogo y recargamos datos
								oOrderCreation.close();
								//INI MOD FGP 29.09.2020
								//that.getAlertDetail(oDataAlert.PAviso);
								//Despues de la creacion de la orden volvemos al listado
								sap.ui.getCore()._loadListAlert = true;
								that.onNavBack();
								//FIN MOD FGP 29.09.2020
							}
						}
					});
				}else{
					//ERROR AL CREAR
					MessageBox.error(oDataRet.ReturnSet.results[0].Message);
				}

			};

			/*Funcion error del post*/
			var fnError = function (error) {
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
		 * @sAlert: numero de aviso en tratamiento
		 **/
		initWorkUser: function (sAufnr, sAlert, opDesc) {
			var oDataNotif = oView.getModel("OrderNotif").getData();
			if (oDataNotif.length === 0) {
				oBusy.open();
				//No tiene trabajos iniciados mostramos mensaje y continuamos con el proceso "normal"
				//Formamos el objeto para crear el entrada en la tabla
				var oNewNotif = {
					AUFNR: sAufnr,
					VORNR: "0010",
					ARBID: oDataUser.workspace[0],//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace //oDataUser.user,
					ARBID_DESC: oDataUser.workspacename[0],//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace //oDataUser.name,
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
							oOrderCreation.close();
							//INI MOD FGP 29.09.2020
							//that.getAlertDetail(sAlert);
							//Despues de la creacion de la orden volvemos al listado
							sap.ui.getCore()._loadListAlert = true
							that.onNavBack();
							//FIN MOD FGP 29.09.2020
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
						oOrderCreation.close();
						that.getAlertDetail(sAlert);
					}
				});
			}
		},
		
		/**
		 * Funcion para cargar la picklist de clase de actividad en funcion del tipo de orden seleccionada en el desplegable
		 **/
		 onChangeOrderClass: function(oEvent){
		 	var sOrderType = that.byId("idOrderClass").getSelectedKey();
		 	that.loadPickCode(that.byId("idActClass"), "CAC", sOrderType);
		 },
			
		/**
		 * Funcion para abrir el dialogo de notificacion de parada
		 **/
		notifyStop: function () {
			//Cancelamos posible edicion sobre el aviso
			oView.getModel("Mode").getData()["modeAlertData"] = "display";
			oView.getModel("Mode").refresh();
			that.setDataClone();
			//Limpiamos inputs del dialogo y proponemos fecha y hora actual
			that.byId("idEndDate").setDateValue(new Date());
			that.byId("idEndDate").setValueState(sap.ui.core.ValueState.None);
			that.byId("idEndTime").setDateValue(new Date());
			that.byId("idEndTime").setValueState(sap.ui.core.ValueState.None);
			//Abrimos dialogo
			oNotifStop.open();
		},

		/**
		 *	Funcion para cerrar el dialogo de parada notificacion de parada
		 **/
		handleCancelNotifStop: function () {
			oNotifStop.close();
			that.setDataClone();
		},

		/**
		 *	Funcion para realizar la notificacion de parada del aviso
		 **/
		 
		 yyyymmdd: function() {
			var now = new Date();
			var y = now.getFullYear();
			var m = now.getMonth() + 1;
			var d = now.getDate();
			var h =  now.getHours();
			var min = now.getMinutes();
			var s = now.getSeconds();
			
			return '' + y + (m < 10 ? '0' : '') + m + (d < 10 ? '0' : '') + d + (h < 10 ? '0' : '') + h +(min < 10 ? '0' : '') + min + (s < 10 ? '0' : '') + s;
		},
		
		handleSaveNotifStop: function () {
			var checkDate = true;
			//Instanciamos componentes editables para trabajar mejor
			var oEndDate = that.byId("idEndDate"),
				oEndTime = that.byId("idEndTime");

			//Seteamos estado a neutro
			oEndDate.setValueState(sap.ui.core.ValueState.None);
			oEndTime.setValueState(sap.ui.core.ValueState.None);

			//Verificamos los datos del dialogo
			var valueDate = oEndDate.getDateValue();
			var valueTime = oEndTime.getDateValue();

			//Fecha introducida
			if (valueDate === null) {
				checkDate = false;
				oEndDate.setValueState(sap.ui.core.ValueState.Error);
			}

			//Hora introducida
			if (valueTime === null) {
				checkDate = false;
				oEndTime.setValueState(sap.ui.core.ValueState.Error);
			}

			//Verificamos que la fecha sea mayor a la de incio de parada	
			if (checkDate) {
				var oDataAlert = oView.getModel("AlertDetail").getData();
				var totStartDate = oDataAlert.Ausvn + oDataAlert.Auztv;
				var totEndDate = formatter.dateToDateSAP(valueDate) + formatter.timeToTimeSAP(valueTime);

				if (parseInt(totStartDate) >= parseInt(totEndDate)) {
					oEndDate.setValueState(sap.ui.core.ValueState.Error);
					oEndTime.setValueState(sap.ui.core.ValueState.Error);
					MessageToast.show(Utils.geti18n(that, "msgErrorDateStop"));
					checkDate = false;
				}
				
				if (parseInt(totEndDate) > parseInt(this.yyyymmdd()) ){
					oEndDate.setValueState(sap.ui.core.ValueState.Error);
					oEndTime.setValueState(sap.ui.core.ValueState.Error);
					MessageToast.show(Utils.geti18n(that, "msgErrorDateStopFuture"));
					checkDate = false;
				}
			}

			//Verificamos validaciones para continuar o no con el proceso
			if (checkDate) {
				var sMessage = Utils.geti18n(that, "msgConfirmNotifStop");
				//Llamada a la funcion que desencadena el proceso de cambio de estado
				that._handleDialogChangeStatus(sMessage, "confirm", "PA");
			}

		},

		/**** NAVEGACION ****/
		onNavBack: function () {
			//Limpiamos formularios de posiciones creados por js
			oView.byId("idStopVBox").destroyItems();
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeAlertData"] = "display";
			oView.getModel("Mode").refresh();
			//Limpiamos anexos no subidos de la lista
			that.cleanItemsNoUpload();
			that.blockFooter(true);
			UserHandler.onNavBack(that);
		},

		onNavToOrderDetail: function (oEvent) {
			var iOrderCode = oEvent.getSource().getProperty("text");
			oRouter.navTo("OrderDetail", {
				ORDERID: iOrderCode.split(": ")[1]
			});
		},

		goToLaunchPad: function (oEvent) {
			//Limpiamos formularios de posiciones creados por js
			oView.byId("idStopVBox").destroyItems();
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeAlertData"] = "display";
			oView.getModel("Mode").refresh();
			//Limpiamos anexos no subidos de la lista
			that.cleanItemsNoUpload();
			that.blockFooter(true);
			oRouter.navTo("LaunchPad", true);
		},

		onLogOut: function () {
			//Limpiamos formularios de posiciones creados por js
			oView.byId("idStopVBox").destroyItems();
			//Establecemos modo en no edicion
			oView.getModel("Mode").getData()["modeAlertData"] = "display";
			oView.getModel("Mode").refresh();
			//Limpiamos anexos no subidos de la lista
			that.cleanItemsNoUpload();
			that.blockFooter(true);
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
		/*
		Funciones para traer la fecha.
		*/
		emptyZeroDate: function(sDate){
			var dateReturned = sDate;
			if(sDate !== "00000000"){
				dateReturned = formatter.dateSAPtoString(sDate);
			}
			return dateReturned
		},
		emptyZeroTime: function(sTime){
			var timeReturned = sTime;
			if(sTime !== "00000000"){
				timeReturned = formatter.timeSAPtoString(sTime);
			}
			return timeReturned
		}
	});

});