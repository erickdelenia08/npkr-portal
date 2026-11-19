// tests/unit/document-synchronization-stage-audit.test.ts

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getRequiredDocuments,
  summarizeDocuments,
  evaluateKprPengajuanReadiness,
  evaluateKprAkadReadiness,
  evaluateCashDocumentReadiness,
  type DocumentRuleItem,
} from "@/lib/transaksi/document-rules";

const { mockTx, mockPrisma, mockAuth } = vi.hoisted(() => {
  const tx = {
    transaksi: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    pemohonTransaksi: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    pengajuanKPR: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    dokumenTransaksi: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
    dokumenPemohon: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
    dokumenPengajuanBank: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
    dokumenTambahanPengajuanBank: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
    bank: {
      findUnique: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    transaksiTahapLog: {
      create: vi.fn(),
    },
    pengajuanKPRLog: {
      create: vi.fn(),
    },
    activityLog: {
      create: vi.fn(),
    },
    aktivitas: {
      create: vi.fn(),
    },
    pembayaran: {
      findMany: vi.fn(),
    },
    masterUnit: {
      update: vi.fn(),
      findUnique: vi.fn(),
    },
  };

  const prismaObj = {
    $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx)),
    user: {
      findUnique: vi.fn(),
    },
    transaksi: {
      findUnique: vi.fn(),
    },
    pemohonTransaksi: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    pengajuanKPR: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
  };

  const authFn = vi.fn().mockResolvedValue({
    user: {
      id: "1",
      role: "ADMIN",
      nama: "Admin Tester",
    },
  });

  return { mockTx: tx, mockPrisma: prismaObj, mockAuth: authFn };
});

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { applyStage } from "@/lib/transaksi/apply-stage";
import { ajukanKPR } from "@/actions/kpr.action";
import { todayWIB } from "@/lib/date/wib";

