// tests/unit/flow-tree-transformer.test.ts

import { describe, it, expect } from "vitest";
import {
  buildJourneyTreeMap,
  buildBankMilestoneSteps,
} from "@/lib/journey/flow-tree-transformer";
import { TransactionJourneyData } from "@/lib/journey/types";

describe("Journey Tree Map Transformer Unit Tests", () => {
  // Helper to create a base mock TransactionJourneyData
  const createBaseJourney = (overrides: Partial<TransactionJourneyData> = {}): TransactionJourneyData => {
    return {
      lead: {
        id: 1,
        nama: "Andi Saputra",
        noHp: "081234567890",
        sumber: "INSTAGRAM",
        minatTipe: "Tipe 36",
        assignedMarketing: "Marketing User",
        createdAt: "2026-10-01",
      },
      transaksi: {
        id: 100,
        itjId: 10,
        unitBlok: "A-01",
        unitTipe: "Tipe 36",
        customerName: "Andi Saputra",
        customerNik: "3515000000000001",
        metodeBayar: "KPR",
        hargaDeal: 500000000,
        tahapDetail: "PROSES_BANK",
        closingAt: "2026-10-15",
        picName: "PIC Admin",
        pengajuanKprTerpilihId: null,
      },
      milestones: {
        akad: {
          state: "DIJADWALKAN",
          rencanaDate: "2026-12-01",
          actualDate: null,
          rencanaFormatted: "1 Desember 2026",
          actualFormatted: null,
          displayTitle: "Akad / AJB — Dijadwalkan 1 Desember 2026",
          badgeText: "Dijadwalkan",
          badgeVariant: "info",
          details: { namaNotaris: "Notaris Budi S.H.", jenisAkad: "AJB" },
        },
        bast: {
          state: "BELUM_DIJADWALKAN",
          rencanaDate: null,
          actualDate: null,
          rencanaFormatted: null,
          actualFormatted: null,
          displayTitle: "Serah Terima (BAST) — Belum dijadwalkan",
          badgeText: "Belum Dijadwalkan",
          badgeVariant: "neutral",
        },
      },
      events: [],
      stats: {
        totalEvents: 5,
        leadEventsCount: 2,
        transaksiEventsCount: 3,
        bankSubmissionsCount: 1,
        paymentsCount: 1,
      },
      macroStages: [
        {
          key: "LEAD_FOLLOWUP",
          label: "Lead & Follow Up",
          description: "Follow up",
          status: "COMPLETED",
          statusLabel: "Selesai",
          isActive: false,
          startDate: "2026-10-01",
          endDate: "2026-10-15",
          startDateFormatted: "1 Oktober 2026",
          endDateFormatted: "15 Oktober 2026",
          durationDays: 14,
          durationLabel: "14 hari",
          summaryText: "Closing ITJ",
          events: [],
        },
        {
          key: "PEMBERKASAN",
          label: "Pemberkasan",
          description: "Dokumen",
          status: "COMPLETED",
          statusLabel: "Selesai",
          isActive: false,
          startDate: "2026-10-15",
          endDate: "2026-10-20",
          startDateFormatted: "15 Oktober 2026",
          endDateFormatted: "20 Oktober 2026",
          durationDays: 5,
          durationLabel: "5 hari",
          summaryText: "1 Pemohon terdaftar",
          events: [],
        },
        {
          key: "PROSES_BANK",
          label: "Proses Bank",
          description: "KPR",
          status: "IN_PROGRESS",
          statusLabel: "Sedang Berjalan",
          isActive: true,
          startDate: "2026-10-20",
          endDate: null,
          startDateFormatted: "20 Oktober 2026",
          endDateFormatted: null,
          durationDays: 10,
          durationLabel: "10 hari",
          summaryText: "1 Pengajuan Bank",
          bankBranches: [
            {
              pengajuanId: 101,
              nomorPengajuan: 1,
              bankId: 1,
              bankName: "Bank BTN",
              bankKode: "BTN",
              status: "OTS",
              statusLabel: "Survey OTS",
              statusVariant: "blue",
              applicantId: 1,
              applicantName: "Andi Saputra",
              applicantNik: "3515000000000001",
              isPrimaryApplicant: true,
              startDate: "2026-10-20",
              endDate: null,
              startDateFormatted: "20 Oktober 2026",
              endDateFormatted: null,
              durationDays: 10,
              durationLabel: "10 hari",
              riwayatPemohon: [],
              stepLogs: [
                {
                  id: 1,
                  statusSebelum: null,
                  statusSesudah: "DIAJUKAN",
                  catatan: "Pengajuan awal",
                  tanggal: "20 Okt 2026, 10:00",
                  actorNama: "Admin",
                },
                {
                  id: 2,
                  statusSebelum: "DIAJUKAN",
                  statusSesudah: "WAWANCARA",
                  catatan: "Wawancara konsumen",
                  tanggal: "22 Okt 2026, 14:00",
                  actorNama: "Admin",
                },
                {
                  id: 3,
                  statusSebelum: "WAWANCARA",
                  statusSesudah: "OTS",
                  catatan: "Survey on the spot lokasi",
                  tanggal: "25 Okt 2026, 11:00",
                  actorNama: "Admin",
                },
              ],
            },
          ],
          events: [],
        },
      ],
      durationSummary: {
        leadDays: 14,
        leadDaysLabel: "14 hari",
        totalTransactionDays: 15,
        totalTransactionDaysLabel: "15 hari",
        itjDate: "2026-10-15",
        itjDateFormatted: "15 Oktober 2026",
        currentTahapDetail: "PROSES_BANK",
        activeMacroStage: "PROSES_BANK",
        isCompleted: false,
        isCancelled: false,
      },
      ...overrides,
    };
  };

  // =========================================================================
  // Condition 1: 1 Bank, 1 Pemohon
  // =========================================================================
  it("Kondisi 1: KPR dengan 1 bank dan 1 pemohon tanpa pergantian", () => {
    const journey = createBaseJourney();
    const tree = buildJourneyTreeMap(journey);

    expect(tree.isKpr).toBe(true);
    expect(tree.isCancelled).toBe(false);
    expect(tree.itjNode.customerName).toBe("Andi Saputra");
    expect(tree.pemberkasanNode.status).toBe("COMPLETED");

    expect(tree.bankBranches.length).toBe(1);
    const btn = tree.bankBranches[0];
    expect(btn.bankName).toBe("Bank BTN");
    expect(btn.hasReplacement).toBe(false);
    expect(btn.applicantPaths.length).toBe(1);

    const andiPath = btn.applicantPaths[0];
    expect(andiPath.applicantName).toBe("Andi Saputra");
    expect(andiPath.isActiveOnBank).toBe(true);
    expect(andiPath.isPredecessor).toBe(false);
    expect(andiPath.status).toBe("OTS");

    // Milestones check
    expect(andiPath.milestones.length).toBe(4);
    expect(andiPath.milestones[0].status).toBe("COMPLETED"); // WAWANCARA
    expect(andiPath.milestones[1].status).toBe("IN_PROGRESS"); // OTS
    expect(andiPath.milestones[2].status).toBe("NOT_STARTED"); // VERIFIKASI
    expect(andiPath.milestones[3].status).toBe("NOT_STARTED"); // SP3K
  });

  // =========================================================================
  // Condition 2: 2 Bank, Pemohon yang sama
  // =========================================================================
  it("Kondisi 2: KPR dengan 2 bank dan pemohon yang sama (Split Bank)", () => {
    const journey = createBaseJourney();
    // Add Bank BRI
    const prosesBank = journey.macroStages.find((s) => s.key === "PROSES_BANK")!;
    prosesBank.bankBranches!.push({
      pengajuanId: 102,
      nomorPengajuan: 2,
      bankId: 2,
      bankName: "Bank BRI",
      bankKode: "BRI",
      status: "WAWANCARA",
      statusLabel: "Wawancara",
      statusVariant: "blue",
      applicantId: 1,
      applicantName: "Andi Saputra",
      applicantNik: "3515000000000001",
      isPrimaryApplicant: true,
      startDate: "2026-10-21",
      endDate: null,
      startDateFormatted: "21 Oktober 2026",
      endDateFormatted: null,
      durationDays: 9,
      durationLabel: "9 hari",
      riwayatPemohon: [],
      stepLogs: [
        {
          id: 4,
          statusSebelum: null,
          statusSesudah: "DIAJUKAN",
          catatan: null,
          tanggal: "21 Okt 2026, 09:00",
          actorNama: "Admin",
        },
        {
          id: 5,
          statusSebelum: "DIAJUKAN",
          statusSesudah: "WAWANCARA",
          catatan: "Wawancara BRI",
          tanggal: "23 Okt 2026, 10:00",
          actorNama: "Admin",
        },
      ],
    });

    const tree = buildJourneyTreeMap(journey);
    expect(tree.bankBranches.length).toBe(2);
    expect(tree.bankBranches[0].bankName).toBe("Bank BTN");
    expect(tree.bankBranches[1].bankName).toBe("Bank BRI");

    // Both banks have Andi as active applicant without replacement
    expect(tree.bankBranches[0].applicantPaths[0].applicantName).toBe("Andi Saputra");
    expect(tree.bankBranches[1].applicantPaths[0].applicantName).toBe("Andi Saputra");
    expect(tree.bankBranches[0].hasReplacement).toBe(false);
    expect(tree.bankBranches[1].hasReplacement).toBe(false);
  });

  // =========================================================================
  // Condition 3: 1 Bank dengan Pergantian Pemohon
  // =========================================================================
  it("Kondisi 3: KPR dengan 1 bank yang mengalami pergantian pemohon (Andi -> Budi)", () => {
    const journey = createBaseJourney();
    const prosesBank = journey.macroStages.find((s) => s.key === "PROSES_BANK")!;

    // BTN has old submission (Andi, rejected) and new submission (Budi, SP3K)
    prosesBank.bankBranches = [
      {
        pengajuanId: 101,
        nomorPengajuan: 1,
        bankId: 1,
        bankName: "Bank BTN",
        bankKode: "BTN",
        status: "DITOLAK",
        statusLabel: "Ditolak",
        statusVariant: "rose",
        applicantId: 1,
        applicantName: "Andi Saputra",
        applicantNik: "3515000000000001",
        isPrimaryApplicant: true,
        startDate: "2026-10-20",
        endDate: "2026-10-26",
        startDateFormatted: "20 Oktober 2026",
        endDateFormatted: "26 Oktober 2026",
        durationDays: 6,
        durationLabel: "6 hari",
        riwayatPemohon: [
          {
            id: 1,
            tanggal: "2026-10-27",
            alasan: "DSR tinggi, digantikan pasangan",
            pemohonLamaNama: "Andi Saputra",
            pemohonBaruNama: "Budi Santoso",
            actorNama: "Admin",
          },
        ],
        stepLogs: [
          {
            id: 1,
            statusSebelum: null,
            statusSesudah: "DIAJUKAN",
            catatan: null,
            tanggal: "20 Okt 2026, 10:00",
            actorNama: "Admin",
          },
          {
            id: 2,
            statusSebelum: "DIAJUKAN",
            statusSesudah: "DITOLAK",
            catatan: "DSR tidak mencukupi",
            tanggal: "26 Okt 2026, 16:00",
            actorNama: "Admin",
          },
        ],
      },
      {
        pengajuanId: 103,
        nomorPengajuan: 2,
        bankId: 1,
        bankName: "Bank BTN",
        bankKode: "BTN",
        status: "SP3K",
        statusLabel: "Disetujui (SP3K)",
        statusVariant: "emerald",
        applicantId: 2,
        applicantName: "Budi Santoso",
        applicantNik: "3515000000000002",
        isPrimaryApplicant: false,
        startDate: "2026-10-27",
        endDate: "2026-11-05",
        startDateFormatted: "27 Oktober 2026",
        endDateFormatted: "5 November 2026",
        durationDays: 9,
        durationLabel: "9 hari",
        riwayatPemohon: [],
        stepLogs: [
          {
            id: 3,
            statusSebelum: null,
            statusSesudah: "DIAJUKAN",
            catatan: "Pengajuan pemohon baru",
            tanggal: "27 Okt 2026, 11:00",
            actorNama: "Admin",
          },
          {
            id: 4,
            statusSebelum: "DIAJUKAN",
            statusSesudah: "SP3K",
            catatan: "SP3K terbit",
            tanggal: "5 Nov 2026, 15:00",
            actorNama: "Admin",
          },
        ],
      },
    ];

    const tree = buildJourneyTreeMap(journey);
    expect(tree.bankBranches.length).toBe(1);
    const btn = tree.bankBranches[0];
    expect(btn.hasReplacement).toBe(true);
    expect(btn.applicantPaths.length).toBe(2);

    // Path 1: Andi (predecessor, rejected)
    const andiPath = btn.applicantPaths[0];
    expect(andiPath.applicantName).toBe("Andi Saputra");
    expect(andiPath.isPredecessor).toBe(true);
    expect(andiPath.isActiveOnBank).toBe(false);
    expect(andiPath.status).toBe("DITOLAK");
    expect(andiPath.replacementInfo).not.toBeNull();
    expect(andiPath.replacementInfo?.alasan).toContain("DSR tinggi");
    expect(andiPath.replacementInfo?.pemohonBaruNama).toBe("Budi Santoso");

    // Path 2: Budi (successor, active, approved SP3K)
    const budiPath = btn.applicantPaths[1];
    expect(budiPath.applicantName).toBe("Budi Santoso");
    expect(budiPath.isPredecessor).toBe(false);
    expect(budiPath.isActiveOnBank).toBe(true);
    expect(budiPath.status).toBe("SP3K");
    expect(budiPath.milestones[3].status).toBe("COMPLETED"); // SP3K completed
  });

  // =========================================================================
  // Condition 4: 2 Bank, hanya 1 bank mengalami pergantian pemohon
  // =========================================================================
  it("Kondisi 4: 2 Bank, hanya Bank BTN berganti pemohon, Bank BRI tetap dengan pemohon awal", () => {
    const journey = createBaseJourney();
    const prosesBank = journey.macroStages.find((s) => s.key === "PROSES_BANK")!;

    prosesBank.bankBranches = [
      // Bank BTN - 2 submissions (Andi replaced by Budi)
      {
        pengajuanId: 101,
        nomorPengajuan: 1,
        bankId: 1,
        bankName: "Bank BTN",
        bankKode: "BTN",
        status: "DITOLAK",
        statusLabel: "Ditolak",
        statusVariant: "rose",
        applicantId: 1,
        applicantName: "Andi Saputra",
        applicantNik: "3515000000000001",
        isPrimaryApplicant: true,
        startDate: "2026-10-20",
        endDate: "2026-10-26",
        startDateFormatted: "20 Oktober 2026",
        endDateFormatted: "26 Oktober 2026",
        durationDays: 6,
        durationLabel: "6 hari",
        riwayatPemohon: [
          {
            id: 1,
            tanggal: "2026-10-27",
            alasan: "DSR",
            pemohonLamaNama: "Andi Saputra",
            pemohonBaruNama: "Budi Santoso",
            actorNama: "Admin",
          },
        ],
        stepLogs: [],
      },
      {
        pengajuanId: 103,
        nomorPengajuan: 2,
        bankId: 1,
        bankName: "Bank BTN",
        bankKode: "BTN",
        status: "SP3K",
        statusLabel: "Disetujui (SP3K)",
        statusVariant: "emerald",
        applicantId: 2,
        applicantName: "Budi Santoso",
        applicantNik: "3515000000000002",
        isPrimaryApplicant: false,
        startDate: "2026-10-27",
        endDate: null,
        startDateFormatted: "27 Oktober 2026",
        endDateFormatted: null,
        durationDays: 8,
        durationLabel: "8 hari",
        riwayatPemohon: [],
        stepLogs: [],
      },
      // Bank BRI - Single submission (Andi still active in OTS)
      {
        pengajuanId: 102,
        nomorPengajuan: 1,
        bankId: 2,
        bankName: "Bank BRI",
        bankKode: "BRI",
        status: "OTS",
        statusLabel: "Survey OTS",
        statusVariant: "blue",
        applicantId: 1,
        applicantName: "Andi Saputra",
        applicantNik: "3515000000000001",
        isPrimaryApplicant: true,
        startDate: "2026-10-20",
        endDate: null,
        startDateFormatted: "20 Oktober 2026",
        endDateFormatted: null,
        durationDays: 12,
        durationLabel: "12 hari",
        riwayatPemohon: [],
        stepLogs: [],
      },
    ];

    const tree = buildJourneyTreeMap(journey);
    expect(tree.bankBranches.length).toBe(2);

    // Bank BTN has 2 applicant paths
    const btn = tree.bankBranches.find((b) => b.bankKode === "BTN")!;
    expect(btn.hasReplacement).toBe(true);
    expect(btn.applicantPaths.length).toBe(2);
    expect(btn.applicantPaths[0].applicantName).toBe("Andi Saputra");
    expect(btn.applicantPaths[0].isPredecessor).toBe(true);
    expect(btn.applicantPaths[1].applicantName).toBe("Budi Santoso");
    expect(btn.applicantPaths[1].isActiveOnBank).toBe(true);

    // Bank BRI has 1 applicant path (Andi, unaffected!)
    const bri = tree.bankBranches.find((b) => b.bankKode === "BRI")!;
    expect(bri.hasReplacement).toBe(false);
    expect(bri.applicantPaths.length).toBe(1);
    expect(bri.applicantPaths[0].applicantName).toBe("Andi Saputra");
    expect(bri.applicantPaths[0].isActiveOnBank).toBe(true);
    expect(bri.applicantPaths[0].isPredecessor).toBe(false);
  });

  // =========================================================================
  // Condition 8 & 9: Pengajuan KPR Terpilih (Selected vs Pending)
  // =========================================================================
  it("Kondisi 8: Menghubungkan pengajuan terpilih ke Akad & AJB ketika pengajuan_kpr_terpilih_id diset", () => {
    const journey = createBaseJourney();
    journey.transaksi.pengajuanKprTerpilihId = 101; // Bank BTN selected
    const tree = buildJourneyTreeMap(journey);

    expect(tree.selectedPengajuanNode.hasSelected).toBe(true);
    expect(tree.selectedPengajuanNode.pengajuanId).toBe(101);
    expect(tree.selectedPengajuanNode.bankName).toBe("Bank BTN");
    expect(tree.selectedPengajuanNode.applicantName).toBe("Andi Saputra");

    // The branch applicant is flagged as selected
    expect(tree.bankBranches[0].applicantPaths[0].isSelectedForAkad).toBe(true);
  });

  it("Kondisi 9: Belum ada pengajuan terpilih tidak mengarang jalur pemenang", () => {
    const journey = createBaseJourney();
    journey.transaksi.pengajuanKprTerpilihId = null;
    const tree = buildJourneyTreeMap(journey);

    expect(tree.selectedPengajuanNode.hasSelected).toBe(false);
    expect(tree.selectedPengajuanNode.pengajuanId).toBeNull();
    expect(tree.selectedPengajuanNode.statusLabel).toContain("Belum Ditentukan");
    expect(tree.bankBranches[0].applicantPaths[0].isSelectedForAkad).toBe(false);
  });

  // =========================================================================
  // Condition 11: Akad Aktual vs BAST Rencana
  // =========================================================================
  it("Kondisi 11: Akad sudah aktual terlaksana tetapi BAST masih rencana", () => {
    const journey = createBaseJourney();
    journey.milestones.akad = {
      state: "TERLAKSANA",
      actualDate: "2026-11-10",
      actualFormatted: "10 November 2026",
      rencanaDate: "2026-11-05",
      rencanaFormatted: "5 November 2026",
      displayTitle: "Akad / AJB — Terlaksana 10 November 2026",
      badgeText: "Terlaksana",
      badgeVariant: "success",
      details: { namaNotaris: "Notaris Hendra", jenisAkad: "AJB" },
    };
    journey.milestones.bast = {
      state: "DIJADWALKAN",
      actualDate: null,
      actualFormatted: null,
      rencanaDate: "2026-12-15",
      rencanaFormatted: "15 Desember 2026",
      displayTitle: "Serah Terima (BAST) — Dijadwalkan 15 Desember 2026",
      badgeText: "Dijadwalkan",
      badgeVariant: "info",
    };

    const tree = buildJourneyTreeMap(journey);
    expect(tree.akadNode.status).toBe("COMPLETED");
    expect(tree.akadNode.actualFormatted).toBe("10 November 2026");

    expect(tree.bastNode.status).toBe("IN_PROGRESS");
    expect(tree.bastNode.actualFormatted).toBeNull();
    expect(tree.bastNode.rencanaFormatted).toBe("15 Desember 2026");
  });

  // =========================================================================
  // Condition 12: Transaksi CASH tidak menampilkan percabangan KPR
  // =========================================================================
  it("Kondisi 12: Transaksi CASH murni tidak menampilkan cabang KPR", () => {
    const journey = createBaseJourney();
    journey.transaksi.metodeBayar = "CASH_KERAS";
    journey.macroStages = journey.macroStages.filter((s) => s.key !== "PROSES_BANK");
    journey.macroStages.push({
      key: "PEMBAYARAN",
      label: "Pembayaran",
      description: "Pelunasan",
      status: "IN_PROGRESS",
      statusLabel: "Sedang Berjalan",
      isActive: true,
      startDate: "2026-10-15",
      endDate: null,
      startDateFormatted: "15 Oktober 2026",
      endDateFormatted: null,
      durationDays: 10,
      durationLabel: "10 hari",
      summaryText: "Terbayar Rp 100.000.000",
      events: [],
    });

    const tree = buildJourneyTreeMap(journey);
    expect(tree.isKpr).toBe(false);
    expect(tree.bankBranches.length).toBe(0);
    expect(tree.applicantPeriods.length).toBe(0);
    expect(tree.paymentNode).not.toBeNull();
    expect(tree.paymentNode?.title).toBe("Pembayaran & Pelunasan Unit");
  });

  // =========================================================================
  // Condition 13: applicantPeriods pada KPR Split Bank (1 Pemohon, 2 Bank)
  // =========================================================================
  it("Kondisi 13: applicantPeriods mengelompokkan 2 bank di bawah pemohon yang sama", () => {
    const journey = createBaseJourney();
    const prosesBank = journey.macroStages.find((s) => s.key === "PROSES_BANK")!;
    prosesBank.bankBranches!.push({
      pengajuanId: 102,
      nomorPengajuan: 2,
      bankId: 2,
      bankName: "Bank BNI",
      bankKode: "BNI",
      status: "WAWANCARA",
      statusLabel: "Wawancara",
      statusVariant: "blue",
      applicantId: 1,
      applicantName: "Andi Saputra",
      applicantNik: "3515000000000001",
      isPrimaryApplicant: true,
      startDate: "2026-10-21",
      endDate: null,
      startDateFormatted: "21 Oktober 2026",
      endDateFormatted: null,
      durationDays: 9,
      durationLabel: "9 hari",
      riwayatPemohon: [],
      stepLogs: [],
    });

    const tree = buildJourneyTreeMap(journey);
    expect(tree.applicantPeriods.length).toBe(1);
    const andiPeriod = tree.applicantPeriods[0];
    expect(andiPeriod.applicantName).toBe("Andi Saputra");
    expect(andiPeriod.isActive).toBe(true);
    expect(andiPeriod.isPredecessor).toBe(false);
    expect(andiPeriod.bankSubmissions.length).toBe(2);
    expect(andiPeriod.bankSubmissions[0].bankName).toBe("Bank BTN");
    expect(andiPeriod.bankSubmissions[1].bankName).toBe("Bank BNI");
  });

  // =========================================================================
  // Condition 14: applicantPeriods pada KPR dengan pergantian pemohon (Andi -> Budi)
  // =========================================================================
  it("Kondisi 14: applicantPeriods memetakan periode pemohon sebelumnya dan pemohon baru dengan jembatan penggantian", () => {
    const journey = createBaseJourney();
    const prosesBank = journey.macroStages.find((s) => s.key === "PROSES_BANK")!;

    prosesBank.bankBranches = [
      {
        pengajuanId: 101,
        nomorPengajuan: 1,
        bankId: 1,
        bankName: "Bank BTN",
        bankKode: "BTN",
        status: "DITOLAK",
        statusLabel: "Ditolak",
        statusVariant: "rose",
        applicantId: 1,
        applicantName: "Andi Saputra",
        applicantNik: "3515000000000001",
        isPrimaryApplicant: false,
        startDate: "2026-10-20",
        endDate: "2026-10-26",
        startDateFormatted: "20 Oktober 2026",
        endDateFormatted: "26 Oktober 2026",
        durationDays: 6,
        durationLabel: "6 hari",
        riwayatPemohon: [
          {
            id: 1,
            tanggal: "2026-10-27",
            alasan: "DSR tinggi, digantikan pemohon baru",
            pemohonLamaNama: "Andi Saputra",
            pemohonBaruNama: "Budi Santoso",
            actorNama: "Admin",
          },
        ],
        stepLogs: [],
      },
      {
        pengajuanId: 102,
        nomorPengajuan: 2,
        bankId: 2,
        bankName: "Bank BNI",
        bankKode: "BNI",
        status: "DITOLAK",
        statusLabel: "Ditolak",
        statusVariant: "rose",
        applicantId: 1,
        applicantName: "Andi Saputra",
        applicantNik: "3515000000000001",
        isPrimaryApplicant: false,
        startDate: "2026-10-21",
        endDate: "2026-10-26",
        startDateFormatted: "21 Oktober 2026",
        endDateFormatted: "26 Oktober 2026",
        durationDays: 5,
        durationLabel: "5 hari",
        riwayatPemohon: [],
        stepLogs: [],
      },
      {
        pengajuanId: 103,
        nomorPengajuan: 3,
        bankId: 1,
        bankName: "Bank BTN",
        bankKode: "BTN",
        status: "SP3K",
        statusLabel: "Disetujui (SP3K)",
        statusVariant: "emerald",
        applicantId: 2,
        applicantName: "Budi Santoso",
        applicantNik: "3515000000000002",
        isPrimaryApplicant: true,
        startDate: "2026-10-27",
        endDate: "2026-11-05",
        startDateFormatted: "27 Oktober 2026",
        endDateFormatted: "5 November 2026",
        durationDays: 9,
        durationLabel: "9 hari",
        riwayatPemohon: [],
        stepLogs: [],
      },
    ];

    journey.transaksi.pengajuanKprTerpilihId = 103;

    const tree = buildJourneyTreeMap(journey);
    expect(tree.applicantPeriods.length).toBe(2);

    // Periode 1: Andi
    const andiPeriod = tree.applicantPeriods[0];
    expect(andiPeriod.applicantName).toBe("Andi Saputra");
    expect(andiPeriod.isPredecessor).toBe(true);
    expect(andiPeriod.isActive).toBe(false);
    expect(andiPeriod.bankSubmissions.length).toBe(2);
    expect(andiPeriod.replacementInfo).not.toBeNull();
    expect(andiPeriod.replacementInfo?.pemohonLamaNama).toBe("Andi Saputra");
    expect(andiPeriod.replacementInfo?.pemohonBaruNama).toBe("Budi Santoso");

    // Periode 2: Budi
    const budiPeriod = tree.applicantPeriods[1];
    expect(budiPeriod.applicantName).toBe("Budi Santoso");
    expect(budiPeriod.isPredecessor).toBe(false);
    expect(budiPeriod.isActive).toBe(true);
    expect(budiPeriod.hasSelectedSubmission).toBe(true);
    expect(budiPeriod.bankSubmissions.length).toBe(1);
    expect(budiPeriod.bankSubmissions[0].status).toBe("SP3K");

    // Merging Node
    expect(tree.selectedPengajuanNode.hasSelected).toBe(true);
    expect(tree.selectedPengajuanNode.pengajuanId).toBe(103);
    expect(tree.selectedPengajuanNode.bankName).toBe("Bank BTN");
    expect(tree.selectedPengajuanNode.applicantName).toBe("Budi Santoso");
  });
});

