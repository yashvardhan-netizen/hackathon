import Papa from "papaparse";
import * as XLSX from "xlsx";
import {
  AirPoint,
  DataQualitySummary,
  DomainType,
  EnergyPoint,
  WaterPoint,
} from "../types/ecosense";

export interface ParsedTabularFile {
  headers: string[];
  rows: Array<Record<string, unknown>>;
  detectedMapping: ColumnMapping;
  detectedDomain: DomainType;
}

export interface ColumnMapping {
  timestampCol: string;
  valueCol: string;
  categoryCol: string;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function detectColumnsAndDomain(headers: string[]): {
  mapping: ColumnMapping;
  domain: DomainType;
} {
  let timestampCol = "";
  let valueCol = "";
  let categoryCol = "";
  let domain: DomainType = "air";

  const timeCandidates = ["timestamp", "datetime", "date", "time", "createdat", "recordedat", "day"];
  for (const h of headers) {
    const norm = normalizeHeader(h);
    if (timeCandidates.some((c) => norm.includes(c))) {
      timestampCol = h;
      break;
    }
  }
  if (!timestampCol && headers.length > 0) timestampCol = headers[0];

  const airCandidates = ["pm25", "pm2.5", "aqi", "pm10", "no2", "ozone", "o3"];
  const waterCandidates = ["liter", "litre", "water", "flow", "gallons", "m3"];
  const energyCandidates = ["kwh", "energy", "power", "electricity", "watt", "load"];

  for (const h of headers) {
    if (h === timestampCol) continue;
    const norm = normalizeHeader(h);
    if (airCandidates.some((c) => norm.includes(c.replace(".", "")))) {
      valueCol = h;
      domain = "air";
      break;
    }
    if (waterCandidates.some((c) => norm.includes(c))) {
      valueCol = h;
      domain = "water";
      break;
    }
    if (energyCandidates.some((c) => norm.includes(c))) {
      valueCol = h;
      domain = "energy";
      break;
    }
  }

  if (!valueCol) {
    const fallbackVal = headers.find((h) => {
      const norm = normalizeHeader(h);
      return (
        h !== timestampCol &&
        (norm.includes("val") || norm.includes("reading") || norm.includes("usage") || norm.includes("amount"))
      );
    });
    valueCol = fallbackVal || headers[1] || "";
  }

  const catCandidates = ["category", "type", "appliance", "zone", "source", "sensor", "location"];
  for (const h of headers) {
    if (h === timestampCol || h === valueCol) continue;
    const norm = normalizeHeader(h);
    if (catCandidates.some((c) => norm.includes(c))) {
      categoryCol = h;
      break;
    }
  }

  return {
    mapping: { timestampCol, valueCol, categoryCol },
    domain,
  };
}

export async function parseUploadedFile(file: File): Promise<ParsedTabularFile> {
  const lowerName = file.name.toLowerCase();
  let rows: Array<Record<string, unknown>> = [];
  let headers: string[] = [];

  if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array" });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error("Excel file contains no sheets.");
    }
    const sheet = workbook.Sheets[firstSheetName];
    rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
    if (rows.length > 0) {
      headers = Object.keys(rows[0]);
    }
  } else {
    const text = await file.text();
    const parsed = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
    });
    if (parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new Error(`Could not parse CSV: ${parsed.errors[0].message}`);
    }
    rows = parsed.data;
    headers = parsed.meta.fields ?? (rows.length > 0 ? Object.keys(rows[0]) : []);
  }

  if (headers.length < 2 || rows.length === 0) {
    throw new Error("File must contain at least 2 columns (timestamp and numeric value) and 1 data row.");
  }

  const { mapping, domain } = detectColumnsAndDomain(headers);
  return {
    headers,
    rows,
    detectedMapping: mapping,
    detectedDomain: domain,
  };
}

export interface CleanNormalizeResult {
  domain: DomainType;
  quality: DataQualitySummary;
  previewRows: Array<Record<string, string | number>>;
  airPoints?: AirPoint[];
  waterPoints?: WaterPoint[];
  energyPoints?: EnergyPoint[];
}

