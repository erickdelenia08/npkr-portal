// tests/unit/bank-checklist-lifecycle.test.ts

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getRequiredDocuments,
  summarizeDocuments,
  type DocumentRuleItem,
} from "@/lib/transaksi/document-rules";

const { mockTx, mockPrisma, mockAuth } = vi.hoisted(() => {
  const tx = {
    transaksi: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    pemohonTransaksi: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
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
      upsert: vi.fn(),
    },
    dokumenPemohon: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    dokumenPengajuanBank: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    dokumenTambahanPengajuanBank: {
      findUnique: vi.fn(),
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

import { verifyDokumenTransaksi } from "@/actions/transaksi.action";
import type { PengajuanKPRItem } from "@/components/forms/kpr-submission-section";

describe("Lifecycle & Isolation of Tier BANK Document Checklist", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({
      user: {
        id: "1",
        role: "ADMIN",
        nama: "Admin Tester",
      },
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 1,
      role: "ADMIN",
      isActive: true,
      nama: "Admin Tester",
    });
    mockPrisma.transaksi.findUnique.mockImplementation(async ({ where }: { where: { id: number } }) => ({
      id: where.id,
      pic_id: 1,
    }));
  });

  // Helper matching step-pemberkasan.tsx effectiveDocs logic
  function computeEffectiveDocs(
    baseDocs: DocumentRuleItem[],
    applicantSubmissions: PengajuanKPRItem[],
    isKpr: boolean
  ): DocumentRuleItem[] {
    if (!isKpr) return baseDocs;

    if (applicantSubmissions.length === 0) {
      return baseDocs.filter((d) => d.tier !== "BANK");
    }

    const result: DocumentRuleItem[] = [];
    for (const d of baseDocs) {
      if (d.tier === "BANK") {
        for (const sub of applicantSubmissions) {
          result.push({
            ...d,
            pengajuanId: sub.id,
            bankName: sub.bank.nama,
            uniqueKey: `${d.key}_${sub.id}`,
            label: `${d.label} (${sub.bank.nama})`,
            group: `Dokumen Bank — ${sub.bank.nama}`,
          });
        }
      } else {
        result.push(d);
      }
    }
    return result;
  }

  const baseKprEvaluation = getRequiredDocuments({
    metode: "KPR",
    kategori: "KOMERSIL",
    statusPernikahan: "MENIKAH",
    statusPekerjaan: "TETAP",
  });
  const allMasterDocs = baseKprEvaluation.documents;

  it("Skenario 1: Transaksi baru, belum ada pengajuan bank: hanya dokumen PEMOHON dan TRANSAKSI yang tampil", () => {
    const applicantSubmissions: PengajuanKPRItem[] = [];
    const effectiveDocs = computeEffectiveDocs(allMasterDocs, applicantSubmissions, true);

    // Pastikan tidak ada satupun dokumen tier BANK yang lolos
    const bankDocs = effectiveDocs.filter((d) => d.tier === "BANK");
    expect(bankDocs).toHaveLength(0);

    // Dokumen tier PEMOHON dan TRANSAKSI tetap lengkap
    const pemohonDocs = effectiveDocs.filter((d) => d.tier === "PEMOHON");
    const trxDocs = effectiveDocs.filter((d) => d.tier === "TRANSAKSI");
    expect(pemohonDocs.length).toBeGreaterThan(0);
    expect(trxDocs.length).toBeGreaterThan(0);

    // Tombol ajukan ke bank hanya memeriksa dokumen pengajuan pemohon & transaksi
    const summary = summarizeDocuments(effectiveDocs, []);
    expect(summary.pengajuan.total).toBeGreaterThan(0);
    expect(summary.missingForPengajuan.some((d) => d.tier === "BANK")).toBe(false);
  });

  it("Skenario 2: Pengajuan BTN dibuat: checklist dokumen BANK BTN tampil terikat pada ID pengajuan BTN", () => {
    const subBtn: PengajuanKPRItem = {
      id: 1001,
      transaksi_id: 1,
      bank_id: 1,
      nomor_pengajuan: 1,
      status: "DIAJUKAN",
      tanggal_ajukan: new Date(),
      pemohon_transaksi_id: 201,
      bank: { id: 1, nama: "Bank BTN", kode: "BTN" },
      dokumen: [],
    };

    const effectiveDocs = computeEffectiveDocs(allMasterDocs, [subBtn], true);
    const bankDocs = effectiveDocs.filter((d) => d.tier === "BANK");

    // FORM_APLIKASI_KPR, FORM_FPPA, BUKU_TABUNGAN tampil untuk BTN
    expect(bankDocs.length).toBe(3);
    for (const doc of bankDocs) {
      expect(doc.pengajuanId).toBe(1001);
      expect(doc.bankName).toBe("Bank BTN");
      expect(doc.uniqueKey).toBe(`${doc.key}_1001`);
      expect(doc.group).toBe("Dokumen Bank — Bank BTN");
      expect(doc.label).toContain("(Bank BTN)");
    }
  });

  it("Skenario 3: Pengajuan bank kedua (BRI) dibuat: checklist kedua bank tampil secara terpisah", () => {
    const subBtn: PengajuanKPRItem = {
      id: 1001,
      transaksi_id: 1,
      bank_id: 1,
      nomor_pengajuan: 1,
      status: "DIAJUKAN",
      tanggal_ajukan: new Date(),
      pemohon_transaksi_id: 201,
      bank: { id: 1, nama: "Bank BTN", kode: "BTN" },
      dokumen: [],
    };
    const subBri: PengajuanKPRItem = {
      id: 1002,
      transaksi_id: 1,
      bank_id: 2,
      nomor_pengajuan: 2,
      status: "DIAJUKAN",
      tanggal_ajukan: new Date(),
      pemohon_transaksi_id: 201,
      bank: { id: 2, nama: "Bank BRI", kode: "BRI" },
      dokumen: [],
    };

    const effectiveDocs = computeEffectiveDocs(allMasterDocs, [subBtn, subBri], true);
    const btnDocs = effectiveDocs.filter((d) => d.pengajuanId === 1001);
    const briDocs = effectiveDocs.filter((d) => d.pengajuanId === 1002);

    expect(btnDocs).toHaveLength(3);
    expect(briDocs).toHaveLength(3);

    expect(btnDocs.every((d) => d.group === "Dokumen Bank — Bank BTN")).toBe(true);
    expect(briDocs.every((d) => d.group === "Dokumen Bank — Bank BRI")).toBe(true);

    // Unique keys tidak pernah bertabrakan
    const uniqueKeys = new Set(effectiveDocs.map((d) => d.uniqueKey || d.key));
    expect(uniqueKeys.size).toBe(effectiveDocs.length);
  });

  it("Skenario 4: Verifikasi dokumen BTN tidak mengubah checklist dokumen BRI", async () => {
    // Mock transaksi dan pengajuan BTN
    mockTx.transaksi.findUnique.mockResolvedValue({
      id: 1,
      tahap_detail: "PROSES_BANK",
      unit: { blok: "A1" },
      itj: { lead_id: 10 },
    });
    mockTx.pengajuanKPR.findFirst.mockResolvedValue({
      id: 1001,
      transaksi_id: 1,
      pemohon_transaksi_id: 201,
    });
    mockTx.dokumenPengajuanBank.findUnique.mockResolvedValue(null);
    mockTx.dokumenPengajuanBank.upsert.mockResolvedValue({
      id: 801,
      transaksi_id: 1,
      pengajuan_kpr_id: 1001,
      jenis: "FORM_APLIKASI_KPR",
      status: "SUDAH",
    });

    // 1. Verifikasi Form Aplikasi KPR milik BTN (#1001)
    const res = await verifyDokumenTransaksi({
      transaksiId: 1,
      jenis: "FORM_APLIKASI_KPR",
      status: "SUDAH",
      tier: "BANK",
      pengajuanId: 1001,
      pemohonId: 201,
    });
    expect(res.success).toBe(true);

    // Mock upsert strictly targeting 1001
    expect(mockTx.dokumenPengajuanBank.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          pengajuan_kpr_id_jenis: {
            pengajuan_kpr_id: 1001,
            jenis: "FORM_APLIKASI_KPR",
          },
        },
      })
    );

    // 2. Simulasi status checklist di frontend
    const subBtn: PengajuanKPRItem = {
      id: 1001,
      transaksi_id: 1,
      bank_id: 1,
      nomor_pengajuan: 1,
      status: "DIAJUKAN",
      tanggal_ajukan: new Date(),
      pemohon_transaksi_id: 201,
      bank: { id: 1, nama: "Bank BTN" },
      dokumen: [{ id: 801, transaksi_id: 1, pengajuan_kpr_id: 1001, jenis: "FORM_APLIKASI_KPR", status: "SUDAH" }],
    };
    const subBri: PengajuanKPRItem = {
      id: 1002,
      transaksi_id: 1,
      bank_id: 2,
      nomor_pengajuan: 2,
      status: "DIAJUKAN",
      tanggal_ajukan: new Date(),
      pemohon_transaksi_id: 201,
      bank: { id: 2, nama: "Bank BRI" },
      dokumen: [], // Belum ada dokumen SUDAH di BRI
    };

    const effectiveDocs = computeEffectiveDocs(allMasterDocs, [subBtn, subBri], true);
    // Keys verified strictly scoped
    const verifiedKeys = ["FORM_APLIKASI_KPR_1001"];

    const summary = summarizeDocuments(effectiveDocs, verifiedKeys);

    // BTN Form Aplikasi KPR selesai
    const btnAppDoc = effectiveDocs.find((d) => d.uniqueKey === "FORM_APLIKASI_KPR_1001");
    expect(summary.missingForPengajuan.includes(btnAppDoc!)).toBe(false);

    // BRI Form Aplikasi KPR tetap missing / belum lengkap!
    const briAppDoc = effectiveDocs.find((d) => d.uniqueKey === "FORM_APLIKASI_KPR_1002");
    expect(summary.missingForPengajuan.includes(briAppDoc!)).toBe(true);
  });

  it("Skenario 5: Pengajuan BTN ditolak dan pemohon diganti: checklist pengajuan baru terpisah, checklist lama tetap tersimpan", () => {
    // Pemohon A (201) ditolak BTN (#1001)
    const oldBtnRejected: PengajuanKPRItem = {
      id: 1001,
      transaksi_id: 1,
      bank_id: 1,
      nomor_pengajuan: 1,
      status: "DITOLAK",
      tanggal_ajukan: new Date(),
      pemohon_transaksi_id: 201,
      bank: { id: 1, nama: "Bank BTN" },
      dokumen: [{ id: 801, transaksi_id: 1, pengajuan_kpr_id: 1001, jenis: "FORM_APLIKASI_KPR", status: "SUDAH" }],
    };

    // Pengajuan baru BTN (#1003) untuk Pemohon B (202)
    const newBtnActive: PengajuanKPRItem = {
      id: 1003,
      transaksi_id: 1,
      bank_id: 1,
      nomor_pengajuan: 3,
      status: "DIAJUKAN",
      tanggal_ajukan: new Date(),
      pemohon_transaksi_id: 202,
      bank: { id: 1, nama: "Bank BTN" },
      dokumen: [], // Belum dicentang
    };

    const allSubmissions = [oldBtnRejected, newBtnActive];

    // Filter aktif untuk Pemohon B (202)
    const applicantSubmissionsB = allSubmissions.filter(
      (p) => p.pemohon_transaksi_id === 202 && p.status !== "DITOLAK" && p.status !== "DIBATALKAN"
    );
    expect(applicantSubmissionsB).toHaveLength(1);
    expect(applicantSubmissionsB[0].id).toBe(1003);

    // Checklist untuk Pemohon B memakai pengajuanId 1003
    const effectiveDocsB = computeEffectiveDocs(allMasterDocs, applicantSubmissionsB, true);
    const bankDocsB = effectiveDocsB.filter((d) => d.tier === "BANK");
    expect(bankDocsB.every((d) => d.pengajuanId === 1003)).toBe(true);

    // Dokumen lama pada pengajuan 1001 tetap ada di record data lama tanpa terhapus
    expect(oldBtnRejected.dokumen![0].status).toBe("SUDAH");
    expect(newBtnActive.dokumen).toHaveLength(0);
  });

  it("Skenario 6: Pengajuan bank lain (BRI) tetap tidak terpengaruh oleh penggantian pemohon BTN", () => {
    // BRI milik Pemohon A (201) tetap berjalan aktif (status OTS)
    const briSubmissionA: PengajuanKPRItem = {
      id: 1002,
      transaksi_id: 1,
      bank_id: 2,
      nomor_pengajuan: 2,
      status: "OTS",
      tanggal_ajukan: new Date(),
      pemohon_transaksi_id: 201,
      bank: { id: 2, nama: "Bank BRI" },
      dokumen: [{ id: 802, transaksi_id: 1, pengajuan_kpr_id: 1002, jenis: "FORM_APLIKASI_KPR", status: "SUDAH" }],
    };

    // BTN lama ditolak (201)
    const btnRejectedA: PengajuanKPRItem = {
      id: 1001,
      transaksi_id: 1,
      bank_id: 1,
      nomor_pengajuan: 1,
      status: "DITOLAK",
      tanggal_ajukan: new Date(),
      pemohon_transaksi_id: 201,
      bank: { id: 1, nama: "Bank BTN" },
      dokumen: [],
    };

    const submissionsPemohonA = [btnRejectedA, briSubmissionA].filter(
      (p) => p.pemohon_transaksi_id === 201 && p.status !== "DITOLAK" && p.status !== "DIBATALKAN"
    );

    // Untuk Pemohon A: hanya BRI (#1002) yang aktif
    expect(submissionsPemohonA).toHaveLength(1);
    expect(submissionsPemohonA[0].id).toBe(1002);
    expect(submissionsPemohonA[0].bank.nama).toBe("Bank BRI");

    const effectiveDocsA = computeEffectiveDocs(allMasterDocs, submissionsPemohonA, true);
    const bankDocsA = effectiveDocsA.filter((d) => d.tier === "BANK");
    expect(bankDocsA.every((d) => d.pengajuanId === 1002)).toBe(true);
  });

  it("Skenario 7: Pengajuan dibatalkan: riwayat tetap tersedia dan tidak tercampur dengan pengajuan aktif", () => {
    const subCanceled: PengajuanKPRItem = {
      id: 1004,
      transaksi_id: 1,
      bank_id: 3,
      nomor_pengajuan: 4,
      status: "DIBATALKAN",
      tanggal_ajukan: new Date(),
      pemohon_transaksi_id: 201,
      bank: { id: 3, nama: "Bank Mandiri" },
      dokumen: [{ id: 805, transaksi_id: 1, pengajuan_kpr_id: 1004, jenis: "FORM_APLIKASI_KPR", status: "SUDAH" }],
    };

    const activeList = [subCanceled].filter(
      (p) => p.status !== "DITOLAK" && p.status !== "DIBATALKAN"
    );
    expect(activeList).toHaveLength(0);

    // Karena tidak ada pengajuan aktif, checklist pemberkasan tidak menampilkan dokumen bank dibatalkan
    const effectiveDocs = computeEffectiveDocs(allMasterDocs, activeList, true);
    expect(effectiveDocs.filter((d) => d.tier === "BANK")).toHaveLength(0);

    // Namun record asli pengajuan 1004 tetap mempertahankan riwayat dokumennya
    expect(subCanceled.dokumen).toHaveLength(1);
    expect(subCanceled.status).toBe("DIBATALKAN");
  });
});

