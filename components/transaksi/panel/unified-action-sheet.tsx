"use client";

import React from "react";
import { SlidersHorizontal, ChevronRight, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export interface UnifiedActionItem {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  tone?: "default" | "danger";
  onClick: () => void;
}

export interface UnifiedActionSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  actions: UnifiedActionItem[];
  title?: string;
  description?: string;
}

export function UnifiedActionList({
  actions,
  onItemClick,
}: {
  actions: UnifiedActionItem[];
  onItemClick?: (item: UnifiedActionItem) => void;
}) {
  if (actions.length === 0) {
    return (
      <p className="text-xs text-slate text-center py-6 italic">
        Tidak ada tindakan tambahan yang tersedia pada tahap ini.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {actions.map((item) => {
        const isDanger = item.tone === "danger";

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onItemClick?.(item)}
            className={cn(
              "w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border transition-all text-left min-h-[52px] select-none cursor-pointer active:scale-[0.99]",
              isDanger
                ? "border-rose-200 bg-rose-50/50 hover:bg-rose-50 text-rose-950 focus-visible:ring-2 focus-visible:ring-rose-500"
                : "border-mist bg-white hover:bg-bone/60 text-carbon-ink focus-visible:ring-2 focus-visible:ring-deep-teal shadow-2xs"
            )}
          >
            <div className="flex items-center gap-3 min-w-0">
              {item.icon && (
                <div
                  className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                    isDanger
                      ? "bg-rose-100 text-rose-700"
                      : "bg-teal-50 text-deep-teal"
                  )}
                  aria-hidden="true"
                >
                  {item.icon}
                </div>
              )}

              <div className="min-w-0 space-y-0.5">
                <p
                  className={cn(
                    "text-sm font-semibold tracking-tight truncate",
                    isDanger ? "text-rose-700" : "text-carbon-ink"
                  )}
                >
                  {item.label}
                </p>
                {item.description && (
                  <p className="text-xs text-slate truncate">
                    {item.description}
                  </p>
                )}
              </div>
            </div>

            <ChevronRight
              className={cn(
                "w-4 h-4 shrink-0 transition-transform",
                isDanger ? "text-rose-400" : "text-slate-400"
              )}
              aria-hidden="true"
            />
          </button>
        );
      })}
    </div>
  );
}

export function UnifiedActionSheet({
  isOpen,
  onOpenChange,
  actions,
  title = "Menu Tindakan Lainnya",
  description = "Pilih tindakan tambahan untuk memproses atau mengoreksi tahapan transaksi.",
}: UnifiedActionSheetProps) {
  const handleItemClick = (item: UnifiedActionItem) => {
    onOpenChange(false);
    item.onClick();
  };

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="p-0 max-h-[90dvh] flex flex-col rounded-t-2xl border-t border-mist bg-white shadow-2xl outline-none"
      >
        {/* Mobile Drag Handle */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 bg-slate-300 rounded-full" aria-hidden="true" />
        </div>

        {/* Sticky Header */}
        <div className="px-5 py-3.5 border-b border-mist/80 bg-white shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-deep-teal flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <SheetTitle className="text-base font-bold text-carbon-ink tracking-tight">
                  {title}
                </SheetTitle>
                <SheetDescription className="text-xs text-slate mt-0.5">
                  {description}
                </SheetDescription>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Tutup menu"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate hover:text-carbon-ink hover:bg-bone transition-colors"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Action List (Scrollable) */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
          <UnifiedActionList actions={actions} onItemClick={handleItemClick} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
