sap.ui.define([
	"CFG/AssetsManagement/utils/Storage"
	], function(Store) {

	function readTable(sEntity, fnSuccess, fnError, filters, select, expand){
		var urlSF = "/odata/v2/CatalogService";
		var oData = new sap.ui.model.odata.v2.ODataModel(urlSF, {
			json: true,
			loadMetadataAsyncs: false,
			skipMetadataAnnotations: true
		});
		
		var oUrlParameters= {};
		if(select !== "")
			oUrlParameters.$select = select;
		if(expand !== "")
			oUrlParameters.$expand = expand;
	
		oData.read(sEntity, {
			urlParameters: oUrlParameters,
			filters: [filters],
			success: fnSuccess,
			error: fnError
		});
		//Accion contra el servidor refrescamos intervalo
		sap.ui.getCore()._OwnerComponent.refreshTimeOut("REFRESH");
	}
	
	function readXSXJ(sEntity, fnSuccess, fnError, filters, select, expand){
		var urlSF = "/odata/v2/CatalogService";
		var oData = new sap.ui.model.odata.v2.ODataModel(urlSF, {
			json: true,
			loadMetadataAsyncs: false,
			skipMetadataAnnotations: true
		});
		
		var oUrlParameters= {};
		if(select !== "")
			oUrlParameters.$select = select;
		if(expand !== "")
			oUrlParameters.$expand = expand;
		
		oData.read(sEntity, {
			urlParameters: oUrlParameters,
			filters: [filters],
			success: fnSuccess,
			error: fnError
		});
		//Accion contra el servidor refrescamos intervalo
		sap.ui.getCore()._OwnerComponent.refreshTimeOut("REFRESH");
	}
	
	function createHana(sEntity, oDependent, fnSuccess, fnError){
		var urlSF = "/odata/v2/CatalogService";
		var oData = new sap.ui.model.odata.v2.ODataModel(urlSF, {
			json: true,
			loadMetadataAsyncs: false,
			skipMetadataAnnotations: true
		});
		
		oData.create(sEntity, oDependent, {
			success: fnSuccess,
			error: fnError
		});
		//Accion contra el servidor refrescamos intervalo
		sap.ui.getCore()._OwnerComponent.refreshTimeOut("REFRESH");
	}
	
	function updateHana(sEntity, oDependent, fnSuccess, fnError){
		var urlSF = "/odata/v2/CatalogService";
		var oData = new sap.ui.model.odata.v2.ODataModel(urlSF, {
			json: true,
			loadMetadataAsyncs: false,
			skipMetadataAnnotations: true
		});
		
		oData.update(sEntity, oDependent, {
			success: fnSuccess,
			error: fnError
		});
		//Accion contra el servidor refrescamos intervalo
		sap.ui.getCore()._OwnerComponent.refreshTimeOut("REFRESH");
	}
	
	function deleteHana(sEntity, fnSuccess, fnError){
		var urlSF = "/odata/v2/CatalogService";
		var oData = new sap.ui.model.odata.v2.ODataModel(urlSF, {
			json: true,
			loadMetadataAsyncs: false,
			skipMetadataAnnotations: true
		});
		
		oData.remove(sEntity, {
			success: fnSuccess,
			error: fnError
		});
		//Accion contra el servidor refrescamos intervalo
		sap.ui.getCore()._OwnerComponent.refreshTimeOut("REFRESH");
	}
	
	function addTracking (type, message, application, action){
		var date = new Date();
		var dateMilliseconds = date.getTime();
		var that = this;
		var object = {
			ID_LOG : Store.getUser().uid + dateMilliseconds, //Usuario + fecha + hora,
			USER: Store.getUser().uid,
			DATE: date,
			TYPE: type,
			MESSAGE: message,
			ROLE: Store.getUser().groups[2],
			APPLICATION: application,
			LANGUAGE: sap.ui.getCore().getConfiguration().getLanguage(),
			ACTION: action
		};
		
		that.callAjax("/odata/v2/CatalogService", "POST", object);
        //that.callAjax("/HANA_XS/NTT_GTB/xsjs/create.xsjs?entity=tracking", "POST", object, fnSuccess, fnError);
        //Accion contra el servidor refrescamos intervalo
		sap.ui.getCore()._OwnerComponent.refreshTimeOut("REFRESH");
	}
	
	function addLog (type, message, application, action){
		var date = new Date();
		var dateMilliseconds = date.getTime();
		var that = this;
		var object = {
			ID_LOG : Store.getUser().uid + dateMilliseconds, //Usuario + fecha + hora,
			USER: Store.getUser().uid,
			DATE: date,
			TYPE: type,
			MESSAGE: message,
			ROLE: Store.getUser().groups[2],
			APPLICATION: application,
			LANGUAGE: sap.ui.getCore().getConfiguration().getLanguage(),
			ACTION: action
		};
		
		var	fnSuccess = function (response) {
			console.log("Success");
    	};
    	
    	var	fnError = function (response) {
    		console.log("Error");
    	};
    	
    	that.callAjax("/odata/v2/CatalogService", "POST", object, fnSuccess, fnError);
    	//that.callAjax("/HANA_XS/NTT_GTB/xsjs/create.xsjs?entity=logs", "POST", object, fnSuccess, fnError);
    	//Accion contra el servidor refrescamos intervalo
		sap.ui.getCore()._OwnerComponent.refreshTimeOut();
	}
	
	function callAjax(url, type, fnSuccess, fnError, oObject) {
		if(type === "GET"){
			$.ajax({
				url: "/odata/v2/CatalogService" + url,
				type: type,
				/*crossDomain : true,
				headers: { 'Access-Control-Allow-Origin': '*' },
				contentType: 'application/json;charset=utf-8',*/
				dataType: 'json',
				success: fnSuccess,
				error: fnError
			});
			
		}else if(type === "POST" || type === "PUT" || type === "DELETE"){
			$.ajax({
				url: "/odata/v2/CatalogService" + url,
				type: type,
				data: oObject,
				dataType: 'json',
				success: fnSuccess,
				error: fnError
			});
		}
		//Accion contra el servidor refrescamos intervalo
		sap.ui.getCore()._OwnerComponent.refreshTimeOut("REFRESH");
	}
	
	function reloadStock(oPost){
		$.ajax("/odata/v2/CatalogService", {
				type: "POST",
				data: JSON.stringify(oPost),
				contentType: "application/json",
				success: function (data) {
					console.log("stock actualizado");
				},
				error: function (jqXHR, status, error) {
					console.log(error);
				}
			});
	}
	
	
	return {
		readTable: readTable,
		readXSXJ: readXSXJ,
		createHana: createHana,
		updateHana: updateHana,
		deleteHana: deleteHana,
		addTracking: addTracking,
		addLog: addLog,
		callAjax: callAjax,
		reloadStock: reloadStock
	};
});