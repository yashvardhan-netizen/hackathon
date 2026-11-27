import {
  AirPoint,
  Anomaly,
  DatasetSummary,
  EcoScores,
  EcoSettings,
  EnergyPoint,
  ForecastPoint,
  WaterPoint,
} from "../types/ecosense";

export interface AqiCategoryInfo {
  label: string;
  shortLabel: string;
  colorClass: string;
  bgClass: string;
  hex: string;
  advisory: string;
  isUnhealthy: boolean;
}

export function getAqiCategory(aqi: number): AqiCategoryInfo {
  if (aqi <= 50) {
    return {
      label: "Good",
      shortLabel: "Good",
      colorClass: "text-emerald-700 dark:text-emerald-300",
      bgClass: "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/70",
      hex: "#16A34A",
      advisory: "Air quality is satisfactory. Outdoor activities and exercise are safe for everyone.",
      isUnhealthy: false,
    };
  }
  if (aqi <= 100) {
    return {
      label: "Moderate",
      shortLabel: "Moderate",
      colorClass: "text-teal-700 dark:text-teal-300",
      bgClass: "bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800/70",
      hex: "#0D9488",
      advisory: "Air quality is acceptable. Unusually sensitive individuals should monitor symptoms during prolonged outdoor exertion.",
      isUnhealthy: false,
    };
  }
  if (aqi <= 150) {
    return {
      label: "Unhealthy for Sensitive Groups",
      shortLabel: "Sensitive",
      colorClass: "text-amber-700 dark:text-amber-300",
      bgClass: "bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/70",
      hex: "#D97706",
      advisory: "Sensitive groups (children, older adults, asthma/heart conditions) should reduce prolonged outdoor exertion.",
      isUnhealthy: true,
    };
  }
  if (aqi <= 200) {
    return {
      label: "Unhealthy",
      shortLabel: "Unhealthy",
      colorClass: "text-orange-700 dark:text-orange-300",
      bgClass: "bg-orange-50 dark:bg-orange-950/60 border-orange-200 dark:border-orange-800/70",
      hex: "#EA580C",
      advisory: "AQI is Unhealthy: sensitive groups should avoid outdoor exercise, and everyone should limit heavy exertion outdoors.",
      isUnhealthy: true,
    };
  }
  if (aqi <= 300) {
    return {
      label: "Very Unhealthy",
      shortLabel: "Very Unhealthy",
      colorClass: "text-red-700 dark:text-red-300",
      bgClass: "bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800/70",
      hex: "#DC2626",
      advisory: "Health alert: everyone may experience respiratory effects. Stay indoors with filtration if possible.",
      isUnhealthy: true,
    };
  }
  return {
    label: "Hazardous",
    shortLabel: "Hazardous",
    colorClass: "text-rose-800 dark:text-rose-300",
    bgClass: "bg-rose-50 dark:bg-rose-950/70 border-rose-300 dark:border-rose-800",
    hex: "#9F1239",
    advisory: "Hazardous air quality: avoid all outdoor physical activity and keep windows sealed.",
    isUnhealthy: true,
  };
}

export function groupByDay<T extends { timestamp: string }>(
  items: T[],
  extractor: (item: T) => number
): Array<{ date: string; total: number; avg: number; count: number }> {
  const map = new Map<string, { sum: number; count: number }>();
  for (const item of items) {
    const day = item.timestamp.slice(0, 10);
    const val = extractor(item);
    const prev = map.get(day) ?? { sum: 0, count: 0 };
    prev.sum += val;
    prev.count += 1;
    map.set(day, prev);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, { sum, count }]) => ({
      date,
      total: Number(sum.toFixed(1)),
      avg: Number((sum / Math.max(1, count)).toFixed(1)),
      count,
    }));
}

