import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileDown,
  FileText,
  Leaf,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useEcoSense } from "../context/EcoSenseContext";
import { ECO_THEME } from "../theme/theme";
import { ReportResult } from "../types/ecosense";
import { groupByDay } from "../utils/analytics";
import { exportAnomaliesToCsv } from "../utils/exportHelpers";
import {
  attemptInlinePrint,
  buildPrintableReportHtml,
  downloadReportAsPdf,
  downloadReportHtml,
  openPrintInNewWindow,
  serializeReportCharts,
} from "../utils/reportPrint";
import { Badge, SeverityBadge } from "../components/ui/Badge";
import { Card } from "../components/ui/Card";
import { CardSkeleton, EmptyState } from "../components/ui/SkeletonLoader";

export const ReportsPage: React.FC = () => {
  const {
    datasetSummary,
    airData,
    waterData,
    energyData,
    anomalies,
    reportHistory,
    addReportToHistory,
    settings,
    dataCleared,
    restoreDemoData,
    pushToast,
  } = useEcoSense();

  const [period, setPeriod] = useState<"weekly" | "monthly">("weekly");
  const [audience, setAudience] = useState<"citizen" | "official">("citizen");
  const [language, setLanguage] = useState<"en" | "hi">(settings.language);
  const [activeReport, setActiveReport] = useState<ReportResult | null>(
    reportHistory[0] ?? null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [preparingPrint, setPreparingPrint] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [popupBlockedHtml, setPopupBlockedHtml] = useState<string | null>(null);

  const airChartRef = useRef<HTMLDivElement>(null);
  const waterChartRef = useRef<HTMLDivElement>(null);
  const energyChartRef = useRef<HTMLDivElement>(null);

  const chartSeries = useMemo(() => {
    const daysSlice = period === "monthly" ? 30 : 14;
    const airDaily = groupByDay(airData, (a) => a.aqi)
      .slice(-daysSlice)
      .map((d) => ({ label: d.date.slice(5), value: Math.round(d.avg) }));
    const waterDaily = groupByDay(waterData, (w) => w.liters)
      .slice(-daysSlice)
      .map((d) => ({ label: d.date.slice(5), value: Math.round(d.total) }));
    const energyDaily = groupByDay(energyData, (e) => e.kwh)
      .slice(-daysSlice)
      .map((d) => ({ label: d.date.slice(5), value: Number(d.total.toFixed(1)) }));

    return { airDaily, waterDaily, energyDaily };
  }, [airData, waterData, energyData, period]);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    setPopupBlockedHtml(null);
    try {
      const res = await fetch("/api/ai/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: datasetSummary,
          period,
          audience,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate report.");
      }

      const fullReport: ReportResult = {
        id: `rep-${Date.now()}`,
        createdAt: new Date().toISOString(),
        period,
        audience,
        language,
        locationName: datasetSummary.locationName,
        ...(data as Omit<
          ReportResult,
          "id" | "createdAt" | "period" | "audience" | "language" | "locationName"
        >),
      };

      setActiveReport(fullReport);
      addReportToHistory(fullReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to generate report.");
    } finally {
      setLoading(false);
    }
  };

  const prepareSelfContainedHtml = async (report: ReportResult): Promise<string> => {
    const serialized = await serializeReportCharts([
      {
        id: "air",
        title: report.language === "hi" ? "वायु गुणवत्ता (औसत US AQI)" : "Air Quality Trend (Daily Avg US AQI)",
        subtitle: report.period === "monthly" ? "Last 30 days" : "Last 14 days",
        container: airChartRef.current,
        fallbackRows: chartSeries.airDaily.map((d) => ({
          label: d.label,
          value: `${d.value} AQI`,
        })),
      },
      {
        id: "water",
        title: report.language === "hi" ? "दैनिक जल उपयोग (लीटर)" : "Daily Water Consumption (Liters)",
        subtitle: report.period === "monthly" ? "Last 30 days" : "Last 14 days",
        container: waterChartRef.current,
        fallbackRows: chartSeries.waterDaily.map((d) => ({
          label: d.label,
          value: `${d.value.toLocaleString()} L`,
        })),
      },
      {
        id: "energy",
        title: report.language === "hi" ? "दैनिक ऊर्जा खपत (kWh)" : "Daily Energy Load (kWh)",
        subtitle: report.period === "monthly" ? "Last 30 days" : "Last 14 days",
        container: energyChartRef.current,
        fallbackRows: chartSeries.energyDaily.map((d) => ({
          label: d.label,
          value: `${d.value} kWh`,
        })),
      },
    ]);

    return buildPrintableReportHtml({
      report,
      summary: datasetSummary,
      anomalies,
      charts: serialized,
    });
  };

  const handlePrintOrSavePdf = async () => {
    if (!activeReport || preparingPrint) return;
    setPreparingPrint(true);
    setPopupBlockedHtml(null);

    try {
      const html = await prepareSelfContainedHtml(activeReport);

      // Step 1a: Try native window.print() first
      const inlineWorked = attemptInlinePrint();
      if (inlineWorked) {
        return;
      }

      // Step 1b: Fallback to opening a clean self-contained HTML window & calling print()
      const popupOpened = openPrintInNewWindow(html);
      if (popupOpened) {
        return;
      }

      // Step 1c: Pop-ups blocked -> toast + offer Download report as HTML button
      setPopupBlockedHtml(html);
      pushToast({
        title: "Pop-ups Blocked",
        message: "Please allow pop-ups to save the PDF",
        severity: "Info",
      });
    } finally {
      setPreparingPrint(false);
    }
  };

  const handleDownloadPdfDirect = async () => {
    if (!activeReport || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const html = await prepareSelfContainedHtml(activeReport);
      await downloadReportAsPdf(html, activeReport);
    } catch (err) {
      pushToast({
        title: "PDF Export Notice",
        message:
          err instanceof Error
            ? err.message
            : "Could not save PDF directly. Try Print / Save PDF or Download HTML.",
        severity: "High",
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadHtml = async () => {
    if (!activeReport) return;
    const html = popupBlockedHtml ?? (await prepareSelfContainedHtml(activeReport));
    downloadReportHtml(html, activeReport);
  };

  const handleCopy = async () => {
    if (!activeReport) return;
    const text = [
      `${activeReport.title} (${activeReport.periodLabel})`,
      `Location: ${activeReport.locationName}`,
      "",
      "EXECUTIVE SUMMARY",
      activeReport.executiveSummary,
      "",
      "DOMAIN HIGHLIGHTS",
      ...activeReport.domainHighlights.map(
        (d) => `- ${d.domain} (${d.headlineMetric}): ${d.narrative}`
      ),
      "",
      "ANOMALY DIGEST",
      activeReport.anomalyDigest,
      "",
      "RISK ASSESSMENT",
      activeReport.riskAssessment,
      "",
      "RECOMMENDATIONS",
      ...activeReport.recommendations.map((r, i) => `${i + 1}. ${r}`),
      "",
      `Note: ${activeReport.methodologyNote}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (dataCleared) {
    return (
      <EmptyState
        title="No dataset available for reporting"
        description="Load demo data or upload a CSV/Excel file first so EcoSense can compile an environmental report."
        onAction={restoreDemoData}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F241D] dark:text-[#E6F2ED]">
            Environmental Reports &amp; Exports
          </h1>
          <p className="mt-1 text-sm text-[#4C6B60] dark:text-[#90AFA3]">
            One-click Citizen or City Official briefs with PDF print, clipboard copy, and CSV anomaly export
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B2E24] hover:bg-[#114234] dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          <span>{loading ? "Generating report..." : "Generate Report"}</span>
        </button>
      </div>

      {/* Config + Export Toolbar */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-3">
          {/* Period */}
          <div className="flex items-center p-1 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512]">
            {(["weekly", "monthly"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  period === p
                    ? "bg-white dark:bg-[#192D26] text-[#0F241D] dark:text-white shadow-sm"
                    : "text-[#4C6B60] dark:text-[#90AFA3]"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {/* Citizen vs City official */}
          <div className="flex items-center p-1 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512]">
            <button
              type="button"
              onClick={() => setAudience("citizen")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                audience === "citizen"
                  ? "bg-white dark:bg-[#192D26] text-[#0F241D] dark:text-white shadow-sm"
                  : "text-[#4C6B60] dark:text-[#90AFA3]"
              }`}
            >
              Citizen version
            </button>
            <button
              type="button"
              onClick={() => setAudience("official")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                audience === "official"
                  ? "bg-white dark:bg-[#192D26] text-[#0F241D] dark:text-white shadow-sm"
                  : "text-[#4C6B60] dark:text-[#90AFA3]"
              }`}
            >
              City official version
            </button>
          </div>

          {/* Language */}
          <div className="flex items-center p-1 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512]">
            <button
              type="button"
              onClick={() => setLanguage("en")}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                language === "en"
                  ? "bg-white dark:bg-[#192D26] text-[#0F241D] dark:text-white shadow-sm"
                  : "text-[#4C6B60] dark:text-[#90AFA3]"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage("hi")}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                language === "hi"
                  ? "bg-white dark:bg-[#192D26] text-[#0F241D] dark:text-white shadow-sm"
                  : "text-[#4C6B60] dark:text-[#90AFA3]"
              }`}
            >
              हिंदी
            </button>
          </div>
        </div>

        {/* Export options */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            title={!activeReport ? "Generate a report first" : "Print or save report as PDF"}
            className="inline-flex"
          >
            <button
              type="button"
              onClick={handlePrintOrSavePdf}
              disabled={!activeReport || preparingPrint || downloadingPdf}
              title={!activeReport ? "Generate a report first" : "Print / Save PDF"}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-semibold text-[#0F241D] dark:text-[#E6F2ED] hover:bg-emerald-50/70 dark:hover:bg-emerald-950/50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {preparingPrint ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Printer className="w-3.5 h-3.5" />
              )}
              <span>{preparingPrint ? "Preparing print..." : "Print / Save PDF"}</span>
            </button>
          </span>

          <span
            title={!activeReport ? "Generate a report first" : "Download PDF directly"}
            className="inline-flex"
          >
            <button
              type="button"
              onClick={handleDownloadPdfDirect}
              disabled={!activeReport || downloadingPdf || preparingPrint}
              title={!activeReport ? "Generate a report first" : "Download PDF"}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {downloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              <span>{downloadingPdf ? "Saving PDF..." : "Download PDF"}</span>
            </button>
          </span>

          {popupBlockedHtml && (
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download report as HTML</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => exportAnomaliesToCsv(anomalies, datasetSummary.locationName)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-semibold text-[#0F241D] dark:text-[#E6F2ED] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Anomalies CSV</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            disabled={!activeReport}
            title={!activeReport ? "Generate a report first" : "Copy report text"}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-semibold text-[#0F241D] dark:text-[#E6F2ED] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? "Copied" : "Copy text"}</span>
          </button>
        </div>
      </Card>

      {popupBlockedHtml && (
        <Card className="p-4 border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/40 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Pop-ups appear blocked in your browser. Please allow pop-ups to save the PDF, or download the self-contained HTML report and open it to print.
            </span>
          </div>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download report as HTML</span>
          </button>
        </Card>
      )}

      {loading && <CardSkeleton rows={5} />}

      {error && !loading && (
        <Card className="p-6 border-red-200 dark:border-red-800/70 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2 text-sm text-red-700 dark:text-red-300">
            <AlertCircle className="w-5 h-5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            className="px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </Card>
      )}

      {!loading && !activeReport && (
        <Card className="p-10 text-center space-y-3 no-print">
          <FileText className="w-10 h-10 text-emerald-700 dark:text-emerald-400 mx-auto" />
          <h2 className="text-lg font-bold text-[#0F241D] dark:text-[#E6F2ED]">
            Ready to compile your environmental report
          </h2>
          <p className="text-sm text-[#4C6B60] dark:text-[#90AFA3] max-w-md mx-auto">
            Choose Weekly or Monthly and Citizen or City Official mode above, then click &ldquo;Generate Report&rdquo;.
          </p>
        </Card>
      )}

      {/* Printable Report Document */}
      {!loading && activeReport && (
        <Card className="p-7 sm:p-9 space-y-6 print-area">
          {/* Header with EcoSense logo, report title, date, period, and version */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-emerald-950/10 dark:border-emerald-200/10">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="w-7 h-7 rounded-lg bg-[#0B2E24] text-emerald-300 inline-flex items-center justify-center">
                  <Leaf className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-sm font-bold tracking-tight text-[#0B2E24] dark:text-emerald-300 font-display">
                  EcoSense
                </span>
                <span className="text-xs text-[#567469] dark:text-[#86A498]">
                  · {activeReport.audience === "official" ? "City Official Version" : "Citizen Version"} ·{" "}
                  {activeReport.period === "weekly" ? "Weekly" : "Monthly"} ({activeReport.periodLabel})
                </span>
              </div>
              <h2 className="text-2xl font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                {activeReport.title}
              </h2>
              <p className="mt-1 text-xs text-[#567469] dark:text-[#86A498]">
                {activeReport.locationName} · Generated {new Date(activeReport.createdAt).toLocaleString()}
              </p>
            </div>
            <Badge label={`Eco Health Score: ${datasetSummary.ecoScores.overall}/100`} tone="good" />
          </div>

          <section className="space-y-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#567469] dark:text-[#86A498]">
              {activeReport.language === "hi" ? "कार्यकारी सारांश" : "Executive Summary"}
            </h3>
            <p className="text-sm leading-relaxed text-[#0F241D] dark:text-[#E6F2ED]">
              {activeReport.executiveSummary}
            </p>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#567469] dark:text-[#86A498]">
              {activeReport.language === "hi"
                ? "डोमेन मुख्य बिंदु और प्रदर्शन"
                : "Domain Key Metrics & Performance"}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {activeReport.domainHighlights.map((dh, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl print-card bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08]"
                >
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {dh.domain}
                  </span>
                  <p className="mt-1 text-base font-bold font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]">
                    {dh.headlineMetric}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4C6B60] dark:text-[#90AFA3]">
                    {dh.narrative}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Key Charts included in the Report & converted to images on print/PDF */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#567469] dark:text-[#86A498]">
              {activeReport.language === "hi" ? "मुख्य पर्यावरण रुझान चार्ट" : "Key Trend Charts"}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div
                ref={airChartRef}
                className="p-4 rounded-2xl print-chart-box print-card bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08]"
              >
                <p className="text-xs font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                  Air Quality (Daily Avg AQI)
                </p>
                <div className="h-36 mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartSeries.airDaily}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10 }} width={30} />
                      <Tooltip />
                      <Area
                        isAnimationActive={false}
                        type="monotone"
                        dataKey="value"
                        stroke={ECO_THEME.chartPalette.teal}
                        fill={ECO_THEME.chartPalette.teal}
                        fillOpacity={0.22}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div
                ref={waterChartRef}
                className="p-4 rounded-2xl print-chart-box print-card bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08]"
              >
                <p className="text-xs font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                  Water Consumption (L/day)
                </p>
                <div className="h-36 mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartSeries.waterDaily}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10 }} width={36} />
                      <Tooltip />
                      <Area
                        isAnimationActive={false}
                        type="monotone"
                        dataKey="value"
                        stroke={ECO_THEME.chartPalette.blue}
                        fill={ECO_THEME.chartPalette.blue}
                        fillOpacity={0.22}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div
                ref={energyChartRef}
                className="p-4 rounded-2xl print-chart-box print-card bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08]"
              >
                <p className="text-xs font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                  Energy Load (kWh/day)
                </p>
                <div className="h-36 mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartSeries.energyDaily}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10 }} width={32} />
                      <Tooltip />
                      <Area
                        isAnimationActive={false}
                        type="monotone"
                        dataKey="value"
                        stroke={ECO_THEME.chartPalette.amber}
                        fill={ECO_THEME.chartPalette.amber}
                        fillOpacity={0.22}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </section>

          {/* Detected Anomalies Table */}
          <section className="space-y-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#567469] dark:text-[#86A498]">
              {activeReport.language === "hi" ? "पहचानी गई प्रमुख विसंगतियां" : "Detected Anomalies Summary"}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-emerald-950/10 dark:border-emerald-200/10 text-[#567469] dark:text-[#86A498]">
                    <th className="py-2 pr-3 font-semibold">Timestamp</th>
                    <th className="py-2 pr-3 font-semibold">Domain</th>
                    <th className="py-2 pr-3 font-semibold">Metric</th>
                    <th className="py-2 pr-3 font-semibold">Recorded</th>
                    <th className="py-2 pr-3 font-semibold">Expected Range</th>
                    <th className="py-2 font-semibold">Severity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-950/[0.05] dark:divide-emerald-200/[0.06]">
                  {anomalies.slice(0, 6).map((a) => (
                    <tr key={a.id}>
                      <td className="py-2 pr-3 font-mono tabular-nums">
                        {new Date(a.timestamp).toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-2 pr-3 capitalize">{a.domain}</td>
                      <td className="py-2 pr-3">{a.metric}</td>
                      <td className="py-2 pr-3 font-mono tabular-nums font-semibold text-red-700 dark:text-red-400">
                        {a.value} {a.unit}
                      </td>
                      <td className="py-2 pr-3 font-mono tabular-nums">
                        {a.expectedMin}–{a.expectedMax} {a.unit}
                      </td>
                      <td className="py-2">
                        <SeverityBadge severity={a.severity} />
                      </td>
                    </tr>
                  ))}
                  {anomalies.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-[#567469]">
                        No anomalies detected in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="space-y-2">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#567469] dark:text-[#86A498]">
                {activeReport.language === "hi" ? "विसंगति विश्लेषण" : "Anomaly Digest"}
              </h3>
              <p className="text-sm leading-relaxed text-[#0F241D] dark:text-[#E6F2ED]">
                {activeReport.anomalyDigest}
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#567469] dark:text-[#86A498]">
                {activeReport.language === "hi" ? "जोखिम मूल्यांकन" : "Risk Assessment"}
              </h3>
              <p className="text-sm leading-relaxed text-[#0F241D] dark:text-[#E6F2ED]">
                {activeReport.riskAssessment}
              </p>
            </section>
          </div>

          <section className="space-y-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#567469] dark:text-[#86A498]">
              {activeReport.language === "hi" ? "प्राथमिकता वाली सिफारिशें" : "Prioritised Recommendations"}
            </h3>
            <ol className="space-y-2 text-sm text-[#0F241D] dark:text-[#E6F2ED]">
              {activeReport.recommendations.map((rec, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    0{idx + 1}.
                  </span>
                  <span>{rec}</span>
                </li>
              ))}
            </ol>
          </section>

          <div className="pt-4 border-t border-emerald-950/[0.08] dark:border-emerald-200/[0.08] text-xs text-[#567469] dark:text-[#86A498]">
            {activeReport.methodologyNote}
          </div>

          {/* Dedicated Print Disclaimer Footer */}
          <div className="print-only pt-4 border-t border-slate-300 text-center text-[11px] text-slate-600">
            EcoSense provides AI-generated insights from the data supplied. It is advisory, not a certified measurement or medical advice.
          </div>
        </Card>
      )}

      {/* Report History */}
      {reportHistory.length > 0 && (
        <Card className="p-5 no-print">
          <h3 className="text-sm font-bold text-[#0F241D] dark:text-[#E6F2ED] mb-3">
            Saved Report History (Browser Storage)
          </h3>
          <div className="divide-y divide-emerald-950/[0.06] dark:divide-emerald-200/[0.07]">
            {reportHistory.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => {
                  setActiveReport(rep);
                  setPopupBlockedHtml(null);
                }}
                className="w-full py-2.5 text-left flex flex-wrap items-center justify-between gap-2 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/25 px-2 -mx-2 rounded-xl cursor-pointer"
              >
                <div>
                  <span className="text-sm font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
                    {rep.title}
                  </span>
                  <span className="ml-2 text-xs text-[#567469] dark:text-[#86A498]">
                    {rep.audience} · {rep.period} · {rep.locationName}
                  </span>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#567469] dark:text-[#86A498]">
                  {new Date(rep.createdAt).toLocaleDateString()}
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
