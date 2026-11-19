// tests/unit/unit-change-and-swap.test.ts

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockTx, mockPrisma, mockAuth, mockLogActivity } = vi.hoisted(() => {
  const tx = {
    transaksi: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    masterUnit: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    riwayatUnitTransaksi: {
      create: vi.fn(),
    },
    pengajuanKPR: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    spr: {
      findUnique: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
    sprSequence: {
      upsert: vi.fn(),
    },
  };

  const prismaObj = {
    $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx)),
    user: {
      findUnique: vi.fn(),
    },
    transaksi: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    masterUnit: {
      findMany: vi.fn(),
    },
  };

  return {
    mockTx: tx,
    mockPrisma: prismaObj,
    mockAuth: vi.fn(),
    mockLogActivity: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/auth", () => ({
  auth: mockAuth,
}));

vi.mock("@/lib/activity/log", () => ({
  logActivity: mockLogActivity,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { gantiUnitTransaksi, swapUnitTransaksi } from "@/actions/unit-change.action";

describe("Unit Change & Unit Swap Business Rules & Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("gantiUnitTransaksi", () => {
    it("STRICT GUARD: rejects unit change if transaction has any SP3K submission", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "1", role: "ADMIN" },
      });

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 1,
        role: "ADMIN",
        nama: "Admin",
        isActive: true,
      });

      mockTx.transaksi.findUnique.mockResolvedValueOnce({
        id: 10,
        pic_id: 1,
        version: 1,
        tahap_detail: "PROSES_BANK",
        unit_id: 1,
        unit: { id: 1, blok: "A-01" },
        pengajuan_kpr: [
          { id: 101, status: "DITOLAK", bank: { nama: "Bank A" } },
          { id: 102, status: "SP3K", bank: { nama: "Bank B" } }, // SP3K approved!
        ],
      });

      const result = await gantiUnitTransaksi({
        transaksiId: 10,
        unitBaruId: 2,
        alasan: "Ingin pindah ke unit depan",
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("SP3K");
      expect(mockTx.masterUnit.update).not.toHaveBeenCalled();
    });

    it("rejects unit change if target unit is not AVAILABLE", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "1", role: "ADMIN" },
      });

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 1,
        role: "ADMIN",
        isActive: true,
      });

      mockTx.transaksi.findUnique.mockResolvedValueOnce({
        id: 10,
        pic_id: 1,
        version: 1,
        tahap_detail: "PEMBERKASAN",
        unit_id: 1,
        unit: { id: 1, blok: "A-01" },
        pengajuan_kpr: [],
      });

      mockTx.masterUnit.findUnique.mockResolvedValueOnce({
        id: 2,
        blok: "A-02",
        status_unit: "BOOKED", // Not available!
        tipe: { nama: "Tipe 36", kategori: "SUBSIDI" },
      });

      const result = await gantiUnitTransaksi({
        transaksiId: 10,
        unitBaruId: 2,
        alasan: "Pindah unit samping",
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("tidak tersedia");
    });

    it("successfully changes unit, frees old unit, claims new unit, and re-issues active SPR", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "1", role: "ADMIN" },
      });

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 1,
        role: "ADMIN",
        nama: "Admin",
        isActive: true,
      });

      mockTx.transaksi.findUnique.mockResolvedValueOnce({
        id: 10,
        pic_id: 1,
        version: 3,
        tahap_detail: "PEMBERKASAN",
        harga_deal: "166000000",
        target_dp: "10000000",
        unit_id: 1,
        unit: { id: 1, blok: "A-01", tipe: { nama: "Tipe 36", kategori: "SUBSIDI" } },
        customer: { nama_ktp: "Budi", nik: "123" },
        pengajuan_kpr: [],
      });

      mockTx.masterUnit.findUnique.mockResolvedValueOnce({
        id: 2,
        blok: "A-02",
        nomor: "02",
        status_unit: "AVAILABLE",
        tipe: {
          nama: "Tipe 36 Plus",
          kategori: "SUBSIDI",
          luas_bangunan: 36,
          luas_tanah: 72,
        },
      });

      mockTx.transaksi.findFirst.mockResolvedValueOnce(null); // Not active elsewhere
      mockTx.transaksi.updateMany.mockResolvedValueOnce({ count: 1 }); // Optimistic lock success

      // Active SPR exists
      mockTx.spr.findUnique.mockResolvedValueOnce({
        id: 5,
        nomor_spr: "SSS/NPKR/LMJ/10/2026/005",
        pemohon_id: 50,
        nama_pemohon: "Budi",
        nik_pemohon: "123",
        nama_pembeli: "Budi",
        nik_pembeli: "123",
      });

      mockTx.spr.update.mockResolvedValueOnce({ id: 5, status: "DIGANTIKAN" });
      mockTx.sprSequence.upsert.mockResolvedValueOnce({ id: 1, last_seq: 20 });
      mockTx.spr.create.mockResolvedValueOnce({
        id: 6,
        nomor_spr: "SSS/NPKR/LMJ/11/2026/020",
        blok: "A-02",
      });

      const result = await gantiUnitTransaksi({
        transaksiId: 10,
        unitBaruId: 2,
        alasan: "Pindah ke kavling lebih luas",
      });

      expect(result.success).toBe(true);

      // Verify old unit freed and new unit booked
      expect(mockTx.masterUnit.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { status_unit: "AVAILABLE" },
      });
      expect(mockTx.masterUnit.update).toHaveBeenCalledWith({
        where: { id: 2 },
        data: { status_unit: "BOOKED" },
      });

      // Verify history logged
      expect(mockTx.riwayatUnitTransaksi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            transaksi_id: 10,
            unit_lama_id: 1,
            unit_baru_id: 2,
            jenis: "GANTI_UNIT",
          }),
        })
      );

      // Verify SPR re-issued with new unit blok
      expect(mockTx.spr.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { status: "DIGANTIKAN", active_transaksi_id: null },
      });
      expect(mockTx.spr.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            blok: "A-02",
            status: "AKTIF",
            active_transaksi_id: 10,
          }),
        })
      );
    });
  });

  describe("swapUnitTransaksi", () => {
    it("STRICT AUTHORIZATION: blocks marketing from executing unit swap", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "2", role: "MARKETING" },
      });

      const result = await swapUnitTransaksi({
        transaksiAId: 10,
        transaksiBId: 20,
        alasan: "Tukar kavling antar nasabah",
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("Hanya Admin dan Manager");
    });

    it("STRICT SP3K GUARD: blocks swap if either transaction has SP3K", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "1", role: "ADMIN" },
      });

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 1,
        role: "ADMIN",
        isActive: true,
      });

      mockTx.transaksi.findUnique
        .mockResolvedValueOnce({
          id: 10,
          version: 1,
          tahap_detail: "PEMBERKASAN",
          unit: { id: 1, blok: "A-01" },
          pengajuan_kpr: [],
        })
        .mockResolvedValueOnce({
          id: 20,
          version: 1,
          tahap_detail: "PROSES_BANK",
          unit: { id: 2, blok: "B-02" },
          pengajuan_kpr: [{ id: 201, status: "SP3K" }], // Transaksi B has SP3K!
        });

      const result = await swapUnitTransaksi({
        transaksiAId: 10,
        transaksiBId: 20,
        alasan: "Tukar kavling",
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("Transaksi B (B-02) telah memiliki SP3K");
    });

    it("executes collision-free 2-phase swap, logs shared swap_ref, and re-issues SPRs", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "1", role: "ADMIN" },
      });

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 1,
        role: "ADMIN",
        nama: "Manager",
        isActive: true,
      });

      mockTx.transaksi.findUnique
        .mockResolvedValueOnce({
          id: 10,
          version: 2,
          tahap_detail: "PEMBERKASAN",
          harga_deal: "166000000",
          target_dp: "10000000",
          unit: { id: 1, blok: "A-01", nomor: "01", tipe: { nama: "Tipe 36", kategori: "SUBSIDI" } },
          customer: { nama_ktp: "Pembeli A" },
          pengajuan_kpr: [],
        })
        .mockResolvedValueOnce({
          id: 20,
          version: 5,
          tahap_detail: "PEMBERKASAN",
          harga_deal: "166000000",
          target_dp: "10000000",
          unit: { id: 2, blok: "B-02", nomor: "02", tipe: { nama: "Tipe 36", kategori: "SUBSIDI" } },
          customer: { nama_ktp: "Pembeli B" },
          pengajuan_kpr: [],
        });

      // 3-phase optimistic locking simulation
      mockTx.transaksi.updateMany
        .mockResolvedValueOnce({ count: 1 }) // Phase 1: A active_unit_id = null
        .mockResolvedValueOnce({ count: 1 }) // Phase 2: B -> Unit A
        .mockResolvedValueOnce({ count: 1 }); // Phase 3: A -> Unit B

      // No active SPR for A, active SPR for B
      mockTx.spr.findUnique
        .mockResolvedValueOnce(null) // A has no SPR
        .mockResolvedValueOnce({
          id: 30,
          nomor_spr: "SSS/NPKR/LMJ/09/2026/030",
          pemohon_id: 88,
          nama_pemohon: "Pembeli B",
          nik_pemohon: "456",
          nama_pembeli: "Pembeli B",
          nik_pembeli: "456",
        });

      mockTx.spr.update.mockResolvedValueOnce({ id: 30, status: "DIGANTIKAN" });
      mockTx.sprSequence.upsert.mockResolvedValueOnce({ id: 1, last_seq: 45 });
      mockTx.spr.create.mockResolvedValueOnce({
        id: 31,
        nomor_spr: "SSS/NPKR/LMJ/11/2026/045",
        blok: "A-01", // B now has Unit A
      });

      const result = await swapUnitTransaksi({
        transaksiAId: 10,
        transaksiBId: 20,
        alasan: "Kesepakatan bersama antar konsumen bertukar posisi",
      });

      expect(result.success).toBe(true);

      // Verify phase 1 released A's active_unit_id to null
      expect(mockTx.transaksi.updateMany).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: { id: 10, version: 2 },
          data: { active_unit_id: null },
        })
      );

      // Verify phase 2 updated B to unit 1 (A-01)
      expect(mockTx.transaksi.updateMany).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          where: { id: 20, version: 5 },
          data: expect.objectContaining({ unit_id: 1, active_unit_id: 1 }),
        })
      );

      // Verify phase 3 updated A to unit 2 (B-02)
      expect(mockTx.transaksi.updateMany).toHaveBeenNthCalledWith(
        3,
        expect.objectContaining({
          where: { id: 10 },
          data: expect.objectContaining({ unit_id: 2, active_unit_id: 2 }),
        })
      );

      // Verify both RiwayatUnitTransaksi records created with the same swap_ref
      expect(mockTx.riwayatUnitTransaksi.create).toHaveBeenCalledTimes(2);
      const call1 = mockTx.riwayatUnitTransaksi.create.mock.calls[0][0].data;
      const call2 = mockTx.riwayatUnitTransaksi.create.mock.calls[1][0].data;

      expect(call1.transaksi_id).toBe(10);
      expect(call1.unit_lama_id).toBe(1);
      expect(call1.unit_baru_id).toBe(2);
      expect(call1.jenis).toBe("SWAP_UNIT");

      expect(call2.transaksi_id).toBe(20);
      expect(call2.unit_lama_id).toBe(2);
      expect(call2.unit_baru_id).toBe(1);
      expect(call2.jenis).toBe("SWAP_UNIT");

      expect(call1.swap_ref).toBe(call2.swap_ref);
      expect(call1.swap_ref).toMatch(/^SWAP-/);
    });
  });
});

