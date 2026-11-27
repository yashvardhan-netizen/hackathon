import React, { useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  SlidersHorizontal,
  UploadCloud,
} from "lucide-react";
import { useEcoSense } from "../context/EcoSenseContext";
import { DomainType } from "../types/ecosense";
import {
  cleanAndTransformDataset,
  CleanNormalizeResult,
  ColumnMapping,
  downloadSampleCsv,
  ParsedTabularFile,
  parseUploadedFile,
} from "../utils/csvParser";
import { Badge } from "../components/ui/Badge";
import { Card, CardHeader } from "../components/ui/Card";

export const UploadDataPage: React.FC = () => {
  const { applyUploadedDataset, uploadedMeta, setActivePage } = useEcoSense();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string>("");
  const [parsedFile, setParsedFile] = useState<ParsedTabularFile | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({
    timestampCol: "",
    valueCol: "",
    categoryCol: "",
  });
  const [domain, setDomain] = useState<DomainType>("air");
  const [mappingDialogOpen, setMappingDialogOpen] = useState(false);
  const [cleanedResult, setCleanedResult] = useState<CleanNormalizeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appliedSuccess, setAppliedSuccess] = useState(false);

  const runClean = (
    fileObj: ParsedTabularFile,
    colMap: ColumnMapping,
    targetDomain: DomainType
  ) => {
    try {
      const res = cleanAndTransformDataset(fileObj.rows, colMap, targetDomain);
      setCleanedResult(res);
      setError(null);
      setAppliedSuccess(false);
    } catch (err) {
      setCleanedResult(null);
      setError(err instanceof Error ? err.message : "Could not clean dataset.");
    }
  };

  const handleFile = async (file: File) => {
    setError(null);
    setAppliedSuccess(false);
    setFileName(file.name);
    try {
      const parsed = await parseUploadedFile(file);
      setParsedFile(parsed);
      setMapping(parsed.detectedMapping);
      setDomain(parsed.detectedDomain);
      runClean(parsed, parsed.detectedMapping, parsed.detectedDomain);
    } catch (err) {
      setParsedFile(null);
      setCleanedResult(null);
      setError(err instanceof Error ? err.message : "Failed to read file.");
      setMappingDialogOpen(false);
    }
  };

  const handleApplyAndAnalyse = () => {
    if (!cleanedResult) return;
    applyUploadedDataset({
      domain: cleanedResult.domain,
      meta: {
        domain: cleanedResult.domain,
        fileName: fileName || "uploaded_dataset.csv",
        uploadedAt: new Date().toISOString(),
        quality: cleanedResult.quality,
        previewRows: cleanedResult.previewRows,
      },
      airPoints: cleanedResult.airPoints,
      waterPoints: cleanedResult.waterPoints,
      energyPoints: cleanedResult.energyPoints,
    });
    setAppliedSuccess(true);
    setActivePage("insights");
  };

  const handleApplyOnly = () => {
    if (!cleanedResult) return;
    applyUploadedDataset({
      domain: cleanedResult.domain,
      meta: {
        domain: cleanedResult.domain,
        fileName: fileName || "uploaded_dataset.csv",
        uploadedAt: new Date().toISOString(),
        quality: cleanedResult.quality,
        previewRows: cleanedResult.previewRows,
      },
      airPoints: cleanedResult.airPoints,
      waterPoints: cleanedResult.waterPoints,
      energyPoints: cleanedResult.energyPoints,
    });
    setAppliedSuccess(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F241D] dark:text-[#E6F2ED]">
            Upload Environmental Data (CSV / Excel)
          </h1>
          <p className="mt-1 text-sm text-[#4C6B60] dark:text-[#90AFA3]">
            Auto-detects columns, cleans missing values &amp; duplicates, and runs anomaly detection in session memory
          </p>
        </div>

        {/* Sample CSV downloads */}
        <div className="flex flex-wrap items-center gap-2">
          {(["air", "water", "energy"] as DomainType[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => downloadSampleCsv(d)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#111E1A] border border-emerald-950/10 dark:border-emerald-200/15 text-xs font-semibold text-[#0F241D] dark:text-[#E6F2ED] hover:border-emerald-600/40 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span className="capitalize">Sample {d} CSV</span>
            </button>
          ))}
        </div>
      </div>

      {/* Drag & Drop Zone */}
      <Card className="p-6">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) handleFile(dropped);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`border-2 border-dashed rounded-2xl p-8 text-center transition-colors cursor-pointer ${
            dragging
              ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40"
              : "border-emerald-950/15 dark:border-emerald-200/20 hover:border-emerald-600/50 bg-[#F4FAF7]/60 dark:bg-[#0B1512]/60"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) handleFile(picked);
            }}
          />
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 flex items-center justify-center mx-auto">
            <UploadCloud className="w-6 h-6" />
          </div>
          <p className="mt-3 text-base font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
            Drag &amp; drop a CSV or Excel file here, or click to browse
          </p>
          <p className="mt-1 text-xs text-[#567469] dark:text-[#86A498]">
            Supports .csv, .xlsx, and .xls · Parsed privately in your browser session
          </p>
          {fileName && (
            <div className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              <FileSpreadsheet className="w-4 h-4" />
              <span>Loaded: {fileName}</span>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-4 p-4 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 flex items-start justify-between gap-3 text-sm text-red-800 dark:text-red-200">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {parsedFile && (
              <button
                type="button"
                onClick={() => setMappingDialogOpen(true)}
                className="px-3 py-1 rounded-lg text-xs font-semibold bg-red-700 text-white shrink-0 cursor-pointer"
              >
                Map columns manually
              </button>
            )}
          </div>
        )}
      </Card>

      {/* Active parsed configuration + Data Quality Summary */}
      {parsedFile && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0F241D] dark:text-[#E6F2ED]">
                Dataset Type &amp; Column Mapping
              </h2>
              <button
                type="button"
                onClick={() => setMappingDialogOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-950/5 dark:bg-emerald-100/10 text-xs font-semibold text-[#0F241D] dark:text-[#E6F2ED] cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Remap columns</span>
              </button>
            </div>

            {/* Domain chooser */}
            <div>
              <span className="block text-xs font-semibold text-[#567469] dark:text-[#86A498] mb-1.5">
                Dataset Type
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512]">
                {(["air", "water", "energy"] as DomainType[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setDomain(d);
                      runClean(parsedFile, mapping, d);
                    }}
                    className={`py-2 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      domain === d
                        ? "bg-[#0B2E24] text-white dark:bg-emerald-600"
                        : "text-[#4C6B60] dark:text-[#90AFA3]"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-emerald-950/[0.06] dark:border-emerald-200/[0.08]">
                <span className="text-[#567469] dark:text-[#86A498]">Timestamp column</span>
                <span className="font-mono font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
                  {mapping.timestampCol || "—"}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-emerald-950/[0.06] dark:border-emerald-200/[0.08]">
                <span className="text-[#567469] dark:text-[#86A498]">Value column</span>
                <span className="font-mono font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
                  {mapping.valueCol || "—"}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#567469] dark:text-[#86A498]">Category column</span>
                <span className="font-mono font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
                  {mapping.categoryCol || "None"}
                </span>
              </div>
            </div>

            {cleanedResult && (
              <div className="pt-2 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#567469] dark:text-[#86A498]">
                  Data Quality Summary
                </h3>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512]">
                    <span className="text-[#567469] dark:text-[#86A498]">Valid rows</span>
                    <p className="font-mono font-bold text-base tabular-nums text-emerald-700 dark:text-emerald-300">
                      {cleanedResult.quality.validRows} / {cleanedResult.quality.totalRows}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512]">
                    <span className="text-[#567469] dark:text-[#86A498]">Cleaned issues</span>
                    <p className="font-mono font-bold text-base tabular-nums text-[#0F241D] dark:text-[#E6F2ED]">
                      {cleanedResult.quality.missingValuesRemoved +
                        cleanedResult.quality.duplicatesRemoved +
                        cleanedResult.quality.invalidTypeRows}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-[#567469] dark:text-[#86A498]">
                  Removed {cleanedResult.quality.missingValuesRemoved} missing ·{" "}
                  {cleanedResult.quality.duplicatesRemoved} duplicate ·{" "}
                  {cleanedResult.quality.invalidTypeRows} invalid type rows. Range:{" "}
                  {cleanedResult.quality.dateRange}
                </p>

                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleApplyAndAnalyse}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2E24] hover:bg-[#114234] dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    <span>Analyse with AI</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyOnly}
                    className="px-4 py-2.5 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-semibold text-[#0F241D] dark:text-[#E6F2ED] cursor-pointer"
                  >
                    Load into charts
                  </button>
                </div>

                {appliedSuccess && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 pt-1">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Dataset active across charts and anomaly detector.</span>
                  </p>
                )}
              </div>
            )}
          </Card>

          {/* Preview Table */}
          <Card className="lg:col-span-7 overflow-hidden">
            <CardHeader
              title="Cleaned Data Preview (First 12 Rows)"
              subtitle="Verified timestamps and numeric values ready for anomaly detection"
            />
            <div className="overflow-x-auto px-6 pb-5">
              {cleanedResult ? (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-emerald-950/10 dark:border-emerald-200/10 text-[#567469] dark:text-[#86A498]">
                      <th className="py-2.5 pr-4 font-semibold">Timestamp</th>
                      <th className="py-2.5 pr-4 font-semibold text-right">Value</th>
                      {cleanedResult.previewRows.some((r) => "category" in r) && (
                        <th className="py-2.5 pl-4 font-semibold">Category</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-950/[0.05] dark:divide-emerald-200/[0.06]">
                    {cleanedResult.previewRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20">
                        <td className="py-2 pr-4 font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]">
                          {row.timestamp}
                        </td>
                        <td className="py-2 pr-4 font-mono tabular-nums text-right font-semibold text-[#0F241D] dark:text-[#E6F2ED]">
                          {row.value}
                        </td>
                        {"category" in row && (
                          <td className="py-2 pl-4 text-[#4C6B60] dark:text-[#90AFA3]">
                            {row.category}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="py-10 text-center text-xs text-[#567469] dark:text-[#86A498]">
                  Adjust column mapping to preview cleaned rows.
                </p>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Session-loaded uploaded datasets status */}
      {Object.keys(uploadedMeta).length > 0 && (
        <Card className="p-5">
          <h3 className="text-sm font-bold text-[#0F241D] dark:text-[#E6F2ED] mb-2">
            Active Session Uploads
          </h3>
          <div className="flex flex-wrap gap-3">
            {(Object.entries(uploadedMeta) as Array<[DomainType, NonNullable<typeof uploadedMeta[DomainType]>]>).map(
              ([dom, meta]) => (
                <div
                  key={dom}
                  className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/[0.06] dark:border-emerald-200/[0.08] text-xs"
                >
                  <Badge label={dom.toUpperCase()} tone="good" />
                  <span className="font-medium text-[#0F241D] dark:text-[#E6F2ED]">
                    {meta.fileName}
                  </span>
                  <span className="text-[#567469] dark:text-[#86A498] tabular-nums">
                    {meta.quality.validRows} rows
                  </span>
                </div>
              )
            )}
          </div>
        </Card>
      )}

      {/* Manual Column Mapping Dialog */}
      {mappingDialogOpen && parsedFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setMappingDialogOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#111E1A] rounded-2xl border border-emerald-950/10 dark:border-emerald-200/15 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-[#0F241D] dark:text-[#E6F2ED]">
              Map CSV / Excel Columns
            </h2>
            <p className="text-xs text-[#567469] dark:text-[#86A498]">
              Select which columns represent timestamp, numeric measurement, and optional category.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1 text-[#4C6B60] dark:text-[#90AFA3]">
                  Timestamp / Date Column
                </label>
                <select
                  value={mapping.timestampCol}
                  onChange={(e) => setMapping({ ...mapping, timestampCol: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/15 dark:border-emerald-200/15 text-[#0F241D] dark:text-[#E6F2ED]"
                >
                  {parsedFile.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[#4C6B60] dark:text-[#90AFA3]">
                  Numeric Value Column
                </label>
                <select
                  value={mapping.valueCol}
                  onChange={(e) => setMapping({ ...mapping, valueCol: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/15 dark:border-emerald-200/15 text-[#0F241D] dark:text-[#E6F2ED]"
                >
                  {parsedFile.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[#4C6B60] dark:text-[#90AFA3]">
                  Category / Appliance / Zone (Optional)
                </label>
                <select
                  value={mapping.categoryCol}
                  onChange={(e) => setMapping({ ...mapping, categoryCol: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4FAF7] dark:bg-[#0B1512] border border-emerald-950/15 dark:border-emerald-200/15 text-[#0F241D] dark:text-[#E6F2ED]"
                >
                  <option value="">None</option>
                  {parsedFile.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMappingDialogOpen(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-[#4C6B60] dark:text-[#90AFA3] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  runClean(parsedFile, mapping, domain);
                  setMappingDialogOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-[#0B2E24] dark:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                Apply mapping
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
