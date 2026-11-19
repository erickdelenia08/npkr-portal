// lib/transaksi/stage-map.ts

import type { TahapDetail, MetodeBayar, KategoriUnit } from "@/generated/prisma";

export type TahapMakro =
  | "PEMBERKASAN"
  | "PROSES_BANK"
  | "PEMBAYARAN"
  | "AKAD"
  | "AKAD_AJB" // Kept as alias for backward compatibility
  | "SERAH_TERIMA"
  | "BATAL";

export interface StageOption {
  detail: TahapDetail;
  macro: TahapMakro;
  label: string;
}

/**
 * Determines the initial TahapDetail upon transaction creation based on payment method and unit category.
 * In the target 7-stage pipeline, all transactions start at PEMBERKASAN.
 */
export function getInitialTahapDetail(
  _metode?: MetodeBayar,
  _kategori?: KategoriUnit | string | null
): TahapDetail {
  return "PEMBERKASAN";
}

/**
 * Single Source of Truth (SSOT): Canonical detail -> macro mapping.
 */
export const MAKRO_OF: Record<TahapDetail | string, TahapMakro> = {
  // Canonical 7 stages
  PEMBERKASAN: "PEMBERKASAN",
  PROSES_BANK: "PROSES_BANK",
  PEMBAYARAN_BERTAHAP: "PEMBAYARAN",
  PELUNASAN: "PEMBAYARAN",
  AKAD: "AKAD",
  BAST: "SERAH_TERIMA",
  BATAL: "BATAL",

  // Legacy mappings for backward compatibility
  PENGUMPULAN_DOKUMEN: "PEMBERKASAN",
  PEMBERKASAN_LEGALITAS: "PEMBERKASAN",
  PEMBERKASAN_PPJB: "PEMBERKASAN",
  MENUNGGU_PELUNASAN: "PEMBAYARAN",
  PEMBAYARAN_DP: "PEMBAYARAN",
  CICILAN_BERJALAN: "PEMBAYARAN",
  AKAD_KREDIT: "AKAD",
  AJB: "AKAD",
};

/**
 * Returns all detail stages that map to a given macro stage.
 */
export function detailsOf(makro: TahapMakro): TahapDetail[] {
  const targetMakro = makro === "AKAD_AJB" ? "AKAD" : makro;
  const canonicalList: TahapDetail[] = [
    "PEMBERKASAN",
    "PROSES_BANK",
    "PEMBAYARAN_BERTAHAP",
    "PELUNASAN",
    "AKAD",
    "BAST",
    "BATAL",
  ];
  return canonicalList.filter((k) => MAKRO_OF[k] === targetMakro);
}

/**
 * Single Source of Truth (SSOT): Canonical detail -> macro getter.
 */
export function getMacroTahap(detail: TahapDetail | string): TahapMakro {
  return MAKRO_OF[detail] ?? "PEMBERKASAN";
}

/**
 * Returns allowed micro stages for each payment method in sequential workflow.
 */
export function getAllowedDetailsForMetode(metode: MetodeBayar): TahapDetail[] {
  switch (metode) {
    case "KPR":
      return ["PEMBERKASAN", "PROSES_BANK", "AKAD", "BAST", "BATAL"];
    case "CASH_KERAS":
      return ["PEMBERKASAN", "PELUNASAN", "AKAD", "BAST", "BATAL"];
    case "CASH_TEMPO":
      return [
        "PEMBERKASAN",
        "PEMBAYARAN_BERTAHAP",
        "PELUNASAN",
        "AKAD",
        "BAST",
        "BATAL",
      ];
    default:
      return ["PEMBERKASAN", "PROSES_BANK", "AKAD", "BAST", "BATAL"];
  }
}

/**
 * Macro stages Indonesian labels and display order.
 */
export const MACRO_STAGES: { key: TahapMakro; label: string }[] = [
  { key: "PEMBERKASAN", label: "Pemberkasan" },
  { key: "PROSES_BANK", label: "Proses Bank" },
  { key: "PEMBAYARAN", label: "Pembayaran" },
  { key: "AKAD", label: "Akad" },
  { key: "SERAH_TERIMA", label: "Serah Terima" },
  { key: "BATAL", label: "Batal" },
];

/**
 * Dynamic Action Panel Stage Options per Payment Method.
 */
export const STAGES_KPR: StageOption[] = [
  { detail: "PEMBERKASAN", macro: "PEMBERKASAN", label: "Pemberkasan" },
  { detail: "PROSES_BANK", macro: "PROSES_BANK", label: "Proses Bank" },
  { detail: "AKAD", macro: "AKAD", label: "Akad" },
  { detail: "BAST", macro: "SERAH_TERIMA", label: "Serah terima (BAST)" },
  { detail: "BATAL", macro: "BATAL", label: "Pembatalan transaksi" },
];

export const STAGES_CASH_KERAS: StageOption[] = [
  { detail: "PEMBERKASAN", macro: "PEMBERKASAN", label: "Pemberkasan" },
  { detail: "PELUNASAN", macro: "PEMBAYARAN", label: "Pelunasan" },
  { detail: "AKAD", macro: "AKAD", label: "Akad" },
  { detail: "BAST", macro: "SERAH_TERIMA", label: "Serah terima (BAST)" },
  { detail: "BATAL", macro: "BATAL", label: "Pembatalan transaksi" },
];

