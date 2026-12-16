const jsdom = require("jsdom");
const { JSDOM } = jsdom;
const moment = require('moment');

const dom = new JSDOM(`<!DOCTYPE html><div id="test"></div>`);
global.document = dom.window.document;
global.window = dom.window;
global.moment = moment;

global.config = {
    language: "en",
    units: "metric",
    timeFormat: 24
};

global.Log = {
    info: console.log,
    error: console.error
};

let registeredModule = null;
global.Module = {
    register: function (name, moduleObj) {
        registeredModule = moduleObj;
    }
};

// Load the module
require('./MMM-NOAA3.js');

// Simulate the MagicMirror environment
const moduleInstance = Object.assign({}, registeredModule, {
    name: "MMM-NOAA3",
    config: Object.assign({}, registeredModule.defaults, {
        provider: "bom",
        userlat: "-33.86",
        userlon: "151.20",
        UVIndexAccessToken: "TEST_KEY", // CRITICAL: This was missing in the defaults!
        // ...
    }),
    translate: function (key) { return key; },
    sendSocketNotification: function () { },
    sendNotification: function () { },
    updateDom: function () {
        console.log("updateDom called!");
        const wrapper = this.getDom();
        console.log("DOM output snippet:");
        console.log(wrapper.innerHTML.substring(0, 150) + "...");

        // Search specifically for the UV Index string
        if (wrapper.innerHTML.includes("UV Index")) {
            console.log("✅ SUCCESS: UV Index section found in generated DOM.");
        } else {
            console.log("❌ ERROR: UV Index section NOT found in generated DOM.");
        }
    }
});

moduleInstance.start();

// Mock initial data setup that would normally happen from other modules
moduleInstance.current = {
    current: {
        weather: "Sunny",
        icon: "clear",
        temp_c: 15,
        humidity: "65%",
        pressure_mb: 1013,
        visibility_km: 16,
        wind_kph: 13
    }
};
moduleInstance.srss = {
    day: 1234567,
    sunrise: "2026-02-21T22:01:45+00:00",
    sunset: "2026-02-22T11:02:05+00:00",
    day_length: 46820
};
moduleInstance.air = { aqius: "N/A" };
moduleInstance.issue = {};
moduleInstance.moon = "Full Moon";

console.log("\n--- Injecting UV Data Payload ---");
const rawData = {
    "result": [
        { "uv": 4.5, "uv_time": new Date(new Date().getTime() - 3600000).toISOString() }, // Past
        { "uv": 8.0, "uv_time": new Date(new Date().getTime() + 1000).toISOString() }, // Now ish
        { "uv": 10.5, "uv_time": new Date(new Date().getTime() + 3600000).toISOString() },
        { "uv": 11.2, "uv_time": new Date(new Date().getTime() + 7200000).toISOString() },
        { "uv": 10.8, "uv_time": new Date(new Date().getTime() + 10800000).toISOString() },
        { "uv": 8.5, "uv_time": new Date(new Date().getTime() + 14400000).toISOString() },
        { "uv": 4.2, "uv_time": new Date(new Date().getTime() + 18000000).toISOString() }
    ],
    "error": ""
};

moduleInstance.processUVIndex(rawData);
moduleInstance.updateDom();