export function compute7DayForecast(
  dailySeries: Array<{ date: string; value: number }>
): ForecastPoint[] {
  const recent = dailySeries.slice(-14);
  if (recent.length < 3) return [];

  const n = recent.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += recent[i].value;
    sumXY += i * recent[i].value;
    sumXX += i * i;
  }

  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  // Moving average anchor of last 5 days
  const last5 = recent.slice(-5);
  const ma5 = last5.reduce((a, b) => a + b.value, 0) / last5.length;

  // Residual std for confidence band
  const residuals = recent.map((p, idx) => p.value - (intercept + slope * idx));
  const resStd = Math.sqrt(
    residuals.reduce((a, b) => a + b * b, 0) / Math.max(1, residuals.length)
  );

  const out: ForecastPoint[] = recent.map((p) => ({
    date: p.date.slice(5),
    actual: Number(p.value.toFixed(1)),
  }));

  const lastDate = new Date(recent[recent.length - 1].date + "T00:00:00Z");
  for (let h = 1; h <= 7; h++) {
    const fDate = new Date(lastDate.getTime() + h * 86400 * 1000);
    const regPred = intercept + slope * (n - 1 + h);
    // Blend linear regression with dampened 5-day moving average to prevent runaway slopes
    const blended = Math.max(0, 0.55 * regPred + 0.45 * (ma5 + slope * h * 0.5));
    const spread = Math.max(blended * 0.08, resStd * (0.7 + h * 0.14));

    out.push({
      date: fDate.toISOString().slice(5, 10),
      forecast: Number(blended.toFixed(1)),
      lower: Number(Math.max(0, blended - spread).toFixed(1)),
      upper: Number((blended + spread).toFixed(1)),
    });
  }

  return out;
}

export function computeEcoScores(
  air: AirPoint[],
  water: WaterPoint[],
  energy: EnergyPoint[],
  anomalies: Anomaly[]
): EcoScores {
  const recentAir = air.slice(-24);
  const avgAqi =
    recentAir.length > 0
      ? recentAir.reduce((a, b) => a + b.aqi, 0) / recentAir.length
      : 60;
  const airAnoms = anomalies.filter((a) => a.domain === "air").slice(0, 5);
  const airPenalty = airAnoms.reduce(
    (acc, a) => acc + (a.severity === "Critical" ? 7 : a.severity === "High" ? 4 : 2),
    0
  );
  const airScore = Math.max(12, Math.min(99, Math.round(100 - (avgAqi / 3.0) - airPenalty)));

  // Water score based on night leak ratio and anomalies
  const nightRows = water.slice(-72).filter((w) => {
    const h = new Date(w.timestamp).getHours();
    return h >= 0 && h <= 4;
  });
  const recentNightAvg =
    nightRows.length > 0
      ? nightRows.reduce((a, b) => a + b.liters, 0) / nightRows.length
      : 4;
  const waterAnoms = anomalies.filter((a) => a.domain === "water").slice(0, 5);
  const leakPenalty = Math.max(0, (recentNightAvg - 5) * 1.4);
  const waterAnomPenalty = waterAnoms.reduce(
    (acc, a) => acc + (a.severity === "Critical" ? 8 : a.severity === "High" ? 5 : 2),
    0
  );
  const waterScore = Math.max(18, Math.min(99, Math.round(94 - leakPenalty - waterAnomPenalty)));

  // Energy score based on peak share and surge anomalies
  const recentEnergy = energy.slice(-168);
  const totalKwh = recentEnergy.reduce((a, b) => a + b.kwh, 0) || 1;
  const peakKwh = recentEnergy.filter((e) => e.isPeak).reduce((a, b) => a + b.kwh, 0);
  const peakShare = (peakKwh / totalKwh) * 100;
  const energyAnoms = anomalies.filter((a) => a.domain === "energy").slice(0, 5);
  const energyAnomPenalty = energyAnoms.reduce(
    (acc, a) => acc + (a.severity === "Critical" ? 8 : a.severity === "High" ? 5 : 2),
    0
  );
  const energyScore = Math.max(
    20,
    Math.min(99, Math.round(98 - Math.max(0, peakShare - 50) * 0.65 - energyAnomPenalty))
  );

  const overall = Math.round(airScore * 0.4 + waterScore * 0.3 + energyScore * 0.3);
  return { overall, air: airScore, water: waterScore, energy: energyScore };
}

