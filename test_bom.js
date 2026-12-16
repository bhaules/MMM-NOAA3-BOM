async function run() {
    try {
        const searchUrl = 'https://api.weather.bom.gov.au/v1/locations?search=Doubleview';
        console.log(`Fetching ${searchUrl}...`);
        const searchRes = await fetch(searchUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
            }
        });

        if (!searchRes.ok) {
            console.error(`Search failed: ${searchRes.status} ${searchRes.statusText}`);
            const text = await searchRes.text();
            console.error(text);
            return;
        }

        const data = await searchRes.json();
        console.log("Search Results:", JSON.stringify(data, null, 2));

        if (data && data.data && data.data.length > 0) {
            const geohash = data.data[0].geohash.substring(0, 6);
            console.log(`Found geohash: ${geohash}`);

            // Try to fetch observations
            const obsUrl = `https://api.weather.bom.gov.au/v1/locations/${geohash}/observations`;
            console.log(`\nFetching ${obsUrl}...`);
            const obsRes = await fetch(obsUrl, {
                headers: { 'User-Agent': 'Mozilla/5.0' }
            });
            if (obsRes.ok) {
                console.log("Observations:", JSON.stringify(await obsRes.json(), null, 2));
            } else {
                console.error(`Obs failed: ${obsRes.status}`);
            }

            // Try to fetch forecasts
            const forecastUrl = `https://api.weather.bom.gov.au/v1/locations/${geohash}/forecasts/daily`;
            console.log(`\nFetching ${forecastUrl}...`);
            const forecastRes = await fetch(forecastUrl, {
                headers: { 'User-Agent': 'Mozilla/5.0' }
            });
            if (forecastRes.ok) {
                // console.log("Forecasts:", JSON.stringify(await forecastRes.json(), null, 2));
            } else {
                console.error(`Forecasts failed: ${forecastRes.status}`);
            }

        }
    } catch (err) {
        console.error("Error:", err);
    }
}

run();
