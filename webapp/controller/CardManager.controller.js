sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/core/Fragment",
	"sap/ui/core/format/DateFormat",
	"sap/ui/core/util/Export",
	"sap/ui/core/util/ExportTypeCSV",
	"sap/ui/core/routing/History",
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
	'sap/ui/export/library',
	"sap/ui/export/Spreadsheet"
], function (Controller, Fragment, DateFormat, Export, ExportTypeCSV, History, Filter, FilterOperator, JSONModel, MessageToast, MessageBox,
	unifiedLibrary, Utils, UserHandler, HanaConnections, SAPConnections, Storage, formatter,exportLibrary, Spreadsheet) {
	"use strict";
	var that, oView, oRouter, oDataCurrentUser;
	var oBusy, oFiltersDialog, deleteFavorite;
	var aGlobalFilters = [], oFilterUser = null, oFilterBlue = null, oFilterYellow = null, oFilterRed = null, oFilterColor = null;
	var myArrayFilterSearch = null;
	var logedUser = sap.ui.getCore().getModel("CurrentUser").getData().user;
	var EdmType = exportLibrary.EdmType;

	return Controller.extend("CFG.AssetsManagement.controller.CardManager", {
		formatter: formatter,
		/**
		 * Called when a controller is instantiated and its View controls (if available) are already created.
		 * Can be used to modify the View before it is displayed, to bind event handlers and do other one-time initialization.
		 * @memberOf CFG.AssetsManagement.view.CardManager
		 */
		onInit: function () {
			that = this;
			oView = that.getView();
			oBusy = this.byId("BusyDialog");
			oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			oFiltersDialog = this.byId("CardFilterDialog");
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			Utils.setClock(that);

			//Exclusivo de pantalla de listado:
			if (sap.ui.Device.system.desktop) {
				//Nota: seteamos row count mode a auto para que "calcule el numero de filas aprox visibles"
				oView.byId("tbCards").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Auto);
				//oView.byId("tbCards").setVisibleRowCount(25);
			} else if (sap.ui.Device.system.tablet) {
				oView.byId("tbCards").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tbCards").setVisibleRowCount(6);
			} else if (sap.ui.Device.system.phone) {
				oView.byId("tbCards").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
				oView.byId("tbCards").setVisibleRowCount(10);
			}
			
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			that.getUsers();
			oRouter.getRoute("CardManager").attachPatternMatched(this.onObjectMatched, this);
			that.filterFavoriteList();
		},
		
		onObjectMatched: function (oEvent) {
			
			oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			logedUser = sap.ui.getCore().getModel("CurrentUser").getData().user;
			
			var oModelYellowCardsOptionsVisibility = new JSONModel({ 
				checkAssignVisible: oDataCurrentUser.jobfunction === "SH", 
				checkAssignSelected: false,
				checkAssignColumn: true,
				checkYellowCardEditMode: false
			});
			that.getView().setModel(oModelYellowCardsOptionsVisibility, "YellowCardsConfig");
			
			that.loadHeader();

			that.setModelPickList(function(){
				that.loadCardList(function(){
					sap.ui.getCore().setModel(null,"Workcenter");
					
					oView.byId("idSearchField").clear();
					
					if(oDataCurrentUser.jobfunction === "SH"){
						that._filterCards("Yellow");
					}
				});
			});
		},
		
		//FILTERS
		setModelPickList: function (callback) {
			/* carga de las picklists*/
			/*Utils.checkAndLoadPicklists([{            
				code: "RCA",
				table: "Picklists"
			}], that);*/
			var oCore = sap.ui.getCore();
			//PickList equipos (Clonado)
			var oCloneEquipModel = $.extend(true, {}, oCore.getModel("Equipment"));
			oView.setModel(oCloneEquipModel, "Equipment");
			
			//carga de las picklists
			Utils.checkAndLoadPicklists_sync([{
				code: "Equipment",
				table: "Equipment"
			}, {
				code: "EA",
				table: "Picklists"
			}, {
				code: "CS",
				table: "Picklists"
			},{
				code: "Location",
				table: "Location"
			},{
				code: "COA",
				table: "Picklists"
			}, {
				code: "GP",
				table: "Picklists"
			},{
				code: "Workcenter",
				table: "Workcenter"
			}, {
				code: "TF",
				table: "Picklists"
			}, {
				code: "TA",
				table: "Picklists"
			}, {
				code: "RCA",
				table: "Picklists"
			}, {
				code: "ASGN",	// nttData ACR - CFES00004094 - Picklist añadida para los tipos de asignación
				table: "Picklists"
			}], that, function(){
				var RCD = [{key: "Deterioro Natural", text: "Deterioro Natural"},
					{key: "Deterioro Forzado", text: "Deterioro Forzado"},
					{key: "Falta de condiciones de uso", text: "Falta de condiciones de uso"},
					{key: "Error Humano", text: "Error Humano"},
					{key: "Diseño débil", text: "Diseño débil"}];
				RCD = new JSONModel(RCD);
				oView.setModel(RCD,"RCD");
				
				var slcNotResolveData =
					[{"key":"", text: ""},
					{"key": "CN", "text": Utils.geti18n(that, "itmAnul")},
					{"key": "RP","text": Utils.geti18n(that, "itmRept")},
					{"key": "NR","text": Utils.geti18n(that, "itmNotRes")}];
							
				var slcNR = new JSONModel(slcNotResolveData);
				oView.setModel(slcNR,"slcNR");
				
				that.getModelAnomlies(function(){
					callback();
				});
			});
			

			/*var RCA = [{key: "", text: ""},
				{key: "OPL", text: "OPL"},
				{key: "LILA", text: "LILA"},
				{key: "MBT", text: "MBT"},
				{key: "SOP", text: "SOP"},
				{key: "HOJA MP", text: "HOJA MP"},
				{key: "Otro", text: "Otro"}];
			RCA = new JSONModel(RCA);
			oView.setModel(RCA,"RCA");*/
			
			
		},
		
		getModelAnomlies: function(callback){
			var utils = this;
			var oCore = sap.ui.getCore();
			var oDataUser = oCore.getModel("CurrentUser").getData();
			
			var sName = "TF";
			var sTable = "Picklists";
	
			var fnSuccess = function (oData) {
				var oModel = new JSONModel(oData.results);
				oModel.setSizeLimit(oData.results.length);
				oView.setModel(oModel, "PM0003");
				oCore.setModel(oModel, "PM0003");
				callback();
			};
	
			var fnError = function (data) {
				MessageBox.error(utils.geti18n(that, 'msgErrorGetPicklist'));
			};
	
			//Filtros de planta
			var aFilters = [(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant))];
			aFilters.push((new Filter("PICKLIST_TYPE", FilterOperator.EQ, sName)));
			aFilters.push(new Filter("LANGU", FilterOperator.EQ, oDataUser.language));
			aFilters.push(new Filter("PARENT_CODE", FilterOperator.EQ, "PM0003"));
			var oFilters = new Filter({ filters: aFilters, and: true });
	
			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/" + sTable, fnSuccess, fnError, oFilters, "", "");
		},
		
		
		/**
		 * Funcion para aplicar filtros locales sobre los datos de la tabla ya bindeados
		 **/
		filterGlobally: function () {
			var sSearch = oView.byId("idSearchField").getValue();
			aGlobalFilters = [];
			/*if(sSearch !== ""){
				
				var oFilterCode = new sap.ui.model.Filter({
					path: "Qmnum",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterDesc = new sap.ui.model.Filter({
					path: "Qmtxt",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterUT = new sap.ui.model.Filter({
					path: "Tplnr",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterUTDesc = new sap.ui.model.Filter({
					path: "Pltxt",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterEquip = new sap.ui.model.Filter({
					path: "Equnr",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterEquipDesc = new sap.ui.model.Filter({
					path: "Eqktx",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterPriority = new sap.ui.model.Filter({
					path: "Priokx",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterFailure = new sap.ui.model.Filter({
					path: "QtxtCode",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterAuthor = new sap.ui.model.Filter({
					path: "Arbpl",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterAuthorDesc = new sap.ui.model.Filter({
					path: "Ktext",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterCreationDate = new sap.ui.model.Filter({
					path: "Qmdat",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterCreationHour = new sap.ui.model.Filter({
					path: "Mzeit",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterNameAuthor = new sap.ui.model.Filter({
					path: "Qmnam",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});	
				var oFilterOrder= new sap.ui.model.Filter({
					path: "Aufnr",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterAlertType= new sap.ui.model.Filter({
					path: "Qmart",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				var oFilterAlertStatus= new sap.ui.model.Filter({
					path: "StatUsTxt04",
					operator: sap.ui.model.FilterOperator.Contains,
					value1: sSearch
				});
				
				aGlobalFilters = [oFilterCode, oFilterDesc, oFilterUT, oFilterUTDesc, oFilterEquip, oFilterEquipDesc,
					oFilterPriority, oFilterFailure, oFilterAuthor, oFilterAuthorDesc, oFilterCreationDate, oFilterCreationHour, oFilterNameAuthor, 
					oFilterOrder, oFilterAlertType, oFilterAlertStatus];
				var aSumatory = [new sap.ui.model.Filter(aGlobalFilters, false)];
			}else{
				var aSumatory = [];
			}*/
			var aSumatory = [];
			if(sSearch !== ""){
				var aColumns = ["Qmnum", "StatUsTxt04", "Equnr", "Eqktx", "Tplnr", "Pltxt", "Verfv", "FoundBy" , "Qmtxt", 
					"QtxtCode", "Fetxt", "Urcod", "Priok", "Qmartant"];
				aGlobalFilters = Utils.buildFilterGlobally(sSearch, aColumns, ["Qmdat"] );
				aSumatory = [new sap.ui.model.Filter(aGlobalFilters, false)];
			}
			
			if(oFilterColor)
				aSumatory.push(oFilterColor);
			if(oFilterUser)
				aSumatory.push(oFilterUser);
			var aAllFiltersAND = new sap.ui.model.Filter(aSumatory, true);
			var allFilter = new sap.ui.model.Filter(aAllFiltersAND, false);
			that.byId("tbCards").getBinding("rows").filter(allFilter);
		},
		
		cleanCadena: function(value) {
			return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
		},
		
		loadCardList: function(callback){
			//Comienzo de la llamada al servicio oData (meter en una función)-------
			var arrFilter = [];

			//Recogemos datos del usuario logueado
			var oDatCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();

			//Filtro de ubicaciones tecnicas
			for (var i = 0; i < oDatCurrentUser.location.length; i++) {
				arrFilter.push(new Filter("TUbicacion", FilterOperator.EQ, oDatCurrentUser.location[i]));
			}

			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace
			 //Filtro nombre usuario
			 //arrFilterAlert.push(new Filter("PAutor", FilterOperator.EQ, oDataCurrentUser.user));
			//Filtro por el puesto de trabajo
			if(oDatCurrentUser.workspace[0] != null){
				arrFilter.push(new Filter("PAutor", FilterOperator.EQ, oDatCurrentUser.workspace[0]));
			}else{
				arrFilter.push(new Filter("PAutor", FilterOperator.EQ, ""));
			}
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace
			
			//Filtro rol
			arrFilter.push(new Filter("PRol", FilterOperator.EQ, oDatCurrentUser.jobfunction));
			
			//FJGS nuevo filtro de días por planta
			arrFilter.push(new Filter("PDias", FilterOperator.EQ, oDatCurrentUser.PDias));
			
			//Filtro idioma
			arrFilter.push(new Filter("PLangu", FilterOperator.EQ, oDatCurrentUser.language));
			
			
			//Filtro de planta
			arrFilter.push(new Filter("PPlanta", FilterOperator.EQ, oDatCurrentUser.plant));
			
			//Filtro de Tipo de tarjeta
			//arrFilter.push(new Filter("Qmart", FilterOperator.EQ, "C1"));
			
			//Filtro de configuracion de la llamada a la RFC de SAP
			arrFilter.push(new Filter("PParam", FilterOperator.EQ, 'IN'));
			
			// nttData ACR - CFES00004094 - INICIO: Logica para obtener TODAS las tarjetas amarillas ó SOLO las pendientes de asignar
			if (this.getView().getModel("YellowCardsConfig").getProperty("/checkAssignSelected") === true && sap.ui.getCore().getModel("CurrentUser").getProperty("/TPMYellowCard") === true) {
				arrFilter.push(new Filter("TAsignacion", FilterOperator.EQ, 'N'));
				// arrFilter.push(new Filter("Zzasignacion", FilterOperator.EQ, 'N'));
			}
			// nttData ACR - CFES00004094 - FIN
			
			// nttData ACR - CFES00004094 - INICIO: Busqueda de tarjetas amarillas para perfiles de Mantenimiento
			if (sap.ui.getCore().getModel("CurrentUser").getProperty("/jobfunction") === "MAN" && sap.ui.getCore().getModel("CurrentUser").getProperty("/TPMYellowCard") === true) {
				arrFilter.push(new Filter("TAsignacion", FilterOperator.EQ, 'M'));
				// arrFilter.push(new Filter("Zzasignacion", FilterOperator.EQ, 'M'));
			}
			// nttData ACR - CFES00004094 - FIN
			
			oBusy.open();
			var fnSuccessListaAvisos = function(oData){
				oBusy.close();
				var cardList = [];
				var oUserModelData = oView.getModel("Users").getData();
				//Se filtra manual por los avisos de TPM (temporal!!!!)
				oData.results = oData.results.filter (function (o){
					return (o.Qmart ==="T1" || o.Qmart ==="T2" || o.Qmart ==="T3");
				});
				
				//var oCardModelData = that.getView().getModel("Cards").getData();
				//oCardModelData = oData.results;
				var iter;
				var aRCA = oView.getModel("RCA").getData();
				var aPM0003 = oView.getModel("PM0003").getData();
				for(iter in oData.results){
					var name = that.cleanCadena(oDatCurrentUser.name);
					var Qmnam = that.cleanCadena(oData.results[iter].Qmnam);
					
					if(oData.results[iter].Fecod !== ""){
						oData.results[iter].Fecod = oView.getModel("CS").getData().filter(function(p){return p.EXT_CODE === oData.results[iter].Fecod})[0].DESCRIPTION;
					}
					if(oData.results[iter].Qmgrp === "PM0003"){
						var anomaly = aPM0003.find(function(o){return parseInt(o.EXT_CODE) === parseInt(oData.results[iter].Qmcod);});
						if(anomaly != undefined){
							oData.results[iter].QtxtCode = anomaly.DESCRIPTION;
						}
					}
					
					if(oData.results[iter].StatUsCod.includes("E0016") || oData.results[iter].StatUsCod.includes("E0015")){ //caso de anulado o borrado
						oData.results[iter].ResolutionDate = formatter.dateSAPtoString(oData.results[iter].Ausbs);
						oData.results[iter].ResolutionHour = formatter.timeSAPtoString(oData.results[iter].Auztb);
						oData.results[iter].ResolutionAction = oData.results[iter].Urstx;
						
						var aRCA = oView.getModel("RCA").getData();
						var resolution = aRCA.find(function(o){return o.INT_CODE === oData.results[iter].Urstx;});
						if(resolution != undefined){
							oData.results[iter].ResolutionAction = resolution.DESCRIPTION;
						}
					}
					
					
					var oFoundBy = oUserModelData.filter (function (o){
						return (o.USERNAME === Qmnam);
					})[0];
					if(oFoundBy !== undefined){
						oData.results[iter].FoundBy = oFoundBy.FIRSTNAME + " " + oFoundBy.LASTNAME;
					}else{
						oData.results[iter].FoundBy = Qmnam;
					}
					
				/*	if((oDatCurrentUser.jobfunction === "OP" || oDatCurrentUser.jobfunction === "TM" || oDatCurrentUser.jobfunction === "TP") && Qmnam.replace(/\s+/g, ' ').trim() !== name.replace(/\s+/g, ' ').trim()){
		        		oData.results[iter].FlagEdit = false;
					}else{
						oData.results[iter].FlagEdit = true;
					}*/
					if (oData.results[iter].Qmart === "T1"){
						oData.results[iter].Colour = "Red";
						oData.results[iter].Colourtxt = Utils.geti18n(that, "red");
						oData.results[iter].highlight= "Error";
					}else if(oData.results[iter].Qmart === "T2"){
						oData.results[iter].Colour = "Yellow";
						oData.results[iter].Colourtxt = Utils.geti18n(that, "yellow");
						oData.results[iter].highlight= "Warning";
					} else{
						oData.results[iter].Colour = "Blue";
						oData.results[iter].Colourtxt = Utils.geti18n(that, "blue");
						oData.results[iter].highlight= "Information";
					}
					
					// nttData ACR - CFES00004094 - INICIO: Lógica para ocultar la columna de asignación cuado vienen tarjetas de diferentes colores
					if (flgAssignColumnShow === undefined && oData.results[iter].Qmart !== "T2") {
						var flgAssignColumnShow = true;
						that.getView().getModel("YellowCardsConfig").setProperty("/checkAssignColumn", false);
						that.getView().getModel("YellowCardsConfig").setProperty("/checkAssignVisible", false);
					} 
					// nttData ACR - CFES00004094 - FIN 
					
					var nDate = oData.results[iter].Qmdat + oData.results[iter].Mzeit;
					var dt= DateFormat.getDateTimeInstance({ pattern: "dd/MM/yyyy" });
					var jsonDate = dt.parse(oData.results[iter].Qmdat + oData.results[iter].Mzeit); // returns: Sat Aug 01 2020 00:00:00 <timezone information>
					//var dayMonthYear = dt.format(jsonDate); // returns: "01/08/2020"
					oData.results[iter].nCompleteDate = jsonDate;
					
					switch(oData.results[iter].Priok){
						case "1":
							oData.results[iter].Priok = "A";
							break;
						case "2":
							oData.results[iter].Priok = "B";
							break;
						case "3":
							oData.results[iter].Priok = "C";
							break;
					}
					switch(oData.results[iter].Urcod){
						case "0001":
							oData.results[iter].Urcod = Utils.geti18n(that, "lblForced");
							break;
						case "0002":
							oData.results[iter].Urcod = Utils.geti18n(that, "lblNatural");
							break;
					}
					if(oData.results[iter].StatSistCod){
						var sStat = oData.results[iter].StatSistCod;
						var sStatUs = oData.results[iter].StatUsCod;
						if (sStat.includes("I0071") && !( sStatUs.includes("E0016") || sStatUs.includes("E0015") ) ){
							var text = sStat.split(";");
							for (var j = 0; j<text.length; j++ ){
								if(text[j] === "I0071"){
									var st04 = oData.results[iter].StatSistTxt04.split(";");
									var st30 = oData.results[iter].StatSistTxt30.split(";");
									oData.results[iter].StatUsCod = text[j];
									oData.results[iter].StatUsTxt04 = st04[j];
									oData.results[iter].StatUsTxt30 = st30[j]
								}
							}
						//	oData.StatUsTxt04 = "ORAS";
						//	oData.StatUsTxt30 = oData.StatSistTxt30;
						}
					}
					/*var sStat = oData.results[iter].StatSistTxt04;
					if (sStat.includes("ORAS")){
						oData.results[iter].StatUsTxt04 = "ORAS";
						oData.results[iter].StatUsTxt30 = "Orden asignada";
					}
					*/
					if(oData.results[iter].Qmartant && oData.results[iter].Qmart === "T3"){
						oData.results[iter].Qmartant = Utils.geti18n(that, "lblYes") + ": " +oData.results[iter].Qmartxant;
					}else{
						oData.results[iter].Qmartant = Utils.geti18n(that, "lblNo");
					}
					cardList.push(oData.results[iter]);
				}
				cardList.sort(function(a,b){return (a.nCompleteDate < b.nCompleteDate) ? 1 : -1});
				//oData.results = oData.results.reverse();
				var cards = new JSONModel(cardList);
				oView.setModel(cards, "Cards");
				
				//Exclusivo de pantalla de listado:
				if (sap.ui.Device.system.desktop) {
					//Nota: seteamos row count mode a auto para que "calcule el numero de filas aprox visibles"
					oView.byId("tbCards").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Auto);
					//oView.byId("tbCards").setVisibleRowCount(25);
				} else if (sap.ui.Device.system.tablet) {
					oView.byId("tbCards").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
					oView.byId("tbCards").setVisibleRowCount(6);
				} else if (sap.ui.Device.system.phone) {
					oView.byId("tbCards").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
					oView.byId("tbCards").setVisibleRowCount(10);
				}
				//that.getView().getModel("Cards").setData(oData.results);
				callback();
			};
			var fnErrorListaAvisos = function(data){
				oBusy.close();
				console.log("Error on data");
				
			};
			//Llamada a Sap para traer los datos de las tarjetas
			var oData = {};
			var oCallParameters = {
				"$expand": "ListaAvisoDatosAnexo"
			};
			myArrayFilterSearch = arrFilter;
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/ListaAvisoSet", arrFilter, oCallParameters, fnSuccessListaAvisos, fnErrorListaAvisos);
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleTPMCardManagement"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
		},
		
		loadInitialData: function(){
			var cards = [{
				Colour:"Blue",
				highlight:"Information",
				Status:"Open",
				CardID:"BL000001",
				Priority:"A",
				Date:"20/10/2021",
				Type:"Tipo1",
				Stage:"6",
				Section:"Seccion1",
				Equipment:"Equipo1",
				Quality:"X",
				Forced:"X"
			},{
				Colour:"Blue",  
				highlight:"Information",
				Status:"Open",
				CardID:"BL000002",
				Priority:"B",
				Date:"19/10/2021",
				Type:"Tipo2",
				Stage:"2",
				Section:"Seccion1",
				Equipment:"Equipo1",
				Quality:"",
				Forced:""
			},{
				Colour:"Yellow", 
				highlight:"Warning",
				Status:"Open",
				CardID:"YL000001",
				Priority:"A",
				Date:"20/10/2021",
				Type:"Tipo1",
				Stage:"1",
				Section:"Seccion1",
				Equipment:"Equipo1",
				Quality:"X",
				Forced:"X",
				Order: "401381089"
				
			},{
				Colour:"Red", 
				highlight:"Error",
				Status:"Open",
				CardID:"RD000001",
				Priority:"A",
				Date:"20/10/2021",
				Type:"Tipo1",
				Stage:"4",
				Section:"Seccion1",
				Equipment:"Equipo1",
				Quality:"X",
				Forced:"X"}];
			//cards = new JSONModel(cards);
			//oView.setModel(cards,"Cards");
		},
		
		onFilterCards: function(oEvent){
			var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var sColor = oEvent.getSource().data("color");
			
			var oModelYellowCardsOptionsVisibility = new JSONModel({ 
				checkAssignVisible: oDataCurrentUser.jobfunction === "SH" && sColor === "Yellow", 
				checkAssignSelected: false,
				checkAssignColumn: sColor === "Yellow",
				checkYellowCardEditMode: false
			});
			that.getView().setModel(oModelYellowCardsOptionsVisibility, "YellowCardsConfig");
			
			this._filterCards(sColor);
		},
		
		_filterCards: function(sColor){
			switch(sColor){
				case "Blue":
					var sValueColor = "Information";
					break;
				case "Yellow":
					var sValueColor = "Warning";
					break;
				case "Red":
					var sValueColor = "Error";
					break;
			}
			oFilterColor = new sap.ui.model.Filter({
				path: "highlight",
				operator: sap.ui.model.FilterOperator.EQ,
				value1: sValueColor
			});
			var aSumatory = [oFilterColor];
			if(aGlobalFilters.length !== 0)
				aSumatory.push(new sap.ui.model.Filter(aGlobalFilters, false));
			if(oFilterUser)
				aSumatory.push(oFilterUser);
			var aAllFiltersAND = new sap.ui.model.Filter(aSumatory, true);
			var allFilter = new sap.ui.model.Filter(aAllFiltersAND, false);
			that.byId("tbCards").getBinding("rows").filter(allFilter);
		},
		
		clearAllFilters: function () {
			that.byId("tbCards").getBinding("rows").filter([]);
			aGlobalFilters = [];
			oFilterBlue = null;
			oFilterYellow = null;
			oFilterRed = null;
			oFilterColor = null;
			oView.byId("idSearchField").clear();
			// nttData ACR - CFES00004094 - INICIO: Lógica para quitar la columna de asignación cuando limpias los filtros
			that.getView().getModel("YellowCardsConfig").setProperty("/checkAssignColumn", false);
			that.getView().getModel("YellowCardsConfig").setProperty("/checkAssignVisible", false);
			// nttData ACR - CFES00004094 - FIN
		},
		
		
		onSelectionDocument: function (oEvent) {
			//Recogemos los datos de la fila seleccionada
			var index = parseInt(oEvent.getSource().getParent().sId.split("row")[2]);
			var oItem = oView.getModel("Cards").getData()[index].ListaAvisoDatosAnexo.results[0];
			that.downloadAttachment(oItem);
				//Verificamos que la fila seleccionada no sea un documento "nuevo" (no está en el servidor)
			// if (oDataRow.Objno != "") {
			// 	MessageBox.confirm(Utils.geti18n(that, 'msgConfirmDownloadAttachment'), {
			// 		onClose: function (oAction) {
			// 			if (oAction === "OK") {
			// 				that.downloadAttachment(oDataRow);
			// 			}
						
			// 		}
			// 	});
			// }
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
				//FJGS añado estas lineas para abrir el archivo en una pestaña nueva en vez de descargarlo. si se quiere volver a descargar, comentar este codigo
				window.open(downloadUrl);
				oBusy.close();
				return;
				//FJGS fin de lineas de visualizacion en vez de descarga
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
		
		synchronize:function(){
			that.loadCardList(function(){});
		},
		/*
		* FILTROS
		*/
		openFilter: function () {
			oFiltersDialog.open();
		},
		closeDialog: function () {
			oFiltersDialog.close();
		},
		saveSearchDialog: function (){
			var FavoriteSearchName = this.byId("FavoriteSearchName");
			FavoriteSearchName.open();
		},
		closeFavoriteNameDialog: function (){
			var FavoriteSearchName = this.byId("FavoriteSearchName");
			FavoriteSearchName.close();
		},
		saveFavoriteNameDialog: function(){
			var FavoriteSearchName = this.byId("FavoriteSearchName");
			FavoriteSearchName.close();
			that.saveSearch(this.byId("FilterNameInput").getValue() || "Default");
		},
		
		reloadFavoriteList: function(){
			Utils.loadFavoriteList(that.filterFavoriteList);
		},
		/**
		 * Funcion para guardar filtros seleccionados por el usuario en HANNA
		 **/
		saveSearch: function (filterName) {
			var sUserId = sap.ui.getCore().getModel("CurrentUser").getData().userID;
			oBusy.open();
			var oFavoriteSearch = {
				userid: sUserId,
				searchName: "TPMSearch",
				filterName: filterName,
				aSearchInputs: []
			};

			var aFilters = [];
			var aMultiFilters = ["idSatus", "idLocationFilter", "idEquipmentFilter", "idAlertTypeFilter", "idFailureTypeFilter"];
			for (var j in aMultiFilters)
				oFavoriteSearch.aSearchInputs.push({
					PROPERTY: aMultiFilters[j],
					VALUE: that.byId(aMultiFilters[j]).getSelectedKeys()
				});

			oFavoriteSearch.aSearchInputs.push({
				PROPERTY: "idDateFilter",
				VALUE: that.byId("idDateFilter").getValue()
			});
			oFavoriteSearch.aSearchInputs.push({
				PROPERTY: "idAlertFilter",
				VALUE: that.byId("idAlertFilter").getValue()
			});

			var fnSuccess = function (data) {
				console.log("SUCCESS at getting the user details from Hana: " + JSON.stringify(data[0]));
				MessageBox.success(Utils.geti18n(that, 'msgSuccessSearchSaved'));
				oBusy.close();
				that.reloadFavoriteList();
			};

			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorSearchSaved'));
				oBusy.close();
			};

			HanaConnections.callAjax("/FavoriteSearch.xsjs", "POST", fnSuccess, fnError, JSON.stringify(oFavoriteSearch)); //addFavorite=" + JSON.stringify(oFavoriteSearch)
		},
		
		onFavoriteSearchClose: function (oEvent) {
			var aContexts = oEvent.getParameter("selectedContexts");
			if (aContexts && aContexts.length) {
				var FavoriteSearch = aContexts.map(function (oContext) { return oContext.getObject(); })[0];
				if(deleteFavorite){
					that.deleteFavoriteSearch(FavoriteSearch);
				}else{
					that.loadFavoriteSearch(FavoriteSearch.FILTERNAME);
				}
				
				var FavoriteSearchList = that.byId("FavoriteSearchList");
				FavoriteSearchList.close();
			}
			deleteFavorite = false;
			oEvent.getSource().getBinding("items").filter([]);
		},
		
		loadFavoriteListDialog: function(oEvent){
			deleteFavorite = false;
			var FavoriteSearchList = this.byId("FavoriteSearchList");
			FavoriteSearchList.open();
		},
		
		deleteFavoriteSearchDialog: function(oEvent){
			deleteFavorite = true;
			var FavoriteSearchList = this.byId("FavoriteSearchList");
			FavoriteSearchList.open();
		},

		/**
		 * Funcion para cargar filtros favoritos guardados en HANNA por el usuario 
		 **/
		loadFavoriteSearch: function (filterName) {
			oBusy.open();

			var fnSuccess = function (data) {
				console.log("SUCCESS at getting the favorite alert search from Hana: " + JSON.stringify(data));
				that.clearAllDialogFilters();

				for (var i in data) {
					if (data[i].PROPERTY === "idDateFilter" || data[i].PROPERTY === "idAlertFilter")
						oView.byId(data[i].PROPERTY).setValue(data[i].VALUE);
					if (data[i].PROPERTY === "idSatus" || data[i].PROPERTY === "idAlertTypeFilter" ||
						data[i].PROPERTY === "idLocationFilter" || data[i].PROPERTY === "idEquipmentFilter" ||
						data[i].PROPERTY === "idFailureTypeFilter")
						oView.byId(data[i].PROPERTY).addSelectedKeys(data[i].VALUE.split(","));

					if (data[i].PROPERTY === "idAlertFilter" && data[i].VALUE !== "")
						//that.filterByAlert();
						that.enableAllFilters();
					else
						that.enableAllFilters();
				}

				oBusy.close();
			};

			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUserDetail'));
				oBusy.close();
			};
			var sUserId = sap.ui.getCore().getModel("CurrentUser").getData().userID;
			HanaConnections.callAjax("/FavoriteSearch.xsjs?UID=" + sUserId + "&SEARCHNAME=" + "TPMSearch" + "&FILTERNAME=" + filterName, "GET", fnSuccess, fnError);
		},
		filterFavoriteList: function () {
			var favoriteList = sap.ui.getCore().getModel("FavoriteSearchs").getData();
			var i = 0;
			var mySearchFavorites = [];
			while(favoriteList[i]){
				if(favoriteList[i].SEARCHNAME === "TPMSearch"){
					mySearchFavorites.push(favoriteList[i]);
				}
				i++;
			}
			mySearchFavorites = new JSONModel(mySearchFavorites);
				oView.setModel(mySearchFavorites, "FavoriteSearch");
		},
		
		deleteFavoriteSearch: function (oFavoriteSearch) {
			oBusy.open();

			var fnSuccess = function (data) {
				oBusy.close();
				that.reloadFavoriteList();
			};

			var fnError = function (data) {
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUserDetail'));
				oBusy.close();
			};
			var sUserId = sap.ui.getCore().getModel("CurrentUser").getData().userID;
			HanaConnections.callAjax("/FavoriteSearch.xsjs", "PUT", fnSuccess, fnError, JSON.stringify(oFavoriteSearch));
		},
		
		clearAllDialogFilters: function () {
			var aFilters = ["idDateFilter", "idAlertFilter"];
			var aMultiFilters = ["idSatus", "idLocationFilter", "idEquipmentFilter", "idAlertTypeFilter", "idFailureTypeFilter", "idAssignationFilter"];
			for (var i in aFilters)
				that.byId(aFilters[i]).setValue("");
			for (var i in aMultiFilters)
				that.byId(aMultiFilters[i]).removeAllSelectedItems("");

			that.enableAllFilters(true);
		},
		/**
		 * Funcion asociada al boton de la ventana de dialogo de filtros que inicia el proceso de búsqueda de avisos
		 * consultando a SAP
		 **/
		searchMultiFilter: function () {
			if (that.byId("idAlertFilter").getValue() !== "" ||
				(that.byId("idDateFilter").getDateValue() && that.byId("idDateFilter").getSecondDateValue())) {
				oBusy.open();
				//Formamos los filtros
				var arrFilter = [];
				
				//Recogemos datos del usuario logueado
				var oDatCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
				
				//Filtro nombre usuario
				
				if(oDatCurrentUser.user != null){
					arrFilter.push(new Filter("PAutor", FilterOperator.EQ, oDatCurrentUser.user));
				}else{
					arrFilter.push(new Filter("PAutor", FilterOperator.EQ, ""));
				}
				//Filtro rol
				arrFilter.push(new Filter("PRol", FilterOperator.EQ, oDatCurrentUser.jobfunction));
				//Filtro de planta
				arrFilter.push(new Filter("PPlanta", FilterOperator.EQ, oDatCurrentUser.plant));
				
				var sParam = "BQ"; //Establecemos por defecto el valor BQ (parametro para la rfc de SAP)
				//Filtro para las fechas
				if (that.byId("idDateFilter").getDateValue()) {
					var sDateIni = formatter.dateToDateSAP(that.byId("idDateFilter").getDateValue());
					arrFilter.push(new Filter("PFechaDe", FilterOperator.EQ, sDateIni));
					var sDateEnd = formatter.dateToDateSAP(that.byId("idDateFilter").getSecondDateValue());
					arrFilter.push(new Filter("PFechaHasta", FilterOperator.EQ, sDateEnd));
				}
				//Filtros para tipos de aviso
				if (that.byId("idAlertTypeFilter").getSelectedKeys().length > 0){
					var arrAlertType = that.byId("idAlertTypeFilter").getSelectedKeys();
					for (var i = 0; i < arrAlertType.length; i++){
						arrFilter.push(new Filter("TAvisos", FilterOperator.EQ, arrAlertType[i]));	
					}
				}
				//Filtro para ubicaciones
				if (that.byId("idLocationFilter").getSelectedKeys().length > 0){
					var arrLocation = that.byId("idLocationFilter").getSelectedKeys();
					for (var i = 0; i < arrLocation.length; i++){
						arrFilter.push(new Filter("TUbicacion", FilterOperator.EQ, arrLocation[i]));	
					}
				}
				//Filtro para equipos
				if (that.byId("idEquipmentFilter").getSelectedKeys().length > 0){
					var arrEquipment = that.byId("idEquipmentFilter").getSelectedKeys();
					for (var i = 0; i < arrEquipment.length; i++){
						arrFilter.push(new Filter("TEquipo", FilterOperator.EQ, arrEquipment[i]));	
					}
				}
				//Filtro para estados
				if (that.byId("idSatus").getSelectedKeys().length > 0){
					var arrStatus = that.byId("idSatus").getSelectedKeys();
					for (var i = 0; i < arrStatus.length; i++){
						arrFilter.push(new Filter("TEstado", FilterOperator.EQ, arrStatus[i]));	
					}
				}
				//Filtro para fallos
				if (that.byId("idFailureTypeFilter").getSelectedKeys().length > 0){
					var arrFailure = that.byId("idFailureTypeFilter").getSelectedKeys();
					for (var i = 0; i < arrFailure.length; i++){
						arrFilter.push(new Filter("TCodigo", FilterOperator.EQ, arrFailure[i]));	
					}
				}
				//Filtro para numero de aviso
				if (that.byId("idAlertFilter").getValue() !== ""){
					var sAlert = that.byId("idAlertFilter").getValue();
					arrFilter.push(new Filter("PAviso", FilterOperator.EQ, sAlert));
					//Al buscar por id de aviso cambiamos el parametro de entrada en SAP
					sParam = "AV";
				}
				
				// nttData ACR - CFES00004094 - INICIO: Logica para añadir el filtro de asignación a la búsqueda
				if (that.byId("idAssignationFilter").getSelectedKeys().length > 0 && sap.ui.getCore().getModel("CurrentUser").getProperty("/TPMYellowCard") === true) {
					var arrAssignation = that.byId("idAssignationFilter").getSelectedKeys();
					for (var i = 0; i < arrAssignation.length; i++){
						arrFilter.push(new Filter("TAsignacion", FilterOperator.EQ, arrAssignation[i]));	
						// arrFilter.push(new Filter("Zzasignacion", FilterOperator.EQ, arrAssignation[i]));
					}
				}
				// nttData ACR - CFES00004094 - FIN
				
				//Filtro para el parametro de entrada de la configuracion de la RFC
				arrFilter.push(new Filter("PParam", FilterOperator.EQ, sParam));
				
				//Realizamos Get
				var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
				myArrayFilterSearch = arrFilter;
				SAPConnections.get(oModel, "/ListaAvisoSet", arrFilter, {}, that.filerSuccess, that.filterError);
			} else {
				//Error no se han completado los campos minimos para realizar la búsqueda
				MessageBox.warning(Utils.geti18n(that, 'msgErrorAlertFilters'));
			}
		},
		/**
		 * Funcion de retorno success al realizar la llamada desde la ventana de dialogo
		 **/
		filerSuccess: function(oDataFilter){
			oBusy.close();
			var cardList = [];
			//Recogemos datos del usuario logueado
			var oDatCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			if (oDataFilter.results.length>0){
				
				//Filtramos por el tipo de tarjeta
				oDataFilter.results = oDataFilter.results.filter (function (o){
					return (o.Qmart ==="T1" || o.Qmart ==="T2" || o.Qmart ==="T3");
				});
				var iter;
				var oUserModelData = oView.getModel("Users").getData();
				var aRCA = oView.getModel("RCA").getData();
				var aPM0003 = oView.getModel("PM0003").getData();
				for(iter in oDataFilter.results){
					var name = that.cleanCadena(oDatCurrentUser.name);
					var AdNamTxt = that.cleanCadena(oDataFilter.results[iter].AdNamtext);
					var Qmnam = that.cleanCadena(oDataFilter.results[iter].Qmnam);
					
					if(oDataFilter.results[iter].Fecod !== ""){
						try{
							oDataFilter.results[iter].Fecod = oView.getModel("CS").getData().filter(function(p){return p.EXT_CODE === oDataFilter.results[iter].Fecod})[0].DESCRIPTION;
						}catch(e){
							oDataFilter.results[iter].Fecod = "";
						}
					}
					
					
					if(oDataFilter.results[iter].Qmgrp === "PM0003"){
						var anomaly = aPM0003.find(function(o){return parseInt(o.EXT_CODE) === parseInt(oDataFilter.results[iter].Qmcod);});
						if(anomaly != undefined){
							oDataFilter.results[iter].QtxtCode = anomaly.DESCRIPTION;
						}
					}
					
					
					if(oDataFilter.results[iter].StatUsCod.includes("E0016") || oDataFilter.results[iter].StatUsCod.includes("E0015")){ //caso de anulado o borrado
						oDataFilter.results[iter].ResolutionDate = formatter.dateSAPtoString(oDataFilter.results[iter].Ausbs);
						oDataFilter.results[iter].ResolutionHour = formatter.timeSAPtoString(oDataFilter.results[iter].Auztb);
						oDataFilter.results[iter].ResolutionAction = oDataFilter.results[iter].Urstx;
						
						
						var resolution = aRCA.find(function(o){return o.INT_CODE === oDataFilter.results[iter].Urstx})
						if(resolution != undefined){
							oDataFilter.results[iter].ResolutionAction = resolution.DESCRIPTION;
						}
					}
					
					var oFoundBy = oUserModelData.filter (function (o){
						return (o.USERNAME === Qmnam);
					})[0];
					
					if(oFoundBy !== undefined){
						oDataFilter.results[iter].FoundBy = oFoundBy.FIRSTNAME + " " + oFoundBy.LASTNAME;
					}else{
						oDataFilter.results[iter].FoundBy = Qmnam;
					}
					
					/*if((oDatCurrentUser.jobfunction === "OP" || oDatCurrentUser.jobfunction === "TM" || oDatCurrentUser.jobfunction === "TP") && AdNamTxt !== name){
		        		continue;
					}*/
					if (oDataFilter.results[iter].Qmart === "T1"){
						oDataFilter.results[iter].Colour = "Red";
						oDataFilter.results[iter].highlight= "Error";
					}else if(oDataFilter.results[iter].Qmart === "T2"){
						oDataFilter.results[iter].Colour = "Yellow";
						oDataFilter.results[iter].highlight= "Warning";
					} else{
						oDataFilter.results[iter].Colour = "Blue";
						oDataFilter.results[iter].highlight= "Information";
					}
					
//					nttData ACR - CFES00004094 - INICIO: Lógica para ocultar la columna de asignación cuado vienen tarjetas de diferentes colores
					if (flgAssignColumnShow === undefined && oDataFilter.results[iter].Qmart !== "T2") {
						var flgAssignColumnShow = true;
						that.getView().getModel("YellowCardsConfig").setProperty("/checkAssignColumn", false);
						that.getView().getModel("YellowCardsConfig").setProperty("/checkAssignVisible", false);
					} 
					// nttData ACR - CFES00004094 - FIN
					
					var nDate = oDataFilter.results[iter].Qmdat + oDataFilter.results[iter].Mzeit;
					var dt= DateFormat.getDateTimeInstance({ pattern: "dd/MM/yyyy" });
					var jsonDate = dt.parse(oDataFilter.results[iter].Qmdat + oDataFilter.results[iter].Mzeit); // returns: Sat Aug 01 2020 00:00:00 <timezone information>
					//var dayMonthYear = dt.format(jsonDate); // returns: "01/08/2020"
					oDataFilter.results[iter].nCompleteDate = jsonDate;
					
					switch(oDataFilter.results[iter].Priok){
						case "1":
							oDataFilter.results[iter].Priok = "A";
							break;
						case "2":
							oDataFilter.results[iter].Priok = "B";
							break;
						case "3":
							oDataFilter.results[iter].Priok = "C";
							break;
					}
					switch(oDataFilter.results[iter].Urcod){
						case "0001":
							oDataFilter.results[iter].Urcod = Utils.geti18n(that, "lblForced");
							break;
						case "0002":
							oDataFilter.results[iter].Urcod = Utils.geti18n(that, "lblNatural");
							break;
					}
					if(oDataFilter.results[iter].StatSistCod){
						var sStat = oDataFilter.results[iter].StatSistCod;
						var sStatUs = oDataFilter.results[iter].StatUsCod;
						if (sStat.includes("I0071") && !( sStatUs.includes("E0016") || sStatUs.includes("E0015") ) ){
							var text = sStat.split(";");
							for (var j = 0; j<text.length; j++ ){
								if(text[j] === "I0071"){
									var st04 = oDataFilter.results[iter].StatSistTxt04.split(";");
									var st30 = oDataFilter.results[iter].StatSistTxt30.split(";");
									oDataFilter.results[iter].StatUsCod = text[j];
									oDataFilter.results[iter].StatUsTxt04 = st04[j];
									oDataFilter.results[iter].StatUsTxt30 = st30[j];
								}
							}
						}
					}
					if(oDataFilter.results[iter].Qmartant && oDataFilter.results[iter].Qmart === "T3"){
						oDataFilter.results[iter].Qmartant = Utils.geti18n(that, "lblYes") + ": " +oDataFilter.results[iter].Qmartxant;
					}else{
						oDataFilter.results[iter].Qmartant = Utils.geti18n(that, "lblNo");
					}
					cardList.push(oDataFilter.results[iter]);
				}
				cardList.sort(function(a,b){return (a.nCompleteDate < b.nCompleteDate) ? 1 : -1});
				//oData.results = oData.results.reverse();
				
				//Exclusivo de pantalla de listado:
				if (sap.ui.Device.system.desktop) {
					//Nota: seteamos row count mode a auto para que "calcule el numero de filas aprox visibles"
					oView.byId("tbCards").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Auto);
					//oView.byId("tbCards").setVisibleRowCount(25);
				} else if (sap.ui.Device.system.tablet) {
					oView.byId("tbCards").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
					oView.byId("tbCards").setVisibleRowCount(6);
				} else if (sap.ui.Device.system.phone) {
					oView.byId("tbCards").setVisibleRowCountMode(sap.ui.table.VisibleRowCountMode.Fixed);
					oView.byId("tbCards").setVisibleRowCount(10);
				}
				
				var oModel = new JSONModel(cardList);
				oView.setModel(oModel, "Cards");
				oModel.refresh();
				oFiltersDialog.close();
			}else{
				//No hay resultados con los filtros aplicados
				MessageBox.information(Utils.geti18n(that, 'msgNoResultSearch'));
			}
		},
		/**
		 * Funcion de retorno error al realizar la llamada desde la ventana de dialogo
		 **/
		filterError: function(error, response){
			oBusy.close();
		},
		
		enableAllFilters: function (bEnable) {
			var aFilters = ["idDateFilter", "idAlertTypeFilter", "idLocationFilter", "idEquipmentFilter",
				"idSatus", "idFailureTypeFilter", "idAlertFilter" ];
			for (var i in aFilters)
				that.byId(aFilters[i]).setEnabled(bEnable);
		},
		
		onExportTable: function(){
			var oCallParameters = {
				"$expand": "ListaAvisoTextoAmpliadoSet"
			};
			
			var fnSuccesExcel = function(oData){
				oBusy.close();
				var oDatCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
				var oUserModelData = oView.getModel("Users").getData();
				var aRCA = oView.getModel("RCA").getData();
				var aPM0003 = oView.getModel("PM0003").getData();
				//Filtramos por el tipo de tarjeta
				oData.results = oData.results.filter (function (o){
					return (o.Qmart ==="T1" || o.Qmart ==="T2" || o.Qmart ==="T3");
				});
				for(var iter in oData.results){
					var name = that.cleanCadena(oDatCurrentUser.name);
					var Qmnam = that.cleanCadena(oData.results[iter].Qmnam);
					
				
					if(oData.results[iter].Qmgrp === "PM0003"){
						var anomaly = aPM0003.find(function(o){return parseInt(o.EXT_CODE) === parseInt(oData.results[iter].Qmcod);});
						if(anomaly != undefined){
							oData.results[iter].QtxtCode = anomaly.DESCRIPTION;
						}
					}
					
					if(oData.results[iter].StatUsCod.includes("E0016") || oData.results[iter].StatUsCod.includes("E0015")){ //caso de anulado o borrado
						oData.results[iter].ResolutionDate = formatter.dateSAPtoString(oData.results[iter].Ausbs);
						oData.results[iter].ResolutionHour = formatter.timeSAPtoString(oData.results[iter].Auztb);
						oData.results[iter].ResolutionAction = oData.results[iter].Urstx;
						
						
						var resolution = aRCA.find(function(o){return o.INT_CODE === oData.results[iter].Urstx})
						if(resolution != undefined){
							oData.results[iter].ResolutionAction = resolution.DESCRIPTION;
						}
					}
					if (oData.results[iter].Qmart === "T1"){
						oData.results[iter].Colourtxt = Utils.geti18n(that, "red");
					}else if(oData.results[iter].Qmart === "T2"){
						oData.results[iter].Colourtxt = Utils.geti18n(that, "yellow");
					} else{
						oData.results[iter].Colourtxt = Utils.geti18n(that, "blue");
					}
					
					
					var oFoundBy = oUserModelData.filter (function (o){
						return (o.USERNAME === Qmnam);
					})[0];
					
					if(oFoundBy !== undefined){
						oData.results[iter].FoundBy = oFoundBy.FIRSTNAME + " " + oFoundBy.LASTNAME;
					}else{
						oData.results[iter].FoundBy = Qmnam;
					}
				/*	if((oDatCurrentUser.jobfunction === "OP" || oDatCurrentUser.jobfunction === "TM" || oDatCurrentUser.jobfunction === "TP") && Qmnam.replace(/\s+/g, ' ').trim() !== name.replace(/\s+/g, ' ').trim()){
		        		oData.results[iter].FlagEdit = false;
					}else{
						oData.results[iter].FlagEdit = true;
					}*/
					if (oData.results[iter].Qmart === "T1"){
						oData.results[iter].Colour = "Red";
						oData.results[iter].highlight= "Error";
					}else if(oData.results[iter].Qmart === "T2"){
						oData.results[iter].Colour = "Yellow";
						oData.results[iter].highlight= "Warning";
					} else{
						oData.results[iter].Colour = "Blue";
						oData.results[iter].highlight= "Information";
					}
					var nDate = oData.results[iter].Qmdat + oData.results[iter].Mzeit;
					var dt= DateFormat.getDateTimeInstance({ pattern: "dd/MM/yyyy" });
					var jsonDate = dt.parse(oData.results[iter].Qmdat + oData.results[iter].Mzeit); // returns: Sat Aug 01 2020 00:00:00 <timezone information>
					//var dayMonthYear = dt.format(jsonDate); // returns: "01/08/2020"
					oData.results[iter].nCompleteDate = jsonDate;
					
					switch(oData.results[iter].Priok){
						case "1":
							oData.results[iter].Priok = "A";
							break;
						case "2":
							oData.results[iter].Priok = "B";
							break;
						case "3":
							oData.results[iter].Priok = "C";
							break;
					}
					switch(oData.results[iter].Urcod){
						case "0001":
							oData.results[iter].Urcod = Utils.geti18n(that, "lblForced");
							break;
						case "0002":
							oData.results[iter].Urcod = Utils.geti18n(that, "lblNatural");
							break;
					}
					if(oData.results[iter].StatSistCod){
						var sStat = oData.results[iter].StatSistCod;
						var sStatUs = oData.results[iter].StatUsCod;
						if (sStat.includes("I0071") && !( sStatUs.includes("E0016") || sStatUs.includes("E0015") ) ){
							var text = sStat.split(";");
							for (var j = 0; j<text.length; j++ ){
								if(text[j] === "I0071"){
									var st04 = oData.results[iter].StatSistTxt04.split(";");
									var st30 = oData.results[iter].StatSistTxt30.split(";");
									oData.results[iter].StatUsCod = text[j];
									oData.results[iter].StatUsTxt04 = st04[j];
									oData.results[iter].StatUsTxt30 = st30[j];
								}
							}
						//	oData.StatUsTxt04 = "ORAS";
						//	oData.StatUsTxt30 = oData.StatSistTxt30;
						}
					}
					/*var sStat = oData.results[iter].StatSistTxt04;
					if (sStat.includes("ORAS")){
						oData.results[iter].StatUsTxt04 = "ORAS";
						oData.results[iter].StatUsTxt30 = "Orden asignada";
					}
					*/
					if(oData.results[iter].Qmartant && oData.results[iter].Qmart === "T3"){
						oData.results[iter].Qmartant = Utils.geti18n(that, "lblYes") + ": " +oData.results[iter].Qmartxant;
					}else{
						oData.results[iter].Qmartant = Utils.geti18n(that, "lblNo");
					}
				
					var sText = "";
					var aTexts = oData.results[iter].ListaAvisoTextoAmpliadoSet.results;
					
					if(oData.results[iter].Fecod !== ""){
						oData.results[iter].Fecod = oView.getModel("CS").getData().filter(function(p){return p.EXT_CODE === oData.results[iter].Fecod}).length > 0 ? oData.results[iter].Fecod = oView.getModel("CS").getData().filter(function(p){return p.EXT_CODE === oData.results[iter].Fecod})[0].DESCRIPTION : "";
					}
					
					var ResolutionComment ="";
					var flagResolution = false;
					for (var j = 0; j<aTexts.length; j++){
						if(aTexts[j+1] && aTexts[j+1].TextLine.includes("-------------------X--------------------")){
							flagResolution = true;
						}else if(flagResolution && !aTexts[j].TextLine.includes("-------------------X--------------------") && !aTexts[j].TextLine.includes("----------------------------------------")) {
							ResolutionComment = ResolutionComment + aTexts[j].TextLine + "\n";
						}else if(!aTexts[j].TextLine.includes("-------------------X--------------------") && !aTexts[j].TextLine.includes("----------------------------------------")){
							sText = sText + aTexts[j].TextLine + "\n";
						}
						
					}
					oData.results[iter].LongText = sText;
					oData.results[iter].ResolutionComment = ResolutionComment;
				}
				that.downloadExcel(oData.results);
			};
			
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			oBusy.open()
			SAPConnections.get(oModel, "/ListaAvisoSet?", myArrayFilterSearch, oCallParameters, fnSuccesExcel, that.filterError);
		},
		
		downloadExcel: function(excelExport){
			//var excelExport = oView.getModel("Cards").getData();
			var aColumns = [];
			aColumns.push({
				label: Utils.geti18n(that, "lblCardNumber"),
				property: "Qmnum",
				type: EdmType.Number,
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "colour"),
				property: "Colourtxt", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "hdrStatus"),
				property: "StatUsTxt04", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblEquipment") + " ID",
				property: "Equnr", 
				type: EdmType.Number,
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblEquipment"),
				property: "Eqktx", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblLine") + " ID",
				property: "Tplnr", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblLine"),
				property: "Pltxt", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "tblColCreationDate"),
				type: EdmType.Date,
				property: "Qmdat", 
				inputFormat: 'yyyymmdd',
				textAlign: "center"
			});
		/*	aColumns.push({
				label: Utils.geti18n(that, "tblColCreationHour"),
				type: EdmType.time,
				property: "Mzeit",
				inputFormat: "HHmmss",
				textAlign: "center"
			});*/
			aColumns.push({
				label: Utils.geti18n(that, "lblStage"),
				property: "Verfv", 
				type: EdmType.Number,
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblFoundBy"),
				property: "Qmnam", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblDescript"),
				property: "LongText", //Qmtxt
				wrap: true,
				width: 30,
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblAnomType"),
				property: "QtxtCode", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "txtQ"),
				property: "Fetxt", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblCause"),
				property: "Urcod", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblSubsystem"),
				property: "Fecod", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "txtPriority"),
				property: "Priok", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblTranfer"),
				property: "Qmartant", 
				textAlign: "center"
			});
			
			aColumns.push({
				label: Utils.geti18n(that, "lblResolutionDate"),
				property: "ResolutionDate", 
				type: EdmType.Date,
				inputFormat: 'dd/mm/yyyy',
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblResolutionAction") + " / "+ Utils.geti18n(that, "itmNotRes"),
				property: "ResolutionAction", 
				textAlign: "center"
			});
			aColumns.push({
				label: Utils.geti18n(that, "lblComments"),
				wrap: true,
				width: 30,
				property: "ResolutionComment", 
				textAlign: "center"
			});
		
			var mSettings = {
				workbook: {
					columns: aColumns,
					context: {},
				},
				dataSource: excelExport,
				fileName: (Utils.geti18n(that, "titleTPMCardManagement") + ".xlsx")
			};
			var oSpreadsheet = new sap.ui.export.Spreadsheet(mSettings);
			oSpreadsheet.build();
		},
		
		getUsers: function () {
			var fnSuccess = function (data) {
				var aUsers = data.results;

				var oModel = new JSONModel(aUsers);
				oModel.setSizeLimit(aUsers.length);
				oView.setModel(oModel, "Users");
				sap.ui.getCore().setModel(oModel, "Users");
			};

			var fnError = function (data) {
				oBusy.close();
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUser'));
			};

			//Filtro para traernos solo usuarios de la planta parametriza en el usuario que ejecuta la vista
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var aFilter = [(new Filter("PLANT", FilterOperator.EQ, oDataUser.plant))];

			HanaConnections.readTable("/User", fnSuccess, fnError, aFilter, "", "");
		},
		/*NAVEGATION */
		goToCard: function (oEvent) {
			var sViewName = oEvent.getSource().data("viewName");
			var sColor = oEvent.getSource().data("color");
			var sMode = oEvent.getSource().data("mode");
			oRouter.navTo(sViewName, {
				COLOR: sColor, 
				MODE: sMode,
				ID: ' '
			});
		},
		
		onNavToDetail: function (oEvent) {
			var sViewName = oEvent.getSource().data("viewName");
			var sColor = oEvent.getSource().data("color");
			var cardId = oEvent.getSource().getText();
			oRouter.navTo(sViewName, {
				COLOR: sColor, 
				MODE: "Display",
				ID: cardId
			});
		},
		
		goToLaunchPad: function (oEvent) {
			oRouter.navTo("LaunchPad", true);
		},
		onNavBack: function () {
			UserHandler.onNavBack(that);
		},
		
		onLogOut: function () {
			Utils.logOut(that, oRouter);
		},
		
		// nttData ACR - CFES00004094 - INICIO: Funcionalidad para la edición de datos de las YellowCards y nuevas funcionalidades
		
		// Función para hacer trigger a la busqueda de tarjetas amarillas que no estén asignadas
		onChangeCheckBoxAssigned: function (oEvent) {
			this.loadCardList();
		},
		
		// Función para habilitar el modo edición de la columna Asignación
		onEdit_YellowCard: function () {
			that.getView().getModel("YellowCardsConfig").setProperty("/checkYellowCardEditMode", true);
			this.aYellowCardsChanged = [];	// Array donde guardaremos las tarjetas modificadas por los usuarios
		},
		
		// Función para guardar los indices de las tarjetas modificadas
		onChangeSelect_YellowCard: function (oEvent) {
			this.aYellowCardsChanged.push(oEvent.getSource().getParent().getBindingContext("Cards").getPath());
		},
		
		// Función que traduce la prioridad que viene de HANA
		_getPriorityHANA: function (sPriority) {
			return sPriority === "A" ? "1" : sPriority === "B" ? "2" : "3";
		},
		
		// Función para guardar los datos modificados de la columna Asignación
		onSave_YellowCard: function () {
			
			var that = this;
			var oAuxCard = {};
			
			oBusy.open();
			
			var aUpdatedCards = [];
			var oResourceBundle = this.getView().getModel("i18n").getResourceBundle();
			for (var i in this.aYellowCardsChanged) {
				oAuxCard = JSON.parse(JSON.stringify(this.getView().getModel("Cards").getProperty(this.aYellowCardsChanged[i])));	// Deep-Copy del objeto
				delete oAuxCard.__metadata;
				delete oAuxCard.ListaAvisoDatosAnexo;
				delete oAuxCard.ListaAvisoTextoAmpliadoSet;
				delete oAuxCard.FoundBy;
				delete oAuxCard.Colour;
				delete oAuxCard.Colourtxt;
				delete oAuxCard.highlight;
				delete oAuxCard.nCompleteDate;
				delete oAuxCard.TAsignacion;
				if(oResourceBundle.getText("lblForced") === oAuxCard.Urcod){
					oAuxCard.Urcod = "0001";
				} else if(oResourceBundle.getText("lblNatural") === oAuxCard.Urcod){
					oAuxCard.Urcod = "0002";
				}
				oAuxCard.PosicionAvisoSet = { results: [] };
				oAuxCard.PModo = "MO";
				oAuxCard.Priok = this._getPriorityHANA(oAuxCard.Priok);
				aUpdatedCards.push(oAuxCard);
			}
			
			var fnSuccess = function (oData) {
				console.log(oData);
				that.aYellowCardsChanged = [];
				that.getView().getModel("YellowCardsConfig").setProperty("/checkYellowCardEditMode", false);
				// TODO :: Dialogo de exito en la actualización
				that.synchronize();                     
				oBusy.close();
			};
			
			var fnError = function (error, response) {
				console.log(error);
				that.aYellowCardsChanged = [];
				that.getView().getModel("YellowCardsConfig").setProperty("/checkYellowCardEditMode", false);
				// TODO :: Dialogo de error en la actualización
				that.synchronize();
				oBusy.close();
			};
			
			var oPost = {
				Usuario: sap.ui.getCore().getModel("CurrentUser").getProperty("/user"),
				Rol: sap.ui.getCore().getModel("CurrentUser").getProperty("/jobfunction"),
				ReturnSet: [],
				ListaAvisoModSet: aUpdatedCards
			};
			
			var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.create(oModel, "/ListaAvisoModHeaderSet", oPost, fnSuccess, fnError);
		}
		// nttData ACR - CFES00004094 - FIN
	});

});