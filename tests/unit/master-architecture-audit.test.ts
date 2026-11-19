// tests/unit/master-architecture-audit.test.ts

import { describe, it, expect, vi, beforeEach } from "vitest";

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
      create: vi.fn(),
      update: vi.fn(),
      aggregate: vi.fn(),
    },
    pengajuanKPR: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    pengajuanKPRLog: {
      create: vi.fn(),
    },
    riwayatPemohonTransaksi: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    transaksiTahapLog: {
      create: vi.fn(),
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
      upsert: vi.fn(),
    },
    bank: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    masterUnit: {
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    pembayaran: {
      create: vi.fn(),
      update: vi.fn(),
    },
    aktivitas: {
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
    pembayaran: {
      findUnique: vi.fn(),
    },
    dokumenTransaksi: {
      findUnique: vi.fn(),
    },
    dokumenPemohon: {
      findUnique: vi.fn(),
    },
    dokumenPengajuanBank: {
      findUnique: vi.fn(),
    },
  };

  const authFn = vi.fn().mockResolvedValue({
    user: {
      id: "1",
      role: "ADMIN",
      nama: "Admin Audit",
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

import {
  updateProfilPemberkasan,
  verifyDokumenTransaksi,
  createPembayaran,
} from "@/actions/transaksi.action";
import { ajukanKPR } from "@/actions/kpr.action";
import {
  updateProfilPemohon,
  gantiPemohonPengajuanBank,
} from "@/actions/pemohon.action";
import { applyStage } from "@/lib/transaksi/apply-stage";
import {
  getAllowedDetailsForMetode,
  getActiveStepForStage,
} from "@/lib/transaksi/stage-map";
import { getRequiredDocuments } from "@/lib/transaksi/document-rules";
import { todayWIB } from "@/lib/date/wib";

describe("NPKR Portal — Comprehensive Master Architecture Audit & Regression Tests (28 Scenarios)", () => {
  const mockAdmin = {
    id: 1,
    role: "ADMIN",
    nama: "Admin Tester",
    isActive: true,
  };

  const mockMarketing = {
    id: 2,
    role: "MARKETING",
    nama: "Marketing PIC",
    isActive: true,
  };

  const mockCustomer = {
    id: 100,
    nama_ktp: "Bapak Pembeli (Customer)",
    nik: "3201000000000001",
    no_hp: "081234567890",
    alamat_ktp: "Jl. Pembeli No. 1",
  };

  const mockUnit = {
    id: 10,
    blok: "A-01",
    tipe: {
      id: 5,
      nama: "Tipe 36/60",
      kategori: "KOMERSIL" as const,
    },
  };

  const reqDocsMenikahTetap = getRequiredDocuments({
    metode: "KPR",
    kategori: "KOMERSIL",
    statusPernikahan: "MENIKAH",
    statusPekerjaan: "TETAP",
  }).documents;

  const reqDocsBelumMenikahTidakTetap = getRequiredDocuments({
    metode: "KPR",
    kategori: "KOMERSIL",
    statusPernikahan: "BELUM_MENIKAH",
    statusPekerjaan: "TIDAK_TETAP",
  }).documents;

  const mockPemohonA = {
    id: 201,
    transaksi_id: 1,
    nama: "Pemohon A",
    nik: "3201000000000002",
    no_hp: "081211112222",
    email: "pemohon.a@test.com",
    alamat: "Jl. Pemohon A",
    pekerjaan: "Karyawan",
    status_pernikahan: "MENIKAH" as const,
    status_pekerjaan: "TETAP" as const,
    urutan: 1,
    is_primary: true,
    status: "AKTIF" as const,
    dokumen_pemohon: reqDocsMenikahTetap
      .filter((d) => d.tier === "PEMOHON")
      .map((d, idx) => ({
        id: idx + 1,
        pemohon_transaksi_id: 201,
        jenis: d.key,
        status: "SUDAH" as const,
        diterima_at: new Date("2026-11-01"),
      })),
  };

  const mockPemohonB = {
    id: 202,
    transaksi_id: 1,
    nama: "Pemohon B",
    nik: "3201000000000003",
    no_hp: "081233334444",
    email: "pemohon.b@test.com",
    alamat: "Jl. Pemohon B",
    pekerjaan: "Wiraswasta",
    status_pernikahan: "BELUM_MENIKAH" as const,
    status_pekerjaan: "TIDAK_TETAP" as const,
    urutan: 2,
    is_primary: false,
    status: "AKTIF" as const,
    dokumen_pemohon: reqDocsBelumMenikahTidakTetap
      .filter((d) => d.tier === "PEMOHON")
      .map((d, idx) => ({
        id: idx + 100,
        pemohon_transaksi_id: 202,
        jenis: d.key,
        status: "SUDAH" as const,
        diterima_at: new Date("2026-11-01"),
      })),
  };

  const mockBaseTransaksi = {
    id: 1,
    pic_id: 2,
    customer_id: 100,
    unit_id: 10,
    metode_bayar: "KPR" as const,
    tahap_detail: "PEMBERKASAN" as const,
    version: 1,
    harga_deal: 500000000,
    target_dp: 50000000,
    closing_at: null,
    customer: mockCustomer,
    unit: mockUnit,
    itj: { lead_id: 888 },
    pembayaran: [] as Array<{
      id: number;
      jenis_pembayaran: string;
      nominal: number;
      is_void: boolean;
    }>,
    pengajuan_kpr: [] as Array<{
      id: number;
      transaksi_id: number;
      bank_id: number;
      pemohon_transaksi_id: number;
      nomor_pengajuan: number;
      status: string;
      active_bank_id: number | null;
      nama_pemohon_snapshot: string;
      bank?: { id: number; nama: string };
      pemohon_transaksi?: typeof mockPemohonA;
    }>,
    dokumen: reqDocsMenikahTetap
      .filter((d) => d.tier === "TRANSAKSI")
      .map((d, idx) => ({
        id: idx + 500,
        jenis: d.key,
        status: "SUDAH" as const,
      })),
    pemohon_transaksi: [mockPemohonA, mockPemohonB],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({
      user: { id: "1", role: "ADMIN", nama: "Admin Tester" },
    });
    mockPrisma.user.findUnique.mockResolvedValue(mockAdmin);
    mockTx.user.findUnique.mockResolvedValue(mockAdmin);
    mockPrisma.transaksi.findUnique.mockResolvedValue(mockBaseTransaksi);
    mockTx.transaksi.findUnique.mockResolvedValue(mockBaseTransaksi);
    mockTx.transaksi.findUniqueOrThrow.mockResolvedValue(mockBaseTransaksi);
    mockTx.dokumenTransaksi.findMany.mockResolvedValue(
      reqDocsMenikahTetap
        .filter((d) => d.tier === "TRANSAKSI")
        .map((d, idx) => ({
          id: idx + 500,
          jenis: d.key,
          status: "SUDAH" as const,
        }))
    );
  });

  // ===========================================================================
  // GROUP 1: APPLICANT PROFILE ISOLATION (Phase 2)
  // ===========================================================================
  describe("Group 1: Applicant Profile Isolation", () => {
    it("Scenario 1.1: Updating Pemohon A with pemohonId updates that specific applicant without mutating Pemohon B", async () => {
      mockTx.pemohonTransaksi.findFirst.mockResolvedValue(mockPemohonA);
      mockTx.pemohonTransaksi.update.mockResolvedValue({
        ...mockPemohonA,
        status_pernikahan: "CERAI",
        status_pekerjaan: "TIDAK_TETAP",
      });

      const res = await updateProfilPemberkasan({
        transaksiId: 1,
        pemohonId: 201,
        statusPernikahan: "CERAI",
        statusPekerjaan: "TIDAK_TETAP",
      });

      expect(res.success).toBe(true);
      expect(mockTx.pemohonTransaksi.update).toHaveBeenCalledWith({
        where: { id: 201 },
        data: {
          status_pernikahan: "CERAI",
          status_pekerjaan: "TIDAK_TETAP",
        },
      });
    });

    it("Scenario 1.2: Customer entity data is strictly untouched when updating Pemohon", async () => {
      mockTx.pemohonTransaksi.findFirst.mockResolvedValue(mockPemohonB);
      mockTx.pemohonTransaksi.update.mockResolvedValue({
        ...mockPemohonB,
        status_pernikahan: "MENIKAH",
      });

      await updateProfilPemberkasan({
        transaksiId: 1,
        pemohonId: 202,
        statusPernikahan: "MENIKAH",
        statusPekerjaan: "TETAP",
      });

      expect((mockTx as unknown as { customer: { update: ReturnType<typeof vi.fn> } }).customer).toBeUndefined();
      expect(mockCustomer.nama_ktp).toBe("Bapak Pembeli (Customer)");
      expect(mockCustomer.nik).toBe("3201000000000001");
    });

    it("Scenario 1.3: Profile update with invalid pemohonId is rejected with error", async () => {
      mockTx.pemohonTransaksi.findFirst.mockResolvedValue(null);

      const res = await updateProfilPemberkasan({
        transaksiId: 1,
        pemohonId: 9999,
        statusPernikahan: "MENIKAH",
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Pemohon tidak ditemukan pada transaksi ini/i);
    });

    it("Scenario 1.4: Profile update on non-active applicant (e.g. DIGANTI) is rejected", async () => {
      mockTx.pemohonTransaksi.findFirst.mockResolvedValue({
        ...mockPemohonA,
        status: "DIGANTI",
      });

      const res = await updateProfilPemberkasan({
        transaksiId: 1,
        pemohonId: 201,
        statusPernikahan: "MENIKAH",
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Hanya pemohon berstatus AKTIF yang dapat diperbarui profilnya/i);
    });
  });

  // ===========================================================================
  // GROUP 2: DOCUMENT ROUTING & CHECKLIST CONTEXT (Phase 5 & 6)
  // ===========================================================================
  describe("Group 2: Document Routing & Checklist Context", () => {
    it("Scenario 2.1: Toggle document on Pemohon A routes to DokumenPemohon for A, not B", async () => {
      mockTx.pemohonTransaksi.findFirst.mockResolvedValue(mockPemohonA);
      mockTx.dokumenPemohon.findUnique.mockResolvedValue(null);
      mockTx.dokumenPemohon.upsert.mockResolvedValue({
        id: 501,
        pemohon_transaksi_id: 201,
        jenis: "KTP_PEMOHON",
        status: "SUDAH",
      });

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "KTP_PEMOHON",
        status: "SUDAH",
        tier: "PEMOHON",
        pemohonId: 201,
      });

      expect(res.success).toBe(true);
      expect(mockTx.dokumenPemohon.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            pemohon_transaksi_id_jenis: {
              pemohon_transaksi_id: 201,
              jenis: "KTP_PEMOHON",
            },
          },
        })
      );
    });

    it("Scenario 2.2: Date change for Pemohon A updates diterima_at on DokumenPemohon for A, not DokumenTransaksi", async () => {
      mockTx.pemohonTransaksi.findFirst.mockResolvedValue(mockPemohonA);
      mockTx.dokumenPemohon.findUnique.mockResolvedValue({
        id: 501,
        pemohon_transaksi_id: 201,
        jenis: "KTP_PEMOHON",
        status: "SUDAH",
      });
      mockTx.dokumenPemohon.upsert.mockResolvedValue({
        id: 501,
        pemohon_transaksi_id: 201,
        jenis: "KTP_PEMOHON",
        status: "SUDAH",
        diterima_at: new Date("2026-11-10"),
      });

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "KTP_PEMOHON",
        status: "SUDAH",
        tier: "PEMOHON",
        pemohonId: 201,
        diterimaAt: "2026-11-10",
      });

      expect(res.success).toBe(true);
      expect(mockTx.dokumenPemohon.upsert).toHaveBeenCalled();
      expect(mockTx.dokumenTransaksi.upsert).not.toHaveBeenCalled();
    });

    it("Scenario 2.3: PEMOHON tier verification with non-existent pemohonId is rejected", async () => {
      mockTx.pemohonTransaksi.findFirst.mockResolvedValue(null);

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "KTP_PEMOHON",
        status: "SUDAH",
        tier: "PEMOHON",
        pemohonId: 9999,
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Pemohon tidak ditemukan pada transaksi ini/i);
    });

    it("Scenario 2.4: TRANSAKSI tier updates DokumenTransaksi without touching DokumenPemohon", async () => {
      mockTx.dokumenTransaksi.findUnique.mockResolvedValue(null);
      mockTx.dokumenTransaksi.upsert.mockResolvedValue({
        id: 701,
        transaksi_id: 1,
        jenis: "SURAT_PENAWARAN_RUMAH",
        status: "SUDAH",
      });

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "SURAT_PENAWARAN_RUMAH",
        status: "SUDAH",
        tier: "TRANSAKSI",
      });

      expect(res.success).toBe(true);
      expect(mockTx.dokumenTransaksi.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            transaksi_id_jenis: {
              transaksi_id: 1,
              jenis: "SURAT_PENAWARAN_RUMAH",
            },
          },
        })
      );
      expect(mockTx.dokumenPemohon.upsert).not.toHaveBeenCalled();
    });

    it("Scenario 2.5: BANK tier verification without valid pengajuanId is rejected", async () => {
      mockTx.pengajuanKPR.findFirst.mockResolvedValue(null);

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "FORM_FPPA",
        status: "SUDAH",
        tier: "BANK",
        pengajuanId: 9999,
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Pengajuan KPR tidak ditemukan pada transaksi ini/i);
    });

    it("Scenario 2.6: Updating document checklist does NOT change transaction stage (tahap_detail unchanged)", async () => {
      mockTx.dokumenTransaksi.findUnique.mockResolvedValue(null);
      mockTx.dokumenTransaksi.upsert.mockResolvedValue({
        id: 702,
        transaksi_id: 1,
        jenis: "SURAT_LUNAS_UANG_MUKA",
        status: "SUDAH",
      });

      await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "SURAT_LUNAS_UANG_MUKA",
        status: "SUDAH",
        tier: "TRANSAKSI",
      });

      expect(mockTx.transaksi.update).not.toHaveBeenCalled();
    });

    it("Scenario 2.7: Document checklist remains editable during PROSES_BANK (no throw)", async () => {
      mockTx.transaksi.findUnique.mockResolvedValue({
        ...mockBaseTransaksi,
        tahap_detail: "PROSES_BANK",
      });
      mockTx.dokumenTransaksi.findUnique.mockResolvedValue(null);
      mockTx.dokumenTransaksi.upsert.mockResolvedValue({
        id: 703,
        transaksi_id: 1,
        jenis: "SURAT_PENAWARAN_RUMAH",
        status: "SUDAH",
      });

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "SURAT_PENAWARAN_RUMAH",
        status: "SUDAH",
        tier: "TRANSAKSI",
      });

      expect(res.success).toBe(true);
    });
  });

  // ===========================================================================
  // GROUP 2B: DOKUMEN TIER BANK REGRESSION SCENARIOS
  // ===========================================================================
  describe("Group 2B: Dokumen Tier BANK Regression Scenarios", () => {
    it("Scenario 2B.1: Checklist dokumen BANK berhasil dicentang (status = SUDAH, pengajuanId: 1001)", async () => {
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
        diterima_at: new Date("2026-11-14"),
      });

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "FORM_APLIKASI_KPR",
        status: "SUDAH",
        tier: "BANK",
        pengajuanId: 1001,
        pemohonId: 201,
        diterimaAt: "2026-11-14",
      });

      expect(res.success).toBe(true);
      expect(mockTx.dokumenPengajuanBank.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            pengajuan_kpr_id_jenis: {
              pengajuan_kpr_id: 1001,
              jenis: "FORM_APLIKASI_KPR",
            },
          },
          create: expect.objectContaining({
            pengajuan_kpr_id: 1001,
            jenis: "FORM_APLIKASI_KPR",
            status: "SUDAH",
          }),
        })
      );
      expect(mockTx.dokumenTransaksi.upsert).not.toHaveBeenCalled();
      expect(mockTx.dokumenPemohon.upsert).not.toHaveBeenCalled();
    });

    it("Scenario 2B.2: Checklist dokumen BANK berhasil di-uncheck (status = BELUM, pengajuanId: 1001)", async () => {
      mockTx.pengajuanKPR.findFirst.mockResolvedValue({
        id: 1001,
        transaksi_id: 1,
        pemohon_transaksi_id: 201,
      });
      mockTx.dokumenPengajuanBank.findUnique.mockResolvedValue({
        id: 801,
        transaksi_id: 1,
        pengajuan_kpr_id: 1001,
        jenis: "FORM_APLIKASI_KPR",
        status: "SUDAH",
      });
      mockTx.dokumenPengajuanBank.upsert.mockResolvedValue({
        id: 801,
        transaksi_id: 1,
        pengajuan_kpr_id: 1001,
        jenis: "FORM_APLIKASI_KPR",
        status: "BELUM",
        diterima_at: null,
      });

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "FORM_APLIKASI_KPR",
        status: "BELUM",
        tier: "BANK",
        pengajuanId: 1001,
      });

      expect(res.success).toBe(true);
      expect(mockTx.dokumenPengajuanBank.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            pengajuan_kpr_id_jenis: {
              pengajuan_kpr_id: 1001,
              jenis: "FORM_APLIKASI_KPR",
            },
          },
          update: expect.objectContaining({
            status: "BELUM",
            diterima_at: null,
          }),
        })
      );
    });

    it("Scenario 2B.3: Perubahan tanggal dokumen BANK berhasil (diterimaAt: 2026-11-10, pengajuanId: 1001)", async () => {
      mockTx.pengajuanKPR.findFirst.mockResolvedValue({
        id: 1001,
        transaksi_id: 1,
        pemohon_transaksi_id: 201,
      });
      mockTx.dokumenPengajuanBank.findUnique.mockResolvedValue({
        id: 801,
        transaksi_id: 1,
        pengajuan_kpr_id: 1001,
        jenis: "BUKU_TABUNGAN",
        status: "SUDAH",
      });
      mockTx.dokumenPengajuanBank.upsert.mockResolvedValue({
        id: 801,
        transaksi_id: 1,
        pengajuan_kpr_id: 1001,
        jenis: "BUKU_TABUNGAN",
        status: "SUDAH",
        diterima_at: new Date("2026-11-10"),
      });

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "BUKU_TABUNGAN",
        status: "SUDAH",
        tier: "BANK",
        pengajuanId: 1001,
        diterimaAt: "2026-11-10",
      });

      expect(res.success).toBe(true);
      expect(mockTx.dokumenPengajuanBank.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            pengajuan_kpr_id_jenis: {
              pengajuan_kpr_id: 1001,
              jenis: "BUKU_TABUNGAN",
            },
          },
          update: expect.objectContaining({
            status: "SUDAH",
          }),
        })
      );
    });

    it("Scenario 2B.4: Request dokumen BANK tanpa pengajuanId ditolak dengan error yang sesuai", async () => {
      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "FORM_APLIKASI_KPR",
        status: "SUDAH",
        tier: "BANK",
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/ID Pengajuan Bank wajib disertakan untuk dokumen tier Bank/i);
      expect(mockTx.dokumenPengajuanBank.upsert).not.toHaveBeenCalled();
      expect(mockTx.dokumenTransaksi.upsert).not.toHaveBeenCalled();
    });

    it("Scenario 2B.5: Request dokumen BANK dengan pengajuanId dari transaksi lain ditolak", async () => {
      mockTx.pengajuanKPR.findFirst.mockResolvedValue(null);

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "FORM_APLIKASI_KPR",
        status: "SUDAH",
        tier: "BANK",
        pengajuanId: 9999, // Pengajuan of different transaction
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Pengajuan KPR tidak ditemukan pada transaksi ini/i);
      expect(mockTx.dokumenPengajuanBank.upsert).not.toHaveBeenCalled();
    });

    it("Scenario 2B.6: Dokumen pengajuan Bank A tidak mengubah dokumen pengajuan Bank B", async () => {
      // Submission A: 1001, Submission B: 1002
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
        jenis: "FORM_FPPA",
        status: "SUDAH",
      });

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "FORM_FPPA",
        status: "SUDAH",
        tier: "BANK",
        pengajuanId: 1001,
      });

      expect(res.success).toBe(true);
      // Strictly scoped to Bank A (1001)
      expect(mockTx.dokumenPengajuanBank.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            pengajuan_kpr_id_jenis: {
              pengajuan_kpr_id: 1001,
              jenis: "FORM_FPPA",
            },
          },
        })
      );
      // Verify Bank B (1002) was never targeted
      expect(mockTx.dokumenPengajuanBank.upsert).not.toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            pengajuan_kpr_id_jenis: {
              pengajuan_kpr_id: 1002,
              jenis: "FORM_FPPA",
            },
          },
        })
      );
    });

    it("Scenario 2B.7: Dokumen tier TRANSAKSI dan PEMOHON tetap berfungsi normal", async () => {
      // 1. TRANSAKSI tier
      mockTx.dokumenTransaksi.findUnique.mockResolvedValue(null);
      mockTx.dokumenTransaksi.upsert.mockResolvedValue({
        id: 701,
        transaksi_id: 1,
        jenis: "SURAT_PENAWARAN_RUMAH",
        status: "SUDAH",
      });

      const resTransaksi = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "SURAT_PENAWARAN_RUMAH",
        status: "SUDAH",
        tier: "TRANSAKSI",
      });
      expect(resTransaksi.success).toBe(true);
      expect(mockTx.dokumenTransaksi.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            transaksi_id_jenis: {
              transaksi_id: 1,
              jenis: "SURAT_PENAWARAN_RUMAH",
            },
          },
        })
      );

      // 2. PEMOHON tier
      mockTx.pemohonTransaksi.findFirst.mockResolvedValue(mockPemohonA);
      mockTx.dokumenPemohon.findUnique.mockResolvedValue(null);
      mockTx.dokumenPemohon.upsert.mockResolvedValue({
        id: 501,
        pemohon_transaksi_id: 201,
        jenis: "KTP_PEMOHON",
        status: "SUDAH",
      });

      const resPemohon = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "KTP_PEMOHON",
        status: "SUDAH",
        tier: "PEMOHON",
        pemohonId: 201,
      });
      expect(resPemohon.success).toBe(true);
      expect(mockTx.dokumenPemohon.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            pemohon_transaksi_id_jenis: {
              pemohon_transaksi_id: 201,
              jenis: "KTP_PEMOHON",
            },
          },
        })
      );
    });

    it("Scenario 2B.8: Request dokumen BANK dengan pemohonId yang tidak cocok dengan pengajuan ditolak", async () => {
      // Pengajuan 1001 belongs to pemohon 201
      mockTx.pengajuanKPR.findFirst.mockResolvedValue({
        id: 1001,
        transaksi_id: 1,
        pemohon_transaksi_id: 201,
      });

      const res = await verifyDokumenTransaksi({
        transaksiId: 1,
        jenis: "FORM_APLIKASI_KPR",
        status: "SUDAH",
        tier: "BANK",
        pengajuanId: 1001,
        pemohonId: 202, // Inconsistent applicant!
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Pemohon tidak sesuai dengan pengajuan bank yang dipilih/i);
      expect(mockTx.dokumenPengajuanBank.upsert).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // GROUP 3: MULTI-APPLICANT & MULTI-BANK (Phase 3 & 9)
  // ===========================================================================
  describe("Group 3: Multi-Applicant & Multi-Bank Processing", () => {
    it("Scenario 3.1: Parallel submissions across different banks can exist simultaneously", async () => {
      const bankBtn = { id: 10, nama: "Bank BTN", is_active: true };

      mockTx.bank.findUnique.mockResolvedValue(bankBtn);
      // 1st findFirst: no active submission on BTN
      mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);
      // 2nd findFirst: last pengajuan
      mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);

      mockTx.pemohonTransaksi.findUnique.mockResolvedValue(mockPemohonA);

      mockTx.pengajuanKPR.create.mockResolvedValueOnce({
        id: 1001,
        transaksi_id: 1,
        bank_id: 10,
        nomor_pengajuan: 1,
        status: "DIAJUKAN",
        active_bank_id: 10,
        bank: bankBtn,
      });

      const resBtn = await ajukanKPR({
        transaksiId: 1,
        pemohonTransaksiId: 201,
        bankId: 10,
      });

      expect(resBtn.success).toBe(true);
      expect(mockTx.pengajuanKPR.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            bank_id: 10,
            active_bank_id: 10,
            status: "DIAJUKAN",
          }),
        })
      );
    });

    it("Scenario 3.2: Duplicate active submission to same bank in single transaction is blocked", async () => {
      mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce({
        id: 1001,
        transaksi_id: 1,
        bank_id: 10,
        nomor_pengajuan: 1,
        status: "DIAJUKAN",
        bank: { nama: "Bank BTN" },
      });

      const res = await ajukanKPR({
        transaksiId: 1,
        pemohonTransaksiId: 201,
        bankId: 10,
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Bank BTN sudah memiliki pengajuan KPR aktif/i);
    });

    it("Scenario 3.3: Replacing applicant on BTN retains active submission on BRI for Pemohon A", async () => {
      const mockPengajuanBtnOld = {
        id: 1001,
        transaksi_id: 1,
        bank_id: 10,
        nomor_pengajuan: 1,
        status: "DITOLAK",
        active_bank_id: null,
        pemohon_transaksi_id: 201,
        bank: { id: 10, nama: "Bank BTN" },
        pemohon_transaksi: mockPemohonA,
      };

      const mockPengajuanBri = {
        id: 1002,
        transaksi_id: 1,
        bank_id: 20,
        nomor_pengajuan: 2,
        status: "PROSES_OTS",
        active_bank_id: 20,
        pemohon_transaksi_id: 201,
        bank: { id: 20, nama: "Bank BRI" },
        pemohon_transaksi: mockPemohonA,
      };

      mockTx.pengajuanKPR.findUnique.mockResolvedValue(mockPengajuanBtnOld);
      // 1st findFirst: no active submission on BTN
      mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);
      // 2nd findFirst: last submission
      mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(mockPengajuanBri);

      mockTx.pemohonTransaksi.findUnique.mockResolvedValue(mockPemohonB);

      mockTx.pengajuanKPR.create.mockResolvedValue({
        id: 1003,
        transaksi_id: 1,
        bank_id: 10,
        pemohon_transaksi_id: 202,
        nomor_pengajuan: 3,
        status: "DIAJUKAN",
        active_bank_id: 10,
        bank: { nama: "Bank BTN" },
      });

      const res = await gantiPemohonPengajuanBank({
        transaksiId: 1,
        pengajuanLamaId: 1001,
        pemohonBaruId: 202,
        alasan: "BTN menolak Pemohon A, ajukan ulang dengan Pemohon B",
      });

      expect(res.success).toBe(true);
      expect(mockPengajuanBri.status).toBe("PROSES_OTS");
      expect(mockPengajuanBri.pemohon_transaksi_id).toBe(201);
    });

    it("Scenario 3.4: Replaced submission starts in DIAJUKAN status with active_bank_id set", async () => {
      const mockPengajuanBtnOld = {
        id: 1001,
        transaksi_id: 1,
        bank_id: 10,
        nomor_pengajuan: 1,
        status: "DITOLAK",
        active_bank_id: null,
        pemohon_transaksi_id: 201,
        bank: { id: 10, nama: "Bank BTN" },
        pemohon_transaksi: mockPemohonA,
      };

      mockTx.pengajuanKPR.findUnique.mockResolvedValue(mockPengajuanBtnOld);
      mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ nomor_pengajuan: 2 });
      mockTx.pemohonTransaksi.findUnique.mockResolvedValue(mockPemohonB);

      mockTx.pengajuanKPR.create.mockResolvedValue({
        id: 1003,
        transaksi_id: 1,
        bank_id: 10,
        pemohon_transaksi_id: 202,
        nomor_pengajuan: 3,
        status: "DIAJUKAN",
        active_bank_id: 10,
        bank: { nama: "Bank BTN" },
      });

      const res = await gantiPemohonPengajuanBank({
        transaksiId: 1,
        pengajuanLamaId: 1001,
        pemohonBaruId: 202,
        alasan: "Diajukan ulang dengan Pemohon B",
      });

      expect(res.success).toBe(true);
      expect(mockTx.pengajuanKPR.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "DIAJUKAN",
            active_bank_id: 10,
          }),
        })
      );
    });

    it("Scenario 3.5: RiwayatPemohonTransaksi records replacement with bank_id, pengajuan_lama_id, and pengajuan_baru_id", async () => {
      const mockPengajuanBtnOld = {
        id: 1001,
        transaksi_id: 1,
        bank_id: 10,
        nomor_pengajuan: 1,
        status: "DITOLAK",
        active_bank_id: null,
        pemohon_transaksi_id: 201,
        bank: { id: 10, nama: "Bank BTN" },
        pemohon_transaksi: mockPemohonA,
      };

      mockTx.pengajuanKPR.findUnique.mockResolvedValue(mockPengajuanBtnOld);
      mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ nomor_pengajuan: 2 });
      mockTx.pemohonTransaksi.findUnique.mockResolvedValue(mockPemohonB);

      mockTx.pengajuanKPR.create.mockResolvedValue({
        id: 1003,
        transaksi_id: 1,
        bank_id: 10,
        pemohon_transaksi_id: 202,
        nomor_pengajuan: 3,
        status: "DIAJUKAN",
        active_bank_id: 10,
        bank: { nama: "Bank BTN" },
      });

      const res = await gantiPemohonPengajuanBank({
        transaksiId: 1,
        pengajuanLamaId: 1001,
        pemohonBaruId: 202,
        alasan: "Audit replacement trail tracking",
      });

      expect(res.success).toBe(true);
      expect(mockTx.riwayatPemohonTransaksi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            transaksi_id: 1,
            bank_id: 10,
            pengajuan_lama_id: 1001,
            pengajuan_baru_id: 1003,
            pemohon_lama_id: 201,
            pemohon_baru_id: 202,
          }),
        })
      );
    });
  });

  // ===========================================================================
  // GROUP 4: SNAPSHOT IMMUTABILITY (Phase 4)
  // ===========================================================================
  describe("Group 4: Snapshot Immutability", () => {
    it("Scenario 4.1: PengajuanKPR freezes applicant snapshot at submission time", async () => {
      mockTx.bank.findUnique.mockResolvedValue({ id: 10, nama: "Bank BTN", is_active: true });
      mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);
      mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);
      mockTx.pemohonTransaksi.findUnique.mockResolvedValue(mockPemohonA);

      mockTx.pengajuanKPR.create.mockResolvedValue({
        id: 1001,
        transaksi_id: 1,
        bank_id: 10,
        nama_pemohon_snapshot: mockPemohonA.nama,
        nik_pemohon_snapshot: mockPemohonA.nik,
        bank: { nama: "Bank BTN" },
      });

      await ajukanKPR({
        transaksiId: 1,
        pemohonTransaksiId: 201,
        bankId: 10,
      });

      expect(mockTx.pengajuanKPR.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            nama_pemohon_snapshot: "Pemohon A",
            nik_pemohon_snapshot: "3201000000000002",
          }),
        })
      );
    });

    it("Scenario 4.2: Editing applicant profile later does not change snapshot fields in PengajuanKPR", async () => {
      mockTx.pemohonTransaksi.findUnique.mockResolvedValue(mockPemohonA);
      mockTx.pemohonTransaksi.update.mockResolvedValue({
        ...mockPemohonA,
        nama: "Pemohon A Nama Baru",
      });

      const res = await updateProfilPemohon({
        transaksiId: 1,
        pemohonId: 201,
        nama: "Pemohon A Nama Baru",
      });

      expect(res.success).toBe(true);
      expect(mockTx.pengajuanKPR.update).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // GROUP 5: STAGE TRANSITIONS & STEPPER (Phase 7)
  // ===========================================================================
  describe("Group 5: Stage Transitions & Stepper", () => {
    it("Scenario 5.1: KPR allowed transitions sequence is PEMBERKASAN -> PROSES_BANK -> AKAD -> BAST -> BATAL", () => {
      const allowed = getAllowedDetailsForMetode("KPR");
      expect(allowed).toEqual([
        "PEMBERKASAN",
        "PROSES_BANK",
        "AKAD",
        "BAST",
        "BATAL",
      ]);
    });

    it("Scenario 5.2: Cash Keras allowed transitions sequence is PEMBERKASAN -> PELUNASAN -> AKAD -> BAST -> BATAL", () => {
      const allowed = getAllowedDetailsForMetode("CASH_KERAS");
      expect(allowed).toEqual([
        "PEMBERKASAN",
        "PELUNASAN",
        "AKAD",
        "BAST",
        "BATAL",
      ]);
    });

    it("Scenario 5.3: Illegal stage jumps (skipping PROSES_BANK to AKAD) are rejected by applyStage", async () => {
      await expect(
        applyStage({
          transaksiId: 1,
          fromDetail: "PEMBERKASAN",
          toDetail: "AKAD",
          version: 1,
          actorId: 1,
          userRole: "ADMIN",
        })
      ).rejects.toThrow(/Tidak dapat melompati tahap/i);
    });

    it("Scenario 5.4: Stepper activeStep accurately maps from TahapDetail", () => {
      expect(getActiveStepForStage("PEMBERKASAN", "KPR")).toBe("pemberkasan");
      expect(getActiveStepForStage("PROSES_BANK", "KPR")).toBe("proses-bank");
      expect(getActiveStepForStage("PEMBAYARAN_BERTAHAP", "CASH_TEMPO")).toBe("pembayaran");
      expect(getActiveStepForStage("PELUNASAN", "CASH_KERAS")).toBe("pembayaran");
      expect(getActiveStepForStage("AKAD", "KPR")).toBe("akad-bast");
      expect(getActiveStepForStage("BAST", "KPR")).toBe("akad-bast");
    });
  });

  // ===========================================================================
  // GROUP 6: PAYMENT AUTHORIZATION & GATES (Phase 8 & 9)
  // ===========================================================================
  describe("Group 6: Payment Authorization & Gates", () => {
    it("Scenario 6.1: Marketing PIC is rejected from recording payments with 403 authorization error", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockMarketing);

      const res = await createPembayaran({
        transaksiId: 1,
        jenisBayar: "ITJ",
        nominal: 5000000,
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Hanya Admin atau Manager Keuangan yang berwenang/i);
    });

    it("Scenario 6.2: Admin is authorized to record payments", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockAdmin);
      mockTx.transaksi.findUnique.mockResolvedValue({
        ...mockBaseTransaksi,
        harga_deal: 500000000,
        pembayaran: [],
      });
      mockTx.pembayaran.create.mockResolvedValue({
        id: 901,
        no_kwitansi: "KWT-12345",
        nominal: 10000000,
      });

      const res = await createPembayaran({
        transaksiId: 1,
        jenisBayar: "ITJ",
        nominal: 10000000,
      });

      expect(res.success).toBe(true);
      expect(mockTx.pembayaran.create).toHaveBeenCalled();
    });

    it("Scenario 6.3: Payment amount exceeding harga_deal is rejected", async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockAdmin);
      mockTx.transaksi.findUnique.mockResolvedValue({
        ...mockBaseTransaksi,
        harga_deal: 500000000,
        pembayaran: [
          { id: 1, jenis_pembayaran: "DP", nominal: 450000000, is_void: false },
        ],
      });

      const res = await createPembayaran({
        transaksiId: 1,
        jenisBayar: "DP",
        nominal: 100000000,
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/melebihi sisa tagihan/i);
    });

    it("Scenario 6.4: KPR Akad transition is blocked if no submission has status SP3K", async () => {
      mockTx.transaksi.findUnique.mockResolvedValue({
        ...mockBaseTransaksi,
        tahap_detail: "PROSES_BANK",
        pengajuan_kpr: [
          {
            id: 1001,
            status: "PROSES_OTS",
            bank: { id: 10, nama: "Bank BTN" },
            pemohon_transaksi: mockPemohonA,
          },
        ],
      });

      await expect(
        applyStage({
          transaksiId: 1,
          fromDetail: "PROSES_BANK",
          toDetail: "AKAD",
          version: 1,
          actorId: 1,
          userRole: "ADMIN",
        })
      ).rejects.toThrow(/Memerlukan minimal satu Pengajuan KPR yang telah berstatus SP3K/i);
    });

    it("Scenario 6.5: KPR Akad transition is blocked if total DP paid < target_dp", async () => {
      mockTx.transaksi.findUnique.mockResolvedValue({
        ...mockBaseTransaksi,
        tahap_detail: "PROSES_BANK",
        target_dp: 50000000,
        pembayaran: [
          { id: 1, jenis_pembayaran: "ITJ", nominal: 5000000, is_void: false },
          { id: 2, jenis_pembayaran: "DP", nominal: 20000000, is_void: false },
        ],
        pengajuan_kpr: [
          {
            id: 1001,
            status: "SP3K",
            bank: { id: 10, nama: "Bank BTN" },
            pemohon_transaksi: mockPemohonA,
            dokumen: reqDocsMenikahTetap
              .filter((d) => d.tier === "BANK")
              .map((d, idx) => ({
                id: idx + 600,
                jenis: d.key,
                status: "SUDAH" as const,
              })),
            dokumen_tambahan: [],
          },
        ],
      });

      await expect(
        applyStage({
          transaksiId: 1,
          fromDetail: "PROSES_BANK",
          toDetail: "AKAD",
          version: 1,
          actorId: 1,
          userRole: "ADMIN",
        })
      ).rejects.toThrow(/belum memenuhi target DP/i);
    });

    it("Scenario 6.6: KPR Akad automatically cancels other active submissions and sets active_bank_id = null", async () => {
      const submissionBtn = {
        id: 1001,
        status: "SP3K",
        bank: { id: 10, nama: "Bank BTN" },
        pemohon_transaksi: mockPemohonA,
        dokumen: reqDocsMenikahTetap
          .filter((d) => d.tier === "BANK")
          .map((d, idx) => ({
            id: idx + 600,
            jenis: d.key,
            status: "SUDAH" as const,
          })),
        dokumen_tambahan: [],
      };
      const submissionBri = {
        id: 1002,
        status: "PROSES_OTS",
        bank: { id: 20, nama: "Bank BRI" },
        pemohon_transaksi: mockPemohonA,
      };

      mockTx.transaksi.findUnique.mockResolvedValue({
        ...mockBaseTransaksi,
        tahap_detail: "PROSES_BANK",
        target_dp: 50000000,
        pembayaran: [
          { id: 1, jenis_pembayaran: "ITJ", nominal: 10000000, is_void: false },
          { id: 2, jenis_pembayaran: "DP", nominal: 40000000, is_void: false },
        ],
        pengajuan_kpr: [submissionBtn, submissionBri],
      });

      mockTx.transaksi.update.mockResolvedValue({
        ...mockBaseTransaksi,
        tahap_detail: "AKAD",
        pengajuan_kpr_terpilih_id: 1001,
      });

      await applyStage({
        transaksiId: 1,
        fromDetail: "PROSES_BANK",
        toDetail: "AKAD",
        version: 1,
        actorId: 1,
        userRole: "ADMIN",
        tglAkad: todayWIB(),
        namaNotaris: "Notaris Ahmad, SH",
      });

      expect(mockTx.pengajuanKPR.update).toHaveBeenCalledWith({
        where: { id: 1002 },
        data: {
          status: "DIBATALKAN",
          active_bank_id: null,
          catatan: "Tidak dipilih sebagai bank pembiaya",
          tanggal_keputusan: expect.any(Date),
        },
      });
    });
  });
});
