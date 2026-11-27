import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  Compass,
  Loader2,
  MapPin,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import { useEcoSense } from "../../context/EcoSenseContext";
import { CityLocation } from "../../types/ecosense";
import { PRESET_CITIES } from "../../utils/demoData";
import { searchCities } from "../../utils/openMeteo";
import { SeverityBadge } from "../ui/Badge";

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileMenu }) => {
  const {
    city,
    setCity,
    dataSourceMode,
    setDataSourceMode,
    liveAirLoading,
    settings,
    updateSettings,
    setSettingsOpen,
    anomalies,
    readAlertIds,
    markAllAlertsRead,
    setSelectedAnomaly,
    setGuidedDemoStep,
  } = useEcoSense();

  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CityLocation[]>(PRESET_CITIES);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const cityRef = useRef<HTMLDivElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (cityRef.current && !cityRef.current.contains(e.target as Node)) {
        setCityDropdownOpen(false);
      }
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const q = cityQuery.trim();
    if (q.length < 2) {
      setSearchResults(PRESET_CITIES);
      setSearchError(null);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await searchCities(q);
        setSearchResults(res.length > 0 ? res : []);
      } catch {
        // Fallback filter across presets if geocoding unreachable
        const localMatches = PRESET_CITIES.filter(
          (c) =>
            c.name.toLowerCase().includes(q.toLowerCase()) ||
            c.region.toLowerCase().includes(q.toLowerCase()) ||
            c.country.toLowerCase().includes(q.toLowerCase())
        );
        setSearchResults(localMatches);
        setSearchError("Live city search unavailable; showing preset cities.");
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [cityQuery]);

  const unreadAlerts = anomalies.filter(
    (a) => (a.severity === "Critical" || a.severity === "High") && !readAlertIds.includes(a.id)
  );

  return (
    <header className="sticky top-0 z-30 bg-[#F4FAF7]/90 dark:bg-[#0A1411]/90 backdrop-blur-md border-b border-emerald-950/[0.07] dark:border-emerald-200/[0.08] px-4 lg:px-7 py-3 no-print">
      <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Mobile hamburger + City selector */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15 text-[#0F241D] dark:text-[#E6F2ED] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="relative" ref={cityRef}>
            <button
              type="button"
              onClick={() => setCityDropdownOpen((v) => !v)}
              aria-expanded={cityDropdownOpen}
              aria-label="Select city or location"
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15 text-sm font-medium text-[#0F241D] dark:text-[#E6F2ED] hover:border-emerald-600/40 transition-colors whitespace-nowrap max-w-[240px] sm:max-w-xs cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span className="truncate">
                {city.name}
                {city.region ? `, ${city.region}` : ""}
              </span>
            </button>

            {cityDropdownOpen && (
              <div className="absolute left-0 mt-2 w-72 sm:w-80 bg-white dark:bg-[#13231E] rounded-2xl border border-emerald-950/10 dark:border-emerald-200/15 shadow-xl p-3 z-50">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#567469] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="Search any city worldwide..."
                    aria-label="Search city"
                    className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/10 dark:border-emerald-200/15 text-sm text-[#0F241D] dark:text-[#E6F2ED] placeholder:text-[#567469] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    autoFocus
                  />
                  {searching && (
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600 absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                </div>

                {searchError && (
                  <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300 px-1">
                    {searchError}
                  </p>
                )}

                <div className="mt-2 max-h-56 overflow-y-auto divide-y divide-emerald-950/[0.05] dark:divide-emerald-200/[0.06]">
                  {searchResults.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#567469] dark:text-[#86A498]">
                      No cities matched &ldquo;{cityQuery}&rdquo;
                    </p>
                  ) : (
                    searchResults.map((c, idx) => (
                      <button
                        key={`${c.name}-${c.latitude}-${idx}`}
                        type="button"
                        onClick={() => {
                          setCity(c);
                          setCityDropdownOpen(false);
                          setCityQuery("");
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#0F241D] dark:text-[#E6F2ED] truncate">
                            {c.name}
                          </p>
                          <p className="text-xs text-[#567469] dark:text-[#86A498] truncate">
                            {[c.region, c.country].filter(Boolean).join(", ")}
                          </p>
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-[#567469] dark:text-[#86A498] shrink-0">
                          {c.latitude.toFixed(1)}, {c.longitude.toFixed(1)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Demo/Live switch, Guided Demo, Alerts Bell, Dark Mode, Settings */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Demo / Live data switch */}
          <div
            className="flex items-center p-1 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15"
            role="group"
            aria-label="Data source mode"
          >
            <button
              type="button"
              onClick={() => setDataSourceMode("demo")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                dataSourceMode === "demo"
                  ? "bg-[#0B2E24] text-white dark:bg-emerald-600"
                  : "text-[#4C6B60] dark:text-[#90AFA3] hover:text-[#0F241D] dark:hover:text-white"
              }`}
            >
              Demo data
            </button>
            <button
              type="button"
              onClick={() => setDataSourceMode("live")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                dataSourceMode === "live"
                  ? "bg-teal-700 text-white dark:bg-teal-600"
                  : "text-[#4C6B60] dark:text-[#90AFA3] hover:text-[#0F241D] dark:hover:text-white"
              }`}
            >
              {liveAirLoading && <Loader2 className="w-3 h-3 animate-spin" />}
              <span>Live data</span>
            </button>
          </div>

          {/* Guided Demo */}
          <button
            type="button"
            onClick={() => setGuidedDemoStep(0)}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Compass className="w-4 h-4" />
            <span>Guided demo</span>
          </button>

          {/* Alerts Bell */}
          <div className="relative" ref={alertsRef}>
            <button
              type="button"
              onClick={() => setAlertsOpen((v) => !v)}
              aria-label={`Notifications (${unreadAlerts.length} unread)`}
              className="relative p-2.5 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15 text-[#0F241D] dark:text-[#E6F2ED] hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadAlerts.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center">
                  {unreadAlerts.length > 9 ? "9+" : unreadAlerts.length}
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-[#13231E] rounded-2xl border border-emerald-950/10 dark:border-emerald-200/15 shadow-xl p-4 z-50">
                <div className="flex items-center justify-between pb-2.5 border-b border-emerald-950/[0.07] dark:border-emerald-200/[0.08]">
                  <span className="text-sm font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                    Active Alerts ({anomalies.length})
                  </span>
                  {unreadAlerts.length > 0 && (
                    <button
                      type="button"
                      onClick={markAllAlertsRead}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="mt-2 max-h-72 overflow-y-auto space-y-2">
                  {anomalies.slice(0, 6).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setSelectedAnomaly(a);
                        setAlertsOpen(false);
                      }}
                      className="w-full text-left p-2.5 rounded-xl hover:bg-[#F4FAF7] dark:hover:bg-[#0B1512] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <SeverityBadge severity={a.severity} />
                        <span className="text-[11px] text-[#567469] dark:text-[#86A498] tabular-nums">
                          {new Date(a.timestamp).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
                        {a.metric}: {a.value} {a.unit}
                      </p>
                      <p className="text-[11px] text-[#567469] dark:text-[#86A498] line-clamp-2">
                        {a.reason}
                      </p>
                    </button>
                  ))}
                  {anomalies.length === 0 && (
                    <p className="py-4 text-center text-xs text-[#567469] dark:text-[#86A498]">
                      No active anomalies detected.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Dark Mode toggle */}
          <button
            type="button"
            onClick={() => updateSettings({ darkMode: !settings.darkMode })}
            aria-label={settings.darkMode ? "Switch to light mode" : "Switch to dark mode"}
            className="p-2.5 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15 text-[#0F241D] dark:text-[#E6F2ED] hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
          >
            {settings.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Settings */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open EcoSense settings"
            className="p-2.5 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15 text-[#0F241D] dark:text-[#E6F2ED] hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
