function initModel() {	
	var sUrl = "/sap/opu/odata/sap/ZPM_EAM_OD001_EVE_SRV/";
	var oModel = new sap.ui.model.odata.ODataModel(sUrl, true);
	sap.ui.getCore().setModel(oModel);
}