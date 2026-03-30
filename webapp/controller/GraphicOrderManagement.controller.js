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
	var aModifiedOrders = [], iOrderSuccesSaving, iOrderErrorSaving, iCountOrderSent;
	var oSelectedAppointment;

	return Controller.extend("CFG.AssetsManagement.controller.GraphicOrderManagement", {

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
			oRouter.getRoute("GraphicOrderManagement").attachPatternMatched(this.onObjectMatched, this);
		},
		
		onObjectMatched: function () {
			that.loadHeader();
			//that.loadHardcodeInfo();
			that.loadInitialData();
			that.setCalendarMode();
			that.setLegend();
			that.setModelPickList();
			Utils.setClock(that);
		},

		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleAppGraphic"));
			//Seteamos nombre en la cabecera a partir del modelo del core con los datos del usuario
			var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			oView.byId("idUserHeader").setText(oDataCurrentUser.name);
		},

		/*  set Graphic's customs */
		setCalendarMode: function(){
			var oModeDrag = {
				"drag": false,
				"appointEdition" : false
			};
			var oModel = new JSONModel(oModeDrag);
			oView.setModel(oModel, "CalendarMode");
			oView.getModel("CalendarMode").refresh();
		},
		
		setLegend: function(){
			var oCalendarLegend = Storage.getCalendarLegend(sap.ui.getCore().getModel("CurrentUser").getData().language);
			var oModel = new JSONModel(oCalendarLegend);
			this.getView().setModel(oModel, "LegendItems");
		},
		
		setModelPickList: function () {
			Utils.checkAndLoadPicklists([{code: "Location", table : "Location" }, {code: "Equipment", table : "Equipment" }, 
				{code: "CO", table : "Picklists" }, {code: "TU", table : "Picklists" }, {code: "Workcenter", table: "Workcenter" }], that);
		},
		
		/**
		 * Funcion para cargar valores iniciales del listado
		 **/
		loadInitialData: function () {
			oBusy.open();
			var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var arrFilterOrder = [];

			//INI MOD FGP 05.10.2020: sustituimos el user id por el workspace	
			// //Filtro nombre usuario
			// arrFilterOrder.push(new Filter("PUsuario", FilterOperator.EQ, oDataCurrentUser.user));
			//Filtro por el puesto de trabajo
			arrFilterOrder.push(new Filter("PUsuario", FilterOperator.EQ, oDataCurrentUser.workspace[0]));
			//FIN MOD FGP 05.10.2020: sustituimos el user id por el workspace

			//Filtro rol
			arrFilterOrder.push(new Filter("PRol", FilterOperator.EQ, oDataCurrentUser.jobfunction));

			//Filtro planta
			arrFilterOrder.push(new Filter("PPlanta", FilterOperator.EQ, oDataCurrentUser.plant));
			
			//Filtro idioma
			//arrFilterOrder.push(new Filter("PIdioma", FilterOperator.EQ, oDataCurrentUser.language));

			//Filtro de configuracion de la llamada a la RFC de SAP
			arrFilterOrder.push(new Filter("PParam", FilterOperator.EQ, 'GG'));

			/**Implmentacion llamada correcta**/
			var fnSuccessOrder = function (oDataRet) {
				//Incidencia INC0273336, si la orden ya se ha cerrado. Utilizo la fecha de cierre.
				for(var i in oDataRet.results){
					var aOrders = oDataRet.results[i].PuestoToOrden.results;
					for(var j in aOrders)
						if(aOrders[j].Geuzi !== '000000'){
							aOrders[j].Gltrp = aOrders[j].Getri;
							aOrders[j].Gluzp = aOrders[j].Geuzi;
							//aModifiedOrders.push(aOrders[j]);
							//Comentamos la linea para que no añada por defecto las ordenes sin geuzi 00000000 a la lista de ordenes modificadas
						}
				}
				
				//Llamamos a Hana para traernos los usuarios y así recoger su turno
				that.getUsers(oDataRet.results);
				console.log("Success on retrieving the orders");
			};

			/**Implementacion de llamada con error**/
			var fnErrorOrder = function (error) {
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
			
			//Configuramos el expand
			var oCallParameters = {
				"$expand": "PuestoToOrden"
			};

			//Lectura de los datos de SAP
			//NOTA: en lugar de realizar el count, aprovechamos la llamada para extraer los datos
			var oModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			SAPConnections.get(oModel, "/PuestoTrabajoSet", arrFilterOrder, oCallParameters, fnSuccessOrder, fnErrorOrder);

		},
		
		getUsers: function (aGraphicData) {
			var fnSuccess = function (data) {
				var aUsers = data.results, aUserDropdown = [];
				var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
				
				for(var i in aGraphicData){
					for(var j in aUsers)
						if(aGraphicData[i].Arbid === aUsers[j].USERNAME)
							aGraphicData[i].workshift = aUsers[j].WORK_SHIFT;
					aUserDropdown.push({EXT_CODE: aGraphicData[i].Arbid, DESCRIPTION: aGraphicData[i].CrKtextOp});	
				}
				
				var oModel = new JSONModel(aUserDropdown);
				oView.byId("idJobFilter").setModel( oModel, "JobFunction");
				var oToday = new Date();
				oToday.setMinutes(0);
				oToday.setSeconds(0);
				if(oDataCurrentUser.workshift === "TM"){
					oToday.setHours(6);
				}else if(oDataCurrentUser.workshift === "TT"){
					oToday.setHours(14);
				}else if(oDataCurrentUser.workshift === "TN"){
					oToday.setHours(22);
				}

				var oGraphicData = { startDate: oToday,
								people: aGraphicData};
				var oModel = new JSONModel(oGraphicData);
				that.getView().setModel(oModel);
				Storage.setGraphOrder(JSON.stringify(oGraphicData));
				//Llamamos a Hana para traernos los trabajos iniciados
				that.getOrderNotif(aGraphicData);
				oBusy.close();
			};

			var fnError = function (data) {
				oBusy.close();
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUser'));
			};

			HanaConnections.readTable("/User", fnSuccess, fnError, null, "", "");
		},
		
		getOrderNotif: function(aGraphicData){
			//Formamos filtros para los usuarios recibidos
			var aFilterUser = [];
			for (var i in aGraphicData){
				aFilterUser.push(new Filter("ARBID", FilterOperator.EQ, aGraphicData[i].Arbid));
			}
			
			/*Funcion success de la llamada*/
			var fnSuccess = function(oData){
				var aNotifOrder = oData.results;
				
				/*//FJGS 22-01-2021 guardo las notificaciones que sean de uno de mis grupos
				var aWorkcenters = sap.ui.getCore().getModel("Workcenter").getData();
				var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
				var myGroups = oDataCurrentUser.workspacegroup;
				if(myGroups.includes(",")){
					myGroups = myGroups.split(",");
				}else{
					myGroups = [myGroups];
				}
				var myWorkcenters = [];
				aWorkcenters.forEach(function(ob){
					for(var i = 0;i<myGroups.length;i++){
						if(ob.GROUP.includes(myGroups[i])){
							myWorkcenters.push(ob.ARBPL);
						}
					}
				});
				var aMyGroupNotif = aNotifOrder.filter(function(ob){
					return myWorkcenters.indexOf(ob.ARBID)!== -1; 
				});
				aMyGroupNotif.forEach(function(ob){
					ob.START_DATE = ob.START_DATE.toLocaleString();
				});
				var oMyGroupNotif = new JSONModel(aMyGroupNotif);
				oView.setModel(oMyGroupNotif,"MyGroupNotif");*/
				
				//Verificamos si alguna de las ordenes del modelo esta en los resultados tiene alguna orden en curso
				var oDataModel = oView.getModel().getData().people;
				for (var i in oDataModel){
					//Antes de verificar las ordenes miramos si el usuario tiene algun trabajo en curso
					var aCurrentJobUser = aNotifOrder.filter(element => {
						return element.ARBID === oDataModel[i].Arbid;
					});
					if (aCurrentJobUser.length >0){	
						for (var j in oDataModel[i].PuestoToOrden.results){
							//Verificamos que orden del usuario es la que tiene el trabajo iniciado
							var aOpenOrder = aCurrentJobUser.filter(element =>{
								return element.AUFNR === oDataModel[i].PuestoToOrden.results[j].Aufnr;
							})
							if (aOpenOrder.length > 0){
								//El usuario tiene esta orden con trabajo iniciado, agregamos atributo al modelo
								oDataModel[i].PuestoToOrden.results[j]["OpenOrder"] = true;
								oView.getModel().refresh();
								break;
							}
						}//for(j)
					}//if
				}//for(i)
				Storage.setGraphOrder(JSON.stringify(oView.getModel().getData()));
			};
			
			/*Funcion error de la llamda*/
			var fnError = function(oError){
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
			HanaConnections.readTable("/OrderNotification", fnSuccess, fnError, aFilterUser, "", "");
			that.getAllOrderNotif();			
		},
		
		//FJGS get all orders
		getAllOrderNotif: function(){
			//Formamos filtros para los usuarios recibidos
			var aFilterUser = [];
			/*Funcion success de la llamada*/
			var fnSuccess = function(oData){
				var aNotifOrder = oData.results;
				
				//FJGS 22-01-2021 guardo las notificaciones que sean de uno de mis grupos
				var aWorkcenters = sap.ui.getCore().getModel("Workcenter").getData();
				var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
				var myGroups = oDataCurrentUser.workspacegroup;
				if(myGroups.includes(",")){
					myGroups = myGroups.split(",");
				}else{
					myGroups = [myGroups];
				}
				var myWorkcenters = [];
				aWorkcenters.forEach(function(ob){
					for(var i = 0;i<myGroups.length;i++){
						if(ob.GROUP.includes(myGroups[i])){
							myWorkcenters.push(ob.ARBPL);
						}
					}
				});
				var aMyGroupNotif = aNotifOrder.filter(function(ob){
					return myWorkcenters.indexOf(ob.ARBID)!== -1; 
				});
				aMyGroupNotif.forEach(function(ob){
					ob.START_DATE = ob.START_DATE.toLocaleString();
				});
				var oMyGroupNotif = new JSONModel(aMyGroupNotif);
				oView.setModel(oMyGroupNotif,"MyGroupNotif");
				
				var oDataModel = oView.getModel().getData().people;
				for (var i in oDataModel){
					//miramos si el usuario tiene algun trabajo en curso
					var aCurrentJobUser = aMyGroupNotif.filter(element => { return element.ARBID === oDataModel[i].Arbid;	});
					if (aCurrentJobUser.length >0){	
						for (var j in oDataModel[i].PuestoToOrden.results){
							//Verificamos que orden del usuario es la que tiene el trabajo iniciado
							var aOpenOrder = aCurrentJobUser.filter(element =>{ return element.AUFNR === oDataModel[i].PuestoToOrden.results[j].Aufnr;})
							if (aOpenOrder.length > 0){
								//El usuario tiene esta orden con trabajo iniciado, agregamos atributo al modelo
								oDataModel[i].PuestoToOrden.results[j]["OpenOrder"] = true;
								oView.getModel().refresh();
							}
						}
					}
				}
			};
			
			/*Funcion error de la llamda*/
			var fnError = function(error){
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
			HanaConnections.readTable("/OrderNotification", fnSuccess, fnError, aFilterUser, "", "");
						
		},
		
		/*** EDITION OF ORDERS ENABLED/DISABLED **/
		
		handleEditAppointment: function(){
			oView.getModel("CalendarMode").getData()["appointEdition"] = true;
			oView.getModel("CalendarMode").refresh();
			
			that.refreshDetail();
		},
		
		handleCancelAppointment: function(){
			var sAppointmentPath = oSelectedAppointment.getBindingContext() ? oSelectedAppointment.getBindingContext().getPath() : oSelectedAppointment.oBindingContexts.undefined.sPath;
			var oAppointmentData = oView.getModel().getObject(sAppointmentPath);
			
			that._setDetailsDialogContent(oAppointmentData);
		},
		
		handleCloseAppointment: function(oEvent){
			that._oDetailsPopover.close();
		},
		
		handleEdition: function(){
			oView.getModel("CalendarMode").getData()["drag"] = true;
			oView.getModel("CalendarMode").getData()["appointEdition"] = true;
			oView.getModel("CalendarMode").refresh();
			
			that.refreshDetail();
		},
		
		saveGlobalEdition: function(){
			oView.getModel("CalendarMode").getData()["drag"] = false;
			oView.getModel("CalendarMode").getData()["appointEdition"] = false;
			oView.getModel("CalendarMode").refresh();
			
			iOrderSuccesSaving = 0;
			iOrderErrorSaving = 0;
			iCountOrderSent = 0;
			that.saveOrder(aModifiedOrders[iCountOrderSent]);
			
			that.refreshDetail();
		},
		
		saveOrder: function (oModifiedOrder) {
			oBusy.open();
			if (oModifiedOrder) {
				oModifiedOrder.ReturnSet = [];
				oModifiedOrder.POrden = oModifiedOrder.Aufnr;
				
				// if(oModifiedOrder.PModo === "FE" || oModifiedOrder.PModo === "AS"){ //modificación de fechas o responsable de la operación
					// delete oModifiedOrder.Vaplz;
					// delete oModifiedOrder.Tplnr;
					// delete oModifiedOrder.Ingpr;
					// delete oModifiedOrder.Ilart;
					// delete oModifiedOrder.OrdenToTextoAmpliado;
				// }
				if(oModifiedOrder.PModo === "FE"){ //modificación de fechas
					delete oModifiedOrder.OrdenToOperacion ;
				}
				delete oModifiedOrder.Arbid;
				delete oModifiedOrder.Vornr;
				delete aModifiedOrders[iCountOrderSent].__metadata;
				delete aModifiedOrders[iCountOrderSent].Auart;
				delete aModifiedOrders[iCountOrderSent].CrKtextOp;
				delete aModifiedOrders[iCountOrderSent].Eqktx;
				delete aModifiedOrders[iCountOrderSent].Equnr;
				delete aModifiedOrders[iCountOrderSent].Ktext;
				delete aModifiedOrders[iCountOrderSent].Msaus;
				delete aModifiedOrders[iCountOrderSent].Pltxt;
				delete aModifiedOrders[iCountOrderSent].StatSistTxt04;
				delete aModifiedOrders[iCountOrderSent].StatUsTxt30;
				delete aModifiedOrders[iCountOrderSent].Tplnr;
				delete aModifiedOrders[iCountOrderSent].Txt;
				//Caso especial de atributo para ordenes con trabajos iniciados
				if (aModifiedOrders[iCountOrderSent].OpenOrder)	
					delete aModifiedOrders[iCountOrderSent].OpenOrder;
			}
			//Array vacio en Entidad de retorno para recoger los mensajes de SAP
			
				
			
			/*Funcion success de la llamada*/
			var fnSuccess = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
				if (oData.ReturnSet.results[0].Type === "S") {
					iOrderSuccesSaving ++;
					iCountOrderSent ++;
					if(iCountOrderSent < aModifiedOrders.length){
						that.saveOrder(aModifiedOrders[iCountOrderSent]);
					}else{
						if(iOrderErrorSaving === 0){
							MessageBox.success(Utils.geti18n(that, "msgSuccessChangesSend"));
						}else{
							MessageBox.show(Utils.geti18n(that, "numberSuccess") + iOrderSuccesSaving + Utils.geti18n(that, "numberErrors") + iOrderErrorSaving);
						}
						aModifiedOrders = [];
						oBusy.close();
						that.loadInitialData();
					}
				} else {
					//oBusy.close();
					//ERROR AL MODIFICAR
					iOrderErrorSaving ++;
					if(iCountOrderSent < aModifiedOrders.length && iOrderErrorSaving < 2){
						that.saveOrder(aModifiedOrders[iCountOrderSent]);
					}else{
						MessageBox.show(oData.ReturnSet.results[0].Message, {
							icon: MessageBox.Icon.ERROR,
						});
						//MessageBox.show(Utils.geti18n(that, "numberSuccess") + iOrderSuccesSaving + Utils.geti18n(that, "numberErrors") + iOrderErrorSaving);
						aModifiedOrders = [];
						oBusy.close();
						that.loadInitialData();
					}
				}
			};

			/*Funcion error de la llamada*/
			var fnError = function (error, response) {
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
            
            if (oModifiedOrder){
            	//Realizamos post a SAP
				var oModel = that.getOwnerComponent().getModel("SAP_Assets_Management");
				SAPConnections.create(oModel, "/OrdenSet", oModifiedOrder, fnSuccess, fnError);
            }else{
            	oBusy.close();
            }
			
		},
		
		cancelGlobalEdition: function(){
			oView.getModel("CalendarMode").getData()["drag"] = false;
			oView.getModel("CalendarMode").getData()["appointEdition"] = false;
			oView.getModel("CalendarMode").refresh();
			
			aModifiedOrders = [];
			
			var aGraphOrders = JSON.parse(Storage.getGraphOrder());
			var aPeople = aGraphOrders.people;
			var oModel = new JSONModel({people: aPeople});
			oView.setModel(oModel);
			oView.getModel().refresh();
		},
		
		refreshDetail: function(){
			if(that._oDetailsPopover){
				var oModeModel = oView.getModel("CalendarMode");
				//Lo asignamos al popover
				that._oDetailsPopover.setModel(oModeModel, "CalendarMode");
				//refrescamos el model
				that._oDetailsPopover.getModel("CalendarMode").refresh();
			}
		},
		
		/*** MODIFICACION DE APPOINTMENTS ***/
		
		_handleSingleAppointment: function (oAppointment) {
			
			if (oAppointment === undefined) {
				return;
			}else{
				oSelectedAppointment = oAppointment;
			}

			if (!oAppointment.getSelected()) {
				that._oDetailsPopover.close();
				return;
			}

			if (!that._oDetailsPopover) {
				that._oDetailsPopover = that.byId("detailsPopover");
			}
			
			var sAppointmentPath = oAppointment.getBindingContext() ? oAppointment.getBindingContext().getPath() : oAppointment.oBindingContexts.undefined.sPath;
			var oAppointmentData = oView.getModel().getObject(sAppointmentPath);
			
			that._getOrderDetail(oAppointmentData,function(){
				that._oDetailsPopover.openBy(oAppointment);
			});
		},
		
		_getOrderDetail: function(oAppointmentData, callback){
			var oAppointmentModel = that._oDetailsPopover.getModel("AppointmentDetail");
			
			//solamente se llamará al GET del oData si es la primera vez (no existe modelo de datos) o si los datos del modelo son de un Appointment anterior a este o si no existe el campo Puesto de Trabajo
			if(!oAppointmentModel || (oAppointmentModel && (oAppointmentData.Aufnr !== oAppointmentModel.getProperty("/Aufnr") || (oAppointmentData.Aufnr === oAppointmentModel.getProperty("/Aufnr") && oAppointmentData.Vaplz === undefined)))){ 
				that._getOrderData(oAppointmentData,function(oAppointmentData){
					that._setDetailsDialogContent(oAppointmentData);
					callback();
				});
			} else {
				that._setDetailsDialogContent(oAppointmentData);
				callback();
			}
		},
		
		_getOrderData: function(oAppointmentData,callback){
			var oAssetsModel = this.getOwnerComponent().getModel("SAP_Assets_Management");
			var oCallParameters = { "$expand": "OrdenToOperacion,OrdenToNotificacion,OrdenToTextoAmpliado,OrdenToMaterial,OrdenToTextoAmpliadoNoti" };
			
			oBusy.open();
			SAPConnections.get(oAssetsModel, "/OrdenSet('" + oAppointmentData.Aufnr + "')", [], oCallParameters, function(oData){ //success
				oBusy.close();
				
				// oAppointmentData.Vaplz = oData.Vaplz;
				// oAppointmentData.Ingpr = oData.Ingpr;
				// oAppointmentData.Ilart = oData.Ilart;
				// oAppointmentData.OrdenToTextoAmpliado = oData.OrdenToTextoAmpliado.results;
				oAppointmentData.OrdenToOperacion = oData.OrdenToOperacion.results;
				
				callback(oAppointmentData);
			}, function(error){ //error
				oBusy.close();
				callback();
			});	
		},
		
		_setDetailsDialogContent: function (oAppointmentData) {
			that._oDetailsPopover.setModel(new JSONModel(oAppointmentData), "AppointmentDetail");
			
			//Seteamos las fechas y horas a mano
			oView.byId("idStartDate").setDateValue(formatter.giveObjectDate(oAppointmentData.Gstrp, oAppointmentData.Gsuzp));
			if(formatter.giveObjectDate(oAppointmentData.Gstrp, oAppointmentData.Gsuzp)<new Date())
				oView.byId("idStartDate").setMinDate(formatter.giveObjectDate(oAppointmentData.Gstrp, oAppointmentData.Gsuzp));
			else
				oView.byId("idStartDate").setMinDate(new Date());
			oView.byId("idEndDate").setDateValue(formatter.giveObjectEmptyEndDate(oAppointmentData.Gltrp, oAppointmentData.Gluzp, oAppointmentData.Gstrp, oAppointmentData.Gsuzp));
			oView.byId("idEndDate").setMinDate(new Date());
			
			oView.byId("comboBoxJob").setSelectedKey(oAppointmentData.Arbid);
			
			//Cogemos el modelo de Calendar mode
			var oModeModel = oView.getModel("CalendarMode");
			//Lo asignamos al popover
			that._oDetailsPopover.setModel(oModeModel, "CalendarMode");
			//refrescamos el model
			that._oDetailsPopover.getModel("CalendarMode").refresh();
		},
		
		handleSaveAppointment: function(oEvent){
			var oSelectedOrder = oView.byId("detailsPopover").getModel("AppointmentDetail").getData();
			var aPeople = oView.byId("detailsPopover").getModel().getData().people;
			var oStartDate = oView.byId("idStartDate").getDateValue();
			var oEndDate = oView.byId("idEndDate").getDateValue();
			var sStartDate = that._getStringToObjDate(oStartDate,"yyyyMMdd");
			var sStartHour = that._getStringToObjDate(oStartDate,"hhmmss");
			var sEndDate = that._getStringToObjDate(oEndDate,"yyyyMMdd");
			var sEndHour = that._getStringToObjDate(oEndDate,"hhmmss");
			var bChangeDates = sStartDate !== oSelectedOrder.Gstrp || sStartHour !== oSelectedOrder.Gsuzp || sEndDate !== oSelectedOrder.Gltrp || sEndHour !== oSelectedOrder.Gluzp;
			var sPuestoTrabajo = oView.byId("comboBoxJob").getSelectedKey();
			var bChangePuestoTrabajo = sPuestoTrabajo !== oSelectedOrder.Arbid;
			
			if(bChangeDates || bChangePuestoTrabajo){ //si se modifican las fechas o el puesto de trabajo
				oView.byId("idStartDate").setValueState("Error");
				oView.byId("idEndDate").setValueState("Error");
				oView.byId("idDetailSave").setEnabled(true);
				
				that.validateDates();
			
				if(oView.byId("idStartDate").getValueState() === "None" && oView.byId("idEndDate").getValueState() === "None"){
					for(var i in aPeople){
						var aOrders = aPeople[i].PuestoToOrden.results;
						for(var j in aOrders){
							if(aOrders[j].Aufnr === oSelectedOrder.Aufnr){ //si es la misma orden 
								if(bChangeDates){
									aOrders[j].Gstrp = sStartDate;
									aOrders[j].Gsuzp = sStartHour;
									aOrders[j].Gltrp = sEndDate;
									aOrders[j].Gluzp = sEndHour;
								}
								if(aOrders[j].Vornr === oSelectedOrder.Vornr){ //si es la misma operación -> solamente se modifica una operación de la orden, se supone que los cambios se replicarán al resto de operaciones de la orden
									if(bChangeDates){
										aOrders[j].PModo = "FE";
										aModifiedOrders.push(that._cloneObj(aOrders[j]));
									}
									if(bChangePuestoTrabajo){
										var iOperation = aOrders[j].OrdenToOperacion.findIndex(n => n.Vornr === aOrders[j].Vornr);
										aOrders[j].OrdenToOperacion[iOperation].Arbid = sPuestoTrabajo;
										
										aOrders[j].PModo = "AS";
										aModifiedOrders.push(that._cloneObj(aOrders[j]));
									}
								}
							}
						}
					}
					if(bChangePuestoTrabajo){ //si se ha modificado el puesto de trabajo -> se mueve la casilla de fila
						var iPersonNext = that.getView().getModel().getProperty("/people").findIndex((x) => x.Arbid === sPuestoTrabajo);
						var iPersonActual = that.getView().getModel().getProperty("/people").findIndex((x) => x.Arbid === oSelectedOrder.Arbid);
						var aOperations = that.getView().getModel().getProperty("/people/" + iPersonActual + "/PuestoToOrden/results");
						var iOperation = aOperations.findIndex((x) => x.Aufnr === oSelectedOrder.Aufnr && x.Vornr === oSelectedOrder.Vornr);
						
						oSelectedOrder.Arbid = sPuestoTrabajo;
						if(iPersonNext === -1){ //si no se encuentra esa persona en el calendario, añadir nueva fila
							var sNamePersonNext = sap.ui.getCore().getModel("Workcenter").getData().find(n => n.ARBPL === sPuestoTrabajo).KTEXT;
							var iIdPuestoTrabajo = parseInt(sPuestoTrabajo.replace("IB",""));
							var iPosition = null;
							
							$.each(that.getView().getModel().getProperty("/people"), function (i, n) {
								var iIdOperation = parseInt(n.Arbid.replace("IB",""));
								if(!iPosition && iIdOperation > iIdPuestoTrabajo){
									iPosition = i;
								}
							});
							if(!iPosition){ //si el registro es al final de la lista
								iPosition = that.getView().getModel().getProperty("/people").length;
							}
							that.getView().getModel().getProperty("/people").splice(iPosition, 0, { Arbid: sPuestoTrabajo, CrKtextOp: sNamePersonNext, PuestoToOrden: { results: [ oSelectedOrder ]} });
							// that.getView().getModel().getProperty("/people/" + iPosition + "/PuestoToOrden/results").push(oSelectedOrder);
						} else {
							that.getView().getModel().getProperty("/people/" + iPersonNext + "/PuestoToOrden/results").push(oSelectedOrder);
						}
						aOperations.splice(iOperation, 1);
					}
					this.getView().setModel(new JSONModel({ people: aPeople }));
        			 this.getView().getModel().refresh();
				}
			}
		},
		
		_cloneObj: function(obj) {
			if (null === obj || "object" !== typeof obj) return obj;
			var copy = obj.constructor();
			for (var attr in obj) {
				if (obj.hasOwnProperty(attr)) copy[attr] = obj[attr];
			}
			return copy;
		},
		
		handleAppointmentDrop: function (oEvent) {
			var oAppointment = oEvent.getParameter("appointment");
			var bCopy = oEvent.getParameter("copy");
			var oModel = this.getView().getModel();
			var oCalendarRow = oEvent.getParameter("calendarRow");
			var oAppBindingContext = oAppointment.getBindingContext();
			var oRowBindingContext = oCalendarRow.getBindingContext();
			var aPath = oAppBindingContext.getPath().split("/");
			var iIndex = aPath.pop();
			var sRowAppointmentsPath = aPath.join("/");
			var oOrden = this.getView().getModel().getProperty(oAppBindingContext.sPath);
			var oPersonAssigned = this.getView().getModel().getProperty(oRowBindingContext.sPath);
			
			var oStartDate = oEvent.getParameter("startDate");
			var oEndDate = oEvent.getParameter("endDate");
			var sStartDate = that._getStringToObjDate(oStartDate,"yyyyMMdd");
			var sStartHour = that._getStringToObjDate(oStartDate,"hhmmss");
			var sEndDate = that._getStringToObjDate(oEndDate,"yyyyMMdd");
			var sEndHour = that._getStringToObjDate(oEndDate,"hhmmss");
			var bChangeDates = sStartDate !== oOrden.Gstrp || sStartHour !== oOrden.Gsuzp || sEndDate !== oOrden.Gltrp || sEndHour !== oOrden.Gluzp;
			var bChangeAssignedPerson = oAppointment.getParent() !== oCalendarRow;
			
			if (bCopy) { // "copy" appointment
				MessageToast.show(Utils.geti18n(that, "msgInfoNotDupliOrder"));
				return;
			} else if(oOrden.StatSistTxt04 =="CTEC" || oOrden.StatSistTxt04 =="ENTE" || oOrden.StatSistTxt04 == "TAFS" || oOrden.StatSistTxt04 == "TECO"){
				MessageToast.show(Utils.geti18n(that, "msgInfoNotChangeCloseOrder")); // STEF cambiar mensaje
				return;
			} else if(oOrden.OpenOrder){ //orden con trabajos
				MessageToast.show(Utils.geti18n(that, "msgInfoNotChangeWorkingOrder"));
			} else if(oStartDate < new Date()){
				MessageToast.show(Utils.geti18n(that, "msgInfoNotChangePastOrder"));
			} else { // "move" appointment
				that._getOrderData(oOrden,function(oOrden){
					if(bChangeDates){
						oModel.setProperty("Gstrp", sStartDate, oAppBindingContext);
						oModel.setProperty("Gsuzp", sStartHour, oAppBindingContext);
						oModel.setProperty("Gltrp", sEndDate, oAppBindingContext);
						oModel.setProperty("Gluzp", sEndHour, oAppBindingContext);
						
						//cambiar localmente las otras operaciones
						$.each(that.getView().getModel().getProperty("/people"), function (i, n) {
							$.each(n.PuestoToOrden.results, function (a, m) {
								if(m.Aufnr === oOrden.Aufnr && m.Vornr !== oOrden.Vornr){ //otras operaciones de la misma orden
									m.Gstrp = sStartDate;
									m.Gsuzp = sStartHour;
									m.Gltrp = sEndDate;
									m.Gluzp = sEndHour;
								}
							});
						});
						
						if(bChangeAssignedPerson){ //cambia la fecha y el responsable de la operación (diferente fila)
							var sNumOperation = oModel.getProperty("Vornr", oAppBindingContext);
							var aOperations = oModel.getProperty("OrdenToOperacion", oAppBindingContext);
							var iOperation = aOperations.findIndex(n => n.Vornr === sNumOperation);
							
							oModel.setProperty("OrdenToOperacion/" + iOperation + "/Arbid", oPersonAssigned.Arbid, oAppBindingContext);
							
							MessageToast.show(Utils.geti18n(that, "msgInfoConfirmNewAssigment", [oOrden.Aufnr, oPersonAssigned.Arbid + " - " + oPersonAssigned.CrKtextOp, 
								that._getStringToObjDate(oStartDate,"dd/MM/yyyy"), that._getStringToObjDate(oStartDate,"hh:mm:ss"), that._getStringToObjDate(oEndDate,"dd/MM/yyyy"), that._getStringToObjDate(oEndDate,"hh:mm:ss")]), { duration: 7000 });
						} else { //solamente cambia la fecha (misma fila)
							MessageToast.show(Utils.geti18n(that, "msgInfoConfirmMovOrder", [oAppointment.getTitle(), oCalendarRow.getTitle(), 
								that._getStringToObjDate(oStartDate,"dd/MM/yyyy"), that._getStringToObjDate(oStartDate,"hh:mm:ss"), that._getStringToObjDate(oEndDate,"dd/MM/yyyy"), that._getStringToObjDate(oEndDate,"hh:mm:ss")]), { duration: 7000 });
						}
					} else { //solamente cambia el responsable de la operación (diferente fila)
						var sNumOperation = oModel.getProperty("Vornr", oAppBindingContext);
						var aOperations = oModel.getProperty("OrdenToOperacion", oAppBindingContext);
						var iOperation = aOperations.findIndex(n => n.Vornr === sNumOperation);
						
						oModel.setProperty("OrdenToOperacion/" + iOperation + "/Arbid", oPersonAssigned.Arbid, oAppBindingContext);
						
						MessageToast.show(Utils.geti18n(that, "msgInfoConfirmNewAssigment", [oOrden.Aufnr, oPersonAssigned.Arbid + " - " + oPersonAssigned.CrKtextOp, 
							that._getStringToObjDate(oStartDate,"dd/MM/yyyy"), that._getStringToObjDate(oStartDate,"hh:mm:ss"), that._getStringToObjDate(oEndDate,"dd/MM/yyyy"), that._getStringToObjDate(oEndDate,"hh:mm:ss")]), { duration: 7000 });
					}
					
					if(bChangeDates){
						oModel.setProperty("PModo", "FE", oAppBindingContext);
						aModifiedOrders.push(that._cloneObj(oOrden));
					}
					if(bChangeAssignedPerson){
						oModel.setProperty("PModo", "AS", oAppBindingContext);
						aModifiedOrders.push(that._cloneObj(oOrden));
						
						oRowBindingContext.getObject().PuestoToOrden.results.push(oOrden); //se mueve de fila el appointment
						oModel.getProperty(sRowAppointmentsPath).splice(iIndex, 1);
					}
					
					oModel.refresh(true);
				});
			}
		},
		
		_getStringToObjDate: function (date, format) {
			if (date !== undefined && date !== null) {
				var dd = date.getDate();
				var MM = date.getMonth() + 1;
				var yyyy = date.getFullYear();
		        var hh = date.getHours();
		        var mm = date.getMinutes();
		        var ss = date.getSeconds();
		
				if (dd < 10) dd = "0" + dd;
				if (MM < 10) MM = "0" + MM;
				if (hh < 10) hh = "0" + hh;
				if (mm < 10) mm = "0" + mm;
				if (ss < 10) ss = "0" + ss;
				
				switch (format) {
				case "yyyyMMdd":
					return yyyy.toString() + MM.toString() + dd.toString();
					break;
		        case "hhmmss":
		            return hh.toString() + mm.toString() + ss.toString();
		            break;
		        case "dd/MM/yyyy":
					return dd.toString() + "/" + MM.toString() + "/" + yyyy.toString();
					break;
		        case "hh:mm:ss":
		            return hh.toString() + ":" + mm.toString() + ":" + ss.toString();
		            break;
				}
			}
		},

		_editAppointment: function (oAppointment) {
			var sAppointmentPath = this._appointmentOwnerChange(),
				oModel = this.getView().getModel();

			if (this.sPath !== sAppointmentPath) {
				this._addNewAppointment(this._oNewAppointmentDialog.getModel().getProperty(this.sPath));
				this._removeAppointment(this._oNewAppointmentDialog.getModel().getProperty(this.sPath));
			}
			oModel.setProperty(sAppointmentPath + "/start", oAppointment.start);
			oModel.setProperty(sAppointmentPath + "/end", oAppointment.end);
		},
		
		validateDates: function(oEvent){
			var oStartDate = oView.byId("idStartDate").getDateValue();
			var oEndDate = oView.byId("idEndDate").getDateValue();
			
			if(oEndDate === null || oEndDate === undefined || oEndDate === ""){
				oView.byId("idEndDate").setValueState("Error");
				oView.byId("idEndDate").setValueStateText(Utils.geti18n(that, "mgsWarEndDateEmpty"));
				oView.byId("idDetailSave").setEnabled(false);
			}else if(oEndDate < new Date()){
				oView.byId("idEndDate").setValueState("Error");
				oView.byId("idEndDate").setValueStateText(Utils.geti18n(that, "mgsWarEndDateBeforeToday"));
				oView.byId("idDetailSave").setEnabled(false);
			}else{
				oView.byId("idEndDate").setValueState("None");
				oView.byId("idEndDate").setValueStateText("");
			}
			
			if(oStartDate < new Date()){
				oView.byId("idStartDate").setValueState("Error");
				oView.byId("idStartDate").setValueStateText(Utils.geti18n(that, "mgsWarStartDateBeforeToday"));
				oView.byId("idDetailSave").setEnabled(false);
			}else{
				oView.byId("idStartDate").setValueState("None");
				oView.byId("idStartDate").setValueStateText("");
			}
			
			if(oStartDate>oEndDate && oEndDate !== null && oEndDate !== ""){
				oEndDate.setTime(oStartDate.getTime() + 30*60*1000);
				oView.byId("idEndDate").setDateValue(oEndDate);
			}else if (oStartDate > new Date() && oEndDate > new Date() && oStartDate<oEndDate){
				oView.byId("idStartDate").setValueState("None");
				oView.byId("idStartDate").setValueStateText("");
				oView.byId("idEndDate").setValueState("None");
				oView.byId("idEndDate").setValueStateText("");
				oView.byId("idDetailSave").setEnabled(true);
			}
		},
		
		/**** FILTROS ***/
		filterGlobally: function(oEvent){ //MERY
			var aFilters = [], aAppFilters = [];
			var sId = oEvent.getSource().getId();
			
			// Filtros de appointments
			var oModelOrders = JSON.parse(Storage.getGraphOrder());
			var aPeople = oModelOrders.people;
			var aLocations = oView.byId("idLocationFilter").getSelectedKeys();
			var aEquipments = oView.byId("idEquipmentFilter").getSelectedKeys();
			var aOrderType = oView.byId("idOrderTypeFilter").getSelectedKeys();
			var bState = oView.byId("idStop").getState();
			
			if(aLocations.length > 0 || aEquipments.length > 0 || aOrderType.length > 0 || bState || 
				sId.indexOf("idLocationFilter") !== -1 || sId.indexOf("idEquipmentFilter") !== -1 || 
				sId.indexOf("idOrderTypeFilter") !== -1 || sId.indexOf("idStop") !== -1 ){
			//if(sId.indexOf("idLocationFilter") !== -1 || sId.indexOf("idEquipmentFilter") !== -1 || 
			//	sId.indexOf("idOrderTypeFilter") !== -1 || sId.indexOf("idStop") !== -1 ){
				for(var m in aPeople){
					var aIniAppointments = aPeople[m].PuestoToOrden.results;
					var aAppointments = [];
					for(var n in aIniAppointments){
						var bLocation = false, bEquipment = false, bOrderType = false;
						if(aLocations.length > 0)
							for(var i in aLocations){
								if(aIniAppointments[n].Tplnr === aLocations[i])
									bLocation = true;
							}
						else
							bLocation = true;
						
						if(aEquipments.length > 0)
							for(var j in aEquipments){
								if(aIniAppointments[n].Equnr === aEquipments[j])
									bEquipment = true;
							}
						else
							bEquipment = true;
						
						if(aOrderType.length > 0)
							for(var k in aOrderType){
								if(aIniAppointments[n].Auart === aOrderType[k])
									bOrderType = true;
							}
						else
							bOrderType = true;
						
						var bStop = false;
						if(bState){
							if(aIniAppointments[n].Auart === "PM10")
								bStop = true;
						}else
							bStop = true;
						
						if( bLocation && bEquipment && bOrderType && bStop)
							aAppointments.push(aIniAppointments[n]);
					}
					aPeople[m].PuestoToOrden.results = aAppointments;
				}
				
				var oModel = new JSONModel({people: aPeople, startDate: oView.byId("idPlannCal").getProperty("startDate")});
				oView.setModel(oModel);
				oView.getModel().refresh();
			}
			
			// Filtros de personas
			var aJob = oView.byId("idJobFilter").getSelectedKeys();
			for(var l in aJob)
				aFilters.push(new sap.ui.model.Filter({ path: "Arbid", operator: sap.ui.model.FilterOperator.EQ, value1: aJob[l]}));
			
			if(oView.byId("idShiftWorkFilter").getSelectedKey() !== null && oView.byId("idShiftWorkFilter").getSelectedKey() !== undefined
				&& oView.byId("idShiftWorkFilter").getSelectedKey() !== "")
				aFilters.push(new sap.ui.model.Filter({ path: "workshift", operator: sap.ui.model.FilterOperator.Contains, value1: oView.byId("idShiftWorkFilter").getSelectedKey()}));
			
			
			if(aFilters.length > 0){
				var allFilter = new sap.ui.model.Filter(aFilters, false);
    			oView.byId("idPlannCal").getBinding("rows").filter(allFilter);
			}
			
			if(aFilters.length === 0 && aLocations.length === 0 && aEquipments.length === 0 && aOrderType.length === 0 && bState === false){
				that.clearFilters();
			}
		},
		
		/*filterByStop: function(){
			//that.clearFilters();
			
			// Filtros de appointments
			var oModelOrders = JSON.parse(Storage.getGraphOrder());
			var aPeople = oModelOrders.people;
			for(var m in aPeople){
				var aIniAppointments = aPeople[m].appointments;
				var aAppointments = [];
				for(var n in aIniAppointments){
					var bStop = false;
					if(aIniAppointments[n].orderType === "PM10")
						bStop = true;
					aIniAppointments[n].start = new Date(aIniAppointments[n].start);
					aIniAppointments[n].end = new Date(aIniAppointments[n].end);
					if( bStop )
						aAppointments.push(aIniAppointments[n]);
				}
				aPeople[m].appointments = aAppointments;
			}
			var oModel = new JSONModel({people: aPeople, maxDate: new Date(oModelOrders.maxDate), 
				minDate: new Date(oModelOrders.minDate), startDate: new Date(oModelOrders.startDate)});
				
			oView.setModel(oModel);
			oView.getModel().refresh();
		},*/
		
		clearFilters: function(){
			var oModelOrders = JSON.parse(Storage.getGraphOrder());
			var aPeople = oModelOrders.people;
			/*for(var m in aPeople){
				for(var n in aPeople[m].appointments){
					aPeople[m].appointments[n].start = new Date(aPeople[m].appointments[n].start);
					aPeople[m].appointments[n].end = new Date(aPeople[m].appointments[n].end);
				}
			}*/
			var oModel = new JSONModel({people: aPeople/*, maxDate: new Date(oModelOrders.maxDate), 
				minDate: new Date(oModelOrders.minDate), startDate: new Date(oModelOrders.startDate)*/});
			oView.setModel(oModel);
			oView.getModel().refresh();
			
			oView.byId("idStop").setState(false);          
			
			that.clearInputFilters();
		},
		
		clearInputFilters: function(){
			oView.byId("idLocationFilter").removeAllSelectedItems();
			oView.byId("idEquipmentFilter").removeAllSelectedItems();
			oView.byId("idJobFilter").removeAllSelectedItems();
			oView.byId("idOrderTypeFilter").removeAllSelectedItems();
			oView.byId("idShiftWorkFilter").setSelectedKey("");
		},
		
		
		/****  FUNCIONES A INVESTIGAR ****/
		onExit: function () {
			if (this._oNewAppointmentDialog) {
				this._oNewAppointmentDialog.destroy();
			}
			if (this._oDetailsPopover) {
				this._oDetailsPopover.destroy();
			}
		},

		_aDialogTypes: [{
			title: "Create Appointment",
			type: "create_appointment"
		}, {
			title: "Create Appointment",
			type: "create_appointment_with_context"
		}, {
			title: "Edit Appointment",
			type: "edit_appointment"
		}],

		handleAppointmentSelect: function (oEvent) {
			var oAppointment = oEvent.getParameter("appointment");

			if (oAppointment) {
				this._handleSingleAppointment(oAppointment);
			}
		},

		handleCancelButton: function () {
			this._oDetailsPopover.close();
		},

		_validateDateTimePicker: function (oDateTimePickerStart, oDateTimePickerEnd) {
			var oStartDate = oDateTimePickerStart.getDateValue(),
				oEndDate = oDateTimePickerEnd.getDateValue(),
				sValueStateText = "Start date should be before End date";

			if (oStartDate && oEndDate && oEndDate.getTime() <= oStartDate.getTime()) {
				oDateTimePickerStart.setValueState("Error");
				oDateTimePickerEnd.setValueState("Error");
				oDateTimePickerStart.setValueStateText(sValueStateText);
				oDateTimePickerEnd.setValueStateText(sValueStateText);
			} else {
				oDateTimePickerStart.setValueState("None");
				oDateTimePickerEnd.setValueState("None");
			}
		},

		updateButtonEnabledState: function () {
			var oStartDate = Fragment.byId("dialogFrag", "startDate"),
				oEndDate = Fragment.byId("dialogFrag", "endDate"),
				bEnabled = oStartDate.getValueState() !== "Error" && oStartDate.getValue() !== "" && oEndDate.getValue() !== "" && oEndDate.getValueState() !==
				"Error";

			this._oNewAppointmentDialog.getBeginButton().setEnabled(bEnabled);
		},

		handleCreateChange: function (oEvent) {
			var oDateTimePickerStart = Fragment.byId("dialogFrag", "startDate"),
				oDateTimePickerEnd = Fragment.byId("dialogFrag", "endDate");

			if (oEvent.getParameter("valid")) {
				this._validateDateTimePicker(oDateTimePickerStart, oDateTimePickerEnd);
			} else {
				oEvent.getSource().setValueState("Error");
			}

			this.updateButtonEnabledState();
		},

		handleAppointmentTypeChange: function (oEvent) {
			var sFragName = "dialogFrag",
				oAppointmentType = Fragment.byId(sFragName, "isIntervalAppointment");

			oAppointmentType.setSelected(oEvent.getSource().getSelected());
		},

		handleDialogCancelButton: function () {
			this._oNewAppointmentDialog.close();
		},
		
		handleDialogSaveButton: function () {
			var oStartDate = Fragment.byId("detailsPopover", "idStartDate"),
				oEndDate = Fragment.byId("detailsPopover", "idEndDate"),
				oModel = this.getView().getModel();

			if (oStartDate.getValueState() !== "Error" && oEndDate.getValueState() !== "Error") {
				this._editAppointment({
					start: oStartDate.getDateValue(),
					end: oEndDate.getDateValue()
				}, iPersonId);

				oModel.updateBindings();
			}
		},

		_appointmentOwnerChange: function () {
			var iSpathPersonId = this.sPath[this.sPath.indexOf("/people/") + "/people/".length],
				iSelectedPerson = Fragment.byId("dialogFrag", "selectPerson").getSelectedIndex(),
				sTempPath = this.sPath,
				iLastElementIndex = this._oNewAppointmentDialog.getModel().getProperty("/people/" + iSelectedPerson.toString() + "/appointments/")
				.length.toString();

			if (iSpathPersonId !== iSelectedPerson.toString()) {
				sTempPath = "".concat("/people/", iSelectedPerson.toString(), "/appointments/", iLastElementIndex.toString());
			}

			return sTempPath;
		},

		formatDate: function (oDate) {
			if (oDate) {
				var iHours = oDate.getHours(),
					iMinutes = oDate.getMinutes(),
					iSeconds = oDate.getSeconds();

				if (iHours !== 0 || iMinutes !== 0 || iSeconds !== 0) {
					return DateFormat.getDateTimeInstance({
						style: "medium"
					}).format(oDate);
				} else {
					return DateFormat.getDateInstance({
						style: "medium"
					}).format(oDate);
				}
			}
		},

		//***  DRAG ABD DROP  ****///
		handleAppointmentDragEnter: function (oEvent) {
			if (this.isAppointmentOverlap(oEvent, oEvent.getParameter("calendarRow"))) {
				oEvent.preventDefault();
			}
		},

		isAppointmentOverlap: function (oEvent, oCalendarRow) {
			var oAppointment = oEvent.getParameter("appointment"),
				oStartDate = oEvent.getParameter("startDate"),
				oEndDate = oEvent.getParameter("endDate"),
				bAppointmentOverlapped;

			//if (this.getUserRole() === this.roles.manager) {
				bAppointmentOverlapped = oCalendarRow.getAppointments().some(function (oCurrentAppointment) {
					if (oCurrentAppointment === oAppointment) {
						return;
					}

					var oAppStartTime = oCurrentAppointment.getStartDate().getTime(),
						oAppEndTime = oCurrentAppointment.getEndDate().getTime();

					if (oAppStartTime <= oStartDate.getTime() && oStartDate.getTime() < oAppEndTime) {
						return true;
					}

					if (oAppStartTime < oEndDate.getTime() && oEndDate.getTime() <= oAppEndTime) {
						return true;
					}

					if (oStartDate.getTime() <= oAppStartTime && oAppStartTime < oEndDate.getTime()) {
						return true;
					}
				});
			//}

			return bAppointmentOverlapped;
		},
		
		handleOpenLegend: function(oEvent){
			var oSource = oEvent.getSource();

			if (!this._oLegendPopover) {
				Fragment.load({
					id: "LegendFrag",
					name: "CFG.AssetsManagement.view.graphicFragments.GraphicLegend",
					controller: this
				}).then(function(oPopoverContent){
					this._oLegendPopover = oPopoverContent;
					this.getView().addDependent(this._oLegendPopover);
					this._oLegendPopover.openBy(oSource);
				}.bind(this));
			} else if (this._oLegendPopover.isOpen()) {
				this._oLegendPopover.close();
			} else {
				this._oLegendPopover.openBy(oSource);
			}
		},
		
		showUserNotif: function(evt){
			var oCurrentOrderNotifDialog = this.byId("CurrentOrderNotif");
			oCurrentOrderNotifDialog.open();
		},
		handleCloseDialogButton: function(oEvent){
			var oCurrentOrderNotifDialog = this.byId("CurrentOrderNotif");
			oCurrentOrderNotifDialog.close();
		},
		onNavToDetail: function (oEvent) {
			var iOrderCode = oEvent.getSource().getProperty("text");
			oRouter.navTo("OrderDetail", {
				ORDERID: iOrderCode
			});
		},
		
		/*** NAVEGACION ***/

		onNavBack: function () {
			UserHandler.onNavBack(that);
		},
		
		goToLaunchPad: function (oEvent) {
			oRouter.navTo("LaunchPad", true);
		},
		
		onNavToOrderDetail: function(oEvent){
			var iOrderCode = oEvent.getSource().getProperty("text");
			oRouter.navTo("OrderDetail", { ORDERID: iOrderCode});
		},

		onLogOut: function () {
			//UserHandler.onLogOut(that);
			Utils.logOut(that, oRouter);
		},

		onLanguageIcon: function (evt) {
			UserHandler.onLanguageIcon(that, evt);
		},

		onLanguageChange: function (evt) {
			UserHandler.onLanguageChange(that, evt);
			that._prepareCombobox();
			that.getView().byId("tituloHeader").setText(that.getView().getModel("i18n").getResourceBundle().getText("manageUsersTitle")); //sets header tittle
			that._getMatchCodes();
		}

	});

});