function estimateAqiFromPm25(pm25: number): number {
  if (pm25 <= 12) return Math.round((50 / 12) * pm25);
  if (pm25 <= 35.4) return Math.round(51 + ((49 / 23.3) * (pm25 - 12.1)));
  if (pm25 <= 55.4) return Math.round(101 + ((49 / 19.9) * (pm25 - 35.5)));
  if (pm25 <= 150.4) return Math.round(151 + ((49 / 94.9) * (pm25 - 55.5)));
  if (pm25 <= 250.4) return Math.round(201 + ((99 / 99.9) * (pm25 - 150.5)));
  return Math.min(500, Math.round(301 + ((199 / 249.9) * (pm25 - 250.5))));
}

export function cleanAndTransformDataset(
  rows: Array<Record<string, unknown>>,
  mapping: ColumnMapping,
  domain: DomainType
): CleanNormalizeResult {
  let missingValuesRemoved = 0;
  let duplicatesRemoved = 0;
  let invalidTypeRows = 0;
  const seenTimestamps = new Set<string>();

  const cleaned: Array<{ timestamp: string; value: number; category?: string; raw: Record<string, unknown> }> = [];

  for (const row of rows) {
    const rawTs = row[mapping.timestampCol];
    const rawVal = row[mapping.valueCol];

    if (
      rawTs === undefined ||
      rawTs === null ||
      String(rawTs).trim() === "" ||
      rawVal === undefined ||
      rawVal === null ||
      String(rawVal).trim() === ""
    ) {
      missingValuesRemoved++;
      continue;
    }

    const parsedDate = new Date(String(rawTs).trim());
    if (Number.isNaN(parsedDate.getTime())) {
      invalidTypeRows++;
      continue;
    }

    const numericVal = Number(String(rawVal).replace(/,/g, "").trim());
    if (!Number.isFinite(numericVal) || numericVal < 0) {
      invalidTypeRows++;
      continue;
    }

    const iso = parsedDate.toISOString();
    const categoryVal = mapping.categoryCol ? String(row[mapping.categoryCol] ?? "").trim() : undefined;
    const dedupeKey = `${iso}::${categoryVal || ""}`;
    if (seenTimestamps.has(dedupeKey)) {
      duplicatesRemoved++;
      continue;
    }
    seenTimestamps.add(dedupeKey);

    cleaned.push({
      timestamp: iso,
      value: numericVal,
      category: categoryVal || undefined,
      raw: row,
    });
  }

  cleaned.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  if (cleaned.length === 0) {
    throw new Error(
      "No valid rows remained after cleaning. Please verify your timestamp and numeric value columns."
    );
  }

  const startDate = cleaned[0].timestamp.slice(0, 10);
  const endDate = cleaned[cleaned.length - 1].timestamp.slice(0, 10);

  const quality: DataQualitySummary = {
    totalRows: rows.length,
    validRows: cleaned.length,
    missingValuesRemoved,
    duplicatesRemoved,
    invalidTypeRows,
    dateRange: `${startDate} to ${endDate}`,
  };

  const previewRows = cleaned.slice(0, 12).map((c) => ({
    timestamp: c.timestamp.replace("T", " ").slice(0, 16),
    value: Number(c.value.toFixed(2)),
    ...(c.category ? { category: c.category } : {}),
  }));

  if (domain === "air") {
    const isAqiColumn = normalizeHeader(mapping.valueCol).includes("aqi");
    const airPoints: AirPoint[] = cleaned.map((c) => {
      const aqi = isAqiColumn ? Math.round(c.value) : estimateAqiFromPm25(c.value);
      const pm25 = isAqiColumn ? Number((c.value * 0.42).toFixed(1)) : Number(c.value.toFixed(1));
      const rawPm10 = Number(c.raw["pm10"] ?? c.raw["PM10"]);
      const rawNo2 = Number(c.raw["no2"] ?? c.raw["NO2"]);
      const rawO3 = Number(c.raw["o3"] ?? c.raw["O3"] ?? c.raw["ozone"]);
      const rawCo = Number(c.raw["co"] ?? c.raw["CO"]);
      return {
        timestamp: c.timestamp,
        pm25,
        pm10: Number.isFinite(rawPm10) && rawPm10 > 0 ? rawPm10 : Number((pm25 * 1.75).toFixed(1)),
        no2: Number.isFinite(rawNo2) && rawNo2 > 0 ? rawNo2 : 28,
        o3: Number.isFinite(rawO3) && rawO3 > 0 ? rawO3 : 38,
        co: Number.isFinite(rawCo) && rawCo > 0 ? rawCo : 480,
        aqi,
        temperature: 26,
        humidity: 54,
      };
    });
    return { domain, quality, previewRows, airPoints };
  }

  if (domain === "water") {
    const waterPoints: WaterPoint[] = cleaned.map((c) => ({
      timestamp: c.timestamp,
      liters: Number(c.value.toFixed(1)),
      category: c.category,
    }));
    return { domain, quality, previewRows, waterPoints };
  }

  const energyPoints: EnergyPoint[] = cleaned.map((c) => {
    const hr = new Date(c.timestamp).getHours();
    const isPeak = hr >= 9 && hr <= 21;
    const kwh = Number(c.value.toFixed(2));
    return {
      timestamp: c.timestamp,
      kwh,
      isPeak,
      hvacKwh: Number((kwh * 0.45).toFixed(2)),
      lightingKwh: Number((kwh * 0.18).toFixed(2)),
      appliancesKwh: Number((kwh * 0.25).toFixed(2)),
      otherKwh: Number((kwh * 0.12).toFixed(2)),
      category: c.category,
    };
  });

  return { domain, quality, previewRows, energyPoints };
}