export const STAGES_CASH_TEMPO: StageOption[] = [
  { detail: "PEMBERKASAN", macro: "PEMBERKASAN", label: "Pemberkasan" },
  {
    detail: "PEMBAYARAN_BERTAHAP",
    macro: "PEMBAYARAN",
    label: "Pembayaran bertahap",
  },
  { detail: "PELUNASAN", macro: "PEMBAYARAN", label: "Pelunasan" },
  { detail: "AKAD", macro: "AKAD", label: "Akad" },
  { detail: "BAST", macro: "SERAH_TERIMA", label: "Serah terima (BAST)" },
  { detail: "BATAL", macro: "BATAL", label: "Pembatalan transaksi" },
];

export function getStagesByMetode(metode: MetodeBayar): StageOption[] {
  switch (metode) {
    case "KPR":
      return STAGES_KPR;
    case "CASH_KERAS":
      return STAGES_CASH_KERAS;
    case "CASH_TEMPO":
      return STAGES_CASH_TEMPO;
    default:
      return STAGES_KPR;
  }
}

/**
 * Returns stage option matching current detail.
 */
export function getFallbackStage(
  stages: StageOption[],
  currentStatus: string,
  _metode?: MetodeBayar
): { stage: StageOption; isUnknown: boolean } {
  const exactDetail = stages.find((stage) => stage.detail === currentStatus);
  if (exactDetail) return { stage: exactDetail, isUnknown: false };

  return { stage: stages[0], isUnknown: true };
}

/**
 * Single Source of Truth for determining if a transaction has closed sales.
 * Closing = closing_at is not null AND transaction is NOT BATAL.
 */
export function isTransaksiClosing(trx: {
  closing_at?: Date | string | null;
  tahap_detail?: TahapDetail | string | null;
  status_transaksi?: string | null;
}): boolean {
  if (!trx.closing_at) return false;
  if (trx.tahap_detail) return trx.tahap_detail !== "BATAL";
  return trx.status_transaksi !== "BATAL";
}

export const MACRO_STAGE_LABELS: Record<TahapMakro, string> = {
  PEMBERKASAN: "Pemberkasan",
  PROSES_BANK: "Proses KPR",
  PEMBAYARAN: "Pembayaran",
  AKAD: "Akad",
  AKAD_AJB: "Akad",
  SERAH_TERIMA: "Serah Terima (BAST)",
  BATAL: "Dibatalkan",
};

// ==========================================
// MOBILE-FIRST STEPPER CONFIGURATION
// ==========================================

export type UiStepId = "pemberkasan" | "proses-bank" | "pembayaran" | "akad-bast";

export interface UiStepDefinition {
  id: UiStepId;
  stepNumber: number;
  label: string;
  shortLabel: string;
}

export function getUiStepsForMetode(metode: MetodeBayar | string): UiStepDefinition[] {
  const isKpr = metode === "KPR";
  return [
    {
      id: "pemberkasan",
      stepNumber: 1,
      label: "Pemberkasan",
      shortLabel: "Berkas",
    },
    {
      id: isKpr ? "proses-bank" : "pembayaran",
      stepNumber: 2,
      label: isKpr ? "Proses Bank" : "Pembayaran",
      shortLabel: isKpr ? "Bank" : "Bayar",
    },
    {
      id: "akad-bast",
      stepNumber: 3,
      label: "Akad & BAST",
      shortLabel: "Akad",
    },
  ];
}

export function getActiveStepForStage(
  detail: TahapDetail | string,
  _metode?: MetodeBayar | string
): UiStepId {
  switch (detail) {
    case "PEMBERKASAN":
    case "PENGUMPULAN_DOKUMEN":
    case "PEMBERKASAN_LEGALITAS":
    case "PEMBERKASAN_PPJB":
      return "pemberkasan";

    case "PROSES_BANK":
      return "proses-bank";

    case "PEMBAYARAN_BERTAHAP":
    case "MENUNGGU_PELUNASAN":
    case "PEMBAYARAN_DP":
    case "CICILAN_BERJALAN":
    case "PELUNASAN":
      return "pembayaran";

    case "AKAD":
    case "AKAD_KREDIT":
    case "AJB":
    case "BAST":
      return "akad-bast";

    case "BATAL":
      return "pemberkasan";

    default:
      return "pemberkasan";
  }
}

export function getStepStatus(
  stepId: UiStepId,
  activeStepId: UiStepId,
  currentTahapDetail: TahapDetail | string
): "selesai" | "aktif" | "terkunci" {
  if (currentTahapDetail === "BATAL") {
    return stepId === activeStepId ? "aktif" : "selesai";
  }

  const stepOrder: Record<UiStepId, number> = {
    pemberkasan: 1,
    "proses-bank": 2,
    pembayaran: 2,
    "akad-bast": 3,
  };

  const currentOrder = stepOrder[activeStepId] ?? 1;
  const targetOrder = stepOrder[stepId] ?? 1;

  if (targetOrder < currentOrder) {
    return "selesai";
  }
  if (targetOrder === currentOrder) {
    if (stepId === "akad-bast" && currentTahapDetail === "BAST") {
      return "selesai";
    }
    return "aktif";
  }
  return "terkunci";
}
