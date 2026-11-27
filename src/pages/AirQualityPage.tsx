import React, { useMemo, useState } from "react";
import { Droplets, Thermometer } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useEcoSense } from "../context/EcoSenseContext";
import { ECO_THEME } from "../theme/theme";
import { Anomaly } from "../types/ecosense";
import { getAqiCategory } from "../utils/analytics";
import { Card, CardHeader, ChartMetaFooter } from "../components/ui/Card";
import { EcoGauge } from "../components/ui/EcoGauge";
import { EmptyState } from "../components/ui/SkeletonLoader";

type TimeRange = "24h" | "7d" | "30d" | "90d";
type PollutantKey = "pm25" | "pm10" | "no2" | "co" | "o3" | "aqi";

const POLLUTANT_META: Record<
  PollutantKey,
  { label: string; unit: string; color: string; guideline?: number }
> = {
  aqi: { label: "US AQI", unit: "AQI", color: ECO_THEME.chartPalette.teal, guideline: 100 },
  pm25: { label: "PM2.5", unit: "µg/m³", color: ECO_THEME.chartPalette.blue, guideline: 15 },
  pm10: { label: "PM10", unit: "µg/m³", color: ECO_THEME.chartPalette.emerald, guideline: 45 },
  no2: { label: "NO₂", unit: "µg/m³", color: ECO_THEME.chartPalette.amber, guideline: 25 },
  o3: { label: "O₃ (Ozone)", unit: "µg/m³", color: ECO_THEME.chartPalette.purple, guideline: 100 },
  co: { label: "CO", unit: "µg/m³", color: ECO_THEME.chartPalette.slate },
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const AirQualityPage: React.FC = () => {
  const {
    airData,
    anomalies,
    setSelectedAnomaly,
    dataSourceLabels,
    lastUpdatedMap,
    dataCleared,
    restoreDemoData,
    settings,
  } = useEcoSense();

  const [range, setRange] = useState<TimeRange>("7d");
  const [pollutant, setPollutant] = useState<PollutantKey>("pm25");
  const [showSecondary, setShowSecondary] = useState(true);

  const airAnomalies = useMemo(
    () => anomalies.filter((a) => a.domain === "air"),
    [anomalies]
  );

  const anomalyByTimestamp = useMemo(() => {
    const map = new Map<string, Anomaly>();
    airAnomalies.forEach((a) => map.set(a.timestamp, a));
    return map;
  }, [airAnomalies]);

  const filteredData = useMemo(() => {
    const hoursMap: Record<TimeRange, number> = {
      "24h": 24,
      "7d": 7 * 24,
      "30d": 30 * 24,
      "90d": 90 * 24,
    };
    const slice = airData.slice(-hoursMap[range]);
    // Downsample gently for 30d/90d while preserving anomaly timestamps
    const step = range === "90d" ? 6 : range === "30d" ? 3 : 1;
    return slice
      .filter((pt, idx) => idx % step === 0 || anomalyByTimestamp.has(pt.timestamp))
      .map((pt) => {
        const dt = new Date(pt.timestamp);
        return {
          ...pt,
          label:
            range === "24h"
              ? dt.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
              : dt.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
          anomaly: anomalyByTimestamp.get(pt.timestamp) ?? null,
        };
      });
  }, [airData, range, anomalyByTimestamp]);

  const latest = airData[airData.length - 1];
  const aqiInfo = getAqiCategory(latest?.aqi ?? 50);

  // Pollutant breakdown vs WHO 24h reference
  const breakdownData = useMemo(() => {
    const recent = airData.slice(-24);
    const avg = (fn: (p: typeof recent[number]) => number) =>
      recent.length ? Number((recent.reduce((a, b) => a + fn(b), 0) / recent.length).toFixed(1)) : 0;

    return [
      { name: "PM2.5", current: avg((p) => p.pm25), guideline: 15, unit: "µg/m³" },
      { name: "PM10", current: avg((p) => p.pm10), guideline: 45, unit: "µg/m³" },
      { name: "NO₂", current: avg((p) => p.no2), guideline: 25, unit: "µg/m³" },
      { name: "O₃", current: avg((p) => p.o3), guideline: 100, unit: "µg/m³" },
    ];
  }, [airData]);

  // Heatmap: Day of Week (0..6) x Hour (0..23)
  const heatmapGrid = useMemo(() => {
    const buckets: Array<Array<{ sum: number; count: number }>> = Array.from({ length: 7 }, () =>
      Array.from({ length: 24 }, () => ({ sum: 0, count: 0 }))
    );
    for (const pt of airData.slice(-30 * 24)) {
      const dt = new Date(pt.timestamp);
      const d = dt.getDay();
      const h = dt.getHours();
      buckets[d][h].sum += pt.aqi;
      buckets[d][h].count += 1;
    }
    return buckets.map((row) =>
      row.map((cell) => (cell.count > 0 ? Math.round(cell.sum / cell.count) : 0))
    );
  }, [airData]);

  if (dataCleared || airData.length === 0) {
    return (
      <EmptyState
        title="No air quality telemetry loaded"
        description="Load the demo air quality series or switch to Live Data to fetch real-time Open-Meteo pollutant readings."
        onAction={restoreDemoData}
      />
    );
  }

  const meta = POLLUTANT_META[pollutant];
  const tempDisplay =
    settings.units === "imperial"
      ? `${((latest.temperature * 9) / 5 + 32).toFixed(1)} °F`
      : `${latest.temperature.toFixed(1)} °C`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F241D] dark:text-[#E6F2ED]">
            Air Quality & Pollutant Telemetry
          </h1>
          <p className="mt-1 text-sm text-[#4C6B60] dark:text-[#90AFA3]">
            Click any red anomaly marker on the chart for a Gemini root-cause diagnosis
          </p>
        </div>

        {/* Time range selector */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15">
          {(["24h", "7d", "30d", "90d"] as TimeRange[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                range === r
                  ? "bg-[#0B2E24] text-white dark:bg-emerald-600"
                  : "text-[#4C6B60] dark:text-[#90AFA3] hover:text-[#0F241D] dark:hover:text-white"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Pollutant selector buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(POLLUTANT_META) as PollutantKey[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setPollutant(key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              pollutant === key
                ? "bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600"
                : "bg-white dark:bg-[#111E1A] text-[#0F241D] dark:text-[#E6F2ED] border-emerald-950/10 dark:border-emerald-200/15 hover:border-teal-600/40"
            }`}
          >
            {POLLUTANT_META[key].label}
          </button>
        ))}
      </div>

      {/* Main Chart + AQI Gauge */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <Card className="xl:col-span-8 flex flex-col justify-between">
          <CardHeader
            title={`${meta.label} Concentration (${range})`}
            subtitle={`Measured in ${meta.unit} · Drag bottom brush to zoom · Click red dots for AI explanation`}
            action={
              <button
                type="button"
                onClick={() => setShowSecondary((v) => !v)}
                className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-950/5 dark:bg-emerald-100/10 text-[#4C6B60] dark:text-[#90AFA3] cursor-pointer"
              >
                {showSecondary ? "Hide WHO guideline" : "Show WHO guideline"}
              </button>
            }
          />
          <div className="h-80 px-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={filteredData}>
                <defs>
                  <linearGradient id="pollGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={meta.color} stopOpacity={0.32} />
                    <stop offset="95%" stopColor={meta.color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={24} />
                <YAxis tick={{ fontSize: 11 }} width={42} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as typeof filteredData[number];
                    return (
                      <div className="p-3 rounded-xl bg-white dark:bg-[#13231E] border border-emerald-950/15 dark:border-emerald-200/15 shadow-lg text-xs space-y-1">
                        <p className="font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
                          {new Date(row.timestamp).toLocaleString()}
                        </p>
                        <p className="font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]">
                          {meta.label}: <strong>{row[pollutant]}</strong> {meta.unit}
                        </p>
                        <p className="font-mono tabular-nums text-[#567469] dark:text-[#86A498]">
                          US AQI: {row.aqi} · PM2.5: {row.pm25} µg/m³
                        </p>
                        {row.anomaly && (
                          <p className="text-red-600 dark:text-red-400 font-semibold pt-1">
                            Anomaly ({row.anomaly.severity}) — Click dot to inspect
                          </p>
                        )}
                      </div>
                    );
                  }}
                />
                <Legend />
                {showSecondary && meta.guideline && (
                  <ReferenceLine
                    y={meta.guideline}
                    stroke="#D97706"
                    strokeDasharray="4 4"
                    label={{ value: "Guideline", position: "insideTopRight", fill: "#D97706", fontSize: 11 }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey={pollutant}
                  name={`${meta.label} (${meta.unit})`}
                  stroke={meta.color}
                  strokeWidth={2.2}
                  fill="url(#pollGrad)"
                  dot={(props) => {
                    const { cx, cy, payload } = props as {
                      cx?: number;
                      cy?: number;
                      payload?: typeof filteredData[number];
                    };
                    if (!cx || !cy || !payload?.anomaly) return <g key={`empty-${cx}-${cy}`} />;
                    return (
                      <circle
                        key={`anom-${payload.timestamp}`}
                        cx={cx}
                        cy={cy}
                        r={6}
                        fill="#DC2626"
                        stroke="#FFFFFF"
                        strokeWidth={2}
                        style={{ cursor: "pointer" }}
                        onClick={() => payload.anomaly && setSelectedAnomaly(payload.anomaly)}
                      />
                    );
                  }}
                  activeDot={{ r: 5 }}
                />
                <Brush dataKey="label" height={24} stroke="#0D9488" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <ChartMetaFooter
            dataSource={dataSourceLabels.air}
            lastUpdated={lastUpdatedMap.air}
            note={`${airAnomalies.length} air anomalies detected`}
          />
        </Card>

        <Card className="xl:col-span-4 p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0F241D] dark:text-[#E6F2ED]">
              Current AQI Gauge
            </h2>
            <p className="text-xs text-[#567469] dark:text-[#86A498]">
              Latest station / Open-Meteo reading
            </p>
          </div>

          <div className="my-4 flex flex-col items-center">
            <EcoGauge
              value={latest.aqi}
              max={300}
              label={aqiInfo.shortLabel}
              sublabel="US AQI scale"
              colorHex={aqiInfo.hex}
              size={180}
            />
            <p className="mt-3 text-xs text-center text-[#4C6B60] dark:text-[#90AFA3] max-w-xs">
              {aqiInfo.advisory}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-emerald-950/[0.06] dark:border-emerald-200/[0.08]">
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512]">
              <Thermometer className="w-4 h-4 text-amber-600" />
              <div>
                <span className="block text-[11px] text-[#567469] dark:text-[#86A498]">Temp</span>
                <span className="text-sm font-bold font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]">
                  {tempDisplay}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512]">
              <Droplets className="w-4 h-4 text-blue-600" />
              <div>
                <span className="block text-[11px] text-[#567469] dark:text-[#86A498]">Humidity</span>
                <span className="text-sm font-bold font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]">
                  {latest.humidity}%
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Pollutant Breakdown vs Guideline + Hourly Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader
            title="24h Pollutant Breakdown"
            subtitle="Average levels vs WHO 24-hour reference (µg/m³)"
          />
          <div className="h-64 px-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={breakdownData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} width={38} />
                <Tooltip />
                <Legend />
                <Bar dataKey="current" name="24h Average" fill={ECO_THEME.chartPalette.teal} radius={[6, 6, 0, 0]} />
                <Bar dataKey="guideline" name="WHO Guidance" fill={ECO_THEME.chartPalette.slate} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ChartMetaFooter dataSource={dataSourceLabels.air} lastUpdated={lastUpdatedMap.air} />
        </Card>

        <Card className="lg:col-span-7 flex flex-col justify-between">
          <CardHeader
            title="AQI Heatmap: Hour of Day × Day of Week"
            subtitle="30-day average AQI pattern showing morning and evening rush peaks"
          />
          <div className="px-6 pb-4 overflow-x-auto">
            <div className="min-w-[540px]">
              <div className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1 text-[10px] font-mono text-[#567469] dark:text-[#86A498] mb-1">
                <div />
                {Array.from({ length: 24 }).map((_, h) => (
                  <div key={h} className="text-center">
                    {h % 3 === 0 ? `${h}` : ""}
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                {heatmapGrid.map((row, dayIdx) => (
                  <div key={DAYS[dayIdx]} className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1 items-center">
                    <span className="text-xs font-medium text-[#4C6B60] dark:text-[#90AFA3]">
                      {DAYS[dayIdx]}
                    </span>
                    {row.map((val, hr) => {
                      const bg =
                        val === 0
                          ? "bg-slate-200 dark:bg-slate-800"
                          : val <= 50
                          ? "bg-emerald-400/80 dark:bg-emerald-600/75"
                          : val <= 100
                          ? "bg-teal-400/80 dark:bg-teal-600/80"
                          : val <= 150
                          ? "bg-amber-400/90 dark:bg-amber-600/85"
                          : "bg-red-500/90 dark:bg-red-600/90";
                      return (
                        <div
                          key={hr}
                          title={`${DAYS[dayIdx]} ${String(hr).padStart(2, "0")}:00 — Avg AQI ${val}`}
                          className={`h-6 rounded-[4px] ${bg} transition-opacity hover:opacity-80`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[#567469] dark:text-[#86A498]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-emerald-400 inline-block" /> Good (≤50)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-teal-400 inline-block" /> Moderate (51–100)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-amber-400 inline-block" /> Sensitive (101–150)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-red-500 inline-block" /> Unhealthy (&gt;150)
                </span>
              </div>
            </div>
          </div>
          <ChartMetaFooter dataSource={dataSourceLabels.air} lastUpdated={lastUpdatedMap.air} />
        </Card>
      </div>
    </div>
  );
};
