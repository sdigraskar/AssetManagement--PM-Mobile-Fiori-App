sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/model/json/JSONModel",
	"sap/ui/model/Filter",
	"sap/ui/model/FilterOperator",
	"../utils/Utils",
	"../utils/UserHandler",
	"../utils/HanaConnections",
	"../utils/SAPConnections"
], function (Controller, JSONModel, Filter, FilterOperator, Utils, UserHandler, HanaConnections, SAPConnections) {
	"use strict";

	var that, oView, oRouter, oBusy;

	return Controller.extend("CFG.AssetsManagement.controller.WarehouseCount", {
		onInit: function () {
			that = this;
			oView = that.getView();
			oBusy = this.byId("BusyDialog");
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("WarehouseCount").attachPatternMatched(that._onObjectMatched, this);
		},

		_onObjectMatched: function () {
			Utils.setClock(that);
			that.loadHeader();
		},

		loadHeader: function () {
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleAppWarehouseCount"));
			//Seteamos nombre en la cabecera a partir del modelo del core con los datos del usuario
			var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			oView.byId("idUserHeader").setText(oDataCurrentUser.name);
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"),"CurrentUser");
		},

		/****** LANGUAGES ******/
		onLanguageIcon: function (evt) {
			UserHandler.onLanguageIcon(that, evt);
		},

		/****** NAVEGACIONES ******/
		goTo: function (oEvent) {
			var sViewName = oEvent.getSource().data("viewName");
			oRouter.navTo(sViewName, true);
		},

		goToLaunchPad: function (oEvent) {
			oRouter.navTo("LaunchPad", true);
		},

		onLogOut: function () {
			Utils.logOut(that, oRouter);
		},
		
		onNavBack: function () {
			UserHandler.onNavBack(that);
		}

	});
});