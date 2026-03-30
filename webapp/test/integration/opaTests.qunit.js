/* global QUnit */
QUnit.config.autostart = false;

sap.ui.getCore().attachInit(function () {
	"use strict";

	sap.ui.require([
		"CFG/AssetsManagement/test/integration/AllJourneys"
	], function () {
		QUnit.start();
	});
});