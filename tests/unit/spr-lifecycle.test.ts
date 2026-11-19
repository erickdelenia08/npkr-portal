// tests/unit/spr-lifecycle.test.ts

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
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    spr: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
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
    },
    pemohonTransaksi: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
    },
    spr: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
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

import { getNextSprNumber } from "@/lib/spr/sequence";
import { terbitkanSPR, getSprRegister } from "@/actions/spr.action";

describe("SPR (Surat Pemesanan Rumah) Lifecycle & Business Rules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("SPR Sequence Number Generator", () => {
    it("generates correct format SSS/NPKR/LMJ/{MM}/{YYYY}/{counter} with 3-digit padding", async () => {
      mockTx.sprSequence.upsert.mockResolvedValueOnce({
        id: 1,
        name: "GLOBAL",
        last_seq: 1,
        updated_at: new Date(),
      });

      const fixedDate = new Date(2026, 10, 15); // November 2026
      const result = await getNextSprNumber(mockTx as unknown as Parameters<typeof getNextSprNumber>[0], fixedDate);

      expect(mockTx.sprSequence.upsert).toHaveBeenCalledWith({
        where: { name: "GLOBAL" },
        create: { name: "GLOBAL", last_seq: 1 },
        update: { last_seq: { increment: 1 } },
      });

      expect(result.sequence).toBe(1);
      expect(result.nomorSpr).toBe("SSS/NPKR/LMJ/11/2026/001");
    });

    it("handles large counters beyond 3 digits without losing precision", async () => {
      mockTx.sprSequence.upsert.mockResolvedValueOnce({
        id: 1,
        name: "GLOBAL",
        last_seq: 1042,
        updated_at: new Date(),
      });

      const fixedDate = new Date(2027, 0, 5); // January 2027
      const result = await getNextSprNumber(mockTx as unknown as Parameters<typeof getNextSprNumber>[0], fixedDate);

      expect(result.sequence).toBe(1042);
      expect(result.nomorSpr).toBe("SSS/NPKR/LMJ/01/2027/1042");
    });
  });

  describe("terbitkanSPR Action", () => {
    it("rejects unauthorized user who is not PIC, Admin, or Manager", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "99", role: "MARKETING" },
      });

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 99,
        role: "MARKETING",
        isActive: true,
      });

      mockPrisma.transaksi.findUnique.mockResolvedValueOnce({
        id: 10,
        pic_id: 5, // Different marketing PIC
        tahap_detail: "PEMBERKASAN",
        unit: { id: 1, blok: "A-01" },
      });

      const result = await terbitkanSPR({ transaksiId: 10 });
      expect(result.success).toBe(false);
      expect(result.error).toContain("tidak memiliki izin");
    });

    it("rejects issuance for cancelled transactions", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "1", role: "ADMIN" },
      });

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 1,
        role: "ADMIN",
        isActive: true,
      });

      mockPrisma.transaksi.findUnique.mockResolvedValueOnce({
        id: 10,
        pic_id: 1,
        tahap_detail: "BATAL",
      });

      const result = await terbitkanSPR({ transaksiId: 10 });
      expect(result.success).toBe(false);
      expect(result.error).toContain("dibatalkan");
    });

    it("rejects issuance if transaction has no active applicant", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "1", role: "ADMIN" },
      });

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 1,
        role: "ADMIN",
        nama: "Administrator",
        isActive: true,
      });

      mockPrisma.transaksi.findUnique.mockResolvedValueOnce({
        id: 10,
        pic_id: 1,
        tahap_detail: "PEMBERKASAN",
        customer: { nama_ktp: "Pembeli A", nik: "123" },
        unit: { id: 1, blok: "A-01", tipe: { nama: "Tipe 36", kategori: "SUBSIDI" } },
      });

      mockPrisma.pemohonTransaksi.findFirst.mockResolvedValueOnce(null);

      const result = await terbitkanSPR({ transaksiId: 10 });
      expect(result.success).toBe(false);
      expect(result.error).toContain("Tidak ada pemohon KPR aktif");
    });

    it("successfully issues inaugural SPR with snapshots and single active guard", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "1", role: "ADMIN" },
      });

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 1,
        role: "ADMIN",
        nama: "Admin NPKR",
        isActive: true,
      });

      mockPrisma.transaksi.findUnique.mockResolvedValueOnce({
        id: 10,
        pic_id: 1,
        tahap_detail: "PEMBERKASAN",
        harga_deal: "166000000",
        target_dp: "10000000",
        target_itj: "1000000",
        target_kpr: "156000000",
        tenor_kpr: 240,
        customer: { nama_ktp: "Pembeli A", nik: "3501000000000001" },
        unit: {
          id: 5,
          blok: "B-12",
          nomor: "12",
          tipe: {
            nama: "Tipe 36/60",
            kategori: "SUBSIDI",
            luas_bangunan: 36,
            luas_tanah: 60,
          },
        },
      });

      mockPrisma.pemohonTransaksi.findFirst.mockResolvedValueOnce({
        id: 101,
        nama: "Pemohon KPR Pertama",
        nik: "3501000000000002",
        no_hp: "081234567890",
        alamat: "Jalan Merdeka No. 1",
        tempat_lahir: "Lumajang",
        tgl_lahir: new Date(1995, 4, 10),
        pekerjaan: "Karyawan Swasta",
      });

      // No active SPR exists previously
      mockTx.spr.findUnique.mockResolvedValueOnce(null);
      mockTx.sprSequence.upsert.mockResolvedValueOnce({
        id: 1,
        name: "GLOBAL",
        last_seq: 15,
        updated_at: new Date(),
      });

      mockTx.spr.create.mockImplementationOnce(async ({ data }: { data: unknown }) => ({
        id: 1,
        ...(data as object),
      }));

      const result = await terbitkanSPR({ transaksiId: 10 });
      expect(result.success).toBe(true);

      expect(mockTx.spr.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            transaksi_id: 10,
            pemohon_id: 101,
            status: "AKTIF",
            active_transaksi_id: 10,
            nama_pemohon: "Pemohon KPR Pertama",
            nik_pemohon: "3501000000000002",
            nama_pembeli: "Pembeli A",
            blok: "B-12",
            nomor_spr: expect.stringMatching(/^SSS\/NPKR\/LMJ\/\d{2}\/\d{4}\/015$/),
          }),
        })
      );
    });

    it("replaces existing active SPR (re-issue) when a previous active SPR exists", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "1", role: "ADMIN" },
      });

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 1,
        role: "ADMIN",
        nama: "Admin NPKR",
        isActive: true,
      });

      mockPrisma.transaksi.findUnique.mockResolvedValueOnce({
        id: 10,
        pic_id: 1,
        tahap_detail: "PEMBERKASAN",
        harga_deal: "166000000",
        target_dp: "10000000",
        customer: { nama_ktp: "Pembeli A", nik: "3501000000000001" },
        unit: {
          id: 5,
          blok: "B-12",
          nomor: "12",
          tipe: { nama: "Tipe 36/60", kategori: "SUBSIDI" },
        },
      });

      mockPrisma.pemohonTransaksi.findFirst.mockResolvedValueOnce({
        id: 102,
        nama: "Pemohon Baru",
        nik: "3501000000000003",
      });

      // Existing active SPR found
      mockTx.spr.findUnique.mockResolvedValueOnce({
        id: 8,
        nomor_spr: "SSS/NPKR/LMJ/10/2026/008",
        status: "AKTIF",
        active_transaksi_id: 10,
      });

      mockTx.spr.update.mockResolvedValueOnce({
        id: 8,
        status: "DIGANTIKAN",
        active_transaksi_id: null,
      });

      mockTx.sprSequence.upsert.mockResolvedValueOnce({
        id: 1,
        name: "GLOBAL",
        last_seq: 16,
      });

      mockTx.spr.create.mockImplementationOnce(async ({ data }: { data: unknown }) => ({
        id: 9,
        ...(data as object),
      }));

      const result = await terbitkanSPR({ transaksiId: 10 });
      expect(result.success).toBe(true);

      // Verify old SPR marked as DIGANTIKAN and active_transaksi_id released to null
      expect(mockTx.spr.update).toHaveBeenCalledWith({
        where: { id: 8 },
        data: {
          status: "DIGANTIKAN",
          active_transaksi_id: null,
        },
      });

      // Verify new SPR created with active_transaksi_id = 10
      expect(mockTx.spr.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "AKTIF",
            active_transaksi_id: 10,
            nomor_spr: expect.stringMatching(/^SSS\/NPKR\/LMJ\/\d{2}\/\d{4}\/016$/),
          }),
        })
      );
    });
  });

  describe("getSprRegister Action", () => {
    it("blocks access for MARKETING role", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "2", role: "MARKETING" },
      });

      const result = await getSprRegister({});
      expect(result.success).toBe(false);
      expect(result.error).toContain("Hanya Manager, Admin, dan Direktur");
    });

    it("allows MANAGER role and returns paginated SPR register", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "3", role: "MANAGER" },
      });

      mockPrisma.spr.findMany.mockResolvedValueOnce([
        {
          id: 1,
          nomor_spr: "SSS/NPKR/LMJ/11/2026/001",
          status: "AKTIF",
          nama_pemohon: "Andi",
          blok: "A-01",
          created_by: { id: 1, nama: "Admin" },
          transaksi: { id: 10, status: "ACTIVE", tahap_detail: "PEMBERKASAN" },
        },
      ]);

      mockPrisma.spr.count.mockResolvedValueOnce(1);

      const result = await getSprRegister({ page: 1, limit: 10 });
      expect(result.success).toBe(true);
      const data = result.data as { items: unknown[]; total: number; totalPages: number };
      expect(data.total).toBe(1);
      expect(data.items.length).toBe(1);
    });
  });
});

