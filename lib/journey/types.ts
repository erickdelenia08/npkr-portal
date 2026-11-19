import { TahapDetail, MetodeBayar, StatusPengajuanKPR, StatusPernikahan, StatusPekerjaan } from "@/generated/prisma";

export type JourneyPhase = "LEAD" | "TRANSAKSI";

export type JourneyEventCategory =
  | "LEAD_ORIGIN"
  | "FOLLOW_UP"
  | "SURVEY"
  | "HANDOVER"
  | "STATUS_CHANGE"
  | "ITJ_CLOSING"
  | "BUYER_CHANGE"
  | "PEMOHON"
  | "PEMBERKASAN"
  | "BANK_SUBMISSION"
  | "BANK_STAGE"
  | "PAYMENT"
  | "CONSTRUCTION"
  | "AKAD"
  | "BAST"
  | "CANCELLATION"
  | "OTHER";

export type MilestoneState =
  | "BELUM_DIJADWALKAN"
  | "DIJADWALKAN"
  | "TERLEWAT"
  | "TERLAKSANA";

export interface MilestoneInfo {
  state: MilestoneState;
  rencanaDate: string | null;      // YYYY-MM-DD
  actualDate: string | null;       // YYYY-MM-DD
  rencanaFormatted: string | null;  // e.g. "20 November 2026"
  actualFormatted: string | null;   // e.g. "22 November 2026"
  displayTitle: string;            // e.g. "Terlaksana 22 November 2026 (rencana: 20 November 2026)"
  badgeText: string;               // e.g. "Terlaksana", "Dijadwalkan", "Jadwal Terlewat", "Belum Dijadwalkan"
  badgeVariant: "success" | "info" | "warning" | "neutral";
  details?: Record<string, string | number | null | undefined>;
}

export interface JourneyEvent {
  id: string;
  phase: JourneyPhase;
  category: JourneyEventCategory;
  timestamp: string;               // ISO 8601 string for sorting
  timestampWIB: string;            // Human readable WIB: "14 Nov 2026, 14:30"
  dateDayWIB: string;              // "YYYY-MM-DD"
  title: string;
  description: string;
  actor: {
    id: number | null;
    nama: string;
    role: string | null;
  } | null;
  dataSource: "DOMAIN" | "ACTIVITY_LOG";
  badge?: {
    label: string;
    variant: "teal" | "blue" | "amber" | "emerald" | "rose" | "purple" | "slate";
  };
  metadata?: {
    bankName?: string;
    bankKode?: string | null;
    pengajuanId?: number;
    nomorPengajuan?: number;
    applicantName?: string;
    nominal?: number;
    noKwitansi?: string;
    surveiStatus?: string;
    handoverFrom?: string;
    handoverTo?: string;
    [key: string]: unknown;
  };
}

export type MacroStageStatus =
  | "COMPLETED"
  | "IN_PROGRESS"
  | "NOT_STARTED"
  | "CANCELLED";

export type MacroStageKey =
  | "LEAD_FOLLOWUP"
  | "PEMBERKASAN"
  | "PROSES_BANK"
  | "PEMBAYARAN"
  | "AKAD"
  | "BAST";

export interface MacroStageBranchBank {
  pengajuanId: number;
  nomorPengajuan: number;
  bankId: number;
  bankName: string;
  bankKode: string | null;
  status: StatusPengajuanKPR | string;
  statusLabel: string;
  statusVariant: "emerald" | "blue" | "amber" | "rose" | "slate" | "purple";
  applicantId: number;
  applicantName: string;
  applicantNik: string;
  isPrimaryApplicant: boolean;
  startDate: string; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD
  startDateFormatted: string;
  endDateFormatted: string | null;
  durationDays: number | null;
  durationLabel: string;
  riwayatPemohon: {
    id: number;
    tanggal: string; // YYYY-MM-DD
    alasan: string;
    pemohonLamaNama: string;
    pemohonBaruNama: string;
    actorNama: string | null;
  }[];
  stepLogs: {
    id: number;
    statusSebelum: string | null;
    statusSesudah: string;
    catatan: string | null;
    tanggal: string; // WIB formatted
    actorNama: string | null;
  }[];
}

