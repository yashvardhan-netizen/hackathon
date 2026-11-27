import React, { useMemo, useState } from "react";
import { Cloud, Sliders, Zap } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useEcoSense } from "../context/EcoSenseContext";
import { ECO_THEME } from "../theme/theme";
import { Anomaly } from "../types/ecosense";
import { groupByDay } from "../utils/analytics";
import { Card, CardHeader, ChartMetaFooter } from "../components/ui/Card";
import { EmptyState } from "../components/ui/SkeletonLoader";
import { StatCard } from "../components/ui/StatCard";

export const EnergyPage: React.FC = () => {
  const {
    energyData,
    anomalies,
    setSelectedAnomaly,
    datasetSummary,
    dataSourceLabels,
    lastUpdatedMap,
    dataCleared,
    restoreDemoData,
    settings,
    setSettingsOpen,
  } = useEcoSense();

  const [viewGranularity, setViewGranularity] = useState<"daily" | "hourly">("daily");

  const energyAnomalies = useMemo(
    () => anomalies.filter((a) => a.domain === "energy"),
    [anomalies]
  );

  const anomalyByDay = useMemo(() => {
    const map = new Map<string, Anomaly>();
    for (const a of energyAnomalies) {
      const day = a.timestamp.slice(0, 10);
      if (!map.has(day)) map.set(day, a);
    }
    return map;
  }, [energyAnomalies]);

  const anomalyByTs = useMemo(() => {
    const map = new Map<string, Anomaly>();
    energyAnomalies.forEach((a) => map.set(a.timestamp, a));
    return map;
  }, [energyAnomalies]);

  const chartSeries = useMemo(() => {
    if (viewGranularity === "hourly") {
      return energyData.slice(-168).map((pt) => ({
        key: pt.timestamp,
        label: new Date(pt.timestamp).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          hour: "2-digit",
        }),
        kwh: pt.kwh,
        anomaly: anomalyByTs.get(pt.timestamp) ?? null,
      }));
    }
    return groupByDay(energyData, (e) => e.kwh).map((d) => ({
      key: d.date,
      label: d.date.slice(5),
      kwh: d.total,
      anomaly: anomalyByDay.get(d.date) ?? null,
    }));
  }, [energyData, viewGranularity, anomalyByDay, anomalyByTs]);

  const peakSplitData = useMemo(() => {
    let peak = 0;
    let offPeak = 0;
    for (const pt of energyData) {
      if (pt.isPeak) peak += pt.kwh;
      else offPeak += pt.kwh;
    }
    return [
      { name: "Peak (09:00–21:00)", value: Math.round(peak), color: ECO_THEME.chartPalette.amber },
      { name: "Off-Peak (21:00–09:00)", value: Math.round(offPeak), color: ECO_THEME.chartPalette.teal },
    ];
  }, [energyData]);

  const categoryBreakdown = useMemo(() => {
    const hasCustomCategory = energyData.some((e) => Boolean(e.category));
    if (hasCustomCategory) {
      const map = new Map<string, number>();
      for (const e of energyData) {
        const cat = e.category || "Other";
        map.set(cat, (map.get(cat) ?? 0) + e.kwh);
      }
      return Array.from(map.entries()).map(([name, kwh]) => ({
        name,
        kwh: Number(kwh.toFixed(1)),
      }));
    }

    const totals = energyData.reduce(
      (acc, pt) => {
        acc.hvac += pt.hvacKwh;
        acc.lighting += pt.lightingKwh;
        acc.appliances += pt.appliancesKwh;
        acc.other += pt.otherKwh;
        return acc;
      },
      { hvac: 0, lighting: 0, appliances: 0, other: 0 }
    );
    return [
      { name: "HVAC / Cooling", kwh: Math.round(totals.hvac) },
      { name: "Appliances", kwh: Math.round(totals.appliances) },
      { name: "Lighting", kwh: Math.round(totals.lighting) },
      { name: "Other Loads", kwh: Math.round(totals.other) },
    ];
  }, [energyData]);

  if (dataCleared || energyData.length === 0) {
    return (
      <EmptyState
        title="No energy load telemetry loaded"
        description="Load the demo energy dataset or upload a CSV/Excel electricity log to inspect peak splits, CO₂ footprint, and surges."
        onAction={restoreDemoData}
      />
    );
  }

  const totalKwh = energyData.reduce((a, b) => a + b.kwh, 0);
  const monthlyCo2Kg = Number((datasetSummary.energy.dailyAvgKwh * 30 * settings.co2FactorKgPerKwh).toFixed(1));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F241D] dark:text-[#E6F2ED]">
            Energy Consumption & Carbon Impact
          </h1>
          <p className="mt-1 text-sm text-[#4C6B60] dark:text-[#90AFA3]">
            Peak vs off-peak load profile, appliance breakdown, and CO₂ emissions
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15">
          {(["daily", "hourly"] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setViewGranularity(g)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                viewGranularity === g
                  ? "bg-[#0B2E24] text-white dark:bg-emerald-600"
                  : "text-[#4C6B60] dark:text-[#90AFA3]"
              }`}
            >
              {g === "hourly" ? "7d Hourly" : "90d Daily"}
            </button>
          ))}
        </div>
      </div>

      {/* Energy KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <StatCard
          title="Estimated Daily CO₂ Emissions"
          value={datasetSummary.energy.estimatedDailyCo2Kg}
          decimals={1}
          unit="kg CO₂/day"
          subtitle={`~${monthlyCo2Kg.toLocaleString()} kg CO₂/month`}
          icon={<Cloud className="w-4 h-4" />}
        />

        <StatCard
          title="Peak Load Share (09:00–21:00)"
          value={datasetSummary.energy.peakSharePercent}
          unit="%"
          subtitle={`Daily avg: ${datasetSummary.energy.dailyAvgKwh} kWh · Total: ${Math.round(totalKwh).toLocaleString()} kWh`}
          trendPercent={datasetSummary.energy.trendPercent}
          trendLabel="7d avg"
          invertTrendMeaning
          icon={<Zap className="w-4 h-4" />}
        />

        <div className="bg-white dark:bg-[#111E1A] rounded-[20px] border border-emerald-950/[0.07] dark:border-emerald-200/[0.09] p-5 flex flex-col justify-between shadow-[0_2px_12px_rgba(11,46,36,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#4C6B60] dark:text-[#90AFA3]">
              Grid Emission Factor
            </span>
            <Sliders className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-[28px] font-bold font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]">
              {settings.co2FactorKgPerKwh.toFixed(2)}
            </span>
            <span className="text-xs text-[#567469] dark:text-[#86A498]">kg CO₂ / kWh</span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-[#567469] dark:text-[#86A498]">India CEA grid baseline</span>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
            >
              Edit in Settings
            </button>
          </div>
        </div>
      </div>

      {/* Main Energy Chart */}
      <Card>
        <CardHeader
          title={`Electricity Load (${viewGranularity === "hourly" ? "Hourly kWh" : "Daily kWh"})`}
          subtitle="Click red anomaly markers to diagnose unexpected surges"
        />
        <div className="h-72 px-4">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartSeries}>
              <defs>
                <linearGradient id="energyArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={ECO_THEME.chartPalette.amber} stopOpacity={0.32} />
                  <stop offset="95%" stopColor={ECO_THEME.chartPalette.amber} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={22} />
              <YAxis tick={{ fontSize: 11 }} width={42} />
              <Tooltip />
              <Legend />
              <Area
                type="monotone"
                dataKey="kwh"
                name="Energy (kWh)"
                stroke={ECO_THEME.chartPalette.amber}
                strokeWidth={2.2}
                fill="url(#energyArea)"
                dot={(props) => {
                  const { cx, cy, payload } = props as {
                    cx?: number;
                    cy?: number;
                    payload?: typeof chartSeries[number];
                  };
                  if (!cx || !cy || !payload?.anomaly) return <g key={`e-empty-${cx}-${cy}`} />;
                  return (
                    <circle
                      key={`e-anom-${payload.key}`}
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
              />
              <Brush dataKey="label" height={24} stroke="#D97706" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <ChartMetaFooter
          dataSource={dataSourceLabels.energy}
          lastUpdated={lastUpdatedMap.energy}
          note={`${energyAnomalies.length} energy anomalies detected`}
        />
      </Card>

      {/* Peak vs Off-Peak Donut + Appliance Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader
            title="Peak vs Off-Peak Split"
            subtitle="Share of total kWh consumed during peak tariff hours"
          />
          <div className="h-64 px-4">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={peakSplitData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={4}
                >
                  {peakSplitData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => `${Number(val).toLocaleString()} kWh`} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ChartMetaFooter dataSource={dataSourceLabels.energy} lastUpdated={lastUpdatedMap.energy} />
        </Card>

        <Card className="lg:col-span-7 flex flex-col justify-between">
          <CardHeader
            title="Appliance & Category Breakdown"
            subtitle="Estimated cumulative kWh distribution across load categories"
          />
          <div className="h-64 px-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryBreakdown} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={115} />
                <Tooltip formatter={(val) => `${Number(val).toLocaleString()} kWh`} />
                <Bar
                  dataKey="kwh"
                  name="Consumption (kWh)"
                  fill={ECO_THEME.chartPalette.teal}
                  radius={[0, 8, 8, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ChartMetaFooter dataSource={dataSourceLabels.energy} lastUpdated={lastUpdatedMap.energy} />
        </Card>
      </div>
    </div>
  );
};