export function buildDatasetSummary(params: {
  locationName: string;
  dataSourceLabel: string;
  lastUpdated: string;
  air: AirPoint[];
  water: WaterPoint[];
  energy: EnergyPoint[];
  anomalies: Anomaly[];
  settings: EcoSettings;
}): DatasetSummary {
  const { locationName, dataSourceLabel, lastUpdated, air, water, energy, anomalies, settings } =
    params;

  const ecoScores = computeEcoScores(air, water, energy, anomalies);

  // Air stats
  const recentAir24 = air.slice(-24);
  const prevAir24 = air.slice(-48, -24);
  const latestAir = air[air.length - 1] ?? {
    aqi: 50,
    pm25: 15,
    pm10: 30,
    no2: 20,
    o3: 35,
    co: 400,
  };
  const avgPm25 =
    recentAir24.length > 0
      ? recentAir24.reduce((a, b) => a + b.pm25, 0) / recentAir24.length
      : latestAir.pm25;
  const prevAvgPm25 =
    prevAir24.length > 0
      ? prevAir24.reduce((a, b) => a + b.pm25, 0) / prevAir24.length
      : avgPm25;
  const airTrend = prevAvgPm25 > 0 ? ((avgPm25 - prevAvgPm25) / prevAvgPm25) * 100 : 0;

  const airDaily = groupByDay(air, (p) => p.aqi).map((d) => ({ date: d.date, value: d.avg }));
  const airForecast = compute7DayForecast(airDaily)
    .filter((f) => f.forecast !== undefined)
    .map((f) => f.forecast as number);

  // Water stats
  const waterDaily = groupByDay(water, (w) => w.liters);
  const todayWater = waterDaily[waterDaily.length - 1]?.total ?? 0;
  const dailyAvgWater =
    waterDaily.length > 0
      ? waterDaily.reduce((a, b) => a + b.total, 0) / waterDaily.length
      : 0;
  const prev7Water = waterDaily.slice(-14, -7);
  const last7Water = waterDaily.slice(-7);
  const avgLast7W =
    last7Water.reduce((a, b) => a + b.total, 0) / Math.max(1, last7Water.length);
  const avgPrev7W =
    prev7Water.reduce((a, b) => a + b.total, 0) / Math.max(1, prev7Water.length);
  const waterTrend = avgPrev7W > 0 ? ((avgLast7W - avgPrev7W) / avgPrev7W) * 100 : 0;

  const recentNight = water.slice(-72).filter((w) => {
    const h = new Date(w.timestamp).getHours();
    return h >= 0 && h <= 4;
  });
  const nightBaseline =
    recentNight.length > 0
      ? recentNight.reduce((a, b) => a + b.liters, 0) / recentNight.length
      : 3;

  const allNightSorted = water
    .filter((w) => {
      const h = new Date(w.timestamp).getHours();
      return h >= 0 && h <= 4;
    })
    .map((w) => w.liters)
    .sort((a, b) => a - b);
  const normalNight =
    allNightSorted.length > 0 ? allNightSorted[Math.floor(allNightSorted.length * 0.25)] : 3;
  const leakPerHr = Math.max(0, nightBaseline - normalNight);
  const estimatedLeakLitersPerDay = Math.round(leakPerHr * 24);

  const waterForecast = compute7DayForecast(
    waterDaily.map((d) => ({ date: d.date, value: d.total }))
  )
    .filter((f) => f.forecast !== undefined)
    .map((f) => f.forecast as number);

  // Energy stats
  const energyDaily = groupByDay(energy, (e) => e.kwh);
  const todayKwh = energyDaily[energyDaily.length - 1]?.total ?? 0;
  const dailyAvgKwh =
    energyDaily.length > 0
      ? energyDaily.reduce((a, b) => a + b.total, 0) / energyDaily.length
      : 0;
  const last7E = energyDaily.slice(-7);
  const prev7E = energyDaily.slice(-14, -7);
  const avgLast7E = last7E.reduce((a, b) => a + b.total, 0) / Math.max(1, last7E.length);
  const avgPrev7E = prev7E.reduce((a, b) => a + b.total, 0) / Math.max(1, prev7E.length);
  const energyTrend = avgPrev7E > 0 ? ((avgLast7E - avgPrev7E) / avgPrev7E) * 100 : 0;

  const totalEnergySum = energy.reduce((a, b) => a + b.kwh, 0) || 1;
  const peakEnergySum = energy.filter((e) => e.isPeak).reduce((a, b) => a + b.kwh, 0);
  const peakSharePercent = Math.round((peakEnergySum / totalEnergySum) * 100);

  const energyForecast = compute7DayForecast(
    energyDaily.map((d) => ({ date: d.date, value: d.total }))
  )
    .filter((f) => f.forecast !== undefined)
    .map((f) => f.forecast as number);

  return {
    locationName,
    dataSourceLabel,
    lastUpdated,
    ecoScores,
    air: {
      latestAqi: latestAir.aqi,
      category: getAqiCategory(latestAir.aqi).label,
      avgPm25: Number(avgPm25.toFixed(1)),
      maxPm25: Number(Math.max(...recentAir24.map((a) => a.pm25), latestAir.pm25).toFixed(1)),
      avgPm10: Number(
        (
          recentAir24.reduce((a, b) => a + b.pm10, 0) / Math.max(1, recentAir24.length)
        ).toFixed(1)
      ),
      avgNo2: Number(
        (
          recentAir24.reduce((a, b) => a + b.no2, 0) / Math.max(1, recentAir24.length)
        ).toFixed(1)
      ),
      avgO3: Number(
        (
          recentAir24.reduce((a, b) => a + b.o3, 0) / Math.max(1, recentAir24.length)
        ).toFixed(1)
      ),
      avgCo: Number(
        (
          recentAir24.reduce((a, b) => a + b.co, 0) / Math.max(1, recentAir24.length)
        ).toFixed(0)
      ),
      trendPercent: Number(airTrend.toFixed(1)),
      forecast7dAqi: airForecast,
    },
    water: {
      todayLiters: Math.round(todayWater),
      dailyAvgLiters: Math.round(dailyAvgWater),
      nightBaselineLitersPerHr: Number(nightBaseline.toFixed(1)),
      normalNightBaselineLitersPerHr: Number(normalNight.toFixed(1)),
      estimatedLeakLitersPerDay,
      trendPercent: Number(waterTrend.toFixed(1)),
      forecast7dLiters: waterForecast,
    },
    energy: {
      todayKwh: Number(todayKwh.toFixed(1)),
      dailyAvgKwh: Number(dailyAvgKwh.toFixed(1)),
      peakSharePercent,
      co2FactorKgPerKwh: settings.co2FactorKgPerKwh,
      estimatedDailyCo2Kg: Number((dailyAvgKwh * settings.co2FactorKgPerKwh).toFixed(1)),
      trendPercent: Number(energyTrend.toFixed(1)),
      forecast7dKwh: energyForecast,
    },
    topAnomalies: anomalies.slice(0, 8).map((a) => ({
      domain: a.domain,
      timestamp: a.timestamp,
      metric: a.metric,
      value: a.value,
      unit: a.unit,
      expectedRange: `${a.expectedMin}–${a.expectedMax} ${a.unit}`,
      severity: a.severity,
      reason: a.reason,
    })),
    totalAnomalies: anomalies.length,
  };
}

