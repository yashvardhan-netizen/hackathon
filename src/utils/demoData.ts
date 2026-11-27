import { AirPoint, CityLocation, EnergyPoint, WaterPoint } from "../types/ecosense";

export const DEFAULT_CITY: CityLocation = {
  name: "Gurugram",
  region: "Haryana",
  country: "India",
  latitude: 28.4595,
  longitude: 77.0266,
};

export const PRESET_CITIES: CityLocation[] = [
  DEFAULT_CITY,
  { name: "New Delhi", region: "Delhi", country: "India", latitude: 28.6139, longitude: 77.209 },
  { name: "Bengaluru", region: "Karnataka", country: "India", latitude: 12.9716, longitude: 77.5946 },
  { name: "Mumbai", region: "Maharashtra", country: "India", latitude: 19.076, longitude: 72.8777 },
  { name: "Pune", region: "Maharashtra", country: "India", latitude: 18.5204, longitude: 73.8567 },
  { name: "London", region: "England", country: "United Kingdom", latitude: 51.5074, longitude: -0.1278 },
];

// Deterministic pseudo-random helper so demo anomalies stay consistent and reproducible
function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function computeUsAqiFromPm25(pm25: number): number {
  const bp = [
    [0, 12.0, 0, 50],
    [12.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 150.4, 151, 200],
    [150.5, 250.4, 201, 300],
    [250.5, 500.4, 301, 500],
  ];
  const clamped = Math.max(0, Math.min(500, pm25));
  for (const [cLow, cHigh, iLow, iHigh] of bp) {
    if (clamped <= cHigh) {
      return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (clamped - cLow) + iLow);
    }
  }
  return 400;
}

export interface DemoBundle {
  air: AirPoint[];
  water: WaterPoint[];
  energy: EnergyPoint[];
  generatedAt: string;
}

/**
 * Generates 90 days of hourly environmental data (2,160 points per domain)
 * ending at the current top-of-hour, with deliberate realistic anomalies injected.
 */
