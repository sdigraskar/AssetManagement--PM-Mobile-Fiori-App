sap.ui.define([
	"sap/ui/core/routing/History",
	'sap/m/MessageBox'
], function(History, MessageBox) {

	return {
		_oPopover: null,
		oModel: null,

		checkUser: function(that) {
			if (this.oModel === null) {
				this.oModel = that.getView().getModel();
			}
			if (that.getView().getModel().getProperty("/user") === null) {
				return false;
			}
			var view = that.getView();
			var user = view.getModel().getProperty("/user");
			view.byId("usuarioHeader").setText(user.name);
			var group = user.group;
			switch (group) {
				case "Local_Admin":
					view.byId("manageUsersButton").setVisible(true);
					view.byId("manageGlobalUsersButton").setVisible(false);
					break;
				case "Global_Admin":
					view.byId("manageUsersButton").setVisible(false);
					view.byId("manageGlobalUsersButton").setVisible(true);
					break;
				case "DEBUG":
					view.byId("manageUsersButton").setVisible(true);
					view.byId("manageGlobalUsersButton").setVisible(true);
					break;
				default:
					//los dos a true por ahora!!!
					view.byId("manageUsersButton").setVisible(false);
					view.byId("manageGlobalUsersButton").setVisible(false);
					break;
			}
			return true;
		},
		
		onNavBack: function(that) {
			var oHistory = History.getInstance();
			var sPreviousHash = oHistory.getPreviousHash();
			if (sPreviousHash !== undefined) {
				window.history.go(-1);
			} else {
				var oRouter = sap.ui.core.UIComponent.getRouterFor(that);
				oRouter.navTo("LaunchPad", true);
			}
		},
		
		onLogOut: function(that) {
			//check offline data
			var loggedUser = that.getView().getModel().getProperty("/user").name;
			var pendinglots = [];
			var offlineIndex = JSON.parse(localStorage.getItem(loggedUser));
			if (offlineIndex !== null) {
				offlineIndex.forEach(function(lot) {
					var offlineData = JSON.parse(localStorage.getItem(lot));
					if (offlineData === null) {
						return;
					}
					offlineData.forEach(function(data) {
						if (data.user !== loggedUser) {
							return;
						}
						if (pendinglots.indexOf(lot) === -1) {
							pendinglots.push(lot);
						}
					});
				});
			}

			if (pendinglots.length > 0) {
				var msg = pendinglots.join(", ") + "\n" + that.getView().getModel("i18n").getResourceBundle().getText("pendingOfflineDataConfirm");
				MessageBox.show(
					msg, {
						icon: sap.m.MessageBox.Icon.WARNING,
						title: that.getView().getModel("i18n").getResourceBundle().getText("pendingOfflineDataTitle"),
						actions: [sap.m.MessageBox.Action.YES, sap.m.MessageBox.Action.NO],
						onClose: function(oAction) {
							if (oAction === sap.m.MessageBox.Action.YES) {
								//var jobfunction = that.getView().getModel().getProperty("/user").jobfunction;
								//that.getView().getModel().setProperty("user", null);
								//clear user localStorage
								pendinglots.forEach(function(lot) {
									var offlineData = JSON.parse(localStorage.getItem(lot));
									if (offlineData === null) {
										return;
									}
									for (var i = offlineData.length - 1; i > -1; i--) {
										if (offlineData[i].user !== loggedUser) {
											return;
										}
										offlineData.splice(i, 1);
									}
									localStorage.setItem(lot, JSON.stringify(offlineData));
								});
								localStorage.setItem(loggedUser, null);
								//logout
								
								// if (jobfunction === "Operator") {
								// 	var oRouter = sap.ui.core.UIComponent.getRouterFor(that);
								// 	var oJSONDataModel = new sap.ui.model.json.JSONModel(this.localdata);
								// 	that.getView().setModel(oJSONDataModel);
								// 	oRouter.navTo("login", true);
								// 	return;
								// }
								
								sap.m.URLHelper.redirect("logout.html", false);
								return;
							}
						}
					}
				);
			} else {

				MessageBox.show(
					that.getView().getModel("i18n").getResourceBundle().getText("dialogLogOut"), {
						icon: sap.m.MessageBox.Icon.INFORMATION,
						title: that.getView().getModel("i18n").getResourceBundle().getText("tittleLogOut"),
						actions: [sap.m.MessageBox.Action.YES, sap.m.MessageBox.Action.NO],
						onClose: function(oAction) {
							if (oAction === sap.m.MessageBox.Action.YES) {
								//var jobfunction = that.getView().getModel().getProperty("/user").jobfunction;
								//that.getView().getModel().setProperty("user", null);
								// if (jobfunction === "Operator") {
								// 	var oRouter = sap.ui.core.UIComponent.getRouterFor(that);
								// 	var oJSONDataModel = new sap.ui.model.json.JSONModel(this.localdata);
								// 	that.getView().setModel(oJSONDataModel);
								// 	oRouter.navTo("login", true);
								// 	return;
								// }
								//sessionStorage.clear();
								sap.m.URLHelper.redirect("logout.html", false);
								return;
							}
						}
					}
				);
			}
		},
		
		onManageUsers: function(that) {
			var user = that.getView().getModel().getProperty("/user");
			if (user.group === "local" || true) {
				var oRouter = sap.ui.core.UIComponent.getRouterFor(that);
				oRouter.navTo("usermanagement", true);
			}
		},
		
		onManageGlobalUsers: function(that) {
			var user = that.getView().getModel().getProperty("/user");
			if (user.group === "global" || true) {
				var oRouter = sap.ui.core.UIComponent.getRouterFor(that);
				oRouter.navTo("globalusermanagement", true);
			}
		},
		
		onLanguageIcon: function(that, oEvent) {
			if (this._oPopover) {
				this._oPopover.destroy();
			}
			//if (!this._oPopover) {
			this._oPopover = sap.ui.xmlfragment("CFG.AssetsManagement.view.fragments.LanguagePopover", that);
			that.getView().addDependent(this._oPopover);
			//}
			var combobox = this._oPopover.getContent()[0];
			combobox.addEventDelegate({
				onAfterRendering: function() {
					combobox.$().find("input").attr("readonly", true);
				}
			});
			this._oPopover.openBy(oEvent.getSource());
		},
		
		onLanguageChange: function(that, evt) {
			var key = evt.getParameters().selectedItem.getKey();
			switch (key) {
				case "pt":
					sap.ui.getCore().getConfiguration().setLanguage("pt-PT");
					this.oModel.setProperty("/selectedLanguage", "pt");
					break;
				case "en":
					sap.ui.getCore().getConfiguration().setLanguage("en-EN");
					this.oModel.setProperty("/selectedLanguage", "en");
					break;
				default:
					sap.ui.getCore().getConfiguration().setLanguage("en-EN");
					this.oModel.setProperty("/selectedLanguage", "en");
					break;
			}
		},
		
		setModel: function(model) {
			this.oModel = model;
		}
	};

});