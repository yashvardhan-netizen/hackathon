import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BrainCircuit,
  HelpCircle,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useEcoSense } from "../context/EcoSenseContext";
import { ECO_THEME } from "../theme/theme";
import { AIInsightsResult, DomainType } from "../types/ecosense";
import { compute7DayForecast, groupByDay } from "../utils/analytics";
import { Badge, SeverityBadge } from "../components/ui/Badge";
import { Card, CardHeader, ChartMetaFooter } from "../components/ui/Card";
import { CardSkeleton, EmptyState } from "../components/ui/SkeletonLoader";

export const AIInsightsPage: React.FC = () => {
  const {
    datasetSummary,
    aiInsights,
    setAiInsights,
    airData,
    waterData,
    energyData,
    dataSourceLabels,
    lastUpdatedMap,
    settings,
    dataCleared,
    restoreDemoData,
  } = useEcoSense();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [explainLike12, setExplainLike12] = useState(false);
  const [language, setLanguage] = useState<"en" | "hi">(settings.language);
  const [forecastDomain, setForecastDomain] = useState<DomainType>("air");

  const generateInsights = async (opts?: { eli12?: boolean; lang?: "en" | "hi" }) => {
    const targetEli12 = opts?.eli12 ?? explainLike12;
    const targetLang = opts?.lang ?? language;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: datasetSummary,
          explainLike12: targetEli12,
          language: targetLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not generate AI insights.");
      }
      setAiInsights(data as AIInsightsResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach Gemini API.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!aiInsights && !dataCleared && !loading) {
      generateInsights();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataCleared]);

  const forecastSeries = useMemo(() => {
    if (forecastDomain === "air") {
      const daily = groupByDay(airData, (a) => a.aqi).map((d) => ({
        date: d.date,
        value: d.avg,
      }));
      return compute7DayForecast(daily);
    }
    if (forecastDomain === "water") {
      const daily = groupByDay(waterData, (w) => w.liters).map((d) => ({
        date: d.date,
        value: d.total,
      }));
      return compute7DayForecast(daily);
    }
    const daily = groupByDay(energyData, (e) => e.kwh).map((d) => ({
      date: d.date,
      value: d.total,
    }));
    return compute7DayForecast(daily);
  }, [forecastDomain, airData, waterData, energyData]);

  if (dataCleared) {
    return (
      <EmptyState
        title="No dataset to analyze"
        description="Load the demo dataset or upload a CSV/Excel file so EcoSense can compute statistical summaries for Gemini."
        onAction={restoreDemoData}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F241D] dark:text-[#E6F2ED]">
            AI Environmental Insights
          </h1>
          <p className="mt-1 text-sm text-[#4C6B60] dark:text-[#90AFA3]">
            Structured findings, risks, and root-cause hypotheses grounded strictly in aggregated metrics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Explain like I'm 12 toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !explainLike12;
              setExplainLike12(next);
              generateInsights({ eli12: next });
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              explainLike12
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-white dark:bg-[#111E1A] text-[#0F241D] dark:text-[#E6F2ED] border-emerald-950/10 dark:border-emerald-200/15"
            }`}
          >
            {explainLike12 ? "Simple mode: ON (Age 12)" : "Explain like I'm 12"}
          </button>

          {/* Language toggle */}
          <div className="flex items-center p-1 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15">
            <button
              type="button"
              onClick={() => {
                setLanguage("en");
                generateInsights({ lang: "en" });
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                language === "en"
                  ? "bg-[#0B2E24] text-white dark:bg-emerald-600"
                  : "text-[#4C6B60] dark:text-[#90AFA3]"
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => {
                setLanguage("hi");
                generateInsights({ lang: "hi" });
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                language === "hi"
                  ? "bg-[#0B2E24] text-white dark:bg-emerald-600"
                  : "text-[#4C6B60] dark:text-[#90AFA3]"
              }`}
            >
              हिंदी
            </button>
          </div>

          <button
            type="button"
            onClick={() => generateInsights()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2E24] hover:bg-[#114234] dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh AI insights</span>
          </button>
        </div>
      </div>

      {loading && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <CardSkeleton rows={3} />
          <CardSkeleton rows={3} />
        </div>
      )}

      {error && !loading && (
        <Card className="p-6 border-red-200 dark:border-red-800/70">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 text-red-800 dark:text-red-200">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold">Could not load AI insights</p>
                <p className="text-xs mt-0.5">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => generateInsights()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        </Card>
      )}

      {aiInsights && !loading && (
        <div className="space-y-6">
          {/* Plain Language Summary */}
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <BrainCircuit className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                <h2 className="text-base font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                  Executive Plain-Language Summary
                </h2>
              </div>
              <Badge
                label={`Overall Confidence: ${aiInsights.overallConfidence}`}
                tone={
                  aiInsights.overallConfidence.toLowerCase() === "high" ? "good" : "warn"
                }
              />
            </div>
            <p className="text-sm leading-relaxed text-[#0F241D] dark:text-[#E6F2ED]">
              {aiInsights.plainLanguageSummary}
            </p>
          </Card>

          {/* Key Findings & Risks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card className="p-6 space-y-4">
              <h2 className="text-base font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                Key Findings
              </h2>
              <div className="space-y-3">
                {aiInsights.keyFindings.map((f, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08] space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <SeverityBadge severity={f.severity} />
                      <span className="text-[11px] text-[#567469] dark:text-[#86A498]">
                        {f.domain} · Confidence: {f.confidence}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                      {f.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#4C6B60] dark:text-[#90AFA3]">
                      {f.detail}
                    </p>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-6 space-y-4">
              <h2 className="text-base font-bold text-[#0F241D] dark:text-[#E6F2ED] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                <span>Identified Risks & Affected Groups</span>
              </h2>
              <div className="space-y-3">
                {aiInsights.risks.map((r, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08] space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                        {r.riskTitle}
                      </span>
                      <Badge
                        label={`${r.likelihood} likelihood · ${r.impact} impact`}
                        tone={r.impact.toLowerCase() === "high" ? "danger" : "warn"}
                      />
                    </div>
                    <p className="text-xs font-medium text-teal-800 dark:text-teal-300">
                      Affected group: {r.affectedGroup}
                    </p>
                    <p className="text-xs leading-relaxed text-[#4C6B60] dark:text-[#90AFA3]">
                      {r.advisoryNote}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Root-Cause Hypotheses */}
          <Card className="p-6 space-y-3">
            <h2 className="text-base font-bold text-[#0F241D] dark:text-[#E6F2ED] flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Root-Cause Hypotheses (Advisory)</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {aiInsights.rootCauseHypotheses.map((h, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/50 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                    <span>Hypothesis {idx + 1}</span>
                    <span>Confidence: {h.confidence}</span>
                  </div>
                  <p className="text-sm font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
                    {h.hypothesis}
                  </p>
                  <p className="text-xs text-[#4C6B60] dark:text-[#90AFA3]">
                    Evidence: {h.supportingEvidence}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* 7-Day Statistical Forecast + Gemini Narration */}
      <Card>
        <CardHeader
          title="7-Day Trend & Statistical Forecast"
          subtitle="Computed via blended 5-day moving average & linear regression with confidence bounds"
          action={
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512]">
              {(["air", "water", "energy"] as DomainType[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setForecastDomain(d)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    forecastDomain === d
                      ? "bg-[#0B2E24] text-white dark:bg-emerald-600"
                      : "text-[#4C6B60] dark:text-[#90AFA3]"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 px-6 pb-4 items-center">
          <div className="lg:col-span-8 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={forecastSeries}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={44} />
                <Tooltip />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="upper"
                  name="Upper Bound"
                  stroke="none"
                  fill={ECO_THEME.chartPalette.teal}
                  fillOpacity={0.12}
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Observed (Last 14d)"
                  stroke={ECO_THEME.chartPalette.blue}
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="forecast"
                  name="7-Day Forecast"
                  stroke={ECO_THEME.chartPalette.teal}
                  strokeWidth={2.4}
                  strokeDasharray="5 5"
                  dot={{ r: 4 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-4 p-4 rounded-2xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08] space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <TrendingUp className="w-4 h-4" />
              <span>AI Forecast Narration</span>
            </div>
            <p className="text-xs leading-relaxed text-[#0F241D] dark:text-[#E6F2ED]">
              {aiInsights?.forecastNarration ||
                "Generate AI insights above to read Gemini's interpretation of the 7-day forecast trajectory."}
            </p>
          </div>
        </div>

        <ChartMetaFooter
          dataSource={dataSourceLabels[forecastDomain]}
          lastUpdated={lastUpdatedMap[forecastDomain]}
        />
      </Card>
    </div>
  );
};
