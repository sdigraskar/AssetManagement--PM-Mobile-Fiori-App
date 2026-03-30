sap.ui.define([ 
	"sap/ui/core/mvc/Controller",
	"sap/ui/core/routing/History",
    "../utils/Utils",
    "../utils/Storage",
    "sap/m/MessageToast",
    "sap/m/MessageBox"],
   function(Controller, History, Utils, Storage, MessageToast, MessageBox) {
	"use strict";
	var that;
	
	//var oMediaSource = new oMediaSource();
	var oMediaRecorder;
	
	var aRecordedBlobs;
	var oSourceBuffer;

	return Controller.extend("CFG.AssetsManagement.controller.Camera",{

		onInit: function() {
			navigator.getMedia = (navigator.getUserMedia || navigator.webkitGetUserMedia || navigator.mozGetUserMedia);
			var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
			oRouter.getRoute("Camera").attachPatternMatched(this._onObjectMatched, this);
		},
		
		backButton: function() {
			//that.getView().byId("backButton").setVisible(false);
			//uncomment to enable history navback
			var oHistory = History.getInstance();
			var sPreviousHash = oHistory.getPreviousHash();
			window.history.go(-1);
		},
		
		takePhoto: function(event) {
			var video = document.querySelector('video');
			video.pause();
			var canvas = document.querySelector('canvas');
			var width = video.videoWidth,
				height = video.videoHeight;
			canvas = canvas;
			canvas.width = width;
			canvas.height = height;
			var context = canvas.getContext('2d');
			context.drawImage(video, 0, 0, width, height);
			var src = canvas.toDataURL('image/png');
			video.hidden = true;
			canvas.hidden = false;
			imgsrc = src;
			that.getView().byId("takeButton").setVisible(false);
			that.getView().byId("retakeButton").setVisible(true);
			that.getView().byId("sendButton").setEnabled(true);
		},
		
		newPhoto: function() {
			var video = document.querySelector('video');
			var canvas = document.querySelector('canvas');
			video.play();
			video.hidden = false;
			canvas.hidden = true;
			that.getView().byId("takeButton").setVisible(true);
			that.getView().byId("retakeButton").setVisible(false);
			that.getView().byId("sendButton").setEnabled(false);
		},
		
		sendPhoto: function() {
			that.getView().byId("sendButton").setBusyIndicatorDelay(0);
			that.getView().byId("sendButton").setBusy(true);
			//console.log(imgsrc);
			var body = that.getView().getModel().getProperty("/imgsendbody");
			body.NAV_SEND_CHAR_IMG[0].ZIMAGE = imgsrc;
			var preparedbody = JSON.stringify(body);
			console.log(body);
			that._postBodyToSap(preparedbody);
		},
		
		_postBodyToSap: function(body) {
			$.ajax("/ZQMINQ_ODP_GWAAS/odata/SAP/ZQM_INQ_OD001_EVE_SRV/ZQMINQ_SEND_INPUTSet", {
				type: "POST",
				data: body,
				dataType: "json",
				contentType: "application/json",
				beforeSend: function(xhr) {
					xhr.setRequestHeader("X-CSRF-Token", header_xcsrf_token);
					xhr.setRequestHeader("DataServiceVersion", "2.0");
					xhr.setRequestHeader("$format", "json");
					xhr.setRequestHeader("json", "true");
				},
				success: function(data) {
					that.getView().byId("sendButton").setBusy(false);
					console.log(data);
					var e_return = data.d.NAV_SEND_RETURNTABLE.results[0];
					if (e_return === undefined || e_return.TYPE === "S") {
						MessageToast.show(that.getView().getModel("i18n").getResourceBundle().getText("imageSent"));
						that.backButton();
						return;
					}
					if (e_return.MESSAGE !== undefined) {
						var error_message = e_return.MESSAGE;
						console.log("E_RETURN" + " " + e_return);
						if (e_return.TYPE === "E") {
							MessageBox.error(error_message);
						}
						if (e_return.TYPE === "W") {
							MessageBox.warning(error_message);
						}
					}
				},
				error: function(jqXHR, status, error) {
					that.getView().byId("sendButton").setBusy(false);
					if (jqXHR.status === 403) {
						//get token again
						that._getCSRFToken();
						that._postBodyToSap(body);
						return;
					}
					console.log(error);
					try {
						var text = JSON.parse(error.responseText).error.message.value;
					} catch (e) {
						var text = error;
					}
					if(jqXHR.readyState === 0 || jqXHR.readyState === 4){
						text = that.getView().getModel("i18n").getResourceBundle().getText("statusOffline");
					}
					MessageBox.show(
						text, {
							icon: sap.m.MessageBox.Icon.INFORMATION,
							title: error.statusText,
							actions: [sap.m.MessageBox.Action.OK],
							onClose: function(oAction) {}
						}
					);
				}
			});
		},
		
		_getCSRFToken: function() {
			$.ajax("/ZQMINQ_ODP_GWAAS/odata/SAP/ZQM_INQ_OD001_EVE_SRV", {
				type: "GET",
				beforeSend: function(xhr) {
					xhr.setRequestHeader('X-CSRF-Token', "fetch");
					xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
					xhr.setRequestHeader("Content-Type", "application/atom+xml");
					xhr.setRequestHeader("DataServiceVersion", "2.0");
					xhr.setRequestHeader("X-CSRF-Token", "Fetch");
				},
				success: function(data, response, request) {
					header_xcsrf_token = request.getResponseHeader("x-csrf-token");
					that.getView().getModel().setProperty("/header_xcsrf_token", header_xcsrf_token);
				}
			});
		},
		
		_onObjectMatched: function() {
			that = this;
			this.newPhoto();
			this._getCSRFToken();
			// var canvas = document.querySelector('canvas');
			// canvas.hidden= true;
			navigator.getUserMedia({
					video: {
						facingMode: "environment"
					},
					audio: false
				},
				function(localMediaStream) {
					console.log('getUserMedia() got stream: ', localMediaStream);
					window.stream = localMediaStream;
					var video = document.querySelector('video');
					//video.src = window.URL.createObjectURL(localMediaStream);
					try {
					  video.srcObject = localMediaStream;
					} catch (error) {
					  video.src = window.URL.createObjectURL(localMediaStream);
					}
					video.play();
				},
				function(err) {
					console.log("Error: " + err);
				}
			);
		}
	});
});