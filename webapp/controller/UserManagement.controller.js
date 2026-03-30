sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/model/Filter",
	"sap/ui/model/FilterOperator",
	"sap/ui/model/json/JSONModel",
	"sap/m/MessageToast",
	"sap/m/MessageBox",
	"../utils/Utils",
	"../utils/UserHandler",
	"../utils/HanaConnections",
	"../utils/Storage",
	"../model/formatter"
], function (Controller, Filter, FilterOperator, JSONModel, MessageToast, MessageBox, Utils, UserHandler, HanaConnections, Storage,
	formatter) {
	"use strict";

	/*INI DECLARACION VARIABLES GLOBALES*/
	var that, oView, oRouter;
	var oBusy;
	var oList;
	var requiredinputs = {
		user: "inputUser",
		firstname: "inputFirstName",
		lastname: "inputLastName",
		//email: "inputEmail",
		language: "inputLanguage",
		jobfunction: "inputJobFunction",
		plant: "inputPlant",
		password: "inputPassword",
		passwordConfirm: "inputPassword2"
			//workspace: "inputJobDefinition"
	};
	var oCloneModel;
	var sMode;

	/*FIN DECLARACION VARIABLES GLOBALES*/

	return Controller.extend("CFG.AssetsManagement.controller.UserManagement", {

		/**
		 * Called when a controller is instantiated and its View controls (if available) are already created.
		 * Can be used to modify the View before it is displayed, to bind event handlers and do other one-time initialization.
		 * @memberOf CampoFrio.view.UserManagement
		 */
		formatter: formatter,

		onInit: function () {
			//Instanciamos variables globales
			that = this;
			oView = that.getView();
			oBusy = this.byId("BusyDialog");
			oRouter = sap.ui.core.UIComponent.getRouterFor(this);

			//Lista de usuarios
			oList = this.byId("userList");
			this._oList = oList;

			//Routing de la vista
			oRouter.getRoute("UserManagement").attachPatternMatched(this._onObjectMatched, this);

			//Página de detalle en blanco al iniciar la app por primera vez
			oView.byId("splitUser").to(that.createId("detailsBlank"));

		},

		/**
		 * Configuracion de la cabecera de la lista
		 **/
		loadHeader: function () {
			oView.byId("backButton").setVisible(true);
			oView.byId("hdrTitle").setText(Utils.geti18n(that, "titleAppUser"));
			oView.setModel(sap.ui.getCore().getModel("CurrentUser"), "CurrentUser");
		},

		/**
		 * Funcion para setear los modelo de las picklist instanciados en el core en los desplegables/campos de la vista
		 **/
		setModelPickList: function () {
			oBusy.open();
			var oCore = sap.ui.getCore();
			var oDataUser = oCore.getModel("CurrentUser").getData();
			//PickList ubicaciones 
			//FGP DEL 23.09.2020:oView.setModel(oCore.getModel("Location"), "Location");
			//PickList de turnos
			oView.setModel(oCore.getModel("TU"), "TU");

			/* carga de las picklists*/
			Utils.checkAndLoadPicklists([{
				code: "ROL",
				table: "Picklists"
			}], that);
			//Objeto para controlar carga de PickList
			var oCheckLoad = {
				workspace: false,
				groups: false,
				articles: false,
				printers: false,
				location: false //ADD FGP 23.09.2020
			};

			/*funcion para verificar la carga de las picklist*/
			var checkLoadPickList = function () {
				if (oCheckLoad.workspace && oCheckLoad.groups && oCheckLoad.printers && oCheckLoad.articles && oCheckLoad.location) //MOD FGP 23.09.2020
					oBusy.close();
			};

			var fnError = function (error) {
				//Error al cargar datos de alguna de las picklist	
				oBusy.close();
				var sDetailMessage = "<strong>" + error.message + "(" + error.statusCode + ") " + error.statusText + "</strong> \n" + error.responseText;
				//Error en la creacion
				MessageBox.show(Utils.geti18n(that, "msgErrorLoadPickUser"), {
					icon: MessageBox.Icon.ERROR,
					title: Utils.geti18n(that, "titErrorLoadPickUser"),
					actions: [MessageBox.Action.CLOSE],
					details: sDetailMessage,
					contentWidth: "20%"
				});
			};

			/*CARGA DE PUESTOS DE TRABAJO*/
			if (oCore.getModel("Workcenter") !== undefined) {
				//Puesto de trabajo ya cargado
				oView.setModel(oCore.getModel("Workcenter"), "Workcenter");
				oCheckLoad.workspace = true;
				checkLoadPickList();
			} else {
				var fnSuccessWorkCenter = function (oData) {
					//Setamos los datos en la vista en el core
					var oModel = new JSONModel(oData.results);
					oModel.setSizeLimit(oData.results.length);
					oView.setModel(oModel, "Workcenter");
					oCore.setModel(oModel, "Workcenter");
					oCheckLoad.workspace = true; //Marcamos flag para indicar que se han cargado los puesto de trabajo
					checkLoadPickList();
				};

				//Filtros para recoger los valores de los puesto de trabajo
				var aFilterWork = [(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant))];
				//Llamada a hanna para recoger los valores
				HanaConnections.readTable("/Workcenter", fnSuccessWorkCenter, fnError, aFilterWork, "", "");
			}

			/*CARGA DE GRUPOS DE COMPRAS*/
			if (oCore.getModel("GCOM") !== undefined) {
				//Puesto de trabajo ya cargado
				oView.setModel(oCore.getModel("GCOM"), "GCOM");
				oCheckLoad.groups = true;
				checkLoadPickList();
			} else {
				var fnSuccessGroup = function (oData) {
					//Setamos los datos en la vista en el core
					var oModel = new JSONModel(oData.results);
					oModel.setSizeLimit(oData.results.length);
					oView.setModel(oModel, "GCOM");
					oCore.setModel(oModel, "GCOM");
					oCheckLoad.groups = true; //Marcamos flag para indicar que se han cargado los puesto de trabajo
					checkLoadPickList();
				};

				//Filtros para recoger los valores de los puesto de trabajo
				//Nota: no se discriminan por planta
				var aFilterGroup = [
					(new Filter("LANGU", FilterOperator.EQ, oDataUser.language)),
					(new Filter("PICKLIST_TYPE", FilterOperator.EQ, "GCOM")),
					(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)) // añadido por ST 13/04/2021
				];
				//Llamada a hanna para recoger los valores
				HanaConnections.readTable("/Picklists", fnSuccessGroup, fnError, aFilterGroup, "", "");
			}

			/*CARGA DE GRUPOS DE ARTICULOS*/
			if (oCore.getModel("GAR") !== undefined) {
				//Puesto de trabajo ya cargado
				oView.setModel(oCore.getModel("GAR"), "GAR");
				oCheckLoad.articles = true;
				checkLoadPickList();
			} else {
				var fnSuccessArticle = function (oData) {
					//Setamos los datos en la vista en el core
					var oModel = new JSONModel(oData.results);
					oModel.setSizeLimit(oData.results.length);
					oView.setModel(oModel, "GAR");
					oCore.setModel(oModel, "GAR");
					oCheckLoad.articles = true; //Marcamos flag para indicar que se han cargado los puesto de trabajo
					checkLoadPickList();
				};

				//Filtros para recoger los valores de los puesto de trabajo
				//Nota: no se discriminan por planta
				var aFilterArticle = [
					(new Filter("LANGU", FilterOperator.EQ, oDataUser.language)),
					(new Filter("PICKLIST_TYPE", FilterOperator.EQ, "GAR")),
					(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)) // añadido por ST 13/04/2021
				];
				//Llamada a hanna para recoger los valores
				HanaConnections.readTable("/Picklists", fnSuccessArticle, fnError, aFilterArticle, "", "");
			}

			/*IMPRESORAS*/
			if (oCore.getModel("PR") !== undefined) {
				//IMPRESORAS ya cargadadas
				oView.setModel(oCore.getModel("PR"), "PR");
				oCheckLoad.printers = true;
				checkLoadPickList();
			} else {
				var fnSuccessPrinter = function (oData) {
					//Setamos los datos en la vista en el core
					var oModel = new JSONModel(oData.results);
					oModel.setSizeLimit(oData.results.length);
					oView.setModel(oModel, "PR");
					oCore.setModel(oModel, "PR");
					oCheckLoad.printers = true; //Marcamos flag para indicar que se han cargado los puesto de trabajo
					checkLoadPickList();
				};

				//Filtros para recoger los valores de los puesto de trabajo
				//Nota: no se discriminan por planta
				var aFilterPrinter = [
					(new Filter("LANGU", FilterOperator.EQ, oDataUser.language)),
					(new Filter("PICKLIST_TYPE", FilterOperator.EQ, "PR")),
					(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)) // añadido por ST 13/04/2021
				];
				//Llamada a hanna para recoger los valores
				HanaConnections.readTable("/Picklists", fnSuccessPrinter, fnError, aFilterPrinter, "", "");
			}

			//INI ADD FGP 23.09.2020: En la gestion de usuarios el desplegable visualiza todas las ubicaciones
			if (oCore.getModel("AllLocation") !== undefined) {
				//IMPRESORAS ya cargadadas
				oView.setModel(oCore.getModel("AllLocation"), "AllLocation");
				oCheckLoad.location = true;
				checkLoadPickList();
			} else {
				var fnSuccessAllLocation= function (oData) {
					//Setamos los datos en la vista en el core
					var oModel = new JSONModel(oData.results);
					oModel.setSizeLimit(oData.results.length);
					oView.setModel(oModel, "AllLocation");
					oCore.setModel(oModel, "AllLocation");
					oCheckLoad.location = true; //Marcamos flag para indicar que se han cargado los puesto de trabajo
					checkLoadPickList();
				};

				//Filtros para recoger los valores de los puesto de trabajo
				//Nota: no se discriminan por planta
				var aFilterLocation = [
					(new Filter("SWERK", FilterOperator.EQ, oDataUser.plant)),
					(new Filter("LANGU", FilterOperator.EQ, oDataUser.language))
				];
				//Llamada a hanna para recoger los valores
				HanaConnections.readTable("/Location", fnSuccessAllLocation, fnError, aFilterLocation, "", "");
			}
			//FIN ADD FGP 23.09.2020:
		},

		/**
		 * Funcion del routing de la vista, se ejecuta cada vez que se navega a la misma
		 **/
		_onObjectMatched: function (oEvent) {
			
			Utils.setClock(that);
			//Configuramos datos de la cabecera de la vista
			that.loadHeader();
			//Se recogen listado de usuarios creados
			that.getUsers();
			//Seteamos modelo de editabilidad de campos
			that.setEditModel();
			//Cargamos los modelos de las picklist de core en la vista
			sap.ui.getCore().setModel(null,"Workcenter");
			//sap.ui.getCore().setModel(null,"Location");
			that.setModelPickList();
			oView.byId("splitUser").to(that.createId("detailsBlank"));
		},

		/**
		 * Funcion asociada al evento para visualizar la contraseña del usuario
		 **/
		showPassword: function (oEvent) {
			if (that.byId("inputPassword").getType() === "Password") {
				that.byId("inputPassword").setType("Text");
				that.byId("inputPassword2").setType("Text");
				window.setTimeout(function () {
					that.byId("inputPassword").setType("Password");
					that.byId("inputPassword2").setType("Password");
				}, 4000);
			} else {
				that.byId("inputPassword").setType("Password");
				that.byId("inputPassword2").setType("Password");
			}
		},

		//**************       CARGA DE DATOS            **********

		/**
		 * Funcion para setear un modelo en "blanco" para la editabilidad de los campos del detalle
		 **/
		setEditModel: function () {
			var oDataEditModel = {
					enableKey: false, //Atributo de editabilidad para los campos clave del usuario 
					enableField: false, //Atributo de editabilidad para campos generales del usuario
					enableDelete: false //Atributo para la visibilidad del boton de borrar
				},
				oEditModel = new JSONModel(oDataEditModel);
			oView.setModel(oEditModel, "EditModel");
		},

		getUsers: function () {
			var fnSuccess = function (data) {
				var aUsers = data.results;

				var oModel = new JSONModel(aUsers);
				oView.setModel(oModel, "Users");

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
		},

		onSelectionChange: function (oEvent) {
			oBusy.open();
			oEvent.getSource().setSelected(true);
			var sSelectedId = isNaN(Number(oEvent.getSource().getTitle().split("(")[1].split(")")[0])) === true ? Number(oEvent.getSource().getTitle().split("(")[2].split(")")[0]) : Number(oEvent.getSource().getTitle().split("(")[1].split(")")[0]);

			//Limpiamos los estados con error de los campos obligatorios
			for (var key in requiredinputs) {
				oView.byId(requiredinputs[key]).setValueState(sap.ui.core.ValueState.None);
			}
			//NOTA: Excepcion del workcenter
			oView.byId("inputJobDefinition").setValueState(sap.ui.core.ValueState.None);

			var fnSuccess = function (data) {
				var oModelUserlDetail = new JSONModel(data[0]);

				//Nota, seteamos en el campo de confirmación de password el que viene de hanna
				data[0]["passwordConfirm"] = data[0].password;

				//Hanna esta preparado para que los siguientes campos puedan tener valores pero se tratan como unico valor a nivel de pantalla:
				oView.byId("inputJobDefinition").setSelectedKey(data[0].workspace[0]);
				oView.byId("inputArticle").setSelectedKey(data[0].articles[0]);
				oView.byId("inputGroup").setSelectedKeys(data[0].group);

				//Configuramos modelo de la vista para hacer el detalle no editable
				that.setModeDetail("ReadOnly");

				//Setamos modelo a la vista con todos los datos del usuario
				oView.setModel(oModelUserlDetail, "UserDetail");
				oView.byId("splitUser").to(that.createId("detailPage"));

				//Configuramos los modelos del multicombobox para que aparezcan los valores seleccionados
				that.setReadOnlyModels();
				oBusy.close();
			};

			var fnError = function (jqXHR, status, error) {
				oBusy.close();
				MessageBox.error(Utils.geti18n(that, 'msgErrorGetHanaUserDetail'));
			};

			HanaConnections.callAjax("/UserDetail.xsjs?userId=" + sSelectedId, "GET", fnSuccess, fnError);
		},

		//**************       TRATO DE DATOS            **********

		/**
		 * Funcion para setear los valores de los multicombos con los datos provinientes de los datos de backend
		 * Al hacer esto y cuando los componentes no son editables, se pueden visualizar los items seleccionados
		 **/
		setReadOnlyModels: function () {
			var oData = oView.getModel("UserDetail").getData();
			//Formamos modelo de ubicaciones
			var aLocation = [];
			for (var i in oData.location) {
				var oItemLoc = {
					TPLNR: oData.location[i],
					PLTXT: oData.locationname[i]
				};
				aLocation.push(oItemLoc);
			}
			var oModelLoc = new JSONModel(aLocation);
			oView.setModel(oModelLoc, "Location");
			oModelLoc.refresh();

			//Formamos modelo de impresoras
			var aPrinter = [];
			for (var i in oData.printer) {
				var oItemPrin = {
					EXT_CODE: oData.printer[i],
					DESCRIPTION: oData.printername[i]
				};
				aPrinter.push(oItemPrin);
			}
			var oModelPrin = new JSONModel(aPrinter);
			oView.setModel(oModelPrin, "PR");
			oModelLoc.refresh();
		},

		/**
		 * Función asociada al botón para la edición de datos de un usuario
		 **/
		handleEditPress: function () {
			//Cambiamos los valores del modelo para la editabilidad
			that.setModeDetail("Edit");
			//Clonamos los datos por jquery por si el usuario cancela
			var oUserDetailModel = oView.getModel("UserDetail");
			oCloneModel = $.extend(true, {}, oUserDetailModel);
			//Seteamos VARIABLE GLOBAL del modo a edicion
			sMode = "Edit";
			//Setamos los modelos de la picklist
			that.setEditModels();
		},

		/**
		 * Seteamos todos los valores de las picklist en los modelos de los multicombos para que 
		 * puedan seleccionar sobre el total
		 **/
		setEditModels: function () {
			var oCore = sap.ui.getCore();
			//Ubicaciones
			oView.setModel(oCore.getModel("Location"), "Location");
			oView.getModel("Location").refresh();
			//Impresoras
			oView.setModel(oCore.getModel("PR"), "PR");
			oView.getModel("PR").refresh();
		},

		/**
		 * Funcion asociada a la cancelacion/creacion de los datos de un usuario
		 **/
		handleCancelPress: function () {
			//Cambiamos los valores del modelo para la editabilidad
			that.setModeDetail("ReadOnly");

			if (oCloneModel !== undefined && sMode === "Edit") {
				//Setamos los datos clonados en el modelo de la vista para descartar cambios (si está disponible)
				oView.setModel(oCloneModel, "UserDetail");
				oView.byId("inputJobDefinition").setSelectedKey(oCloneModel.getData().workspace[0]);
				oView.byId("inputArticle").setSelectedKey(oCloneModel.getData().articles[0]);
				oView.byId("inputGroup").setSelectedKeys(oCloneModel.getData().group);
				oView.getModel("UserDetail").refresh();
			} else if (sMode === "Create") {
				//Cancelamos una creación mostramos detalle en "blanco"
				oView.byId("splitUser").to(that.createId("detailsBlank"));
			}

			//Limpiamos los estados con error de los campos obligatorios
			for (var key in requiredinputs) {
				oView.byId(requiredinputs[key]).setValueState(sap.ui.core.ValueState.None);
			}
			//NOTA: Excepcion del workcenter
			oView.byId("inputJobDefinition").setValueState(sap.ui.core.ValueState.None);

			//Configuramos los modelos del multicombobox para que aparezcan los valores seleccionados
			that.setReadOnlyModels();
		},

		/**
		 * Funcion asociada al evento de guardar la creación/modificacion de un usuario
		 **/
		handleSavePress: function () {
			var sMsgConfirm, sMsgSucces, sMsgError, sMsgUserAlreadyExists;
			//Verificamos VARIABLE GLOBAL para ver en que modo estamos y mostrar unos textos u otros
			switch (sMode) {
			case "Edit":
				sMsgConfirm = Utils.geti18n(that, 'msgConfirmEditUser');
				sMsgSucces = Utils.geti18n(that, 'msgSuccessEditUser');
				sMsgError = Utils.geti18n(that, 'msgErrorEditUser');
				break;
			case "Create":
				sMsgConfirm = Utils.geti18n(that, 'msgConfirmCreateUser');
				sMsgSucces = Utils.geti18n(that, 'msgSuccessCreateUser');
				sMsgError = Utils.geti18n(that, 'msgErrorCreateUser');
				sMsgUserAlreadyExists = Utils.geti18n(that, 'msgUserAlreadyExists');
				break;
			}
			var oUser = oView.getModel("UserDetail").getData();
			//Validacion de los campos de la pantalla
			if (!that.checkMandatoryFields(oUser)) return;

			//Mostramos ventana de confirmacion antes de guardar los cambios
			MessageBox.confirm(sMsgConfirm, {
				onClose: function (oAction) {
					if (oAction === "OK") {
						oBusy.open();
						//@todo:Datos del usuario pendientes de definir
						oUser.equipment = [];
						oUser.equipmentname = [];
						oUser.navclass = [];
						oUser.navclassname = [];
						oUser.plants = [];
						oUser.plantsname = [];
						if (oUser.workspace == undefined){
							oUser.workspace =[];
							oUser.workspacename =[];
						}
						if (sMode === "Create")
							oUser.groupfunction = "";
						//Pasamos a string para el xsjs 
						var sDataUser = JSON.stringify(oUser);
						//Llamada al servicio de modificacion/creacion del XSJS
						$.ajax("/HANA_Assets_Management/xsjs/UserDetail.xsjs", {
							type: "POST",
							data: sDataUser,
							contentType: "application/json",
							success: function (data) {
								if ((sMode =="Create" && !data.resultusername ) || sMode == "Edit"){
									oBusy.close();
									MessageToast.show(sMsgSucces);
									that.getUsers();//Recargamos la lista de usuarios
									that.setModeDetail("ReadOnly"); //Establecemos la vista a modo no editable
									that.setReadOnlyModels(); 	//Configuramos los modelos del multicombobox para que aparezcan los valores seleccionados
								}else if (sMode =="Create" && data.resultusername && data.resultusername[0].PLANT){
									oBusy.close();
									MessageToast.show(sMsgUserAlreadyExists + " " + data.resultusername[0].PLANT );
								}
							},
							error: function (jqXHR, status, error) {
								oBusy.close();
								MessageToast.show(sMsgError);
							}
						});
					}
				}
			});
		},

		/**
		 * Funcion asociada al evento de crear un usuario nuevo
		 **/
		onAddButtonPress: function (oEvent) {
			//Mostramos ventana de confirmacion antes de crear
			MessageBox.confirm(Utils.geti18n(that, 'msgConfirmCreateUser'), {
				onClose: function (oAction) {
					if (oAction === "OK") {
						that.setCreateDetail();
						//Seteamos editabilidad del detalle
						that.setModeDetail("CreateLocal");
						//Setamos la VARIABLE GLOBAL de modo a creación
						sMode = "Create";
						oView.byId("splitUser").to(that.createId("detailPage"));
					}
				}
			});
		},

		/**
		 * Funcion asociada al boton para borrar un usuario
		 **/
		handleDeletePress: function () {
			//Mostramos mensaje de confirmacion antes del borrar
			sap.m.MessageBox.show(Utils.geti18n(that, 'msgConfirmDeleteUser'), {
				icon: MessageBox.Icon.WARNING,
				actions: [sap.m.MessageBox.Action.OK, sap.m.MessageBox.Action.CANCEL],
				onClose: function (sResponse) {
					if (sResponse === "OK") {
						oBusy.open();
						var oDataUser = oView.getModel("UserDetail").getData();
						$.ajax("/HANA_Assets_Management/xsjs/UserDetail.xsjs", {
							type: "PUT",
							data: oDataUser.userID,
							contentType: "application/json",
							success: function (data) {
								oBusy.close();
								MessageToast.show(Utils.geti18n(that, 'msgSuccessDeleteUser'));
								//Recargamos datos
								that.getUsers();
								//Seteamos modo de la vista 
								that.setModeDetail("ReadOnly");
								//Mostramos detalle en blanco
								oView.byId("splitUser").to(that.createId("detailsBlank"));

							},
							error: function (jqXHR, status, error) {
								//var msg = i18n.getText("userError");
								// var msg = jqXHR.statusText + " : " + jqXHR.responseText;
								oBusy.close();
								MessageToast.show(Utils.geti18n(that, 'msgErrorDeleteUser'));
							}
						});
					}
				}
			});
		},

		/**
		 * Funcion asociada al evento de cambiar valores del input de Functional Location
		 **/
		onChangeLoc: function (oEvent) {
			//Recogemos sus items y metemos en el modelo los textos asociados
			var aItems = oEvent.getSource().getSelectedItems();
			that.setTextsModel(aItems, "locationname");
		},

		/**
		 * Funcion asociada al evento de cambiar valores del input de Printer
		 **/
		onChangePrint: function (oEvent) {
			//Recogemos sus items y metemos en el modelo los textos asociados
			var aItems = oEvent.getSource().getSelectedItems();
			that.setTextsModel(aItems, "printername");
		},

		/**
		 * Funcion asociada al evento de cambiar el desplegable de Puesto de trabajo
		 **/
		onJobFunctionChange: function (oEvent) {
			//Recogemos item yt lo metemos en los atributos del modelo asociados
			this.setAtributesModel(oEvent.getSource().getSelectedItem(), "workspace");
		},

		/**
		 * Funcion asociada al evento de cambiar el desplegable de Articulos
		 **/
		onArticleChange: function (oEvent) {
			//Recogemos item yt lo metemos en los atributos del modelo asociados
			this.setAtributesModel(oEvent.getSource().getSelectedItem(), "articles");
		},

		/**
		 * Funcion asociada al evento de cambiar el desplegable de Grupos
		 **/
		onGroupChange: function (oEvent) {
			//Recogemos item yt lo metemos en los atributos del modelo asociados
			//this.setAtributesModel(oEvent.getSource().getSelectedItem(), "group");
			
			var sAtribute = "group";
			var aItems = oEvent.getSource().getSelectedItems();
			var oDataUser = oView.getModel("UserDetail").getData();
			oDataUser[sAtribute] = [];
			oDataUser[sAtribute + "name"] = [];
			//Setamos valores
			if (aItems != undefined && aItems.length>0) {
				aItems.forEach(function(oItem){
					oDataUser[sAtribute].push(oItem.getKey());
					try {
						//Si el campo está separado por "--" guardamos solo el literal
						oDataUser[sAtribute + "name"].push(oItem.getText().split(" -- ")[1]);
					} catch (oError) {
						//El campo no esta separado por "--" guardamos el texto directamente
						oDataUser[sAtribute + "name"].push(oItem.getText());
					}
				});
			} else {
				oDataUser[sAtribute + "name"].push("");
			}
		},

		/***
		 * Funcion para setear el texto de los items elegidos en el atributo del  modelo pasado como parametro
		 **/
		setTextsModel: function (aItems, sAtributeName) {
			var oDataUser = oView.getModel("UserDetail").getData();
			oDataUser[sAtributeName] = [];
			for (var i = 0; i < aItems.length; i++) {
				var sTextSelected = aItems[i].getText();
				oDataUser[sAtributeName].push(sTextSelected.split(" -- ")[1]);
			}
		},

		/**
		 * Funcion para setear la editabilidad de los campos de la vista
		 * @sModel:
		 *	-ReadOnly : solo lecutra
		 *  -Edit : edicion de usuarios/adm locales
		 *  -CreateLocal : creacion de usuarios locales
		 **/
		setModeDetail: function (sModel) {
			var oEditModel = oView.getModel("EditModel");
			var oDataEditModel = oEditModel.getData();
			//Recogemos parametro de entrada y seteamos los atributos del modelo segun corresponda
			switch (sModel) {
			case "ReadOnly":
				oDataEditModel.enableField = false;
				oDataEditModel.enableDelete = false;
				break;
			case "Edit":
				oDataEditModel.enableField = true;
				oDataEditModel.enableDelete = true;
				break;
			case "CreateLocal":
				oDataEditModel.enableField = true;
				oDataEditModel.enableDelete = false;
				break;
			}
			oEditModel.refresh();
		},

		/**
		 * Función para setear los valores del modelo de detalle a uno limpiio y prepararlo para una
		 * creación de usuario
		 **/
		setCreateDetail: function () {
			//Limpiamos datos del modelo
			var oCleanModel = new JSONModel();
			oView.setModel(oCleanModel, "UserDetail");
			//Setamos por defecto el valor de la planta a patir de la planta del usuario logueado
			var oDataCurrentUser = sap.ui.getCore().getModel("CurrentUser").getData();
			var sPlant = oDataCurrentUser.plant;
			var sPlantName = oDataCurrentUser.plantname;
			oCleanModel.getData()["plant"] = sPlant;
			oCleanModel.getData()["plantname"] = sPlantName;
			oCleanModel.getData()["email"] = "";
			oCleanModel.getData()["phone"] = "";
			oCleanModel.getData()["plants"] = [];
			oCleanModel.getData()["plantsname"] = [];
			oCleanModel.getData()["navclass"] = [];
			oCleanModel.getData()["navclassname"] = [];
			oCleanModel.getData()["equipment"] = [];
			oCleanModel.getData()["equipmentname"] = [];
			oCleanModel.getData()["location"] = [];
			oCleanModel.getData()["locationname"] = [];
			oCleanModel.getData()["group"] = [];
			oCleanModel.getData()["groupname"] = [];
			oCleanModel.getData()["printer"] = [];
			oCleanModel.getData()["printername"] = [];
			oCleanModel.getData()["plants"] = [];
			oCleanModel.getData()["plantsname"] = [];
			oCleanModel.getData()["articles"] = [];
			oCleanModel.getData()["articlesname"] = [];
			oCleanModel.getData()["userID"] = undefined;
			oCleanModel.getData()["workshift"] = "";
			oCleanModel.refresh();
			//Limpiamos datos de la vista
			oView.byId("inputJobDefinition").setSelectedKey("");
			oView.byId("inputArticle").setSelectedKey("");
			oView.byId("inputGroup").setSelectedKeys([]);
			oView.byId("inputWorkShift").setSelectedKey("");
			//Setamos los modelos de la picklist
			that.setEditModels();
		},

		/**
		 * Funcion para setear en el atributo correspondiente del modelo el valor del select/combo seleccionado
		 **/
		setAtributesModel: function (oItem, sAtribute) {
			var oDataUser = oView.getModel("UserDetail").getData();
			oDataUser[sAtribute] = [];
			oDataUser[sAtribute + "name"] = [];
			//Setamos valores
			if (oItem != undefined) {
				oDataUser[sAtribute].push(oItem.getKey());
				try {
					//Si el campo está separado por "--" guardamos solo el literal
					oDataUser[sAtribute + "name"].push(oItem.getText().split(" -- ")[1]);
				} catch (oError) {
					//El campo no esta separado por "--" guardamos el texto directamente
					oDataUser[sAtribute + "name"].push(oItem.getText());
				}
			} else {
				oDataUser[sAtribute + "name"].push("");
			}
		},

		/**
		 * Funcion para validar los campos de la pantalla
		 * @oForm: datos del modelo UserDetail 
		 * @return: true - validacion correcta / false - validacion erronea
		 **/
		checkMandatoryFields: function (oForm) {
			var completedform = true;
			//Verificamos campos obligatorios
			//NOTA requieredinputs es una variable global
			for (var key in requiredinputs) {
				//Validamos por tipo de contenido
				if (typeof oForm[key] === "string") {
					//Validacion para campos de tipo texto plano
					if (oForm[key] === "" || oForm[key] === undefined) {
						oView.byId(requiredinputs[key]).setValueState(sap.ui.core.ValueState.Error);
						completedform = false;
					} else {
						oView.byId(requiredinputs[key]).setValueState(sap.ui.core.ValueState.None);
					}
				} else if (typeof oForm[key] === "object") {
					//Validacion para campos tipo objeto (arrays)
					if (oForm[key].length === 0 || oForm[key][0] === undefined || oForm[key][0] === "") {
						oView.byId(requiredinputs[key]).setValueState(sap.ui.core.ValueState.Error);
						completedform = false;
					} else {
						oView.byId(requiredinputs[key]).setValueState(sap.ui.core.ValueState.None);
					}
				} else if (typeof oForm[key] === "undefined") {
					//Campos incompletos y sin "tipo"
					oView.byId(requiredinputs[key]).setValueState(sap.ui.core.ValueState.Error);
					completedform = false;
				}
			}

			//Validacion del email
			if (oForm.email !== "" && oForm.email !== undefined) {
				var emailregex =
					/^(([^<>()\[\]\\.,;:\s@"]+(\.[^<>()\[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
				if (emailregex.test(oForm.email)) {
					oView.byId("inputEmail").setValueState(sap.ui.core.ValueState.None);
				} else {
					//email is not valid
					oView.byId("inputEmail").setValueState(sap.ui.core.ValueState.Error);
					oView.byId("inputEmail").setValueStateText(Utils.geti18n(that, 'errorEmail'));
					completedform = false;
				}
			}

			//Validacion de puesto de trabajo si el rol no es: Supervisor de producción, técnico de producción y responsable de almacén
			if ((oForm.jobfunction === "SM" || oForm.jobfunction === "TM") && (oForm.workspace == undefined || oForm.workspace[0] == undefined ||
					oForm.workspace[0] == "")) {
				//Puesto de trabajo no completado
				oView.byId("inputJobDefinition").setValueState(sap.ui.core.ValueState.Error);
				completedform = false;
			} else {
				oView.byId("inputJobDefinition").setValueState(sap.ui.core.ValueState.None);
			}

			//Validacion de password y su confirmacion
			if (oForm.password !== "" && (oForm.password !== oForm.passwordConfirm)) {
				oView.byId("inputPassword2").setValueState(sap.ui.core.ValueState.Error);
				oView.byId("inputPassword2").setValueStateText(Utils.geti18n(that, 'passwordDifferent'));
				completedform = false;
			}

			return completedform;

		},

		/**
		 * Funcion para la busqueda de usuarios en la lista. La busqueda permite buscar por
		 * - Nombre
		 * - Apellido
		 * - Id
		 **/
		onSearch: function (oEvent) {
			var sQuery = oEvent.getParameter("query");
			if (sQuery) {
				//Formamos filtro multiple
				var oFilter = new Filter({
					filters: [
						new Filter("FIRSTNAME", FilterOperator.Contains, sQuery),
						new Filter("LASTNAME", FilterOperator.Contains, sQuery),
						new Filter("UID", FilterOperator.EQ, sQuery)
					],
					and: false
				});
			} else {
				//Filtro en blanco
				oFilter = [];
			}
			//Aplicamos filtros
			var oBinding = that._oList.getBinding("items");
			oBinding.filter(oFilter);
		},

		/****** LANGUAGES ******/
		onLanguageIcon: function (evt) {
			UserHandler.onLanguageIcon(that, evt);
		},

		onLanguageChange: function (evt) {
			UserHandler.onLanguageChange(that, evt);
			that._prepareCombobox();
			that.getView().byId("tituloHeader").setText(that.getView().getModel("i18n").getResourceBundle().getText("manageUsersTitle")); //sets header tittle
			that._getMatchCodes();
		},

		/****** NAVEGACIONES ******/
		/**
		 * Navegacion botón volver
		 **/
		onNavBack: function () {
			oView.byId("splitUser").to(that.createId("detailsBlank"));
			UserHandler.onNavBack(that);
		},

		/**
		 * Log off de la aplicacion
		 **/
		onLogOut: function () {
			Utils.logOut(that, oRouter);
		},

		/**
		 * Volver a la vista del launchpad
		 **/
		goToLaunchPad: function (oEvent) {
			oRouter.navTo("LaunchPad", true);
		},

	});

});