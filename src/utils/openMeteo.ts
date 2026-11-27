import { AirPoint, CityLocation } from "../types/ecosense";

export async function searchCities(query: string): Promise<CityLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=6&language=en&format=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error(`Geocoding service responded with status ${res.status}`);
  }
  const data = (await res.json()) as {
    results?: Array<{
      name: string;
      admin1?: string;
      country?: string;
      latitude: number;
      longitude: number;
    }>;
  };
  if (!data.results || data.results.length === 0) return [];
  return data.results.map((r) => ({
    name: r.name,
    region: r.admin1 || "",
    country: r.country || "",
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

export interface LiveAirFetchResult {
  points: AirPoint[];
  fetchedAt: string;
  cityLabel: string;
}

export async function fetchLiveAirQuality(city: CityLocation): Promise<LiveAirFetchResult> {
  const aqUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality` +
    `?latitude=${city.latitude}&longitude=${city.longitude}` +
    `&hourly=pm2_5,pm10,nitrogen_dioxide,carbon_monoxide,ozone,us_aqi` +
    `&past_days=14&forecast_days=1&timezone=auto`;

  const wxUrl =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${city.latitude}&longitude=${city.longitude}` +
    `&hourly=temperature_2m,relative_humidity_2m` +
    `&past_days=14&forecast_days=1&timezone=auto`;

  const [aqRes, wxRes] = await Promise.all([
    fetch(aqUrl, { signal: AbortSignal.timeout(9000) }),
    fetch(wxUrl, { signal: AbortSignal.timeout(9000) }).catch(() => null),
  ]);

  if (!aqRes.ok) {
    throw new Error(`Open-Meteo Air Quality API returned ${aqRes.status}`);
  }

  const aqJson = (await aqRes.json()) as {
    hourly?: {
      time: string[];
      pm2_5: Array<number | null>;
      pm10: Array<number | null>;
      nitrogen_dioxide: Array<number | null>;
      carbon_monoxide: Array<number | null>;
      ozone: Array<number | null>;
      us_aqi: Array<number | null>;
    };
  };

  if (!aqJson.hourly || !Array.isArray(aqJson.hourly.time) || aqJson.hourly.time.length === 0) {
    throw new Error("Open-Meteo returned empty hourly air quality series.");
  }

  let wxMap = new Map<string, { temp: number; hum: number }>();
  if (wxRes && wxRes.ok) {
    const wxJson = (await wxRes.json()) as {
      hourly?: {
        time: string[];
        temperature_2m: Array<number | null>;
        relative_humidity_2m: Array<number | null>;
      };
    };
    if (wxJson.hourly?.time) {
      wxJson.hourly.time.forEach((t, idx) => {
        wxMap.set(t, {
          temp: Number(wxJson.hourly?.temperature_2m?.[idx] ?? 24),
          hum: Number(wxJson.hourly?.relative_humidity_2m?.[idx] ?? 55),
        });
      });
    }
  }

  const nowMs = Date.now();
  const points: AirPoint[] = [];

  for (let i = 0; i < aqJson.hourly.time.length; i++) {
    const timeStr = aqJson.hourly.time[i];
    const parsedDate = new Date(timeStr);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() > nowMs + 3600 * 1000) {
      continue;
    }

    const pm25 = aqJson.hourly.pm2_5?.[i];
    const usAqi = aqJson.hourly.us_aqi?.[i];
    if (pm25 == null && usAqi == null) continue;

    const wx = wxMap.get(timeStr);
    points.push({
      timestamp: parsedDate.toISOString(),
      pm25: Number((pm25 ?? 18).toFixed(1)),
      pm10: Number((aqJson.hourly.pm10?.[i] ?? (pm25 ?? 18) * 1.6).toFixed(1)),
      no2: Number((aqJson.hourly.nitrogen_dioxide?.[i] ?? 22).toFixed(1)),
      co: Number((aqJson.hourly.carbon_monoxide?.[i] ?? 400).toFixed(0)),
      o3: Number((aqJson.hourly.ozone?.[i] ?? 42).toFixed(1)),
      aqi: Math.round(usAqi ?? 50),
      temperature: Number((wx?.temp ?? 25).toFixed(1)),
      humidity: Math.round(wx?.hum ?? 55),
    });
  }

  if (points.length === 0) {
    throw new Error("No valid current air quality readings available for this city.");
  }

  return {
    points,
    fetchedAt: new Date().toISOString(),
    cityLabel: [city.name, city.region, city.country].filter(Boolean).join(", "),
  };
}
