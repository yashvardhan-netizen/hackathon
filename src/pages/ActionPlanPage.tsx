import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Award,
  Check,
  RefreshCw,
  Sliders,
} from "lucide-react";
import { useEcoSense } from "../context/EcoSenseContext";
import { ActionItem } from "../types/ecosense";
import { calculateWhatIfSavings, WhatIfInputs } from "../utils/analytics";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";
import { CardSkeleton, EmptyState } from "../components/ui/SkeletonLoader";

export const ActionPlanPage: React.FC = () => {
  const {
    datasetSummary,
    actionItems,
    setActionItems,
    completedActionIds,
    toggleActionComplete,
    settings,
    dataCleared,
    restoreDemoData,
  } = useEcoSense();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [difficultyFilter, setDifficultyFilter] = useState<string>("All");
  const [language, setLanguage] = useState<"en" | "hi">(settings.language);

  const [whatIf, setWhatIf] = useState<WhatIfInputs>({
    acReductionPercent: 20,
    fixWaterLeak: true,
    switchToLedPercent: 75,
    publicTransitDaysPerWeek: 3,
  });

  const fetchActionPlan = async (lang = language) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/action-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: datasetSummary,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not generate action plan.");
      }
      if (Array.isArray(data.actions)) {
        setActionItems(data.actions as ActionItem[]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach Gemini API.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (actionItems.length === 0 && !dataCleared && !loading) {
      fetchActionPlan();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataCleared]);

  const filteredActions = useMemo(() => {
    return actionItems.filter((item) => {
      const catMatch =
        categoryFilter === "All" ||
        item.category.toLowerCase() === categoryFilter.toLowerCase();
      const diffMatch =
        difficultyFilter === "All" ||
        item.difficulty.toLowerCase() === difficultyFilter.toLowerCase();
      return catMatch && diffMatch;
    });
  }, [actionItems, categoryFilter, difficultyFilter]);

  const completedCount = actionItems.filter((a) => completedActionIds.includes(a.id)).length;
  const totalPoints = actionItems
    .filter((a) => completedActionIds.includes(a.id))
    .reduce((acc, a) => acc + (a.points || 20), 0);
  const progressPct =
    actionItems.length > 0 ? Math.round((completedCount / actionItems.length) * 100) : 0;

  const whatIfImpact = useMemo(
    () => calculateWhatIfSavings(whatIf, datasetSummary),
    [whatIf, datasetSummary]
  );

  if (dataCleared) {
    return (
      <EmptyState
        title="No active dataset for Action Plan"
        description="Load the demo dataset or upload a file to generate tailored sustainability actions and run the What-If Simulator."
        onAction={restoreDemoData}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F241D] dark:text-[#E6F2ED]">
            Prioritised Action Plan &amp; What-If Simulator
          </h1>
          <p className="mt-1 text-sm text-[#4C6B60] dark:text-[#90AFA3]">
            Check off practical steps saved to your browser and simulate monthly savings in real time
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center p-1 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15">
            <button
              type="button"
              onClick={() => {
                setLanguage("en");
                fetchActionPlan("en");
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
                fetchActionPlan("hi");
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
            onClick={() => fetchActionPlan()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2E24] hover:bg-[#114234] dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Regenerate plan</span>
          </button>
        </div>
      </div>

      {/* WHAT-IF SIMULATOR */}
      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-emerald-950/[0.06] dark:border-emerald-200/[0.08]">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                What-If Impact Simulator
              </h2>
              <p className="text-xs text-[#567469] dark:text-[#86A498]">
                Adjust sliders to recalculate monthly water, energy, carbon, money, and Eco Health Score impact
              </p>
            </div>
          </div>
          <Badge
            label={`Projected Score: ${whatIfImpact.projectedEcoScore}/100 (+${whatIfImpact.scoreGain})`}
            tone="good"
          />
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            {/* Slider 1: AC reduction */}
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-[#0F241D] dark:text-[#E6F2ED]">
                  Reduce AC / HVAC usage (e.g. set thermostat 2°C higher)
                </span>
                <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                  {whatIf.acReductionPercent}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={50}
                step={5}
                value={whatIf.acReductionPercent}
                onChange={(e) =>
                  setWhatIf({ ...whatIf, acReductionPercent: Number(e.target.value) })
                }
                aria-label="Reduce AC usage percentage"
                className="w-full accent-emerald-700 cursor-pointer"
              />
            </div>

            {/* Slider 2: LED */}
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-[#0F241D] dark:text-[#E6F2ED]">
                  Switch remaining lighting to high-efficiency LED
                </span>
                <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                  {whatIf.switchToLedPercent}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={10}
                value={whatIf.switchToLedPercent}
                onChange={(e) =>
                  setWhatIf({ ...whatIf, switchToLedPercent: Number(e.target.value) })
                }
                aria-label="Switch to LED percentage"
                className="w-full accent-emerald-700 cursor-pointer"
              />
            </div>

            {/* Slider 3: Public transit */}
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-[#0F241D] dark:text-[#E6F2ED]">
                  Use public transit / cycle instead of private car
                </span>
                <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                  {whatIf.publicTransitDaysPerWeek} days/wk
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={7}
                step={1}
                value={whatIf.publicTransitDaysPerWeek}
                onChange={(e) =>
                  setWhatIf({ ...whatIf, publicTransitDaysPerWeek: Number(e.target.value) })
                }
                aria-label="Public transit days per week"
                className="w-full accent-emerald-700 cursor-pointer"
              />
            </div>

            {/* Toggle: Fix water leak */}
            <label className="flex items-center justify-between p-3 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08] cursor-pointer">
              <span className="text-xs font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
                Fix detected night-time water leak (~{datasetSummary.water.estimatedLeakLitersPerDay.toLocaleString()} L/day)
              </span>
              <input
                type="checkbox"
                checked={whatIf.fixWaterLeak}
                onChange={(e) => setWhatIf({ ...whatIf, fixWaterLeak: e.target.checked })}
                className="w-4 h-4 accent-emerald-700 rounded cursor-pointer"
              />
            </label>
          </div>

          {/* Live Savings Output */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-[#F4FAF7] dark:bg-[#0B1512]">
              <span className="text-xs text-[#567469] dark:text-[#86A498]">Water Saved</span>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400">
                {whatIfImpact.litersSavedPerMonth.toLocaleString()}
              </p>
              <span className="text-[11px] text-[#567469] dark:text-[#86A498]">Liters / month</span>
            </div>

            <div className="p-4 rounded-2xl bg-[#F4FAF7] dark:bg-[#0B1512]">
              <span className="text-xs text-[#567469] dark:text-[#86A498]">Energy Saved</span>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                {whatIfImpact.kwhSavedPerMonth.toLocaleString()}
              </p>
              <span className="text-[11px] text-[#567469] dark:text-[#86A498]">kWh / month</span>
            </div>

            <div className="p-4 rounded-2xl bg-[#F4FAF7] dark:bg-[#0B1512]">
              <span className="text-xs text-[#567469] dark:text-[#86A498]">CO₂ Avoided</span>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300">
                {whatIfImpact.co2SavedKgPerMonth}
              </p>
              <span className="text-[11px] text-[#567469] dark:text-[#86A498]">kg CO₂ / month</span>
            </div>

            <div className="p-4 rounded-2xl bg-[#F4FAF7] dark:bg-[#0B1512]">
              <span className="text-xs text-[#567469] dark:text-[#86A498]">Estimated Savings</span>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                ₹{whatIfImpact.moneySavedInrPerMonth.toLocaleString()}
              </p>
              <span className="text-[11px] text-[#567469] dark:text-[#86A498]">per month</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Progress bar & Points + Filters */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex-1 min-w-[240px]">
          <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
            <span className="text-[#0F241D] dark:text-[#E6F2ED]">
              Completion Progress ({completedCount} / {actionItems.length} actions)
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
              <Award className="w-4 h-4" />
              <span>{totalPoints} points earned</span>
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-emerald-950/10 dark:bg-emerald-100/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/10 dark:border-emerald-200/15 text-[#0F241D] dark:text-[#E6F2ED]"
          >
            <option value="All">All categories</option>
            <option value="Individual">Individual</option>
            <option value="Household">Household</option>
            <option value="Community">Community</option>
          </select>

          <select
            aria-label="Filter by difficulty"
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/10 dark:border-emerald-200/15 text-[#0F241D] dark:text-[#E6F2ED]"
          >
            <option value="All">All difficulties</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
        </div>
      </Card>

      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <CardSkeleton rows={3} />
          <CardSkeleton rows={3} />
          <CardSkeleton rows={3} />
        </div>
      )}

      {error && !loading && (
        <Card className="p-6 border-red-200 dark:border-red-800/70 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm text-red-700 dark:text-red-300">
            <AlertCircle className="w-5 h-5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchActionPlan()}
            className="px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </Card>
      )}

      {!loading && filteredActions.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredActions.map((item) => {
            const done = completedActionIds.includes(item.id);
            return (
              <Card
                key={item.id}
                hoverLift
                className={`p-5 flex flex-col justify-between transition-opacity ${
                  done ? "opacity-80" : ""
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-[11px] font-semibold text-[#567469] dark:text-[#86A498]">
                      {item.category} · {item.domain} · {item.points || 20} pts
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleActionComplete(item.id)}
                      aria-label={`Mark "${item.title}" as ${done ? "incomplete" : "complete"}`}
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        done
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : "border-emerald-950/25 dark:border-emerald-200/25 hover:border-emerald-600"
                      }`}
                    >
                      {done && <Check className="w-4 h-4" />}
                    </button>
                  </div>

                  <h3
                    className={`mt-2 text-base font-bold text-[#0F241D] dark:text-[#E6F2ED] ${
                      done ? "line-through" : ""
                    }`}
                  >
                    {item.title}
                  </h3>

                  <p className="mt-1.5 text-xs leading-relaxed text-[#4C6B60] dark:text-[#90AFA3]">
                    {item.whyItMatters}
                  </p>

                  <ul className="mt-3 space-y-1.5 text-xs text-[#0F241D] dark:text-[#E6F2ED]">
                    {item.steps.slice(0, 3).map((st, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="font-mono text-emerald-700 dark:text-emerald-400">
                          {idx + 1}.
                        </span>
                        <span>{st}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 pt-3 border-t border-emerald-950/[0.06] dark:border-emerald-200/[0.08] space-y-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[#567469] dark:text-[#86A498]">
                    <span>Difficulty: {item.difficulty}</span>
                    <span>Cost: {item.cost}</span>
                    <span>Impact: {item.timeToImpact}</span>
                  </div>
                  <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                    Est. impact: {item.estimatedImpact}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
