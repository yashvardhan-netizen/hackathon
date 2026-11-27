import React from "react";

interface EcoGaugeProps {
  value: number;
  max?: number;
  label: string;
  sublabel?: string;
  colorHex?: string;
  size?: number;
}

export const EcoGauge: React.FC<EcoGaugeProps> = ({
  value,
  max = 100,
  label,
  sublabel,
  colorHex,
  size = 164,
}) => {
  const clamped = Math.max(0, Math.min(max, value));
  const pct = clamped / max;
  const strokeWidth = 13;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  // 260-degree arc
  const arcLength = circumference * (260 / 360);
  const dashOffset = arcLength * (1 - pct);

  const resolvedColor =
    colorHex ??
    (pct >= 0.75 ? "#16A34A" : pct >= 0.5 ? "#0D9488" : pct >= 0.3 ? "#D97706" : "#DC2626");

  return (
    <div className="relative inline-flex flex-col items-center justify-center" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible"
        role="img"
        aria-label={`${label}: ${clamped} out of ${max}`}
      >
        <g transform={`rotate(140 ${size / 2} ${size / 2})`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-emerald-950/10 dark:text-emerald-100/10"
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={resolvedColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            style={{
              transition: "stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1), stroke 300ms ease",
            }}
          />
        </g>
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
        <span className="text-[34px] leading-none font-bold font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]">
          {Math.round(clamped)}
        </span>
        <span className="mt-1 text-[12px] font-semibold text-[#4C6B60] dark:text-[#90AFA3]">
          {label}
        </span>
        {sublabel && (
          <span className="text-[11px] text-[#567469] dark:text-[#86A498]">{sublabel}</span>
        )}
      </div>
    </div>
  );
};
