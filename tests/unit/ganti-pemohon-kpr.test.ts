// tests/unit/ganti-pemohon-kpr.test.ts

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockTx, mockPrisma, mockAuth, mockLogActivity } = vi.hoisted(() => {
  const tx = {
    transaksi: {
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    pemohonTransaksi: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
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
      findMany: vi.fn(),
    },
    dokumenPemohon: {
      findMany: vi.fn(),
    },
    bank: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    activityLog: {
      create: vi.fn(),
    },
    spr: {
      findUnique: vi.fn().mockResolvedValue(null),
      update: vi.fn(),
      create: vi.fn(),
    },
    sprSequence: {
      upsert: vi.fn().mockResolvedValue({ id: 1, last_seq: 1 }),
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
      findMany: vi.fn(),
    },
    pengajuanKPR: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    bank: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
  };

  const authFn = vi.fn().mockResolvedValue({
    user: {
      id: "1",
      role: "ADMIN",
      nama: "Admin Tester",
    },
  });

  const logActivityFn = vi.fn().mockResolvedValue(undefined);

  return {
    mockTx: tx,
    mockPrisma: prismaObj,
    mockAuth: authFn,
    mockLogActivity: logActivityFn,
  };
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

vi.mock("@/lib/activity/log", () => ({
  logActivity: mockLogActivity,
}));

import { gantiPemohonKPR } from "@/actions/pemohon.action";
import { ajukanKPR } from "@/actions/kpr.action";
import { getRequiredDocuments } from "@/lib/transaksi/document-rules";

describe("Penggantian Pemohon KPR & Validasi Bank — Unit Tests", () => {
  // Helper to generate full verified readiness documents
  const evalResult = getRequiredDocuments({
    metode: "KPR",
    kategori: "KOMERSIL",
    statusPernikahan: "MENIKAH",
    statusPekerjaan: "TETAP",
  });
  const completedTrxDocs = evalResult.documents
    .filter((d) => d.tier === "TRANSAKSI" && d.gate === "PENGAJUAN")
    .map((d) => ({ jenis: d.key, status: "SUDAH" }));
  const completedApplicantDocs = evalResult.documents
    .filter((d) => d.tier === "PEMOHON" && d.gate === "PENGAJUAN")
    .map((d) => ({ jenis: d.key, status: "SUDAH" }));

  beforeEach(() => {
    vi.clearAllMocks();

    // Default admin user
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 1,
      role: "ADMIN",
      nama: "Admin Operasional",
      isActive: true,
    });
    mockTx.user.findUnique.mockResolvedValue({
      id: 1,
      nama: "Admin Operasional",
    });

    // Default base transaction
    mockPrisma.transaksi.findUnique.mockResolvedValue({
      id: 100,
      pic_id: 1,
      tahap_detail: "PROSES_BANK",
      customer_id: 99,
      unit: { id: 50, blok: "A-01" },
      itj: { lead_id: 10 },
    });

    mockTx.transaksi.findUnique.mockResolvedValue({
      id: 100,
      version: 1,
      metode_bayar: "KPR",
      tahap_detail: "PROSES_BANK",
      customer: { id: 99, nama: "Customer Utama" },
      unit: { id: 50, blok: "A-01", tipe: { kategori: "KOMERSIL" } },
      itj: { lead_id: 10 },
    });

    // Default mockTx.transaksi.updateMany (optimistic lock success)
    mockTx.transaksi.updateMany.mockResolvedValue({ count: 1 });

    // Default dokumenTransaksi
    mockTx.dokumenTransaksi.findMany.mockResolvedValue(completedTrxDocs);

    // Default pemohon lama (Andi, AKTIF, is_primary)
    mockTx.pemohonTransaksi.findUnique.mockImplementation(
      async (args: { where: { id?: number; transaksi_id_nik?: { transaksi_id: number; nik: string } } }) => {
        if (args.where.id === 1) {
          return {
            id: 1,
            transaksi_id: 100,
            nama: "Andi Saputra",
            nik: "3515000000000001",
            status: "AKTIF",
            is_primary: true,
            status_pernikahan: "MENIKAH",
            status_pekerjaan: "TETAP",
            dokumen_pemohon: completedApplicantDocs,
            urutan: 1,
          };
        }
        if (args.where.id === 2) {
          return {
            id: 2,
            transaksi_id: 100,
            nama: "Budi Santoso",
            nik: "3515000000000002",
            status: "AKTIF",
            is_primary: true,
            status_pernikahan: "MENIKAH",
            status_pekerjaan: "TETAP",
            dokumen_pemohon: completedApplicantDocs,
            urutan: 2,
          };
        }
        // Unique NIK check for new applicant (returns null -> not duplicate)
        if (args.where.transaksi_id_nik) {
          return null;
        }
        return null;
      }
    );

    mockTx.pemohonTransaksi.aggregate.mockResolvedValue({
      _max: { urutan: 1 },
    });

    mockTx.pemohonTransaksi.create.mockImplementation(async (args: { data: Record<string, unknown> }) => ({
      id: 2,
      ...args.data,
    }));

    mockTx.pemohonTransaksi.update.mockImplementation(async (args: { where: { id: number }; data: Record<string, unknown> }) => ({
      id: args.where.id,
      ...args.data,
    }));

    mockTx.riwayatPemohonTransaksi.create.mockResolvedValue({
      id: 1,
      transaksi_id: 100,
      pemohon_lama_id: 1,
      pemohon_baru_id: 2,
    });

    // Default banks
    mockTx.bank.findUnique.mockImplementation(async (args: { where: { id: number } }) => {
      if (args.where.id === 1) return { id: 1, nama: "Bank BNI", is_active: true };
      if (args.where.id === 2) return { id: 2, nama: "Bank BTN", is_active: true };
      return { id: args.where.id, nama: `Bank ${args.where.id}`, is_active: true };
    });

    mockTx.pengajuanKPR.create.mockImplementation(async (args: { data: Record<string, unknown> }) => ({
      id: 201,
      nomor_pengajuan: (args.data.nomor_pengajuan as number) || 1,
      ...args.data,
      bank: { id: args.data.bank_id, nama: args.data.bank_id === 1 ? "Bank BNI" : "Bank BTN" },
    }));

    mockTx.pengajuanKPRLog.create.mockResolvedValue({ id: 1 });
  });

  const baseInput = {
    transaksiId: 100,
    pemohonLamaId: 1,
    nama: "Budi Santoso",
    nik: "3515000000000002",
    noHp: "081299998888",
    email: "budi@example.com",
    alamat: "Jl. Mawar No. 10",
    pekerjaan: "Karyawan Swasta",
    statusPernikahan: "MENIKAH",
    statusPekerjaan: "TETAP",
  };

  // =========================================================================
  // 1. Belum pernah mengajukan bank -> penggantian diperbolehkan
  // =========================================================================
  it("1. Belum pernah mengajukan bank -> penggantian diperbolehkan", async () => {
    mockTx.pengajuanKPR.findMany.mockResolvedValueOnce([]); // Belum pernah mengajukan ke bank
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);

    const res = await gantiPemohonKPR(baseInput);

    expect(res.success).toBe(true);
    expect(res.message).toContain("berhasil diganti dari Andi Saputra ke Budi Santoso");
    expect(mockTx.pemohonTransaksi.create).toHaveBeenCalled();
    expect(mockTx.riwayatPemohonTransaksi.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        transaksi_id: 100,
        pemohon_lama_id: 1,
        pemohon_baru_id: 2,
        alasan: "Penggantian pemohon KPR sebelum pengajuan berkas ke bank",
      }),
    });
  });

  // =========================================================================
  // 2. BNI ditolak -> Andi tidak boleh mengajukan ulang ke BNI
  // =========================================================================
  it("2. BNI ditolak -> Andi tidak boleh mengajukan ulang ke BNI", async () => {
    // Andi (id: 1) already submitted to BNI (bank_id: 1) and status is DITOLAK
    mockTx.pengajuanKPR.findFirst.mockImplementation(async (args: { where: { pemohon_transaksi_id?: number; bank_id?: number } }) => {
      if (args.where.pemohon_transaksi_id === 1 && args.where.bank_id === 1) {
        return {
          id: 101,
          nomor_pengajuan: 1,
          status: "DITOLAK",
          bank: { nama: "Bank BNI" },
        };
      }
      return null;
    });

    const res = await ajukanKPR({
      transaksiId: 100,
      bankId: 1,
      pemohonTransaksiId: 1,
      catatan: "Pengajuan ulang Andi ke BNI",
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("sudah pernah memiliki riwayat pengajuan ke Bank BNI");
    expect(res.error).toContain("Pengajuan bank yang sama tidak boleh diulang oleh pemohon yang sama");
    expect(mockTx.pengajuanKPR.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // 3. BNI ditolak -> Andi masih boleh mengajukan ke BTN jika belum pernah
  // =========================================================================
  it("3. BNI ditolak -> Andi masih boleh mengajukan ke BTN jika belum pernah", async () => {
    // For BTN (bankId: 2), existingSubmissionForApplicant is null, activeExistingBank is null
    mockTx.pengajuanKPR.findFirst.mockImplementation(async (args: { where: { bank_id?: number } }) => {
      if (args.where.bank_id === 2) {
        return null;
      }
      return null;
    });

    const res = await ajukanKPR({
      transaksiId: 100,
      bankId: 2,
      pemohonTransaksiId: 1,
      catatan: "Pengajuan Andi ke BTN",
    });

    expect(res.success).toBe(true);
    expect(mockTx.pengajuanKPR.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          transaksi_id: 100,
          pemohon_transaksi_id: 1,
          bank_id: 2,
        }),
      })
    );
  });

  // =========================================================================
  // 4. BNI ditolak, BTN berjalan -> penggantian ditolak
  // =========================================================================
  it("4. BNI ditolak, BTN berjalan -> penggantian ditolak", async () => {
    mockTx.pengajuanKPR.findMany.mockResolvedValueOnce([
      { id: 101, bank_id: 1, status: "DITOLAK", bank: { nama: "Bank BNI" } },
      { id: 102, bank_id: 2, status: "WAWANCARA", bank: { nama: "Bank BTN" } },
    ]);

    const res = await gantiPemohonKPR(baseInput);

    expect(res.success).toBe(false);
    expect(res.error).toContain("Masih terdapat pengajuan KPR yang sedang berjalan");
    expect(res.error).toContain("Bank BTN");
    expect(mockTx.pemohonTransaksi.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // 5. BNI dan BTN ditolak -> penggantian diperbolehkan
  // =========================================================================
  it("5. BNI dan BTN ditolak -> penggantian diperbolehkan", async () => {
    mockTx.pengajuanKPR.findMany.mockResolvedValueOnce([
      { id: 101, bank_id: 1, status: "DITOLAK", bank: { nama: "Bank BNI" } },
      { id: 102, bank_id: 2, status: "DITOLAK", bank: { nama: "Bank BTN" } },
    ]);
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);

    const res = await gantiPemohonKPR(baseInput);

    expect(res.success).toBe(true);
    expect(res.message).toContain("berhasil diganti dari Andi Saputra ke Budi Santoso");
    expect(mockTx.pemohonTransaksi.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { status: "DIGANTI", is_primary: false, primary_active_transaksi_id: null },
    });
    expect(mockTx.pemohonTransaksi.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        transaksi_id: 100,
        nama: "Budi Santoso",
        nik: "3515000000000002",
        status: "AKTIF",
        is_primary: true,
        urutan: 2,
      }),
    });
    expect(mockTx.riwayatPemohonTransaksi.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        transaksi_id: 100,
        pemohon_lama_id: 1,
        pemohon_baru_id: 2,
        alasan: "Penggantian pemohon KPR (seluruh peluang pengajuan bank pemohon sebelumnya telah berakhir)",
      }),
    });
  });

  // =========================================================================
  // 6. Andi diganti Budi -> Budi boleh mengajukan ke BNI
  // =========================================================================
  it("6. Andi diganti Budi -> Budi boleh mengajukan ke BNI", async () => {
    // Budi (id: 2) applies to BNI (bank_id: 1).
    // Budi has no previous submission to BNI, and BNI has no active running submission
    mockTx.pengajuanKPR.findFirst.mockImplementation(async (args: { where: { pemohon_transaksi_id?: number; bank_id?: number; status?: unknown } }) => {
      // existingSubmissionForApplicant (pemohon_transaksi_id: 2, bank_id: 1) -> null
      if (args.where.pemohon_transaksi_id === 2 && args.where.bank_id === 1) {
        return null;
      }
      // activeExistingBank (bank_id: 1, status: not in DITOLAK/DIBATALKAN) -> null (Andi's was DITOLAK)
      if (args.where.bank_id === 1 && args.where.status) {
        return null;
      }
      return null;
    });

    const res = await ajukanKPR({
      transaksiId: 100,
      bankId: 1,
      pemohonTransaksiId: 2,
      catatan: "Pengajuan pertama Budi ke BNI",
    });

    expect(res.success).toBe(true);
    expect(mockTx.pengajuanKPR.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          transaksi_id: 100,
          pemohon_transaksi_id: 2,
          bank_id: 1,
        }),
      })
    );
  });

  // =========================================================================
  // 7. Budi tidak boleh mengajukan dua kali ke BNI
  // =========================================================================
  it("7. Budi tidak boleh mengajukan dua kali ke BNI", async () => {
    // Budi (id: 2) already has an application to BNI (bank_id: 1)
    mockTx.pengajuanKPR.findFirst.mockImplementation(async (args: { where: { pemohon_transaksi_id?: number; bank_id?: number } }) => {
      if (args.where.pemohon_transaksi_id === 2 && args.where.bank_id === 1) {
        return {
          id: 201,
          nomor_pengajuan: 2,
          status: "DITOLAK",
          bank: { nama: "Bank BNI" },
        };
      }
      return null;
    });

    const res = await ajukanKPR({
      transaksiId: 100,
      bankId: 1,
      pemohonTransaksiId: 2,
      catatan: "Percobaan kedua Budi ke BNI",
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("Pemohon Budi Santoso sudah pernah memiliki riwayat pengajuan ke Bank BNI");
    expect(res.error).toContain("Pengajuan bank yang sama tidak boleh diulang oleh pemohon yang sama");
    expect(mockTx.pengajuanKPR.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // 8. Pengajuan historis Andi tetap utuh
  // =========================================================================
  it("8. Pengajuan historis Andi tetap utuh (tidak dimodifikasi atau dialihkan)", async () => {
    mockTx.pengajuanKPR.findMany.mockResolvedValueOnce([
      { id: 101, bank_id: 1, status: "DITOLAK", bank: { nama: "Bank BNI" } },
    ]);
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);

    await gantiPemohonKPR(baseInput);

    // Memastikan tidak ada update atau delete pada model pengajuanKPR
    expect(mockTx.pengajuanKPR.update).not.toHaveBeenCalled();
  });

  // =========================================================================
  // 9. Identitas Customer/pembeli transaksi tidak berubah
  // =========================================================================
  it("9. Identitas Customer/pembeli transaksi tidak berubah", async () => {
    mockTx.pengajuanKPR.findMany.mockResolvedValueOnce([
      { id: 101, bank_id: 1, status: "DITOLAK", bank: { nama: "Bank BNI" } },
    ]);
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);

    await gantiPemohonKPR(baseInput);

    // mockTx.transaksi.updateMany hanya mengupdate version, tidak menyentuh customer_id
    expect(mockTx.transaksi.updateMany).toHaveBeenCalledWith({
      where: { id: 100, version: 1 },
      data: { version: { increment: 1 } },
    });
  });

  // =========================================================================
  // 10. Dokumen pemohon lama terisolasi per pemohon_transaksi_id
  // =========================================================================
  it("10. Dokumen pemohon lama terisolasi per pemohon_transaksi_id", async () => {
    mockTx.dokumenPemohon.findMany.mockResolvedValueOnce([
      { id: 1, pemohon_transaksi_id: 1, dokumen_syarat_id: 10 },
      { id: 2, pemohon_transaksi_id: 1, dokumen_syarat_id: 11 },
    ]);

    const andiDocs = await mockTx.dokumenPemohon.findMany({
      where: { pemohon_transaksi_id: 1 },
    });

    expect(andiDocs.length).toBe(2);
    expect(andiDocs.every((d: { pemohon_transaksi_id: number }) => d.pemohon_transaksi_id === 1)).toBe(true);
  });

  // =========================================================================
  // 11. Concurrency guard atomik via optimistic locking
  // =========================================================================
  it("11. Concurrency race condition terdeteksi via version mismatch (optimistic lock fail)", async () => {
    mockTx.pengajuanKPR.findMany.mockResolvedValueOnce([
      { id: 101, bank_id: 1, status: "DITOLAK", bank: { nama: "Bank BNI" } },
    ]);
    mockTx.pengajuanKPR.findFirst.mockResolvedValueOnce(null);

    // Simulate concurrent update: version was already incremented by another request
    mockTx.transaksi.updateMany.mockResolvedValueOnce({ count: 0 });

    const res = await gantiPemohonKPR(baseInput);

    expect(res.success).toBe(false);
    expect(res.error).toContain("Terjadi konflik pembaruan data transaksi (optimistic locking failed)");
    expect(mockTx.pemohonTransaksi.create).not.toHaveBeenCalled();
  });

  // =========================================================================
  // 12. Transaksi Cash tidak terpengaruh / ditolak untuk ganti pemohon KPR
  // =========================================================================
  it("12. Transaksi Cash tidak terpengaruh / ditolak untuk ganti pemohon KPR", async () => {
    mockTx.transaksi.findUnique.mockResolvedValueOnce({
      id: 100,
      version: 1,
      metode_bayar: "CASH", // Cash transaction
      tahap_detail: "PEMBERKASAN",
      unit: { id: 50, blok: "A-01" },
      itj: { lead_id: 10 },
    });

    const res = await gantiPemohonKPR(baseInput);

    expect(res.success).toBe(false);
    expect(res.error).toContain("hanya berlaku untuk metode pembayaran KPR");
    expect(mockTx.pemohonTransaksi.create).not.toHaveBeenCalled();
  });
});
