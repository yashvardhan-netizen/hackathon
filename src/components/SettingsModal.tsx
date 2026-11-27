import React, { useState } from "react";
import { Check, Moon, RotateCcw, ShieldCheck, Sun, Trash2, X } from "lucide-react";
import { useEcoSense } from "../context/EcoSenseContext";

export const SettingsModal: React.FC = () => {
  const {
    settingsOpen,
    setSettingsOpen,
    settings,
    updateSettings,
    resetAllLocalData,
    clearSessionData,
    city,
  } = useEcoSense();

  const [confirmClear, setConfirmClear] = useState(false);

  if (!settingsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-[#111E1A] rounded-[24px] border border-emerald-950/10 dark:border-emerald-200/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-950/[0.07] dark:border-emerald-200/[0.08]">
          <div>
            <h2
              id="settings-modal-title"
              className="text-lg font-bold text-[#0F241D] dark:text-[#E6F2ED]"
            >
              EcoSense Settings
            </h2>
            <p className="text-xs text-[#567469] dark:text-[#86A498]">
              Active location: {city.name}, {city.country}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label="Close settings"
            className="p-2 rounded-xl text-[#4C6B60] hover:bg-emerald-950/5 dark:text-[#90AFA3] dark:hover:bg-emerald-100/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Appearance & Language */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#4C6B60] dark:text-[#90AFA3]">
                Theme Mode
              </label>
              <button
                type="button"
                onClick={() => updateSettings({ darkMode: !settings.darkMode })}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-emerald-950/10 dark:border-emerald-200/15 bg-[#F4FAF7] dark:bg-[#0B1512] text-sm font-medium text-[#0F241D] dark:text-[#E6F2ED] cursor-pointer"
              >
                <span>{settings.darkMode ? "Dark Mode" : "Light Mode"}</span>
                {settings.darkMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#4C6B60] dark:text-[#90AFA3]">
                Default AI Language
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-emerald-950/5 dark:bg-emerald-100/10">
                <button
                  type="button"
                  onClick={() => updateSettings({ language: "en" })}
                  className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    settings.language === "en"
                      ? "bg-white dark:bg-[#192D26] text-[#0F241D] dark:text-white shadow-sm"
                      : "text-[#4C6B60] dark:text-[#90AFA3]"
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ language: "hi" })}
                  className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    settings.language === "hi"
                      ? "bg-white dark:bg-[#192D26] text-[#0F241D] dark:text-white shadow-sm"
                      : "text-[#4C6B60] dark:text-[#90AFA3]"
                  }`}
                >
                  हिंदी (Hindi)
                </button>
              </div>
            </div>
          </div>

          {/* Units & CO2 Emission Factor */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#4C6B60] dark:text-[#90AFA3]">
                Measurement Units
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-emerald-950/5 dark:bg-emerald-100/10">
                <button
                  type="button"
                  onClick={() => updateSettings({ units: "metric" })}
                  className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    settings.units === "metric"
                      ? "bg-white dark:bg-[#192D26] text-[#0F241D] dark:text-white shadow-sm"
                      : "text-[#4C6B60] dark:text-[#90AFA3]"
                  }`}
                >
                  Metric (L, °C)
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ units: "imperial" })}
                  className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    settings.units === "imperial"
                      ? "bg-white dark:bg-[#192D26] text-[#0F241D] dark:text-white shadow-sm"
                      : "text-[#4C6B60] dark:text-[#90AFA3]"
                  }`}
                >
                  Imperial (gal, °F)
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="co2-factor-input"
                className="text-xs font-semibold text-[#4C6B60] dark:text-[#90AFA3]"
              >
                Grid CO₂ Factor (kg CO₂ / kWh)
              </label>
              <input
                id="co2-factor-input"
                type="number"
                step="0.01"
                min="0.05"
                max="2.0"
                value={settings.co2FactorKgPerKwh}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val > 0) {
                    updateSettings({ co2FactorKgPerKwh: val });
                  }
                }}
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 bg-[#F4FAF7] dark:bg-[#0B1512] text-sm font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]"
              />
            </div>
          </div>

          {/* Editable Alert Thresholds */}
          <div className="space-y-3 pt-2 border-t border-emerald-950/[0.07] dark:border-emerald-200/[0.08]">
            <h3 className="text-sm font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
              Anomaly Alert Thresholds
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="thr-aqi-high"
                  className="block text-xs text-[#567469] dark:text-[#86A498] mb-1"
                >
                  AQI High Alert
                </label>
                <input
                  id="thr-aqi-high"
                  type="number"
                  value={settings.thresholds.aqiHigh}
                  onChange={(e) =>
                    updateSettings({
                      thresholds: {
                        ...settings.thresholds,
                        aqiHigh: Math.max(50, Number(e.target.value) || 150),
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-[#F4FAF7] dark:bg-[#0B1512] text-sm font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]"
                />
              </div>

              <div>
                <label
                  htmlFor="thr-aqi-crit"
                  className="block text-xs text-[#567469] dark:text-[#86A498] mb-1"
                >
                  AQI Critical Alert
                </label>
                <input
                  id="thr-aqi-crit"
                  type="number"
                  value={settings.thresholds.aqiCritical}
                  onChange={(e) =>
                    updateSettings({
                      thresholds: {
                        ...settings.thresholds,
                        aqiCritical: Math.max(100, Number(e.target.value) || 200),
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-[#F4FAF7] dark:bg-[#0B1512] text-sm font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]"
                />
              </div>

              <div>
                <label
                  htmlFor="thr-pm25"
                  className="block text-xs text-[#567469] dark:text-[#86A498] mb-1"
                >
                  PM2.5 24h Threshold (µg/m³)
                </label>
                <input
                  id="thr-pm25"
                  type="number"
                  value={settings.thresholds.pm25High}
                  onChange={(e) =>
                    updateSettings({
                      thresholds: {
                        ...settings.thresholds,
                        pm25High: Math.max(15, Number(e.target.value) || 60),
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-[#F4FAF7] dark:bg-[#0B1512] text-sm font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]"
                />
              </div>

              <div>
                <label
                  htmlFor="thr-water"
                  className="block text-xs text-[#567469] dark:text-[#86A498] mb-1"
                >
                  Night Water Leak Multiplier (×)
                </label>
                <input
                  id="thr-water"
                  type="number"
                  step="0.1"
                  value={settings.thresholds.waterNightLeakMultiplier}
                  onChange={(e) =>
                    updateSettings({
                      thresholds: {
                        ...settings.thresholds,
                        waterNightLeakMultiplier: Math.max(1.2, Number(e.target.value) || 2.5),
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-[#F4FAF7] dark:bg-[#0B1512] text-sm font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]"
                />
              </div>

              <div className="col-span-2">
                <label
                  htmlFor="thr-energy"
                  className="block text-xs text-[#567469] dark:text-[#86A498] mb-1"
                >
                  Energy Surge Multiplier vs Rolling Baseline (×)
                </label>
                <input
                  id="thr-energy"
                  type="number"
                  step="0.1"
                  value={settings.thresholds.energySurgeMultiplier}
                  onChange={(e) =>
                    updateSettings({
                      thresholds: {
                        ...settings.thresholds,
                        energySurgeMultiplier: Math.max(1.2, Number(e.target.value) || 2.0),
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-[#F4FAF7] dark:bg-[#0B1512] text-sm font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]"
                />
              </div>
            </div>
          </div>

          {/* Privacy Note */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-300" />
            <div>
              <strong>Privacy & Local Storage:</strong> Settings, completed actions, and generated report summaries are saved locally in your browser. Uploaded CSV/Excel datasets stay strictly in session memory and are never stored permanently; only compact statistical summaries are sent for AI analysis.
            </div>
          </div>

          {/* Data Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-950/[0.07] dark:border-emerald-200/[0.08]">
            <button
              type="button"
              onClick={() => {
                clearSessionData();
                setSettingsOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-[#4C6B60] dark:text-[#90AFA3] hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear session dataset (show empty state)</span>
            </button>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950/80 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear all local data</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  resetAllLocalData();
                  setConfirmClear(false);
                  setSettingsOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Confirm reset all local data</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
