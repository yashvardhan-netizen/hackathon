import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, HelpCircle, RefreshCw, X } from "lucide-react";
import { useEcoSense } from "../context/EcoSenseContext";
import { AnomalyExplanation } from "../types/ecosense";
import { Badge, SeverityBadge } from "./ui/Badge";
import { SkeletonBlock } from "./ui/SkeletonLoader";

export const AnomalyDrawer: React.FC = () => {
  const { selectedAnomaly, setSelectedAnomaly, datasetSummary, settings } = useEcoSense();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<AnomalyExplanation | null>(null);
  const [lang, setLang] = useState<"en" | "hi">(settings.language);

  const fetchExplanation = async (targetLang = lang) => {
    if (!selectedAnomaly) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/explain-anomaly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          anomaly: selectedAnomaly,
          summary: datasetSummary,
          language: targetLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate AI explanation.");
      }
      setExplanation(data as AnomalyExplanation);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach AI service.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedAnomaly) {
      setExplanation(null);
      fetchExplanation(lang);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAnomaly?.id]);

  if (!selectedAnomaly) return null;

  const formattedTime = new Date(selectedAnomaly.timestamp).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="anomaly-drawer-title"
      onClick={() => setSelectedAnomaly(null)}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#111E1A] h-full overflow-y-auto border-l border-emerald-950/10 dark:border-emerald-200/10 shadow-2xl p-6 flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <SeverityBadge severity={selectedAnomaly.severity} />
              <span className="text-xs font-medium text-[#567469] dark:text-[#86A498] uppercase tracking-wider">
                {selectedAnomaly.domain}
              </span>
            </div>
            <h2
              id="anomaly-drawer-title"
              className="mt-2 text-lg font-bold text-[#0F241D] dark:text-[#E6F2ED]"
            >
              {selectedAnomaly.metric} Anomaly
            </h2>
            <p className="text-xs text-[#567469] dark:text-[#86A498] tabular-nums mt-0.5">
              {formattedTime}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedAnomaly(null)}
            aria-label="Close anomaly details"
            className="p-2 rounded-xl text-[#4C6B60] hover:bg-emerald-950/5 dark:text-[#90AFA3] dark:hover:bg-emerald-100/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Recorded vs Expected metrics */}
        <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08]">
          <div>
            <span className="text-xs text-[#567469] dark:text-[#86A498]">Recorded Value</span>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
              {selectedAnomaly.value}{" "}
              <span className="text-xs font-normal">{selectedAnomaly.unit}</span>
            </p>
          </div>
          <div>
            <span className="text-xs text-[#567469] dark:text-[#86A498]">Expected Range</span>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]">
              {selectedAnomaly.expectedMin}–{selectedAnomaly.expectedMax}{" "}
              <span className="text-xs font-normal">{selectedAnomaly.unit}</span>
            </p>
          </div>
          <p className="col-span-2 text-xs text-[#4C6B60] dark:text-[#90AFA3] pt-1 border-t border-emerald-950/[0.06] dark:border-emerald-200/[0.08]">
            {selectedAnomaly.reason}
          </p>
        </div>

        {/* Language switcher + Regenerate */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
            Gemini Environmental Diagnosis
          </span>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-emerald-950/5 dark:bg-emerald-100/10">
            <button
              type="button"
              onClick={() => {
                setLang("en");
                fetchExplanation("en");
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                lang === "en"
                  ? "bg-white dark:bg-[#192D26] text-[#0F241D] dark:text-white shadow-sm"
                  : "text-[#4C6B60] dark:text-[#90AFA3]"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => {
                setLang("hi");
                fetchExplanation("hi");
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                lang === "hi"
                  ? "bg-white dark:bg-[#192D26] text-[#0F241D] dark:text-white shadow-sm"
                  : "text-[#4C6B60] dark:text-[#90AFA3]"
              }`}
            >
              हिंदी
            </button>
          </div>
        </div>

        {loading && (
          <div className="space-y-3">
            <SkeletonBlock className="h-20 w-full" />
            <SkeletonBlock className="h-24 w-full" />
            <SkeletonBlock className="h-24 w-full" />
          </div>
        )}

        {error && !loading && (
          <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-sm text-red-800 dark:text-red-200 space-y-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchExplanation(lang)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-700 hover:bg-red-800 text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry AI explanation</span>
            </button>
          </div>
        )}

        {explanation && !loading && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#567469] dark:text-[#86A498]">
                AI Analysis Confidence
              </span>
              <Badge
                label={`Confidence: ${explanation.confidence}`}
                tone={
                  explanation.confidence.toLowerCase() === "high"
                    ? "good"
                    : explanation.confidence.toLowerCase() === "medium"
                    ? "warn"
                    : "neutral"
                }
              />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#567469] dark:text-[#86A498]">
                What happened
              </h3>
              <p className="text-sm leading-relaxed text-[#0F241D] dark:text-[#E6F2ED]">
                {explanation.plainExplanation}
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#567469] dark:text-[#86A498] flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Root-Cause Hypotheses</span>
              </h3>
              <ul className="space-y-2">
                {explanation.likelyHypotheses.map((h, idx) => (
                  <li
                    key={idx}
                    className="text-sm leading-relaxed p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 text-[#0F241D] dark:text-[#E6F2ED]"
                  >
                    {h}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#567469] dark:text-[#86A498] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>Recommended Immediate Steps</span>
              </h3>
              <ul className="space-y-2">
                {explanation.immediateActions.map((act, idx) => (
                  <li
                    key={idx}
                    className="text-sm leading-relaxed flex items-start gap-2 text-[#0F241D] dark:text-[#E6F2ED]"
                  >
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/60 text-xs leading-relaxed text-teal-900 dark:text-teal-200">
              {explanation.healthOrImpactNote}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
