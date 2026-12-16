// BOM data read from Home Assistant (bremor/bureau_of_meteorology 2.x, which uses BOM's new API).
// BOM's old public API (api.weather.bom.gov.au) has answered 403 since 2026-12-09, so the mirror
// asks HA instead. Needs haUrl + haToken (a long-lived token) and haWeather (the daily weather entity;
// its hourly twin "<entity>_hourly" gives UV) in the module config.
// Returns the same data shape as bom.js / openmeteo.js, with source: "BOM".
const moment = require('moment');

// HA weather conditions -> MMM-NOAA3 icon names
const ICON = {
    "sunny": "clear", "clear-night": "clear", "partlycloudy": "partlycloudy", "cloudy": "overcast",
    "fog": "fog", "windy": "fog", "windy-variant": "fog", "exceptional": "unknown",
    "rainy": "rain", "pouring": "rain", "lightning": "tstorms", "lightning-rainy": "tstorms", "hail": "tstorms",
    "snowy": "snow", "snowy-rainy": "snow"
};
const TEXT = {
    "sunny": "Sunny", "clear-night": "Clear", "partlycloudy": "Partly cloudy", "cloudy": "Cloudy",
    "fog": "Fog", "windy": "Windy", "windy-variant": "Windy", "exceptional": "Warning",
    "rainy": "Showers", "pouring": "Heavy rain", "lightning": "Storm", "lightning-rainy": "Storm", "hail": "Hail",
    "snowy": "Snow", "snowy-rainy": "Sleet"
};
const MAX_AGE_MS = 6 * 60 * 60 * 1000; // older than this = HA's BOM data is stale, use the fallback

const has = v => v !== null && v !== undefined && v !== "unknown" && v !== "unavailable";
const round = v => has(v) && !isNaN(v) ? Math.round(Number(v)) : null;
const toF = c => c === null ? null : Math.round(c * 9 / 5 + 32);
const strip = t => has(t) ? String(t).replace(/\.$/, '') : null;

async function ha(cfg, path, body) {
    const res = await fetch(cfg.haUrl.replace(/\/$/, '') + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Authorization': 'Bearer ' + cfg.haToken, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) throw new Error(`HA ${path} status ${res.status}`);
    return res.json();
}

async function forecast(cfg, entity, type) {
    const r = await ha(cfg, '/api/services/weather/get_forecasts?return_response', { entity_id: entity, type });
    const f = r && r.service_response && r.service_response[entity];
    if (!f || !Array.isArray(f.forecast)) throw new Error(`no ${type} forecast from ${entity}`);
    return f.forecast;
}

// minCache: { 'YYYY-MM-DD': min } kept by bom.js (BOM drops today's minimum once it has passed)
async function fetchWeather(cfg, minCache, now = moment()) {
    const wx = cfg.haWeather || "weather.doubleview";
    const prefix = "sensor." + wx.replace(/^weather\./, '');
    const states = await ha(cfg, '/api/states');
    const byId = {};
    states.forEach(s => { byId[s.entity_id] = s; });

    const w = byId[wx];
    const max0 = byId[prefix + "_temp_max_0"] || w;
    if (!w || !has(w.state)) throw new Error(`${wx} is ${w ? w.state : 'missing'}`);
    if (!max0 || now.diff(moment(max0.last_updated)) > MAX_AGE_MS) throw new Error(`HA's BOM data is stale (${max0 ? max0.last_updated : '?'})`);

    const [daily, hourly] = await Promise.all([
        forecast(cfg, wx, 'daily'),
        forecast(cfg, wx + "_hourly", 'hourly').catch(err => { console.log("HA BOM hourly warning:", err.message); return []; })
    ]);
    const todayStr = now.format('YYYY-MM-DD');
    // Dates come as local time without an offset ("2026-12-17T00:00:00"): compare by local date.
    const days = daily.filter(d => String(d.datetime).slice(0, 10) >= todayStr);
    if (!days.length || String(days[0].datetime).slice(0, 10) !== todayStr) throw new Error("no forecast for today");
    const today = days[0];
    // HA turns BOM's "mostly_sunny" into "sunny"/"partlycloudy": use BOM's own text to get that icon back.
    const icon = (n, d) => /^mostly sunny/i.test(strip((byId[prefix + "_short_text_" + n] || {}).state) || "") ? "mostlyclear" : (ICON[d.condition] || "unknown");
    const text = n => strip((byId[prefix + "_short_text_" + n] || {}).state) || TEXT[days[n] && days[n].condition] || "Unknown";

    const todayHours = hourly.filter(h => String(h.datetime).slice(0, 10) === todayStr && typeof h.uv_index === 'number');
    const uvMax = todayHours.length ? Math.round(Math.max(...todayHours.map(h => h.uv_index))) : 0;
    const sun = byId["sun.sun"] && byId["sun.sun"].attributes;
    const a = w.attributes || {};

    const current = {
        ss: sun && sun.next_setting ? moment(sun.next_setting).format('HH') : "19",
        weather: text(0),
        weather_f: text(0),
        temp_c: has(a.temperature) ? round(a.temperature) : "-",
        temp_f: has(a.temperature) ? toF(round(a.temperature)) : "-",
        icon: icon(0, today),
        humidity: has(a.humidity) ? a.humidity + "%" : "-",
        pressure_mb: null, pressure_in: null, visibility_mi: null, visibility_km: null, // shows Feels / Rain
        feels_like_c: null, feels_like_f: null, // HA's BOM weather has none; bom.js fills it from Open-Meteo
        rain_chance: has(today.precipitation_probability) ? today.precipitation_probability : null,
        UV: uvMax,
        wind_mph: has(a.wind_speed) ? Math.round(a.wind_speed * 0.621371) : 0,
        wind_kph: has(a.wind_speed) ? Math.round(a.wind_speed) : 0
    };

    days.forEach(d => { if (has(d.templow)) minCache[String(d.datetime).slice(0, 10)] = d.templow; });
    const forecastMap = days.slice(0, 4).map((d, n) => {
        const key = String(d.datetime).slice(0, 10);
        const hi = round(d.temperature);
        const lo = has(d.templow) ? round(d.templow) : round(minCache[key]);
        return {
            date: { weekday_short: moment(key).format('ddd') },
            high: { fahrenheit: toF(hi), celsius: hi },
            low: { fahrenheit: toF(lo), celsius: lo },
            desc: text(n),
            icon: icon(n, d)
        };
    });

    const uvForecast = hourly
        .map(h => ({ at: moment(h.datetime), uv: h.uv_index }))
        .filter(h => h.at.isAfter(now.clone().subtract(30, 'minutes')))
        .slice(0, 4)
        .map(h => ({ time: h.at.toISOString(), hour: h.at.format(cfg.timeFormat == 12 ? "h:mm" : "H:mm"), uv: round(h.uv) || 0 }));

    return { current, forecast: forecastMap, uvForecast, source: "BOM" };
}

module.exports = { fetchWeather };
