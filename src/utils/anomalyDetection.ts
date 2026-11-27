import {
  AirPoint,
  AlertThresholds,
  Anomaly,
  EnergyPoint,
  SeverityLevel,
  WaterPoint,
} from "../types/ecosense";

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function rollingStats(values: number[], idx: number, windowSize = 48): {
  mean: number;
  std: number;
  med: number;
  iqr: number;
  q1: number;
  q3: number;
} {
  const start = Math.max(0, idx - windowSize);
  const end = Math.min(values.length, idx + Math.floor(windowSize / 4));
  const slice = values.slice(start, end).filter((_, offset) => start + offset !== idx);
  if (slice.length < 4) {
    const m = values[idx] ?? 0;
    return { mean: m, std: 1, med: m, iqr: 1, q1: m, q3: m };
  }
  const sorted = [...slice].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length * 0.25)];
  const q3 = sorted[Math.floor(sorted.length * 0.75)];
  const iqr = Math.max(1e-3, q3 - q1);
  const med = median(slice);
  const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
  const variance = slice.reduce((acc, v) => acc + (v - mean) ** 2, 0) / slice.length;
  const std = Math.max(1e-3, Math.sqrt(variance));
  return { mean, std, med, iqr, q1, q3 };
}

function severityRank(s: SeverityLevel): number {
  switch (s) {
    case "Critical":
      return 4;
    case "High":
      return 3;
    case "Medium":
      return 2;
    case "Low":
      return 1;
  }
}

export function detectAirAnomalies(
  air: AirPoint[],
  thresholds: AlertThresholds
): Anomaly[] {
  const anomalies: Anomaly[] = [];
  if (air.length < 6) return anomalies;

  const pm25Series = air.map((d) => d.pm25);
  const aqiSeries = air.map((d) => d.aqi);

  // 1. Sensor dropout / flatline check (4+ consecutive identical non-zero PM2.5 + NO2 readings)
  let flatCount = 1;
  for (let i = 1; i < air.length; i++) {
    if (
      air[i].pm25 === air[i - 1].pm25 &&
      air[i].no2 === air[i - 1].no2 &&
      air[i].pm10 === air[i - 1].pm10
    ) {
      flatCount++;
      if (flatCount === 4) {
        anomalies.push({
          id: `air-dropout-${air[i].timestamp}`,
          domain: "air",
          timestamp: air[i].timestamp,
          metric: "Sensor Stream",
          value: air[i].pm25,
          unit: "µg/m³ (flatline)",
          expectedMin: Math.max(5, Math.round(air[i].pm25 * 0.7)),
          expectedMax: Math.round(air[i].pm25 * 1.3),
          severity: "Medium",
          reason: "Sensor dropout / frozen telemetry: 4+ consecutive identical pollutant readings detected.",
        });
      }
    } else {
      flatCount = 1;
    }
  }

  // 2. Z-score, IQR, and threshold rules on PM2.5 / AQI
  let lastSpikeTime = 0;
  for (let i = 0; i < air.length; i++) {
    const point = air[i];
    const tsMs = new Date(point.timestamp).getTime();
    const pmStats = rollingStats(pm25Series, i, 72);
    const aqiStats = rollingStats(aqiSeries, i, 72);
    const zPm = (point.pm25 - pmStats.mean) / pmStats.std;
    const iqrUpper = pmStats.q3 + 1.8 * pmStats.iqr;

    const isCritical = point.aqi >= thresholds.aqiCritical || (zPm > 3.5 && point.pm25 > thresholds.pm25High * 2);
    const isHigh = !isCritical && (point.aqi >= thresholds.aqiHigh || (zPm > 2.8 && point.pm25 > thresholds.pm25High));
    const isMedium = !isCritical && !isHigh && (point.pm25 > iqrUpper && point.pm25 > thresholds.pm25High * 1.15);

    if (isCritical || isHigh || isMedium) {
      // Cluster spikes within 4 hours so we highlight the peak of each episode
      if (tsMs - lastSpikeTime < 4 * 3600 * 1000) {
        const prev = anomalies[anomalies.length - 1];
        if (prev && prev.domain === "air" && point.pm25 > prev.value) {
          prev.timestamp = point.timestamp;
          prev.value = point.pm25;
          prev.severity = isCritical ? "Critical" : isHigh ? "High" : "Medium";
        }
        continue;
      }

      const severity: SeverityLevel = isCritical ? "Critical" : isHigh ? "High" : "Medium";
      const expectedMin = Math.max(5, Math.round(pmStats.q1));
      const expectedMax = Math.max(expectedMin + 10, Math.round(pmStats.q3 * 1.15));

      anomalies.push({
        id: `air-spike-${point.timestamp}`,
        domain: "air",
        timestamp: point.timestamp,
        metric: point.aqi >= thresholds.aqiHigh ? "US AQI / PM2.5" : "PM2.5",
        value: Number(point.pm25.toFixed(1)),
        unit: "µg/m³",
        expectedMin,
        expectedMax,
        severity,
        reason: `PM2.5 reached ${point.pm25} µg/m³ (AQI ${point.aqi}), exceeding expected rolling range (${expectedMin}–${expectedMax} µg/m³) and WHO 24h guidance.`,
      });
      lastSpikeTime = tsMs;
    } else if (aqiStats.std > 0 && (point.aqi - aqiStats.mean) / aqiStats.std > 3.2 && point.aqi > 110) {
      if (tsMs - lastSpikeTime >= 6 * 3600 * 1000) {
        anomalies.push({
          id: `air-aqi-${point.timestamp}`,
          domain: "air",
          timestamp: point.timestamp,
          metric: "US AQI",
          value: point.aqi,
          unit: "AQI",
          expectedMin: Math.max(10, Math.round(aqiStats.q1)),
          expectedMax: Math.round(aqiStats.q3),
          severity: "Low",
          reason: `Statistical AQI elevation (z-score > 3.2) relative to recent rolling baseline.`,
        });
        lastSpikeTime = tsMs;
      }
    }
  }

  return anomalies;
}

