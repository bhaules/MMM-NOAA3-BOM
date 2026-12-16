const bomProvider = require('./providers/bom.js');

async function testFetch() {
    bomProvider.addModuleConfiguration({
        apiKey: 'qd66d9', // testing Doubleview geohash
        provider: 'bom'
    });

    console.log("Fetching weather data...");
    const weather = await bomProvider.fetchWeatherData();
    console.log("WEATHER DATA:");
    console.log(JSON.stringify(weather, null, 2));

    console.log("\nFetching sunrise/sunset data...");
    const srss = await bomProvider.fetchSunriseSunset();
    console.log("SRSS DATA:");
    console.log(JSON.stringify(srss, null, 2));

    console.log("\nFetching air quality data...");
    const air = await bomProvider.fetchAirQuality();
    console.log("AIR QUALITY DATA:");
    console.log(JSON.stringify(air, null, 2));
}

testFetch();
