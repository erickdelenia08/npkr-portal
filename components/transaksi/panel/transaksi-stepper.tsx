"use client";

import React from "react";
import { Check } from "lucide-react";
import {
  type UiStepId,
  type UiStepDefinition,
  getStepStatus,
} from "@/lib/transaksi/stage-map";
import type { DocumentsSummary } from "@/lib/transaksi/document-rules";
import type { TahapDetail } from "@/generated/prisma";
import { cn } from "@/lib/utils";

export interface TransaksiStepperProps {
  steps: UiStepDefinition[];
  viewStep: UiStepId;
  activeStep: UiStepId;
  currentTahapDetail: TahapDetail | string;
  onSelectStep: (stepId: UiStepId) => void;
  docsSummary?: DocumentsSummary;
  isKpr?: boolean;
}

export function TransaksiStepper({
  steps,
  viewStep,
  activeStep,
  currentTahapDetail,
  onSelectStep,
}: TransaksiStepperProps) {
  const currentViewStepDef =
    steps.find((s) => s.id === viewStep) || steps[0];

  return (
    <nav
      aria-label="Tahapan Transaksi"
      className="bg-white rounded-xl border border-mist p-3.5 sm:p-5 shadow-2xs select-none"
    >
      {/* ─── DESKTOP STEPPER (≥ md) ─── */}
      <div className="hidden md:flex items-center justify-between gap-3">
        {steps.map((step, idx) => {
          const status = getStepStatus(
            step.id,
            activeStep,
            currentTahapDetail
          );
          const isSelected = viewStep === step.id;
          const isClickable = status !== "terkunci";

          return (
            <React.Fragment key={step.id}>
              {/* Step item button */}
              <button
                type="button"
                onClick={() => isClickable && onSelectStep(step.id)}
                disabled={!isClickable}
                aria-current={isSelected ? "step" : undefined}
                aria-disabled={!isClickable}
                aria-label={`Langkah ${step.stepNumber}: ${step.label} (${status === "selesai" ? "Selesai" : status === "aktif" ? "Sedang Berjalan" : "Belum"})`}
                className={cn(
                  "flex items-center gap-3 text-left p-2 rounded-xl transition-all min-h-[48px]",
                  isClickable
                    ? "cursor-pointer hover:bg-bone/70 active:scale-[0.99]"
                    : "cursor-not-allowed opacity-50",
                  isSelected && "ring-1 ring-deep-teal/40 bg-teal-50/50"
                )}
              >
                {/* 3 Status Visual Badge: Selesai (✓), Sekarang (●), Belum (○) */}
                <div className="shrink-0">
                  <div
                    className={cn(
                      "w-10 h-10 rounded-full flex items-center justify-center font-mono font-bold text-xs transition-colors",
                      status === "selesai"
                        ? "bg-emerald-600 text-white shadow-2xs"
                        : status === "aktif"
                          ? "bg-deep-teal text-white ring-4 ring-teal-100 shadow-2xs"
                          : "bg-bone text-steel border border-mist"
                    )}
                  >
                    {status === "selesai" ? (
                      <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      step.stepNumber
                    )}
                  </div>
                </div>

                {/* Step labels */}
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "text-xs sm:text-sm font-semibold truncate",
                        isSelected
                          ? "text-deep-teal font-bold"
                          : status === "terkunci"
                            ? "text-steel"
                            : "text-carbon-ink"
                      )}
                    >
                      {step.label}
                    </span>
                  </div>

                  <span
                    className={cn(
                      "block text-[11px] truncate",
                      status === "selesai"
                        ? "text-emerald-700 font-medium"
                        : status === "aktif"
                          ? "text-deep-teal font-semibold"
                          : "text-slate"
                    )}
                  >
                    {status === "selesai"
                      ? "Selesai"
                      : status === "aktif"
                        ? "Sedang Berjalan"
                        : "Belum"}
                  </span>
                </div>
              </button>

              {/* Connector line */}
              {idx < steps.length - 1 && (
                <div
                  className={cn(
                    "flex-1 h-0.5 rounded transition-colors mx-2",
                    status === "selesai" ? "bg-emerald-500" : "bg-mist"
                  )}
                  aria-hidden="true"
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* ─── MOBILE STEPPER (< md) ─── */}
      <div className="md:hidden space-y-3">
        {/* Row of numbered steps with touch target ≥ 44px */}
        <div className="flex items-center justify-center">
          <div className="flex items-center gap-1 sm:gap-2">
            {steps.map((step, idx) => {
              const status = getStepStatus(
                step.id,
                activeStep,
                currentTahapDetail
              );
              const isSelected = viewStep === step.id;
              const isClickable = status !== "terkunci";

              return (
                <React.Fragment key={step.id}>
                  <button
                    type="button"
                    onClick={() => isClickable && onSelectStep(step.id)}
                    disabled={!isClickable}
                    aria-current={isSelected ? "step" : undefined}
                    aria-disabled={!isClickable}
                    aria-label={`Langkah ${step.stepNumber}: ${step.label} (${status === "selesai" ? "Selesai" : status === "aktif" ? "Sedang Berjalan" : "Belum"})`}
                    className={cn(
                      "relative w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center font-mono font-bold text-xs transition-all cursor-pointer",
                      status === "selesai"
                        ? "bg-emerald-600 text-white shadow-2xs"
                        : status === "aktif"
                          ? "bg-deep-teal text-white ring-4 ring-teal-100 shadow-2xs"
                          : "bg-bone text-steel border border-mist",
                      isSelected && "scale-105 ring-2 ring-deep-teal",
                      !isClickable && "opacity-45 cursor-not-allowed"
                    )}
                  >
                    {status === "selesai" ? (
                      <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      step.stepNumber
                    )}
                  </button>

                  {idx < steps.length - 1 && (
                    <div
                      className={cn(
                        "w-5 sm:w-8 h-0.5 rounded transition-colors",
                        status === "selesai" ? "bg-emerald-500" : "bg-mist"
                      )}
                      aria-hidden="true"
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Badge Status Langkah Aktif di Mobile */}
          {/* <span
            className={cn(
              "px-2.5 py-1 rounded-full text-[11px] font-semibold border",
              viewStep === activeStep
                ? "bg-teal-50 text-deep-teal border-teal-200"
                : "bg-emerald-50 text-emerald-800 border-emerald-200"
            )}
          >
            {viewStep === activeStep ? "Sedang Berjalan" : "Selesai"}
          </span> */}
        </div>

        {/* Selected step label bar on mobile */}
        <div className="flex items-center justify-between text-xs pt-2 border-t border-mist/60">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-slate font-medium">Langkah {currentViewStepDef.stepNumber}:</span>
            <span className="font-bold text-carbon-ink truncate">
              {currentViewStepDef.label}
            </span>
          </div>

          {viewStep !== activeStep && (
            <button
              type="button"
              onClick={() => onSelectStep(activeStep)}
              className="text-[11px] font-semibold text-deep-teal hover:underline cursor-pointer shrink-0 ml-2"
            >
              Lihat Tahap Berjalan →
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
