"use client";

import React from "react";
import {
  CheckCircle2,
  AlertCircle,
  XCircle,
  Info,
  ArrowRight,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  NextActionResult,
  NextActionIntent,
  NextActionTone,
} from "@/lib/transaksi/next-action";
import { cn } from "@/lib/utils";

export interface NextActionCardProps {
  action: NextActionResult;
  onActionClick?: (intent: NextActionIntent) => void;
  isLoading?: boolean;
  className?: string;
}

const TONE_STYLES: Record<
  NextActionTone,
  {
    container: string;
    iconBg: string;
    iconColor: string;
    badge: string;
    badgeText: string;
    IconComponent: React.ElementType;
  }
> = {
  success: {
    container: "bg-emerald-50/80 border-emerald-200/90 text-emerald-950",
    iconBg: "bg-emerald-100 text-emerald-700",
    iconColor: "text-emerald-700",
    badge: "bg-emerald-100/80 text-emerald-800 border-emerald-300",
    badgeText: "Siap Lanjut",
    IconComponent: CheckCircle2,
  },
  warning: {
    container: "bg-amber-50/80 border-amber-200/90 text-amber-950",
    iconBg: "bg-amber-100 text-amber-700",
    iconColor: "text-amber-700",
    badge: "bg-amber-100/80 text-amber-800 border-amber-300",
    badgeText: "Perlu Tindakan",
    IconComponent: AlertCircle,
  },
  danger: {
    container: "bg-rose-50/80 border-rose-200/90 text-rose-950",
    iconBg: "bg-rose-100 text-rose-700",
    iconColor: "text-rose-700",
    badge: "bg-rose-100/80 text-rose-800 border-rose-300",
    badgeText: "Perhatian Khusus",
    IconComponent: XCircle,
  },
  neutral: {
    container: "bg-slate-50 border-mist text-carbon-ink",
    iconBg: "bg-slate-200/80 text-slate-700",
    iconColor: "text-slate-600",
    badge: "bg-slate-100 text-slate-700 border-mist",
    badgeText: "Informasi Progres",
    IconComponent: Info,
  },
};

export function NextActionCard({
  action,
  onActionClick,
  isLoading = false,
  className,
}: NextActionCardProps) {
  const toneConfig = TONE_STYLES[action.tone] || TONE_STYLES.neutral;
  const Icon = toneConfig.IconComponent;

  return (
    <div
      role="region"
      aria-label="Tindakan berikutnya"
      className={cn(
        "rounded-xl border p-4 sm:p-5 shadow-2xs transition-all flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4",
        toneConfig.container,
        className
      )}
    >
      {/* Sisi Kiri: Ikon, Badge, Judul & Deskripsi */}
      <div className="flex items-start gap-3.5 min-w-0">
        <div
          className={cn(
            "w-9 h-9 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center shrink-0 shadow-2xs mt-0.5",
            toneConfig.iconBg
          )}
          aria-hidden="true"
        >
          <Icon className="w-5 h-5" />
        </div>

        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={cn(
                "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border uppercase tracking-wide",
                toneConfig.badge
              )}
            >
              <Sparkles className="w-3 h-3 mr-1 shrink-0" aria-hidden="true" />
              {toneConfig.badgeText}
            </span>
          </div>

          <h3 className="text-sm sm:text-base font-bold tracking-tight text-carbon-ink">
            {action.title}
          </h3>

          <p className="text-xs sm:text-sm text-graphite/90 leading-relaxed max-w-3xl">
            {action.description}
          </p>
        </div>
      </div>

      {/* Sisi Kanan: CTA Utama (DESKTOP ONLY: ≥ lg) */}
      {/* Sesuai keputusan desain: Pada mobile (< lg), tombol ini tersembunyi karena CTA utama ada di StickyActionBar */}
      {action.cta && (
        <div className="hidden lg:flex items-center shrink-0 pl-2">
          <Button
            type="button"
            disabled={isLoading}
            onClick={() => onActionClick?.(action.cta!.intent)}
            className="h-11 px-5 text-sm font-semibold rounded-lg bg-deep-teal hover:bg-teal-800 text-white shadow-xs gap-2 cursor-pointer transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : null}
            <span>{action.cta.label}</span>
            {!isLoading && (
              <ArrowRight className="w-4 h-4 ml-0.5" aria-hidden="true" />
            )}
          </Button>
        </div>
      )}
    </div>
  );
}

