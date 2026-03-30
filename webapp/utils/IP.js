sap.ui.define([
	"sap/ui/model/json/JSONModel",
	"sap/ui/Device",
	"../lib/Bowser",
	"../utils/HanaConnections"
], function (JSONModel, Device, Bowser, HanaConnections) {
	"use strict";

	return {

		getIP: async function (entityCode) {
            try {
                const respuesta = await fetch('https://api.ipify.org?format=json');
                const datos = await respuesta.json();
                console.log(datos.ip);
                this.obtenerPropiedadesDelDispositivo(datos.ip, entityCode);
                //this.getView().byId("ipText").setText(datos.ip);
            } catch (error) {
                //MessageToast.show('Error al obtener la IP: ' + error.message);
                console.log(error.message);
            }
        },
        
        obtenerPropiedadesDelDispositivo: function (ip, entityCode) {
            var parser = bowser.getParser(window.navigator.userAgent);
            var os = parser.getOS();
            var browser = parser.getBrowser();
            var platform = parser.getPlatformType();
            if (os.name === 'Windows' && /windows nt 10\.0/i.test(window.navigator.userAgent)) {
                    if (this.esWindows11()) {
                        os.name = 'Windows';
                        os.version = '11';
                    } else {
                        os.version = '10';
                    }
            }
            var ipInfo = {
            	"IP": ip,
            	"USERNAME":sap.ui.getCore().getModel("CurrentUser").getData().user,
            	"DATETIMEIP":this.getDateNow(),
            	"BROWSER": browser.name + " - " + browser.version,
            	"OS": os.name + " - " + os.version,
            	"PLATFORM": platform,
            	"ENTITY": entityCode
            };
            
			this.sendInfoToHana(ipInfo);
            console.log(parser);
        },
        
        sendInfoToHana: function(oPost){
        	
        	var fnSuccessHana = function (oData) {
				//Creacion correcta: Mostramos mensaje del return (solo contendrá un registro)
			
				console.log('Guardado correctamente');
			};	
			var fnErrorHana = function (error, response) {
				console.log('Error al guardar IP');
			};
        	
        	HanaConnections.callAjax("/IP.xsjs" , "POST", fnSuccessHana, fnErrorHana, JSON.stringify(oPost));	
        },
        
        getDateNow:function(){
			// Crear una nueva instancia de Date para obtener la fecha y hora actual
			var today = new Date();
			
			// Obtener el año, mes, día, horas, minutos y segundos
			var year = today.getFullYear();
			var month = today.getMonth() + 1; // Los meses comienzan desde 0
			var day = today.getDate();
			var hours = today.getHours();
			var minutes = today.getMinutes();
			var seconds = today.getSeconds();
			
			// Añadir un cero inicial si el mes, día, horas, minutos o segundos tienen un solo dígito
			if (month < 10) {
			    month = '0' + month;
			}
			if (day < 10) {
			    day = '0' + day;
			}
			if (hours < 10) {
			    hours = '0' + hours;
			}
			if (minutes < 10) {
			    minutes = '0' + minutes;
			}
			if (seconds < 10) {
			    seconds = '0' + seconds;
			}
			
			// Construir la fecha y hora en el formato "YYYY-MM-DD HH:MM:SS"
			var formattedDateTime = day + '-' + month + '-' + year + ' ' + hours + ':' + minutes + ':' + seconds;
			return formattedDateTime;
		},
        
        esWindows11: function() {
            // Verificación específica para características de Windows 11 si es posible
            return /windows nt 10\.0/i.test(window.navigator.userAgent) && 'serviceWorker' in navigator;
        }
		
	};
});