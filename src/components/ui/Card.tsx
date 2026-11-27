import React from "react";
import { Clock, Database } from "lucide-react";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  hoverLift?: boolean;
  id?: string;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = "",
  hoverLift = false,
  id,
}) => {
  return (
    <section
      id={id}
      className={`bg-white dark:bg-[#111E1A] rounded-[20px] border border-emerald-950/[0.07] dark:border-emerald-200/[0.09] shadow-[0_2px_12px_rgba(11,46,36,0.04)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.28)] ${
        hoverLift
          ? "transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(11,46,36,0.08)]"
          : ""
      } ${className}`}
    >
      {children}
    </section>
  );
};

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export const CardHeader: React.FC<CardHeaderProps> = ({ title, subtitle, action }) => {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5 pb-3">
      <div className="min-w-0">
        <h3 className="text-[16px] font-semibold tracking-tight text-[#0F241D] dark:text-[#E6F2ED]">
          {title}
        </h3>
        {subtitle && (
          <p className="mt-0.5 text-[13px] text-[#4C6B60] dark:text-[#90AFA3]">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </div>
  );
};

interface ChartMetaFooterProps {
  dataSource: string;
  lastUpdated: string;
  note?: string;
}

export const ChartMetaFooter: React.FC<ChartMetaFooterProps> = ({
  dataSource,
  lastUpdated,
  note,
}) => {
  const formattedTime = (() => {
    const dt = new Date(lastUpdated);
    if (Number.isNaN(dt.getTime())) return lastUpdated;
    return dt.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  })();

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 mt-1 border-t border-emerald-950/[0.06] dark:border-emerald-200/[0.07] text-[12px] text-[#567469] dark:text-[#86A498]">
      <span className="inline-flex items-center gap-1.5">
        <Database className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
        <span>Source: {dataSource}</span>
      </span>
      <div className="flex items-center gap-3">
        {note && <span>{note}</span>}
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Clock className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
          <span>Updated {formattedTime}</span>
        </span>
      </div>
    </div>
  );
};
