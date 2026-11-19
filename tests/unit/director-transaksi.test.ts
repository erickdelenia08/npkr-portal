import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockAuth, mockPrisma, mockBuildJourney } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockPrisma: {
    transaksi: {
      count: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    user: {
      findMany: vi.fn(),
    },
  },
  mockBuildJourney: vi.fn(),
}));

vi.mock("@/auth", () => ({
  auth: mockAuth,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/journey/journey-service", () => ({
  buildTransactionJourney: mockBuildJourney,
}));

import {
  getDirectorTransactions,
  getDirectorTransactionDetail,
} from "@/actions/director.action";

describe("Director Transaksi (Phase 6)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Access Control (RBAC)", () => {
    it("rejects unauthenticated caller for transaction list", async () => {
      mockAuth.mockResolvedValue(null);

      await expect(getDirectorTransactions({})).rejects.toThrow(
        /Tidak terautentikasi/i
      );
    });

    it("rejects non-DIRECTOR role (e.g. MARKETING, ADMIN, MANAGER) for transaction list", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "1", role: "MARKETING" },
      });

      await expect(getDirectorTransactions({})).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );

      mockAuth.mockResolvedValue({
        user: { id: "2", role: "ADMIN" },
      });

      await expect(getDirectorTransactions({})).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );

      mockAuth.mockResolvedValue({
        user: { id: "3", role: "MANAGER" },
      });

      await expect(getDirectorTransactions({})).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );
    });

    it("rejects unauthenticated caller for transaction detail", async () => {
      mockAuth.mockResolvedValue(null);

      await expect(getDirectorTransactionDetail(1)).rejects.toThrow(
        /Tidak terautentikasi/i
      );
    });

    it("rejects non-DIRECTOR role for transaction detail", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "1", role: "MANAGER" },
      });

      await expect(getDirectorTransactionDetail(1)).rejects.toThrow(
        /Akses ditolak: Hanya role DIRECTOR/i
      );
    });
  });

  describe("Transaction List (getDirectorTransactions)", () => {
    beforeEach(() => {
      mockAuth.mockResolvedValue({
        user: { id: "99", role: "DIRECTOR", name: "Direktur Keuangan" },
      });
      mockPrisma.user.findMany.mockResolvedValue([
        { id: 1, nama: "Marketing Alpha" },
      ]);
    });

    it("correctly transforms transactions, handles applicant distinction, and computes status", async () => {
      mockPrisma.transaksi.count.mockResolvedValue(2);
      mockPrisma.transaksi.findMany.mockResolvedValue([
        // Transaksi 1: KPR dengan Pemohon Berbeda dari Pembeli
        {
          id: 101,
          customer_id: 10,
          unit_id: 1,
          pic_id: 1,
          metode_bayar: "KPR",
          harga_deal: "450000000",
          tahap_detail: "PROSES_BANK",
          closing_at: new Date("2026-11-01"),
          rencana_akad_at: new Date("2026-11-20"),
          tgl_akad: null,
          rencana_bast_at: null,
          tgl_bast: null,
          customer: {
            id: 10,
            nama_ktp: "Budi Santoso",
            nik: "3515000000000001",
            no_hp: "0811111111",
          },
          unit: {
            id: 1,
            blok: "A-01",
            blok_prefix: "A",
            blok_nomor: 1,
            tipe: {
              nama_tipe: "Tipe 36/72",
            },
          },
          pic: {
            id: 1,
            nama: "Marketing Alpha",
          },
          pemohon_transaksi: [
            {
              id: 201,
              customer_id: 20, // Different customer ID
              nama: "Siti Rahma (Istri Budi)",
              nik: "3515000000000002",
              is_primary: true,
              status: "AKTIF",
            },
          ],
          pengajuan_kpr: [
            {
              status: "SP3K",
            },
          ],
        },
        // Transaksi 2: CASH transaksi (pemohon tidak ada/sama, status SELESAI)
        {
          id: 102,
          customer_id: 30,
          unit_id: 2,
          pic_id: 1,
          metode_bayar: "CASH",
          harga_deal: "500000000",
          tahap_detail: "BAST",
          closing_at: new Date("2026-10-15"),
          rencana_akad_at: new Date("2026-10-25"),
          tgl_akad: new Date("2026-10-25"),
          rencana_bast_at: new Date("2026-11-05"),
          tgl_bast: new Date("2026-11-05"),
          customer: {
            id: 30,
            nama_ktp: "Ahmad Dahlan",
            nik: "3515000000000003",
            no_hp: "0822222222",
          },
          unit: {
            id: 2,
            blok: "B-05",
            blok_prefix: "B",
            blok_nomor: 5,
            tipe: {
              nama_tipe: "Tipe 45/84",
            },
          },
          pic: {
            id: 1,
            nama: "Marketing Alpha",
          },
          pemohon_transaksi: [],
          pengajuan_kpr: [],
        },
      ]);

      const res = await getDirectorTransactions({ page: 1, limit: 15 });

      expect(res.total).toBe(2);
      expect(res.transactions).toHaveLength(2);

      // Check item 1 (KPR, pemohon berbeda, SP3K terbit, status AKTIF)
      const t1 = res.transactions[0];
      expect(t1.id).toBe(101);
      expect(t1.namaPembeli).toBe("Budi Santoso");
      expect(t1.namaPemohon).toBe("Siti Rahma (Istri Budi)");
      expect(t1.isPemohonBerbeda).toBe(true);
      expect(t1.metodeBayar).toBe("KPR");
      expect(t1.tahapDetail).toBe("PROSES_BANK");
      expect(t1.statusTransaksi).toBe("AKTIF");
      expect(t1.hasSp3k).toBe(true);
      expect(t1.hargaDeal).toBe(450000000);
      expect(t1.hargaDealFormatted).toContain("450.000.000");

      // Check item 2 (CASH, BAST, status SELESAI)
      const t2 = res.transactions[1];
      expect(t2.id).toBe(102);
      expect(t2.namaPembeli).toBe("Ahmad Dahlan");
      expect(t2.namaPemohon).toBeNull();
      expect(t2.isPemohonBerbeda).toBe(false);
      expect(t2.metodeBayar).toBe("CASH");
      expect(t2.tahapDetail).toBe("BAST");
      expect(t2.statusTransaksi).toBe("SELESAI");
      expect(t2.hasSp3k).toBe(false);
      expect(t2.tglAkadFormatted).not.toBe("-");
      expect(t2.tglBastFormatted).not.toBe("-");
    });

    it("applies filters for status, method, stage, and search query", async () => {
      mockPrisma.transaksi.count.mockResolvedValue(0);
      mockPrisma.transaksi.findMany.mockResolvedValue([]);

      await getDirectorTransactions({
        search: "Budi",
        status: "AKTIF",
        metodeBayar: "KPR",
        tahapDetail: "PROSES_BANK",
        picId: 1,
        periodeAkadRencanaStart: "2026-11-01",
        periodeAkadRencanaEnd: "2026-11-30",
        page: 2,
        limit: 10,
      });

      expect(mockPrisma.transaksi.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tahap_detail: "PROSES_BANK", // overridden specifically
            metode_bayar: "KPR",
            pic_id: 1,
            rencana_akad_at: expect.objectContaining({
              gte: new Date("2026-11-01T00:00:00.000Z"),
              lte: new Date("2026-11-30T00:00:00.000Z"),
            }),
            OR: expect.arrayContaining([
              expect.objectContaining({
                customer: { nama_ktp: { contains: "Budi" } },
              }),
            ]),
          }),
          skip: 10,
          take: 10,
        })
      );
    });

    it("applies status filter SELESAI and BATAL accurately", async () => {
      mockPrisma.transaksi.count.mockResolvedValue(0);
      mockPrisma.transaksi.findMany.mockResolvedValue([]);

      await getDirectorTransactions({ status: "SELESAI" });
      expect(mockPrisma.transaksi.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tahap_detail: "BAST",
          }),
        })
      );

      await getDirectorTransactions({ status: "BATAL" });
      expect(mockPrisma.transaksi.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tahap_detail: "BATAL",
          }),
        })
      );

      await getDirectorTransactions({ status: "AKTIF" });
      expect(mockPrisma.transaksi.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tahap_detail: { notIn: ["BAST", "BATAL"] },
          }),
        })
      );
    });
  });

  describe("Transaction Detail (getDirectorTransactionDetail)", () => {
    beforeEach(() => {
      mockAuth.mockResolvedValue({
        user: { id: "99", role: "DIRECTOR", name: "Direktur Utama" },
      });
    });

    it("returns null for invalid transaction ID", async () => {
      const res = await getDirectorTransactionDetail(0);
      expect(res).toBeNull();
      expect(mockPrisma.transaksi.findUnique).not.toHaveBeenCalled();
    });

    it("returns null if transaction does not exist in DB", async () => {
      mockPrisma.transaksi.findUnique.mockResolvedValue(null);

      const res = await getDirectorTransactionDetail(999);
      expect(res).toBeNull();
    });

    it("returns complete transaction detail, journeyData, and computed financials", async () => {
      const mockTrx = {
        id: 101,
        customer_id: 10,
        unit_id: 1,
        pic_id: 5,
        metode_bayar: "KPR",
        harga_deal: "450000000",
        target_itj: "5000000",
        target_dp: "45000000",
        tenor_bulan: 180,
        jenis_akad: "AJB",
        nama_notaris: "Notaris Jaya SH",
        tahap_detail: "PROSES_BANK",
        closing_at: new Date("2026-11-01"),
        rencana_akad_at: new Date("2026-11-25"),
        tgl_akad: null,
        rencana_bast_at: null,
        tgl_bast: null,
        lunas_at: null,
        catatan_admin: "Menunggu SP3K bank BTN",
        customer: {
          id: 10,
          nama_ktp: "Budi Santoso",
          nik: "3515000000000001",
          tempat_lahir: "Sidoarjo",
          tgl_lahir: new Date("1990-05-15"),
          alamat_ktp: "Jl. Pahlawan No. 10",
          no_hp: "0811111111",
        },
        unit: {
          id: 1,
          blok: "A-01",
          blok_prefix: "A",
          blok_nomor: 1,
          tipe: {
            nama_tipe: "Tipe 36/72",
            kategori: "SUBSIDI",
            luas_tanah: "72",
            luas_bangunan: "36",
          },
        },
        pic: {
          id: 5,
          nama: "Marketing Senior",
          no_hp: "0855555555",
        },
        pemohon_transaksi: [
          {
            id: 201,
            customer_id: 20,
            nama: "Siti Rahma",
            nik: "3515000000000002",
            is_primary: true,
            status_pernikahan: "MENIKAH",
            status_pekerjaan: "KARYAWAN_SWASTA",
            status: "AKTIF",
          },
        ],
        pengajuan_kpr: [
          {
            id: 301,
            status: "PROSES",
            bank: { nama: "Bank BTN" },
          },
        ],
        spr: [
          {
            id: 401,
            nomor_spr: "SPR/2026/XI/001",
            status: "AKTIF",
          },
        ],
        pembayaran: [
          {
            id: 501,
            tgl_bayar: new Date("2026-11-01"),
            created_at: new Date("2026-11-01"),
            jenis_pembayaran: "ITJ",
            no_kwitansi: "KW-ITJ-001",
            nominal: "5000000",
            is_void: false,
            void_reason: null,
            catatan: "Pembayaran ITJ via Transfer",
            penerima: { nama: "Kasir Pusat" },
          },
          {
            id: 502,
            tgl_bayar: new Date("2026-11-05"),
            created_at: new Date("2026-11-05"),
            jenis_pembayaran: "DP",
            no_kwitansi: "KW-DP-001",
            nominal: "20000000",
            is_void: false,
            void_reason: null,
            catatan: "Pembayaran DP tahap 1",
            penerima: { nama: "Kasir Pusat" },
          },
        ],
      };

      mockPrisma.transaksi.findUnique.mockResolvedValue(mockTrx);

      const mockJourneyData = {
        header: {
          transaksiId: 101,
          customerNama: "Budi Santoso",
          unitBlok: "A-01",
          metodeBayar: "KPR",
          picNama: "Marketing Senior",
          closingDate: "2026-11-01",
          statusTransaksi: "PROSES_BANK",
        },
        macroStages: [],
        branchBanks: [],
        milestones: {
          akad: { state: "DIJADWALKAN" },
          bast: { state: "BELUM_DIJADWALKAN" },
        },
        events: [],
        durationSummary: {
          totalDays: 10,
          currentStageDays: 5,
          isDelayed: false,
        },
      };

      mockBuildJourney.mockResolvedValue(mockJourneyData);

      const res = await getDirectorTransactionDetail(101);

      expect(res).not.toBeNull();
      if (!res) return;

      expect(res.transaksi.id).toBe(101);
      expect(res.transaksi.customer.nama_ktp).toBe("Budi Santoso");
      expect(res.transaksi.unit.blok).toBe("A-01");
      expect(res.transaksi.activeSprNumber).toBe("SPR/2026/XI/001");
      expect(res.transaksi.hasPembayaran).toBe(true);
      expect(res.transaksi.isPemohonBerbeda).toBe(true);

      // Verify journeyData is attached
      expect(res.journeyData).toEqual(mockJourneyData);

      // Verify financial summary calculation
      expect(res.financialSummary.hargaDeal).toBe(450000000);
      expect(res.financialSummary.targetItj).toBe(5000000);
      expect(res.financialSummary.targetDp).toBe(45000000);
      expect(res.financialSummary.totalPaid).toBe(25000000); // 5jt ITJ + 20jt DP
      expect(res.financialSummary.sisaItj).toBe(0); // 5jt - 5jt
      expect(res.financialSummary.sisaDp).toBe(25000000); // 45jt - 20jt
      expect(res.financialSummary.sisaPelunasan).toBe(425000000); // 450jt - 25jt
      expect(res.financialSummary.payments).toHaveLength(2);
    });
  });
});

