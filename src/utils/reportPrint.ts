import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { Anomaly, DatasetSummary, ReportResult } from "../types/ecosense";

export interface ChartSnapshotInput {
  id: string;
  title: string;
  subtitle: string;
  container: HTMLElement | null;
  fallbackRows: Array<{ label: string; value: string }>;
}

export interface SerializedChart {
  id: string;
  title: string;
  subtitle: string;
  imageDataUrl: string | null;
  fallbackRows: Array<{ label: string; value: string }>;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function svgElementToPngDataUrl(svg: SVGSVGElement): Promise<string | null> {
  try {
    const rect = svg.getBoundingClientRect();
    const width = Math.max(320, Math.round(rect.width || Number(svg.getAttribute("width")) || 560));
    const height = Math.max(160, Math.round(rect.height || Number(svg.getAttribute("height")) || 210));

    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
    clone.setAttribute("width", String(width));
    clone.setAttribute("height", String(height));
    if (!clone.getAttribute("viewBox")) {
      clone.setAttribute("viewBox", `0 0 ${width} ${height}`);
    }

    // Ensure crisp legible axis/grid colors on white print paper even if dark mode was active
    clone.querySelectorAll("text").forEach((t) => {
      const fill = t.getAttribute("fill");
      if (!fill || fill === "currentColor" || fill.toLowerCase() === "#ffffff" || fill.includes("rgb(230")) {
        t.setAttribute("fill", "#334155");
      }
      t.style.fontFamily = "'DM Sans', 'Noto Sans Devanagari', sans-serif";
    });
    clone.querySelectorAll("line").forEach((l) => {
      const stroke = l.getAttribute("stroke");
      if (stroke === "currentColor") {
        l.setAttribute("stroke", "#94a3b8");
      }
    });

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(clone);
    const svgDataUri =
      "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgString);

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (err) => reject(err);
      image.src = svgDataUri;
    });

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

export async function serializeReportCharts(
  charts: ChartSnapshotInput[]
): Promise<SerializedChart[]> {
  const results: SerializedChart[] = [];

  for (const chart of charts) {
    let imageDataUrl: string | null = null;
    if (chart.container) {
      const svg = chart.container.querySelector("svg.recharts-surface") as SVGSVGElement | null;
      if (svg) {
        imageDataUrl = await svgElementToPngDataUrl(svg);
      }
    }
    results.push({
      id: chart.id,
      title: chart.title,
      subtitle: chart.subtitle,
      imageDataUrl,
      fallbackRows: chart.fallbackRows,
    });
  }

  return results;
}

export function buildPrintableReportHtml(params: {
  report: ReportResult;
  summary: DatasetSummary;
  anomalies: Anomaly[];
  charts: SerializedChart[];
}): string {
  const { report, summary, anomalies, charts } = params;
  const isHindi = report.language === "hi";

  const labels = isHindi
    ? {
        audience: report.audience === "official" ? "नगर अधिकारी तकनीकी संस्करण" : "नागरिक संस्करण",
        period: report.period === "weekly" ? "साप्ताहिक" : "मासिक",
        ecoScore: "इको हेल्थ स्कोर",
        location: "स्थान",
        generated: "तैयार किया गया",
        execSummary: "कार्यकारी सारांश",
        keyStats: "मुख्य पर्यावरण आंकड़े",
        domainHighlights: "डोमेन मुख्य बिंदु",
        chartsSection: "मुख्य रुझान चार्ट",
        anomaliesTable: "पहचानी गई प्रमुख विसंगतियां",
        anomalyDigest: "विसंगति विश्लेषण",
        riskAssessment: "जोखिम मूल्यांकन",
        recommendations: "प्राथमिकता वाली सिफारिशें",
        disclaimer:
          "EcoSense provides AI-generated insights from the data supplied. It is advisory, not a certified measurement or medical advice.",
        colTime: "समय",
        colDomain: "डोमेन",
        colMetric: "मापदंड",
        colValue: "मान",
        colExpected: "अपेक्षित सीमा",
        colSeverity: "गंभीरता",
        noAnomalies: "चयनित अवधि में कोई गंभीर विसंगति नहीं मिली।",
      }
    : {
        audience: report.audience === "official" ? "City Official Version" : "Citizen Version",
        period: report.period === "weekly" ? "Weekly Report" : "Monthly Report",
        ecoScore: "Eco Health Score",
        location: "Location",
        generated: "Generated",
        execSummary: "Executive Summary",
        keyStats: "Key Environmental Stats",
        domainHighlights: "Domain Key Metrics & Performance",
        chartsSection: "Key Trend Charts",
        anomaliesTable: "Detected Anomalies Summary",
        anomalyDigest: "Anomaly Digest",
        riskAssessment: "Risk Assessment",
        recommendations: "Prioritised Recommendations",
        disclaimer:
          "EcoSense provides AI-generated insights from the data supplied. It is advisory, not a certified measurement or medical advice.",
        colTime: "Timestamp",
        colDomain: "Domain",
        colMetric: "Metric",
        colValue: "Recorded",
        colExpected: "Expected Range",
        colSeverity: "Severity",
        noAnomalies: "No anomalies detected in the current dataset.",
      };

  const severityBadgeHtml = (severity: string) => {
    const s = severity.toLowerCase();
    const style =
      s === "critical"
        ? "background:#FEF2F2;color:#991B1B;border:1px solid #FECACA;"
        : s === "high"
        ? "background:#FFF7ED;color:#9A3412;border:1px solid #FED7AA;"
        : s === "medium"
        ? "background:#FFFBEB;color:#92400E;border:1px solid #FDE68A;"
        : "background:#F0FDFA;color:#115E59;border:1px solid #99F6E4;";
    return `<span style="display:inline-block;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600;${style}">${escapeHtml(
      severity
    )}</span>`;
  };

  const chartsHtml = charts
    .map((c) => {
      if (c.imageDataUrl) {
        return `
          <div class="chart-card">
            <div class="chart-title">${escapeHtml(c.title)}</div>
            <div class="chart-sub">${escapeHtml(c.subtitle)}</div>
            <img src="${c.imageDataUrl}" alt="${escapeHtml(c.title)}" style="width:100%;height:auto;display:block;margin-top:8px;" />
          </div>
        `;
      }
      // Fallback table if SVG serialization failed
      const rowsHtml = c.fallbackRows
        .slice(-8)
        .map(
          (r) =>
            `<tr><td>${escapeHtml(r.label)}</td><td style="text-align:right;font-family:'JetBrains Mono',monospace;">${escapeHtml(
              r.value
            )}</td></tr>`
        )
        .join("");
      return `
        <div class="chart-card">
          <div class="chart-title">${escapeHtml(c.title)}</div>
          <div class="chart-sub">${escapeHtml(c.subtitle)}</div>
          <table class="mini-table">
            <thead><tr><th>Date</th><th style="text-align:right;">Value</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;
    })
    .join("");

  const topAnomalies = anomalies.slice(0, 10);
  const anomaliesRowsHtml =
    topAnomalies.length === 0
      ? `<tr><td colspan="6" style="text-align:center;color:#475569;padding:12px;">${escapeHtml(
          labels.noAnomalies
        )}</td></tr>`
      : topAnomalies
          .map(
            (a) => `
          <tr>
            <td style="font-family:'JetBrains Mono',monospace;font-size:11px;">${escapeHtml(
              new Date(a.timestamp).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })
            )}</td>
            <td style="text-transform:capitalize;">${escapeHtml(a.domain)}</td>
            <td>${escapeHtml(a.metric)}</td>
            <td style="font-family:'JetBrains Mono',monospace;font-weight:600;color:#B91C1C;">${escapeHtml(
              a.value
            )} ${escapeHtml(a.unit)}</td>
            <td style="font-family:'JetBrains Mono',monospace;">${escapeHtml(
              a.expectedMin
            )}–${escapeHtml(a.expectedMax)} ${escapeHtml(a.unit)}</td>
            <td>${severityBadgeHtml(a.severity)}</td>
          </tr>
        `
          )
          .join("");

  const highlightsHtml = report.domainHighlights
    .map(
      (d) => `
      <div class="stat-box">
        <div class="stat-kicker">${escapeHtml(d.domain)}</div>
        <div class="stat-val">${escapeHtml(d.headlineMetric)}</div>
        <p class="stat-desc">${escapeHtml(d.narrative)}</p>
      </div>
    `
    )
    .join("");

  const recsHtml = report.recommendations
    .map(
      (r, idx) =>
        `<li><span class="rec-num">0${idx + 1}.</span><span>${escapeHtml(r)}</span></li>`
    )
    .join("");

  return `<!doctype html>
<html lang="${isHindi ? "hi" : "en"}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.title)} — EcoSense</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4;
      margin: 15mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: 'DM Sans', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif;
      font-size: 13px;
      line-height: 1.55;
    }
    .page-wrap {
      max-width: 794px;
      margin: 0 auto;
      padding: 20px 24px 32px;
      background: #ffffff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 14px;
      border-bottom: 2px solid #0B2E24;
      margin-bottom: 18px;
      break-inside: avoid;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 8px;
    }
    .brand-icon {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      background: #0B2E24;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .brand-name {
      font-family: 'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif;
      font-size: 17px;
      font-weight: 800;
      color: #0B2E24;
    }
    .report-title {
      font-family: 'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif;
      font-size: 21px;
      font-weight: 700;
      color: #0f241d;
      margin: 0 0 4px 0;
    }
    .meta-line {
      font-size: 11.5px;
      color: #475569;
    }
    .score-pill {
      background: #ECFDF5;
      border: 1px solid #A7F3D0;
      color: #065F46;
      border-radius: 10px;
      padding: 8px 14px;
      text-align: center;
      white-space: nowrap;
    }
    .score-pill .num {
      font-family: 'JetBrains Mono', monospace;
      font-size: 20px;
      font-weight: 700;
      display: block;
      line-height: 1.1;
    }
    .score-pill .lbl {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    h2 {
      font-family: 'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #475569;
      margin: 18px 0 8px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .section-block {
      break-inside: avoid;
      page-break-inside: avoid;
      margin-bottom: 14px;
    }
    .kpi-strip {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 14px;
      break-inside: avoid;
    }
    .kpi-box {
      background: #F4FAF7;
      border: 1px solid #D1E7DD;
      border-radius: 10px;
      padding: 10px 12px;
    }
    .kpi-label {
      font-size: 11px;
      color: #475569;
    }
    .kpi-val {
      font-family: 'JetBrains Mono', monospace;
      font-size: 16px;
      font-weight: 700;
      color: #0F241D;
      margin-top: 2px;
    }
    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      break-inside: avoid;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px;
      break-inside: avoid;
    }
    .stat-box, .chart-card {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 12px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .stat-kicker {
      font-size: 11px;
      font-weight: 700;
      color: #0D9488;
    }
    .stat-val {
      font-family: 'JetBrains Mono', monospace;
      font-size: 15px;
      font-weight: 700;
      color: #0F241D;
      margin: 3px 0 6px;
    }
    .stat-desc {
      font-size: 11.5px;
      color: #334155;
      margin: 0;
    }
    .chart-title {
      font-size: 12.5px;
      font-weight: 700;
      color: #0F241D;
    }
    .chart-sub {
      font-size: 11px;
      color: #64748B;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
      font-size: 11.5px;
      break-inside: avoid;
    }
    th {
      text-align: left;
      padding: 7px 8px;
      background: #F1F5F9;
      color: #334155;
      border-bottom: 1px solid #CBD5E1;
      font-weight: 700;
    }
    td {
      padding: 7px 8px;
      border-bottom: 1px solid #E2E8F0;
      vertical-align: top;
    }
    tr {
      break-inside: avoid;
    }
    .rec-list {
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .rec-list li {
      display: flex;
      gap: 8px;
      margin-bottom: 6px;
      font-size: 12.5px;
    }
    .rec-num {
      font-family: 'JetBrains Mono', monospace;
      font-weight: 700;
      color: #0D9488;
    }
    .methodology {
      margin-top: 14px;
      padding: 10px 12px;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      font-size: 11px;
      color: #475569;
      break-inside: avoid;
    }
    .footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #CBD5E1;
      font-size: 11px;
      color: #64748B;
      text-align: center;
      break-inside: avoid;
    }
  </style>
</head>
<body>
  <div class="page-wrap">
    <div class="header">
      <div>
        <div class="brand">
          <div class="brand-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6EE7B7" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/>
              <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>
            </svg>
          </div>
          <span class="brand-name">EcoSense</span>
        </div>
        <h1 class="report-title">${escapeHtml(report.title)}</h1>
        <div class="meta-line">
          ${escapeHtml(labels.location)}: <strong>${escapeHtml(report.locationName)}</strong> ·
          ${escapeHtml(labels.period)} (${escapeHtml(report.periodLabel)}) ·
          ${escapeHtml(labels.audience)} ·
          ${escapeHtml(labels.generated)}: ${escapeHtml(new Date(report.createdAt).toLocaleString())}
        </div>
      </div>
      <div class="score-pill">
        <span class="lbl">${escapeHtml(labels.ecoScore)}</span>
        <span class="num">${escapeHtml(summary.ecoScores.overall)}/100</span>
      </div>
    </div>

    <div class="section-block">
      <h2>${escapeHtml(labels.execSummary)}</h2>
      <p style="margin:0;">${escapeHtml(report.executiveSummary)}</p>
    </div>

    <div class="section-block">
      <h2>${escapeHtml(labels.keyStats)}</h2>
      <div class="kpi-strip">
        <div class="kpi-box">
          <div class="kpi-label">US AQI</div>
          <div class="kpi-val">${escapeHtml(summary.air.latestAqi)} (${escapeHtml(summary.air.category)})</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Water Today / Avg</div>
          <div class="kpi-val">${escapeHtml(summary.water.todayLiters.toLocaleString())} / ${escapeHtml(summary.water.dailyAvgLiters.toLocaleString())} L</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Energy Today / CO₂</div>
          <div class="kpi-val">${escapeHtml(summary.energy.todayKwh)} kWh · ${escapeHtml(summary.energy.estimatedDailyCo2Kg)} kg</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Active Anomalies</div>
          <div class="kpi-val">${escapeHtml(summary.totalAnomalies)}</div>
        </div>
      </div>
    </div>

    <div class="section-block">
      <h2>${escapeHtml(labels.domainHighlights)}</h2>
      <div class="grid-3">
        ${highlightsHtml}
      </div>
    </div>

    <div class="section-block">
      <h2>${escapeHtml(labels.chartsSection)}</h2>
      <div class="grid-3">
        ${chartsHtml}
      </div>
    </div>

    <div class="section-block">
      <h2>${escapeHtml(labels.anomaliesTable)}</h2>
      <table>
        <thead>
          <tr>
            <th>${escapeHtml(labels.colTime)}</th>
            <th>${escapeHtml(labels.colDomain)}</th>
            <th>${escapeHtml(labels.colMetric)}</th>
            <th>${escapeHtml(labels.colValue)}</th>
            <th>${escapeHtml(labels.colExpected)}</th>
            <th>${escapeHtml(labels.colSeverity)}</th>
          </tr>
        </thead>
        <tbody>
          ${anomaliesRowsHtml}
        </tbody>
      </table>
    </div>

    <div class="grid-2 section-block">
      <div>
        <h2>${escapeHtml(labels.anomalyDigest)}</h2>
        <p style="margin:0;">${escapeHtml(report.anomalyDigest)}</p>
      </div>
      <div>
        <h2>${escapeHtml(labels.riskAssessment)}</h2>
        <p style="margin:0;">${escapeHtml(report.riskAssessment)}</p>
      </div>
    </div>

    <div class="section-block">
      <h2>${escapeHtml(labels.recommendations)}</h2>
      <ol class="rec-list">
        ${recsHtml}
      </ol>
    </div>

    <div class="methodology">
      ${escapeHtml(report.methodologyNote)}
    </div>

    <div class="footer">
      ${escapeHtml(labels.disclaimer)}
    </div>
  </div>
</body>
</html>`;
}

/**
 * Attempts native window.print() and verifies whether the browser actually triggered print
 * (in sandboxed iframes without allow-modals, window.print() silently returns in <50ms without firing beforeprint).
 */
export function attemptInlinePrint(): boolean {
  let beforePrintFired = false;
  const onBeforePrint = () => {
    beforePrintFired = true;
  };
  try {
    window.addEventListener("beforeprint", onBeforePrint);
    const t0 = performance.now();
    window.print();
    const elapsed = performance.now() - t0;
    window.removeEventListener("beforeprint", onBeforePrint);

    // If inside an iframe and beforeprint never fired and call returned instantaneously, it was blocked/no-op
    if (beforePrintFired || elapsed > 150) {
      return true;
    }
    return false;
  } catch {
    window.removeEventListener("beforeprint", onBeforePrint);
    return false;
  }
}

/**
 * Opens a new browser tab/window with self-contained HTML and calls print() once loaded.
 * Returns false if pop-ups were blocked.
 */
export function openPrintInNewWindow(html: string): boolean {
  try {
    const win = window.open("", "_blank", "width=1024,height=780");
    if (!win) {
      return false;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();

    const triggerPrint = () => {
      try {
        win.focus();
        win.print();
      } catch {
        // ignore
      }
    };

    if (win.document.readyState === "complete") {
      setTimeout(triggerPrint, 350);
    } else {
      win.addEventListener("load", () => setTimeout(triggerPrint, 350));
    }
    return true;
  } catch {
    return false;
  }
}

export function downloadReportHtml(html: string, report: ReportResult) {
  const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = (report.locationName || "community")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
  a.href = url;
  a.download = `ecosense_report_${slug}_${report.period}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Renders the self-contained hex-only report HTML into a hidden isolated iframe
 * (preventing Tailwind v4 oklch() stylesheet crashes in html2canvas) and exports A4 PDF via jsPDF.
 */
export async function downloadReportAsPdf(html: string, report: ReportResult): Promise<void> {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = "820px";
  iframe.style.height = "1200px";
  iframe.style.border = "none";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) throw new Error("Unable to initialize PDF rendering frame.");
    doc.open();
    doc.write(html);
    doc.close();

    // Wait for embedded images & web fonts to settle
    await new Promise<void>((resolve) => {
      const done = () => setTimeout(resolve, 350);
      if (doc.readyState === "complete") done();
      else iframe.onload = done;
    });

    if (doc.fonts?.ready) {
      await Promise.race([doc.fonts.ready, new Promise((r) => setTimeout(r, 1200))]);
    }

    const target = doc.querySelector(".page-wrap") as HTMLElement | null;
    if (!target) throw new Error("Printable container not found.");

    const canvas = await html2canvas(target, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
    });

    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 10;
    const printableWidth = pageWidth - margin * 2;
    const printableHeight = pageHeight - margin * 2;

    const imgWidth = printableWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    let heightLeft = imgHeight;
    let position = margin;

    pdf.addImage(imgData, "PNG", margin, position, imgWidth, imgHeight);
    heightLeft -= printableHeight;

    while (heightLeft > 2) {
      position = margin - (imgHeight - heightLeft);
      pdf.addPage();
      pdf.addImage(imgData, "PNG", margin, position, imgWidth, imgHeight);
      heightLeft -= printableHeight;
    }

    const slug = (report.locationName || "community")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");
    pdf.save(`ecosense_report_${slug}_${report.period}.pdf`);
  } finally {
    document.body.removeChild(iframe);
  }
}