export interface WhatIfInputs {
  acReductionPercent: number; // 0 - 50
  fixWaterLeak: boolean;
  switchToLedPercent: number; // 0 - 100
  publicTransitDaysPerWeek: number; // 0 - 7
}

export interface WhatIfImpact {
  litersSavedPerMonth: number;
  kwhSavedPerMonth: number;
  co2SavedKgPerMonth: number;
  moneySavedInrPerMonth: number;
  projectedEcoScore: number;
  scoreGain: number;
}

export function calculateWhatIfSavings(
  inputs: WhatIfInputs,
  summary: DatasetSummary
): WhatIfImpact {
  const monthlyWaterLeakSaved = inputs.fixWaterLeak
    ? Math.max(1200, summary.water.estimatedLeakLitersPerDay * 30)
    : 0;

  const monthlyKwh = summary.energy.dailyAvgKwh * 30;
  const hvacShare = 0.44;
  const lightingShare = 0.16;

  const acSavedKwh = monthlyKwh * hvacShare * (inputs.acReductionPercent / 100);
  const ledSavedKwh = monthlyKwh * lightingShare * 0.55 * (inputs.switchToLedPercent / 100);
  const kwhSavedPerMonth = Math.round(acSavedKwh + ledSavedKwh);

  // Commute CO2 (~2.4 kg CO2 saved per round-trip car trip replaced with transit)
  const transitCo2PerMonth = inputs.publicTransitDaysPerWeek * 4.3 * 2.4;
  const energyCo2Saved = kwhSavedPerMonth * summary.energy.co2FactorKgPerKwh;
  const co2SavedKgPerMonth = Number((energyCo2Saved + transitCo2PerMonth).toFixed(1));

  // Cost: ~₹7.5 per kWh + ~₹0.06 per liter water tariff + ~₹110 fuel per transit day
  const moneySavedInrPerMonth = Math.round(
    kwhSavedPerMonth * 7.5 +
      monthlyWaterLeakSaved * 0.06 +
      inputs.publicTransitDaysPerWeek * 4.3 * 110
  );

  const rawLift =
    (inputs.fixWaterLeak ? 5 : 0) +
    Math.round(inputs.acReductionPercent * 0.14) +
    Math.round(inputs.switchToLedPercent * 0.03) +
    Math.round(inputs.publicTransitDaysPerWeek * 0.7);

  const projectedEcoScore = Math.min(99, summary.ecoScores.overall + rawLift);
  const scoreGain = projectedEcoScore - summary.ecoScores.overall;

  return {
    litersSavedPerMonth: Math.round(monthlyWaterLeakSaved),
    kwhSavedPerMonth,
    co2SavedKgPerMonth,
    moneySavedInrPerMonth,
    projectedEcoScore,
    scoreGain,
  };
}
