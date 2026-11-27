import React from "react";
import { Database, RotateCcw } from "lucide-react";
import { Card } from "./Card";

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = "h-24 w-full" }) => (
  <div
    className={`animate-pulse rounded-xl bg-emerald-950/[0.06] dark:bg-emerald-100/[0.08] ${className}`}
    aria-hidden="true"
  />
);

export const CardSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <Card className="p-6 space-y-4">
    <SkeletonBlock className="h-5 w-48" />
    <SkeletonBlock className="h-4 w-72" />
    <div className="space-y-2.5 pt-2">
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonBlock key={i} className="h-10 w-full" />
      ))}
    </div>
  </Card>
);

interface EmptyStateProps {
  title: string;
  description: string;
  onAction?: () => void;
  actionLabel?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  onAction,
  actionLabel = "Load demo data",
}) => (
  <Card className="p-10 text-center max-w-lg mx-auto my-8">
    <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
      <Database className="w-6 h-6" aria-hidden="true" />
    </div>
    <h3 className="mt-4 text-lg font-semibold text-[#0F241D] dark:text-[#E6F2ED]">{title}</h3>
    <p className="mt-1.5 text-sm text-[#4C6B60] dark:text-[#90AFA3] leading-relaxed">
      {description}
    </p>
    {onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-700 hover:bg-emerald-800 text-white transition-colors cursor-pointer"
      >
        <RotateCcw className="w-4 h-4" aria-hidden="true" />
        <span>{actionLabel}</span>
      </button>
    )}
  </Card>
);