export function detectWaterAnomalies(
  water: WaterPoint[],
  thresholds: AlertThresholds
): Anomaly[] {
  const anomalies: Anomaly[] = [];
  if (water.length < 12) return anomalies;

  const nightValues = water
    .filter((w) => {
      const h = new Date(w.timestamp).getHours();
      return h >= 0 && h <= 4;
    })
    .map((w) => w.liters);

  // Robust baseline using lower 50% of night readings so an ongoing leak doesn't skew baseline
  const sortedNight = [...nightValues].sort((a, b) => a - b);
  const normalNightSample = sortedNight.slice(0, Math.max(5, Math.floor(sortedNight.length * 0.55)));
  const normalNightBaseline = Math.max(1.5, median(normalNightSample));

  const allValues = water.map((w) => w.liters);
  let lastNightAnomalyDay = "";

  for (let i = 0; i < water.length; i++) {
    const pt = water[i];
    const dt = new Date(pt.timestamp);
    const hour = dt.getHours();
    const dayKey = dt.toISOString().slice(0, 10);

    // Night-time leak check (00:00 - 04:59)
    if (hour >= 0 && hour <= 4) {
      const ratio = pt.liters / normalNightBaseline;
      if (ratio >= thresholds.waterNightLeakMultiplier) {
        const severity: SeverityLevel =
          ratio >= thresholds.waterNightLeakMultiplier * 3
            ? "Critical"
            : ratio >= thresholds.waterNightLeakMultiplier * 1.8
            ? "High"
            : "Medium";

        if (dayKey === lastNightAnomalyDay) {
          const prev = anomalies[anomalies.length - 1];
          if (prev && prev.domain === "water" && pt.liters > prev.value) {
            prev.value = pt.liters;
            prev.timestamp = pt.timestamp;
            prev.severity = severity;
          }
          continue;
        }

        anomalies.push({
          id: `water-leak-${pt.timestamp}`,
          domain: "water",
          timestamp: pt.timestamp,
          metric: "Night-Time Flow",
          value: Number(pt.liters.toFixed(1)),
          unit: "L/hr",
          expectedMin: Number((normalNightBaseline * 0.6).toFixed(1)),
          expectedMax: Number((normalNightBaseline * 1.5).toFixed(1)),
          severity,
          reason: `Overnight flow (${pt.liters} L/hr at ${String(hour).padStart(2, "0")}:00) is ${ratio.toFixed(1)}× the quiet night baseline (${normalNightBaseline.toFixed(1)} L/hr), indicating a likely leak.`,
        });
        lastNightAnomalyDay = dayKey;
        continue;
      }
    }

    // Daytime / general surge check via rolling IQR + Z-score
    const stats = rollingStats(allValues, i, 72);
    const z = (pt.liters - stats.mean) / stats.std;
    if (z > 3.2 && pt.liters > stats.q3 + 2 * stats.iqr && pt.liters > 90) {
      anomalies.push({
        id: `water-surge-${pt.timestamp}`,
        domain: "water",
        timestamp: pt.timestamp,
        metric: "Water Consumption",
        value: Number(pt.liters.toFixed(1)),
        unit: "L/hr",
        expectedMin: Math.max(2, Math.round(stats.q1)),
        expectedMax: Math.round(stats.q3 * 1.25),
        severity: pt.liters > stats.mean * 2.6 ? "High" : "Medium",
        reason: `Unusual daytime water surge (${pt.liters} L/hr), well above typical rolling upper range (${Math.round(stats.q3 * 1.25)} L/hr).`,
      });
    }
  }

  return anomalies;
}