export interface MacroStageItem {
  key: MacroStageKey;
  label: string;
  description: string;
  status: MacroStageStatus;
  statusLabel: string;
  isActive: boolean;
  startDate: string | null; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD
  startDateFormatted: string | null;
  endDateFormatted: string | null;
  durationDays: number | null;
  durationLabel: string;
  summaryText: string;
  summaryDetails?: Record<string, string | number | null | undefined>;
  bankBranches?: MacroStageBranchBank[]; // specifically for PROSES_BANK
  events: JourneyEvent[];
}

export interface DurationSummary {
  leadDays: number | null;
  leadDaysLabel: string;
  totalTransactionDays: number | null;
  totalTransactionDaysLabel: string;
  itjDate: string;
  itjDateFormatted: string;
  currentTahapDetail: TahapDetail;
  activeMacroStage: MacroStageKey | null;
  isCompleted: boolean;
  isCancelled: boolean;
}

export interface TransactionJourneyData {
  lead: {
    id: number;
    nama: string;
    noHp: string | null;
    sumber: string;
    minatTipe: string | null;
    assignedMarketing: string | null;
    createdAt: string;
  } | null;
  transaksi: {
    id: number;
    itjId: number;
    unitBlok: string;
    unitTipe: string;
    customerName: string;
    customerNik: string;
    metodeBayar: MetodeBayar;
    hargaDeal: number;
    tahapDetail: TahapDetail;
    closingAt: string;
    picName: string;
    pengajuanKprTerpilihId: number | null;
    applicants?: {
      id: number;
      nama: string;
      nik: string;
      status: string;
      isPrimary: boolean;
      urutan: number;
    }[];
  };
  milestones: {
    akad: MilestoneInfo;
    bast: MilestoneInfo;
  };
  events: JourneyEvent[];
  stats: {
    totalEvents: number;
    leadEventsCount: number;
    transaksiEventsCount: number;
    bankSubmissionsCount: number;
    paymentsCount: number;
  };
  sprList?: {
    id: number;
    nomorSpr: string;
    status: string;
    tanggalTerbit: string;
    namaPemohon: string;
    nikPemohon: string;
    blok: string;
    createdByName: string;
  }[];
  unitChanges?: {
    id: number;
    jenis: string;
    swapRef: string | null;
    unitLamaBlok: string;
    unitBaruBlok: string;
    alasan: string;
    createdAt: string;
    actorName: string;
  }[];
  macroStages: MacroStageItem[];
  durationSummary: DurationSummary;
}

// ─────────────────────────────────────────────────────────────────────────────
// INTERACTIVE BRANCHING JOURNEY TREE MAP TYPES (Flow / Tree View)
// ─────────────────────────────────────────────────────────────────────────────

export type FlowNodeStatus =
  | "COMPLETED"
  | "IN_PROGRESS"
  | "NOT_STARTED"
  | "CANCELLED"
  | "REJECTED";

export interface BankMilestoneStep {
  key: "WAWANCARA" | "OTS" | "VERIFIKASI" | "SP3K";
  label: string;
  status: "COMPLETED" | "IN_PROGRESS" | "NOT_STARTED" | "SKIPPED";
  date: string | null;
  dateFormatted: string | null;
  catatan: string | null;
  actorNama: string | null;
}

export interface BankSubmissionNode {
  pengajuanId: number;
  nomorPengajuan: number;
  bankId: number;
  bankName: string;
  bankKode: string | null;
  status: string; // e.g. "SP3K", "OTS", "DITOLAK", "DIBATALKAN"
  statusLabel: string;
  statusVariant: "emerald" | "blue" | "amber" | "rose" | "slate";
  isSelectedForAkad: boolean;
  startDate: string | null;
  endDate: string | null;
  startDateFormatted: string | null;
  endDateFormatted: string | null;
  durationLabel: string;
  milestones: BankMilestoneStep[];
  stepLogs: {
    id: number;
    statusSebelum: string | null;
    statusSesudah: string;
    catatan: string | null;
    tanggal: string;
    actorNama: string | null;
  }[];
}

export interface ApplicantPeriodNode {
  applicantId: number;
  applicantName: string;
  applicantNik: string;
  isPrimary: boolean;
  isActive: boolean;
  isPredecessor: boolean;
  statusLabel: string;
  bankSubmissions: BankSubmissionNode[];
  hasSelectedSubmission: boolean;
  replacementInfo?: {
    id: number;
    tanggal: string;
    tanggalFormatted: string;
    alasan: string;
    pemohonLamaNama: string;
    pemohonBaruNama: string;
    actorNama: string | null;
  } | null;
}

