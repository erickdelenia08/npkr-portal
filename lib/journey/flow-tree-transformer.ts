// lib/journey/flow-tree-transformer.ts

import {
  TransactionJourneyData,
  JourneyTreeMap,
  BankBranchNode,
  ApplicantPathNode,
  ApplicantPeriodNode,
  BankSubmissionNode,
  BankMilestoneStep,
  FlowNodeStatus,
  MacroStageBranchBank,
} from "./types";
import { formatDateOnly } from "@/lib/date/wib";

const STAGE_ORDER: Record<string, number> = {
  DRAFT: 0,
  DIAJUKAN: 1,
  WAWANCARA: 2,
  OTS: 3,
  VERIFIKASI: 4,
  SP3K: 5,
};

/**
 * Checks if a given bank status is considered to have passed or reached a target milestone.
 */
function hasPassedBankMilestone(currentStatus: string, milestoneKey: string): boolean {
  const currentRank = STAGE_ORDER[currentStatus] ?? -1;
  const targetRank = STAGE_ORDER[milestoneKey] ?? 999;
  return currentRank >= targetRank;
}

/**
 * Builds the 4 progressive bank milestone steps (Wawancara, OTS, Verifikasi, SP3K)
 * based strictly on actual logs and current application status.
 */
export function buildBankMilestoneSteps(
  status: string,
  stepLogs: MacroStageBranchBank["stepLogs"],
  decisionDate: string | null = null
): BankMilestoneStep[] {
  const milestoneKeys: Array<"WAWANCARA" | "OTS" | "VERIFIKASI" | "SP3K"> = [
    "WAWANCARA",
    "OTS",
    "VERIFIKASI",
    "SP3K",
  ];

  const milestoneLabels: Record<"WAWANCARA" | "OTS" | "VERIFIKASI" | "SP3K", string> = {
    WAWANCARA: "Wawancara",
    OTS: "Survey OTS",
    VERIFIKASI: "Verifikasi",
    SP3K: "Persetujuan SP3K",
  };

  return milestoneKeys.map((key) => {
    const logMatch = stepLogs.find((l) => l.statusSesudah === key);

    // 1. If status is actively at this stage
    if (status === key) {
      if (key === "SP3K") {
        return {
          key,
          label: milestoneLabels[key],
          status: "COMPLETED",
          date: logMatch?.tanggal || (decisionDate ? decisionDate : null),
          dateFormatted: logMatch?.tanggal || (decisionDate ? formatDateOnly(decisionDate) : null),
          catatan: logMatch?.catatan || null,
          actorNama: logMatch?.actorNama || null,
        };
      }
      return {
        key,
        label: milestoneLabels[key],
        status: "IN_PROGRESS",
        date: logMatch?.tanggal || null,
        dateFormatted: logMatch?.tanggal || null,
        catatan: logMatch?.catatan || null,
        actorNama: logMatch?.actorNama || null,
      };
    }

    // 2. If status has passed this stage
    if (status !== "DITOLAK" && status !== "DIBATALKAN" && hasPassedBankMilestone(status, key)) {
      return {
        key,
        label: milestoneLabels[key],
        status: "COMPLETED",
        date: logMatch?.tanggal || (key === "SP3K" && decisionDate ? decisionDate : null),
        dateFormatted: logMatch?.tanggal || (key === "SP3K" && decisionDate ? formatDateOnly(decisionDate) : null),
        catatan: logMatch?.catatan || null,
        actorNama: logMatch?.actorNama || null,
      };
    }

    // 3. If application was terminated (Ditolak / Dibatalkan)
    if (status === "DITOLAK" || status === "DIBATALKAN") {
      if (logMatch) {
        return {
          key,
          label: milestoneLabels[key],
          status: "COMPLETED",
          date: logMatch.tanggal,
          dateFormatted: logMatch.tanggal,
          catatan: logMatch.catatan,
          actorNama: logMatch.actorNama,
        };
      }
      return {
        key,
        label: milestoneLabels[key],
        status: "SKIPPED",
        date: null,
        dateFormatted: null,
        catatan: null,
        actorNama: null,
      };
    }

    // 4. If logMatch exists even if rank check differs
    if (logMatch) {
      return {
        key,
        label: milestoneLabels[key],
        status: "COMPLETED",
        date: logMatch.tanggal,
        dateFormatted: logMatch.tanggal,
        catatan: logMatch.catatan,
        actorNama: logMatch.actorNama,
      };
    }

    // 5. Not started yet
    return {
      key,
      label: milestoneLabels[key],
      status: "NOT_STARTED",
      date: null,
      dateFormatted: null,
      catatan: null,
      actorNama: null,
    };
  });
}

