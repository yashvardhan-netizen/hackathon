import React, { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Card } from "./Card";

interface StatCardProps {
  title: string;
  value: number;
  decimals?: number;
  unit?: string;
  subtitle?: string;
  trendPercent?: number;
  trendLabel?: string;
  invertTrendMeaning?: boolean; // true when lower value is better (e.g. pollution, water waste)
  icon: React.ReactNode;
  statusText?: string;
  statusColorClass?: string;
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  decimals = 0,
  unit,
  subtitle,
  trendPercent,
  trendLabel,
  invertTrendMeaning = true,
  icon,
  statusText,
  statusColorClass = "text-teal-700 dark:text-teal-300",
  onClick,
}) => {
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    const start = displayValue;
    const diff = value - start;
    if (Math.abs(diff) < 0.01) {
      setDisplayValue(value);
      return;
    }
    const duration = 380;
    const startTime = performance.now();
    let frameId = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayValue(start + diff * eased);
      if (t < 1) {
        frameId = requestAnimationFrame(step);
      }
    };
    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const absTrend = trendPercent !== undefined ? Math.abs(trendPercent) : 0;
  const isUp = (trendPercent ?? 0) > 1;
  const isDown = (trendPercent ?? 0) < -1;
  const isGoodTrend = invertTrendMeaning ? isDown : isUp;

  const trendColor = !isUp && !isDown
    ? "text-slate-500 dark:text-slate-400"
    : isGoodTrend
    ? "text-emerald-700 dark:text-emerald-400"
    : "text-amber-700 dark:text-amber-400";

  return (
    <Card hoverLift className="p-5 flex flex-col justify-between">
      <div
        onClick={onClick}
        className={onClick ? "cursor-pointer" : undefined}
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={
          onClick
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onClick();
                }
              }
            : undefined
        }
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-[#4C6B60] dark:text-[#90AFA3]">
            {title}
          </span>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            {icon}
          </div>
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-[28px] leading-none font-bold tracking-tight font-mono tabular-nums text-[#0F241D] dark:text-[#E6F2ED]">
            {displayValue.toFixed(decimals)}
          </span>
          {unit && (
            <span className="text-[13px] font-medium text-[#567469] dark:text-[#86A498]">
              {unit}
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          {statusText ? (
            <span className={`font-semibold ${statusColorClass}`}>{statusText}</span>
          ) : (
            <span className="text-[#567469] dark:text-[#86A498]">{subtitle}</span>
          )}

          {trendPercent !== undefined && (
            <span className={`inline-flex items-center gap-0.5 font-medium tabular-nums ${trendColor}`}>
              {isUp ? (
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              ) : isDown ? (
                <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {absTrend.toFixed(1)}% {trendLabel || "vs avg"}
              </span>
            </span>
          )}
        </div>
      </div>
    </Card>
  );
};
