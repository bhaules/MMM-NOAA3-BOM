const rawData = {
    "result": [
        {
            "uv": 1.5,
            "uv_time": "2026-02-21T23:00:00.000Z",
            "uv_max": 11.2,
            "uv_max_time": "2026-02-22T04:20:00.000Z",
            "ozone": 272.9,
            "ozone_time": "2026-02-21T23:00:00.000Z",
            "safe_exposure_time": null,
            "sun_info": {
                "sun_times": {},
                "sun_position": {}
            }
        },
        {
            "uv": 4.5,
            "uv_time": "2026-02-22T00:00:00.000Z"
        },
        {
            "uv": 8.0,
            "uv_time": "2026-02-22T01:00:00.000Z"
        },
        {
            "uv": 10.5,
            "uv_time": "2026-02-22T02:00:00.000Z"
        },
        {
            "uv": 11.2,
            "uv_time": "2026-02-22T03:00:00.000Z"
        },
        {
            "uv": 10.8,
            "uv_time": "2026-02-22T04:00:00.000Z"
        },
        {
            "uv": 8.5,
            "uv_time": "2026-02-22T05:00:00.000Z"
        },
        {
            "uv": 4.2,
            "uv_time": "2026-02-22T06:00:00.000Z"
        }
    ],
    "error": ""
};

const moduleSim = {
    uvData: null,
    processUVIndex: function (data) {
        if (!data || !data.result) {
            console.log("Did not receive valid UV data");
            return;
        }

        const currentSimpleDateTime = new Date().toISOString().slice(0, 13);
        console.log("Current Simple Date Time:", currentSimpleDateTime);

        const mappedResults = data.result.map(it => {
            return {
                uv: Math.round(it.uv * 100) / 100,
                simpleDateTime: it.uv_time.slice(0, 13)
            };
        });

        const relevantEvents = mappedResults.filter(it => it.simpleDateTime >= currentSimpleDateTime);
        console.log("Relevant Events:", relevantEvents);

        this.uvData = { current: undefined, forecast: [] };

        const numberOfUVIndices = relevantEvents.length;
        if (numberOfUVIndices === 0) {
            this.uvData.forecast = Array(5).fill(undefined);
        } else if (numberOfUVIndices > 0 && numberOfUVIndices < 5) {
            this.uvData.current = relevantEvents[0];
            this.uvData.forecast = relevantEvents.slice(1);
            while (this.uvData.forecast.length < 5) {
                this.uvData.forecast.push(undefined);
            }
        } else {
            this.uvData.current = relevantEvents[0];
            this.uvData.forecast = relevantEvents.slice(1, 6);
        }

        console.log("UV Data processed:", this.uvData);
    }
};

moduleSim.processUVIndex(rawData);
