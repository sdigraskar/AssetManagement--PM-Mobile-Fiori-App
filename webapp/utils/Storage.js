sap.ui.define([
		"sap/ui/model/json/JSONModel",
		"sap/ui/unified/library",
	],
	function (JSONModel,  unifiedLibrary) {
		var user;
		var oImage, oNewPhoto, oImageInfo, oSourcePhoto, oLocalStream;
		var CalendarDayType = unifiedLibrary.CalendarDayType;
		var sGraphOrder;
		
		var oLegend  = [{
				text: "Orden en curso",
				//type: CalendarDayType.Type08, //verde
				color: "green"
			},{
				text: "Órdenes: PM05, PM07, PM09, PM11, PM24",
				//type: CalendarDayType.Type06, //azul
				color: "blue"
			},{
				text: "Órdenes: PM02, PM10",
				//type: CalendarDayType.Type03, //rojo
				color: "red"
			},{
				text: "Órdenes: PM03, PM06, PM08",
				//type: CalendarDayType.Type02, //naranja
				color: "orange"
			},{
				text: "Órdenes: PM04 Y PM12",
				//type: CalendarDayType.Type05, //purpura
				color: "purple"
			}];
		var oLegendEn  = [{
				text: "Order in progress",
				//type: CalendarDayType.Type08, //verde
				color: "green"
			},{
				text: "Orders: PM05, PM07, PM09, PM11, PM24",
				//type: CalendarDayType.Type06, //azul
				color: "blue"
			},{
				text: "Orders: PM02, PM10",
				//type: CalendarDayType.Type03, //rojo
				color: "red"
			},{
				text: "Orders: PM03, PM06, PM08",
				//type: CalendarDayType.Type02, //naranja
				color: "orange"
			},{
				text: "Orders: PM04 Y PM12",
				//type: CalendarDayType.Type05, //purpura
				color: "purple"
			}];
		var oLegendPt  = [{
				text: "ordem em curso",
				//type: CalendarDayType.Type08, //verde
				color: "green"
			},{
				text: "Ordens: PM05, PM07, PM09, PM11, PM24",
				//type: CalendarDayType.Type06, //azul
				color: "blue"
			},{
				text: "Ordens: PM02, PM10",
				//type: CalendarDayType.Type03, //rojo
				color: "red"
			},{
				text: "Ordens: PM03, PM06, PM08",
				//type: CalendarDayType.Type02, //naranja
				color: "orange"
			},{
				text: "Ordens: PM04 Y PM12",
				//type: CalendarDayType.Type05, //purpura
				color: "purple"
			}];
			
		var oLegendFr  = [{
			text: "Ordre en cours",
				//type: CalendarDayType.Type08, //verde
				color: "green"
			},{
				text: "Ordres: PM05, PM07, PM09, PM11, PM24",
				//type: CalendarDayType.Type06, //azul
				color: "blue"
			},{
				text: "Ordres: PM02, PM10",
				//type: CalendarDayType.Type03, //rojo
				color: "red"
			},{
				text: "Ordres: PM03, PM06, PM08",
				//type: CalendarDayType.Type02, //naranja
				color: "orange"
			},{
				text: "Ordres: PM04 Y PM12",
				//type: CalendarDayType.Type05, //purpura
				color: "purple"
			}];
			
		
		var oOrderLegend  = [{
				text: "El usuario trabajando sobre la orden",
				color: "green"
			},{
				text: "Asignada al usuario propio",
				color: "orange"
			},{
				text: "Asignada al puesto de trabajo genérico",
				color: "white"
			},{
				text: "Asiganada a otro puesto de trabajo",
				color: "grey"
			}];
			
		var oOrderLegendFr  = [{
				text: "L'utilisateur travaillant sur la ordre",
				color: "green"
			},{
				text: "Attribué au propre utilisateur",
				color: "orange"
			},{
				text: "Affecté à un poste de travail générique",
				color: "white"
			},{
				text: "Affecté à un autre poste de travail",
				color: "grey"
			}];
		
		var oOrderLegendEn  = [{
				text: "The user is working on the order",
				color: "green"
			},{
				text: "Order assigned to the user",
				color: "orange"
			},{
				text: "Order assigned to generic workcenter",
				color: "white"
			},{
				text: "Order assigned to another workcenter",
				color: "grey"
			}];
		var oOrderLegendPt  = [{
				text: "O utilizador trabalhando no ordem",
				color: "green"
			},{
				text: "Atribuído ao próprio usuário",
				color: "orange"
			},{
				text: "Atribuído ao centro de trabalho genérico",
				color: "white"
			},{
				text: "Atribuído a outro centro de trabalho",
				color: "grey"
			}];
			
			
		var oAlertLegend  = [{
				text: "Creado por el usuario",
				color: "orange"
			},{
				text: "Asiganada a otro puesto de trabajo",
				color: "grey"
			},{
				text: "Sin asignación",
				color: "white"
			}];
			
		var oAlertLegendFr  = [{
				text: "Créé par l'utilisateur",
				color: "orange"
			},{
				text: "Affecté à un autre poste",
				color: "grey"
			},{
				text: "Non alloué",
				color: "white"
			}];
		var oAlertLegendEn  = [{
				text: "Notification created by the user",
				color: "orange"
			},{
				text: "Notification assigned to another workcenter",
				color: "grey"
			},{
				text: "No assignment",
				color: "white"
			}];
		var oAlertLegendPt  = [{
				text: "Criado pelo usuário",
				color: "orange"
			},{
				text: "Atribuído a outro centro de trabalho",
				color: "grey"
			},{
				text: "Sem atribuição",
				color: "white"
			}];
			
		var oAlertLegendSMTM  = [{
				text: "Asignada al puesto de trabajo propio",
				color: "orange"
			},{
				text: "Asiganada a otro puesto de trabajo",
				color: "grey"
			},{
				text: "No assignment",
				color: "white"
			}];
			
		var oAlertLegendFrSMTM  = [{
				text: "Affecté à son propre poste de travail",
				color: "orange"
			},{
				text: "Affecté à un autre poste",
				color: "grey"
			},{
				text: "Aucune affectation",
				color: "white"
			}];
			
		
		
		var oAlertLegendEnSMTM  = [{
				text: "Notification assigned to the user's workcenter",
				color: "orange"
			},{
				text: "Notification assigned to another workcenter",
				color: "grey"
			},{
				text: "No assignment",
				color: "white"
			}];
		var oAlertLegendPtSMTM  = [{
				text: "Atribuído ao próprio centro de trabalho genérico",
				color: "orange"
			},{
				text: "Atribuído a outro centro de trabalho",
				color: "grey"
			},{
				text: "Sem atribuição",
				color: "white"
			}];
			
		return {
			
			setUser: function (_user) {
				// logged user
				user = _user;
			},

			getUser: function () {
				return user;
			},
			
			getCalendarLegend: function(sLangu){
				switch(sLangu){
					case "ES":
						return oLegend;
					case "EN":
						return oLegendEn;
					case "PT":
						return oLegendPt;
					case "FR":
						return oLegendFr;
				}
				
			},
			
			getOrderLegend: function(sLangu){
				switch(sLangu){
					case "ES":
						return oOrderLegend;
					case "EN":
						return oOrderLegendEn;
					case "PT":
						return oOrderLegendPt;
					case "FR":
						return oOrderLegendFr;
				}
				
			},
			
			getAlertLegend: function(sLangu){
				switch(sLangu){
					case "ES":
						return oAlertLegend;
					case "EN":
						return oAlertLegendEn;
					case "PT":
						return oAlertLegendPt;
					case "FR":
						return oAlertLegendFr;
				}
				
			},
			
			getAlertLegendSMTM: function(sLangu){
				switch(sLangu){
					case "ES":
						return oAlertLegendSMTM;
					case "EN":
						return oAlertLegendEnSMTM;
					case "PT":
						return oAlertLegendPtSMTM;
					case "FR":
						return oAlertLegendFrSMTM;
				}
				
			},
			
			/*  Sacar fotos con la cámara*/
			setImage: function (_image) {
				oImage = _image;
			},
			
			getImage: function () {
				return oImage;
			},
			
			addNewPhoto: function (_oNewPhoto) {
				oNewPhoto = _oNewPhoto;
			},
			
			getNewPhoto: function () {
				return oNewPhoto;
			},
			
			addImageInfo: function (_oImageInfo) {
				oImageInfo = _oImageInfo;
			},
			
			getImageInfo: function () {
				return oImageInfo;
			},
			
			addSourcePhoto: function (_oSourcePhoto) {
				oSourcePhoto = _oSourcePhoto;
			},
			
			getSourcePhoto: function () {
				return oSourcePhoto;
			},
			
			setLocalStream: function (_oLocalStream) {
				oLocalStream = _oLocalStream;
			},
			
			getLocalStream: function () {
				return oLocalStream;
			},
			
			setGraphOrder: function (_sGraphOrder) {
				sGraphOrder = _sGraphOrder;
			},
			
			getGraphOrder: function () {
				return sGraphOrder ;
			},
		
		};
	});
