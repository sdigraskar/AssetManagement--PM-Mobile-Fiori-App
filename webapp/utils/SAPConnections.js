sap.ui.define([
	"sap/ui/model/json/JSONModel",
	"sap/ui/Device",
	"../utils/IP"
], function (JSONModel, Device, ip) {
	"use strict";

	return {

		get: function (oModel, entidad, filtros, parametros, fnSuccess, fnError, sorter) {
			if(sorter === undefined || sorter === null || sorter ===""){
				sorter = [];
			}
			//@TODO: falta implementacion cambio de idioma, hardcodeamos el español
			oModel.oHeaders["Accept-Language"] = this.getAppLanguage();
			oModel.setUseBatch(false);
			oModel.read(entidad, {
				filters: filtros,
				urlParameters: parametros,
				sorters:sorter,
				success: fnSuccess,
				error: fnError
			});
			//Accion contra el servidor refrescamos intervalo
			sap.ui.getCore()._OwnerComponent.refreshTimeOut("REFRESH");
		},
		
		create: function (oModel, entidad, odata, success, error) {
			oModel.oHeaders["Accept-Language"] = this.getAppLanguage();
			var entity = entidad;
			oModel.create(entidad, odata, {
				success: function async (oResult) {
					var idResult = '';
					success(oResult);
					if(oResult.ReturnSet.results !== undefined){
						idResult = oResult.ReturnSet.results[0].MessageV2;	
					}
					ip.getIP(entidad + " - " + idResult);
					
				},
				error: error
			});
			//Accion contra el servidor refrescamos intervalo
			sap.ui.getCore()._OwnerComponent.refreshTimeOut("REFRESH");
		},
		
		update: function (oModel, entidad,id, odata, parametros, success, error) {
			oModel.oHeaders["Accept-Language"] = this.getAppLanguage();
			var entity = entidad;
			oModel.update(entidad + "('" + id + "')", odata, {
				success: function async (oResult) {
					var idResult = '';
					success(oResult);
					if(oResult.ReturnSet.results !== undefined){
						idResult = oResult.ReturnSet.results[0].MessageV2;	
					}
					ip.getIP(entidad + " - " + idResult);
				},
				error: error
			});
			//Accion contra el servidor refrescamos intervalo
			sap.ui.getCore()._OwnerComponent.refreshTimeOut("REFRESH");
		},
		
		delete: function (oModel, endidad, parametros, success, error) {

		},
		
		getAppLanguage: function () {
			if (sap.ui.getCore().getConfiguration().getLanguage() === "es") {
				return "es-ES";
			} else if (sap.ui.getCore().getConfiguration().getLanguage() === "en") {
				return "en-EN";
			} else if (sap.ui.getCore().getConfiguration().getLanguage() === "pt") {
				return "pt-PT";
			} else if (sap.ui.getCore().getConfiguration().getLanguage() === "nl") {
				return "nl-NL";
			} else if (sap.ui.getCore().getConfiguration().getLanguage() === "fr") {
				return "fr-FR";
			} else  {
				return "es-ES";
			}
		},

	};
});