export function downloadSampleCsv(domain: DomainType) {
  const now = new Date();
  now.setMinutes(0, 0, 0);
  const lines: string[] = [];

  if (domain === "air") {
    lines.push("timestamp,pm25,pm10,no2,zone");
    for (let i = 71; i >= 0; i--) {
      const ts = new Date(now.getTime() - i * 3600 * 1000);
      const hr = ts.getHours();
      let pm25 = 34 + 14 * Math.sin((hr / 24) * Math.PI * 2);
      if (i === 18 || i === 19) pm25 = 172.5; // deliberate spike
      const pm10 = (pm25 * 1.8).toFixed(1);
      const no2 = (22 + (hr >= 8 && hr <= 10 ? 25 : 4)).toFixed(1);
      lines.push(`${ts.toISOString()},${pm25.toFixed(1)},${pm10},${no2},Sector-14`);
    }
  } else if (domain === "water") {
    lines.push("timestamp,liters,zone");
    for (let i = 71; i >= 0; i--) {
      const ts = new Date(now.getTime() - i * 3600 * 1000);
      const hr = ts.getHours();
      const isNight = hr >= 0 && hr <= 4;
      let liters = isNight ? 3.2 : 28 + 22 * Math.sin(((hr - 7) / 14) * Math.PI);
      if (isNight && i < 24) liters = 36.4; // deliberate night leak
      lines.push(`${ts.toISOString()},${Math.max(1.5, liters).toFixed(1)},Block-A`);
    }
  } else {
    lines.push("timestamp,kwh,appliance");
    for (let i = 71; i >= 0; i--) {
      const ts = new Date(now.getTime() - i * 3600 * 1000);
      const hr = ts.getHours();
      let kwh = hr >= 9 && hr <= 21 ? 2.4 : 0.8;
      if (i === 10) kwh = 6.9; // deliberate surge
      lines.push(`${ts.toISOString()},${kwh.toFixed(2)},${hr >= 12 && hr <= 18 ? "HVAC" : "General"}`);
    }
  }

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ecosense_sample_${domain}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
