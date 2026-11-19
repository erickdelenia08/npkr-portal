"use client";

import React, { useRef, useState, useEffect } from "react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface StickyActionBarProps {
  statusText?: React.ReactNode;
  primaryAction?: React.ReactNode;
  children?: React.ReactNode; // Alias/fallback untuk primaryAction (kompatibilitas backward)
  onOpenMore?: () => void;
  moreAction?: React.ReactNode;
  secondaryAction?: React.ReactNode; // Kompatibilitas backward untuk step-*.tsx
  hideOnDesktop?: boolean;
  className?: string;
}

export function StickyActionBar({
  statusText,
  primaryAction,
  children,
  onOpenMore,
  moreAction,
  secondaryAction,
  hideOnDesktop = false,
  className,
}: StickyActionBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [barHeight, setBarHeight] = useState<number>(76);

  // Mengukur tinggi aktual fixed bar secara dinamis di mobile
  useEffect(() => {
    const el = barRef.current;
    if (!el) return;

    const updateHeight = () => {
      if (el) {
        setBarHeight(el.offsetHeight);
      }
    };

    updateHeight();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, []);

  const effectivePrimary = primaryAction ?? children;
  const hasAnyActions = Boolean(
    effectivePrimary || onOpenMore || moreAction || secondaryAction
  );

  // Jika tidak ada tindakan dan tidak ada status (misal state terminal / read-only), jangan render bar
  if (!hasAnyActions && !statusText) {
    return null;
  }

  return (
    <>
      {/* Spacer dinamis di mobile agar konten halaman di atasnya tidak tertutup bar bawah */}
      <div
        style={{ height: `${barHeight}px` }}
        className={cn("lg:hidden", hideOnDesktop && "hidden")}
        aria-hidden="true"
      />

      {/* Bar container: fixed di mobile (< lg), tidak fixed / inline di desktop (≥ lg) */}
      <div
        ref={barRef}
        role="region"
        aria-label="Aksi tahapan transaksi"
        className={cn(
          "fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-mist px-4 py-3 shadow-lg pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]",
          "lg:relative lg:bottom-auto lg:left-auto lg:right-auto lg:z-auto lg:bg-transparent lg:border-t lg:border-mist lg:px-0 lg:py-4 lg:shadow-none lg:pb-0",
          hideOnDesktop && "lg:hidden",
          className
        )}
      >
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* Status teks informasi singkat di sebelah kiri */}
          {statusText && (
            <div className="text-xs text-slate min-w-0 font-medium">
              {statusText}
            </div>
          )}

          {/* Area Tombol Aksi: Maksimal 1 tombol "Lainnya" + 1 tombol Utama (Primary) */}
          <div className="flex items-center gap-2.5 self-stretch sm:self-auto justify-end flex-wrap">
            {/* Backward compatibility slot untuk step-*.tsx yang lama */}
            {secondaryAction}

            {/* Tombol "⋯ Lainnya" untuk membuka UnifiedActionSheet */}
            {onOpenMore && !moreAction && (
              <Button
                type="button"
                variant="outline"
                onClick={onOpenMore}
                aria-label="Menu tindakan lainnya"
                className="h-11 min-h-[44px] px-3.5 text-xs font-semibold text-graphite border-mist hover:bg-bone gap-1.5 shrink-0 rounded-lg select-none cursor-pointer"
              >
                <MoreHorizontal className="w-5 h-5 text-slate" aria-hidden="true" />
                <span className="text-xs">Lainnya</span>
              </Button>
            )}

            {/* Custom moreAction jika disediakan caller */}
            {moreAction}

            {/* Slot CTA Utama (Primary) dengan target sentuh ≥ 44px */}
            {effectivePrimary && (
              <div className="flex-1 sm:flex-initial min-w-0 [&>button]:h-11 [&>button]:min-h-[44px] [&>button]:w-full sm:[&>button]:w-auto [&>button]:rounded-lg [&>button]:text-xs [&>button]:font-semibold">
                {effectivePrimary}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