export function detectEnergyAnomalies(
  energy: EnergyPoint[],
  thresholds: AlertThresholds
): Anomaly[] {
  const anomalies: Anomaly[] = [];
  if (energy.length < 12) return anomalies;

  const series = energy.map((e) => e.kwh);
  let lastEnergySpikeMs = 0;

  for (let i = 0; i < energy.length; i++) {
    const pt = energy[i];
    const tsMs = new Date(pt.timestamp).getTime();
    const stats = rollingStats(series, i, 72);
    const z = (pt.kwh - stats.mean) / stats.std;
    const ratio = pt.kwh / Math.max(0.5, stats.med);

    if (ratio >= thresholds.energySurgeMultiplier && z > 2.4) {
      if (tsMs - lastEnergySpikeMs < 4 * 3600 * 1000) {
        const prev = anomalies[anomalies.length - 1];
        if (prev && prev.domain === "energy" && pt.kwh > prev.value) {
          prev.value = pt.kwh;
          prev.timestamp = pt.timestamp;
        }
        continue;
      }

      const severity: SeverityLevel =
        ratio >= thresholds.energySurgeMultiplier * 1.6 || z > 4.2
          ? "Critical"
          : ratio >= thresholds.energySurgeMultiplier * 1.2
          ? "High"
          : "Medium";

      anomalies.push({
        id: `energy-surge-${pt.timestamp}`,
        domain: "energy",
        timestamp: pt.timestamp,
        metric: "Power Load",
        value: Number(pt.kwh.toFixed(2)),
        unit: "kWh/hr",
        expectedMin: Number(Math.max(0.3, stats.q1).toFixed(2)),
        expectedMax: Number((stats.q3 * 1.2).toFixed(2)),
        severity,
        reason: `Load surged to ${pt.kwh} kWh/hr (${ratio.toFixed(1)}× rolling median of ${stats.med.toFixed(2)} kWh/hr).`,
      });
      lastEnergySpikeMs = tsMs;
    }
  }

  return anomalies;
}

export function detectAllAnomalies(
  air: AirPoint[],
  water: WaterPoint[],
  energy: EnergyPoint[],
  thresholds: AlertThresholds
): Anomaly[] {
  const all = [
    ...detectAirAnomalies(air, thresholds),
    ...detectWaterAnomalies(water, thresholds),
    ...detectEnergyAnomalies(energy, thresholds),
  ];

  // Sort by recency + severity priority
  return all.sort((a, b) => {
    const timeDiff = new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    if (Math.abs(timeDiff) < 12 * 3600 * 1000) {
      const rankDiff = severityRank(b.severity) - severityRank(a.severity);
      if (rankDiff !== 0) return rankDiff;
    }
    return timeDiff;
  });
}