export function generateDemoData(citySeedOffset = 0): DemoBundle {
  const now = new Date();
  now.setMinutes(0, 0, 0);
  const totalHours = 90 * 24;
  const startMs = now.getTime() - (totalHours - 1) * 3600 * 1000;

  const air: AirPoint[] = [];
  const water: WaterPoint[] = [];
  const energy: EnergyPoint[] = [];

  for (let i = 0; i < totalHours; i++) {
    const ts = new Date(startMs + i * 3600 * 1000);
    const hour = ts.getHours();
    const dayIdx = Math.floor(i / 24);
    const hoursFromEnd = totalHours - 1 - i;
    const n1 = seededNoise(i + citySeedOffset * 101);
    const n2 = seededNoise(i * 3 + 17 + citySeedOffset * 53);
    const n3 = seededNoise(i * 7 + 41 + citySeedOffset * 29);

    // Diurnal traffic curve (peaks around 9am and 7pm)
    const rushMorning = Math.exp(-Math.pow((hour - 9) / 2.5, 2));
    const rushEvening = Math.exp(-Math.pow((hour - 20) / 3.0, 2));
    const diurnalAir = 0.75 + 0.35 * rushMorning + 0.45 * rushEvening;
    const seasonalWave = 1 + 0.15 * Math.sin((dayIdx / 90) * Math.PI * 2);

    let pm25 = (36 * diurnalAir * seasonalWave) + (n1 - 0.5) * 10;
    let pm10 = pm25 * 1.78 + (n2 - 0.5) * 16;
    let no2 = (28 * (0.65 + 0.6 * rushMorning + 0.5 * rushEvening)) + (n3 - 0.5) * 8;
    let co = 520 + 260 * (rushMorning + rushEvening) + (n1 - 0.5) * 90;
    let o3 = 34 + 38 * Math.exp(-Math.pow((hour - 14) / 3.5, 2)) + (n2 - 0.5) * 8;
    const temperature = 24 + 7 * Math.sin(((hour - 9) / 24) * Math.PI * 2) + (n3 - 0.5) * 1.8;
    const humidity = 56 - 16 * Math.sin(((hour - 9) / 24) * Math.PI * 2) + (n1 - 0.5) * 6;

    // Deliberate Air Anomaly 1: Severe PM2.5 & AQI spike ~52 hours ago (evening crop/traffic inversion)
    if (hoursFromEnd >= 50 && hoursFromEnd <= 54) {
      const intensity = hoursFromEnd === 52 ? 1 : 0.78;
      pm25 = 185 * intensity + n1 * 18;
      pm10 = 310 * intensity + n2 * 24;
      no2 = 96 * intensity + n3 * 12;
      co = 1850 * intensity + n1 * 120;
    }

    // Deliberate Air Anomaly 2: Recent moderate-high evening haze ~6 hours ago
    if (hoursFromEnd >= 5 && hoursFromEnd <= 7) {
      pm25 = 98 + n1 * 14;
      pm10 = 165 + n2 * 18;
    }

    // Deliberate Air Anomaly 3: Sensor dropout / flatline 18 days ago (6 identical hours)
    if (dayIdx === 72 && hour >= 10 && hour <= 15) {
      pm25 = 42.0;
      pm10 = 75.0;
      no2 = 25.0;
      co = 500.0;
      o3 = 38.0;
    }

    const aqi = computeUsAqiFromPm25(pm25);

    air.push({
      timestamp: ts.toISOString(),
      pm25: Number(Math.max(4, pm25).toFixed(1)),
      pm10: Number(Math.max(8, pm10).toFixed(1)),
      no2: Number(Math.max(4, no2).toFixed(1)),
      co: Number(Math.max(150, co).toFixed(0)),
      o3: Number(Math.max(8, o3).toFixed(1)),
      aqi,
      temperature: Number(temperature.toFixed(1)),
      humidity: Number(Math.max(20, Math.min(95, humidity)).toFixed(0)),
    });

    // Water consumption (Liters/hour for a 4-person household / community micro-zone block)
    const isNight = hour >= 0 && hour <= 4;
    const morningPeak = Math.exp(-Math.pow((hour - 7.5) / 1.8, 2));
    const eveningPeak = Math.exp(-Math.pow((hour - 19.5) / 2.2, 2));
    let liters = isNight
      ? 2.8 + n2 * 1.4
      : 16 + 48 * morningPeak + 34 * eveningPeak + (n1 - 0.5) * 8;

    // Deliberate Water Anomaly 1: Active night-time leak over the last 4 nights (hours 1-4 AM)
    if (hoursFromEnd <= 96 && isNight && hour >= 1 && hour <= 4) {
      // Major burst 2 nights ago, steady leak on other recent nights
      const burstNight = hoursFromEnd >= 44 && hoursFromEnd <= 50;
      liters = burstNight ? 46.5 + n1 * 6 : 22.4 + n2 * 4;
    }

    // Deliberate Water Anomaly 2: Midday valve surge 16 days ago
    if (dayIdx === 74 && hour === 14) {
      liters = 168.0;
    }

    water.push({
      timestamp: ts.toISOString(),
      liters: Number(Math.max(1.2, liters).toFixed(1)),
    });

    // Energy consumption (kWh/hour for a smart residential block / campus wing)
    const isPeak = hour >= 9 && hour <= 21;
    const acLoad = 0.8 + 1.4 * Math.exp(-Math.pow((hour - 15) / 3.8, 2));
    const eveningLights = 0.65 * Math.exp(-Math.pow((hour - 20) / 2.5, 2));
    let totalKwh = (isNight ? 0.55 : 1.05) + acLoad + eveningLights + (n3 - 0.5) * 0.35;

    // Deliberate Energy Anomaly 1: HVAC surge 4 days ago at 15:00-17:00
    if (hoursFromEnd >= 98 && hoursFromEnd <= 100) {
      totalKwh = 7.4 + n1 * 0.9;
    }

    // Deliberate Energy Anomaly 2: Overnight equipment load spike 12 days ago at 02:00
    if (dayIdx === 78 && hour === 2) {
      totalKwh = 5.1;
    }

    totalKwh = Number(Math.max(0.3, totalKwh).toFixed(2));
    const hvacShare = isPeak ? 0.48 : 0.32;
    const lightingShare = hour >= 18 || hour <= 6 ? 0.24 : 0.12;
    const appliancesShare = 0.25;
    const otherShare = Math.max(0.05, 1 - hvacShare - lightingShare - appliancesShare);

    energy.push({
      timestamp: ts.toISOString(),
      kwh: totalKwh,
      isPeak,
      hvacKwh: Number((totalKwh * hvacShare).toFixed(2)),
      lightingKwh: Number((totalKwh * lightingShare).toFixed(2)),
      appliancesKwh: Number((totalKwh * appliancesShare).toFixed(2)),
      otherKwh: Number((totalKwh * otherShare).toFixed(2)),
    });
  }

  return {
    air,
    water,
    energy,
    generatedAt: new Date().toISOString(),
  };
}
