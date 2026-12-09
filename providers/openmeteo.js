// Open-Meteo (free, no key): fallback for the BOM provider while BOM's API refuses requests.
// Returns the same data shape as bom.js, plus source: "Open-Meteo" so the front end can say so.
const moment = require('moment');

// WMO weather codes -> [text, icon]
const WMO = {
    0: ["Sunny", "clear"], 1: ["Mostly sunny", "mostlyclear"], 2: ["Partly cloudy", "partlycloudy"], 3: ["Cloudy", "overcast"],
    45: ["Fog", "fog"], 48: ["Fog", "fog"],
    51: ["Light drizzle", "chancerain"], 53: ["Drizzle", "chancerain"], 55: ["Drizzle", "chancerain"],
    56: ["Freezing drizzle", "chancerain"], 57: ["Freezing drizzle", "chancerain"],
    61: ["Light rain", "chancerain"], 63: ["Rain", "rain"], 65: ["Heavy rain", "rain"],
    66: ["Freezing rain", "rain"], 67: ["Freezing rain", "rain"],
    71: ["Light snow", "snow"], 73: ["Snow", "snow"], 75: ["Heavy snow", "snow"], 77: ["Snow", "snow"],
    80: ["Light showers", "chancerain"], 81: ["Showers", "rain"], 82: ["Heavy showers", "rain"],
    85: ["Snow showers", "snow"], 86: ["Snow showers", "snow"],
    95: ["Storm", "tstorms"], 96: ["Storm, hail", "tstorms"], 99: ["Storm, hail", "tstorms"]
};
const has = v => v !== null && v !== undefined;
const round = v => has(v) ? Math.round(v) : null;
const toF = c => has(c) ? Math.round(c * 9 / 5 + 32) : null;
// The daily code is the day's worst hour: drizzle/rain with a low chance of rain is shown as cloudy.
const wmo = (code, rainChance) => (code >= 51 && code <= 82 && has(rainChance) && rainChance < 25) ? WMO[3] : (WMO[code] || ["Unknown", "unknown"]);

function url(lat, lon) {
    return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=auto&forecast_days=5`
        + "&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m"
        + "&hourly=uv_index"
        + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset";
}

// Times come as local time without an offset ("2026-12-10T05:03"); utc_offset_seconds gives the offset.
const toUtc = (json, t) => moment.utc(t).subtract(json.utc_offset_seconds, 'seconds');

function parse(json, timeFormat, now = moment()) {
    const c = json.current, d = json.daily;
    const localDay = now.clone().utc().add(json.utc_offset_seconds, 'seconds').format('YYYY-MM-DD');
    const i0 = d.time.indexOf(localDay);
    if (i0 < 0) throw new Error("no forecast for today");
    const [text, icon] = wmo(d.weather_code[i0], d.precipitation_probability_max[i0]);

    const current = {
        ss: toUtc(json, d.sunset[i0]).local().format('HH'),
        weather: text,
        weather_f: text,
        temp_c: has(c.temperature_2m) ? round(c.temperature_2m) : "-",
        temp_f: has(c.temperature_2m) ? toF(c.temperature_2m) : "-",
        icon: icon,
        humidity: has(c.relative_humidity_2m) ? c.relative_humidity_2m + "%" : "-",
        pressure_mb: null, pressure_in: null, visibility_mi: null, visibility_km: null, // same layout as BOM (Feels / Rain)
        feels_like_c: round(c.apparent_temperature),
        feels_like_f: toF(c.apparent_temperature),
        rain_chance: d.precipitation_probability_max[i0],
        UV: round(d.uv_index_max[i0]) || 0,
        wind_mph: Math.round((c.wind_speed_10m || 0) * 0.621371),
        wind_kph: Math.round(c.wind_speed_10m || 0)
    };

    const forecast = d.time.slice(i0, i0 + 4).map((day, n) => {
        const hi = d.temperature_2m_max[i0 + n], lo = d.temperature_2m_min[i0 + n];
        const [desc, ic] = wmo(d.weather_code[i0 + n], d.precipitation_probability_max[i0 + n]);
        return {
            date: { weekday_short: moment(day).format('ddd') },
            high: { fahrenheit: toF(hi), celsius: round(hi) },
            low: { fahrenheit: toF(lo), celsius: round(lo) },
            desc: desc,
            icon: ic
        };
    });

    const uvForecast = json.hourly.time
        .map((t, n) => ({ at: toUtc(json, t), uv: json.hourly.uv_index[n] }))
        .filter(h => h.at.isAfter(now.clone().subtract(30, 'minutes')))
        .slice(0, 4)
        .map(h => ({ time: h.at.toISOString(), hour: h.at.clone().local().format(timeFormat == 12 ? "h:mm" : "H:mm"), uv: round(h.uv) || 0 }));

    const rise = toUtc(json, d.sunrise[i0]), set = toUtc(json, d.sunset[i0]);
    return {
        weather: { current, forecast, uvForecast, source: "Open-Meteo" },
        srss: { sunrise: rise.format("YYYY-MM-DDTHH:mm:ss") + "+00:00", sunset: set.format("YYYY-MM-DDTHH:mm:ss") + "+00:00", day_length: set.diff(rise, 'seconds') }
    };
}

module.exports = { url, parse };
