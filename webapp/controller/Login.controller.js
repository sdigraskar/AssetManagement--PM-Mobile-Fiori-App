/* global _:true */
sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/model/json/JSONModel",
	"sap/ui/model/Filter",
	"sap/ui/model/FilterOperator",
	"sap/m/MessageToast",
	"sap/m/MessageBox",
	"../utils/Utils",
	"../utils/HanaConnections"
], function (Controller, JSONModel, Filter, FilterOperator, MessageToast, MessageBox, Utils, HanaConnections) {
	"use strict";

	var that, oView, oRouter, oDataUser;

	return Controller.extend("CFG.AssetsManagement.controller.Login", {

		onInit: function () {

			that = this;
			oView = that.getView();

			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("Login").attachPatternMatched(this.onObjectMatched, this);

			sap.ui.getCore()._OwnerComponent = this.getOwnerComponent();

			//Controlamos refresco de la aplicacion
			this.getOwnerComponent().refreshTimeOut("PREVENT");

			//Controlamos el timeout de la aplicacion
			sap.ui.getCore()._oRouter = oRouter;
			this.getOwnerComponent().refreshTimeOut("REFRESH");
		},

		/**
		 * Funcion del routing de la vista, se ejecuta cada vez que se navega a la misma
		 **/
		onObjectMatched: function () {
			//Limpieza de campos al entrar
			that.cleanScreen();
		},

		/**
		 * Funcion para verificar los datos del usuario logueado 
		 **/
		onLogin: function () {
			
			var oUserLogin = {
				userID: oView.byId("inputUser").getValue(),
				password: oView.byId("inputPassword").getValue()
			};
			var sDataLog = JSON.stringify(oUserLogin);

			oView.setBusy(true);
			//added by sonal
			var sUser = oView.byId("inputUser").getValue();
			var sPass = oView.byId("inputPassword").getValue();

			$.ajax({

				url: "/odata/v2/CatalogService/LoginOp?USERNAME=" + sUser + "&PASSWORD=" + sPass,
				type: "POST",
				contentType: "application/json",

				success: function (data) {

					// console.log("CAP Response:", data);
					oView.setBusy(false);
					if (data.d.LoginOp.login === false) {
						//Los datos del login no son correctos
						sap.ui.core.BusyIndicator.hide();
						MessageBox.show(Utils.geti18n(that, "msgErrorLogin"), {
							icon: sap.m.MessageBox.Icon.INFORMATION,
							title: Utils.geti18n(that, "titleErrorLogin"),
							actions: [sap.m.MessageBox.Action.RETRY],
							onClose: function (oAction) {}
						});
						return;
					}
					//Verificamos si es necesario la seleccion de turno: 
					if (that.checkShowDialog(data.d.LoginOp)) {
						//if (data.jobfunction === "TM" || data.jobfunction === "SM") {
						//Si es tecnico de mantenimiento se mostrará el dialogo para la seleccion de turno
						oDataUser = data; //NOTA: oDataUser es variable global
						//Cargamos picklist de turno antes de mostrar el dialogo
						that.getPickListSW();
					} else {
						//Guardamos los datos del usuario logueado en el core para que sea accesible desde cualquier vista
						sap.ui.getCore().setModel(new JSONModel(data.d.LoginOp), "CurrentUser");
						//Navegamos a meby de aplicaciones
						oRouter.navTo("LaunchPad", true);
					}
					// that.setAppLanguage(data);		
					
				},

				error: function (jqXHR, status, error) {
					//that.onLogin();
					sap.ui.core.BusyIndicator.hide();
					try {
						MessageToast.show(error);
					} catch (e) {
						console.log(e);
					}
				}

				

			});

			// sap.ui.getCore().setModel(new JSONModel(data), "CurrentUser");
			
			// oRouter.navTo("LaunchPad", true);
//ended by sonal
			//Llamada al servicio de modificacion/creacion del XSJS
			// $.ajax("/odata/v2/CatalogService/LoginOp", {
			// 	type: "POST",
			// 	data: sDataLog,
			// 	contentType: "application/json",
			// 	success: function (data) {
			// 		oView.setBusy(false);
			// 		if (data.login === false) {
			// 			//Los datos del login no son correctos
			// 			sap.ui.core.BusyIndicator.hide();
			// 			MessageBox.show(Utils.geti18n(that, "msgErrorLogin"), {
			// 				icon: sap.m.MessageBox.Icon.INFORMATION,
			// 				title: Utils.geti18n(that, "titleErrorLogin"),
			// 				actions: [sap.m.MessageBox.Action.RETRY],
			// 				onClose: function (oAction) {}
			// 			});
			// 			return;
			// 		}
			// 		//Verificamos si es necesario la seleccion de turno: 
			// 		if (that.checkShowDialog(data)) {
			// 			//if (data.jobfunction === "TM" || data.jobfunction === "SM") {
			// 			//Si es tecnico de mantenimiento se mostrará el dialogo para la seleccion de turno
			// 			oDataUser = data; //NOTA: oDataUser es variable global
			// 			//Cargamos picklist de turno antes de mostrar el dialogo
			// 			that.getPickListSW();
			// 		} else {
			// 			//Guardamos los datos del usuario logueado en el core para que sea accesible desde cualquier vista
			// 			sap.ui.getCore().setModel(new JSONModel(data), "CurrentUser");
			// 			//Navegamos a meby de aplicaciones
			// 			oRouter.navTo("LaunchPad", true);
			// 		}
			// 		that.setAppLanguage(data);
			// 	},
			// 	error: function (jqXHR, status, error) {
			// 		//that.onLogin();
			// 		sap.ui.core.BusyIndicator.hide();
			// 		try {
			// 			MessageToast.show(error);
			// 		} catch (e) {
			// 			console.log(e);
			// 		}
			// 	}
			// });
		},

		/**
		 * Funcion para verificar si es necesario mostrar el dialgo de seleccion de turno para los supervisores/tecnicos de 
		 * mantenimiento
		 * @oDataUser: datos del usuario
		 * @return: true - al usuario se le mostrara el dialgo de turno. false - Al usuario no se lo mostrar el dialogo de turnos
		 **/
		checkShowDialog: function (oDataUser) {

			if (oDataUser.jobfunction === "TM" || oDataUser.jobfunction === "SM") {
				//Si es la primera vez que el usuario se loguea (valor null) mostramos turno
				if (oDataUser.logDate === null)
					return true;

				//Calculamos si han pasado mas de 8 horas desde el ultimo log para solicitar o no el turno
				var dateLog = new Date(oDataUser.logDate);
				var currentDate = new Date();
				if (currentDate.getTime() - dateLog.getTime() >= 28800000) {
					//Han pasado mas de 8 horas
					return true;
				} else {
					//NO Han pasado mas de 8 horas
					return false;
				}
			} else {
				//No es supervisor/tecnico de mantenimiento, no se muestra dialgo
				return false;
			}
		},

		/**
		 * Funcion para setear el idioma de la pantalla
		 **/
		setAppLanguage: function (oLoggedUser) {
			if (oLoggedUser.language === "ES") {
				sap.ui.getCore().getConfiguration().setLanguage("es");
			} else if (oLoggedUser.language === "EN") {
				sap.ui.getCore().getConfiguration().setLanguage("en");
			} else if (oLoggedUser.language === "PT") {
				sap.ui.getCore().getConfiguration().setLanguage("pt");
			} else if (oLoggedUser.language === "NL") {
				sap.ui.getCore().getConfiguration().setLanguage("nl");
			} else if (oLoggedUser.language === "FR") {
				sap.ui.getCore().getConfiguration().setLanguage("fr");
			} else {
				sap.ui.getCore().getConfiguration().setLanguage("es");
			}
		},

		/**
		 * Funcion para limpiar los datos de la pantalla
		 **/
		cleanScreen: function () {
			//@todo: comentado para pruebas
			//oView.byId("inputUser").setValue("");
			//oView.byId("inputPassword").setValue("");
		},

		/**
		 * Funcion para recoger las picklist de turnos
		 **/
		getPickListSW: function () {
			oView.setBusy(true);
			//Filtro para recoger valores de la picklist de turnos
			var aFilter = [
				(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
				(new Filter("PICKLIST_TYPE", FilterOperator.EQ, "TU")),
				(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
			];

			/*Funcion success de lectura de tabla*/
			var fnSuccess = function (oData) {
				oView.setBusy(false);
				//Formamos modelo y lo seteamos en la vista y en el core
				var oModel = new JSONModel(oData.results);
				oView.setModel(oModel, "TU");
				sap.ui.getCore().setModel(oModel, "TU");
				//Mostramos dialogo
				that.showDialogShiftWork();
			};

			/*Funcion error de lectura de tabla*/
			var fnError = function (error) {
				oView.setBusy(false);
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error al recoger los datos de los turnos
				MessageBox.show(Utils.geti18n(that, "msgErrorReadShiftWork"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titleErrorLogin"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			//Lectura en hanna de las picklist
			HanaConnections.readTable("/Picklists", fnSuccess, fnError, aFilter, "", "");
		},

		/**
		 * Funcion para mostrar ventana modal 
		 **/
		showDialogShiftWork: function () {
			//Destruimos posible ventana modal residual
			if (!that._oPopover) {
				that._oPopover = sap.ui.xmlfragment("CFG.AssetsManagement.view.fragments.SelectWorkShift", that);
				that.getView().addDependent(that._oPopover);
			}

			//Limpiamos posible valor del desplegable
			var oSelect = sap.ui.getCore().byId("inputShiftWorkDialog");
			oSelect.setValueState(sap.ui.core.ValueState.None);
			oSelect.setSelectedKey("");

			//Abrimos ventana modal
			that._oPopover.open();
		},

		/**
		 * Funcion para boton cancelar del dialogo de Turnos
		 **/
		handleCancelButton: function () {
			that.cleanDialog();
		},

		/**
		 * Funcion para boton cancelar del dialogo de Turnos
		 **/
		handleSaveButton: function () {
			oView.setBusy(true);
			var oSelect = sap.ui.getCore().byId("inputShiftWorkDialog");
			//Validamos que se haya realizado alguna seleccion
			var sSelection = oSelect.getSelectedKey();
			if (sSelection === "") {
				//Seleccion en blanco
				oSelect.setValueState(sap.ui.core.ValueState.Error);
				return;
			}

			//Actualizamos los datos de la tabla de users con la funcion ya implementada de xsjs
			var sEntity = "/User(" + oDataUser.userID + ")";
			var oUpdate = {
				WORK_SHIFT: sSelection,
				LOG_DATE: new Date()
			};

			var successUpdate = function (updateRet) {
				oView.setBusy(false);
				that.cleanDialog();
				//Actualizamos datos del usuario con el turno seleccionado
				oDataUser.workshift = sSelection;
				sap.ui.getCore().setModel(new JSONModel(oDataUser), "CurrentUser");
				//Navegamos a meby de aplicaciones
				oRouter.navTo("LaunchPad", true);
			};

			var errorUpdate = function (errorUpdate) {
				oView.setBusy(false);
				MessageToast.show(Utils.geti18n(that, "msgErrorUpdateShiftWork"));
			};

			HanaConnections.updateHana(sEntity, oUpdate, successUpdate, successUpdate);
		},

		/**
		 * Funcion que cierra y limpia la ventana de dialogo de memoria para evitar duplicidad de id´s
		 **/
		cleanDialog: function () {
			that._oPopover.close();
			that._oPopover.destroy();
			that._oPopover = undefined;
		}

	});
});