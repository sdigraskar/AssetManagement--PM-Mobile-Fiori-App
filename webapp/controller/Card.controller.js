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
	var that, oView, oRouter, oBusy, oCloseDialog, oOrderCreation;
	var oCloneEquipModel;
	var aAnomaliesId = [], aDeteriorationId = ["idNaturalDeterioration", "idForcedDeterioration"], aAnomality = [];
	var aMandatoryCreate = ["idOrderClass", "idWorkCenter", "idPlanGroup"];//, "idPlanGroup", "idActClass"
	var aSAPStatus = [{id: "I0068", code: "MEAB", description: "Mensaje abierto" },
		{id: "I0072", code: "MECE", description: "Mensaje cerrado" }];
	var oCardModel;
	var orderAssig;
	
	var oClearCardModel = {
		cardStatSistCod:"",
		cardStatSistTxt:"",
		cardStatSist:"",
		cardStatusCod:"E0013",
		cardStatus: "S",
		cardStatusTxt: "SOLICITADO",
		cardStages: "ko",
		cardPriority: "ko",
		cardQ: false,
		cardTeam: "", 
		Fecod: "", 
		cardFoundBy: "", 
		cardSection: "",
		cardDate: new Date(),
		cardCardNumber: "",
		cardAnomaly: "",
		cardDescription: "",
		cardHistDescription: "",
		cardDeterioration: "",
		cardEstimatedTime: "",
		cardResolutionDate: new Date(),
		cardResolutionAction: "",
		cardResolutionComments: "",
		cardResolutionTransferableToProduction: false,
		cardResolutionDeterioration: "",
		cardAttachedData: [],
		cardForcedDeterioration: false,
		cardNaturalDeterioration: false,
		FlagEdit: true
	};
	
	var oCardStateModel = {
		cardStages: "None",
		cardPriority: "None",
		cardQ: "None",
		cardTeam: "None", 
		cardFoundBy: "None", 
		cardSection: "None",
		cardDate: "None",
		cardCardNumber: "None",
		cardAnomaly: "None",
		cardDescription: "None",
		cardHistDescription: "None",
		cardDeterioration: "None",
		cardEstimatedTime: "None",
		cardResolutionDate: "None",
		cardResolutionAction: "None",
		cardResolutionComments: "None",
		cardResolutionTransferableToProduction: "None",
		cardResolutionDeterioration: "None"
	};
	
	return Controller.extend("CFG.AssetsManagement.controller.Card", {

		/**
		 * Called when a controller is instantiated and its View controls (if available) are already created.
		 * Can be used to modify the View before it is displayed, to bind event handlers and do other one-time initialization.
		 * @memberOf CampoFrio.view.UserManagement
		 */
		formatter: formatter,

		onInit: function () {
			/*Instanciamos VARIABLES GLOBALES del controlador*/
			that = this;
			oView = that.getView();
			oBusy = this.byId("BusyDialog");
			oCloseDialog = this.byId("idCloseDialog");
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			//Routing de la vista
			oRouter.getRoute("Card").attachPatternMatched(this._onObjectMatched, this);
			oOrderCreation = this.byId("OrderCreationDialog");
			//Setamos hora en la app (necesario solo una vez por vista)
			Utils.setClock(that);
		},

		_onObjectMatched: function (oEvent) {
			orderAssig = "";
			oCardModel = null;
			that.setEmptyCardModel();
			that.clearCreationProcess();
			
			var sColor = oEvent.getParameter("arguments").COLOR;
			var sMode = oEvent.getParameter("arguments").MODE;
			var cardId = oEvent.getParameter("arguments").ID;
			that.setVisibleCards(sColor, sMode);
			
			that.loadHeader();
			that.clearViewFields();
			that.getUsers();
			that.getModelAnomlies(sColor);
			
			that.setModelPickList();
			that.setDateMinMax();
			that.showUserEquipent();
			
			// nttData ACR - CFES00004094 - INICIO: Limpiar Select de Asignación
			this.getView().byId("idAssignationType").clearSelection();
			this.getView().byId("idAssignationType").setSelectedKey();
			// nttData ACR - CFES00004094 - FIN
			
			if(cardId && cardId !== " "){
				that.getCardDetail(cardId);
				// that.getHanaCardDetail(cardId);
			}
			oView.byId("infraCheck").setSelected(false);
		},
		
		getHanaCardDetail: function(cardId){
			oBusy.open();
			var fnSuccess = function (data) {
				oBusy.close();
				
				if(data[0] === undefined){
					var modelCard = oView.getModel("Card").getData();
					var objectempty ={
						"ALERT_ID": modelCard.cardCardNumber,
						"DATE":  modelCard.cardDate,
						"FOUND_BY": modelCard.cardFoundBy,
						"STAGES": modelCard.cardStages
					};
					var modelHana = new JSONModel(objectempty);
					oView.setModel(modelHana, "hanaCardModel");
					that.onSetStages();	
					
					
				} else{
					data[0].DATE = new Date(parseInt(data[0].DATE.substring(0,4)),parseInt(data[0].DATE.substring(4, 6)) - 1,  parseInt(data[0].DATE.substring(6)));
					var modelHana = new JSONModel(data[0]);
					oView.setModel(modelHana, "hanaCardModel");
					that.onSetStages();		
				}
					
			};
			var fnError = function (Err) {
				oBusy.close();
				var modelCard = oView.getModel("Card").getData();
					var objectempty ={
						"ALERT_ID": modelCard.cardCardNumber,
						"DATE":  modelCard.cardDate,
						"FOUND_BY": modelCard.cardFoundBy,
						"STAGES": modelCard.cardStages
					};
					var modelHana = new JSONModel(objectempty);
					oView.setModel(modelHana, "hanaCardModel");
				
			};
			HanaConnections.callAjax("/TPMCardsFiles.xsjs?UID=" + cardId, "GET", fnSuccess, fnError);	
		},

		loadHeader: function () {
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleCardTPM"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
		},
		
		/* Screenconfig */
		
		setVisibleCards: function(sColor, sMode){
			var oColor = { selectedColor: sColor };
			var oColorModel = new JSONModel(oColor);
			oView.setModel(oColorModel, "Color");
			
			var oMode = { selectedMode: sMode ,anomalyEnabled: (sMode === "Creation" || sMode === "Edition" ), "modeEquipUT": false};
			var oModeModel = new JSONModel(oMode);
			oView.setModel(oModeModel, "CardMode");
			
			oView.byId("idCard").removeStyleClass("cfg_blueCard");
			oView.byId("idCard").removeStyleClass("cfg_redCard");
			oView.byId("idCard").removeStyleClass("cfg_yellowCard");
			
			if(sColor === "Blue")
				oView.byId("idCard").addStyleClass("cfg_blueCard");
			else if(sColor === "Red")
				oView.byId("idCard").addStyleClass("cfg_redCard");
			else if(sColor === "Yellow")
				oView.byId("idCard").addStyleClass("cfg_yellowCard");
			
			that.setTitle(sColor);
			//that.validateFields();
		},
		
		setDateMinMax: function(){
			var oDate = new Date();
			var oMinDate = new Date(oDate.setDate(oDate.getDate()-15));
			oView.byId("idDate").setMinDate(oMinDate);
			
			oView.byId("idDate").setMaxDate(new Date());
		},
		
		setTitle: function(sColor){
			if(sColor === "Blue")
				oView.byId("idTypeCard").setText(Utils.geti18n(that, "txtOperator"));
			else if(sColor === "Red")
				oView.byId("idTypeCard").setText(Utils.geti18n(that, "txtMaintenance"));
			else if(sColor === "Yellow")
				oView.byId("idTypeCard").setText(Utils.geti18n(that, "txtSecurity"));
		},
		
		/* Data */
		getUsers: function () {
			//FJGS recuperamos modelo guardado en el listado ya que la llamada a Hana es más lenta desde los ordenadores de CFG
			var userModel = sap.ui.getCore().getModel("Users");
			oView.setModel(userModel, "Users");
				if(oView.getModel("CardMode").getProperty("/selectedMode") === "Creation"){
					var oCurrentUser = oView.getModel("CurrentUser").getData();
					var aUsers = userModel.getData();
					var user = aUsers.find(function(u){return u.USERNAME === oView.getModel("CurrentUser").getData().user});
					if (user !== undefined){
						oView.getModel("Card").setProperty("/cardFoundBy", oCurrentUser.user);
						oView.byId("idFoundBy").setSelectedKey(oCurrentUser.user);
					}
					oView.getModel("Card").updateBindings(true);
					
				}
				
				
			return;
			
			//Antigua llamada que ya no se debería utilizar
			/*var fnSuccess = function (data) {
				var aUsers = data.results;

				var oModel = new JSONModel(aUsers);
				
				oModel.setSizeLimit(aUsers.length);
				oView.setModel(oModel, "Users");
				
				var oCurrentUser = oView.getModel("CurrentUser").getData();
				
				if(oView.getModel("CardMode").getProperty("/selectedMode") === "Creation"){
					for(var i in aUsers){
					    if(aUsers[i].USERNAME === oCurrentUser.user){
					    	oView.getModel("Card").setProperty("/cardFoundBy", oCurrentUser.user);
					    	//oView.byId("idFoundByRed").setSelectedKey(oCurrentUser.user);
					    }
					}
				}
				
				oView.getModel("Card").updateBindings(true);
				
				oBusy.close();
				
			};

			var fnError = function (data) {
				oBusy.close();
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUser'));
			};

			//Filtro para traernos solo usuarios de la planta parametriza en el usuario que ejecuta la vista
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var aFilter = [(new Filter("PLANT", FilterOperator.EQ, oDataUser.plant))];

			HanaConnections.readTable("/User", fnSuccess, fnError, aFilter, "", "");
			*/
		},
		
		setModelPickList: function () {
			/* carga de las picklists*/
			/*Utils.checkAndLoadPicklists([{            
				code: "RCA",
				table: "Picklists"
			}], that);*/
			var oCore = sap.ui.getCore();
			//PickList equipos (Clonado)
			oCloneEquipModel = $.extend(true, {}, oCore.getModel("Equipment"));
			oView.setModel(oCloneEquipModel, "Equipment");
			
			//carga de las picklists
			Utils.checkAndLoadPicklists([{
				code: "Equipment",
				table: "Equipment"
			},{
				code: "Location",
				table: "Location"
			}, {
				code: "CS",
				table: "Picklists"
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
				code: "RCA",
				table: "Picklists"
			}, {
				code: "ASGN",	// nttData ACR - CFES00004094 - Picklist añadida para los tipos de asignación
				table: "Picklists"
			}], that);
			

			/*var RCA = [{key: "", text: ""},
				{key: "OPL", text: "OPL"},
				{key: "LILA", text: "LILA"},
				{key: "MBT", text: "MBT"},
				{key: "SOP", text: "SOP"},
				{key: "HOJA MP", text: "HOJA MP"},
				{key: "Otro", text: "Otro"}];
			RCA = new JSONModel(RCA);
			oView.setModel(RCA,"RCA");*/
			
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
		},
		
		getModelAnomlies: function(sColor){
			var utils = this;
			var oCore = sap.ui.getCore();
			var oDataUser = oCore.getModel("CurrentUser").getData();
			
			var sName = "TF";
			var sTable = "Picklists";
	
			var fnSuccess = function (oData) {
				var oModel = new JSONModel(oData.results);
				oModel.setSizeLimit(oData.results.length);
				oView.setModel(oModel, sName);
				oCore.setModel(oModel, sName);
				that.addAnomaliesForm();
			};
	
			var fnError = function (data) {
				MessageBox.error(utils.geti18n(that, 'msgErrorGetPicklist'));
			};
	
			//Filtros de planta
			var aFilters = [(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant))];
			aFilters.push((new Filter("PICKLIST_TYPE", FilterOperator.EQ, sName)));
			aFilters.push(new Filter("LANGU", FilterOperator.EQ, oDataUser.language));
			if(sColor === "Blue"){
				aFilters.push(new Filter("PARENT_CODE", FilterOperator.EQ, "PM0003"));
			}else if(sColor === "Red"){
				aFilters.push(new Filter("PARENT_CODE", FilterOperator.EQ, "PM0002"));
			}else if(sColor === "Yellow"){
				aFilters.push(new Filter("PARENT_CODE", FilterOperator.EQ, "PM0004"));
			}
			var oFilters = new Filter({ filters: aFilters, and: true });
	
			//Llamada a hanna para recoger los valores
			HanaConnections.readTable("/" + sTable, fnSuccess, fnError, oFilters, "", "");
		},
		swapElement: function (array, indexA, indexB) {
		  var tmp = array[indexA];
		  array[indexA] = array[indexB];
		  array[indexB] = tmp;
		},
		addAnomaliesForm: function () {
			oView.byId("idAmonalyTypeForm").destroyFormContainers();
			aAnomaliesId = [];
			var sColor = oView.getModel("Color").getData().selectedColor;
			
			var aTypeAnomalies = oView.getModel("TF").getData();
		/*	Array.prototype.changeBetweenLocation= function (from, to) {
			  this.splice(to, 0, this.splice(from, 1)[0]);
		};*/
			switch(sColor){
				case "Red":
					for(var i in aTypeAnomalies){
						if(aTypeAnomalies[i].EXT_CODE === "11"){
							that.swapElement(aTypeAnomalies,i,aTypeAnomalies.length-1);
							break;
						}	
					}
					break;
				case "Blue":
					for(var i in aTypeAnomalies){
						if(aTypeAnomalies[i].EXT_CODE === "8"){
							that.swapElement(aTypeAnomalies,i,aTypeAnomalies.length-1);
							break;
						}
					}
					break;
				case "Yellow":
					for(var i in aTypeAnomalies){
						if(aTypeAnomalies[i].EXT_CODE === "7"){
							that.swapElement(aTypeAnomalies,i,aTypeAnomalies.length-1);
							break;
						}	
					}
					break;
			}
			
			var oContainerOne = new sap.ui.layout.form.FormContainer();
			var oContainerTwo = new sap.ui.layout.form.FormContainer();
			
			aAnomality=[];
			for(var i in aTypeAnomalies){
				if(i === "changeBetweenLocation"){
					continue;
				}
				var oCheckBox = new sap.m.CheckBox("idAnomaly" + i,{
					select: function(oEvent){ that.selectAnomalyType(oEvent); },
					valueState: "{CardState>/cardAnomaly}"//,
					//enabled: "{= ${CardMode>/selectedMode} === 'Creation' ||  (${CardMode>/selectedMode} === 'Edition' &amp;&amp; ${Card>/cardStatus} === 'MEAB' )}"
				});
				oCheckBox.addStyleClass("bigAloneCheckBox").addStyleClass("sapUiSmallMarginBottom");
				oCheckBox.bindProperty("enabled",'CardMode>/anomalyEnabled');
				oCheckBox.data("EXT_CODE", aTypeAnomalies[i].EXT_CODE);
				aAnomality.push({EXT_CODE:aTypeAnomalies[i].EXT_CODE, checkbox:oCheckBox});
				
				var oAnomalyCheck = new sap.ui.layout.form.FormElement({
					label: aTypeAnomalies[i].DESCRIPTION,
					fields: oCheckBox
				});
				
				if(i < aTypeAnomalies.length/2){
					oContainerOne.addFormElement(oAnomalyCheck);
				}else{
					oContainerTwo.addFormElement(oAnomalyCheck);
				}
				aAnomaliesId.push("idAnomaly" + i);
			}
			oView.byId("idAmonalyTypeForm").addFormContainer(oContainerOne);
			oView.byId("idAmonalyTypeForm").addFormContainer(oContainerTwo);
			
			//MERY 09/03/2022
			//var oNewCardModel = new JSONModel(oCardModel);
			oView.getModel( "Card").refresh();
			
			if(aAnomality.length >0 && oCardModel != null){
				var checkbox = aAnomality.filter(function(o){return (o.EXT_CODE === oCardModel.cardAnomaly)})[0].checkbox;
				checkbox.setSelected(true);
				checkbox.fireSelect();
			}
		},
		
		//Función de formato de statSisCod
		formatStatus: function(sStatus){
			var status = sStatus.split(";");
			var enabled = false;
			for(var iter in status){
				if(status[iter] === "I0068"){
					enabled = true;
				}
			}
			
			return enabled;
		},
		
		selectAnomalyType: function(oEvent){
			var oSelectedCheck = oEvent.getSource();
			var sCode = oSelectedCheck.data("EXT_CODE");
			
			for(var i in aAnomaliesId){
				if(aAnomaliesId[i] !== oSelectedCheck.getId()){
					sap.ui.getCore().byId(aAnomaliesId[i]).setSelected(false);
				}
			}
			
			if(oSelectedCheck.getSelected()){
				oView.getModel("Card").setProperty("/cardAnomaly", sCode);
			}else{
				oView.getModel("Card").setProperty("/cardAnomaly", "");
			}
			// oView.getModel("Card").updateBindings(true);
			
		},
		
		selectDeterioration: function(oEvent){
			var oSelectedCheck = oEvent.getSource();
			var sCode = oSelectedCheck.data("CODE");
			
			for(var i in aDeteriorationId){
				if(oSelectedCheck.getId().indexOf(aDeteriorationId[i]) === -1){
					oView.byId(aDeteriorationId[i]).setSelected(false);
				}
			}
			if(oSelectedCheck.getSelected()){
				oView.getModel("Card").setProperty("/cardDeterioration", sCode);
			}else{
				oView.getModel("Card").setProperty("/cardDeterioration", "");
			}
			//oView.getModel("Card").updateBindings(true);
			// oView.getModel("Card").refresh(true);
		},
		
		/* Si se selecciona un equipo, poner su UT correspondiente*/
		selectEquipmentsUT: function (oEvent) {
			var sKey = oEvent.getSource().getSelectedKey();
			//var oNewAlert = oView.getModel("NewAlert").getData();
			//oNewAlert.equipmentDesc = oEvent.getParameter("selectedItem").getProperty("text");
			
			var aEquipment = oView.getModel("Equipment").getData();
			var aLocations = oView.getModel("Location").getData();
			for(var i in aEquipment)
				if(aEquipment[i].EQUNR === sKey){
					oView.byId("idLocation").setSelectedKey(aEquipment[i].TPLNR);
				/*	for(var j in aLocations)
						if(aLocations[j].TPLNR === aEquipment[i].TPLNR)
							oNewAlert.locationDesc = aEquipment[i].TPLNR + " - " + aLocations[j].PLTXT;
				*/}
			//that.additionalInfoValidation(oEvent);
		},
		//Función de muestra de los equipos según el usuario
		showUserEquipent: function () {
			//Solo mostraremos en el desplegable de equipos los que coincidan con la ubicacion tecnica seleccionada
			//var oNewAlert = oView.getModel("NewAlert").getData();
			var oComboEquip = this.byId("idEquipment");
			var arrEquipment = [];
			var oCore = sap.ui.getCore();
			var dataEquipments = oCore.getModel("Equipment").getData();
			var dataUser = sap.ui.getCore().getModel("CurrentUser").getData()
			var sKey;
			
			if(dataUser.location){
				var i = 0;
				for (i;i<dataUser.location.length; i++){
					sKey = dataUser.location[i];
					/* seteamos la descripción de la UT seleccionada en el modelo */
					//oNewAlert.locationDesc = oEvent.getParameter("selectedItem").getProperty("text");
				
					oComboEquip.setBusy(true);
					//Recorremos el array de elementos seleccionados e introducimos solo los equipos que correspondan
					try {
						var arrEquipSelec = dataEquipments.filter(element => {
							return element.TPLNR.includes(sKey);
						});
						//Si hay coincidencias agregamos al array de resultados
						arrEquipment.push.apply(arrEquipment, arrEquipSelec);
		
					} catch (oError) {
						//Error al realizar el filtro por ubicaciones: mostramos mensaje
						MessageToast.show(Utils.geti18n(that, 'msgErrorFilterEquipments'));
					}
				}
			}else{
				var arrEquipSelec = dataEquipments.filter(element => {
					return true;
				});
				//Si hay coincidencias agregamos al array de resultados
				arrEquipment.push.apply(arrEquipment, arrEquipSelec);
				//oNewAlert.locationDesc = "";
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
			//this.additionalInfoValidation(oEvent);
		},
		//Función de muestra de los equipos según la sección
		changeLocation: function (oEvent) {
			//Solo mostraremos en el desplegable de equipos los que coincidan con la ubicacion tecnica seleccionada
			//var oNewAlert = oView.getModel("NewAlert").getData();
			var oComboEquip = this.byId("idEquipment");
			var arrEquipment = [];
			var oCore = sap.ui.getCore();
			var dataEquipments = oCore.getModel("Equipment").getData();
			var sKey;
			
			if(oEvent.getParameter("selectedItem")){
				sKey = oEvent.getParameter("selectedItem").getKey();
				/* seteamos la descripción de la UT seleccionada en el modelo */
				//oNewAlert.locationDesc = oEvent.getParameter("selectedItem").getProperty("text");
			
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
				//oNewAlert.locationDesc = "";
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
			//this.additionalInfoValidation(oEvent);
		},
		/**
		 * Funcion para recoger el detalle del aviso desde SAP
		 **/
		getCardDetail: function (sNumID) {
			oBusy.open();
			that.clearCreationProcess();
			//Funcion success de la llamada
			var fnSuccess = function (oData) {
				oBusy.close();
				//Setamos los datos en el modelo de la vista
				var oDatCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
				var user = oDatCurrentUser.user;
				var Qmnam = oData.Qmnam;
				if((oDatCurrentUser.jobfunction === "OP" ) && Qmnam.replace(/\s+/g, ' ').trim() !== user.replace(/\s+/g, ' ').trim()){ // || oDatCurrentUser.jobfunction === "TM" || oDatCurrentUser.jobfunction === "TP"
		        		oData.FlagEdit = false;
					}else{
						oData.FlagEdit = true;
					}
				
				
				var prior;
				switch(oData.Priok){
				case "1":
					prior = "A";
					break;
				case "2":
					prior = "B";
					break;
				case "3":
					prior = "C";
					break;
			}
			var descText = "";
			var cancelComment = "";
			if(oData.AvisosToTextoAmpliado.results[0]){
				
				var closeFlag = false;
				for (var i = 0 ; oData.AvisosToTextoAmpliado.results.length >i ; i++){
				    switch (oData.AvisosToTextoAmpliado.results[i].TextLine){
				        case "----------------------------------------":
				        	if (closeFlag){
				                cancelComment+= "\n";
				            }else{
				                descText+= "\n";
				            }
				            break;
				        case "-------------------X--------------------":
				            closeFlag = true;
				            break;
				        default:
				            if (closeFlag){
				                cancelComment+= "\n"+oData.AvisosToTextoAmpliado.results[i].TextLine;
				            }else{
				                descText+= "\n"+oData.AvisosToTextoAmpliado.results[i].TextLine;
				            }
				    }
				}
				descText = descText.trim();
				cancelComment = cancelComment.trim();
				
			} else{
				if(oData.AvisosToPosicion.results.length > 0){
					for (var i = 0 ; i < oData.AvisosToPosicion.results.length; i++){
					    if(oData.AvisosToPosicion.results[i].Urstx !== ""){
					        descText = oData.AvisosToPosicion.results[i].Urstx;
					    }
					}
				}
			}
			var sStat = oData.StatCodSist;
			var extraCode ="";
			if(oData.StatCodUs.includes("E0016")){
				extraCode = "E0016";
			}else if(oData.StatCodUs.includes("E0015")){
				extraCode = "E0015";
			}
			if (sStat.includes("I0071")){
				var text = sStat.split(";");
				for (var i = 0; i<text.length; i++ ){
					if(text[i] === "I0071"){
						var st04 = oData.StatSistTxt04.split(";");
						var st30 = oData.StatSistTxt30.split(";");
						oData.StatCodUs = text[i];
						//Por alguna razon estos campo viene al reves a veces
						oData.StatUsTxt04 += ";"+st04[i];
						oData.StatUsTxt30 += ";"+st30[i];
					}
				}
			//	oData.StatUsTxt04 = "ORAS";
			//	oData.StatUsTxt30 = oData.StatSistTxt30;
				if(extraCode !== ""){
					oData.StatCodUs = extraCode;
				}
			}
			var Q = false;
			var urcod = "";
			var Fecod = "";
			if(oData.AvisosToPosicion.results[0]){
				if(oData.AvisosToPosicion.results[0].Fetxt.includes("Q")){
					Q = true;
				}
				if(oData.AvisosToPosicion.results[0].Urcod){
					urcod = oData.AvisosToPosicion.results[0].Urcod;
				}
				if(oData.AvisosToPosicion.results[0].Fecod){
					Fecod = oData.AvisosToPosicion.results[0].Fecod;
				}
				
			}
				oCardModel = {
					cardStatSistCod:oData.StatCodSist,
					cardStatSistTxt:oData.StatSistTxt30,
					cardStatSist:oData.StatSistTxt04,
					cardStatusCod: oData.StatCodUs,
					cardStatus: oData.StatUsTxt04,
					cardStatusTxt: oData.StatUsTxt30,
					cardStages: oData.Verfv,
					cardPriority: prior,
					cardAttachedData:oData.AvisosToDatosAnexo.results,
					cardQ: Q,
					cardFoundBy: oData.Qmnam,
					cardTeam: oData.Equnr, 
					cardSection: oData.Tplnr,
					cardDate: new Date(),
					cardCardNumber: oData.Qmnum,
					cardAnomaly: oData.Qmcod,
					cardHistDescription: descText,
					cardDeterioration: urcod,
					Fecod: Fecod,
					cardEstimatedTime: "",
					cardResolutionDate: new Date(),
					cardResolutionAction: "",
					cardResolutionComments: "",
					cardResolutionTransferableToProduction: false,
					cardResolutionDeterioration: "",
					FlagEdit: oData.FlagEdit,
					cancelComment: cancelComment,
					cardAssignation: oData.Zzasignacion	// nttData ACR - CFES00004094 - Añadir nuevo parámetro al modelo de la tarjeta
				};
				
				if(oView.getModel("Users").getData().find(function(o){return o.USERNAME === oData.Qmnam}) == undefined ){
					oView.getModel("Users").getData().push({USERNAME: oData.Qmnam, FIRSTNAME: "", LASTNAME: ""});
					oView.getModel("Users").setSizeLimit(oView.getModel("Users").getData().length);
					oView.getModel("Users").refresh();
				}
				
				if(oData.AvisosToPosicion.results.length > 0){
					for (var i = 0 ; i < oData.AvisosToPosicion.results.length; i++){
					    if(oData.AvisosToPosicion.results[i].Urstx !== ""){
					        oCardModel.Urstx = oData.AvisosToPosicion.results[i].Urstx;
					    }
					}
					
					var aRCA = oView.getModel("RCA").getData();
					var aRCA = oView.getModel("RCA").getData();
						var resolution = aRCA.find(function(o){return o.INT_CODE === oCardModel.Urstx})
						if(resolution != undefined){
							oCardModel.Urstx = resolution.DESCRIPTION;
						}
				}
				if(oData.Qmdat){
					oCardModel.cardDate = formatter.dateTimeSAPToObjectDate(oData.Strmn, oData.Mzeit);
				}
				if(oData.Ausvn){
					oCardModel.Ausvn = formatter.dateTimeSAPToObjectDate(oData.Ausvn, oData.Auztv);
				}
				if(oData.Ausbs){
					oCardModel.Ausbs = formatter.dateTimeSAPToObjectDate(oData.Ausbs, oData.Auztb);
				}
				if(false){
					cancelComment
				}
				orderAssig = oData.Aufnr;				
				// if(oData.Aufnr !== undefined && oData.Aufnr !== null){
				// 	oCardModel.Aufnr = oData.Aufnr;
				// }
				//FJGS marco el tipo de animalía correspondiente
				//MERY 09/03/2022
				if(aAnomality.length >0){
					var checkbox = aAnomality.filter(function(o){return (o.EXT_CODE === oData.Qmcod)})[0].checkbox;
					checkbox.setSelected(true);
					checkbox.fireSelect();
				}
				
				
				if(oData.AvisosToPosicion.results[0] && oData.AvisosToPosicion.results[0].Urcod){
					if(oData.AvisosToPosicion.results[0].Urcod === "0001"){
						oCardModel.cardNaturalDeterioration = false;
						oCardModel.cardForcedDeterioration = true;
					}else if(oData.AvisosToPosicion.results[0].Urcod = "0002"){

						oCardModel.cardNaturalDeterioration = true;
						oCardModel.cardForcedDeterioration = false;
					}
				}
				
				var oNewCardModel = new JSONModel(oCardModel);
				oView.setModel(oNewCardModel, "Card");
				
				
				
				//that.onSetStages();
				
				//FJGS falta marcar el tipo de anomalía en la tarjeta oData.Qmcod
				
				//var oDetailModel = new JSONModel(oDataAlert);
				//oView.setModel(oDetailModel, "Card");
				//oDetailModel.refresh();
				//Construimos los datos del formulario de posiciones
				//that.paintPositions(oDataAlert.AvisosToPosicion.results);
				//Tratamos la tabla de textos
				//that.readTexts(oDataAlert.AvisosToTextoAmpliado.results);
				//Cargamos la picklist de ubicaciones con la ubicacion del aviso
				//that.changeLocation(oDataAlert.Tplnr);
				//Debido a que el component del uploader NO FUNCIONA BIEN REFRESCANDO MODELOS tratamos a parte sus datos
				//that.formModelAttachment(oDataAlert.AvisosToDatosAnexo.results);
				//Clonamos el modelo con los datos de backend
				//oCloneModel = $.extend(true, {}, oDetailModel);
				//Recogemos el Rol del autor del aviso en Hanna (según equipo funcional SAP no puede almacenarlo/devolverlo... ¿?)
				//that.getAuthorRole(oDataAlert);
				//Cargamos las picklist de los desplegables de posiciones
				//that.loadPositionPickList(oDataAlert);
				//NOTA: Caso particular de los tecnicos de mantenimiento, los valores del desplegable del puesto de trabajo 
				//seran solo los del aviso y el del propio puesto de trabajo del usuario
				/*var oCore = sap.ui.getCore();
				var oDataUser = oCore.getModel("CurrentUser").getData();
				if (oDataUser.jobfunction === "TM") {
					//Es tecnico de mantenimiento, cargamos valores para caso particular
					that.loadPickListTM(oDataAlert, oDataUser);
				}
				//Cargamos los valores para el desplegable de grupos de fallo en funcion del tipo de fallo
				that.loadGFAlert(oDataAlert.Qmart, oDataUser);
				//Cagamos los valores del desplegable de Código del Tipo de Fallo en funcion del grupo de fallo
				that.loadTFAlert(oDataAlert.Qmgrp, oDataUser);*/
				that.getHanaCardDetail(oData.Qmnum);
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
			//oModel.oData.AvisoSet.AvisosToTextoAmpliado._list[0]= "/TextoAmpliadoSet(Objectid='Qmur',Linekey='00000001')";
			//SAPConnections.get(oModel, "/AvisoSet('" + sNumID + "')", [{"Objectid":"Qmur","Linekey":"00000001"}], oCallParameters, fnSuccess, fnError);
			SAPConnections.get(oModel, "/AvisoSet('" + sNumID + "')", [], oCallParameters, fnSuccess, fnError);
		},
		
		/* Transform cards */
		
		changeBetweenCardsByColor:function(oEvent){
			if(this._oDialog){
				this.closeConfirmCloseDialog();
			}
			var sColor = oView.getModel("Color").getData().selectedColor;
			if(sColor === 'Blue'){
				that.changeToRedCard();
			}else if(sColor ==='Red'){
				that.changeToBlueCard();
			}
		},
		
		changeToRedCard: function(){
			oView.byId("idTypeCard").setText(Utils.geti18n(that, "txtMaintenance"));
			that.getModelAnomlies("Red");
			that.changeCard("T1", "Red");
			//MERY cambio 
			//that.setVisibleCards("Red", "Creation"); //Edition
			//oView.getModel("Card").setProperty("/cardAnomaly", "");
		},
		
		changeToBlueCard: function(){
			oView.byId("idTypeCard").setText(Utils.geti18n(that, "txtOperator"));
			//that.setVisibleCards("Blue", "Creation");
			//oView.getModel("Card").setProperty("/cardAnomaly", "");
			that.getModelAnomlies("Blue");
			that.changeCard("T3", "Blue");
		},
		
		changeCard: function (sNewType, sColor){
			oBusy.open();
			
			var oCard = oView.getModel("Card").getData();
			var dataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			
			//Formamos el objeto que se envia a SAP para la creacion de un aviso
				var oPost = {
				PModo: "CT",
				PAviso: this.byId("idCardNumber").getValue(),
				PImpr: "",
				PRol: dataUser.jobfunction,
				PAutor: dataUser.user,
				PLangu: dataUser.language,
				Qmart: sNewType,
				Qmnum: this.byId("idCardNumber").getValue(),
				ReturnSet: []
			};
			
			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				
				if(oData.ReturnSet.results[0].Type === "E"){
					MessageBox.error(oData.ReturnSet.results[0].Message, {
								onClose: function (oAction) {
								//	that.clearCreationProcess(true);
									oBusy.close();
									that.onNavBack();
								}.bind(this)
							});
				}else{
					MessageBox.success(oData.ReturnSet.results[0].Message, {
							onClose: function (oAction) {
								//that.clearCreationProcess(true);
								oBusy.close();
							}.bind(this)
						});
						
					that.getCardDetail(oView.getModel("Card").getProperty("/cardCardNumber"));
					//Mery cambio
					that.setVisibleCards(sColor, "Creation"); //Edition
					oView.getModel("Card").setProperty("/cardAnomaly", "");
					
					//FJGS volvemos a pasar la tarejta a modo detalle
					oView.getModel("CardMode").setProperty("/selectedMode" , "Display");
					oView.getModel("CardMode").setProperty("/anomalyEnabled" , false);
					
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
			SAPConnections.create(oModel, "/AvisoSet", oPost, fnSuccess, fnError);
			
		},
		
		/* Save info*/
		validateFields: function(){
			var bValitated = true;
			var oCard = oView.getModel("Card").getData();
			var oCardKeys = Object.keys(oCard);
			var sColor = oView.getModel("Color").getData().selectedColor;
			
			for(var i in oCardKeys){
				if(oCardKeys[i] !== "Fecod" && oCardKeys[i] !== "cancelComment" && oCardKeys[i] !== "cardAssignation" && !oCardKeys[i].includes("cardResolution")  && oCardKeys[i] !== "cardEstimatedTime" && oCardKeys[i] !== "cardHistDescription" && oCardKeys[i].indexOf("StatSist") === -1 && oCardKeys[i] !== "cardCardNumber" && 
				oCardKeys[i].indexOf("Resolution") === -1  && ((oCardKeys[i] !== "cardDeterioration" && sColor==="Yellow") || sColor !=="Yellow") && 
				!(oCardKeys[i] === "cardDescription" && oView.getModel("CardMode").getProperty("/selectedMode") === "Edition")){
					if(oCardKeys[i] === 'cardTeam'){
						if(orderAssig !==""){
							oView.getModel("CardState").setProperty("/" + oCardKeys[i], "None");	
						}else{
							if((oCard[oCardKeys[i]] === "ko" || oCard[oCardKeys[i]] === "" || oCard[oCardKeys[i]] === null) && 
								(oCardKeys[i] === 'cardTeam' && oView.byId("infraCheck").getSelected() === false)){
								oView.getModel("CardState").setProperty("/" + oCardKeys[i], "Error");
								bValitated = false;
							} else{
								oView.getModel("CardState").setProperty("/" + oCardKeys[i], "None");	
							}
							
						}
						
					} else if(oCard[oCardKeys[i]] === "ko" || oCard[oCardKeys[i]] === "" || oCard[oCardKeys[i]] === null){
						oView.getModel("CardState").setProperty("/" + oCardKeys[i], "Error");
						bValitated = false;
					} else{
						oView.getModel("CardState").setProperty("/" + oCardKeys[i], "None");	
					}
					// if(((oCard[oCardKeys[i]] === "ko" || oCard[oCardKeys[i]] === "" || oCard[oCardKeys[i]] === null) && oCardKeys[i] !== 'cardTeam') || 
					// ((oCard[oCardKeys[i]] === "ko" || oCard[oCardKeys[i]] === "" || oCard[oCardKeys[i]] === null) && 
					// (oCardKeys[i] === 'cardTeam' && oView.byId("infraCheck").getSelected() === false))){
					// 	oView.getModel("CardState").setProperty("/" + oCardKeys[i], "Error");
					// 	bValitated = false;
					// }else{
					// 	oView.getModel("CardState").setProperty("/" + oCardKeys[i], "None");
					// }
				}
			}
			
			if( oCard.cardStages === "ko" ){
				oView.byId("idStagesZeroToThree").addStyleClass("cfg_segmentedButtonError");
				oView.byId("idStagesFourToSeven").addStyleClass("cfg_segmentedButtonError");
				bValitated = false;
			}else{
				oView.byId("idStagesZeroToThree").removeStyleClass("cfg_segmentedButtonError");
				oView.byId("idStagesFourToSeven").removeStyleClass("cfg_segmentedButtonError");
			}
			
			if( oCard.cardPriority === "ko" ){
				oView.byId("idPriority").addStyleClass("cfg_segmentedButtonError");
				bValitated = false;
			}else{
				oView.byId("idPriority").removeStyleClass("cfg_segmentedButtonError");
			}
			//oView.getModel("Card").updateBindings(true);
			if(oView.byId("idFoundBy").getSelectedKey() === ""){
				oView.getModel("CardState").setProperty("/cardFoundBy", "Error");
				bValitated = false;
			} else{
				oView.getModel("CardState").setProperty("/cardFoundBy", "None");	
			}
			if(oView.byId("idDate").getValue() === ""){
				oView.getModel("CardState").setProperty("/cardDate", "Error");
				bValitated = false;
			} else{
				oView.getModel("CardState").setProperty("/cardDate", "None");	
			}
			
			if(oView.byId("idAssignationType").getSelectedKey() === "" && sColor==="Yellow" && sap.ui.getCore().getModel("CurrentUser").getData().TPMYellowCard === true){
				//oView.getModel("CardState").setProperty("/cardAssignation", "Error");
				oView.byId("idAssignationType").setValueState("Error");
				bValitated = false;
			} else{
				oView.byId("idAssignationType").setValueState("None");	
			}
			
			return bValitated;
		},
		
		sendNewCard: function(){
			var bValidated = that.validateFields();
			if(bValidated){
				that.setDataAttachment(0);
				// if(oView.getModel("CardMode").getProperty("/selectedMode") == "Edition"){
				// 	that.modifyCard("MO");
				// }else{
				// 	that.saveCard();
				// }
				// oView.getModel("Card").updateBindings(true);	
			}
			
		},
		
		/* Edit info*/
		editCard: function(){
			oView.getModel("CardMode").setProperty("/selectedMode" , "Edition");
			oView.getModel("CardMode").setProperty("/anomalyEnabled" , true);
			var oDataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			if((oDataUser.jobfunction === "SM" || oDataUser.jobfunction === "SP" || oDataUser.jobfunction === "TM" || oView.getModel("Card").getData().cardFoundBy === oDataUser.user) &&  orderAssig === ""){
				oView.getModel("CardMode").setProperty("/modeEquipUT" , true);	
				oView.byId("idEquipment").setEditable(true);
				oView.byId("idLocation").setEditable(true);
			}
			// oView.getModel("Card").updateBindings(true);
			//oView.getModel("Card").refresh(true);
		},
		
		/* Send info*/
		saveCard: function(){
			oBusy.open();
			var resultText = null;
			var typeResultText = true;
			var oCard = oView.getModel("Card").getData();
			var sColor = oView.getModel("Color").getData().selectedColor;
			var dataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var cardType, Qmgrp;
			//Según el color de la tarjeta se asignarán ciertos valores
			if(sColor === "Blue"){
				cardType = "T3";
				Qmgrp = "PM0003";
			}else if(sColor === "Red"){
				cardType = "T1";
				Qmgrp = "PM0002";
			} else if(sColor === "Yellow"){
				cardType = "T2";
				Qmgrp = "PM0004";
			}
			//Se cambia la prioridad para ser enviada
			var prior = this.byId("idPriority").getSelectedKey();
			switch(prior){
				case "A":
					prior = "1";
					break;
				case "B":
					prior = "2";
					break;
				case "C":
					prior = "3";
					break;
			}
			
			
			//Se cambia el formato de fecha para enviar al back
			var fechaInicio = this.byId("idDate").getDateValue();
			//var horas = this.byId("idEstimatedDate").getValue();
			var dateFormat = sap.ui.core.format.DateFormat.getDateInstance({pattern : "YYYYMMdd" });
			var fechaInicioFormatted = dateFormat.format(fechaInicio) + "";
			console.log(fechaInicioFormatted);
			//8 horas dura una jornada laboral
			//var dias = horas/24;
			//var fechaFin = fechaInicio;
			//fechaFin.setDate(fechaFin.getDate() + dias);
			//fechaFin = dateFormat.format(fechaFin) + "";
			//Formamos el objeto que se envia a SAP para la creacion de un aviso
			var oPost = {
				PRol: dataUser.jobfunction,
				PAutor: dataUser.user,//oView.byId("idFoundBy").getSelectedKey()
				PLangu: dataUser.language,
				Qmart: cardType,
				Tplnr: this.byId("idLocation").getSelectedKey(),
				Equnr: this.byId("idEquipment").getSelectedKey(),
				Priok: prior,
				//Qmnam: this.byId("idFoundBy").getSelectedKey(),
				Verfv: oView.getModel("Card").getProperty("/cardStages"),
				//Urtxt: Q,
				//Urgrp: urgrp,
				//Urcod: urcod,
				//StatSistTxt04: "MEAB",
				Qmgrp: Qmgrp,
				Qmcod: oView.getModel("Card").getProperty("/cardAnomaly"),
				Strmn: fechaInicioFormatted,
				Ltrmn: "C",
				//Msaus: "false",
				CrearAvisoToTextoAmpliado: [],
				CrearAvisoToDatosAnexo: [],
				ReturnSet: []
			};
			
			// nttData ACR - CFES00004094 - INICIO: Añadidir logica para mandar el atributo de asignación si la tarjeta creada es Amarilla
			if (this.getView().getModel("Color").getProperty("/selectedColor") === "Yellow") {
				oPost.Zzasignacion = this.byId("idAssignationType").getSelectedKey();	
			}
			// nttData ACR - CFES00004094 - FIN
			
			//FJGS añado la hora de inicio
			//oPost.Ausvn =formatter.dateToDateSAP(new Date()) + "";
			//oPost.Auztv = formatter.timeToTimeSAP(new Date()) + "";

			//Formamos los textos ampliados
			oPost.CrearAvisoToTextoAmpliado = Utils.formLongText(this.byId("idCardDescription").getValue());
			for(var i= oPost.CrearAvisoToTextoAmpliado.length-1; i>-1;i--){
				oPost.CrearAvisoToTextoAmpliado[i].Objectid = "QMEL"
				oPost.CrearAvisoToTextoAmpliado[i].Linekey = ""
				if(oPost.CrearAvisoToTextoAmpliado[i].TextLine === ""){
					oPost.CrearAvisoToTextoAmpliado.splice(i,1);
				}
			}
			//ObjectID: QMUR
			//Linekey: 1
			
			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				var hanaObjToSedn = {
					"alertId": oData.ReturnSet.results[0].MessageV2,
					"stages": oData.Verfv,
					"foundBy": oView.byId("idFoundBy").getSelectedKey(), //oData.PAutor
					"date": fechaInicioFormatted
				};
				
				var fnSuccessHana = function (oData) {
					console.log(oData);
				};

				var fnErrorHana = function (err) {
					console.log(oData);
				};
				
				HanaConnections.callAjax("/TPMCardsFiles.xsjs" , "POST", fnSuccessHana, fnErrorHana, JSON.stringify(hanaObjToSedn));
				
				//FJGS guardo el numero de tarjeta a modelo
				oView.getModel("Card").setProperty("/cardCardNumber",oData.ReturnSet.results[0].MessageV2);
				var sColor = oView.getModel("Color").getData().selectedColor;
				var urgrp = "PM0003";
				var urcod;
				var urstx;
				var fecod = that.byId("idSintCode").getSelectedKey();
				var fegrp = "PM0001";
				if(sColor !=="Blue"){
					fecod = "";
					fegrp = "";
				}
				if(sColor ==="Yellow"){
					urgrp = "";
					urcod = "";
					urstx= ".";
				}else{
					var forzado = that.byId("idForcedDeterioration").getSelected();
					var natural =  that.byId("idNaturalDeterioration").getSelected();
					if (forzado){
						urcod = "0001";
					}else if(natural){
						urcod = "0002";
					}
					urstx= "";
				}
				var oPost = {
					"PAviso": oData.ReturnSet.results[0].MessageV2,
					"PImpr":"",
					"PModo":"CP",
					"PRol":oData.PRol,
					"PAutor": oData.PAutor,
					"PLangu": oData.PLangu,
					"Qmnum": oData.ReturnSet.results[0].MessageV2,
					"Qmart": oData.Qmart,
					//"Qmtxt": oView.getModel("Card").getProperty("/Qmtxt"),
					"Tplnr": oData.Tplnr,
					"Equnr": oData.Equnr,
					//"Qmnam": oView.byId("idFoundBy").getSelectedKey(),
					"Priok": oData.Priok,
					"Qmgrp": oData.Qmgrp,
					"Qmcod": oData.Qmcod,
					"Verfv":oData.Verfv,
					"Strmn":"",
					"Ltrmn":"",
					"AvisosToDatosAnexo":oView.getModel("Card").getData().cardAttachedData,
					"AvisosToPosicion":[],
					"ReturnSet": [],
					"Zzasignacion": oData.Zzasignacion
				};

				//oData.Qmcod = urcod;
				//oData.Qmgrp = urgrp;
				var Q = "";
				if(oView.getModel("Card").getData().cardQ){
					Q = "Q";
				}
				var AvisosToPosicion =[
				     {
				      "NumAviso": oData.ReturnSet.results[0].MessageV2,
				      "Fenum":"0001",
				      "Otgrp":"",
				      "QktextgrObj":"",
				      "Oteil":"",
				      "QtxtCodeObj":"",
				      "Fegrp": fegrp,//"PM0001",
				      "QktextgrPrb":"",
				      "Fecod": fecod,
				      "QtxtCodePrb":"",
				      "Fetxt":Q, //Puede ser Q
				      "Urgrp": urgrp,
				      "Urcod": urcod,
				      "Urstx":urstx
				    }];
				    
				oPost.AvisosToPosicion = AvisosToPosicion;
				
				if (oData.ReturnSet.results[0].Message){
					if(oData.ReturnSet.results[0].Type === "E"){
						typeResultText = false;
					}
					resultText = oData.ReturnSet.results[0].Message;
				}
					var fnSuccessSecond = function (oData) {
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
						
						that.getCardDetail(oView.getModel("Card").getProperty("/cardCardNumber"));
						
						//FJGS volvemos a pasar la tarejta a modo detalle
						oView.getModel("CardMode").setProperty("/selectedMode" , "Display");
						oView.getModel("CardMode").setProperty("/anomalyEnabled" , false);
					
						//almaceno la estapa porque la BAPI no lo hace sin modificar
						oPost.PModo = "MO";
						var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
						SAPConnections.create(oModel, "/AvisoSet", oPost, function(){}, function(){});
						
					}
					
					/*Funcion error de la llamada*/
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
			SAPConnections.create(oModel, "/CrearAvisoSet", oPost, fnSuccess, fnError);
		},
		
		modifyCard: function(sMode, callback){
			oBusy.open();
			var resultText = null;
			var typeResultText = true;
			var oCard = oView.getModel("Card").getData();
			var sColor = oView.getModel("Color").getData().selectedColor;
			var dataUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var cardType, Qmgrp;
			//Según el color de la tarjeta se asignarán ciertos valores
			if(sColor === "Blue"){
				cardType = "T3";
				Qmgrp = "PM0003";
			}else if(sColor === "Red"){
				cardType = "T1";
				Qmgrp = "PM0002";
			} else if(sColor === "Yellow"){
				cardType = "T2";
				Qmgrp = "PM0004";
			}
			//Se cambia la prioridad para ser enviada
			var prior = this.byId("idPriority").getSelectedKey();
			switch(prior){
				case "A":
					prior = "1";
					break;
				case "B":
					prior = "2";
					break;
				case "C":
					prior = "3";
					break;
			}

			//Se cambia el formato de fecha para enviar al back
			var fechaInicio = this.byId("idDate").getDateValue();
			//var horas = this.byId("idEstimatedDate").getValue();
			var dateFormat = sap.ui.core.format.DateFormat.getDateInstance({pattern : "YYYYMMdd" });
			var fechaInicioFormatted = dateFormat.format(fechaInicio) + "";
			console.log(fechaInicioFormatted);
			//var dias = horas/24;
			//var fechaFin = fechaInicio;
			//fechaFin.setDate(fechaFin.getDate() + dias);
			//fechaFin = dateFormat.format(fechaFin) + "";
			//Formamos el objeto que se envia a SAP para la creacion de un aviso
			var oPost = {
				PAviso: this.byId("idCardNumber").getValue(),
				PImpr: "",
				PRol: dataUser.jobfunction,
				PAutor: dataUser.user,
				//PAutor:this.byId("idFoundBy").getSelectedKey(),
				PLangu: dataUser.language,
				Qmart: cardType,
				//Qmtxt: oView.getModel("Card").getProperty("/Qmtxt"),
				Tplnr: this.byId("idLocation").getSelectedKey(),
				Equnr: this.byId("idEquipment").getSelectedKey(),
				Priok: prior,
				Qmnum: this.byId("idCardNumber").getValue(),
				Qmnam: this.byId("idFoundBy").getSelectedKey(),
				Verfv: oView.getModel("Card").getProperty("/cardStages"),
				//Urtxt: Q,
				//Urgrp: urgrp,
				//Urcod: urcod,
				//StatSistTxt04: "MEAB",
				Qmgrp: Qmgrp,
				Qmcod: oView.getModel("Card").getProperty("/cardAnomaly"),
				Strmn: fechaInicioFormatted,
				//Strmn: fechaInicioFormatted,
				Ltrmn: "S",
				//Msaus: "false",
				AvisosToTextoAmpliado: [],
				AvisosToDatosAnexo: oView.getModel("Card").getData().cardAttachedData,
				ReturnSet: [],
				Zzasignacion: oCard.cardAssignation	// nttData ACR - CFES00004094 - Añadir nuevo parámetro al envio de modificación de la tarjeta
			};
			if (sMode === "AN" || sMode === "CL"){
				if(oView.getModel("Card").getData().cardResolutionDate != null){
					oPost.Ausbs = formatter.dateToDateSAP(oView.getModel("Card").getData().cardResolutionDate) + "";
					oPost.Auztb = formatter.timeToTimeSAP(oView.getModel("Card").getData().cardResolutionDate) + "";
					
					oView.getModel("Card").getData().cardResolutionComments;
					
				}
				var sColor = oView.getModel("Color").getData().selectedColor;
				var urgrp = "PM0003";
				var urcod;
				var urstx = oView.getModel("Card").getData().cardResolutionAction || "";
				var fecod = that.byId("idSintCode").getSelectedKey();
				var fegrp = "PM0001";
				if(sColor !=="Blue"){
					fecod = "";
					fegrp = "";
				}
				if(sColor ==="Yellow"){
					urgrp = "";
					urcod = "";
				}else{
					var forzado = that.byId("idForcedDeterioration").getSelected();
					var natural =  that.byId("idNaturalDeterioration").getSelected();
					if (forzado){
						urcod = "0001";
					}else if(natural){
						urcod = "0002";
					}
				}
				
				var Q = "";
				if(oView.getModel("Card").getData().cardQ){
					Q = "Q";
				}
				var AvisosToPosicion =[
				     {
				      "NumAviso": oView.byId("idCardNumber").getValue(),
				      "Fenum":"0001",
				      "Otgrp":"",
				      "QktextgrObj":"",
				      "Oteil":"",
				      "QtxtCodeObj":"",
				      "Fegrp": fegrp,//"PM0001",
				      "QktextgrPrb":"",
				      "Fecod": fecod,
				      "QtxtCodePrb":"",
				      "Fetxt":Q, //Puede ser Q
				      "Urgrp": urgrp,
				      "Urcod": urcod,
				      "Urstx":urstx
				    }];
				
				AvisosToPosicion[0].Urstx =oView.getModel("Card").getData().cardResolutionAction;
				oPost.AvisosToPosicion = AvisosToPosicion;
				AvisosToPosicion[0].Urstx =oView.getModel("Card").getData().cardResolutionAction;
				oPost.PModo = "PO";
				oPost.Ltrmn = "";
			}else if( sMode === "ANMO" || sMode === "ANMOPRE"){
				oPost.PModo = "MO";
			}else if(sMode === "PA"){
				var calcDate = oView.getModel("Card").getData().cardResolutionDate;
				oPost.Ausbs = formatter.dateToDateSAP(calcDate);
				oPost.Auztb = formatter.timeToTimeSAP(calcDate);
				oPost.PModo = sMode;
			}
			else{
				oPost.PModo = sMode;
			}

			//Formamos los textos ampliados
			
			if (sMode === "ANMOPRE"){
				oPost.AvisosToTextoAmpliado = [];
				oPost.AvisosToTextoAmpliado = Utils.formLongText("-------------------X--------------------");
				for(var i= oPost.AvisosToTextoAmpliado.length-1; i>-1;i--){
						//var line = "00000000" + (i+1);
						//line= line.substr(-8);
						oPost.AvisosToTextoAmpliado[i].Objectid = "QMEL"
						oPost.AvisosToTextoAmpliado[i].Linekey = ""
						if(oPost.AvisosToTextoAmpliado[i].TextLine === ""){
							oPost.AvisosToTextoAmpliado.splice(i,1);
						}
					}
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
			}else{
				oPost.AvisosToTextoAmpliado = Utils.formLongText(that.byId("idCardDescription").getValue());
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
				var fechaInicioHana = oView.byId("idDate").getDateValue();
				//var horas = this.byId("idEstimatedDate").getValue();
				var dateFormatHana = sap.ui.core.format.DateFormat.getDateInstance({pattern : "YYYYMMdd" });
				var fechaInicioFormattedHana = dateFormatHana.format(fechaInicioHana) + "";
				var hanaObjToSedn = {
					"alertId": oView.byId("idCardNumber").getValue(),
					"stages": oView.getModel("Card").getProperty("/cardStages"),
					"foundBy": that.byId("idFoundBy").getSelectedKey(),
					"date": fechaInicioFormattedHana
				};
				
				var fnSuccessHana = function (oData) {
					console.log(oData);
				};

				var fnErrorHana = function (err) {
					console.log(oData);
				};
				
				HanaConnections.callAjax("/TPMCardsFiles.xsjs" , "POST", fnSuccessHana, fnErrorHana, JSON.stringify(hanaObjToSedn));
				
				if(callback !== undefined){ //este caso es solo para guardar el comentario, por lo que no continuo
					callback();
					return;
				}
				
				var sColor = oView.getModel("Color").getData().selectedColor;
				var urgrp = "PM0003";
				var urcod;
				var urstx;
				var fecod = that.byId("idSintCode").getSelectedKey();
				var fegrp = "PM0001";
				if(sColor !=="Blue"){
					fecod = "";
					fegrp = "";
				}
				if(sColor ==="Yellow"){
					urgrp = "";
					urcod = "";
					urstx= ".";
				}else{
					var forzado = that.byId("idForcedDeterioration").getSelected();
					var natural =  that.byId("idNaturalDeterioration").getSelected();
					if (forzado){
						urcod = "0001";
					}else if(natural){
						urcod = "0002";
					}
					urstx= "";
				}
				var oPost = {
					"PAviso": oView.byId("idCardNumber").getValue(),
					"PImpr":"",
					"PModo":"PO",
					"PRol":oData.PRol,
					"PAutor": oData.PAutor,
					"PLangu": oData.PLangu,
					"Qmnum": oView.byId("idCardNumber").getValue(),
					"Qmart": oData.Qmart,
					//"Qmtxt": oView.getModel("Card").getProperty("/Qmtxt"),
					"Tplnr": oData.Tplnr,
					"Equnr": oData.Equnr,
					"Qmnam": that.byId("idFoundBy").getSelectedKey(),
					"Priok": oData.Priok,
					Qmgrp: Qmgrp,
					Qmcod: oView.getModel("Card").getProperty("/cardAnomaly"),
					Verfv: oView.getModel("Card").getProperty("/cardStages"),
					"Strmn":oData.Strmn,
					"Ltrmn":oData.Ltrmn,
					"AvisosToDatosAnexo": [],
					"AvisosToPosicion":[],
					"ReturnSet": [],
				};

				//oData.Qmcod = urcod;
				//oData.Qmgrp = urgrp;
				var Q = "";
				if(oView.getModel("Card").getData().cardQ){
					Q = "Q";
				}
				var AvisosToPosicion =[
				     {
				      "NumAviso": oView.byId("idCardNumber").getValue(),
				      "Fenum":"0001",
				      "Otgrp":"",
				      "QktextgrObj":"",
				      "Oteil":"",
				      "QtxtCodeObj":"",
				      "Fegrp": fegrp,//"PM0001",
				      "QktextgrPrb":"",
				      "Fecod": fecod,
				      "QtxtCodePrb":"",
				      "Fetxt":Q, //Puede ser Q
				      "Urgrp": urgrp,
				      "Urcod": urcod,
				      "Urstx": urstx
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
				//	var oCardSendModel = oView.getModel("Card");
				//	oCardSendModel.setData(oData.result);
					/* TO DO: mostrar la tarjeta con todos los campos rellenos y desabilitados*/
					that.getCardDetail(oView.getModel("Card").getProperty("/cardCardNumber"));
					
					//FJGS volvemos a pasar la tarejta a modo detalle
					oView.getModel("CardMode").setProperty("/selectedMode" , "Display");
					oView.getModel("CardMode").setProperty("/anomalyEnabled" , false);
					
						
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
		
		setDataAttachment: function (ind) {
			//Recogemos los datos clonados
			var oDataCard = oView.getModel("Card").getData();
			var boolIndex = true;
			//Recogemos los items 
			var aItems = oView.byId("idUploadCreationAlert").getItems();

			if (ind < aItems.length && aItems.length !== 0 ) {
				boolIndex = false;
				if(!aItems[ind].sId.includes("idUploadCreationAlert")){
				
					//Verificamos si es un fichero subido o uno nuevo
					var sId = aItems[ind].getId();
					if (!sId.includes("Card")) {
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
								Qmnum: oDataCard.Qmnum,
								Tplnr: ""
							};
							var raw = e.target.result;
							var fContentB64 = raw.split("base64,")[1];
							//Insertamos en el objeto los datos del documento para su subida
							oNewAttchment.IAnexo64 = fContentB64;
							oNewAttchment.IFileName = oFileUploader.name;
							var aName = oFileUploader.name.split(".");
							oNewAttchment.IAnxTipo = aName[aName.length - 1];
							oDataCard.cardAttachedData.push(oNewAttchment);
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
					//El fichero ya esta subido no hacemos nada y continuamos con el siguiente elemento
					that.setDataAttachment(ind + 1);
				}
			} 
			if(boolIndex){
					if(oView.getModel("CardMode").getProperty("/selectedMode") == "Edition"){
						that.modifyCard("MO");
					}else{
						that.saveCard();
					}
					oView.getModel("Card").updateBindings(true);	
				
			}
			// else {
			// 	//Se han subido todos los fichero o no se ha subido ninguno continuamos con el guardado
			// 	that.saveAlert("MO");
			// }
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
			return sLongText;
		},
		/* ACTIONS */
		/* Close */
		
		cancelEdition: function(){
			that.getCardDetail(oView.getModel("Card").getProperty("/cardCardNumber"));
			oView.byId("infraCheck").setSelected(false);
			//FJGS volvemos a pasar la tarejta a modo detalle
			oView.getModel("CardMode").setProperty("/selectedMode" , "Display");
			oView.getModel("CardMode").setProperty("/anomalyEnabled" , false);
			oView.getModel("Card").updateBindings(true);
		},
		
		closeCardDialog: function(){
			if(this._oDialog){
				this.closeConfirmCloseDialog();
			}
			oView.getModel("Card").cardResolutionComments = "";
			oView.getModel("Card").cardResolutionDeterioration = "";
			oView.getModel("Card").setProperty("/cardResolutionAction","");
			
			var creationDate = oView.getModel("Card").getData().cardDate;
			var minCloseDate = new Date(creationDate.getTime());
			//minCloseDate.setDate(minCloseDate.getDate()-1);
			oView.byId("idResolutionDate").setMinDate(minCloseDate);
			oCloseDialog.open();
		},
		
		handleCloseCard: function(){
			//var bValidated = that.validateResolutionFields();
			that = this;
			
			// inicio stef
			var aMandatoryCreate = ["idResolutionDate", "idResolutionAction", "idNotResolve", "idCommentCloseDialog"]
			var mandatoryFields = true;
			
			if(that.byId(aMandatoryCreate[0]).getValue() == ""){
				that.byId(aMandatoryCreate[0]).setValueState("Error");
				mandatoryFields = false;
			} else {
				that.byId(aMandatoryCreate[0]).setValueState("None");
			}
			
			if(that.byId(aMandatoryCreate[1]).getSelectedKey() == "" && that.byId(aMandatoryCreate[2]).getSelectedKey() == ""){
				that.byId(aMandatoryCreate[1]).setValueState("Error"); 
				that.byId(aMandatoryCreate[2]).setValueState("Error"); 
				mandatoryFields = false;
			} else {
				that.byId(aMandatoryCreate[1]).setValueState("None");
				that.byId(aMandatoryCreate[2]).setValueState("None"); 
			}
			
			if(that.byId(aMandatoryCreate[3]).getValue() == ""){
				that.byId(aMandatoryCreate[3]).setValueState("Error"); 
				mandatoryFields = false;
			} else {
				that.byId(aMandatoryCreate[3]).setValueState("None");
			}
			
			// fin stef
			var creationCardDate = oView.getModel("Card").getData().cardDate;
			var closeCardDate = oView.getModel("Card").getData().cardResolutionDate;
			closeCardDate.setHours(creationCardDate.getHours());
			closeCardDate.setMinutes(creationCardDate.getMinutes());
			closeCardDate.setSeconds(creationCardDate.getSeconds()+1);
			
			var bValidated = true;
			if(bValidated && mandatoryFields){
				var resAct = oView.getModel("Card").getData().cardResolutionAction.split(";");
				var sMode = resAct[0];
				resAct = resAct[1];
				oView.getModel("Card").setProperty("/cardResolutionAction", resAct);
				
				//FJGS realizo las llamadas de modo secuencial
				var fnThirdCall = function(){
					that.modifyCard(sMode);
				}
				
				var fnSecondCall = function(){
					that.modifyCard("ANMO", fnThirdCall);
				}
				
				var fnFirstCall = function(){
					that.modifyCard("ANMOPRE", fnSecondCall);
				}
				that.modifyCard("PA", fnFirstCall);
				
				//that.modifyCard("ANMO");
				//that.modifyCard(sMode);
				
				this.closeCloseDialog();
			}
		},
		
		validateResolutionFields: function(){
			var bValitated = true;
			var oCard = oView.getModel("Card").getData();
			var oCardKeys = Object.keys(oCard);
			
			for(var i in oCardKeys){
				if(oCardKeys[i].indexOf("Resolution") !== -1){
					if(oCard[oCardKeys[i]] === "ko" || oCard[oCardKeys[i]] === "" || oCard[oCardKeys[i]] === null){
						oView.getModel("CardState").setProperty("/" + oCardKeys[i], "Error");
						bValitated = false;
					}else{
						oView.getModel("CardState").setProperty("/" + oCardKeys[i], "None");
						bValitated = false;
					}
				}
			}
			
			// oView.getModel("Card").updateBindings(true);
			// oView.getModel("Card").refresh(true);
			
			return bValitated;
		},
		
		confirmStartDialog: function(){
			var sMessage = Utils.geti18n(that, "msgStartCard");
			MessageBox["confirm"](sMessage, {
				actions: [MessageBox.Action.YES, MessageBox.Action.NO],
				onClose: function (oAction) {
					if (oAction === MessageBox.Action.YES) {
						that.modifyCard("SI");
					}
				}.bind(that)
			});
		},
		
		closeCloseDialog: function(){
			this.getView().byId("idNotResolve").setEnabled(true);
			this.getView().byId("idResolutionAction").setEnabled(true);
			
			oCloseDialog.close();
		},
		
		cancelCard: function(){
			oView.getModel("Card").cardResolutionComments = "";
			oView.getModel("Card").cardResolutionDeterioration = "";
			oView.getModel("Card").setProperty("/cardResolutionAction","");
			oView.getModel("Card").updateBindings(true);
			oCloseDialog.open();
		},
		
		closeCancelDialog: function(){
			//oCancelDialog.close();
		},
		
		confirmCloseDialog: function(){
			if (!this._oDialog) {
				this._oDialog = sap.ui.xmlfragment("CFG.AssetsManagement.view.fragments.ConfirmCloseCardDialog", this );
				this.getView().addDependent(this._oDialog);
				this._oDialog.open();
			}
		},
		confirmChangeColor:function(){
			if (!this._oDialog) {
				this._oDialog = sap.ui.xmlfragment("CFG.AssetsManagement.view.fragments.ChangeColorValidationDialog", this );
				this.getView().addDependent(this._oDialog);
				this._oDialog.open();
			}
		},
		closeConfirmCloseDialog: function(){
			if(this._oDialog.isOpen()){
				this._oDialog.close();
				this._oDialog = undefined;
			}
		},
		/* Clear */
		clearCreationProcess: function(){
			oView.byId("idStagesZeroToThree").setSelectedKey("ko");
			oView.byId("idStagesFourToSeven").setSelectedKey("ko");
			oView.byId("idPriority").setSelectedKey("ko");
			
			that.setEmptyCardModel();
			that.clearValidation();
			//Aquí borramos el modelo de la creación
		},
		clearViewFields(){
			oView.byId("idEquipment").setSelectedItem(null);
			oView.byId("idFoundBy").setSelectedItem(null);
			oView.byId("idLocation").setSelectedItem(null);
			oView.byId("idDate").setDateValue(new Date());
			oView.byId("idCardNumber").setValue(null);
			//oView.byId("idHistDescription").setValue(null);
			oView.byId("idCardDescription").setValue(null);
			oView.byId("idNaturalDeterioration").setSelected(false);
			oView.byId("idForcedDeterioration").setSelected(false);
			//oView.byId("idEstimatedDate").setValue(null);
			
		},
		setEmptyCardModel: function(){
			var vacio = $.extend(true, {}, oClearCardModel);
			var oNewCardModel = new JSONModel(vacio);
			oView.setModel(oNewCardModel, "Card");
			
			var oNewCardStateModel = new JSONModel(oCardStateModel);
			oView.setModel(oNewCardStateModel, "CardState");
		},
		
		clearValidation: function(){
			var oCard = oView.getModel("Card").getData();
			var oCardKeys = Object.keys(oCard);
			
			for(var i in oCardKeys){
				oView.getModel("CardState").setProperty("/" + oCardKeys[i], "None");
			}
			
			oView.byId("idStagesZeroToThree").removeStyleClass("cfg_segmentedButtonError");
			oView.byId("idStagesFourToSeven").removeStyleClass("cfg_segmentedButtonError");
			oView.byId("idPriority").removeStyleClass("cfg_segmentedButtonError");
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
		},
		
		/*  Dialog close   */
		resolutionActionSelected: function(oEvent){
			var oComboBox
			if(oEvent.getSource().getId().includes("idResolutionAction")){
				oComboBox = this.getView().byId("idNotResolve");
				oView.getModel("Card").setProperty("/cardResolutionAction", "CL;" + oEvent.getSource().getSelectedKey());
			}else if(oEvent.getSource().getId().includes("idNotResolve")){
				oComboBox = this.getView().byId("idResolutionAction");
				oView.getModel("Card").setProperty("/cardResolutionAction", "AN;" + oEvent.getSource().getSelectedKey());
			}
			oComboBox.setEnabled(oEvent.getSource().getSelectedItem().getText() === "");
		},
		
		confirmCreateOrderDialog: function () {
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
			var sType = "T1";
			var oFilterTypeAlert = new sap.ui.model.Filter({
				path: "PARENT_CODE", operator: sap.ui.model.FilterOperator.Contains, value1: sType });
			var allFilter = new sap.ui.model.Filter([oFilterTypeAlert], false);
			that.byId("idOrderClass").getBinding("items").filter(allFilter);
			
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
				// oView.getModel("Card").getData().Gewrk
				let puestoTrabajo = that.byId("idPickListJob").getValue().split(" -- ")[0];
				that.byId("idWorkCenter").setSelectedKey(puestoTrabajo);
			}
		
			oView.getModel("Card").updateBindings(true);	
		},
		
		onSelectionDocument: function (oEvent) {
			//Recogemos los datos de la fila seleccionada
			var oDataRow = oEvent.getParameter("selectedItem").getBindingContext("Card").getObject();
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
		
		onInfraestructure: function(oEvent){
			var selected = oEvent.getParameter("selected");
			var mode = oView.getModel("CardMode").getData();
			if(mode.selectedMode === "Edition"){
				if(mode.modeEquipUT === false){
					oView.byId("idEquipment").setEditable(false);	
				} else if(selected && mode.modeEquipUT === true){
					oView.byId("idEquipment").setEditable(false);
					oView.byId("idEquipment").setSelectedKey("");	
				} else if(!selected && mode.modeEquipUT === true){
					oView.byId("idEquipment").setEditable(true);	
				}	 
			} else{
				if(selected){
					oView.byId("idEquipment").setEditable(false);
					oView.byId("idEquipment").setSelectedKey("");
				} else{
					oView.byId("idEquipment").setEditable(true);
				}	
			}
		
		},
		
		createOrderSAP: function () {
			oBusy.open();
			//Recogemos datos de la orden
			var oDataAlert = oView.getModel("Card").getData();
			//Recogemos datos del usuario logueado
			var oCurrentUser = oView.getModel("CurrentUser").getData();
			//Configuramos objeto admitido por el post
			var oPost = {
				PRol: oCurrentUser.jobfunction,
				PAutor: oCurrentUser.workspace[0],//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace //oCurrentUser.user,
				PLangu: "", //Se usará el sy-langu
				PModo: "AV", //Modo de la funcion
				Qmnum: oView.getModel("Card").getProperty("/cardCardNumber"),
				Gewrk: that.byId("idWorkCenter").getSelectedKey(),
				Tplnr: oView.getModel("Card").getProperty("/cardSection"),
				Equnr: oView.getModel("Card").getProperty("/cardTeam"),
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
					//EXITO AL CREAR
					MessageBox.success(oDataRet.ReturnSet.results[0].Message, {
						onClose: function (oAction) {
							oOrderCreation.close();
							that.onNavBack();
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
		
		onChangeOrderClass: function(oEvent){
		 	var sOrderType = that.byId("idOrderClass").getSelectedKey();
		 	that.loadPickCode(that.byId("idActClass"), "CAC", sOrderType);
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
		//Funciones para gestionar las fases
		onChangeStages:function(oEvent){
			var oFirst = that.byId("idStagesZeroToThree");
			var oSecond = that.byId("idStagesFourToSeven");
			var oCard = oView.getModel("Card");
			
			if (oEvent.getSource() === oFirst){
				oSecond.setSelectedKey("ko");
				oFirst.setSelectedKey(oFirst.getSelectedKey());
				oCard.setProperty("/cardStages", oFirst.getSelectedKey());
			}else if(oEvent.getSource() === oSecond){
				oFirst.setSelectedKey("ko");
				oSecond.setSelectedKey(oSecond.getSelectedKey());
				oCard.setProperty("/cardStages", oSecond.getSelectedKey());
			}
		},
		onSetStages:function(){
			var oFirst = that.byId("idStagesZeroToThree");
			var oSecond = that.byId("idStagesFourToSeven");
			var oCardData = oView.getModel("hanaCardModel").getData();
			var aFirstItems= oFirst.getItems();
			var aSecondItems= oSecond.getItems();
			
			if(oCardData.STAGES === "000" || oCardData.STAGES === "001" || oCardData.STAGES === "002" || oCardData.STAGES === "003"){
				oSecond.setSelectedKey("ko");
				oFirst.setSelectedKey(oCardData.STAGES);
			}else if(oCardData.STAGES === "004" || oCardData.STAGES === "005" || oCardData.STAGES === "006" || oCardData.STAGES === "007"){
				oFirst.setSelectedKey("ko");
				oSecond.setSelectedKey(oCardData.STAGES);
			}
		},
		orasCheck: function(sStatus){
			/*	cardStatSistCod:oData.StatCodSist,
					cardStatSistTxt:oData.StatSistTxt30,
					cardStatSist:oData.StatSistTxt04,
					cardStatusCod: oData.StatCodUs,
					cardStatus: oData.StatUsTxt04,
					cardStatusTxt: oData.StatUsTxt30
					*/
			var textReturned = sStatus;
			var checkOras = oView.getModel("Card").getData().StatCodSist;
			
			if (checkOras !== undefined && checkOras !== ""){
				if(checkOras.includes("I0071"))
					textReturned = oView.getModel("Card").getData().StatSistTxt30
			}
			return textReturned
		}
		
	});
});