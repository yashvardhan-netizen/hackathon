import React from "react";
import { AlertTriangle, Info, ShieldAlert, X } from "lucide-react";
import { useEcoSense } from "../context/EcoSenseContext";

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast, anomalies, setSelectedAnomaly } = useEcoSense();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-20 right-4 z-40 flex flex-col gap-2.5 w-[calc(100%-2rem)] max-w-sm pointer-events-none no-print"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const matched = anomalies.find((a) => a.id === toast.anomalyId);
        const isInfo = toast.severity === "Info";
        const isHigh = toast.severity === "High";
        const borderClass = isInfo
          ? "border-amber-200 dark:border-amber-800/70"
          : isHigh
          ? "border-orange-200 dark:border-orange-800/70"
          : "border-red-200 dark:border-red-800/70";
        const iconWrapClass = isInfo
          ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
          : isHigh
          ? "bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300"
          : "bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300";

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#13231E] border ${borderClass} shadow-lg`}
          >
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconWrapClass}`}>
              {isInfo ? (
                <Info className="w-4 h-4" aria-hidden="true" />
              ) : isHigh ? (
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                {toast.title}
              </p>
              <p className="text-xs text-[#4C6B60] dark:text-[#90AFA3] mt-0.5">
                {toast.message}
              </p>
              {matched && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAnomaly(matched);
                    dismissToast(toast.id);
                  }}
                  className="mt-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                >
                  Inspect anomaly with AI →
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg text-[#567469] hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
