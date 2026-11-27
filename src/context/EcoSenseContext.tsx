import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  ActionItem,
  AIInsightsResult,
  AirPoint,
  Anomaly,
  CityLocation,
  DataSourceMode,
  DatasetSummary,
  DomainType,
  EcoScores,
  EcoSettings,
  EnergyPoint,
  NavPage,
  ReportResult,
  UploadedDatasetState,
  WaterPoint,
} from "../types/ecosense";
import { buildDatasetSummary, computeEcoScores } from "../utils/analytics";
import { detectAllAnomalies } from "../utils/anomalyDetection";
import { DEFAULT_CITY, generateDemoData } from "../utils/demoData";
import { fetchLiveAirQuality } from "../utils/openMeteo";

const SETTINGS_STORAGE_KEY = "ecosense_settings_v1";
const COMPLETED_ACTIONS_KEY = "ecosense_completed_actions_v1";
const REPORT_HISTORY_KEY = "ecosense_report_history_v1";

export const DEFAULT_SETTINGS: EcoSettings = {
  darkMode: false,
  units: "metric",
  co2FactorKgPerKwh: 0.82,
  language: "en",
  thresholds: {
    aqiHigh: 150,
    aqiCritical: 200,
    pm25High: 60,
    waterNightLeakMultiplier: 2.5,
    energySurgeMultiplier: 2.0,
  },
};

export interface ToastItem {
  id: string;
  title: string;
  message: string;
  severity: "Critical" | "High" | "Info";
  anomalyId?: string;
}

interface EcoSenseContextValue {
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  settings: EcoSettings;
  updateSettings: (partial: Partial<EcoSettings>) => void;
  resetAllLocalData: () => void;

  city: CityLocation;
  setCity: (city: CityLocation) => void;
  dataSourceMode: DataSourceMode;
  setDataSourceMode: (mode: DataSourceMode) => void;
  liveAirLoading: boolean;
  liveAirFallbackNotice: string | null;
  dismissLiveNotice: () => void;

  airData: AirPoint[];
  waterData: WaterPoint[];
  energyData: EnergyPoint[];
  dataCleared: boolean;
  clearSessionData: () => void;
  restoreDemoData: () => void;

  uploadedMeta: Partial<Record<DomainType, UploadedDatasetState>>;
  applyUploadedDataset: (params: {
    domain: DomainType;
    meta: UploadedDatasetState;
    airPoints?: AirPoint[];
    waterPoints?: WaterPoint[];
    energyPoints?: EnergyPoint[];
  }) => void;

  lastUpdatedMap: Record<DomainType, string>;
  dataSourceLabels: Record<DomainType, string>;

  anomalies: Anomaly[];
  ecoScores: EcoScores;
  datasetSummary: DatasetSummary;

  selectedAnomaly: Anomaly | null;
  setSelectedAnomaly: (anomaly: Anomaly | null) => void;

  readAlertIds: string[];
  markAllAlertsRead: () => void;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;

  completedActionIds: string[];
  toggleActionComplete: (id: string) => void;
  actionItems: ActionItem[];
  setActionItems: (items: ActionItem[]) => void;

  aiInsights: AIInsightsResult | null;
  setAiInsights: (insights: AIInsightsResult | null) => void;

  reportHistory: ReportResult[];
  addReportToHistory: (report: ReportResult) => void;

  guidedDemoStep: number | null; // 0..4 or null
  setGuidedDemoStep: (step: number | null) => void;

  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
}

const EcoSenseContext = createContext<EcoSenseContextValue | null>(null);

