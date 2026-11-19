"use client";

import React from "react";
import { ChevronRight, LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface DirectorKpiCardProps {
  title: string;
  value: number;
  subtitle?: string;
  icon: LucideIcon;
  breakdown?: {
    rencana: number;
    aktual: number;
  };
  onClick: () => void;
  accentColor?: "teal" | "blue" | "purple" | "emerald" | "amber";
  className?: string;
}

export function DirectorKpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  breakdown,
  onClick,
  accentColor = "teal",
  className,
}: DirectorKpiCardProps) {
  const colorMap = {
    teal: {
      bg: "bg-teal-50",
      border: "border-teal-200",
      text: "text-deep-teal",
      badge: "bg-teal-50 text-deep-teal border-teal-200",
    },
    blue: {
      bg: "bg-blue-50",
      border: "border-blue-200",
      text: "text-blue-700",
      badge: "bg-blue-50 text-blue-700 border-blue-200",
    },
    purple: {
      bg: "bg-purple-50",
      border: "border-purple-200",
      text: "text-purple-700",
      badge: "bg-purple-50 text-purple-700 border-purple-200",
    },
    emerald: {
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      text: "text-emerald-700",
      badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    amber: {
      bg: "bg-amber-50",
      border: "border-amber-200",
      text: "text-amber-700",
      badge: "bg-amber-50 text-amber-800 border-amber-200",
    },
  };

  const scheme = colorMap[accentColor];

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative w-full text-left bg-white border border-mist p-3 sm:p-5 rounded-xl sm:rounded-2xl shadow-subtle",
        "transition-all duration-200 hover:shadow-md hover:border-slate/40 hover:-translate-y-0.5",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prism-teal",
        className
      )}
    >
      {/* Top row: Label & Icon */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <span className="text-[10px] md:text-xs font-semibold text-slate uppercase tracking-wider truncate">
          {title}
        </span>
        <div
          className={cn(
            "w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105",
            scheme.bg,
            scheme.border,
            scheme.text
          )}
        >
          <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </div>
      </div>

      {/* Main Metric Value */}
      <div className="mt-2 sm:mt-3">
        <div className="text-xl sm:text-3xl font-extrabold text-carbon-ink tracking-tight">
          {value.toLocaleString("id-ID")}
        </div>

        {/* Optional Subtitle */}
        {subtitle && (
          <p className="text-[10px] md:text-xs text-slate mt-0.5 sm:mt-1 line-clamp-1">
            {subtitle}
          </p>
        )}

        {/* Optional Breakdown (for Akad & BAST) */}
        {breakdown && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-1.5 sm:mt-2 pt-1.5 sm:pt-2 border-t border-mist/70 text-[10px] md:text-[11px]">
            <span className="inline-flex items-center gap-1 text-slate font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              Ren:{" "}
              <strong className="text-carbon-ink font-semibold">
                {breakdown.rencana}
              </strong>
            </span>
            <span className="text-mist">•</span>
            <span className="inline-flex items-center gap-1 text-slate font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Akt:{" "}
              <strong className="text-carbon-ink font-semibold">
                {breakdown.aktual}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Footer: Action hint */}
      <div className="mt-3 sm:mt-4 pt-2 sm:pt-3 border-t border-mist/60 flex items-center justify-between text-[10px] md:text-xs text-slate group-hover:text-deep-teal transition-colors">
        <span className="font-medium">Rincian data</span>
        <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 transition-transform group-hover:translate-x-0.5" />
      </div>
    </button>
  );
}
