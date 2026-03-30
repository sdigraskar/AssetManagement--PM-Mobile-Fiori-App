sap.ui.define([
	"sap/ui/core/UIComponent",
	"sap/ui/Device",
	"CFG/AssetsManagement/model/models",
	"sap/m/MessageBox"
], function (UIComponent, Device, models, MessageBox) {
	"use strict";
	var _fnPreventRefresh = function (event) {
				event.preventDefault();
				// Chrome requires returnValue to be set.
				event.returnValue = "";
			};

	return UIComponent.extend("CFG.AssetsManagement.Component", {

		metadata: {
			manifest: "json"
		},

		/**
		 * The component is initialized by UI5 automatically during the startup of the app and calls the init method once.
		 * @public
		 * @override
		 */
		init: function () {
			// call the base component's init function
			UIComponent.prototype.init.apply(this, arguments);

			// enable routing
			this.getRouter().initialize();

			// set the device model
			this.setModel(models.createDeviceModel(), "device");

		},

		/**
		 * Funcion para controlar los timeouts del servidor y refrescos de la pagina. 
		 * sAction: "REFRESH": la funcion instancia un intervalo para contar la inactividad frente al servior
		 *			"PREVENT": la funcion previene la recarga de la pagina de manera involuntaria
		 **/
		refreshTimeOut: function (sAction) {
			//Funcion para prevenir accion automitica al refrescar pagina

			if (sAction === "PREVENT") {
				/*la funcion previene la recarga de la pagina de manera involuntaria*/
				window.addEventListener("beforeunload", _fnPreventRefresh, {
					capture: true
				});
			
			}
			
			if (sAction === "REMOVEPREVENT") {
				/*la funcion previene la recarga de la pagina de manera involuntaria*/
				window.removeEventListener("beforeunload", _fnPreventRefresh, {
					capture: true
				});
			}

			if (sAction === "REFRESH") {
				/*"REFRESH": la funcion instancia un intervalo para contar la inactividad frente al servior*/
				var oCore = sap.ui.getCore();
				var that = this;

				if (oCore._interval !== undefined) {
					clearInterval(oCore._interval);
					oCore._interval = undefined;
				}

				//Limpiamos funcion de intervalo
				//var fnInterval = undefined;
				//Creamos funcion de intervalo para que se dispare pasado 5 minutos
				//fnInterval = setInterval(() => {
				//	refreshApp() 
				//}, 600000);
				//Asignamos al core el intervalo
				//oCore._interval = fnInterval;
				oCore._interval = setInterval(function(){ refreshApp(); }, 6000000);

				//Funcion para refrescar la pagina, navegamos al login y al cerrar recargamos
				function refreshApp() {
					clearInterval(oCore._interval);
					oCore._interval = undefined;
					var sMessage = that.getModel("i18n").getResourceBundle().getText("errorInactivity");
					MessageBox.error(sMessage, {
						onClose: function (oAction) {
							//Limpiamos modelo del current user
							sap.ui.getCore().setModel(null, "CurrentUser");
							sap.ui.getCore().setModel(null, "Alerts");
							sap.ui.getCore()._oRouter.navTo("Login");
							//Esperamos 1,5 segundos para refrescar la pagina
							window.setTimeout(function () {
								window.removeEventListener("beforeunload", that._fnPreventRefresh, {
									capture: true
								});
								location.reload()
							}, 1000)
						}
					});
				};
			}
		}

	});
});