function loadStoredSettings(): EcoSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<EcoSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      thresholds: {
        ...DEFAULT_SETTINGS.thresholds,
        ...(parsed.thresholds ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadStoredStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function loadStoredReports(): ReportResult[] {
  try {
    const raw = localStorage.getItem(REPORT_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as ReportResult[]) : [];
  } catch {
    return [];
  }
}

export const EcoSenseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activePage, setActivePage] = useState<NavPage>("dashboard");
  const [settings, setSettings] = useState<EcoSettings>(loadStoredSettings);
  const [city, setCity] = useState<CityLocation>(DEFAULT_CITY);
  const [dataSourceMode, setDataSourceMode] = useState<DataSourceMode>("demo");

  const initialDemo = useMemo(() => generateDemoData(0), []);
  const [airData, setAirData] = useState<AirPoint[]>(initialDemo.air);
  const [waterData, setWaterData] = useState<WaterPoint[]>(initialDemo.water);
  const [energyData, setEnergyData] = useState<EnergyPoint[]>(initialDemo.energy);
  const [dataCleared, setDataCleared] = useState(false);

  const [uploadedMeta, setUploadedMeta] = useState<Partial<Record<DomainType, UploadedDatasetState>>>({});
  const [lastUpdatedMap, setLastUpdatedMap] = useState<Record<DomainType, string>>({
    air: initialDemo.generatedAt,
    water: initialDemo.generatedAt,
    energy: initialDemo.generatedAt,
  });
  const [dataSourceLabels, setDataSourceLabels] = useState<Record<DomainType, string>>({
    air: "Demo Dataset (90d hourly)",
    water: "Demo Dataset (90d hourly)",
    energy: "Demo Dataset (90d hourly)",
  });

  const [liveAirLoading, setLiveAirLoading] = useState(false);
  const [liveAirFallbackNotice, setLiveAirFallbackNotice] = useState<string | null>(null);

  const [selectedAnomaly, setSelectedAnomaly] = useState<Anomaly | null>(null);
  const [readAlertIds, setReadAlertIds] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [completedActionIds, setCompletedActionIds] = useState<string[]>(() =>
    loadStoredStringArray(COMPLETED_ACTIONS_KEY)
  );
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [aiInsights, setAiInsights] = useState<AIInsightsResult | null>(null);
  const [reportHistory, setReportHistory] = useState<ReportResult[]>(loadStoredReports);
  const [guidedDemoStep, setGuidedDemoStep] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Sync dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle("dark", settings.darkMode);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore quota errors
    }
  }, [settings]);

  const updateSettings = useCallback((partial: Partial<EcoSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...partial,
      thresholds: partial.thresholds
        ? { ...prev.thresholds, ...partial.thresholds }
        : prev.thresholds,
    }));
  }, []);

  // Load live or city-seeded demo air data when city or dataSourceMode changes
  useEffect(() => {
    if (dataCleared) return;
    if (uploadedMeta.air) return; // Uploaded air CSV takes session priority until cleared/restored

    let cancelled = false;
    const citySeed = Math.abs(Math.round(city.latitude * 10 + city.longitude * 10));

    if (dataSourceMode === "demo") {
      setLiveAirFallbackNotice(null);
      setLiveAirLoading(false);
      const demo = generateDemoData(citySeed % 17);
      setAirData(demo.air);
      setWaterData((prev) => (uploadedMeta.water ? prev : demo.water));
      setEnergyData((prev) => (uploadedMeta.energy ? prev : demo.energy));
      setLastUpdatedMap((prev) => ({
        ...prev,
        air: demo.generatedAt,
        ...(uploadedMeta.water ? {} : { water: demo.generatedAt }),
        ...(uploadedMeta.energy ? {} : { energy: demo.generatedAt }),
      }));
      setDataSourceLabels((prev) => ({
        ...prev,
        air: "Demo Dataset (90d hourly)",
        ...(uploadedMeta.water ? {} : { water: "Demo Dataset (90d hourly)" }),
        ...(uploadedMeta.energy ? {} : { energy: "Demo Dataset (90d hourly)" }),
      }));
      return;
    }

    // Live Air Quality via Open-Meteo
    setLiveAirLoading(true);
    setLiveAirFallbackNotice(null);

    fetchLiveAirQuality(city)
      .then((result) => {
        if (cancelled) return;
        setAirData(result.points);
        setLastUpdatedMap((prev) => ({ ...prev, air: result.fetchedAt }));
        setDataSourceLabels((prev) => ({
          ...prev,
          air: `Open-Meteo Live (${city.name})`,
        }));
      })
      .catch((err) => {
        if (cancelled) return;
        const fallback = generateDemoData(citySeed % 17);
        setAirData(fallback.air);
        setLastUpdatedMap((prev) => ({ ...prev, air: fallback.generatedAt }));
        setDataSourceLabels((prev) => ({
          ...prev,
          air: "Demo Fallback (Live API unavailable)",
        }));
        setLiveAirFallbackNotice(
          `Could not reach Open-Meteo for ${city.name} (${err instanceof Error ? err.message : "network error"}). Showing demo air data automatically.`
        );
      })
      .finally(() => {
        if (!cancelled) setLiveAirLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [city, dataSourceMode, dataCleared, uploadedMeta.air, uploadedMeta.water, uploadedMeta.energy]);

  const anomalies = useMemo(
    () =>
      dataCleared
        ? []
        : detectAllAnomalies(airData, waterData, energyData, settings.thresholds),
    [airData, waterData, energyData, settings.thresholds, dataCleared]
  );

  const ecoScores = useMemo(
    () =>
      dataCleared
        ? { overall: 0, air: 0, water: 0, energy: 0 }
        : computeEcoScores(airData, waterData, energyData, anomalies),
    [airData, waterData, energyData, anomalies, dataCleared]
  );

  const locationDisplay = [city.name, city.region].filter(Boolean).join(", ");

  const datasetSummary = useMemo(
    () =>
      buildDatasetSummary({
        locationName: locationDisplay,
        dataSourceLabel: dataSourceLabels.air,
        lastUpdated: lastUpdatedMap.air,
        air: airData,
        water: waterData,
        energy: energyData,
        anomalies,
        settings,
      }),
    [locationDisplay, dataSourceLabels.air, lastUpdatedMap.air, airData, waterData, energyData, anomalies, settings]
  );

  // Trigger toast notification when a new critical anomaly appears
  useEffect(() => {
    const criticals = anomalies.filter((a) => a.severity === "Critical").slice(0, 2);
    if (criticals.length === 0) return;

    setToasts((prev) => {
      const existingIds = new Set(prev.map((t) => t.anomalyId));
      const newOnes: ToastItem[] = [];
      for (const c of criticals) {
        if (!readAlertIds.includes(c.id) && !existingIds.has(c.id)) {
          newOnes.push({
            id: `toast-${c.id}`,
            anomalyId: c.id,
            title: `Critical ${c.domain.toUpperCase()} Alert`,
            message: `${c.metric}: ${c.value} ${c.unit} detected`,
            severity: "Critical",
          });
        }
      }
      return newOnes.length > 0 ? [...newOnes, ...prev].slice(0, 3) : prev;
    });
  }, [anomalies, readAlertIds]);

  const pushToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 4));
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const markAllAlertsRead = useCallback(() => {
    setReadAlertIds(anomalies.map((a) => a.id));
  }, [anomalies]);

  const toggleActionComplete = useCallback((id: string) => {
    setCompletedActionIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(COMPLETED_ACTIONS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const addReportToHistory = useCallback((report: ReportResult) => {
    setReportHistory((prev) => {
      const next = [report, ...prev].slice(0, 12);
      try {
        localStorage.setItem(REPORT_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const applyUploadedDataset = useCallback(
    (params: {
      domain: DomainType;
      meta: UploadedDatasetState;
      airPoints?: AirPoint[];
      waterPoints?: WaterPoint[];
      energyPoints?: EnergyPoint[];
    }) => {
      setDataCleared(false);
      setUploadedMeta((prev) => ({ ...prev, [params.domain]: params.meta }));
      setLastUpdatedMap((prev) => ({ ...prev, [params.domain]: params.meta.uploadedAt }));
      setDataSourceLabels((prev) => ({
        ...prev,
        [params.domain]: `Uploaded CSV/Excel (${params.meta.fileName})`,
      }));
      if (params.domain === "air" && params.airPoints) setAirData(params.airPoints);
      if (params.domain === "water" && params.waterPoints) setWaterData(params.waterPoints);
      if (params.domain === "energy" && params.energyPoints) setEnergyData(params.energyPoints);
      // Invalidate old AI insights so user gets fresh analysis of uploaded data
      setAiInsights(null);
    },
    []
  );

  const clearSessionData = useCallback(() => {
    setAirData([]);
    setWaterData([]);
    setEnergyData([]);
    setUploadedMeta({});
    setAiInsights(null);
    setActionItems([]);
    setDataCleared(true);
  }, []);

  const restoreDemoData = useCallback(() => {
    const fresh = generateDemoData(0);
    setDataCleared(false);
    setUploadedMeta({});
    setDataSourceMode("demo");
    setAirData(fresh.air);
    setWaterData(fresh.water);
    setEnergyData(fresh.energy);
    setLastUpdatedMap({
      air: fresh.generatedAt,
      water: fresh.generatedAt,
      energy: fresh.generatedAt,
    });
    setDataSourceLabels({
      air: "Demo Dataset (90d hourly)",
      water: "Demo Dataset (90d hourly)",
      energy: "Demo Dataset (90d hourly)",
    });
    setAiInsights(null);
  }, []);

  const resetAllLocalData = useCallback(() => {
    try {
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
      localStorage.removeItem(COMPLETED_ACTIONS_KEY);
      localStorage.removeItem(REPORT_HISTORY_KEY);
    } catch {
      // ignore
    }
    setSettings(DEFAULT_SETTINGS);
    setCompletedActionIds([]);
    setReportHistory([]);
    setReadAlertIds([]);
    restoreDemoData();
  }, [restoreDemoData]);

  const value: EcoSenseContextValue = {
    activePage,
    setActivePage,
    settings,
    updateSettings,
    resetAllLocalData,
    city,
    setCity,
    dataSourceMode,
    setDataSourceMode,
    liveAirLoading,
    liveAirFallbackNotice,
    dismissLiveNotice: () => setLiveAirFallbackNotice(null),
    airData,
    waterData,
    energyData,
    dataCleared,
    clearSessionData,
    restoreDemoData,
    uploadedMeta,
    applyUploadedDataset,
    lastUpdatedMap,
    dataSourceLabels,
    anomalies,
    ecoScores,
    datasetSummary,
    selectedAnomaly,
    setSelectedAnomaly,
    readAlertIds,
    markAllAlertsRead,
    toasts,
    pushToast,
    dismissToast,
    completedActionIds,
    toggleActionComplete,
    actionItems,
    setActionItems,
    aiInsights,
    setAiInsights,
    reportHistory,
    addReportToHistory,
    guidedDemoStep,
    setGuidedDemoStep,
    settingsOpen,
    setSettingsOpen,
  };

  return <EcoSenseContext.Provider value={value}>{children}</EcoSenseContext.Provider>;
};

export function useEcoSense(): EcoSenseContextValue {
  const ctx = useContext(EcoSenseContext);
  if (!ctx) throw new Error("useEcoSense must be used inside EcoSenseProvider");
  return ctx;
}