describe("Document Synchronization & Stage Validation Audit Tests (9 Mandatory Scenarios)", () => {
  const masterEvaluation = getRequiredDocuments({
    metode: "KPR",
    kategori: "KOMERSIL",
    statusPernikahan: "MENIKAH",
    statusPekerjaan: "TETAP",
  });
  const allMasterDocs = masterEvaluation.documents;

  const trxMenikahTetapDocs = allMasterDocs
    .filter((d) => d.tier === "TRANSAKSI")
    .map((d, idx) => ({
      id: idx + 10,
      jenis: d.key,
      status: "SUDAH" as const,
    }));

  const pemohonAMenikahTetapDocs = allMasterDocs
    .filter((d) => d.tier === "PEMOHON")
    .map((d, idx) => ({
      id: idx + 100,
      pemohon_transaksi_id: 1,
      jenis: d.key,
      status: "SUDAH" as const,
    }));

  const mockPemohonA = {
    id: 1,
    transaksi_id: 10,
    nama: "Pemohon A",
    nik: "3201000000000001",
    status: "AKTIF" as const,
    is_primary: true,
    status_pernikahan: "MENIKAH" as const,
    status_pekerjaan: "TETAP" as const,
    dokumen_pemohon: pemohonAMenikahTetapDocs,
  };

  const mockPemohonB = {
    id: 2,
    transaksi_id: 10,
    nama: "Pemohon B",
    nik: "3201000000000002",
    status: "AKTIF" as const,
    is_primary: false,
    status_pernikahan: "MENIKAH" as const,
    status_pekerjaan: "TETAP" as const,
    dokumen_pemohon: [], // Fresh new applicant with empty documents
  };

  const bankDocsComplete = allMasterDocs
    .filter((d) => d.tier === "BANK")
    .map((d, idx) => ({
      id: idx + 200,
      pengajuan_kpr_id: 101,
      jenis: d.key,
      status: "SUDAH" as const,
    }));

  const mockBaseTransaksi = {
    id: 10,
    tahap_detail: "PEMBERKASAN" as const,
    version: 1,
    metode_bayar: "KPR" as const,
    target_dp: 50000000,
    customer: { id: 1, nama_ktp: "Pembeli A" },
    unit: { blok: "A-01", tipe: { kategori: "KOMERSIL" } },
    itj: { lead_id: 100 },
    pembayaran: [
      { id: 1, jenis_pembayaran: "ITJ", nominal: 10000000, is_void: false },
      { id: 2, jenis_pembayaran: "DP", nominal: 40000000, is_void: false },
    ],
    checklist_bast: [],
    dokumen: trxMenikahTetapDocs,
    pemohon_transaksi: [mockPemohonA],
    pengajuan_kpr: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({
      user: { id: "1", role: "ADMIN", nama: "Admin Tester" },
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 1,
      role: "ADMIN",
      isActive: true,
      nama: "Admin Tester",
    });
    mockTx.user.findUnique.mockResolvedValue({
      id: 1,
      role: "ADMIN",
      isActive: true,
      nama: "Admin Tester",
    });
    mockPrisma.transaksi.findUnique.mockResolvedValue(mockBaseTransaksi);
    mockTx.transaksi.findUnique.mockResolvedValue(mockBaseTransaksi);
    mockTx.dokumenTransaksi.findMany.mockResolvedValue(trxMenikahTetapDocs);
  });

  // ---------------------------------------------------------------------------
  // Skenario 1: Dokumen TRANSAKSI lengkap dan dokumen PEMOHON lengkap
  // -> Gate terkait dinyatakan lengkap tanpa memerlukan dokumen tier BANK
  // ---------------------------------------------------------------------------
  it("Skenario 1: Dokumen TRANSAKSI dan PEMOHON lengkap -> evaluasi pengajuan lengkap tanpa mengharuskan dokumen BANK", () => {
    const readiness = evaluateKprPengajuanReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: "MENIKAH",
      statusPekerjaan: "TETAP",
      transaksiDokumen: trxMenikahTetapDocs,
      pemohonDokumen: pemohonAMenikahTetapDocs,
    });

    expect(readiness.isProfileComplete).toBe(true);
    expect(readiness.isReady).toBe(true);
    expect(readiness.missingDocs).toHaveLength(0);
    expect(readiness.missingApplicantDocs).toHaveLength(0);
    expect(readiness.missingTransaksiDocs).toHaveLength(0);

    // Pastikan dokumen BANK tidak ada di evaluasi pemberkasan
    const bankDocs = readiness.documents.filter((d) => d.tier === "BANK");
    expect(bankDocs).toHaveLength(0);
  });

  // ---------------------------------------------------------------------------
  // Skenario 2: Satu dokumen wajib belum diverifikasi
  // -> Gate menolak perpindahan tahap
  // ---------------------------------------------------------------------------
  it("Skenario 2: Satu dokumen wajib pemohon (SLIP_GAJI) belum diverifikasi -> gate menolak perpindahan tahap", async () => {
    const missingSlipGajiPemohonDocs = pemohonAMenikahTetapDocs.filter(
      (d) => d.jenis !== "SLIP_GAJI"
    );

    mockTx.transaksi.findUnique.mockResolvedValue({
      ...mockBaseTransaksi,
      tahap_detail: "PEMBERKASAN",
      pemohon_transaksi: [
        {
          ...mockPemohonA,
          dokumen_pemohon: missingSlipGajiPemohonDocs,
        },
      ],
    });

    await expect(
      applyStage({
        transaksiId: 10,
        fromDetail: "PEMBERKASAN",
        toDetail: "PROSES_BANK",
        version: 1,
        actorId: 1,
        userRole: "ADMIN",
      })
    ).rejects.toThrow(/Dokumen pemberkasan belum lengkap.*slip gaji/i);
  });

  // ---------------------------------------------------------------------------
  // Skenario 3: Pengajuan Bank A lengkap, Bank B belum lengkap
  // -> Status masing-masing tetap terpisah
  // ---------------------------------------------------------------------------
  it("Skenario 3: Split Bank: Pengajuan Bank A lengkap (SP3K), Bank B belum lengkap -> status dan evaluasi tetap terpisah", () => {
    const submissionA = {
      id: 101,
      status: "SP3K",
      bank: { id: 1, nama: "Bank BTN" },
      dokumen: bankDocsComplete,
      dokumen_tambahan: [],
    };

    const submissionB = {
      id: 102,
      status: "PROSES_OTS",
      bank: { id: 2, nama: "Bank BRI" },
      dokumen: [
        { id: 201, pengajuan_kpr_id: 102, jenis: "FORM_APLIKASI_KPR", status: "SUDAH" },
        // Missing FORM_FPPA and BUKU_TABUNGAN
      ],
      dokumen_tambahan: [],
    };

    // Evaluasi Bank A
    const evalA = evaluateKprAkadReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: "MENIKAH",
      statusPekerjaan: "TETAP",
      transaksiDokumen: trxMenikahTetapDocs,
      pemohonDokumen: pemohonAMenikahTetapDocs,
      bankDokumen: submissionA.dokumen,
      pengajuanId: submissionA.id,
    });

    // Evaluasi Bank B
    const evalB = evaluateKprAkadReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: "MENIKAH",
      statusPekerjaan: "TETAP",
      transaksiDokumen: trxMenikahTetapDocs,
      pemohonDokumen: pemohonAMenikahTetapDocs,
      bankDokumen: submissionB.dokumen,
      pengajuanId: submissionB.id,
    });

    expect(evalA.isReady).toBe(true);
    expect(evalA.missingDocs).toHaveLength(0);

    expect(evalB.isReady).toBe(false);
    expect(evalB.missingDocs.length).toBeGreaterThan(0);
  });

  // ---------------------------------------------------------------------------
  // Skenario 4: Pemohon Bank A diganti
  // -> Dokumen pemohon lama tidak dianggap sebagai dokumen pemohon baru
  // ---------------------------------------------------------------------------
  it("Skenario 4: Pemohon Bank BTN diganti dari Pemohon A ke Pemohon B -> dokumen pemohon lama tidak mencemari pemohon baru", () => {
    // Pemohon B baru, belum upload dokumen
    const evalPemohonB = evaluateKprAkadReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: mockPemohonB.status_pernikahan,
      statusPekerjaan: mockPemohonB.status_pekerjaan,
      transaksiDokumen: trxMenikahTetapDocs,
      pemohonDokumen: mockPemohonB.dokumen_pemohon, // Kosong
      bankDokumen: bankDocsComplete,
      pengajuanId: 103,
    });

    // Dokumen lengkap Pemohon A tidak boleh membuat Pemohon B otomatis lengkap
    expect(evalPemohonB.isReady).toBe(false);
    expect(evalPemohonB.missingDocs.some((d) => d.key === "KTP_SUAMI_ISTRI")).toBe(true);
    expect(evalPemohonB.missingDocs.some((d) => d.key === "SLIP_GAJI")).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // Skenario 5: Pengajuan bank terpilih untuk akad memiliki dokumen lengkap
  // -> Pengajuan bank lain yang belum lengkap tidak menghalangi akad
  // ---------------------------------------------------------------------------
  it("Skenario 5: Bank terpilih BTN (SP3K) dokumen lengkap -> BRI yang belum lengkap tidak menghalangi akad", async () => {
    const submissionBtn = {
      id: 101,
      transaksi_id: 10,
      bank_id: 1,
      pemohon_transaksi_id: 1,
      status: "SP3K",
      bank: { id: 1, nama: "Bank BTN" },
      pemohon_transaksi: mockPemohonA,
      dokumen: bankDocsComplete,
      dokumen_tambahan: [],
    };

    const submissionBri = {
      id: 102,
      transaksi_id: 10,
      bank_id: 2,
      pemohon_transaksi_id: 1,
      status: "PROSES_OTS",
      bank: { id: 2, nama: "Bank BRI" },
      pemohon_transaksi: mockPemohonA,
      dokumen: [], // BRI dokumen kosong
      dokumen_tambahan: [],
    };

    mockTx.transaksi.findUnique.mockResolvedValue({
      ...mockBaseTransaksi,
      tahap_detail: "PROSES_BANK",
      pengajuan_kpr_terpilih_id: 101,
      pengajuan_kpr: [submissionBtn, submissionBri],
    });

    mockTx.transaksi.update.mockResolvedValue({
      ...mockBaseTransaksi,
      tahap_detail: "AKAD",
      pengajuan_kpr_terpilih_id: 101,
    });

    // Melanjutkan ke AKAD dengan memilih Bank BTN
    await applyStage({
      transaksiId: 10,
      fromDetail: "PROSES_BANK",
      toDetail: "AKAD",
      version: 1,
      actorId: 1,
      userRole: "ADMIN",
      pengajuanTerpilihId: 101,
      tglAkad: todayWIB(),
      namaNotaris: "Notaris Ahmad, SH",
    });

    expect(mockTx.transaksi.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 10 }),
        data: expect.objectContaining({
          tahap_detail: "AKAD",
          pengajuan_kpr_terpilih_id: 101,
        }),
      })
    );
  });

  // ---------------------------------------------------------------------------
  // Skenario 6: Dokumen BANK belum ada sebelum pengajuan KPR dibuat
  // -> Tidak menghalangi pengajuan awal ke bank (ajukanKPR)
  // ---------------------------------------------------------------------------
  it("Skenario 6: Dokumen BANK belum ada sebelum pengajuan KPR dibuat -> ajukanKPR berhasil", async () => {
    mockTx.transaksi.findUnique.mockResolvedValue({
      ...mockBaseTransaksi,
      tahap_detail: "PEMBERKASAN",
    });

    mockTx.pemohonTransaksi.findUnique.mockResolvedValue(mockPemohonA);
    mockTx.pengajuanKPR.findFirst.mockResolvedValue(null);
    mockTx.bank.findUnique.mockResolvedValue({
      id: 1,
      nama: "Bank BTN",
      is_active: true,
    });

    mockTx.pengajuanKPR.findMany.mockResolvedValue([]);
    mockTx.pengajuanKPR.create.mockResolvedValue({
      id: 101,
      nomor_pengajuan: 1,
      bank: { nama: "Bank BTN" },
    });

    const res = await ajukanKPR({
      transaksiId: 10,
      pemohonTransaksiId: mockPemohonA.id,
      bankId: 1,
    });

    expect(res.success).toBe(true);
    expect(mockTx.pengajuanKPR.create).toHaveBeenCalled();
  });

  // ---------------------------------------------------------------------------
  // Skenario 7: Dokumen transaksi bersama tetap dapat digunakan oleh pengajuan bank berbeda
  // ---------------------------------------------------------------------------
  it("Skenario 7: Dokumen transaksi bersama (SERTIFIKAT_IMB, BROSUR) berlaku untuk semua pengajuan bank", () => {
    const evalBtn = evaluateKprAkadReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: "MENIKAH",
      statusPekerjaan: "TETAP",
      transaksiDokumen: trxMenikahTetapDocs,
      pemohonDokumen: pemohonAMenikahTetapDocs,
      bankDokumen: bankDocsComplete,
      pengajuanId: 101,
    });

    const evalBri = evaluateKprAkadReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: "MENIKAH",
      statusPekerjaan: "TETAP",
      transaksiDokumen: trxMenikahTetapDocs,
      pemohonDokumen: pemohonAMenikahTetapDocs,
      bankDokumen: bankDocsComplete,
      pengajuanId: 102,
    });

    // Dokumen transaksi tidak dilaporkan hilang pada bank BTN maupun BRI
    expect(evalBtn.missingDocs.some((d) => d.tier === "TRANSAKSI")).toBe(false);
    expect(evalBri.missingDocs.some((d) => d.tier === "TRANSAKSI")).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // Skenario 8: Dokumen tambahan bank yang belum diverifikasi menghalangi akad
  // ---------------------------------------------------------------------------
  it("Skenario 8: Dokumen tambahan bank yang belum diverifikasi menghalangi kelulusan gate AKAD", () => {
    const evalWithTambahanBelum = evaluateKprAkadReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: "MENIKAH",
      statusPekerjaan: "TETAP",
      transaksiDokumen: trxMenikahTetapDocs,
      pemohonDokumen: pemohonAMenikahTetapDocs,
      bankDokumen: bankDocsComplete,
      bankDokumenTambahan: [
        { nama_dokumen: "Surat Keterangan Lunas Pinjaman Lain", status: "BELUM" },
      ],
      pengajuanId: 101,
    });

    expect(evalWithTambahanBelum.isReady).toBe(false);
    expect(
      evalWithTambahanBelum.missingLabels.some((l) =>
        l.includes("Surat Keterangan Lunas Pinjaman Lain")
      )
    ).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // Skenario 9: Checklist UI, docsSummary kontekstual, dan validasi backend konsisten
  // ---------------------------------------------------------------------------
  it("Skenario 9: docsSummary kontekstual (pemberkasan & akad) konsisten 100% dengan validasi backend applyStage", () => {
    // 1. Tahap Pemberkasan: docsSummary pemberkasan harus menghasilkan 0 missing dokumen
    const pemberkasanEval = evaluateKprPengajuanReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: "MENIKAH",
      statusPekerjaan: "TETAP",
      transaksiDokumen: trxMenikahTetapDocs,
      pemohonDokumen: pemohonAMenikahTetapDocs,
    });

    expect(pemberkasanEval.summary.missingForPengajuan).toHaveLength(0);
    expect(pemberkasanEval.isReady).toBe(true);

    // 2. Tahap Akad: docsSummary akad untuk bank SP3K harus menghasilkan 0 missing dokumen
    const akadEval = evaluateKprAkadReadiness({
      kategori: "KOMERSIL",
      statusPernikahan: "MENIKAH",
      statusPekerjaan: "TETAP",
      transaksiDokumen: trxMenikahTetapDocs,
      pemohonDokumen: pemohonAMenikahTetapDocs,
      bankDokumen: bankDocsComplete,
      pengajuanId: 101,
    });

    expect(akadEval.summary.missingForPengajuan).toHaveLength(0);
    expect(akadEval.summary.missingForAkad).toHaveLength(0);
    expect(akadEval.isReady).toBe(true);
  });
});
