import React, { useEffect } from "react";
import { ArrowRight, Compass, X } from "lucide-react";
import { useEcoSense } from "../context/EcoSenseContext";
import { NavPage } from "../types/ecosense";

interface StepConfig {
  title: string;
  description: string;
  page: NavPage;
  actionHint?: string;
}

const STEPS: StepConfig[] = [
  {
    title: "1. Community Eco Health Overview",
    description:
      "Start on the Dashboard to inspect your 0–100 Eco Health Score, live domain trends, and active critical alerts ranked by severity.",
    page: "dashboard",
  },
  {
    title: "2. Clickable Anomaly Investigation",
    description:
      "Every chart marks statistical anomalies (z-score, IQR, and threshold breaches) with red dots. We've opened a detected anomaly panel so you can see Gemini diagnose root-cause hypotheses and immediate steps.",
    page: "air",
  },
  {
    title: "3. Structured AI Insights & 7-Day Forecast",
    description:
      "EcoSense sends only compact statistical summaries to Gemini—yielding plain-language findings, risks, confidence ratings, and a 7-day statistical forecast with Hindi and 'Explain like I'm 12' toggles.",
    page: "insights",
  },
  {
    title: "4. Action Plan & What-If Simulator",
    description:
      "Check off household and city sustainability actions to earn impact points, or drag the What-If sliders to simulate real-time kWh, water, CO₂, and cost savings.",
    page: "actions",
  },
  {
    title: "5. Citizen & City Official Reports",
    description:
      "Generate a full weekly or monthly report tailored for residents or municipal officials, then print/save as PDF, copy text, or export anomalies to CSV.",
    page: "reports",
  },
];

export const GuidedDemoOverlay: React.FC = () => {
  const {
    guidedDemoStep,
    setGuidedDemoStep,
    setActivePage,
    anomalies,
    setSelectedAnomaly,
  } = useEcoSense();

  useEffect(() => {
    if (guidedDemoStep === null) return;
    const step = STEPS[guidedDemoStep];
    if (!step) return;
    setActivePage(step.page);
    if (guidedDemoStep === 1 && anomalies.length > 0) {
      setSelectedAnomaly(anomalies[0]);
    } else if (guidedDemoStep !== 1) {
      setSelectedAnomaly(null);
    }
  }, [guidedDemoStep, setActivePage, anomalies, setSelectedAnomaly]);

  if (guidedDemoStep === null) return null;

  const step = STEPS[guidedDemoStep];
  const isLast = guidedDemoStep === STEPS.length - 1;

  return (
    <div
      className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-md bg-[#0B2E24] text-white rounded-2xl shadow-2xl border border-emerald-400/30 p-5"
      role="region"
      aria-label="Guided demo tour"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
          <Compass className="w-4 h-4" aria-hidden="true" />
          <span>
            Guided Demo · Step {guidedDemoStep + 1} of {STEPS.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setSelectedAnomaly(null);
            setGuidedDemoStep(null);
          }}
          aria-label="Exit guided demo"
          className="p-1 rounded-lg text-emerald-200/80 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <h3 className="mt-2 text-base font-bold text-white">{step.title}</h3>
      <p className="mt-1.5 text-xs leading-relaxed text-emerald-100/90">{step.description}</p>

      <div className="mt-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {STEPS.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Go to step ${idx + 1}`}
              onClick={() => setGuidedDemoStep(idx)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === guidedDemoStep ? "w-5 bg-emerald-400" : "w-1.5 bg-emerald-700"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          {guidedDemoStep > 0 && (
            <button
              type="button"
              onClick={() => setGuidedDemoStep(guidedDemoStep - 1)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-emerald-200 hover:bg-white/10 cursor-pointer"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isLast) {
                setSelectedAnomaly(null);
                setGuidedDemoStep(null);
              } else {
                setGuidedDemoStep(guidedDemoStep + 1);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-[#071A14] cursor-pointer"
          >
            <span>{isLast ? "Finish Tour" : "Next Step"}</span>
            {!isLast && <ArrowRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
