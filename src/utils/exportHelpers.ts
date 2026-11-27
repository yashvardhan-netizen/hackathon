import { Anomaly } from "../types/ecosense";

export function exportAnomaliesToCsv(anomalies: Anomaly[], locationName: string) {
  const headers = ["id", "domain", "timestamp", "metric", "value", "unit", "expected_min", "expected_max", "severity", "reason"];
  const escape = (v: string | number) => {
    const str = String(v).replace(/"/g, '""');
    return `"${str}"`;
  };
  const rows = anomalies.map((a) =>
    [
      a.id,
      a.domain,
      a.timestamp,
      a.metric,
      a.value,
      a.unit,
      a.expectedMin,
      a.expectedMax,
      a.severity,
      a.reason,
    ]
      .map(escape)
      .join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const slug = locationName.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  a.download = `ecosense_anomalies_${slug}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
