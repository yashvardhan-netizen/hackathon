import React, { useMemo } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Droplets,
  ShieldAlert,
  Wind,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useEcoSense } from "../context/EcoSenseContext";
import { ECO_THEME } from "../theme/theme";
import { getAqiCategory, groupByDay } from "../utils/analytics";
import { SeverityBadge } from "../components/ui/Badge";
import { Card, CardHeader, ChartMetaFooter } from "../components/ui/Card";
import { EcoGauge } from "../components/ui/EcoGauge";
import { EmptyState } from "../components/ui/SkeletonLoader";
import { StatCard } from "../components/ui/StatCard";

export const DashboardPage: React.FC = () => {
  const {
    airData,
    waterData,
    energyData,
    anomalies,
    ecoScores,
    datasetSummary,
    dataSourceLabels,
    lastUpdatedMap,
    setSelectedAnomaly,
    setActivePage,
    dataCleared,
    restoreDemoData,
    settings,
  } = useEcoSense();

  const aqiInfo = getAqiCategory(datasetSummary.air.latestAqi);

  // Critical first, then High, Medium, Low
  const rankedAlerts = useMemo(() => {
    const order = { Critical: 0, High: 1, Medium: 2, Low: 3 };
    return [...anomalies]
      .sort((a, b) => {
        const diff = order[a.severity] - order[b.severity];
        if (diff !== 0) return diff;
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      })
      .slice(0, 6);
  }, [anomalies]);

  const airMiniSeries = useMemo(
    () =>
      airData.slice(-48).map((p) => ({
        label: new Date(p.timestamp).toLocaleTimeString(undefined, { hour: "2-digit" }),
        value: p.aqi,
      })),
    [airData]
  );

  const waterMiniSeries = useMemo(
    () =>
      groupByDay(waterData, (w) => w.liters)
        .slice(-14)
        .map((d) => ({ label: d.date.slice(5), value: d.total })),
    [waterData]
  );

  const energyMiniSeries = useMemo(
    () =>
      groupByDay(energyData, (e) => e.kwh)
        .slice(-14)
        .map((d) => ({ label: d.date.slice(5), value: d.total })),
    [energyData]
  );

  const top3Actions = useMemo(() => {
    const recs: Array<{ title: string; impact: string; domain: string; page: "air" | "water" | "energy" | "actions" }> = [];
    if (datasetSummary.water.estimatedLeakLitersPerDay > 30) {
      recs.push({
        title: "Inspect overnight water fixtures & main valve",
        impact: `Save ~${datasetSummary.water.estimatedLeakLitersPerDay.toLocaleString()} L/day`,
        domain: "Water",
        page: "water",
      });
    }
    if (datasetSummary.air.latestAqi > 100) {
      recs.push({
        title: "Shift outdoor exercise indoors & seal draft windows during peak hours",
        impact: "Reduces PM2.5 exposure by 35–50%",
        domain: "Air",
        page: "air",
      });
    }
    if (datasetSummary.energy.peakSharePercent > 52) {
      recs.push({
        title: "Shift heavy appliances & HVAC pre-cooling outside 09:00–21:00 peak",
        impact: `Cut peak CO₂ (${datasetSummary.energy.estimatedDailyCo2Kg} kg/day avg)`,
        domain: "Energy",
        page: "energy",
      });
    }
    while (recs.length < 3) {
      recs.push({
        title: "Run the interactive What-If Simulator to plan weekly reductions",
        impact: "Boost Eco Health Score by +8–14 pts",
        domain: "Action Plan",
        page: "actions",
      });
    }
    return recs.slice(0, 3);
  }, [datasetSummary]);

  if (dataCleared) {
    return (
      <EmptyState
        title="No active environmental dataset"
        description="Your session datasets are currently cleared. Restore the built-in 90-day demo dataset or upload your own CSV/Excel measurements."
        onAction={restoreDemoData}
        actionLabel="Load demo data"
      />
    );
  }

  const unitWater = settings.units === "imperial" ? "gal" : "L";
  const waterMultiplier = settings.units === "imperial" ? 0.264172 : 1;

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F241D] dark:text-[#E6F2ED]">
            Community Environmental Dashboard
          </h1>
          <p className="mt-1 text-sm text-[#4C6B60] dark:text-[#90AFA3]">
            {datasetSummary.locationName} · Real-time air, water, and energy intelligence
          </p>
        </div>
      </div>

      {/* Health Advisory Banner */}
      <div
        role="status"
        className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 rounded-2xl border ${aqiInfo.bgClass}`}
      >
        <div className="flex items-center gap-3">
          {aqiInfo.isUnhealthy ? (
            <ShieldAlert className={`w-5 h-5 shrink-0 ${aqiInfo.colorClass}`} aria-hidden="true" />
          ) : (
            <CheckCircle2 className={`w-5 h-5 shrink-0 ${aqiInfo.colorClass}`} aria-hidden="true" />
          )}
          <div className="text-sm">
            <span className={`font-bold ${aqiInfo.colorClass}`}>
              AQI {datasetSummary.air.latestAqi} ({aqiInfo.label}):{" "}
            </span>
            <span className="text-[#0F241D] dark:text-[#E6F2ED]">{aqiInfo.advisory}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActivePage("air")}
          className="text-xs font-semibold text-[#0F241D] dark:text-[#E6F2ED] underline-offset-4 hover:underline whitespace-nowrap cursor-pointer"
        >
          View air breakdown →
        </button>
      </div>

      {/* Eco Health Score + 4 KPI Stat Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <Card className="xl:col-span-4 p-6 flex flex-col justify-between" id="tour-eco-score">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                Eco Health Score
              </h2>
              <p className="text-xs text-[#567469] dark:text-[#86A498]">
                Composite sustainability & exposure index
              </p>
            </div>
            <Activity className="w-5 h-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          </div>

          <div className="my-4 flex items-center justify-center">
            <EcoGauge
              value={ecoScores.overall}
              label="Overall"
              sublabel="out of 100"
              size={172}
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-emerald-950/[0.06] dark:border-emerald-200/[0.08]">
            {[
              { label: "Air", score: ecoScores.air },
              { label: "Water", score: ecoScores.water },
              { label: "Energy", score: ecoScores.energy },
            ].map((sub) => (
              <div key={sub.label} className="text-center">
                <span className="block text-xs text-[#567469] dark:text-[#86A498]">
                  {sub.label}
                </span>
                <span className="mt-0.5 block text-base font-bold font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]">
                  {sub.score}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <div className="xl:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <StatCard
            title="Current Air Quality (US AQI)"
            value={datasetSummary.air.latestAqi}
            unit="AQI"
            statusText={aqiInfo.label}
            statusColorClass={aqiInfo.colorClass}
            trendPercent={datasetSummary.air.trendPercent}
            trendLabel="24h PM2.5"
            invertTrendMeaning
            icon={<Wind className="w-4 h-4" />}
            onClick={() => setActivePage("air")}
          />

          <StatCard
            title="Water Used Today"
            value={Math.round(datasetSummary.water.todayLiters * waterMultiplier)}
            unit={unitWater}
            subtitle={`Avg: ${Math.round(datasetSummary.water.dailyAvgLiters * waterMultiplier).toLocaleString()} ${unitWater}/day`}
            trendPercent={datasetSummary.water.trendPercent}
            trendLabel="7d avg"
            invertTrendMeaning
            icon={<Droplets className="w-4 h-4" />}
            onClick={() => setActivePage("water")}
          />

          <StatCard
            title="Energy Used Today"
            value={datasetSummary.energy.todayKwh}
            decimals={1}
            unit="kWh"
            subtitle={`Avg: ${datasetSummary.energy.dailyAvgKwh} kWh/day`}
            trendPercent={datasetSummary.energy.trendPercent}
            trendLabel="7d avg"
            invertTrendMeaning
            icon={<Zap className="w-4 h-4" />}
            onClick={() => setActivePage("energy")}
          />

          <StatCard
            title="Active Anomalies & Alerts"
            value={anomalies.length}
            unit="detected"
            statusText={`${anomalies.filter((a) => a.severity === "Critical").length} Critical · ${anomalies.filter((a) => a.severity === "High").length} High`}
            statusColorClass={
              anomalies.some((a) => a.severity === "Critical")
                ? "text-red-700 dark:text-red-400"
                : "text-amber-700 dark:text-amber-400"
            }
            icon={<AlertTriangle className="w-4 h-4" />}
            onClick={() => anomalies[0] && setSelectedAnomaly(anomalies[0])}
          />
        </div>
      </div>

      {/* Live Alerts Feed + Top 3 Recommended Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 flex flex-col">
          <CardHeader
            title="Live Alerts & Anomaly Feed"
            subtitle="Ordered critical-first · Click any alert for Gemini root-cause analysis"
            action={
              <span className="text-xs font-mono tabular-nums text-[#567469] dark:text-[#86A498]">
                {anomalies.length} total
              </span>
            }
          />
          <div className="px-6 pb-5 divide-y divide-emerald-950/[0.06] dark:divide-emerald-200/[0.07]">
            {rankedAlerts.map((alert) => (
              <button
                key={alert.id}
                type="button"
                onClick={() => setSelectedAnomaly(alert)}
                className="w-full py-3.5 text-left flex items-start justify-between gap-3 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={alert.severity} />
                    <span className="text-xs font-semibold text-[#0F241D] dark:text-[#E6F2ED] capitalize">
                      {alert.domain} · {alert.metric}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-red-700 dark:text-red-400 font-semibold">
                      {alert.value} {alert.unit}
                    </span>
                  </div>
                  <p className="text-xs text-[#4C6B60] dark:text-[#90AFA3] line-clamp-2">
                    {alert.reason}
                  </p>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#567469] dark:text-[#86A498] shrink-0 pt-0.5">
                  {new Date(alert.timestamp).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              </button>
            ))}
            {rankedAlerts.length === 0 && (
              <p className="py-8 text-center text-sm text-[#567469] dark:text-[#86A498]">
                All metrics are within expected baselines.
              </p>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <CardHeader
              title="Top 3 Recommended Actions"
              subtitle="Highest-leverage steps based on current readings"
            />
            <div className="px-6 space-y-3 pb-4">
              {top3Actions.map((rec, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActivePage(rec.page)}
                  className="w-full text-left p-3.5 rounded-2xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08] hover:border-emerald-600/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <span>0{idx + 1}. {rec.domain}</span>
                    <span className="tabular-nums">{rec.impact}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
                    {rec.title}
                  </p>
                </button>
              ))}
            </div>
          </div>
          <div className="px-6 pb-5">
            <button
              type="button"
              onClick={() => setActivePage("actions")}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0B2E24] hover:bg-[#114234] dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <span>Open full Action Plan & Simulator</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </Card>
      </div>

      {/* Mini Trend Charts for Each Domain */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Air Mini Trend */}
        <Card hoverLift>
          <CardHeader
            title="Air Quality Trend (48h)"
            subtitle="Hourly US AQI"
            action={
              <button
                type="button"
                onClick={() => setActivePage("air")}
                className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              >
                Explore
              </button>
            }
          />
          <div className="h-44 px-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={airMiniSeries}>
                <defs>
                  <linearGradient id="airGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={ECO_THEME.chartPalette.teal} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={ECO_THEME.chartPalette.teal} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 11 }} width={34} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="value"
                  name="US AQI"
                  stroke={ECO_THEME.chartPalette.teal}
                  strokeWidth={2}
                  fill="url(#airGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <ChartMetaFooter dataSource={dataSourceLabels.air} lastUpdated={lastUpdatedMap.air} />
        </Card>

        {/* Water Mini Trend */}
        <Card hoverLift>
          <CardHeader
            title="Water Use Trend (14d)"
            subtitle={`Daily consumption (${unitWater})`}
            action={
              <button
                type="button"
                onClick={() => setActivePage("water")}
                className="text-xs font-semibold text-blue-700 dark:text-blue-300 hover:underline cursor-pointer"
              >
                Explore
              </button>
            }
          />
          <div className="h-44 px-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={waterMiniSeries}>
                <defs>
                  <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={ECO_THEME.chartPalette.blue} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={ECO_THEME.chartPalette.blue} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 11 }} width={40} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="value"
                  name={`Water (${unitWater})`}
                  stroke={ECO_THEME.chartPalette.blue}
                  strokeWidth={2}
                  fill="url(#waterGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <ChartMetaFooter dataSource={dataSourceLabels.water} lastUpdated={lastUpdatedMap.water} />
        </Card>

        {/* Energy Mini Trend */}
        <Card hoverLift>
          <CardHeader
            title="Energy Load Trend (14d)"
            subtitle="Daily consumption (kWh)"
            action={
              <button
                type="button"
                onClick={() => setActivePage("energy")}
                className="text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
              >
                Explore
              </button>
            }
          />
          <div className="h-44 px-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={energyMiniSeries}>
                <defs>
                  <linearGradient id="energyGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={ECO_THEME.chartPalette.amber} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={ECO_THEME.chartPalette.amber} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                <YAxis tick={{ fontSize: 11 }} width={36} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="value"
                  name="Energy (kWh)"
                  stroke={ECO_THEME.chartPalette.amber}
                  strokeWidth={2}
                  fill="url(#energyGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <ChartMetaFooter dataSource={dataSourceLabels.energy} lastUpdated={lastUpdatedMap.energy} />
        </Card>
      </div>
    </div>
  );
};
