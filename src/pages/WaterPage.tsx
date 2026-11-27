import React, { useMemo, useState } from "react";
import { Droplets, PiggyBank, Wrench } from "lucide-react";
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
import { groupByDay } from "../utils/analytics";
import { Card, CardHeader, ChartMetaFooter } from "../components/ui/Card";
import { EmptyState } from "../components/ui/SkeletonLoader";
import { StatCard } from "../components/ui/StatCard";

export const WaterPage: React.FC = () => {
  const {
    waterData,
    anomalies,
    setSelectedAnomaly,
    datasetSummary,
    dataSourceLabels,
    lastUpdatedMap,
    dataCleared,
    restoreDemoData,
    settings,
  } = useEcoSense();

  const [showBaseline, setShowBaseline] = useState(true);

  const unitLabel = settings.units === "imperial" ? "gal" : "L";
  const mult = settings.units === "imperial" ? 0.264172 : 1;

  const waterAnomalies = useMemo(
    () => anomalies.filter((a) => a.domain === "water"),
    [anomalies]
  );

  const anomalyByDay = useMemo(() => {
    const map = new Map<string, Anomaly>();
    for (const a of waterAnomalies) {
      const day = a.timestamp.slice(0, 10);
      if (!map.has(day)) map.set(day, a);
    }
    return map;
  }, [waterAnomalies]);

  const dailyChartData = useMemo(() => {
    return groupByDay(waterData, (w) => w.liters).map((d) => ({
      date: d.date,
      label: d.date.slice(5),
      liters: Math.round(d.total * mult),
      anomaly: anomalyByDay.get(d.date) ?? null,
    }));
  }, [waterData, mult, anomalyByDay]);

  const nightChartData = useMemo(() => {
    const anomalyByTs = new Map<string, Anomaly>();
    waterAnomalies.forEach((a) => anomalyByTs.set(a.timestamp, a));

    return waterData
      .filter((w) => {
        const h = new Date(w.timestamp).getHours();
        return h >= 0 && h <= 4;
      })
      .slice(-70)
      .map((w) => {
        const dt = new Date(w.timestamp);
        return {
          timestamp: w.timestamp,
          label: `${dt.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${String(
            dt.getHours()
          ).padStart(2, "0")}:00`,
          flow: Number((w.liters * mult).toFixed(1)),
          anomaly: anomalyByTs.get(w.timestamp) ?? null,
        };
      });
  }, [waterData, waterAnomalies, mult]);

  const monthlyComparison = useMemo(() => {
    const monthBuckets = new Map<string, number>();
    for (const pt of waterData) {
      const monthKey = pt.timestamp.slice(0, 7); // YYYY-MM
      monthBuckets.set(monthKey, (monthBuckets.get(monthKey) ?? 0) + pt.liters);
    }
    return Array.from(monthBuckets.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-4)
      .map(([month, liters]) => ({
        month,
        total: Math.round(liters * mult),
      }));
  }, [waterData, mult]);

  if (dataCleared || waterData.length === 0) {
    return (
      <EmptyState
        title="No water usage telemetry loaded"
        description="Load the demo dataset or upload a CSV/Excel water log to analyze night-time baseline leaks and daily usage."
        onAction={restoreDemoData}
      />
    );
  }

  const dailyWastedLiters = datasetSummary.water.estimatedLeakLitersPerDay;
  const monthlyWastedLiters = dailyWastedLiters * 30;
  // Tariff + pumping/heating savings (~₹0.08/L realistic community water + pump electricity cost)
  const monthlyMoneySavedInr = Math.round(monthlyWastedLiters * 0.08);
  const normalNightFlow = Number(
    (datasetSummary.water.normalNightBaselineLitersPerHr * mult).toFixed(1)
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F241D] dark:text-[#E6F2ED]">
          Water Consumption & Leak Detection
        </h1>
        <p className="mt-1 text-sm text-[#4C6B60] dark:text-[#90AFA3]">
          Monitoring daily usage and 00:00–04:59 night-time baseline flow to uncover silent pipe leaks
        </p>
      </div>

      {/* Water KPI & Leak Savings Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <StatCard
          title="Estimated Water Wasted"
          value={Math.round(monthlyWastedLiters * mult)}
          unit={`${unitLabel}/mo`}
          subtitle={`~${Math.round(dailyWastedLiters * mult).toLocaleString()} ${unitLabel}/day continuous excess night flow`}
          statusText={dailyWastedLiters > 40 ? "Active leak pattern" : "Normal night flow"}
          statusColorClass={
            dailyWastedLiters > 40
              ? "text-red-700 dark:text-red-400"
              : "text-emerald-700 dark:text-emerald-400"
          }
          icon={<Wrench className="w-4 h-4" />}
        />

        <StatCard
          title="Money Saved if Leak Fixed"
          value={monthlyMoneySavedInr}
          unit="₹/month"
          subtitle={`Includes municipal tariff & borewell pumping energy`}
          statusText={`₹${(monthlyMoneySavedInr * 12).toLocaleString()}/year potential`}
          statusColorClass="text-emerald-700 dark:text-emerald-400"
          icon={<PiggyBank className="w-4 h-4" />}
        />

        <StatCard
          title="Recent Night Baseline (00:00–04:59)"
          value={Number((datasetSummary.water.nightBaselineLitersPerHr * mult).toFixed(1))}
          decimals={1}
          unit={`${unitLabel}/hr`}
          subtitle={`Expected quiet baseline: ${normalNightFlow} ${unitLabel}/hr`}
          trendPercent={datasetSummary.water.trendPercent}
          trendLabel="7d total"
          invertTrendMeaning
          icon={<Droplets className="w-4 h-4" />}
        />
      </div>

      {/* Daily Consumption Chart */}
      <Card>
        <CardHeader
          title={`Daily Water Consumption (${unitLabel})`}
          subtitle="Click red anomaly markers to inspect leak or surge days with Gemini"
        />
        <div className="h-72 px-4">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyChartData}>
              <defs>
                <linearGradient id="waterArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={ECO_THEME.chartPalette.blue} stopOpacity={0.32} />
                  <stop offset="95%" stopColor={ECO_THEME.chartPalette.blue} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={16} />
              <YAxis tick={{ fontSize: 11 }} width={48} />
              <Tooltip />
              <Legend />
              <Area
                type="monotone"
                dataKey="liters"
                name={`Daily Water (${unitLabel})`}
                stroke={ECO_THEME.chartPalette.blue}
                strokeWidth={2.2}
                fill="url(#waterArea)"
                dot={(props) => {
                  const { cx, cy, payload } = props as {
                    cx?: number;
                    cy?: number;
                    payload?: typeof dailyChartData[number];
                  };
                  if (!cx || !cy || !payload?.anomaly) return <g key={`w-empty-${cx}-${cy}`} />;
                  return (
                    <circle
                      key={`w-anom-${payload.date}`}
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
              <Brush dataKey="label" height={24} stroke="#2563EB" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <ChartMetaFooter
          dataSource={dataSourceLabels.water}
          lastUpdated={lastUpdatedMap.water}
          note={`${waterAnomalies.length} water anomalies detected`}
        />
      </Card>

      {/* Night-time baseline chart + Monthly comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 flex flex-col justify-between">
          <CardHeader
            title={`Night-Time Baseline Flow (00:00–04:59, ${unitLabel}/hr)`}
            subtitle="Elevated overnight flow is the clearest signal of a leaking valve or toilet"
            action={
              <button
                type="button"
                onClick={() => setShowBaseline((v) => !v)}
                className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-950/5 dark:bg-emerald-100/10 text-[#4C6B60] dark:text-[#90AFA3] cursor-pointer"
              >
                {showBaseline ? "Hide normal line" : "Show normal line"}
              </button>
            }
          />
          <div className="h-64 px-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={nightChartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} minTickGap={24} />
                <YAxis tick={{ fontSize: 11 }} width={38} />
                <Tooltip />
                {showBaseline && (
                  <ReferenceLine
                    y={normalNightFlow}
                    stroke="#16A34A"
                    strokeDasharray="4 4"
                    label={{ value: "Quiet baseline", position: "insideTopRight", fill: "#16A34A", fontSize: 11 }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="flow"
                  name={`Night Flow (${unitLabel}/hr)`}
                  stroke={ECO_THEME.chartPalette.teal}
                  fill={ECO_THEME.chartPalette.teal}
                  fillOpacity={0.16}
                  strokeWidth={2}
                  dot={(props) => {
                    const { cx, cy, payload } = props as {
                      cx?: number;
                      cy?: number;
                      payload?: typeof nightChartData[number];
                    };
                    if (!cx || !cy || !payload?.anomaly) return <g key={`n-empty-${cx}-${cy}`} />;
                    return (
                      <circle
                        key={`n-anom-${payload.timestamp}`}
                        cx={cx}
                        cy={cy}
                        r={5.5}
                        fill="#DC2626"
                        stroke="#FFFFFF"
                        strokeWidth={2}
                        style={{ cursor: "pointer" }}
                        onClick={() => payload.anomaly && setSelectedAnomaly(payload.anomaly)}
                      />
                    );
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <ChartMetaFooter dataSource={dataSourceLabels.water} lastUpdated={lastUpdatedMap.water} />
        </Card>

        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader
            title={`Monthly Comparison (${unitLabel})`}
            subtitle="Total aggregated consumption by calendar month"
          />
          <div className="h-64 px-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyComparison}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} width={52} />
                <Tooltip />
                <Bar
                  dataKey="total"
                  name={`Monthly Total (${unitLabel})`}
                  fill={ECO_THEME.chartPalette.blue}
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ChartMetaFooter dataSource={dataSourceLabels.water} lastUpdated={lastUpdatedMap.water} />
        </Card>
      </div>
    </div>
  );
};
