export type NavPage =
  | "dashboard"
  | "air"
  | "water"
  | "energy"
  | "upload"
  | "insights"
  | "actions"
  | "reports"
  | "chat";

export type DataSourceMode = "demo" | "live";
export type DomainType = "air" | "water" | "energy";
export type SeverityLevel = "Low" | "Medium" | "High" | "Critical";
export type LanguageCode = "en" | "hi";

export interface AirPoint {
  timestamp: string; // ISO string
  pm25: number;
  pm10: number;
  no2: number;
  co: number; // µg/m³ or mg/m³ scaled
  o3: number;
  aqi: number;
  temperature: number;
  humidity: number;
}

export interface WaterPoint {
  timestamp: string;
  liters: number;
  category?: string;
}

export interface EnergyPoint {
  timestamp: string;
  kwh: number;
  isPeak: boolean;
  hvacKwh: number;
  lightingKwh: number;
  appliancesKwh: number;
  otherKwh: number;
  category?: string;
}

export interface Anomaly {
  id: string;
  domain: DomainType;
  timestamp: string;
  metric: string;
  value: number;
  unit: string;
  expectedMin: number;
  expectedMax: number;
  severity: SeverityLevel;
  reason: string;
}

export interface CityLocation {
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
}

export interface AlertThresholds {
  aqiHigh: number;
  aqiCritical: number;
  pm25High: number;
  waterNightLeakMultiplier: number;
  energySurgeMultiplier: number;
}

export interface EcoSettings {
  darkMode: boolean;
  units: "metric" | "imperial";
  co2FactorKgPerKwh: number;
  thresholds: AlertThresholds;
  language: LanguageCode;
}

export interface EcoScores {
  overall: number;
  air: number;
  water: number;
  energy: number;
}

export interface ForecastPoint {
  date: string;
  actual?: number;
  forecast?: number;
  lower?: number;
  upper?: number;
}

export interface DataQualitySummary {
  totalRows: number;
  validRows: number;
  missingValuesRemoved: number;
  duplicatesRemoved: number;
  invalidTypeRows: number;
  dateRange: string;
}

export interface UploadedDatasetState {
  domain: DomainType;
  fileName: string;
  uploadedAt: string;
  quality: DataQualitySummary;
  previewRows: Array<Record<string, string | number>>;
}

export interface DatasetSummary {
  locationName: string;
  dataSourceLabel: string;
  lastUpdated: string;
  ecoScores: EcoScores;
  air: {
    latestAqi: number;
    category: string;
    avgPm25: number;
    maxPm25: number;
    avgPm10: number;
    avgNo2: number;
    avgO3: number;
    avgCo: number;
    trendPercent: number;
    forecast7dAqi: number[];
  };
  water: {
    todayLiters: number;
    dailyAvgLiters: number;
    nightBaselineLitersPerHr: number;
    normalNightBaselineLitersPerHr: number;
    estimatedLeakLitersPerDay: number;
    trendPercent: number;
    forecast7dLiters: number[];
  };
  energy: {
    todayKwh: number;
    dailyAvgKwh: number;
    peakSharePercent: number;
    co2FactorKgPerKwh: number;
    estimatedDailyCo2Kg: number;
    trendPercent: number;
    forecast7dKwh: number[];
  };
  topAnomalies: Array<{
    domain: DomainType;
    timestamp: string;
    metric: string;
    value: number;
    unit: string;
    expectedRange: string;
    severity: SeverityLevel;
    reason: string;
  }>;
  totalAnomalies: number;
}

export interface AnomalyExplanation {
  plainExplanation: string;
  likelyHypotheses: string[];
  immediateActions: string[];
  healthOrImpactNote: string;
  confidence: string;
}

export interface AIInsightsResult {
  plainLanguageSummary: string;
  overallConfidence: string;
  keyFindings: Array<{
    title: string;
    detail: string;
    domain: string;
    severity: string;
    confidence: string;
  }>;
  risks: Array<{
    riskTitle: string;
    likelihood: string;
    impact: string;
    affectedGroup: string;
    advisoryNote: string;
  }>;
  rootCauseHypotheses: Array<{
    hypothesis: string;
    supportingEvidence: string;
    confidence: string;
  }>;
  forecastNarration: string;
}

export interface ActionItem {
  id: string;
  title: string;
  category: "Individual" | "Household" | "Community" | string;
  domain: "Air" | "Water" | "Energy" | string;
  whyItMatters: string;
  steps: string[];
  difficulty: "Easy" | "Medium" | "Hard" | string;
  cost: "Free" | "Low" | "Medium" | "High" | string;
  timeToImpact: string;
  estimatedImpact: string;
  points: number;
}

export interface ReportResult {
  id: string;
  createdAt: string;
  period: "weekly" | "monthly";
  audience: "citizen" | "official";
  language: LanguageCode;
  locationName: string;
  title: string;
  periodLabel: string;
  executiveSummary: string;
  domainHighlights: Array<{
    domain: string;
    headlineMetric: string;
    narrative: string;
  }>;
  anomalyDigest: string;
  riskAssessment: string;
  recommendations: string[];
  methodologyNote: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  isStreaming?: boolean;
}