export interface ApplicantPathNode {
  applicantId: number;
  applicantName: string;
  applicantNik: string;
  isPrimary: boolean;
  isActiveOnBank: boolean; // true if this applicant is the active applicant for this bank
  isPredecessor: boolean; // true if this applicant was superseded/replaced
  pengajuanId: number;
  nomorPengajuan: number;
  status: string; // e.g. "SP3K", "OTS", "DITOLAK", "DIBATALKAN"
  statusLabel: string;
  statusVariant: "emerald" | "blue" | "amber" | "rose" | "slate";
  isSelectedForAkad: boolean; // true if this pengajuan is selected as pengajuan_kpr_terpilih_id
  startDate: string | null;
  endDate: string | null;
  startDateFormatted: string | null;
  endDateFormatted: string | null;
  durationLabel: string;
  milestones: BankMilestoneStep[];
  replacementInfo?: {
    id: number;
    tanggal: string;
    tanggalFormatted: string;
    alasan: string;
    pemohonLamaNama: string;
    pemohonBaruNama: string;
    actorNama: string | null;
  } | null;
  stepLogs: {
    id: number;
    statusSebelum: string | null;
    statusSesudah: string;
    catatan: string | null;
    tanggal: string;
    actorNama: string | null;
  }[];
}

export interface BankBranchNode {
  bankId: number;
  bankName: string;
  bankKode: string | null;
  hasReplacement: boolean;
  applicantPaths: ApplicantPathNode[];
  hasSelectedSubmission: boolean; // true if any applicant under this bank is selected for Akad
}

export interface JourneyTreeMap {
  isKpr: boolean;
  isCancelled: boolean;
  cancellationInfo?: {
    date: string | null;
    dateFormatted: string | null;
    reason: string | null;
  } | null;
  itjNode: {
    status: FlowNodeStatus;
    title: string;
    date: string;
    dateFormatted: string;
    customerName: string;
    customerNik: string;
    unitBlok: string;
    unitTipe: string;
    hargaDeal: number;
    closerName: string | null;
  };
  pemberkasanNode: {
    status: FlowNodeStatus;
    title: string;
    summaryText: string;
    startDate: string;
    endDate: string | null;
    durationLabel: string;
    applicantCount: number;
  };
  paymentNode?: {
    status: FlowNodeStatus;
    title: string;
    summaryText: string;
    totalPaid: number;
    hargaDeal: number;
    isPaidOff: boolean;
    durationLabel: string;
  } | null;
  applicantPeriods: ApplicantPeriodNode[];
  bankBranches: BankBranchNode[];
  sprNodes?: {
    id: number;
    nomorSpr: string;
    status: string;
    tanggalTerbit: string;
    tanggalTerbitFormatted: string;
    namaPemohon: string;
    blok: string;
    createdByName: string;
  }[];
  unitChangeNodes?: {
    id: number;
    jenis: string;
    swapRef: string | null;
    unitLamaBlok: string;
    unitBaruBlok: string;
    alasan: string;
    tanggal: string;
    tanggalFormatted: string;
    actorNama: string;
  }[];
  selectedPengajuanNode: {
    hasSelected: boolean;
    pengajuanId: number | null;
    bankName: string | null;
    bankKode: string | null;
    applicantName: string | null;
    status: string | null;
    statusLabel: string;
  };
  akadNode: {
    status: FlowNodeStatus;
    displayTitle: string;
    badgeText: string;
    badgeVariant: "success" | "info" | "warning" | "neutral";
    actualDate: string | null;
    actualFormatted: string | null;
    rencanaDate: string | null;
    rencanaFormatted: string | null;
    namaNotaris: string | null;
    jenisAkad: string | null;
  };
  bastNode: {
    status: FlowNodeStatus;
    displayTitle: string;
    badgeText: string;
    badgeVariant: "success" | "info" | "warning" | "neutral";
    actualDate: string | null;
    actualFormatted: string | null;
    rencanaDate: string | null;
    rencanaFormatted: string | null;
    unitBlok: string;
  };
}