/**
 * Pure function: Transforms unified `TransactionJourneyData` into a structured,
 * interactive branching journey tree map (`JourneyTreeMap`).
 *
 * Implements strict rules:
 * - Cash transactions: Linear flow (no bank branches).
 * - KPR transactions: Grouped by bank, branching into applicant paths if replaced.
 * - Selection: Only `pengajuan_kpr_terpilih_id` flows forward into the Selected Node -> Akad -> BAST.
 * - Unselected or rejected paths remain visible as history but do not flow into the chosen pathway.
 */
export function buildJourneyTreeMap(journey: TransactionJourneyData): JourneyTreeMap {
  const isKpr = journey.transaksi.metodeBayar === "KPR";
  const isCancelled = journey.durationSummary.isCancelled;

  // Extract cancellation event info if transaction is cancelled
  let cancellationInfo: JourneyTreeMap["cancellationInfo"] = null;
  if (isCancelled) {
    const cancelEvent = journey.events.find((e) => e.category === "CANCELLATION");
    cancellationInfo = {
      date: cancelEvent?.dateDayWIB || null,
      dateFormatted: cancelEvent?.timestampWIB || "Dibatalkan",
      reason: cancelEvent?.description || "Transaksi dibatalkan sebelum selesai.",
    };
  }

  // 1. ITJ Node
  const itjNode: JourneyTreeMap["itjNode"] = {
    status: "COMPLETED",
    title: "ITJ Berhasil (Closing)",
    date: journey.transaksi.closingAt,
    dateFormatted: formatDateOnly(journey.transaksi.closingAt),
    customerName: journey.transaksi.customerName,
    customerNik: journey.transaksi.customerNik,
    unitBlok: journey.transaksi.unitBlok,
    unitTipe: journey.transaksi.unitTipe,
    hargaDeal: journey.transaksi.hargaDeal,
    closerName: journey.transaksi.picName,
  };

  // 2. Pemberkasan Node
  const pemberkasanStage = journey.macroStages.find((s) => s.key === "PEMBERKASAN");
  let pemberkasanStatus: FlowNodeStatus = "NOT_STARTED";
  if (pemberkasanStage) {
    pemberkasanStatus = pemberkasanStage.status as FlowNodeStatus;
  }

  const pemberkasanNode: JourneyTreeMap["pemberkasanNode"] = {
    status: pemberkasanStatus,
    title: "Pemberkasan Dokumen",
    summaryText: pemberkasanStage?.summaryText || "Pengumpulan dokumen identitas & berkas pengajuan",
    startDate: pemberkasanStage?.startDate || journey.transaksi.closingAt,
    endDate: pemberkasanStage?.endDate || null,
    durationLabel: pemberkasanStage?.durationLabel || "-",
    applicantCount: journey.macroStages.find((s) => s.key === "PROSES_BANK")?.bankBranches?.length || 1,
  };

  // 3. Payment Node (for Cash methods)
  let paymentNode: JourneyTreeMap["paymentNode"] = null;
  const paymentStage = journey.macroStages.find((s) => s.key === "PEMBAYARAN");
  if (!isKpr || paymentStage) {
    paymentNode = {
      status: (paymentStage?.status || "NOT_STARTED") as FlowNodeStatus,
      title: isKpr ? "Pembayaran Uang Muka (DP)" : "Pembayaran & Pelunasan Unit",
      summaryText: paymentStage?.summaryText || "",
      totalPaid: paymentStage ? (paymentStage.summaryDetails?.totalPaid as number || 0) : 0,
      hargaDeal: journey.transaksi.hargaDeal,
      isPaidOff: paymentStage?.status === "COMPLETED",
      durationLabel: paymentStage?.durationLabel || "-",
    };
  }

  // 4. Bank Branches & Applicant Replacement Tree
  const bankBranches: BankBranchNode[] = [];
  const applicantPeriods: ApplicantPeriodNode[] = [];
  const selectedPengajuanId = journey.transaksi.pengajuanKprTerpilihId;

  if (isKpr) {
    const prosesBankStage = journey.macroStages.find((s) => s.key === "PROSES_BANK");
    const rawBranches = prosesBankStage?.bankBranches || [];

    // Group raw bank application branches by bankId (legacy branch tree)
    const bankGroups = new Map<number, MacroStageBranchBank[]>();
    rawBranches.forEach((b) => {
      const existing = bankGroups.get(b.bankId) || [];
      existing.push(b);
      bankGroups.set(b.bankId, existing);
    });

    bankGroups.forEach((submissions, bankId) => {
      // Sort submissions chronologically: older submissions first (so replaced applicant comes before replacement)
      const sortedSubmissions = [...submissions].sort((a, b) => {
        const timeA = a.startDate ? new Date(a.startDate).getTime() : 0;
        const timeB = b.startDate ? new Date(b.startDate).getTime() : 0;
        if (timeA !== timeB) return timeA - timeB;
        return a.nomorPengajuan - b.nomorPengajuan;
      });

      const bankName = sortedSubmissions[0].bankName;
      const bankKode = sortedSubmissions[0].bankKode;

      // Check if replacement happened in this bank
      const hasReplacement =
        sortedSubmissions.length > 1 ||
        sortedSubmissions.some((s) => s.riwayatPemohon.length > 0);

      const applicantPaths: ApplicantPathNode[] = sortedSubmissions.map((sub, index) => {
        const isSelected = selectedPengajuanId === sub.pengajuanId;

        // Determine if this applicant is a predecessor (superseded) or active
        const isLastInBank = index === sortedSubmissions.length - 1;
        const isTerminatedStatus = sub.status === "DITOLAK" || sub.status === "DIBATALKAN";

        let isPredecessor = false;
        let isActiveOnBank = false;

        if (hasReplacement) {
          if (isLastInBank && !isTerminatedStatus) {
            isActiveOnBank = true;
            isPredecessor = false;
          } else if (sub.riwayatPemohon.length > 0) {
            isPredecessor = true;
            isActiveOnBank = false;
          } else if (!isLastInBank) {
            isPredecessor = true;
            isActiveOnBank = false;
          } else {
            isActiveOnBank = true;
          }
        } else {
          // No replacement in this bank
          isActiveOnBank = true;
          isPredecessor = false;
        }

        // Extract replacement details if this applicant was superseded
        let replacementInfo: ApplicantPathNode["replacementInfo"] = null;
        if (sub.riwayatPemohon.length > 0) {
          const r = sub.riwayatPemohon[sub.riwayatPemohon.length - 1];
          replacementInfo = {
            id: r.id,
            tanggal: r.tanggal,
            tanggalFormatted: formatDateOnly(r.tanggal),
            alasan: r.alasan,
            pemohonLamaNama: r.pemohonLamaNama,
            pemohonBaruNama: r.pemohonBaruNama,
            actorNama: r.actorNama,
          };
        } else if (isPredecessor && index < sortedSubmissions.length - 1) {
          const nextSub = sortedSubmissions[index + 1];
          replacementInfo = {
            id: sub.pengajuanId,
            tanggal: nextSub.startDate || sub.endDate || "",
            tanggalFormatted: formatDateOnly(nextSub.startDate || sub.endDate || ""),
            alasan: sub.status === "DITOLAK" ? "Pengajuan sebelumnya tidak disetujui, dialihkan ke pemohon baru" : "Pergantian berkas pemohon KPR",
            pemohonLamaNama: sub.applicantName,
            pemohonBaruNama: nextSub.applicantName,
            actorNama: null,
          };
        }

        // Build milestone steps
        const milestones = buildBankMilestoneSteps(sub.status, sub.stepLogs, sub.endDate);

        return {
          applicantId: sub.applicantId,
          applicantName: sub.applicantName,
          applicantNik: sub.applicantNik,
          isPrimary: sub.isPrimaryApplicant,
          isActiveOnBank,
          isPredecessor,
          pengajuanId: sub.pengajuanId,
          nomorPengajuan: sub.nomorPengajuan,
          status: sub.status,
          statusLabel: sub.statusLabel,
          statusVariant: sub.statusVariant as ApplicantPathNode["statusVariant"],
          isSelectedForAkad: isSelected,
          startDate: sub.startDate,
          endDate: sub.endDate,
          startDateFormatted: sub.startDateFormatted,
          endDateFormatted: sub.endDateFormatted,
          durationLabel: sub.durationLabel,
          milestones,
          replacementInfo,
          stepLogs: sub.stepLogs,
        };
      });

      const hasSelectedSubmission = applicantPaths.some((p) => p.isSelectedForAkad);

      bankBranches.push({
        bankId,
        bankName,
        bankKode,
        hasReplacement,
        applicantPaths,
        hasSelectedSubmission,
      });
    });

    // 4b. Group raw submissions by applicant for Applicant-Period flow
    const applicantGroups = new Map<number, {
      applicantId: number;
      applicantName: string;
      applicantNik: string;
      isPrimary: boolean;
      submissions: MacroStageBranchBank[];
    }>();

    // Seed from journey.transaksi.applicants if available
    if (journey.transaksi.applicants && journey.transaksi.applicants.length > 0) {
      journey.transaksi.applicants.forEach((p) => {
        applicantGroups.set(p.id, {
          applicantId: p.id,
          applicantName: p.nama,
          applicantNik: p.nik,
          isPrimary: p.isPrimary,
          submissions: [],
        });
      });
    }

    // Seed from PEMOHON events if any
    journey.events.forEach((e) => {
      if (e.category === "PEMOHON" && e.metadata?.pemohonId) {
        const id = Number(e.metadata.pemohonId);
        if (!applicantGroups.has(id)) {
          applicantGroups.set(id, {
            applicantId: id,
            applicantName: String(e.metadata.nama || "Pemohon"),
            applicantNik: String(e.metadata.nik || "-"),
            isPrimary: Boolean(e.metadata.isPrimary),
            submissions: [],
          });
        }
      }
    });

    // Add submissions to their applicant group
    rawBranches.forEach((b) => {
      let ag = applicantGroups.get(b.applicantId);
      if (!ag) {
        ag = {
          applicantId: b.applicantId,
          applicantName: b.applicantName,
          applicantNik: b.applicantNik,
          isPrimary: b.isPrimaryApplicant,
          submissions: [],
        };
        applicantGroups.set(b.applicantId, ag);
      }
      ag.submissions.push(b);
    });

    // Sort applicants chronologically / predecessor first
    const sortedApplicants = Array.from(applicantGroups.values()).sort((a, b) => {
      const isAPredecessorOfB =
        rawBranches.some((br) =>
          br.riwayatPemohon.some(
            (r) => r.pemohonLamaNama === a.applicantName && r.pemohonBaruNama === b.applicantName
          )
        ) ||
        journey.events.some(
          (e) =>
            e.category === "PEMOHON" &&
            e.metadata?.pemohonLama === a.applicantName &&
            e.metadata?.pemohonBaru === b.applicantName
        );

      if (isAPredecessorOfB) return -1;

      const isBPredecessorOfA =
        rawBranches.some((br) =>
          br.riwayatPemohon.some(
            (r) => r.pemohonLamaNama === b.applicantName && r.pemohonBaruNama === a.applicantName
          )
        ) ||
        journey.events.some(
          (e) =>
            e.category === "PEMOHON" &&
            e.metadata?.pemohonLama === b.applicantName &&
            e.metadata?.pemohonBaru === a.applicantName
        );

      if (isBPredecessorOfA) return 1;

      const dateA = a.submissions[0]?.startDate ? new Date(a.submissions[0].startDate).getTime() : 0;
      const dateB = b.submissions[0]?.startDate ? new Date(b.submissions[0].startDate).getTime() : 0;
      if (dateA !== dateB) return dateA - dateB;

      return a.applicantId - b.applicantId;
    });

    const totalApplicants = sortedApplicants.length;

    sortedApplicants.forEach((app, index) => {
      const isLast = index === totalApplicants - 1;

      const sortedSubs = [...app.submissions].sort((a, b) => {
        const timeA = a.startDate ? new Date(a.startDate).getTime() : 0;
        const timeB = b.startDate ? new Date(b.startDate).getTime() : 0;
        if (timeA !== timeB) return timeA - timeB;
        return a.nomorPengajuan - b.nomorPengajuan;
      });

      const bankSubmissions: BankSubmissionNode[] = sortedSubs.map((sub) => {
        const isSelected = selectedPengajuanId === sub.pengajuanId;
        const milestones = buildBankMilestoneSteps(sub.status, sub.stepLogs, sub.endDate);
        return {
          pengajuanId: sub.pengajuanId,
          nomorPengajuan: sub.nomorPengajuan,
          bankId: sub.bankId,
          bankName: sub.bankName,
          bankKode: sub.bankKode,
          status: sub.status,
          statusLabel: sub.statusLabel,
          statusVariant: sub.statusVariant as BankSubmissionNode["statusVariant"],
          isSelectedForAkad: isSelected,
          startDate: sub.startDate,
          endDate: sub.endDate,
          startDateFormatted: sub.startDateFormatted,
          endDateFormatted: sub.endDateFormatted,
          durationLabel: sub.durationLabel,
          milestones,
          stepLogs: sub.stepLogs,
        };
      });

      const hasSelectedSubmission = bankSubmissions.some((s) => s.isSelectedForAkad);

      let replacementInfo: ApplicantPeriodNode["replacementInfo"] = null;
      const foundRiwayat = rawBranches
        .flatMap((b) => b.riwayatPemohon)
        .find((r) => r.pemohonLamaNama === app.applicantName);

      if (foundRiwayat) {
        replacementInfo = {
          id: foundRiwayat.id,
          tanggal: foundRiwayat.tanggal,
          tanggalFormatted: formatDateOnly(foundRiwayat.tanggal),
          alasan: foundRiwayat.alasan,
          pemohonLamaNama: foundRiwayat.pemohonLamaNama,
          pemohonBaruNama: foundRiwayat.pemohonBaruNama,
          actorNama: foundRiwayat.actorNama,
        };
      } else {
        const replaceEvent = journey.events.find(
          (e) =>
            e.category === "PEMOHON" &&
            e.metadata?.pemohonLama === app.applicantName &&
            e.metadata?.pemohonBaru
        );
        if (replaceEvent && replaceEvent.metadata) {
          replacementInfo = {
            id: replaceEvent.metadata.riwayatId ? Number(replaceEvent.metadata.riwayatId) : app.applicantId,
            tanggal: replaceEvent.dateDayWIB,
            tanggalFormatted: formatDateOnly(replaceEvent.dateDayWIB),
            alasan: String(replaceEvent.metadata.alasan || "Penggantian pemohon KPR"),
            pemohonLamaNama: String(replaceEvent.metadata.pemohonLama),
            pemohonBaruNama: String(replaceEvent.metadata.pemohonBaru),
            actorNama: replaceEvent.actor?.nama || null,
          };
        } else if (!isLast && index < totalApplicants - 1) {
          const nextApp = sortedApplicants[index + 1];
          replacementInfo = {
            id: app.applicantId,
            tanggal: nextApp.submissions[0]?.startDate || "",
            tanggalFormatted: formatDateOnly(nextApp.submissions[0]?.startDate || ""),
            alasan: "Penggantian pemohon KPR (seluruh peluang pengajuan bank pemohon sebelumnya telah berakhir)",
            pemohonLamaNama: app.applicantName,
            pemohonBaruNama: nextApp.applicantName,
            actorNama: null,
          };
        }
      }

      const isPredecessor = !isLast || Boolean(replacementInfo);
      const isActive = isLast && !isPredecessor;

      let statusLabel = "Pemohon Aktif";
      if (isPredecessor) {
        statusLabel = "Pemohon Sebelumnya (Riwayat)";
      } else if (hasSelectedSubmission) {
        statusLabel = "Pemohon Terpilih";
      }

      applicantPeriods.push({
        applicantId: app.applicantId,
        applicantName: app.applicantName,
        applicantNik: app.applicantNik,
        isPrimary: app.isPrimary,
        isActive,
        isPredecessor,
        statusLabel,
        bankSubmissions,
        hasSelectedSubmission,
        replacementInfo,
      });
    });
  }

  // 5. Selected Pengajuan Node (The Merging Point for KPR)
  let selectedPengajuanNode: JourneyTreeMap["selectedPengajuanNode"] = {
    hasSelected: false,
    pengajuanId: null,
    bankName: null,
    bankKode: null,
    applicantName: null,
    status: null,
    statusLabel: "Belum Ditentukan",
  };

  if (isKpr) {
    if (selectedPengajuanId !== null) {
      // Find the chosen application among applicant periods first
      for (const period of applicantPeriods) {
        for (const sub of period.bankSubmissions) {
          if (sub.pengajuanId === selectedPengajuanId) {
            selectedPengajuanNode = {
              hasSelected: true,
              pengajuanId: selectedPengajuanId,
              bankName: sub.bankName,
              bankKode: sub.bankKode,
              applicantName: period.applicantName,
              status: sub.status,
              statusLabel: sub.statusLabel,
            };
            break;
          }
        }
        if (selectedPengajuanNode.hasSelected) break;
      }

      // If not found in applicantPeriods, search bankBranches
      if (!selectedPengajuanNode.hasSelected) {
        let foundApplicant: ApplicantPathNode | null = null;
        let foundBank: BankBranchNode | null = null;

        for (const branch of bankBranches) {
          for (const path of branch.applicantPaths) {
            if (path.pengajuanId === selectedPengajuanId) {
              foundApplicant = path;
              foundBank = branch;
              break;
            }
          }
          if (foundApplicant) break;
        }

        if (foundApplicant && foundBank) {
          selectedPengajuanNode = {
            hasSelected: true,
            pengajuanId: selectedPengajuanId,
            bankName: foundBank.bankName,
            bankKode: foundBank.bankKode,
            applicantName: foundApplicant.applicantName,
            status: foundApplicant.status,
            statusLabel: foundApplicant.statusLabel,
          };
        } else {
          // Fallback if ID is set but not found in branch tree
          selectedPengajuanNode = {
            hasSelected: true,
            pengajuanId: selectedPengajuanId,
            bankName: "Bank Terpilih",
            bankKode: null,
            applicantName: journey.transaksi.customerName,
            status: "SP3K",
            statusLabel: "Disetujui (SP3K)",
          };
        }
      }
    } else {
      selectedPengajuanNode = {
        hasSelected: false,
        pengajuanId: null,
        bankName: null,
        bankKode: null,
        applicantName: null,
        status: null,
        statusLabel: "Belum Ditentukan (Menunggu keputusan bank)",
      };
    }
  }

  // 6. Akad & AJB Node
  const akadMilestone = journey.milestones.akad;
  let akadStatus: FlowNodeStatus = "NOT_STARTED";
  if (akadMilestone.state === "TERLAKSANA") {
    akadStatus = "COMPLETED";
  } else if (akadMilestone.state === "DIJADWALKAN" || akadMilestone.state === "TERLEWAT") {
    akadStatus = "IN_PROGRESS";
  }

  const akadNode: JourneyTreeMap["akadNode"] = {
    status: akadStatus,
    displayTitle: akadMilestone.displayTitle,
    badgeText: akadMilestone.badgeText,
    badgeVariant: akadMilestone.badgeVariant,
    actualDate: akadMilestone.actualDate,
    actualFormatted: akadMilestone.actualFormatted,
    rencanaDate: akadMilestone.rencanaDate,
    rencanaFormatted: akadMilestone.rencanaFormatted,
    namaNotaris: (akadMilestone.details?.namaNotaris as string) || null,
    jenisAkad: (akadMilestone.details?.jenisAkad as string) || null,
  };

  // 7. BAST Node
  const bastMilestone = journey.milestones.bast;
  let bastStatus: FlowNodeStatus = "NOT_STARTED";
  if (bastMilestone.state === "TERLAKSANA") {
    bastStatus = "COMPLETED";
  } else if (bastMilestone.state === "DIJADWALKAN" || bastMilestone.state === "TERLEWAT") {
    bastStatus = "IN_PROGRESS";
  }

  const bastNode: JourneyTreeMap["bastNode"] = {
    status: bastStatus,
    displayTitle: bastMilestone.displayTitle,
    badgeText: bastMilestone.badgeText,
    badgeVariant: bastMilestone.badgeVariant,
    actualDate: bastMilestone.actualDate,
    actualFormatted: bastMilestone.actualFormatted,
    rencanaDate: bastMilestone.rencanaDate,
    rencanaFormatted: bastMilestone.rencanaFormatted,
    unitBlok: journey.transaksi.unitBlok,
  };

  const sprNodes = (journey.sprList || []).map((s) => ({
    id: s.id,
    nomorSpr: s.nomorSpr,
    status: s.status,
    tanggalTerbit: s.tanggalTerbit,
    tanggalTerbitFormatted: formatDateOnly(s.tanggalTerbit),
    namaPemohon: s.namaPemohon,
    blok: s.blok,
    createdByName: s.createdByName,
  }));

  const unitChangeNodes = (journey.unitChanges || []).map((u) => ({
    id: u.id,
    jenis: u.jenis,
    swapRef: u.swapRef,
    unitLamaBlok: u.unitLamaBlok,
    unitBaruBlok: u.unitBaruBlok,
    alasan: u.alasan,
    tanggal: u.createdAt,
    tanggalFormatted: formatDateOnly(u.createdAt),
    actorNama: u.actorName,
  }));

  return {
    isKpr,
    isCancelled,
    cancellationInfo,
    itjNode,
    pemberkasanNode,
    paymentNode,
    applicantPeriods,
    bankBranches,
    sprNodes,
    unitChangeNodes,
    selectedPengajuanNode,
    akadNode,
    bastNode,
  };
}

